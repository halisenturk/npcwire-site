// Split rendered article HTML right after its n-th top-level paragraph, so a box
// ("Also read") can sit between the intro and the rest. Returns null when there are too few.
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

export function topLevelParagraphEnds(html: string): number[] {
  const ends: number[] = [];
  const re = /<!--[\s\S]*?-->|<\/?([a-zA-Z][\w-]*)\b[^>]*?(\/?)>/g;
  let depth = 0, m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (!m[1]) continue;
    const tag = m[1].toLowerCase(), closing = m[0][1] === "/", selfClose = m[2] === "/" || VOID.has(tag);
    if (closing) { depth--; if (depth === 0 && tag === "p") ends.push(re.lastIndex); }
    else if (!selfClose) depth++;
  }
  return ends;
}

export function splitAfterParagraph(html: string, n: number): [string, string] | null {
  const ends = topLevelParagraphEnds(html);
  if (ends.length < n || n < 1) return null;
  const at = ends[n - 1];
  return [html.slice(0, at), html.slice(at)];
}
