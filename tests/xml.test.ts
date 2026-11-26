import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { parseQuiz, writeQuiz } from "../lib/stack/xml.ts";

const strip = (x: unknown) => JSON.parse(JSON.stringify(x, (k, v) => (k === "uid" ? undefined : v)));

test("sample XML round-trips without loss", () => {
  const f = readdirSync("xml").find((x) => x.endsWith(".xml"))!;
  const src = readFileSync(`xml/${f}`, "utf8");
  const quiz = parseQuiz(src);
  assert.equal(quiz.items.length, 1);
  const it = quiz.items[0];
  assert.equal(it.kind, "stack");
  if (it.kind !== "stack") return;
  assert.equal(it.q.name, "Kurvendiskussion potenzfunktion (negativ, verschiebung)");
  assert.equal(it.q.inputs.length, 9);
  assert.equal(it.q.prts.length, 9);
  assert.equal(it.q.deployedseeds.length, 26);
  assert.equal(it.q.qtests[0].inputs.length, 7);
  assert.ok(it.q.texts.questiontext.text.includes("[[jsxgraph"));
  assert.ok(it.q.questionvariables.includes("rand_with_prohib"));
  assert.equal(it.q.comment, "question: 153936");
  const again = parseQuiz(writeQuiz(quiz));
  assert.deepEqual(strip(again), strip(quiz));
});

test("quizWithOnly keeps one question and the Moodle category before it", async () => {
  const { quizWithOnly } = await import("../lib/stack/xml.ts");
  const f = readdirSync("xml").find((x) => x.endsWith(".xml"))!;
  const one = parseQuiz(readFileSync(`xml/${f}`, "utf8")).items[0];
  const cat = (name: string) => `<question type="category"><category><text>${name}</text></category></question>`;
  const src = `<?xml version="1.0"?><quiz>${cat("$course$/A")}${cat("$course$/B")}</quiz>`;
  const [catA, catB] = parseQuiz(src).items;
  const second = structuredClone(one);
  if (second.kind === "stack") second.q.name = "Zweite";
  const quiz = { items: [catA, one, catB, second] };
  assert.deepEqual(quizWithOnly(quiz, 1).items, [catA, one]);
  assert.deepEqual(quizWithOnly(quiz, 3).items, [catB, second]);
  assert.deepEqual(quizWithOnly({ items: [one, second] }, 1).items, [second]);
  const xml = writeQuiz(quizWithOnly(quiz, 3));
  assert.ok(xml.includes("$course$/B") && !xml.includes("$course$/A"));
  assert.equal(parseQuiz(xml).items.filter((i) => i.kind === "stack").length, 1);
});

test("combineQuizXml merges files, files without a category first", async () => {
  const { combineQuizXml } = await import("../lib/stack/xml.ts");
  const f = readdirSync("xml").find((x) => x.endsWith(".xml"))!;
  const sample = readFileSync(`xml/${f}`, "utf8");
  const second = writeQuiz({ items: parseQuiz(sample).items.map((it) => (it.kind === "stack" ? { ...it, q: { ...it.q, name: "Zweite" } } : it)) });
  const withCat = `<?xml version="1.0"?>\n<quiz>\n<question type="category"><category><text>$course$/K</text></category></question>\n${second.replace(/^[\s\S]*?<quiz>|<\/quiz>\s*$/g, "")}</quiz>`;
  const single = sample.replace(/^[\s\S]*?<quiz>\s*|\s*<\/quiz>\s*$/g, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  const xml = combineQuizXml([
    { name: "a-mit-kategorie.xml", content: withCat },
    { name: "b.xml", content: sample },
    { name: "c-nur-question.xml", content: single },
    { name: "leer.xml", content: "kein xml" },
  ]);
  const items = parseQuiz(xml).items;
  const names = items.map((i) => (i.kind === "stack" ? i.q.name : "category"));
  // ohne Kategorie zuerst (b, c), dann die Datei mit Kategorie samt ihrer Aufgabe
  assert.equal(names.length, 4);
  assert.deepEqual(names.slice(2), ["category", "Zweite"]);
  assert.ok(xml.indexOf("<!-- b.xml -->") < xml.indexOf("<!-- a-mit-kategorie.xml -->"));
  assert.ok(!xml.includes("leer.xml"));
  assert.equal(combineQuizXml([]), '<?xml version="1.0" encoding="UTF-8"?>\n<quiz>\n</quiz>\n');
});
