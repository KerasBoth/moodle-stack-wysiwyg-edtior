// stack_include / stack_include_contrib wie in STACK (≥ 4.4): Erkennen und Prüfen der Anweisungen,
// Zuordnung zur Adresse. Ohne Netzwerkzugriff (das Laden steht in lib/server/includes.ts), daher testbar.
//
// STACK bearbeitet die Anweisungen vor Maxima (PHP): jede muss eine eigene Anweisung auf oberster Ebene sein,
// genau eine Zeichenkette als Argument haben und wird an ihrer Stelle durch den Code der Bibliothek ersetzt.

import type { Msg } from "../i18n/index.ts";

/** Basis der Bibliotheken aus stack/maxima/contrib (STACK lädt immer den Stand von master). */
export const CONTRIB_BASE = "https://raw.githubusercontent.com/maths/moodle-qtype_stack/master/stack/maxima/contrib/";

/**
 * Bibliotheken in stack/maxima/contrib (ohne *_test.mac und proofsamples/), für Referenz, Vervollständigung
 * und Hover. Funktionen mit Signatur laut Quelltext der Datei (Stand November 2026; [x] = optional, … = beliebig
 * viele). In matrix.mac (erzeugter Code mit Namen wie %_si1) sind die Parameternamen aus dem Code abgeleitet.
 * Beschreibungen stehen unter `reference.libraries.<id>` bzw. `reference.libraryFunctions.<name>` in lib/i18n/messages.
 */
export interface ContribLibrary {
  id: LibraryId;
  file: string;
  /** Funktionsnamen */
  functions: string[];
  /** Signatur je Funktion, z. B. rand_matrix → "rand_matrix(m, n, [k])" */
  signatures: Record<string, string>;
  /** Kompatibilitätsdatei: neuere STACK-Versionen haben die Funktionen im Kern (kein Hinweis auf fehlende Einbindung). */
  core?: boolean;
}

export type LibraryId =
  | "builder" | "chemistry" | "eigenlib" | "linearalgebra_contrib" | "matchlib" | "matrix" | "matrixfactorizations"
  | "prooflib" | "rand_matrix" | "validators" | "vectorcalculus" | "vectorgeometry" | "vectorspaces";

const lib = (id: LibraryId, sigs: string[], core = false): ContribLibrary => {
  const functions = sigs.map((s) => s.slice(0, s.indexOf("(")));
  return { id, file: `${id}.mac`, functions, signatures: Object.fromEntries(functions.map((f, i) => [f, sigs[i]])), core };
};

