import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CONTRIB_BASE, CONTRIB_LIBRARIES, addContribInclude, includedContribFiles, libraryAt, mentionsInclude, missingLibraries,
  parseIncludeStatement, unsafeUrl,
} from "../lib/stack/includes.ts";
import { buildProgram, parseOutput, splitStatements } from "../lib/stack/maximaprogram.ts";
import { INCLUDE_MAX_BYTES, clearIncludeCache, resolveIncludes } from "../lib/server/includes.ts";
import { buildPreview } from "../lib/stack/preview.ts";
import { newQuestion } from "../lib/stack/model.ts";
import { type Msg, germanT } from "../lib/i18n/index.ts";
import { MESSAGES } from "../lib/i18n/messages/index.ts";

// Gekürzter Nachbau von rand_matrix.mac (Aufbau wie das Original: Kopfkommentar, Doku-Kommentare mit
// Klammern und ×, Definitionen mit „;“ abgeschlossen). Die echte Datei prüft der Test unten mit STACK_NETWORK_TESTS=1.
const RAND_MATRIX = `/*  Author …  (GPL header) */

/****************************************************************/
/*  Matrix Randomization functions for STACK                    */
/****************************************************************/

/**
 * Generates a random m×n matrix with integer entries on the interval [-k, k].
 * @param[positive integer] m the number of rows of the matrix.
 */
rand_matrix(m,n,[k]):= block([],
  if emptyp(k) then k: 1 else k: first(k),
  return(genmatrix(lambda([i, j], rand_with_step(-k,k,1)),m,n))
);

/**
 * Generates a random n×n invertible matrix with integer entries; uses "triangular; matrices".
 */
rand_invertible(n,[k]):= block([P1, P2, simp:true],
  if emptyp(k) then k: 1 else k: first(k),
  P1: genmatrix(lambda([i,j],if is(i<j) then 0 else if is(i=j) then rand_with_prohib(-k,k,[0]) else rand_with_step(-k,k,1)),n,n),
  P2: genmatrix(lambda([i,j],if is(i>j) then 0 else if is(i=j) then rand_with_prohib(-k,k,[0]) else rand_with_step(-k,k,1)),n,n),
  return(P1 . P2)
);
`;

const RAND_URL = CONTRIB_BASE + "rand_matrix.mac";

function stubFetch(files: Record<string, string | Response>) {
  const calls: string[] = [];
  const fetcher = async (url: string) => {
    calls.push(url);
    const f = files[url];
    if (f === undefined) return new Response("Not Found", { status: 404 });
    return typeof f === "string" ? new Response(f, { status: 200 }) : f;
  };
  return { fetcher, calls };
}

test("include statements are recognised and resolved like STACK", () => {
  assert.equal(parseIncludeStatement("a: 1"), null);
  assert.deepEqual(parseIncludeStatement('stack_include_contrib("rand_matrix.mac")'), {
    ok: true, fn: "stack_include_contrib", arg: "rand_matrix.mac", target: { kind: "contrib", name: "rand_matrix.mac", url: RAND_URL },
  });
  const viaScheme = parseIncludeStatement('stack_include("contrib://rand_matrix.mac")');
  assert.ok(viaScheme?.ok && viaScheme.target.url === RAND_URL);
  // contribl:// liest in STACK die lokale Datei; der Editor lädt sie wie contrib:// von GitHub
  const local = parseIncludeStatement('stack_include("contribl://proofsamples/odd-squaredodd.mac")');
  assert.ok(local?.ok && local.target.url === CONTRIB_BASE + "proofsamples/odd-squaredodd.mac");
  const https = parseIncludeStatement('stack_include("https://example.org/lib/my.mac")');
  assert.ok(https?.ok && https.target.kind === "url" && https.target.url === "https://example.org/lib/my.mac");

  const err = (s: string) => {
    const r = parseIncludeStatement(s);
    assert.ok(r && !r.ok, s);
    return r.error.key;
  };
  assert.equal(err("stack_include_contrib(name)"), "lib.include.stringArgument");
  assert.equal(err('stack_include_contrib("a.mac", "b.mac")'), "lib.include.stringArgument");
  assert.equal(err('x: stack_include_contrib("rand_matrix.mac")'), "lib.include.topLevel");
  assert.equal(err('stack_include_contrib("rand_matrix.mac")+f(x)'), "lib.include.topLevel");
  assert.equal(err('ev(stack_include_contrib("rand_matrix.mac"), simp)'), "lib.include.topLevel");
  assert.equal(err('stack_include_contrib("../secret.mac")'), "lib.include.invalidName");
  assert.equal(err('stack_include_contrib("/etc/passwd")'), "lib.include.invalidName");
  assert.equal(err('stack_include_contrib("rand_matrix.txt")'), "lib.include.invalidName");
  assert.equal(err('stack_include("http://example.org/a.mac")'), "lib.include.unsupportedAddress");
  assert.equal(err('stack_include("file:///etc/passwd")'), "lib.include.unsupportedAddress");
  assert.equal(err('stack_include("https://127.0.0.1/a.mac")'), "lib.include.blockedUrl");

  assert.ok(mentionsInclude('stack_include("x")'));
  assert.ok(!mentionsInclude('/* stack_include_contrib("matchlib.mac"); */ f(x):=x;'));
});

