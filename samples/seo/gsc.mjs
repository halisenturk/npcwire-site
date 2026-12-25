// Google Search Console from the terminal, without a client library: a service account signs its own token (RS256).
//
//   export GSC_KEY=./service-account.json GSC_SITE=sc-domain:example.com
//   node gsc.mjs daily [--days=7]      clicks and impressions per day, top pages, top queries
//   node gsc.mjs inspect <url> [...]   index status of each URL
//   node gsc.mjs sitemaps              submitted sitemaps, last read, errors
import crypto from "node:crypto";
import fs from "node:fs";

const API = "https://searchconsole.googleapis.com";
const { GSC_KEY, GSC_SITE: SITE } = process.env;
if (!GSC_KEY || !SITE) { console.error("Set GSC_KEY and GSC_SITE (see the top of this file)."); process.exit(1); }
const KEY = JSON.parse(fs.readFileSync(GSC_KEY, "utf8"));
const option = (name, fallback) => process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=")[1] ?? fallback;

let token, tokenAt = 0;
async function auth() {
  if (token && Date.now() - tokenAt < 50 * 60e3) return token;   // tokens live one hour
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${b64({ alg: "RS256", typ: "JWT" })}.${b64({
    iss: KEY.client_email, scope: "https://www.googleapis.com/auth/webmasters.readonly", aud: KEY.token_uri, iat: now, exp: now + 3600,
  })}`;
  const signature = crypto.createSign("RSA-SHA256").update(unsigned).sign(KEY.private_key, "base64url");
  const res = await fetch(KEY.token_uri, {
    method: "POST",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${unsigned}.${signature}` }),
    signal: AbortSignal.timeout(60_000),   // without a limit, one lost answer blocks the morning report forever
  });
  const json = await res.json();
  if (!json.access_token) throw new Error(`sign-in failed: ${json.error_description ?? json.error}`);
  tokenAt = Date.now();
  return (token = json.access_token);
}

async function call(method, path, body) {
  const res = await fetch(API + path, {
    method, body: body && JSON.stringify(body),
    headers: { Authorization: `Bearer ${await auth()}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) throw new Error(`${res.status} ${path}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

/** All rows of a report: the API returns at most 25,000 at a time. */
async function report(body) {
  const rows = [];
  for (let startRow = 0; ; startRow += 25_000) {
    const page = (await call("POST", `/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`,
      { rowLimit: 25_000, startRow, dataState: "all", ...body })).rows ?? [];
    rows.push(...page);
    if (page.length < 25_000) return rows;
  }
}

const day = (ago) => new Date(Date.now() - ago * 864e5).toISOString().slice(0, 10);
const line = (r) => console.log(String(r.clicks).padStart(6), String(r.impressions).padStart(8), r.position.toFixed(1).padStart(6), r.keys[0]);

const [command, ...urls] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (command === "daily") {
  const range = { startDate: day(Number(option("days", 7)) + 2), endDate: day(0) };   // the last two days are still filling up
  console.log("clicks   impr.    pos.");
  for (const dimension of ["date", "page", "query"]) {
    console.log(`\nby ${dimension}`);
    const rows = await report({ ...range, dimensions: [dimension] });
    if (dimension !== "date") rows.sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions).splice(15);
    rows.forEach(line);
  }
} else if (command === "inspect") {
  for (const url of urls) {
    const s = (await call("POST", "/v1/urlInspection/index:inspect", { inspectionUrl: url, siteUrl: SITE })).inspectionResult?.indexStatusResult ?? {};
    console.log(`${s.verdict ?? "?"} | ${s.coverageState ?? "?"} | last crawl ${s.lastCrawlTime ?? "never"} | ${url}`);
  }
} else if (command === "sitemaps") {
  for (const s of (await call("GET", `/webmasters/v3/sites/${encodeURIComponent(SITE)}/sitemaps`)).sitemap ?? [])
    console.log(`${s.path} | read ${s.lastDownloaded ?? "never"} | ${s.errors} errors, ${s.warnings} warnings`);
} else console.log("usage: daily [--days=7] | inspect <url> [...] | sitemaps");