export const CONTRIB_LIBRARIES: ContribLibrary[] = [
  lib("builder", [
    "builder_correct(opts)", "builder_sol(opts)", "builder_add_pos(opts)", "builder_check_rules(ans, opts, rules)",
    "builder_check_present(ans, key)", "builder_check_precedes(ans, key_a, key_b)",
  ]),
  lib("chemistry", []),
  lib("eigenlib", [
    "eigenvectorp(v, M, [L])", "eigenvaluep(L, M, [v])", "get_eigenvalue(v, M)", "get_eigenvector(L, M, [orthonormalize])",
    "alg_mult(M, L)", "geo_mult(M, L)", "Rayleigh(M, v)",
  ]),
  lib("linearalgebra_contrib", [
    "c(x1, x2, …)", "r(x1, x2, …)", "vec_convert(ex)", "col_vecp(ex)", "row_vecp(ex)", "vectorp(ex)", "diagp(M)", "squarep(M)",
    "cols_to_matrix(L)", "matrix_to_cols(M)", "mat_solve(A, b, [lstsq])", "pinv(M)",
  ], true),
  lib("matchlib", [
    "match_correct(ans, steps, [rows])", "match_interpret(st, [rows])", "match_answer(ans, steps, [rows])", "group_answer(ans, steps)",
    "match_transpose(ans)", "match_decode(st, [rows])", "match_encode(steps)",
  ]),
  lib("matrix", [
    "disp_eqns(eqns, vars)", "mat_disp_eqns(A, b, vars)", "setrowmx(r, i, M)", "setcolmx(c, j, M)", "rowscale(M, i, k)",
    "columnscale(M, j, k)", "triu(M)", "tril(M)", "REFp(M, [rref])", "diagonalizablep(M)", "symp(M)", "invertiblep(M)",
    "orth_matrixp(M)", "aug(A, b)", "de_aug(M)",
  ], true),
  lib("matrixfactorizations", ["QR(M)", "SVD(M)", "SVD_red(M)", "diagonalize(M)", "get_Jordan_form(M)"]),
  lib("prooflib", [
    "proof(s1, s2, …)", "proof_iff(p1, p2)", "proof_cases(j, c1, c2, …)", "proof_ind(s, p1, p2, c)",
    "proof_display(proof, steps)", "proof_display_para(proof, steps)", "proof_parsons_interpret(st)",
    "proof_parsons_key_json(proof, steps)", "proof_assessment(sa, tal)", "proof_assessment_display(saa, pf)",
  ]),
  lib("rand_matrix", [
    "rand_matrix(m, n, [k])", "rand_invertible(n, [k])", "rand_orth(n, [k])", "rand_integer_invertible(n, [k])",
    "rand_diagonalizable(n, [k])", "rand_defective(n, [k])", "rand_diag(m, n, [k])", "rand_triu(m, n, [k])", "rand_tril(m, n, [k])",
    "rand_perm_matrix(n)", "rand_matrix_list(m, n, L)", "rand_matrix_list_no_replacement(m, n, L)",
  ]),
  lib("validators", [
    "validate_underscore(ex)", "validate_nofunctions(ex)", "validate_all_one_letter_variables(ex)", "validate_interval_syntax(ex)",
  ]),
  lib("vectorcalculus", ["grad(f, [vars])", "div(u, [vars])", "curl(u, [vars])", "dir_deriv(f, u, [vars])"]),
  lib("vectorgeometry", [
    "linear_combinationp(ex)", "constant_term(ex, [exclude_params])", "vector_parametric_parts(vec, [exclude_params])",
    "vector_parametric_display(parts)", "point_in_affine_spacep(p, parts)", "vector_in_spacep(v, dir_vecs, [allow_zero])",
  ]),
  lib("vectorspaces", [
    "unit_vecp(ex)", "proj(u, v, [sp])", "orthogonalize(L, [sp])", "normalize(M, [sp])", "lin_indp(ex)", "row_equivp(ex, ta)",
    "col_equivp(ex, ta)", "subspace_equivp(ex, ta)", "remove_dep(ex)", "basisify(M, [orth])", "rowspace(M)", "nullTspace(M)",
    "projection_matrix(M)",
  ]),
];

export const LIBRARY_BY_FILE = new Map(CONTRIB_LIBRARIES.map((l) => [l.file, l]));

/**
 * Funktionen, an denen sich eine fehlende Einbindung erkennen lässt: nur Namen mit Unterstrich
 * (rand_matrix, validate_underscore …), damit kurze Namen wie c, r, grad oder proj keine Fehlalarme geben.
 */
const LIBRARY_OF_FUNCTION = new Map(CONTRIB_LIBRARIES.filter((l) => !l.core)
  .flatMap((l) => l.functions.filter((f) => f.includes("_")).map((f) => [f, l] as const)));

/**
 * Aufrufe von Bibliotheksfunktionen ohne passende Einbindung (STACK lässt sie dann ohne Fehler unausgewertet).
 * Selbst definierte Funktionen (`name(…) :=`) zählen nicht.
 */
export function missingLibraries(code: string, includedFiles: Iterable<string>): { fn: string; file: string }[] {
  const src = code.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/"(?:[^"\\]|\\.)*"/g, '""');
  const included = new Set(includedFiles);
  const out: { fn: string; file: string }[] = [];
  const seen = new Set<string>();
  for (const m of src.matchAll(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/g)) {
    const library = LIBRARY_OF_FUNCTION.get(m[1]);
    if (!library || included.has(library.file) || seen.has(m[1])) continue;
    if (new RegExp(`\\b${m[1]}\\s*\\([^)]*\\)\\s*:=`).test(src)) continue;
    seen.add(m[1]);
    out.push({ fn: m[1], file: library.file });
  }
  return out;
}

