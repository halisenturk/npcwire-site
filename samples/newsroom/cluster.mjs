// Groups feed items that report the same story, then keeps only stories covered by several outlets.
// Plain word overlap, no model: it runs before any paid API call, so it also decides what is worth paying for.
//
//   node cluster.mjs      small demo with invented headlines
import { fileURLToPath } from "node:url";

const STOP = new Set(("a an and are as at be but by can for from has have how in is it its of on or that the this to "
  + "was what when where which who why will with you your new now all more get gets").split(" "));

export const words = (title) => new Set(title.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/)
  .filter((w) => w.length > 2 && !STOP.has(w)));

/** Share of the shorter headline's keywords that both headlines have. Short headlines must not match everything. */
export function similar(a, b) {
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  const ratio = shared / Math.max(1, Math.min(a.size, b.size));
  return shared >= 3 || (shared >= 2 && ratio >= 0.5) ? ratio : 0;
}

/** items: [{ source, title, url, date }] → groups, the most widely reported first. One item per outlet. */
export function cluster(items) {
  const groups = [];
  for (const item of [...items].sort((a, b) => b.date - a.date)) {
    const w = words(item.title);
    const group = groups.find((g) => similar(g.words, w) >= 0.5);
    if (!group) groups.push({ words: w, items: [item] });
    else if (!group.items.some((x) => x.source === item.source)) group.items.push(item);
  }
  return groups.sort((a, b) => b.items.length - a.items.length || b.items[0].date - a.items[0].date);
}

/** A story from one outlet would only be a retelling of that page: require several, and skip what we already covered. */
export function worthWriting(groups, alreadyCovered = [], minOutlets = 2) {
  return groups.filter((g) => g.items.length >= minOutlets && !alreadyCovered.some((w) => similar(w, g.words) >= 0.6));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = (h) => Date.UTC(2026, 0, 1, h);
  const items = [
    { source: "Outlet A", title: "Where to find every hidden lighthouse in Example Game", date: at(9) },
    { source: "Outlet B", title: "Example Game: all hidden lighthouse locations", date: at(8) },
    { source: "Outlet A", title: "Example Game hidden lighthouse map updated", date: at(7) },   // same outlet: not counted twice
    { source: "Outlet C", title: "Studio boss talks about crunch", date: at(6) },               // one outlet: skipped
  ];
  for (const g of worthWriting(cluster(items))) console.log(g.items.map((i) => i.source).join(" + "), "→", g.items[0].title);
}
