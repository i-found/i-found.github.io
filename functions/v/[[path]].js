const ORIGIN = "https://8081-agrafhctdcmjwfm62plmrq5vbi.instabox.tech";

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/v\/?/, "");
  const target = `${ORIGIN}/${path}${url.search}`;

  if (request.method !== "GET" && request.method !== "HEAD") {
    return fetch(target, request);
  }

  const isSegment = /\.(ts|m4s|mp4)$/i.test(path);
  const isPlaylist = /\.m3u8$/i.test(path);
  const isText = /\.(vtt|srt)$/i.test(path);
  const hasRange = request.headers.has("range");
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: "GET" });

  if ((isSegment || isPlaylist) && !hasRange) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const h = new Headers(hit.headers);
      h.set("x-proxy-cache", "HIT");
      return new Response(request.method === "HEAD" ? null : hit.body, {
        status: hit.status,
        headers: h
      });
    }
  }

  const upstream = await fetch(target, {
    method: "GET",
    headers: {
      "User-Agent": request.headers.get("User-Agent") || "cf-pages-hls-proxy",
      ...(hasRange ? { Range: request.headers.get("range") } : {})
    },
    redirect: "follow"
  });

  const headers = new Headers(upstream.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Allow-Headers", "Range, Content-Type");
  headers.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  headers.set("Access-Control-Expose-Headers", "Content-Length, Content-Range, Accept-Ranges");
  headers.set("x-proxy-cache", "MISS");
  headers.set("x-proxy-ver", "v3");
  headers.set("x-proxy-target", encodeURIComponent(target));

  if (isSegment) {
    headers.set("Cache-Control", "public, max-age=31536000, immutable");
  } else if (isPlaylist) {
    headers.set("Cache-Control", "public, max-age=60");
  } else if (isText) {
    headers.set("Cache-Control", "public, max-age=3600");
  }

  const resp = new Response(request.method === "HEAD" ? null : upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers
  });

  if (isSegment && upstream.status === 200 && !hasRange) {
    context.waitUntil(cache.put(cacheKey, resp.clone()));
  }

  return resp;
}
