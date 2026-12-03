// Link preview for Community posts and courses.
// Only signed-in business owners and admins may call it. It fetches public web pages only:
// http/https on ports 80/443, no credentials in the URL, and every host (including each redirect)
// must resolve to public internet addresses, never private, loopback, link-local or metadata ones.

const MAX_BYTES = 600_000;
const TIMEOUT_MS = 6000;
const MAX_REDIRECTS = 3;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

function v4Private(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = p;
  return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0 && (c === 0 || c === 2)) ||
    (a === 198 && (b === 18 || b === 19)) || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113) || a >= 224;
}
function v6Private(ip: string): boolean {
  const s = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (s === "::" || s === "::1") return true;
  const mapped = s.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return v4Private(mapped[1]);
  if (/^(fc|fd)/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s)) return true;
  if (s.startsWith("64:ff9b:") || s.startsWith("2001:db8") || s.startsWith("100::")) return true;
  return false;
}
const isIPv4 = (h: string) => /^\d+\.\d+\.\d+\.\d+$/.test(h);
const isIPv6 = (h: string) => h.includes(":");

async function assertPublic(u: URL): Promise<void> {
  if (u.protocol !== "http:" && u.protocol !== "https:") throw new Error("Only http and https links can be previewed.");
  if (u.username || u.password) throw new Error("Links with a username or password can’t be previewed.");
  if (u.port && u.port !== "80" && u.port !== "443") throw new Error("That address can’t be previewed.");
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || !host.includes(".") && !isIPv6(host)) {
    throw new Error("That address can’t be previewed.");
  }
  if (isIPv4(host)) { if (v4Private(host)) throw new Error("That address can’t be previewed."); return; }
  if (isIPv6(host)) { if (v6Private(host)) throw new Error("That address can’t be previewed."); return; }
  const addrs: string[] = [];
  for (const type of ["A", "AAAA"] as const) {
    try { addrs.push(...(await Deno.resolveDns(host, type))); } catch (_) { /* no records of this type */ }
  }
  if (!addrs.length) throw new Error("That website couldn’t be found.");
  if (addrs.some((a) => (isIPv4(a) ? v4Private(a) : v6Private(a)))) throw new Error("That address can’t be previewed.");
}

async function readLimited(res: Response): Promise<string> {
  const reader = res.body?.getReader(); if (!reader) return "";
  const chunks: Uint8Array[] = []; let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done || !value) break;
    chunks.push(value); total += value.length;
  }
  try { await reader.cancel(); } catch (_) { /* already closed */ }
  const buf = new Uint8Array(Math.min(total, MAX_BYTES)); let o = 0;
  for (const c of chunks) { const n = Math.min(c.length, buf.length - o); buf.set(c.subarray(0, n), o); o += n; if (o >= buf.length) break; }
  return new TextDecoder("utf-8", { fatal: false }).decode(buf);
}

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, " ").trim();
function meta(html: string, names: string[]): string {
  for (const n of names) {
    const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${n}["'][^>]*content=["']([^"']*)["']`, "i");
    const re2 = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${n}["']`, "i");
    const m = html.match(re1) || html.match(re2);
    if (m && m[1].trim()) return decode(m[1]);
  }
  return "";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  // Only business owners and admins publish, so only they may fetch previews.
  const auth = req.headers.get("Authorization") || "";
  const base = Deno.env.get("SUPABASE_URL")!, key = Deno.env.get("SUPABASE_ANON_KEY")!;
  const rpc = async (fn: string) => {
    const r = await fetch(`${base}/rest/v1/rpc/${fn}`, { method: "POST", headers: { Authorization: auth, apikey: key, "Content-Type": "application/json" }, body: "{}" });
    return r.ok ? (await r.json()) === true : false;
  };
  if (!(await rpc("is_business_owner")) && !(await rpc("is_admin"))) return json({ error: "Only business owners and admins can create link previews." }, 403);

  let target: URL;
  try { const body = await req.json(); target = new URL(String(body?.url || "").trim()); }
  catch (_) { return json({ error: "That doesn’t look like a link." }, 400); }

  try {
    let res: Response | null = null;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertPublic(target);
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
      try {
        res = await fetch(target, { redirect: "manual", signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; CapyHQ-LinkPreview/1.0)", Accept: "text/html,application/xhtml+xml" } });
      } finally { clearTimeout(t); }
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        target = new URL(res.headers.get("location")!, target); try { await res.body?.cancel(); } catch (_) { /* ignore */ }
        res = null; continue;
      }
      break;
    }
    if (!res) return json({ error: "That link redirects too many times." }, 422);
    if (!res.ok) return json({ error: "That page didn’t allow a preview. You can type the details yourself." }, 422);
    const type = res.headers.get("content-type") || "";
    if (!/text\/html|application\/xhtml/i.test(type)) return json({ error: "That link isn’t a web page. You can type the details yourself." }, 422);
    const html = await readLimited(res);
    const titleTag = (html.match(/<title[^>]*>([^<]{1,300})<\/title>/i) || [])[1] || "";
    let image = meta(html, ["og:image:secure_url", "og:image", "twitter:image", "twitter:image:src"]);
    try { if (image) { const iu = new URL(image, target); image = iu.protocol === "https:" || iu.protocol === "http:" ? iu.href : ""; } } catch (_) { image = ""; }
    const out = {
      url: target.href,
      domain: target.hostname.replace(/^www\./, ""),
      title: (meta(html, ["og:title", "twitter:title"]) || decode(titleTag)).slice(0, 200),
      description: meta(html, ["og:description", "twitter:description", "description"]).slice(0, 400),
      image: image.slice(0, 600),
      site: meta(html, ["og:site_name"]).slice(0, 80),
    };
    if (!out.title && !out.description && !out.image) return json({ error: "No preview details were found on that page. You can type them yourself.", domain: out.domain }, 422);
    return json(out);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    return json({ error: /preview|found|link/i.test(msg) ? msg : "That page couldn’t be reached. You can type the details yourself." }, 422);
  }
});
