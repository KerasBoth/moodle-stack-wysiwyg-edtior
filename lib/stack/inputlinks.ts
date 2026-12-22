// Übernahme von Eingaben: tippt man in eine Eingabe (z. B. ans1), wird der Wert
// in verknüpfte Eingaben übertragen, solange man diese nicht selbst geändert hat.
//
// Gespeichert wird das als [[javascript]]-Block im Fragetext (läuft so auch in Moodle).
// Über STACK-JS erhält der Block Spiegel-Eingaben; Änderungen daran gehen an die echten
// Felder. Die echten Felder ausgrauen kann STACK-JS nicht – das Ausgrauen (Klasse
// „stack-linked“, schreibgeschützt bis zum Hineinklicken) wirkt daher nur, wo der Block die
// echten Felder erhält (Vorschau des Editors); in Moodle trifft es nur die unsichtbaren Spiegel.

/** Ziel-Eingabe -> Quell-Eingabe */
export type InputLinks = Record<string, string>;

const MARK = "stack-editor:copy-inputs";
const BLOCK_RE = new RegExp(String.raw`\n?\[\[javascript\]\]\s*/\* ${MARK} (\{[^\n]*?\}) \*/[\s\S]*?\[\[/javascript\]\]\n?`);

/** Liest die Verknüpfungen aus dem Fragetext. */
export function readInputLinks(text: string): InputLinks {
  const m = BLOCK_RE.exec(text);
  if (!m) return {};
  try {
    const raw = JSON.parse(m[1]) as unknown;
    const out: InputLinks = {};
    if (raw && typeof raw === "object") {
      for (const [k, v] of Object.entries(raw)) if (typeof v === "string" && k !== v) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Code des [[javascript]]-Blocks (ohne {@…@}/{#…#}, damit CASText nichts ersetzt). */
export function inputLinksScript(links: InputLinks): string {
  const json = JSON.stringify(links);
  return `[[javascript]]
/* ${MARK} ${json} */
const links = ${json};
const names = [...new Set(Object.keys(links).concat(Object.values(links)))];
Promise.all(names.map((n) => stack_js.request_access_to_input(n, true))).then((ids) => {
  const el = {};
  names.forEach((n, i) => { el[n] = document.getElementById(ids[i]); });
  const linked = {};
  const show = (t) => {
    const e = el[t];
    e.classList.toggle("stack-linked", linked[t]);
    if (document.activeElement !== e) e.readOnly = linked[t];
  };
  const copy = (t) => {
    const v = el[links[t]].value;
    if (el[t].value !== v) { el[t].value = v; el[t].dispatchEvent(new Event("change", { bubbles: true })); }
  };
  const sourceChanged = (s) => {
    for (const t of Object.keys(links)) if (links[t] === s && linked[t]) { copy(t); sourceChanged(t); }
  };
  for (const t of Object.keys(links)) {
    const e = el[t];
    linked[t] = e.value === "" || e.value === el[links[t]].value;
    if (linked[t]) copy(t);
    show(t);
    e.addEventListener("input", () => { if (e.value !== el[links[t]].value) { linked[t] = false; show(t); } });
    e.addEventListener("change", () => {
      if (e.value === "" || e.value === el[links[t]].value) { linked[t] = true; copy(t); }
      else linked[t] = false;
      show(t);
    });
    e.addEventListener("focus", () => { e.readOnly = false; });
    e.addEventListener("blur", () => show(t));
  }
  for (const s of new Set(Object.values(links))) {
    el[s].addEventListener("input", () => sourceChanged(s));
    el[s].addEventListener("change", () => sourceChanged(s));
  }
});
[[/javascript]]`;
}

/** Schreibt die Verknüpfungen in den Fragetext (ersetzt den Block, entfernt ihn ohne Verknüpfungen). */
export function writeInputLinks(text: string, links: InputLinks): string {
  const clean: InputLinks = {};
  for (const [k, v] of Object.entries(links)) if (v && k !== v) clean[k] = v;
  const has = Object.keys(clean).length > 0;
  if (BLOCK_RE.test(text)) {
    return text.replace(BLOCK_RE, () => (has ? `\n${inputLinksScript(clean)}\n` : "\n"));
  }
  if (!has) return text;
  return `${text.replace(/\s*$/, "")}\n${inputLinksScript(clean)}\n`;
}

/** Würde Ziel „target“ über „source“ einen Kreis bilden? */
export function createsCycle(links: InputLinks, target: string, source: string): boolean {
  let cur: string | undefined = source;
  const seen = new Set<string>();
  while (cur && !seen.has(cur)) {
    if (cur === target) return true;
    seen.add(cur);
    cur = links[cur];
  }
  return false;
}

/** Umbenennen einer Eingabe in den Verknüpfungen. */
export function renameInLinks(links: InputLinks, from: string, to: string): InputLinks {
  const out: InputLinks = {};
  for (const [k, v] of Object.entries(links)) out[k === from ? to : k] = v === from ? to : v;
  return out;
}

/** Entfernt alle Verknüpfungen, an denen „name“ beteiligt ist. */
export function dropFromLinks(links: InputLinks, name: string): InputLinks {
  const out: InputLinks = {};
  for (const [k, v] of Object.entries(links)) if (k !== name && v !== name) out[k] = v;
  return out;
}