test("addresses of internal hosts are refused", () => {
  for (const u of [
    "https://localhost/a.mac", "https://intranet/a.mac", "https://nas.local/a.mac", "https://10.0.0.1/a.mac",
    "https://192.168.1.5/a.mac", "https://172.20.0.1/a.mac", "https://169.254.169.254/latest", "https://[::1]/a.mac",
    "https://[fd00::1]/a.mac", "https://[::ffff:127.0.0.1]/a.mac", "https://2130706433/a.mac", "https://user:pw@example.org/a.mac",
    "https://example.org:8443/a.mac", "http://example.org/a.mac",
  ]) assert.ok(unsafeUrl(u), u);
  assert.equal(unsafeUrl(RAND_URL), null);
  assert.equal(unsafeUrl("https://example.org/a.mac"), null);
  assert.equal(unsafeUrl("https://8.8.8.8/a.mac"), null);
});

test("stack_include_contrib(\"rand_matrix.mac\") is fetched and inlined in place", async () => {
  clearIncludeCache();
  const qv = 'stack_include_contrib("rand_matrix.mac");\nM: rand_invertible(3);\nA: rand_matrix(2,3,5);';
  const statements = splitStatements(qv);
  const { fetcher, calls } = stubFetch({ [RAND_URL]: RAND_MATRIX });
  const inc = await resolveIncludes(statements, fetcher);
  assert.deepEqual(inc.errors, []);
  assert.equal(inc.code.get(0), RAND_MATRIX);
  assert.deepEqual(calls, [RAND_URL]);

  const p = buildProgram({ questionvariables: qv, seed: 3, simp: true }, inc.code);
  // die Einbindung selbst geht nicht an Maxima, an ihrer Stelle stehen die Definitionen der Bibliothek
  assert.ok(!p.includes("stack_include_contrib"));
  const s0 = p.indexOf('print("STKMARK:S:0")$');
  const s1 = p.indexOf('print("STKMARK:S:1")$');
  const lib = p.slice(s0, s1);
  assert.equal(lib.split("if errcatch(").length - 1, 2);
  assert.match(lib, /\nif errcatch\(rand_matrix\(m,n,\[k\]\):= block\(\[\],/);
  assert.match(lib, /\nif errcatch\(rand_invertible\(n,\[k\]\):= block\(\[P1, P2, simp:true\],[\s\S]*return\(P1 \. P2\)\n\)\)=\[\] then print\("STKMARK:ERR"\)\$\n$/);
  assert.ok(!lib.includes("triangular") && !lib.includes("Author"), "Kommentare werden entfernt");
  assert.match(p.slice(s1), /^print\("STKMARK:S:1"\)\$\nif errcatch\(M: rand_invertible\(3\)\)=\[\]/);
  // M und A werden zurückgegeben
  assert.ok(p.includes('print("STKMARK:V:M")$') && p.includes('print("STKMARK:V:A")$'));

  // Fehler in der Bibliothek gehören zur Einbindung
  const out = ["STKMARK:S:0", "rand_with_step: undefined", "STKMARK:ERR", "STKMARK:S:1", "STKMARK:S:2", "STKMARK:S:END",
    "STKMARK:V:M", "matrix([1,2,0],[0,1,0],[1,0,1])", "STKMARK:T", "\\begin{pmatrix}…\\end{pmatrix}", "STKMARK:V:A", "A", "STKMARK:T", "A", "STKMARK:END"].join("\n");
  const r = parseOutput(out, { questionvariables: qv, seed: 3, simp: true });
  assert.deepEqual(r.errors, [{ statement: 0, source: 'stack_include_contrib("rand_matrix.mac")', message: "rand_with_step: undefined" }]);
  assert.deepEqual(r.variables.map((v) => v.name), ["M"]);

  // zweiter Aufruf aus dem Zwischenspeicher
  await resolveIncludes(statements, fetcher);
  assert.equal(calls.length, 1);
});

test("failed includes become errors of their statement, not of the request", async () => {
  clearIncludeCache();
  const big = "x".repeat(INCLUDE_MAX_BYTES + 1);
  const { fetcher } = stubFetch({
    [CONTRIB_BASE + "nested.mac"]: 'stack_include_contrib("rand_matrix.mac");\nf(x):=x;',
    [CONTRIB_BASE + "big.mac"]: big,
    ["https://example.org/moved.mac"]: new Response("", { status: 302, headers: { location: "https://127.0.0.1/inner.mac" } }),
  });
  const statements = [
    'stack_include_contrib("missing.mac")',
    'stack_include_contrib("nested.mac")',
    'stack_include_contrib("big.mac")',
    'stack_include("https://example.org/moved.mac")',
    "stack_include_contrib(x)",
    "a: 1",
  ];
  const inc = await resolveIncludes(statements, fetcher);
  assert.equal(inc.code.size, 0);
  assert.deepEqual(inc.errors.map((e) => [e.statement, typeof e.message === "string" ? e.message : e.message.key]), [
    [0, "lib.include.httpStatus"],
    [1, "lib.include.nested"],
    [2, "lib.include.tooLarge"],
    [3, "lib.include.blockedUrl"],
    [4, "lib.include.stringArgument"],
  ]);
  const thrown = await resolveIncludes(['stack_include_contrib("x.mac")'], async () => { throw new Error("getaddrinfo ENOTFOUND"); });
  assert.equal(germanT(thrown.errors[0].message as Msg),"x.mac konnte nicht geladen werden (getaddrinfo ENOTFOUND)");
  // nicht geladene Einbindungen gehen nicht an Maxima
  const p = buildProgram({ questionvariables: statements.join(";"), seed: 1, simp: true }, inc.code);
  assert.ok(!p.includes("stack_include"));
  assert.ok(p.includes("if errcatch(a: 1)=[]"));
});

test("preview: includes need the Maxima server, missing includes are flagged", () => {
  const q = newQuestion();
  q.questionvariables = 'stack_include_contrib("rand_matrix.mac");\nM: rand_invertible(3);';
  const b = buildPreview(q, 1);
  assert.equal(b.needsMaxima, true);
  const texts = b.issues.map((i) => germanT(i.message));
  assert.ok(texts.some((t) => t.includes("rand_matrix.mac") && t.includes("Maxima-Server")), texts.join("\n"));
  assert.ok(!texts.some((t) => t.includes("ohne Fehlermeldung")), texts.join("\n"));
  // mit Werten vom Maxima-Server kein Hinweis mehr
  const cas = buildPreview(q, 1, { variables: [{ name: "M", value: "matrix([1,0],[0,1])", tex: "" }], expressions: [], errors: [] });
  assert.ok(!cas.issues.some((i) => i.message.key === "lib.include.localOnly"));

  const missing = newQuestion();
  missing.questionvariables = "M: rand_invertible(3);\nv: validate_underscore(x);\nmy_f(x) := x;\ny: my_f(2);\nc: grad(x^2);";
  const m = buildPreview(missing, 1);
  const warn = m.issues.filter((i) => i.message.key === "lib.include.missing").map((i) => i.message.params);
  assert.deepEqual(warn, [{ fn: "rand_invertible", file: "rand_matrix.mac" }, { fn: "validate_underscore", file: "validators.mac" }]);

  const bad = newQuestion();
  bad.questionvariables = 'x: stack_include_contrib("rand_matrix.mac");';
  assert.ok(buildPreview(bad, 1).issues.some((i) => i.severity === "error" && i.message.key === "lib.include.topLevel"));
});

test("missing includes ignore own definitions, strings and comments", () => {
  assert.deepEqual(missingLibraries('rand_matrix(m,n) := 1; a: rand_matrix(2,2); s: "proof_display(x)"; /* match_correct(a) */', []), []);
  assert.deepEqual(missingLibraries("a: rand_matrix(2,2);", ["rand_matrix.mac"]), []);
});

test("library catalogue: completion, hover and texts in all languages", () => {
  assert.equal(CONTRIB_LIBRARIES.length, 13);
  assert.deepEqual(Object.keys(MESSAGES.de.reference.libraries).sort(), CONTRIB_LIBRARIES.map((l) => l.id).sort());
  assert.ok(CONTRIB_LIBRARIES.every((l) => l.file === `${l.id}.mac` && !l.file.endsWith("_test.mac")));
  const line = 'stack_include_contrib("rand_matrix.mac"); stack_include("contrib://validators.mac");';
  assert.equal(libraryAt(line, 25)?.id, "rand_matrix");
  assert.equal(libraryAt(line, 5), null);
  assert.equal(libraryAt(line, line.indexOf("validators") + 3)?.id, "validators");
  for (const [locale, m] of Object.entries(MESSAGES)) {
    for (const l of CONTRIB_LIBRARIES) assert.ok(m.reference.libraries[l.id], `${locale}: ${l.id}`);
    assert.ok(m.reference.fn.stack_include_contrib, locale);
  }
});

// Einmal gegen die echte Datei bei GitHub (nur mit Netz): STACK_NETWORK_TESTS=1 npm test
test("real rand_matrix.mac splits into its definitions", { skip: !process.env.STACK_NETWORK_TESTS }, async () => {
  clearIncludeCache();
  const inc = await resolveIncludes(['stack_include_contrib("rand_matrix.mac")']);
  assert.deepEqual(inc.errors, []);
  const st = splitStatements(inc.code.get(0)!);
  assert.ok(st.length >= 15, String(st.length));
  assert.ok(st.every((s) => /^rand_[a-z_]+\(.*\)\s*:=/s.test(s)), st.find((s) => !/^rand_/.test(s)) ?? "");
  assert.ok(st.some((s) => s.startsWith("rand_invertible(n,[k]):=")));
});

test("library button: adds the include at the start, after existing includes", () => {
  const add = (code: string) => addContribInclude(code, "rand_matrix.mac");
  assert.equal(add(""), 'stack_include_contrib("rand_matrix.mac");\n');
  assert.equal(add("a: rand(5);"), 'stack_include_contrib("rand_matrix.mac");\na: rand(5);');
  assert.equal(
    add('stack_include_contrib("validators.mac");\n/* Daten */\na: 1;'),
    'stack_include_contrib("validators.mac");\nstack_include_contrib("rand_matrix.mac");\n/* Daten */\na: 1;',
  );
  assert.equal(
    add('/* Kopf */\nstack_include("contrib://eigenlib.mac")$\n\nM: 1;'),
    '/* Kopf */\nstack_include("contrib://eigenlib.mac")$\nstack_include_contrib("rand_matrix.mac");\n\nM: 1;',
  );
  // Einbindungen weiter unten zählen nicht zum Anfang
  assert.equal(add('a: 1;\nstack_include_contrib("x.mac");'), 'stack_include_contrib("rand_matrix.mac");\na: 1;\nstack_include_contrib("x.mac");');
});

test("library button: recognises included contrib libraries", () => {
  const code = 'stack_include_contrib("rand_matrix.mac");\nstack_include("contrib://eigenlib.mac");\nstack_include("https://example.org/x.mac");\nM: rand_invertible(3);';
  assert.deepEqual([...includedContribFiles(splitStatements(code))].sort(), ["eigenlib.mac", "rand_matrix.mac"]);
  const added = addContribInclude(code, "validators.mac");
  assert.ok(includedContribFiles(splitStatements(added)).has("validators.mac"));
  assert.equal(parseIncludeStatement(splitStatements(added)[2])?.ok, true);
});

test("library functions: every function has a signature and a description in every language", () => {
  const all = CONTRIB_LIBRARIES.flatMap((l) => l.functions);
  assert.equal(new Set(all).size, all.length, "Funktionsname doppelt");
  for (const l of CONTRIB_LIBRARIES) {
    for (const fn of l.functions) assert.ok(l.signatures[fn]?.startsWith(`${fn}(`), `${fn}: ${l.signatures[fn]}`);
  }
  for (const [locale, m] of Object.entries(MESSAGES)) {
    const texts = m.reference.libraryFunctions as Record<string, string>;
    assert.deepEqual(Object.keys(texts).sort(), [...all].sort(), locale);
    for (const fn of all) assert.ok(texts[fn].length > 10, `${locale}: ${fn}`);
  }
});
