// Edits instead of rewrites.
// To correct one sentence in an article that exists in several languages, the model does not return the articles again.
// It returns small edits (field, find, replace), like a patch. The output is a fraction of the tokens, and everything
// that was not mentioned is guaranteed to stay as it was.
//
//   node edits.mjs      runs the checks at the bottom
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";

/** Returns the new version, or null when an edit cannot be applied safely: the caller then asks for a full text. */
export function applyEdits(article, edits) {
  const next = { title: article.title, description: article.description, body: article.body };
  for (const { field, find, replace } of edits) {
    if (!find || next[field].split(find).length !== 2) return null;   // missing, or not unique
    next[field] = next[field].replace(find, () => replace);           // a function: "$&" in the text stays literal
  }
  for (const field of Object.keys(next)) {
    next[field] = next[field]
      .replace(/([^\s]) {2,}(?=[^\s])/g, "$1 ")   // a deleted sentence leaves a double space
      .replace(/ +\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")                 // a deleted paragraph leaves a hole
      .trim();
  }
  return next;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const article = { title: "The safe", description: "Code", body: "It opens on 12 May. Bring $5. Then leave.\n\nThen rest." };
  const edit = (find, replace) => applyEdits(article, [{ field: "body", find, replace }]);
  assert.equal(edit("12 May", "21 May").body, "It opens on 21 May. Bring $5. Then leave.\n\nThen rest.");
  assert.equal(edit("Bring $5. ", "").body, "It opens on 12 May. Then leave.\n\nThen rest.");
  assert.equal(edit("$5", "$& and $1").body.includes("$& and $1"), true);
  assert.equal(edit("Then", "Now"), null);      // twice in the text: refuse, do not guess
  assert.equal(edit("13 May", "x"), null);      // not in the text
  console.log("ok");
}
