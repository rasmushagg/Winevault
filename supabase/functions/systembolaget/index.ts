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
const FOODWORDS: [RegExp, string][] = [[/nöt|biff|entrecôte|oxfilé/i, "Nöt"], [/lamm/i, "Lamm"], [/vilt|hjort|älg|rådjur/i, "Vilt"], [/fläsk|gris/i, "Fläsk"], [/kyckling|fågel|anka|kalkon/i, "Fågel"], [/fisk|lax|torsk/i, "Fisk"], [/skaldjur|räkor|hummer|ostron/i, "Skaldjur"], [/\bost/i, "Ost"], [/pasta/i, "Pasta"], [/vegetari|grönsak/i, "Vegetariskt"], [/dessert/i, "Dessert"], [/aperitif|sällskap/i, "Aperitif"]];
function foodFromText(t: string) {
  const part = (t.match(/(serveras[^.]*|passar[^.]*|till [^.]*)/i) ?? [""])[0];
  return FOODWORDS.filter(([re]) => re.test(part)).map(([, f]) => f);
}
const sentence = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : "");

function normalize(p: any) {
  const lvl = [p.categoryLevel2, p.categoryLevel1].filter(Boolean).join(" ");
  const type = (TYPES.find(([re]) => re.test(lvl)) ?? [null, "rott"])[1];
  const img = Array.isArray(p.images) && p.images[0]?.imageUrl ? `${p.images[0].imageUrl}_400.png` : "";
  const grapes = Array.isArray(p.grapes) ? p.grapes.join(", ") : (p.grapes ?? "");
  const desc = [p.color, p.taste, p.usage].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const food = [...new Set([...(p.tasteSymbols ?? []).map((s: string) => FOODMAP[s]).filter(Boolean), ...foodFromText(desc)])];
  const prof = { body: num(p.tasteClockBody), tannin: num(p.tasteClockRoughness), acid: num(p.tasteClockFruitacid), sweet: num(p.tasteClockSweetness) };
  // Alla noll betyder att Systembolaget saknar smakprofil för varan.
  const noProf = ["body", "tannin", "acid", "sweet"].every((k) => !Number((prof as any)[k]));
  return {
    sbId: num(p.productId),
    artnr: num(p.productNumber),
    name: [p.productNameBold, p.productNameThin].filter(Boolean).join(" "),
    producer: p.producerName ?? "",
    vintage: num(p.vintage),
    type,
    style: sentence((p.categoryLevel3 ?? "").replace(/\s*&\s*/g, " och ")),
    country: p.country ?? "",
    region: [p.originLevel1, p.originLevel2].filter(Boolean).join(", "),
    grape: grapes,
    volume: p.volume ? Math.round(Number(p.volume)) : 750,
    abv: num(p.alcoholPercentage),
    price: num(p.price),
    profile: noProf ? { body: "", tannin: "", acid: "", sweet: "" } : prof,
    food,
    desc,
    imgUrl: img,
    organic: !!p.isOrganic,
    category: lvl,
  };
}
// Open Food Facts: öppen produktdatabas. Ger namn och märke för en streckkod som Systembolaget inte söker på.
async function offName(ean: string): Promise<{ name: string; brand: string } | null> {
  try {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${ean}.json?fields=product_name,product_name_sv,brands,generic_name`, { headers: { "User-Agent": "WineVault/1.0 (privat vinkällarapp)" } });
    if (!r.ok) return null;
    const j = await r.json();
    if (j.status !== 1 || !j.product) return null;
    const name = (j.product.product_name_sv || j.product.product_name || j.product.generic_name || "").trim();
    const brand = String(j.product.brands ?? "").split(",")[0].trim();
    return name || brand ? { name, brand } : null;
  } catch (_) { return null; }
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
      let products = (res.products ?? []).filter(isWineish).map(normalize);
      let off: { name: string; brand: string } | null = null, query = "";
      if (!products.length) {
        off = await offName(ean);
        if (off) {
          // Sök först på märke + namn, sedan bara namnet.
          const tries = [...new Set([[off.brand, off.name].filter(Boolean).join(" "), off.name].filter((x) => x && x.length > 2))];
          for (const q of tries) {
            products = ((await sbSearch(q, 20)).products ?? []).filter(isWineish).map(normalize);
            query = q;
            if (products.length) break;
          }
        }
      }
      if (products.length === 1 && !off) {
        await db.from("wine_cache").upsert({ ean, artnr: products[0].artnr, data: products[0], fetched_at: new Date().toISOString() });
      }
      return json({ products, cached: false, off, query });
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
    if (b.action === "probe") {
      // Felsökning: prova flera tänkbara sätt att slå upp en streckkod och rapportera vad som svarar.
      const ean = String(b.ean ?? "").replace(/\D/g, "");
      const E = "https://api-extern.systembolaget.se";
      // Egna adresser från testsidan: bara Systembolagets api-extern, sökvägar som börjar med /sb-api-. {ean} byts mot streckkoden.
      const own = Array.isArray(b.paths) ? b.paths.map((x: unknown) => String(x).trim()).filter((x: string) => /^\/sb-api-[\w\-\/?=&{}.%]*$/.test(x)).slice(0, 40).map((x: string) => E + x.replaceAll("{ean}", ean)) : [];
      const urls = own.length ? own : [
        `${API}?size=3&textQuery=${ean}`,
        `${API}?size=3&textQuery=0${ean}`,
        `${API}?size=3&ean=${ean}`,
        `${API}?size=3&gtin=${ean}`,
        `${API}?size=3&barcode=${ean}`,
        `${API}?size=3&eanCode=${ean}`,
        `${E}/sb-api-ecommerce/v1/product/ean/${ean}`,
        `${E}/sb-api-ecommerce/v1/product/barcode/${ean}`,
        `${E}/sb-api-ecommerce/v1/product/gtin/${ean}`,
        `${E}/sb-api-ecommerce/v1/productsearch/ean/${ean}`,
        `${E}/sb-api-ecommerce/v1/barcode/${ean}`,
        `${E}/sb-api-mobile/v1/productsearch/search?size=3&textQuery=${ean}`,
        `${E}/sb-api-mobile/v1/product/ean/${ean}`,
        `${E}/sb-api-mobile/v1/barcode/${ean}`,
        `${E}/sb-api-mobile/v2/barcode/${ean}`,
        `${E}/sb-api-app/v1/barcode/${ean}`,
        `${E}/sb-api-app/v1/product/ean/${ean}`,
      ];
      const out = [];
      for (const u of urls) {
        try {
          const r = await fetch(u, { headers: { "Ocp-Apim-Subscription-Key": apiKey, "Origin": SITE, "Referer": SITE + "/", "Accept": "application/json", "User-Agent": "Mozilla/5.0" } });
          const t = await r.text();
          let info = t.slice(0, 160);
          try { const j = JSON.parse(t); info = j.metadata ? `docCount ${j.metadata.docCount}: ${(j.products ?? []).slice(0, 3).map((p: any) => [p.productNameBold, p.productNameThin].filter(Boolean).join(" ")).join(" | ")}` : JSON.stringify(j).slice(0, 160); } catch (_) {}
          out.push({ url: u.replace(E, ""), status: r.status, info });
        } catch (e) { out.push({ url: u.replace(E, ""), status: "fel", info: String(e) }); }
      }
      return json({ ean, results: out });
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
