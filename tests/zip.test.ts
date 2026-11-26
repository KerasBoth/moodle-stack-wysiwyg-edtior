import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import zlib from "node:zlib";
import { buildZip, crc32 } from "../lib/zip.ts";
import { parseQuiz, splitIntoQuestionFiles, writeQuiz } from "../lib/stack/xml.ts";

/** Liest ein ZIP (ohne Kompression) über das zentrale Verzeichnis wieder ein. */
function readZip(zip: Uint8Array): { name: string; data: string; crcOk: boolean }[] {
  const v = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const end = zip.length - 22;
  assert.equal(v.getUint32(end, true), 0x06054b50);
  const count = v.getUint16(end + 10, true);
  let p = v.getUint32(end + 16, true);
  const dec = new TextDecoder();
  const out = [];
  for (let i = 0; i < count; i++) {
    assert.equal(v.getUint32(p, true), 0x02014b50);
    const crc = v.getUint32(p + 16, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const offset = v.getUint32(p + 42, true);
    const name = dec.decode(zip.subarray(p + 46, p + 46 + nameLen));
    assert.equal(v.getUint32(offset, true), 0x04034b50);
    const localNameLen = v.getUint16(offset + 26, true);
    const data = zip.subarray(offset + 30 + localNameLen, offset + 30 + localNameLen + size);
    out.push({ name, data: dec.decode(data), crcOk: zlib.crc32(data) === crc });
    p += 46 + nameLen;
  }
  return out;
}

test("crc32 matches zlib", () => {
  const data = new TextEncoder().encode("Kurvendiskussion äöü ∑");
  assert.equal(crc32(data), zlib.crc32(data));
  assert.equal(crc32(new Uint8Array()), 0);
});

test("buildZip writes readable entries with UTF-8 names", () => {
  const zip = buildZip([{ name: "a.xml", data: "<quiz/>" }, { name: "Übung-ä.xml", data: "äöü" }], new Date(2026, 10, 26, 12, 30));
  const entries = readZip(zip);
  assert.deepEqual(entries.map((e) => [e.name, e.data, e.crcOk]), [["a.xml", "<quiz/>", true], ["Übung-ä.xml", "äöü", true]]);
  assert.equal(readZip(buildZip([])).length, 0);
});

test("splitIntoQuestionFiles: one file per question, numbered names, category kept", () => {
  const f = readdirSync("xml").find((x) => x.endsWith(".xml"))!;
  const sample = readFileSync(`xml/${f}`, "utf8");
  const one = parseQuiz(sample).items[0];
  const cat = parseQuiz('<quiz><question type="category"><category><text>$course$/K</text></category></question></quiz>').items[0];
  const two = writeQuiz({ items: [cat, one, structuredClone(one)] });
  const parts = splitIntoQuestionFiles([{ name: "x.xml", content: two }, { name: "kaputt.xml", content: "kein xml" }]);
  const name = one.kind === "stack" ? one.q.name : "";
  assert.equal(parts.length, 3);
  assert.equal(parts[1].name.replace(/\.xml$/, ""), `${parts[0].name.replace(/\.xml$/, "")}-2`);
  assert.equal(parts[2].name, "kaputt.xml");
  for (const p of parts.slice(0, 2)) {
    const items = parseQuiz(p.content).items;
    assert.deepEqual(items.map((i) => i.kind), ["raw", "stack"]);
    assert.ok(p.content.includes("$course$/K"));
    assert.equal(items[1].kind === "stack" && items[1].q.name, name);
  }
});