/** Bibliothek, deren Dateiname an Position `pos` im Argument von stack_include_contrib/stack_include steht. */
export function libraryAt(lineText: string, pos: number): ContribLibrary | null {
  const re = /stack_include(?:_contrib)?\s*\(\s*"(?:contribl?:\/\/)?([^"]*)"/g;
  for (const m of lineText.matchAll(re)) {
    const start = m.index + m[0].length - 1 - m[1].length;
    if (pos >= start && pos <= start + m[1].length) return LIBRARY_BY_FILE.get(m[1]) ?? null;
  }
  return null;
}

const INCLUDE_WORD = /\bstack_include(?:_contrib)?\b/;
const INCLUDE_CALL = /^(stack_include(?:_contrib)?)\s*\(([\s\S]*)\)$/;
const STRING_LITERAL = /^"((?:[^"\\]|\\.)*)"$/;
const CONTRIB_NAME = /^[A-Za-z0-9_\-./]+\.mac$/;

export type IncludeTarget =
  /** Name in stack/maxima/contrib und die Adresse, unter der er geladen wird */
  | { kind: "contrib"; name: string; url: string }
  | { kind: "url"; url: string };

export type IncludeStatement =
  | { ok: true; fn: string; arg: string; target: IncludeTarget }
  | { ok: false; error: Msg };

/** Enthält der Code eine Einbindung (auch eine fehlerhafte)? */
export function mentionsInclude(src: string): boolean {
  return INCLUDE_WORD.test(src.replace(/\/\*[\s\S]*?\*\//g, " "));
}

/**
 * Prüft eine einzelne Anweisung (ohne abschließendes ; bzw. $).
 * `null`: keine Einbindung. Sonst die aufgelöste Adresse oder ein Fehler wie in STACK.
 */
export function parseIncludeStatement(statement: string): IncludeStatement | null {
  const s = statement.trim();
  if (!INCLUDE_WORD.test(s)) return null;
  const m = INCLUDE_CALL.exec(s);
  // Aufruf irgendwo innerhalb eines Ausdrucks (Zuweisung, if, block …)
  if (!m || !isSingleCall(m[2])) return { ok: false, error: { key: "lib.include.topLevel" } };
  const fn = m[1];
  const raw = m[2].trim();
  const lit = STRING_LITERAL.exec(raw);
  if (!lit) return { ok: false, error: { key: "lib.include.stringArgument", params: { fn } } };
  const arg = lit[1].replace(/\\(.)/g, "$1");
  const target = fn === "stack_include_contrib" ? contribTarget(arg) : resolveAddress(arg);
  return "error" in target ? { ok: false, error: target.error } : { ok: true, fn, arg, target };
}

/** Prüft, dass das Argument nicht selbst schon die Klammer schließt (z. B. `stack_include("a")+f(x)`). */
function isSingleCall(inner: string): boolean {
  let depth = 0;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (c === '"') {
      for (i++; i < inner.length && inner[i] !== '"'; i++) if (inner[i] === "\\") i++;
    } else if (c === "(" || c === "[" || c === "{") depth++;
    else if (c === ")" || c === "]" || c === "}") {
      if (--depth < 0) return false;
    }
  }
  return depth === 0;
}

function contribTarget(name: string): IncludeTarget | { error: Msg } {
  if (!CONTRIB_NAME.test(name) || name.includes("..") || name.startsWith("/")) {
    return { error: { key: "lib.include.invalidName", params: { name } } };
  }
  return { kind: "contrib", name, url: CONTRIB_BASE + name.split("/").map(encodeURIComponent).join("/") };
}

/** Adressen von stack_include: contrib://, contribl:// (hier wie contrib) oder https://. */
function resolveAddress(address: string): IncludeTarget | { error: Msg } {
  const scheme = /^([a-z]+):\/\//i.exec(address)?.[1].toLowerCase();
  if (scheme === "contrib" || scheme === "contribl") return contribTarget(address.slice(scheme.length + 3));
  if (scheme === "https") {
    const reason = unsafeUrl(address);
    return reason ? { error: { key: "lib.include.blockedUrl", params: { url: address } } } : { kind: "url", url: address };
  }
  return { error: { key: "lib.include.unsupportedAddress", params: { address } } };
}

/**
 * Einfacher Schutz davor, dass der Server über eine Einbindung interne Adressen abruft:
 * nur https, keine Zugangsdaten, keine lokalen Namen und keine IP-Adressen aus privaten Bereichen.
 * Gibt den Grund zurück oder null, wenn die Adresse erlaubt ist.
 */
export function unsafeUrl(address: string): string | null {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return "invalid";
  }
  if (url.protocol !== "https:") return "protocol";
  if (url.username || url.password) return "credentials";
  if (url.port && url.port !== "443") return "port";
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || /\.(localhost|local|internal|lan|home|arpa)$/.test(host) || (!host.includes(".") && !host.startsWith("["))) {
    return "host";
  }
  if (host.startsWith("[")) return isPublicIpv6(host.slice(1, -1)) ? null : "ip";
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (v4) return isPublicIpv4(v4.slice(1).map(Number)) ? null : "ip";
  // Rein numerische oder hexadezimale Schreibweisen (z. B. 2130706433, 0x7f.1) nicht zulassen
  if (/^[0-9.]+$/.test(host) || /^0x/i.test(host)) return "ip";
  return null;
}

