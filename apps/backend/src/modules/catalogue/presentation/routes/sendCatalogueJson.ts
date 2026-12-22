import { Request, Response } from "express";
import { gzip } from "zlib";
import { promisify } from "util";
const compress = promisify(gzip);

// Reduce catalogue metadata transfer without changing the existing response contract.
export async function sendCatalogueJson(req: Request, res: Response, payload: unknown) {
  const body = JSON.stringify(payload);
  res.set("Cache-Control", "private, no-store").vary("Accept-Encoding");
  if (req.headers["accept-encoding"] && req.acceptsEncodings("gzip") && Buffer.byteLength(body) >= 16_384) {
    const zipped = await compress(body, { level: 4 });
    return res.type("json").set("Content-Encoding", "gzip").send(zipped);
  }
  return res.type("json").send(body);
}
