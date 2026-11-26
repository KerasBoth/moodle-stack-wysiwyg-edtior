// Lädt die mit stack_include/stack_include_contrib eingebundenen Bibliotheken für den Maxima-Server.
// STACK erledigt das vor Maxima (PHP); goemaxima kennt die Funktionen nicht. Deshalb setzt der Editor
// den Code selbst ein (siehe buildProgram). Fehler gehören zur jeweiligen Anweisung, nicht zur ganzen Anfrage.

import type { Msg } from "../i18n/index.ts";
import { type IncludeTarget, includeLabel, mentionsInclude, parseIncludeStatement, unsafeUrl } from "../stack/includes.ts";
import type { CasError } from "../stack/maximaprogram.ts";

export const INCLUDE_TIMEOUT = 10_000;
export const INCLUDE_MAX_BYTES = 1_000_000;
const CACHE_TTL = 60 * 60 * 1000;
const CACHE_MAX = 50;
const MAX_REDIRECTS = 3;

type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

const cache = new Map<string, { code: string; expires: number }>();

/** Leert den Zwischenspeicher (für Tests). */
export function clearIncludeCache() {
  cache.clear();
}

class IncludeFailure extends Error {
  readonly msg: Msg;
  constructor(msg: Msg) {
    super(msg.key);
    this.msg = msg;
  }
}

export interface ResolvedIncludes {
  /** Code je Anweisungsnummer, für buildProgram */
  code: Map<number, string>;
  errors: CasError[];
}

/** Sucht die Einbindungen unter den Anweisungen und lädt sie (parallel, mit Zwischenspeicher). */
export async function resolveIncludes(statements: string[], fetcher: Fetcher = fetch): Promise<ResolvedIncludes> {
  const code = new Map<number, string>();
  const errors: CasError[] = [];
  await Promise.all(statements.map(async (source, statement) => {
    const inc = parseIncludeStatement(source);
    if (!inc) return;
    if (!inc.ok) {
      errors.push({ statement, source, message: inc.error });
      return;
    }
    try {
      const text = await load(inc.target, fetcher);
      if (mentionsInclude(text)) throw new IncludeFailure({ key: "lib.include.nested", params: { name: includeLabel(inc.target) } });
      code.set(statement, text);
    } catch (e) {
      const message: Msg = e instanceof IncludeFailure
        ? e.msg
        : { key: "lib.include.fetchFailed", params: { name: includeLabel(inc.target), reason: e instanceof Error ? e.message : String(e) } };
      errors.push({ statement, source, message });
    }
  }));
  errors.sort((a, b) => a.statement - b.statement);
  return { code, errors };
}

async function load(target: IncludeTarget, fetcher: Fetcher): Promise<string> {
  const now = Date.now();
  const hit = cache.get(target.url);
  if (hit && hit.expires > now) return hit.code;
  const text = await download(target, fetcher);
  cache.delete(target.url);
  cache.set(target.url, { code: text, expires: now + CACHE_TTL });
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return text;
}

async function download(target: IncludeTarget, fetcher: Fetcher): Promise<string> {
  const name = includeLabel(target);
  let url = target.url;
  for (let hop = 0; ; hop++) {
    let res: Response;
    try {
      // Weiterleitungen selbst verfolgen, damit auch das Ziel geprüft wird
      res = await fetcher(url, { redirect: "manual", signal: AbortSignal.timeout(INCLUDE_TIMEOUT), cache: "no-store" });
    } catch (e) {
      if (e instanceof Error && e.name === "TimeoutError") throw new IncludeFailure({ key: "lib.include.timeout", params: { name } });
      throw e;
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      const next = new URL(res.headers.get("location")!, url).href;
      if (hop >= MAX_REDIRECTS || unsafeUrl(next)) throw new IncludeFailure({ key: "lib.include.blockedUrl", params: { url: next } });
      url = next;
      continue;
    }
    if (!res.ok) throw new IncludeFailure({ key: "lib.include.httpStatus", params: { name, status: res.status } });
    return readLimited(res, name);
  }
}

async function readLimited(res: Response, name: string): Promise<string> {
  const tooLarge = () => new IncludeFailure({ key: "lib.include.tooLarge", params: { name, max: `${INCLUDE_MAX_BYTES / 1_000_000} MB` } });
  if (Number(res.headers.get("content-length")) > INCLUDE_MAX_BYTES) throw tooLarge();
  if (!res.body) return "";
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > INCLUDE_MAX_BYTES) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}