function isPublicIpv4([a, b]: number[]): boolean {
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 168) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  return true;
}

function isPublicIpv6(ip: string): boolean {
  const s = ip.toLowerCase();
  if (s === "::" || s === "::1") return false;
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (mapped) return isPublicIpv4(mapped[1].split(".").map(Number));
  if (s.startsWith("::ffff:")) return false;
  const first = parseInt(s.split(":")[0] || "0", 16);
  if ((first & 0xfe00) === 0xfc00) return false; // fc00::/7
  if ((first & 0xffc0) === 0xfe80) return false; // fe80::/10
  if ((first & 0xff00) === 0xff00) return false; // Multicast
  return true;
}

/** Kurzer Name einer Einbindung für Meldungen (Dateiname bzw. Adresse). */
export function includeLabel(target: IncludeTarget): string {
  return target.kind === "contrib" ? target.name : target.url;
}

/** Namen der mit stack_include_contrib bzw. contrib:// eingebundenen Bibliotheken (Anweisungen wie von splitStatements). */
export function includedContribFiles(statements: string[]): Set<string> {
  const out = new Set<string>();
  for (const s of statements) {
    const inc = parseIncludeStatement(s);
    if (inc?.ok && inc.target.kind === "contrib") out.add(inc.target.name);
  }
  return out;
}

const LEADING_GAP = /^(?:\s+|\/\*[\s\S]*?\*\/)+/;
const LEADING_INCLUDE = /^stack_include(?:_contrib)?\s*\(\s*"(?:[^"\\]|\\.)*"\s*\)\s*[;$]/;

/**
 * Fügt `stack_include_contrib("<file>");` am Anfang der Fragevariablen ein – hinter bereits vorhandene
 * Einbindungen am Anfang, damit sie zusammenstehen. Der übrige Code bleibt unverändert.
 */
export function addContribInclude(code: string, file: string): string {
  const line = `stack_include_contrib(${JSON.stringify(file)});`;
  let pos = 0;
  let insertAt = 0;
  for (;;) {
    const gap = LEADING_GAP.exec(code.slice(pos));
    const start = pos + (gap ? gap[0].length : 0);
    const inc = LEADING_INCLUDE.exec(code.slice(start));
    if (!inc) break;
    pos = insertAt = start + inc[0].length;
  }
  if (insertAt > 0) return `${code.slice(0, insertAt)}\n${line}${code.slice(insertAt)}`;
  return code.trim() ? `${line}\n${code}` : `${line}\n`;
}
