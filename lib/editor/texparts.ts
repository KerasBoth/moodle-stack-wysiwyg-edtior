// Text mit eingebettetem LaTeX in Textstücke und Formeln zerlegen (für components/TexText.tsx).

export type TexPart = { tex: false; text: string } | { tex: true; text: string; display: boolean };

/** Zerlegt Text in Textstücke und Formeln. */
export function splitTex(src: string): TexPart[] {
  const out: TexPart[] = [];
  const re = /\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]|\$\$([\s\S]*?)\$\$/g;
  let last = 0;
  for (const m of src.matchAll(re)) {
    if (m.index > last) out.push({ tex: false, text: src.slice(last, m.index) });
    if (m[1] !== undefined) out.push({ tex: true, text: m[1], display: false });
    else out.push({ tex: true, text: m[2] ?? m[3] ?? "", display: true });
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push({ tex: false, text: src.slice(last) });
  return out;
}
