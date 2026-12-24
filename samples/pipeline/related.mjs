// Excerpt from the build pipeline: related guides by TF-IDF + cosine similarity, plain JavaScript, no service or model.
// (loadArticles / parseMd helpers are not included.)
const STOP = new Set(("a an the and or of to in on for with is are be by at as it its this that from how what when where which who why your you can get all into after before more most than then there their they them our out about up over just only also not no new gta 6 gta6 game games rockstar players player will has have had was were does do one two three first story guide news").split(/\s+/));
const words = (s) => (s ?? "").toLowerCase().replace(/[^a-z0-9$]+/g, " ").split(" ").filter((w) => w.length > 2 && !STOP.has(w));

/**
 * Similar stories for every slug, computed on the English text (title and description weigh
 * more than the body), boosted when two stories share a guide hub, tag or game.
 * Returns { slug: [slug, ...] } with up to `n` entries, best first. Only `live` slugs are used.
 */
export function computeRelated(articles, hubs = {}, n = 10) {
  const en = new Map();
  for (const a of articles) if (a.live && a.locale === "en") en.set(a.slug, a);
  // Slugs with no English version: use whatever language exists (rare).
  for (const a of articles) if (a.live && !en.has(a.slug)) en.set(a.slug, a);
  const docs = [...en.values()].map((a) => {
    const tf = new Map();
    const add = (ws, w) => ws.forEach((x) => tf.set(x, (tf.get(x) ?? 0) + w));
    add(words(a.fm.title), 3);
    add(words(a.fm.description), 2);
    add(words(a.body).slice(0, 400), 0.5);
    return { a, tf };
  });
  const df = new Map();
  for (const d of docs) for (const w of d.tf.keys()) df.set(w, (df.get(w) ?? 0) + 1);
  const N = docs.length;
  for (const d of docs) {
    let norm = 0;
    for (const [w, v] of d.tf) { const x = v * Math.log(1 + N / (df.get(w) ?? 1)); d.tf.set(w, x); norm += x * x; }
    d.norm = Math.sqrt(norm) || 1;
  }
  const result = {};
  for (const d of docs) {
    const a = d.a, hubA = new Set(hubs[a.slug] ?? []), tagsA = new Set(a.fm.tags ?? []);
    const scored = [];
    for (const e of docs) {
      if (e === d) continue;
      const b = e.a;
      if ((b.fm.game ?? "gta-6") !== (a.fm.game ?? "gta-6")) continue;
      let dot = 0;
      const [small, big] = d.tf.size < e.tf.size ? [d.tf, e.tf] : [e.tf, d.tf];
      for (const [w, v] of small) { const y = big.get(w); if (y) dot += v * y; }
      let s = dot / (d.norm * e.norm);
      const sharedHubs = (hubs[b.slug] ?? []).filter((h) => hubA.has(h)).length;
      s += 0.12 * sharedHubs;
      s += 0.02 * (b.fm.tags ?? []).filter((t) => tagsA.has(t)).length;
      if (a.fm.category === "guide" && b.fm.category === "guide") s += 0.04;
      // A small nudge for fresher stories so ties go to recent ones.
      s += 0.03 * Math.max(0, 1 - (Date.now() - b.pub) / (30 * 864e5));
      scored.push([s, b.slug]);
    }
    scored.sort((x, y) => y[0] - x[0]);
    result[a.slug] = scored.slice(0, n).map((x) => x[1]);
  }
  return result;
}
