import { test } from "node:test";
import assert from "node:assert/strict";
import { createMissing, placeholderAt, teacherName, undefinedPlaceholders } from "../lib/stack/autocreate.ts";
import { newQuestion } from "../lib/stack/model.ts";
import { buildPreview } from "../lib/stack/preview.ts";

const missing = (q: ReturnType<typeof newQuestion>) =>
  undefinedPlaceholders(q.texts.questiontext.text, q.inputs.map((i) => i.fields.name), q.prts.map((p) => p.name));

test("fehlende Eingaben und PRTs samt Musterlösung anlegen", () => {
  const q = newQuestion();
  assert.deepEqual(missing(q), []);
  q.texts.questiontext.text += "\n[[feedback:prt2]] [[input:ans2]] [[validation:ans2]] [[ input:x ]] [[input:ans2]] [[feedback:pruef]]";
  createMissing(q, missing(q));
  assert.deepEqual(q.inputs.map((i) => [i.fields.name, i.fields.tans]), [["ans1", "ta1"], ["ans2", "ta2"], ["x", "ta_x"]]);
  assert.match(q.questionvariables, /ta1: a\+b;\nta2: 0;.*\nta_x: 0;.*\n$/);
  // prt2 → ans2 (gleiche Nummer), pruef → letzte Eingabe davor
  assert.deepEqual(q.prts.slice(1).map((p) => [p.name, p.nodes[0].fields.sans, p.nodes[0].fields.tans]), [["prt2", "ans2", "ta2"], ["pruef", "ans2", "ta2"]]);
  assert.deepEqual(missing(q), []);
  assert.deepEqual(buildPreview(q, 1).issues.filter((i) => i.severity === "error"), []);
});

test("vorhandene Einträge und Variablen bleiben unverändert", () => {
  const q = newQuestion();
  q.questionvariables += "\nta2: 7;";
  const vars = q.questionvariables;
  createMissing(q, [{ kind: "input", name: "ans1" }, { kind: "input", name: "ans2" }, { kind: "feedback", name: "prt1" }]);
  assert.equal(q.questionvariables, vars);
  assert.equal(q.inputs.length, 2);
  assert.equal(q.prts.length, 1);
});

test("Kommentare, unfertige und ungültige Platzhalter zählen nicht", () => {
  assert.deepEqual(undefinedPlaceholders("[[comment]] [[input:a]] [[/comment]] [[escape]][[feedback:b]][[/escape]] [[input:]] [[input:c [[input:1x]]", [], []), []);
  assert.deepEqual(undefinedPlaceholders("[[input:a]] [[feedback:p]]", [], [], ["feedback"]), [{ kind: "feedback", name: "p" }]);
});

test("Platzhalter am Cursor", () => {
  const s = "x[[input:ans2]]y";
  assert.equal(placeholderAt(s, 1), null);
  assert.equal(placeholderAt(s, 13), "input:ans2");
  assert.equal(placeholderAt(s, 15), null);
  assert.equal(teacherName("ans"), "ta_ans");
});
