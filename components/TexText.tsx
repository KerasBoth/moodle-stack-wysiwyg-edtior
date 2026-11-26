"use client";

// Text mit eingebettetem LaTeX (\( … \), \[ … \], $$ … $$) gesetzt anzeigen, z. B. Fragenotizen der Varianten.
// Der Text wird nicht als HTML eingesetzt; nur die Formeln ersetzt MathJax (lib/editor/mathjax.ts). Solange
// MathJax lädt oder bei einem TeX-Fehler bleibt der TeX-Code sichtbar.

import { useEffect, useRef } from "react";
import { renderTex } from "@/lib/editor/mathjax";
import { splitTex } from "@/lib/editor/texparts";

function Formula({ tex, display }: { tex: string; display: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let alive = true;
    const el = ref.current;
    if (!el) return;
    el.textContent = display ? `\\[${tex}\\]` : `\\(${tex}\\)`;
    renderTex(tex, display).then((node) => {
      if (alive && ref.current) ref.current.replaceChildren(node);
    }).catch(() => { /* TeX-Code bleibt stehen */ });
    return () => { alive = false; };
  }, [tex, display]);
  return <span ref={ref} className={`tex-inline${display ? " display" : ""}`} title={tex} />;
}

export default function TexText({ text }: { text: string }) {
  return (
    <>
      {splitTex(text).map((p, i) => (p.tex ? <Formula key={i} tex={p.text} display={p.display} /> : <span key={i}>{p.text}</span>))}
    </>
  );
}
