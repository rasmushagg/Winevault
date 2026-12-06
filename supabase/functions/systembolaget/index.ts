// WineVault – systembolaget
// Hämtar vinets uppgifter från Systembolaget. Det finns inget officiellt API för produkter längre,
// så funktionen använder samma sökning som systembolaget.se. Kan sluta fungera om de ändrar något.
// Bara inloggade användare i WineVault kan använda funktionen.
//   {action:'ean', ean}         slå upp en streckkod (cache först)
//   {action:'search', q}        sök på namn eller artikelnummer
//   {action:'raw', q}           visa Systembolagets svar oförändrat (för felsökning)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const API = "https://api-extern.systembolaget.se/sb-api-ecommerce/v1/productsearch/search";
const SITE = "https://www.systembolaget.se";
// Nyckeln som systembolaget.se själv skickar med. Byts den ut letar funktionen upp den nya automatiskt.
let apiKey = Deno.env.get("SYSTEMBOLAGET_KEY") ?? "cfc702aed3094c86b92d6d4ff7a54c84";

async function findKey(): Promise<string | null> {
  try {
    const html = await (await fetch(SITE + "/", { headers: { "User-Agent": "Mozilla/5.0" } })).text();
    const scripts = [...html.matchAll(/src="([^"]*\/_next\/static\/[^"]+\.js)"/g)].map((m) => m[1]);
    for (const src of scripts) {
      const js = await (await fetch(src.startsWith("http") ? src : SITE + src)).text();
      const m = js.match(/NEXT_PUBLIC_API_KEY_APIM["']?\s*[:=]\s*["']([a-f0-9]{32})["']/);
      if (m) return m[1];
    }
  } catch (_) { /* ingen ny nyckel */ }
  return null;
}

async function sbSearch(q: string, size = 20): Promise<any> {
  const url = `${API}?size=${size}&page=1&textQuery=${encodeURIComponent(q)}`;
  const call = () => fetch(url, {
    headers: { "Ocp-Apim-Subscription-Key": apiKey, "Origin": SITE, "Referer": SITE + "/", "Accept": "application/json", "User-Agent": "Mozilla/5.0" },
  });
  let r = await call();
  if (r.status === 401 || r.status === 403) {
    const k = await findKey();
    if (k && k !== apiKey) { apiKey = k; r = await call(); }
  }
  if (!r.ok) throw new Error(`Systembolaget svarade ${r.status}`);
  return await r.json();
}

const TYPES: [RegExp, string][] = [[/röd/i, "rott"], [/vit/i, "vitt"], [/ros/i, "rose"], [/mouss|champ/i, "mouss"], [/dessert|söt|sött/i, "sott"], [/stark|port|sherry|madeira/i, "stark"]];
const FOODMAP: Record<string, string> = { "Nötkött": "Nöt", "Nöt": "Nöt", "Lamm": "Lamm", "Vilt": "Vilt", "Fläsk": "Fläsk", "Fågel": "Fågel", "Fisk": "Fisk", "Skaldjur": "Skaldjur", "Ost": "Ost", "Pasta": "Pasta", "Grönsaker": "Vegetariskt", "Vegetariskt": "Vegetariskt", "Dessert": "Dessert", "Aperitif": "Aperitif", "Sällskapsdryck": "Aperitif" };
const num = (v: unknown) => (v === null || v === undefined || v === "" ? "" : String(v));

function normalize(p: any) {
  const lvl = [p.categoryLevel2, p.categoryLevel1].filter(Boolean).join(" ");
  const type = (TYPES.find(([re]) => re.test(lvl)) ?? [null, "rott"])[1];
  const img = Array.isArray(p.images) && p.images[0]?.imageUrl ? `${p.images[0].imageUrl}_400.png` : "";
  const grapes = Array.isArray(p.grapes) ? p.grapes.join(", ") : (p.grapes ?? "");
  const food = [...new Set((p.tasteSymbols ?? []).map((s: string) => FOODMAP[s]).filter(Boolean))];
  return {
    sbId: num(p.productId),
    artnr: num(p.productNumber),
    name: [p.productNameBold, p.productNameThin].filter(Boolean).join(" "),
    producer: p.producerName ?? "",
    vintage: num(p.vintage),
    type,
    style: (p.categoryLevel3 ?? "").replace(/\s*&\s*/g, " och "),
    country: p.country ?? "",
    region: [p.originLevel1, p.originLevel2].filter(Boolean).join(", "),
    grape: grapes,
    volume: p.volume ? Math.round(Number(p.volume)) : 750,
    abv: num(p.alcoholPercentage),
    price: num(p.price),
    profile: { body: num(p.tasteClockBody), tannin: num(p.tasteClockRoughness), acid: num(p.tasteClockFruitacid), sweet: num(p.tasteClockSweetness) },
    food,
    desc: [p.taste, p.usage].filter(Boolean).join(" "),
    imgUrl: img,
    category: lvl,
  };
}
const isWineish = (p: any) => !/öl|cider|sprit|alkoholfri/i.test(`${p.categoryLevel1 ?? ""}`) || /vin/i.test(`${p.categoryLevel1 ?? ""}`);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const asUser = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: { user } } = await asUser.auth.getUser();
    if (!user) return json({ error: "Inte inloggad." }, 401);
    const db = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const b = await req.json();
    if (b.action === "ean") {
      const ean = String(b.ean ?? "").replace(/\D/g, "");
      if (ean.length < 8) return json({ error: "Ogiltig streckkod." }, 400);
      const { data: hit } = await db.from("wine_cache").select("data, fetched_at").eq("ean", ean).maybeSingle();
      if (hit?.data) return json({ products: [hit.data], cached: true });
      const res = await sbSearch(ean, 10);
      const products = (res.products ?? []).filter(isWineish).map(normalize);
      if (products.length === 1) {
        await db.from("wine_cache").upsert({ ean, artnr: products[0].artnr, data: products[0], fetched_at: new Date().toISOString() });
      }
      return json({ products, cached: false });
    }
    if (b.action === "search") {
      const q = String(b.q ?? "").trim();
      if (q.length < 2) return json({ products: [] });
      const res = await sbSearch(q, 20);
      return json({ products: (res.products ?? []).filter(isWineish).map(normalize) });
    }
    if (b.action === "remember") {
      // Användaren valde rätt vin för en streckkod: spara så att nästa skanning går direkt.
      const ean = String(b.ean ?? "").replace(/\D/g, "");
      if (ean.length >= 8 && b.data) await db.from("wine_cache").upsert({ ean, artnr: b.data.artnr ?? null, data: b.data, fetched_at: new Date().toISOString() });
      return json({ ok: true });
    }
    if (b.action === "raw") {
      const res = await sbSearch(String(b.q ?? ""), 3);
      return json(res);
    }
    return json({ error: "Okänd åtgärd." }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 502);
  }
});
