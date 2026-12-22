import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseQuiz } from "../lib/stack/xml.ts";
import { buildPreview, evaluateAllPrts, hintAnswers, runQuestionTests, validateInput } from "../lib/stack/preview.ts";
import type { StackQuestion } from "../lib/stack/model.ts";

function sample(): StackQuestion {
  const f = readdirSync("xml").find((x) => x.endsWith(".xml"))!;
  const it = parseQuiz(readFileSync(`xml/${f}`, "utf8")).items[0];
  if (it.kind !== "stack") throw new Error();
  return it.q;
}

test("preview renders question text", () => {
  const q = sample();
  const b = buildPreview(q, 455498905);
  assert.ok(b.questionHtml.includes('data-stack-input="ans9"'));
  assert.ok(b.questionHtml.includes("<select"));
  assert.equal(b.jsx.length, 1);
  assert.ok(!b.jsx[0].code.includes("{#"), "jsx substituted");
  assert.deepEqual(b.issues.filter((i) => i.severity === "error"), []);
  assert.ok(!/\{@/.test(b.questionHtml));
});

test("question tests pass for several seeds", () => {
  const q = sample();
  for (const seed of q.deployedseeds.slice(0, 8).map(Number)) {
    const b = buildPreview(q, seed);
    const out = runQuestionTests(q, b);
    for (const o of out) assert.ok(o.passed, `seed ${seed}: ${JSON.stringify(o.rows.filter((r) => !r.passed))}`);
  }
});

test("student answers are validated and graded", () => {
  const q = sample();
  const b = buildPreview(q, 1);
  const quer = b.env.vars.get("quer")!;
  const qv = quer.k === "num" ? quer.n : NaN;
  const v = validateInput(b, "ans9", `x#${-qv}`);
  assert.ok(v.valid, v.html);
  const { prts } = evaluateAllPrts(b, q, { ans9: `x#${-qv}`, ans4: `${-qv}` , ans3: "1000" });
  const p9 = prts.find((p) => p.name === "prt9")!;
  assert.equal(p9.score, 1);
  assert.equal(prts.find((p) => p.name === "prt4")!.score, 1);
  assert.equal(prts.find((p) => p.name === "prt3")!.score, 0);
  assert.ok(!validateInput(b, "ans4", "quer").valid, "teacher var forbidden");
  assert.ok(!validateInput(b, "ans4", "1.5").valid, "float forbidden");
});

test("failed question tests name the tree and the reason", () => {
  const q = sample();
  const seed = Number(q.deployedseeds[0]);
  const run = () => runQuestionTests(q, buildPreview(q, seed))[0];
  const tc = q.qtests[0];
  const ex = tc.expected[0];
  assert.deepEqual(run().rows.flatMap((r) => r.reasons), [], "passed: no reasons");

  const score = Number(ex.expectedscore);
  ex.expectedscore = "0.5000000";
  ex.expectedanswernote = "other-note";
  let failed = run().rows.filter((r) => !r.passed);
  assert.deepEqual(failed.map((r) => r.prt), [ex.name]);
  assert.deepEqual(failed[0].reasons.map((m) => m.key), ["lib.preview.testScore", "lib.preview.testNote"]);
  assert.deepEqual(failed[0].reasons[0].params, { expected: "0.5", actual: String(score) });
  assert.ok(failed[0].path.length > 0);

  tc.inputs = [];
  failed = run().rows.filter((r) => r.prt === ex.name);
  assert.deepEqual(failed[0].reasons.map((m) => m.key), ["lib.preview.testNotEvaluated"]);
  assert.ok(failed[0].reasons[0].params?.inputs);

  ex.name = "missing";
  assert.deepEqual(run().rows[0].reasons, [{ key: "lib.preview.prtNotFound" }]);
});

function withHint(type: string, syntaxhint: string, syntaxattribute: string, tans = "1", vars = "") {
  const q = sample();
  q.questionvariables = vars;
  q.inputs = [q.inputs[0]];
  Object.assign(q.inputs[0].fields, { name: "ans1", type, tans, syntaxhint, syntaxattribute });
  q.texts.questiontext.text = "[[input:ans1]] [[validation:ans1]]";
  return buildPreview(q, 1);
}

test("syntax hint appears as value or placeholder", () => {
  const v = withHint("algebraic", 'x^2+?*x<"1', "0");
  assert.match(v.questionHtml, / value="x\^2\+\?\*x&lt;&quot;1"/);
  assert.deepEqual(hintAnswers(v), { ans1: 'x^2+?*x<"1' });
  const p = withHint("algebraic", "a+b", "1");
  assert.match(p.questionHtml, / placeholder="a\+b"/);
  assert.deepEqual(hintAnswers(p), {});
  assert.ok(!/ (value|placeholder)=/.test(withHint("algebraic", "", "0").questionHtml));
  assert.ok(!/ (value|placeholder)=/.test(withHint("singlechar", "x", "0").questionHtml));
});

test("syntax hint is evaluated as plain castext", () => {
  assert.match(withHint("algebraic", "{#n#}*x", "0", "1", "n:3;").questionHtml, / value="3\*x"/);
  assert.match(withHint("algebraic", "{@s@}", "0", "1", 's:"m*x<c";').questionHtml, / value="m\*x&lt;c"/);
  const bad = withHint("algebraic", "{#1/0#}", "0");
  assert.ok(bad.issues.some((i) => i.area === "input" && i.name === "ans1" && i.severity === "error"));
  assert.ok(!bad.questionHtml.includes("stack-error"));
});

test("syntax hint for matrix, textarea, equiv and notes", () => {
  const m = withHint("matrix", "matrix([f(1,2),?],[?,0])", "0", "matrix([1,2],[3,4])");
  assert.deepEqual(m.inputs.ans1.hint?.raw, [["f(1,2)", "?"], ["?", "0"]]);
  assert.match(m.questionHtml, /data-r="0" data-c="0" value="f\(1,2\)"/);
  assert.match(withHint("matrix", "{#zeromatrix(2,2)#}", "1", "matrix([1,2],[3,4])").questionHtml, /data-r="1" data-c="1" placeholder="0"/);
  assert.match(withHint("textarea", "[x=?,y=%pi]", "0", "[1]").questionHtml, />\nx=\?\ny=pi<\/textarea>/);
  assert.match(withHint("textarea", "[x=?,y=?]", "1", "[1]").questionHtml, /placeholder="x=\?\ny=\?"><\/textarea>/);
  assert.match(withHint("equiv", "firstline", "0", "[x^2=4,x=2]").questionHtml, />\nx\^2 ?= ?4<\/textarea>/);
  assert.match(withHint("notes", "Weil …", "1").questionHtml, />\nWeil …<\/textarea>/);
});
