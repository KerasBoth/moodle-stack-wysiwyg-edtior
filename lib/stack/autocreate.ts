// Legt Eingaben und PRTs an, deren Platzhalter im Text stehen, die es in der Aufgabe aber noch nicht gibt.

import { findPlaceholders } from "./castext.ts";
import { type StackQuestion, defaultInput, defaultPrt } from "./model.ts";

export type PlaceholderKind = "input" | "feedback";
export interface MissingItem { kind: PlaceholderKind; name: string }

export const itemKey = (m: MissingItem) => `${m.kind}:${m.name}`;

/** Platzhalter ohne zugehörige Eingabe bzw. PRT, in Textreihenfolge; Inhalt von [[comment]]/[[escape]] zählt nicht. */
export function undefinedPlaceholders(text: string, inputs: string[], prts: string[], kinds: PlaceholderKind[] = ["input", "feedback"]): MissingItem[] {
  const visible = text.replace(/\[\[\s*(comment|escape)\s*\]\][\s\S]*?\[\[\s*\/\1\s*\]\]/g, "");
  const out = new Map<string, MissingItem>();
  for (const { kind, name } of findPlaceholders(visible)) {
    if (kind !== "input" && kind !== "feedback") continue;
    if (!kinds.includes(kind) || !/^[A-Za-z]/.test(name)) continue;
    if ((kind === "input" ? inputs : prts).includes(name)) continue;
    out.set(`${kind}:${name}`, { kind, name });
  }
  return [...out.values()];
}

/** Platzhalter, in dem der Cursor steht (Name evtl. noch nicht fertig getippt); direkt davor oder dahinter zählt nicht. */
export function placeholderAt(text: string, pos: number): string | null {
  for (const m of text.matchAll(/\[\[\s*(input|feedback):(\w+)\s*\]\]/g)) {
    if (pos > m.index && pos < m.index + m[0].length) return `${m[1]}:${m[2]}`;
  }
  return null;
}

/** Name der Musterlösung zu einer Eingabe: ans2 → ta2, x → ta_x. */
export function teacherName(input: string): string {
  return /^ans\w+$/.test(input) ? `ta${input.slice(3)}` : `ta_${input}`;
}

/** Legt die Variable der Musterlösung an, falls sie in den Aufgabenvariablen noch fehlt. */
export function ensureTeacherVariable(q: StackQuestion, taName: string, input: string) {
  if (new RegExp(`(^|[^\\w])${taName}\\s*:`).test(q.questionvariables)) return;
  const sep = !q.questionvariables || q.questionvariables.endsWith("\n") ? "" : "\n";
  q.questionvariables += `${sep}${taName}: 0; /* Musterlösung für ${input} */\n`; // Inhalt (ins XML), nicht übersetzen
}

/** Eingabe, die ein neuer PRT auswertet: gleiche Nummer (prt2 → ans2), sonst die letzte vor dem Platzhalter, sonst die erste. */
function inputForPrt(q: StackQuestion, prt: string): string | undefined {
  const names = q.inputs.map((i) => i.fields.name);
  const num = /\d+$/.exec(prt)?.[0];
  if (num && names.includes(`ans${num}`)) return `ans${num}`;
  const ph = findPlaceholders(q.texts.questiontext.text);
  const at = ph.findIndex((p) => p.kind === "feedback" && p.name === prt);
  const before = ph.slice(0, Math.max(at, 0)).filter((p) => p.kind === "input" && names.includes(p.name));
  return before.at(-1)?.name ?? names[0];
}

/** Legt die Einträge an (ändert `q`); Eingaben zuerst, damit neue PRTs sie auswerten können. */
export function createMissing(q: StackQuestion, items: MissingItem[]) {
  for (const { kind, name } of items) {
    if (kind !== "input" || q.inputs.some((i) => i.fields.name === name)) continue;
    const ta = teacherName(name);
    q.inputs.push(defaultInput(name, ta));
    ensureTeacherVariable(q, ta, name);
  }
  for (const { kind, name } of items) {
    if (kind !== "feedback" || q.prts.some((p) => p.name === name)) continue;
    const input = inputForPrt(q, name);
    q.prts.push(defaultPrt(name, input, q.inputs.find((i) => i.fields.name === input)?.fields.tans || undefined));
  }
}
