// Kopie einer ganzen XML-Datei im eigenen Bereich anlegen.

import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { apiError, apiUser, idParam } from "@/lib/server/session";
import { copyFile } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await apiUser();
  if (user instanceof Response) return user;
  try {
    const file = await copyFile(await getDb(), user.id, idParam((await ctx.params).id));
    return NextResponse.json({ file }, { status: 201 });
  } catch (e) {
    return apiError(e);
  }
}
