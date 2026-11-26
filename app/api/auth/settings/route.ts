// Eigene Einstellungen im Benutzerprofil (z. B. automatisches Speichern).

import { NextResponse } from "next/server";
import { getDb } from "@/lib/server/db";
import { apiError, apiUser, jsonBody } from "@/lib/server/session";
import { setUserSettings, type UserSettings } from "@/lib/server/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await apiUser();
  if (user instanceof Response) return user;
  return NextResponse.json({ user });
}

export async function PATCH(req: Request) {
  const user = await apiUser();
  if (user instanceof Response) return user;
  try {
    const body = await jsonBody<UserSettings>(req);
    const settings: UserSettings = {};
    if (typeof body.autoSave === "boolean") settings.autoSave = body.autoSave;
    return NextResponse.json({ user: await setUserSettings(await getDb(), user.id, settings) });
  } catch (e) {
    return apiError(e);
  }
}
