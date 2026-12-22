"use client";

import type { QTestOutcome } from "@/lib/stack/preview";
import { useT } from "./I18nProvider";

/** Was an einem Fragetest fehlgeschlagen ist: fehlerhafte Testeingaben und je Rückmeldebaum die Gründe. */
export default function TestFailures({ outcome }: { outcome: QTestOutcome }) {
  const t = useT();
  return (
    <>
      {outcome.inputErrors.length > 0 && (
        <div className="test-fail">
          <b>{t("editor.nav.inputs")}</b>
          <ul>{outcome.inputErrors.map((e, i) => <li key={i}>{t(e)}</li>)}</ul>
        </div>
      )}
      {outcome.rows.filter((r) => !r.passed).map((r, k) => (
        <div key={k} className="test-fail">
          <b>{t("sections.tests.failedTree", { prt: r.prt })}</b>
          <ul>{r.reasons.map((m, i) => <li key={i}>{t(m)}</li>)}</ul>
          {r.path.length > 0 && (
            <div className="path">
              {t("sections.tests.failedPath", {
                path: r.path
                  .map((p) => `${t("sections.prts.node", { n: Number(p.node) + 1 })} (${t(p.result ? "sections.prts.branchTrue" : "sections.prts.branchFalse")})`)
                  .join(" → "),
              })}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
