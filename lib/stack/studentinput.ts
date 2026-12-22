// Aufbereitung von Antworten der Lernenden wie in STACK:
// – griechische Buchstaben als Unicode (α, π …) werden zu Maxima-Namen (alpha, pi …),
// – pi, e und die imaginäre Einheit (i bzw. j, je nach Option „complexno“) werden zu %pi, %e, %i.
// Für Maxima-Code der Lehrkraft gilt das nicht: dort sind pi, e, i gewöhnliche Variablen.

import type { Expr } from "../maxima/types.ts";

const GREEK_LETTERS: Record<string, string> = {
  α: "alpha", β: "beta", γ: "gamma", δ: "delta", ε: "epsilon", ϵ: "epsilon", ζ: "zeta", η: "eta",
  θ: "theta", ϑ: "theta", ι: "iota", κ: "kappa", λ: "lambda", μ: "mu", ν: "nu", ξ: "xi", ο: "omicron",
  π: "pi", ϖ: "pi", ρ: "rho", σ: "sigma", ς: "sigma", τ: "tau", υ: "upsilon", φ: "phi", ϕ: "phi",
  χ: "chi", ψ: "psi", ω: "omega",
  Γ: "Gamma", Δ: "Delta", Θ: "Theta", Λ: "Lambda", Ξ: "Xi", Π: "Pi", Σ: "Sigma", Υ: "Upsilon",
  Φ: "Phi", Ψ: "Psi", Ω: "Omega",
};
const WORD_CHAR = /[A-Za-z0-9_%]/;

/** Griechische Buchstaben → Namen; an Nachbarbuchstaben mit Leerzeichen getrennt („απ“ → „alpha pi“, nicht „alphapi“). */
export function normalizeStudentText(src: string): string {
  let out = "";
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    const name = GREEK_LETTERS[ch];
    if (!name) { out += ch; continue; }
    if (out && WORD_CHAR.test(out[out.length - 1])) out += " ";
    out += name;
    if (i + 1 < src.length && WORD_CHAR.test(src[i + 1])) out += " ";
  }
  return out;
}

/** Namen, die in Antworten als Konstante gelten. */
export function studentConstants(complexno: string): Record<string, string> {
  const c: Record<string, string> = { pi: "%pi", e: "%e" };
  if (complexno === "i") c.i = "%i";
  if (complexno === "j") c.j = "%i";
  return c;
}

/** Ersetzt pi, e, i (bzw. j) durch die Konstanten; Funktionsnamen (z. B. e(x)) bleiben. */
export function applyStudentConstants(e: Expr, map: Record<string, string>): Expr {
  const go = (x: Expr): Expr => {
    switch (x.k) {
      case "sym": return map[x.name] ? { k: "sym", name: map[x.name] } : x;
      case "list": case "set": case "seq": return { ...x, items: x.items.map(go) };
      case "op": return { ...x, args: x.args.map(go) };
      case "call": return { ...x, args: x.args.map(go) };
      case "index": return { ...x, target: go(x.target), idx: x.idx.map(go) };
      case "if": return { ...x, conds: x.conds.map(go), thens: x.thens.map(go), els: x.els && go(x.els) };
      case "quote": return { ...x, e: go(x.e) };
      default: return x;
    }
  };
  return go(e);
}
