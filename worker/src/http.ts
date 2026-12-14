import type { Env } from "./index";

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly mesaj: string,
  ) {
    super(code);
  }
}

export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export function error(status: number, code: string, mesaj: string): Response {
  return json({ error: code, mesaj }, status);
}

/** Adds CORS headers when the request Origin is in ALLOWED_ORIGINS; otherwise leaves the response without them. */
export function withCors(req: Request, res: Response, env: Pick<Env, "ALLOWED_ORIGINS">): Response {
  const out = new Response(res.body, res);
  out.headers.append("Vary", "Origin");
  const origin = req.headers.get("Origin");
  if (origin && env.ALLOWED_ORIGINS.split(",").map((o) => o.trim()).includes(origin)) {
    out.headers.set("Access-Control-Allow-Origin", origin);
    out.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    out.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    out.headers.set("Access-Control-Max-Age", "86400");
  }
  return out;
}

/** Reads and parses a JSON body, never buffering more than maxBytes (counted while streaming). */
export async function readJson<T>(req: Request, maxBytes: number): Promise<T> {
  const tooBig = () => new HttpError(413, "payload_too_large", "Cererea este prea mare.");
  const declared = Number(req.headers.get("Content-Length"));
  if (declared > maxBytes) throw tooBig();

  const reader = req.body?.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  if (reader) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        throw tooBig();
      }
      chunks.push(value);
    }
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(all)) as T;
  } catch {
    throw new HttpError(400, "invalid_json", "Cererea nu este JSON valid.");
  }
}
