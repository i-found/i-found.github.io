// ⚠️ 前提：任何 HLS 视频处理前必读 docs/HLS-WORKFLOW.md（仓库 docs/ 下）
// 铁律：先 ffprobe 查编码 → H.264 不转码 / 非 H.264 一律转码（HEVC 不再走 remux） → 发布前直连源站核对文件
// ----------------------------------------------------------------------
(() => {
  var __defProp = Object.defineProperty;
  var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

  // hls-proxy.js
  var REPLICAS_API = "https://api.replicas.dev";
  var REPLICA_ID = "94934e20-c8d3-48a7-8f77-bb08f071ab44";
  var REPLICA_ID_2 = "5e143bdb-252b-4143-81cc-29783d704c11";
  var REPLICA_ID_3 = "b4e96df6-99c0-48b0-ac02-7ab01c41fb18";
  var API_VERSION = "2026-10-07";
  var ORIGINS = [
    { prefix: "/r5/", base: "https://8081-agrafhctdcmjwfm62plmrq5vbi.instabox.tech" },
    { prefix: "/r4/", base: "https://8081-agrafhctdcmjwfm62plmrq5vbi.instabox.tech" },
    { prefix: "/rx5/", base: "https://8080-d29a39737ebd.replicas.dev", wake: true, replicaId: REPLICA_ID_3, keyName: "REPLICAS_API_KEY_3" },
    { prefix: "/rx4/", base: "https://8080-23ed8ef04da3.replicas.dev", wake: true, replicaId: REPLICA_ID_2, keyName: "REPLICAS_API_KEY_2" },
    { prefix: "/r3/", base: "https://8080-d3a11f00602a.replicas.dev", wake: true, replicaId: REPLICA_ID, keyName: "REPLICAS_API_KEY" },
    { prefix: "/c2/", base: "https://8081-agrafhctdcmjwfm62plmrq5vbi.instabox.tech" },
    { prefix: "/i1/", base: "https://8081-agrci27iqysoscycjk2kroljjm.instabox.tech" },
    { prefix: "/i3/", base: "https://8081-agrcu3h45k3tpijtajll4ysnda.instabox.tech" },
    { prefix: "/n1/", bucket: "R2VID", fallback: "https://hls-r2b.rocivid.workers.dev" },
    { prefix: "/", base: "https://8081-agrafhctdcmjwfm62plmrq5vbi.instabox.tech" }
  ];
  var SEG_CACHE = "public, max-age=31536000, immutable, no-transform";
  var SWR_ROOM = 86400;
  var CACHE_VERSION = "4";
  var VOD_CACHE = "public, max-age=604800, immutable, no-transform";
  var MANIFEST_CC = "public, max-age=86400, immutable, no-transform";
  var RETRY_TIMEOUTS = [6e3, 9e3, 12e3];
  var RETRY_BACKOFF = 800;
  var HLS_BASE = "https://8081-agrafhctdcmjwfm62plmrq5vbi.instabox.tech";
  var IB_API = "https://api.instabox.sh/v1";
  var SERVER_CMD = "cd /data/workspace && pkill -f server.py; sleep 1; setsid nohup python3 server.py >/data/workspace/server.log 2>&1 </dev/null & sleep 3; curl -s -o /dev/null -w %{http_code} http://127.0.0.1:9000/";
  var SITES = [
    { probe: "https://8081-agrafhctdcmjwfm62plmrq5vbi.instabox.tech/", mid: "agrafhctdcmjwfm62plmrq5vbi", cmd: SERVER_CMD },
    { probe: "https://8081-agrcu3h45k3tpijtajll4ysnda.instabox.tech/", mid: "agrcu3h45k3tpijtajll4ysnda", cmd: "" }
  ];
  addEventListener("scheduled", (event) => {
    event.waitUntil(healSandbox());
  });
  async function healSandbox() {
    const key = typeof INSTABOX_KEY !== "undefined" ? INSTABOX_KEY : "";
    if (!key) return;
    const out = [];
    for (var i = 0; i < SITES.length; i++) {
      const site = SITES[i];
      const mid = site.mid || (typeof INSTABOX_MACHINE_ID !== "undefined" ? INSTABOX_MACHINE_ID : "");
      if (!mid) continue;
      const up = await probeUp(site.probe, 8000);
      if (up) {
        out.push(mid + ":up");
        continue;
      }
      out.push(mid + ":down");
      const h = {
        "X-API-Key": key,
        "Content-Type": "application/json",
        "Idempotency-Key": crypto.randomUUID()
      };
      if (site.cmd) {
        try {
          const r = await fetch(IB_API + "/machines/" + mid + "/exec", {
            method: "POST",
            headers: h,
            body: JSON.stringify({ cmd: site.cmd })
          });
          if (r.ok) continue;
        } catch (e) {
        }
      }
      try {
        await fetch(IB_API + "/machines/" + mid + "/start", { method: "POST", headers: h });
      } catch (e) {
      }
    }
    return out.join(",");
  }
  __name(healSandbox, "healSandbox");
  async function probeUp(url, ms) {
    try {
      const ctl = new AbortController();
      const timer = setTimeout(() => ctl.abort(), ms);
      const r = await fetch(url, {
        signal: ctl.signal,
        cf: { cacheTtl: 0, cacheEverything: false },
        headers: { "Cache-Control": "no-cache" }
      });
      clearTimeout(timer);
      return r.status < 500;
    } catch (e) {
      return false;
    }
  }
  __name(probeUp, "probeUp");
  addEventListener("fetch", (event) => {
    event.respondWith(handleSafe(event));
  });
  async function handleSafe(event) {
    try {
      return await handle(event);
    } catch (e) {
      return new Response("hls-proxy error: " + (e && e.message || e), {
        status: 500,
        headers: cors()
      });
    }
  }
  __name(handleSafe, "handleSafe");
  async function handle(event) {
    const request = event.request;
    const url = new URL(request.url);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors() });
    }
    if (url.pathname === "/_wake") {
      event.waitUntil(healSandbox());
      return new Response("wake queued\n", {
        status: 200,
        headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "Access-Control-Allow-Origin": "*" }
      });
    }
    const route = resolve(url.pathname);
    if (!route) {
      return new Response("hls-proxy ok", {
        status: 200,
        headers: { "content-type": "text/plain; charset=utf-8", "Access-Control-Allow-Origin": "*" }
      });
    }
    const path = route.path;
    const isSegment = /\.(ts|m4s)$/i.test(path);
    const isList = /\.m3u8$/i.test(path);
    const isText = /\.(vtt|srt)$/i.test(path);
    let target = route.base + "/" + path + url.search;
    if (isList) {
      const cip = request.headers.get("CF-Connecting-IP");
      if (cip) target += (url.search ? "&" : "?") + "cip=" + encodeURIComponent(cip);
    }
    const hasRange = request.headers.has("range");
    if (request.method === "HEAD") return passthrough(event, request, target, false, route);
    if (isSegment && !hasRange) return serveSegment(event, url, target, request, route);
    if (isList && !hasRange) return serveManifest(event, url, target, request, route);
    if (isText && !hasRange) return serveSWR(event, url, target, request, 3600, route);
    return passthrough(event, request, target, hasRange, route);
  }
  __name(handle, "handle");
  async function serveSegment(event, url, target, request, route) {
    const cache = caches.default;
    const key = new Request(cacheKey(url), { method: "GET" });
    const hit = await cache.match(key);
    if (hit) return shaped(hit, "HIT");
    const { upstream, cleanup } = await fetchUpstream(event, target, request, false, route);
    const toCache = upstream.status === 200 ? stamped(upstream.clone(), SEG_CACHE) : null;
    const out = shaped(upstream, "MISS", SEG_CACHE);
    if (toCache) await cache.put(key, toCache);
    if (cleanup) event.waitUntil(cleanup());
    return out;
  }
  __name(serveSegment, "serveSegment");
  async function serveSWR(event, url, target, request, freshFor, route) {
    const cache = caches.default;
    const key = new Request(cacheKey(url), { method: "GET" });
    let cc = swrHeader(freshFor);
    let store = "public, max-age=" + SWR_ROOM;
    const hit = await cache.match(key);
    if (hit) {
      const stored = hit.headers.get("cache-control") || "";
      if (stored.indexOf("immutable") >= 0) return shaped(hit, "HIT", stored);
      const age = ageOf(hit);
      if (age <= freshFor) return shaped(hit, "HIT", cc);
      if (age <= freshFor + SWR_ROOM) {
        event.waitUntil(refresh(event, cache, key, target, request, freshFor, route));
        return shaped(hit, "STALE", cc);
      }
    }
    const { upstream, cleanup } = await fetchUpstream(event, target, request, false, route);
    if (upstream.status >= 500) {
      const stale = await cache.match(key);
      if (stale) return shaped(stale, "STALE", cc);
    }
    if (upstream.status === 200 && /\.m3u8$/i.test(route.path)) {
      try {
        const txt = await upstream.clone().text();
        if (txt.indexOf("#EXT-X-ENDLIST") >= 0) {
          store = VOD_CACHE;
          cc = VOD_CACHE;
        }
      } catch (_) {
      }
    }
    const toCache = upstream.status === 200 ? stamped(upstream.clone(), store) : null;
    const out = shaped(upstream, "MISS", cc);
    if (toCache) await cache.put(key, toCache);
    if (cleanup) event.waitUntil(cleanup());
    return out;
  }
  __name(serveSWR, "serveSWR");
  async function refresh(event, cache, key, target, request, freshFor, route) {
    try {
      const { upstream, cleanup } = await fetchUpstream(event, target, request, false, route);
      if (upstream.status !== 200) return;
      let store = "public, max-age=" + SWR_ROOM;
      try {
        const txt = await upstream.clone().text();
        if (txt.indexOf("#EXT-X-ENDLIST") >= 0) store = VOD_CACHE;
      } catch (_) {
      }
      await cache.put(key, stamped(upstream, store));
      if (cleanup) event.waitUntil(cleanup());
    } catch (_) {
    }
  }
  __name(refresh, "refresh");
  async function serveManifest(event, url, target, request, route) {
    const cache = caches.default;
    const key = new Request(cacheKey(url) + "&__m=4", { method: "GET" });
    const hit = await cache.match(key);
    if (hit) return shaped(hit, "HIT", MANIFEST_CC);
    const { upstream, cleanup } = await fetchUpstream(event, target, request, false, route);
    if (cleanup) event.waitUntil(cleanup());
    if (upstream.status !== 200) return shaped(upstream, "BYPASS");
    const headers = new Headers();
    const c = cors();
    for (const k in c) headers.set(k, c[k]);
    headers.set("content-type", "application/vnd.apple.mpegurl");
    headers.set("cache-control", MANIFEST_CC);
    headers.set("x-hls-cache", "MANIFEST");
    {
      const cip = request.headers.get("CF-Connecting-IP");
      if (cip) headers.set("x-client-ip", cip);
    }
    headers.delete("content-encoding");
    headers.delete("content-length");
    headers.delete("vary");
    const resp = new Response(upstream.body, { status: 200, headers });
    event.waitUntil(cache.put(key, resp.clone()));
    return resp;
  }
  __name(serveManifest, "serveManifest");
  async function passthrough(event, request, target, hasRange, route) {
    const { upstream, cleanup } = await fetchUpstream(event, target, request, hasRange, route);
    if (cleanup) event.waitUntil(cleanup());
    if (request.method === "HEAD") return shaped(upstream, "HEAD", "no-store");
    return shaped(upstream, "BYPASS");
  }
  __name(passthrough, "passthrough");
  async function fetchUpstream(event, target, request, hasRange, route) {
    if (route.bucket) {
      const fromBucket = await fetchFromBucket(request, hasRange, route);
      if (fromBucket) return { upstream: fromBucket, cleanup: null };
      const fromFallback = await fetchFallback(request, hasRange, route);
      if (fromFallback) return { upstream: fromFallback, cleanup: null };
      return {
        upstream: new Response("not found", { status: 404, headers: cors() }),
        cleanup: null
      };
    }
    const init = upstreamInit(request, hasRange);
    let upstream = await fetchResilient(target, init);
    if (upstream && route.wake && upstream.status === 409) {
      const ready = await ensureAwake(route);
      if (ready) upstream = await fetchResilient(target, init);
    }
    if (!upstream) {
      upstream = new Response("upstream unreachable", {
        status: 504,
        headers: { "content-type": "text/plain; charset=utf-8" }
      });
    }
    return { upstream, cleanup: null };
  }
  __name(fetchUpstream, "fetchUpstream");
  function bucketFor(name) {
    try {
      if (name === "R2VID" && typeof R2VID !== "undefined" && R2VID) return R2VID;
    } catch (e) {
    }
    return null;
  }
  __name(bucketFor, "bucketFor");
  function guessType(key) {
    var ext = (key.match(/\.[a-z0-9]+$/i) || [""])[0].toLowerCase();
    if (ext === ".ts") return "video/mp2t";
    if (ext === ".m4s") return "video/iso.segment";
    if (ext === ".mp4") return "video/mp4";
    if (ext === ".m3u8") return "application/vnd.apple.mpegurl";
    if (ext === ".vtt") return "text/vtt";
    return "application/octet-stream";
  }
  __name(guessType, "guessType");
  async function fetchFromBucket(request, hasRange, route) {
    const b = bucketFor(route.bucket);
    if (!b) return null;
    const key = String(route.path || "").replace(/^\/+/, "");
    if (!key) return null;
    try {
      if (request.method === "HEAD") {
        const h = await b.head(key);
        if (!h) return null;
        const hd = new Headers();
        h.writeHttpMetadata(hd);
        if (!hd.get("content-type")) hd.set("content-type", guessType(key));
        hd.set("etag", h.httpEtag);
        hd.set("accept-ranges", "bytes");
        hd.set("content-length", String(h.size));
        hd.set("x-hls-src", "r2");
        const ch = cors();
        for (const c in ch) hd.set(c, ch[c]);
        return new Response(null, { status: 200, headers: hd });
      }
      let opts;
      if (hasRange) {
        const r = request.headers.get("range") || "";
        const m = /^bytes=(\d+)-(\d*)$/i.exec(r);
        if (m) {
          const start = Number(m[1]);
          opts = { range: { offset: start, length: m[2] ? Number(m[2]) - start + 1 : void 0 } };
        }
      }
      const obj = opts ? await b.get(key, opts) : await b.get(key);
      if (!obj) return null;
      const headers = new Headers();
      obj.writeHttpMetadata(headers);
      if (!headers.get("content-type")) headers.set("content-type", guessType(key));
      headers.set("etag", obj.httpEtag);
      headers.set("accept-ranges", "bytes");
      headers.set("x-hls-src", "r2");
      const ch = cors();
      for (const c in ch) headers.set(c, ch[c]);
      if (opts && obj.range) {
        const off = obj.range.offset || 0;
        const len = obj.range.length != null ? obj.range.length : obj.size - off;
        headers.set("content-length", String(len));
        headers.set("content-range", "bytes " + off + "-" + (off + len - 1) + "/" + obj.size);
        return new Response(obj.body, { status: 206, headers });
      }
      headers.set("content-length", String(obj.size));
      return new Response(obj.body, { status: 200, headers });
    } catch (e) {
      return null;
    }
  }
  __name(fetchFromBucket, "fetchFromBucket");
  async function fetchFallback(request, hasRange, route) {
    if (!route.fallback) return null;
    const key = String(route.path || "").replace(/^\/+/, "");
    if (!key) return null;
    const url = String(route.fallback).replace(/\/+$/, "") + "/" + key.split("/").map(encodeURIComponent).join("/");
    const headers = {};
    const r = request.headers.get("range");
    if (hasRange && r) headers["Range"] = r;
    try {
      const res = await fetch(url, { method: request.method === "HEAD" ? "HEAD" : "GET", headers });
      return res && res.ok ? res : null;
    } catch (e) {
      return null;
    }
  }
  __name(fetchFallback, "fetchFallback");
  async function fetchResilient(target, init) {
    let last = null;
    for (let i = 0; i < RETRY_TIMEOUTS.length; i++) {
      try {
        const r = await fetchWithTimeout(target, init, RETRY_TIMEOUTS[i]);
        if (r.status < 500) return r;
        last = r;
      } catch (_) {
        last = null;
      }
      if (i < RETRY_TIMEOUTS.length - 1) {
        await new Promise((resolve2) => setTimeout(resolve2, RETRY_BACKOFF * (i + 1)));
      }
    }
    return last;
  }
  __name(fetchResilient, "fetchResilient");
  async function fetchWithTimeout(target, init, timeoutMs) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(target, Object.assign({}, init, { signal: ctrl.signal }));
    } finally {
      clearTimeout(timer);
    }
  }
  __name(fetchWithTimeout, "fetchWithTimeout");
  var wakePromises = /* @__PURE__ */ Object.create(null);
  function ensureAwake(route) {
    const id = route && route.replicaId || REPLICA_ID;
    if (!wakePromises[id]) {
      wakePromises[id] = wakeAndWait(route).then(
        (ok) => {
          wakePromises[id] = null;
          return ok;
        },
        () => {
          wakePromises[id] = null;
          return false;
        }
      );
    }
    return wakePromises[id];
  }
  __name(ensureAwake, "ensureAwake");
  function apiKey(name) {
    try {
      let raw = "";
      if (name === "REPLICAS_API_KEY_3") {
        raw = typeof REPLICAS_API_KEY_3 !== "undefined" ? REPLICAS_API_KEY_3 : "";
      } else if (name === "REPLICAS_API_KEY_2") {
        raw = typeof REPLICAS_API_KEY_2 !== "undefined" ? REPLICAS_API_KEY_2 : "";
      } else {
        raw = typeof REPLICAS_API_KEY !== "undefined" ? REPLICAS_API_KEY : "";
      }
      return String(raw).replace(/^\uFEFF+/, "").trim();
    } catch (_) {
      return "";
    }
  }
  __name(apiKey, "apiKey");
  async function replicasApi(path, method, keyName) {
    const key = apiKey(keyName || "REPLICAS_API_KEY");
    if (!key) return null;
    return fetch(REPLICAS_API + path, {
      method: method || "GET",
      headers: {
        "Authorization": "Bearer " + key,
        "X-Replicas-Api-Version": API_VERSION
      }
    });
  }
  __name(replicasApi, "replicasApi");
  async function wakeAndWait(route, timeoutMs = 3e4) {
    const id = route && route.replicaId || REPLICA_ID;
    const kn = route && route.keyName || "REPLICAS_API_KEY";
    const wake = await replicasApi("/v1/replica/" + id + "/wake", "POST", kn);
    if (!wake) return false;
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const r = await replicasApi("/v1/replica/" + id, "GET", kn);
      if (r && r.ok) {
        const j = await r.json();
        const status = j.replica && j.replica.status || j.status;
        if (status === "active") return true;
      }
      await new Promise((resolve2) => setTimeout(resolve2, 1500));
    }
    return false;
  }
  __name(wakeAndWait, "wakeAndWait");
  function cacheKey(url) {
    const u = new URL(url.toString());
    u.searchParams.set("__ck", CACHE_VERSION);
    return u.toString();
  }
  __name(cacheKey, "cacheKey");
  function resolve(pathname) {
    for (let i = 0; i < ORIGINS.length; i++) {
      const o = ORIGINS[i];
      if (pathname.indexOf(o.prefix) === 0) {
        const rest = pathname.slice(o.prefix.length);
        return rest ? { base: o.base, path: rest, wake: !!o.wake, replicaId: o.replicaId, keyName: o.keyName, bucket: o.bucket, fallback: o.fallback } : null;
      }
    }
    return null;
  }
  __name(resolve, "resolve");
  function upstreamInit(request, withRange) {
    const headers = { "User-Agent": request.headers.get("User-Agent") || "cf-worker-hls" };
    const cip = request.headers.get("CF-Connecting-IP");
    if (cip) headers["X-Forwarded-For"] = cip;
    if (withRange) {
      const r = request.headers.get("range");
      if (r) headers["Range"] = r;
    }
    return { method: "GET", headers, redirect: "follow" };
  }
  __name(upstreamInit, "upstreamInit");
  function ageOf(resp) {
    const stampedAt = Number(resp.headers.get("x-cached-at") || 0);
    const upstream = Date.parse(resp.headers.get("date") || "") || 0;
    const base = stampedAt || upstream;
    return base ? (Date.now() - base) / 1e3 : 1e9;
  }
  __name(ageOf, "ageOf");
  function swrHeader(freshFor) {
    return "public, max-age=" + freshFor + ", stale-while-revalidate=" + SWR_ROOM;
  }
  __name(swrHeader, "swrHeader");
  function shaped(resp, mark, cacheControl) {
    const headers = new Headers(resp.headers);
    const c = cors();
    for (const k in c) headers.set(k, c[k]);
    headers.set("x-hls-cache", mark);
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    return new Response(resp.body, {
      status: resp.status,
      statusText: resp.statusText,
      headers
    });
  }
  __name(shaped, "shaped");
  function stamped(resp, cacheControl) {
    const headers = new Headers(resp.headers);
    const c = cors();
    for (const k in c) headers.set(k, c[k]);
    headers.set("x-cached-at", String(Date.now()));
    if (cacheControl) headers.set("Cache-Control", cacheControl);
    return new Response(resp.body, {
      status: resp.status,
      statusText: resp.statusText,
      headers
    });
  }
  __name(stamped, "stamped");
  function cors() {
    return {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Range, Content-Type",
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges"
    };
  }
  __name(cors, "cors");
})();
//# sourceMappingURL=hls-proxy.js.map
