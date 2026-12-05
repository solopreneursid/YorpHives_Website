// All writes are immutable build-generated engine chunks. No upload API or user input.
async function partBytes(part, env, origin) {
  if (!env.PREVIEW_ENGINES) throw new Error("Missing preview R2 binding");
  try {
    const hit = await env.PREVIEW_ENGINES.get(part.key);
    if (hit && hit.size === part.size) return new Uint8Array(await hit.arrayBuffer());
  } catch (error) { console.warn("Engine R2 read failed", part.key, String(error)); }
  const response = await env.ASSETS.fetch(new Request(new URL(part.path, origin)));
  if (!response.ok) throw new Error("Missing engine seed");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength !== part.size) throw new Error("Engine seed size mismatch");
  // R2 verifies SHA-256; conditional write avoids replacing existing objects.
  try {
    await env.PREVIEW_ENGINES.put(part.key, bytes, {
      onlyIf: { etagDoesNotMatch: "*" }, sha256: part.sha256,
      httpMetadata: { contentType: "application/octet-stream" }
    });
  } catch (error) { console.warn("Engine R2 seed failed", part.key, String(error)); }
  return bytes;
}
function rangeOf(value, size) {
  if (!value) return [0, size - 1];
  const match = /^bytes=(\d*)-(\d*)$/.exec(value);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return Number.isSafeInteger(start) && Number.isSafeInteger(end) && start >= 0 && end >= start && start < size ? [start,end] : null;
}
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const entry = Object.hasOwn(ENGINES, url.pathname) ? ENGINES[url.pathname] : null;
    if (!entry) return env.ASSETS.fetch(request);
    if (!["GET","HEAD"].includes(request.method)) return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
    const headers = new Headers({"Content-Type":entry.mime,"Accept-Ranges":"bytes",
      "ETag":'"'+entry.sha256+'"',"Cache-Control":"public, max-age=86400",
      "X-Robots-Tag":"noindex, nofollow","X-Content-Type-Options":"nosniff",
      "Cross-Origin-Resource-Policy":"same-origin","Cross-Origin-Embedder-Policy":"credentialless",
      "X-Yorp-Engine-Delivery":"r2-read-through"});
    if (!env.PREVIEW_ENGINES) return new Response("Preview engine storage is not configured",{status:503});
    const requested = request.headers.get("Range");
    const range = rangeOf(requested,entry.size);
    if (!range) { headers.set("Content-Range","bytes */"+entry.size);return new Response(null,{status:416,headers}); }
    const [start,end] = range;
    if (!requested && request.headers.get("If-None-Match") === headers.get("ETag")) return new Response(null,{status:304,headers});
    const length = end-start+1;
    headers.set("Content-Length",String(length));
    if (requested) headers.set("Content-Range",`bytes ${start}-${end}/${entry.size}`);
    const status = requested ? 206 : 200;
    if (request.method === "HEAD") return new Response(null,{status,headers});
    const selected = []; let offset = 0;
    for (const part of entry.parts) {
      const last = offset + part.size - 1;
      if (start <= last && end >= offset) selected.push({part,from:Math.max(0,start-offset),to:Math.min(part.size,end-offset+1)});
      offset += part.size;
    }
    // Stream one 8 MiB part at a time; preserve the exact original asset bytes and URL.
    const stream = new FixedLengthStream(length);
    const writer = stream.writable.getWriter();
    ctx.waitUntil((async()=>{
      try {
        for (const item of selected) {
          const bytes = await partBytes(item.part,env,url.origin);
          await writer.write(bytes.subarray(item.from,item.to));
        }
        await writer.close();
      } catch (error) { console.error("Engine delivery failed",String(error)); await writer.abort(error); }
    })());
    return new Response(stream.readable,{status,headers});
  }
};
