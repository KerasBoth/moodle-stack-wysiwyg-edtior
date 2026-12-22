import { test } from "node:test";
import assert from "node:assert/strict";
import { newQuestion } from "../lib/stack/model.ts";
import { buildPreview, evaluateAllPrts, validateInput } from "../lib/stack/preview.ts";
import { normalizeStudentText } from "../lib/stack/studentinput.ts";
import { toMaxima } from "../lib/maxima/print.ts";

function preview(complexno = "i") {
  const q = newQuestion();
  q.scalars.complexno = complexno;
  return { q, b: buildPreview(q, 1) };
}

test("griechische Buchstaben als Unicode werden zu Namen, getrennt von Nachbarn", () => {
  assert.equal(normalizeStudentText("α+β"), "alpha+beta");
  assert.equal(normalizeStudentText("απ"), "alpha pi");
  assert.equal(normalizeStudentText("2πr"), "2 pi r");
  assert.equal(normalizeStudentText("sin(φ)"), "sin(phi)");
});

test("pi, e und i sind in Antworten Konstanten", () => {
  const { b } = preview();
  const name = Object.keys(b.inputs)[0];
  const v = validateInput(b, name, "2*pi*i+e^x");
  assert.ok(v.valid);
  assert.equal(toMaxima(v.value!).replace(/\s/g, ""), toMaxima(validateInput(b, name, "2*%pi*%i+%e^x").value!).replace(/\s/g, ""));
  assert.match(v.source!, /%pi/);
  // In der Variablenliste stehen nur echte Variablen
  assert.match(v.html, /\\left\[ x \\right\]/);
});

test("griechische Buchstaben erscheinen in der Variablenliste als Zeichen", () => {
  const { b } = preview();
  const name = Object.keys(b.inputs)[0];
  const v = validateInput(b, name, "α*x");
  assert.ok(v.valid);
  assert.match(v.html, /\\alpha/);
  assert.match(v.html, /\\left\[ \\alpha , x \\right\]|\\left\[ x , \\alpha \\right\]/);
});

test("Unicode-π gilt als %pi", () => {
  const { b } = preview();
  const name = Object.keys(b.inputs)[0];
  const v = validateInput(b, name, "2*π");
  assert.ok(v.valid);
  assert.match(toMaxima(v.value!), /%pi/);
});

test("complexno=j: j ist die imaginäre Einheit, i eine Variable", () => {
  const { b } = preview("j");
  const name = Object.keys(b.inputs)[0];
  assert.match(toMaxima(validateInput(b, name, "3*j").value!), /%i/);
  assert.doesNotMatch(toMaxima(validateInput(b, name, "3*i").value!), /%i/);
});

test("Antwort mit e^x besteht gegen Musterlösung %e^x", () => {
  const q = newQuestion();
  q.questionvariables = "ta1: %e^x;";
  const name = q.inputs[0].fields.name;
  q.inputs[0].fields.tans = "ta1";
  const b = buildPreview(q, 1);
  const { prts } = evaluateAllPrts(b, q, { [name]: "e^x" });
  assert.equal(prts[0].score, 1);
});
