// Export mehrerer eigener Aufgaben als eine Moodle-XML-Datei: alle oder eine Kategorie.
// Die im Editor geöffnete Datei kann mit ihrem aktuellen (ggf. ungespeicherten) Inhalt mitgeschickt werden.

import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { apiError, apiUser, jsonBody } from "@/lib/server/session";
import { StoreError, exportFiles } from "@/lib/server/store";
import { combineQuizXml } from "@/lib/stack/xml";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const user = await apiUser();
  if (user instanceof Response) return user;
  try {
    const body = await jsonBody<{ categoryId?: number | null; current?: { id: number | null; content: string } }>(req);
    const category = !("categoryId" in body) ? undefined : body.categoryId === null ? null : Number(body.categoryId);
    if (typeof category === "number" && !Number.isInteger(category)) throw new StoreError("server.categoryNotFound", undefined, 404);
    const files = await exportFiles(await getDb(), user.id, category);
    const cur = body.current;
    if (cur && typeof cur.content === "string") {
      if (cur.id == null) {
        // noch nicht gespeicherte Aufgabe im Editor: gehört zum eigenen Bereich und kommt dazu
        files.push({ id: 0, name: "", content: cur.content });
      } else {
        // nur eigene Dateien im gewählten Umfang ersetzen; fremde IDs werden ignoriert
        const f = files.find((x) => x.id === Number(cur.id));
        if (f) f.content = cur.content;
      }
    }
    return NextResponse.json({ xml: combineQuizXml(files), count: files.length });
  } catch (e) {
    return apiError(e);
  }
}
