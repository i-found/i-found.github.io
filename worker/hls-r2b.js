// R2 只读旁站：把 vid 桶挂成 HTTP，供 hls-proxy 跨账号回落
addEventListener("fetch", (event) => {
  event.respondWith(handleSafe(event));
});
async function handleSafe(event) {
  try {
    return await handle(event);
  } catch (e) {
    return new Response("r2-b error: " + (e && e.message || e), { status: 500, headers: cors() });
  }
}
function cors() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Range, Content-Type",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges, ETag"
  };
}
function applyCors(h) {
  const c = cors();
  for (const k in c) h.set(k, c[k]);
}
function guess(key) {
  const e = (key.match(/\.[a-z0-9]+$/i) || [""])[0].toLowerCase();
  if (e === ".ts") return "video/mp2t";
  if (e === ".m4s") return "video/iso.segment";
  if (e === ".mp4") return "video/mp4";
  if (e === ".m3u8") return "application/vnd.apple.mpegurl";
  if (e === ".vtt") return "text/vtt";
  return "application/octet-stream";
}
function cacheFor(key) {
  const e = (key.match(/\.[a-z0-9]+$/i) || [""])[0].toLowerCase();
  if (e === ".ts" || e === ".m4s" || e === ".mp4") return "public, max-age=604800, immutable";
  if (e === ".m3u8") return "public, max-age=300";
  return "public, max-age=3600";
}
async function handle(event) {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors() });
  const key = decodeURIComponent(url.pathname).replace(/^\/+/, "");
  if (!key) {
    return new Response("r2-b ok\n", { headers: { "content-type": "text/plain; charset=utf-8", "access-control-allow-origin": "*" } });
  }
  let range;
  const rh = req.headers.get("range");
  if (rh) {
    const m = /^bytes=(\d+)-(\d*)$/i.exec(rh);
    if (m) range = { offset: Number(m[1]), length: m[2] ? Number(m[2]) - Number(m[1]) + 1 : void 0 };
  }
  if (req.method === "HEAD") {
    const h = await BUCKET.head(key);
    if (!h) return new Response("not found", { status: 404, headers: cors() });
    const hd = new Headers();
    h.writeHttpMetadata(hd);
    if (!hd.get("content-type")) hd.set("content-type", guess(key));
    hd.set("etag", h.httpEtag);
    hd.set("content-length", String(h.size));
    hd.set("accept-ranges", "bytes");
    applyCors(hd);
    return new Response(null, { status: 200, headers: hd });
  }
  const obj = range ? await BUCKET.get(key, { range }) : await BUCKET.get(key);
  if (!obj) return new Response("not found", { status: 404, headers: cors() });
  const hd = new Headers();
  obj.writeHttpMetadata(hd);
  if (!hd.get("content-type")) hd.set("content-type", guess(key));
  if (!hd.get("cache-control")) hd.set("cache-control", cacheFor(key));
  hd.set("etag", obj.httpEtag);
  hd.set("accept-ranges", "bytes");
  applyCors(hd);
  if (range && obj.range) {
    const off = obj.range.offset || 0;
    const len = obj.range.length != null ? obj.range.length : obj.size - off;
    hd.set("content-length", String(len));
    hd.set("content-range", "bytes " + off + "-" + (off + len - 1) + "/" + obj.size);
    return new Response(obj.body, { status: 206, headers: hd });
  }
  hd.set("content-length", String(obj.size));
  return new Response(obj.body, { status: 200, headers: hd });
}
