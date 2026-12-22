import { test } from "node:test";
import assert from "node:assert/strict";
import { createsCycle, dropFromLinks, readInputLinks, renameInLinks, writeInputLinks } from "../lib/stack/inputlinks.ts";
import { newQuestion } from "../lib/stack/model.ts";
import { buildPreview } from "../lib/stack/preview.ts";
import { parseQuiz, writeQuiz } from "../lib/stack/xml.ts";

const TEXT = "<p>[[input:ans1]] [[validation:ans1]]</p>\n<p>[[input:ans2]] [[validation:ans2]]</p>";

test("Verknüpfungen schreiben, lesen, ändern und entfernen", () => {
  const a = writeInputLinks(TEXT, { ans2: "ans1" });
  assert.ok(a.startsWith(TEXT));
  assert.match(a, /\[\[javascript\]\][\s\S]*stack_js\.request_access_to_input[\s\S]*\[\[\/javascript\]\]\n$/);
  assert.deepEqual(readInputLinks(a), { ans2: "ans1" });
  const b = writeInputLinks(a, { ans2: "ans1", ans3: "ans1" });
  assert.equal(b.match(/\[\[javascript\]\]/g)?.length, 1);
  assert.deepEqual(readInputLinks(b), { ans2: "ans1", ans3: "ans1" });
  assert.equal(writeInputLinks(b, {}).trimEnd(), TEXT);
  assert.equal(writeInputLinks(TEXT, {}), TEXT);
  assert.deepEqual(readInputLinks(TEXT), {});
});

test("Fremde [[javascript]]-Blöcke bleiben unberührt", () => {
  const own = "[[javascript]]\nconsole.log(1);\n[[/javascript]]";
  const a = writeInputLinks(`${TEXT}\n${own}`, { ans2: "ans1" });
  assert.ok(a.includes(own));
  assert.ok(writeInputLinks(a, {}).includes(own));
});

test("Kreise, Umbenennen, Löschen", () => {
  assert.equal(createsCycle({ ans2: "ans1" }, "ans1", "ans2"), true);
  assert.equal(createsCycle({ ans2: "ans1" }, "ans3", "ans2"), false);
  assert.deepEqual(renameInLinks({ ans2: "ans1" }, "ans1", "x"), { ans2: "x" });
  assert.deepEqual(dropFromLinks({ ans2: "ans1", ans3: "ans4" }, "ans1"), { ans3: "ans4" });
});

test("Vorschau: Block erscheint nicht als „nicht unterstützt“, sondern als Skript", () => {
  const q = newQuestion();
  q.texts.questiontext.text = writeInputLinks(q.texts.questiontext.text, { ans2: "ans1" });
  const b = buildPreview(q, 1);
  assert.ok(!b.questionHtml.includes("stack-unsupported"));
  const js = b.jsx.filter((x) => x.kind === "js");
  assert.equal(js.length, 1);
  assert.match(js[0].code, /request_access_to_input/);
});

test("XML: Block bleibt beim Speichern und Einlesen erhalten", () => {
  const q = newQuestion();
  q.texts.questiontext.text = writeInputLinks(q.texts.questiontext.text, { ans2: "ans1" });
  const back = parseQuiz(writeQuiz({ items: [{ kind: "stack", q }] } as never)).items[0];
  assert.equal(back.kind, "stack");
  if (back.kind === "stack") assert.deepEqual(readInputLinks(back.q.texts.questiontext.text), { ans2: "ans1" });
});
