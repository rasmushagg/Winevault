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

// Systembolagets mobilgränssnitt (samma som deras app). Streckkoden ska vara GTIN-14, alltså med en nolla före EAN-13.
const MOBILE = "https://api-extern.systembolaget.se/sb-api-mobile/v1";
async function sbGet(path: string): Promise<{ status: number; data: any }> {
  const call = () => fetch(MOBILE + path, { headers: { "Ocp-Apim-Subscription-Key": apiKey, "Origin": SITE, "Accept": "application/json", "User-Agent": "Mozilla/5.0" } });
  let r = await call();
  if (r.status === 401 || r.status === 403) { const k = await findKey(); if (k && k !== apiKey) { apiKey = k; r = await call(); } }
  let data: any = null; try { data = await r.json(); } catch (_) { /* tomt svar */ }
  return { status: r.status, data };
}
async function byGtin(ean: string): Promise<any | null> {
  const tries = [...new Set([ean.padStart(14, "0"), ean])];
  for (const g of tries) {
    const { status, data } = await sbGet(`/product/gtin/${g}`);
    if (status === 200 && data && (data.productId || data.productNumber)) return data;
  }
  return null;
}
const TYPES: [RegExp, string][] = [[/röd/i, "rott"], [/vit/i, "vitt"], [/ros/i, "rose"], [/mouss|champ/i, "mouss"], [/dessert|söt|sött/i, "sott"], [/stark|port|sherry|madeira/i, "stark"]];
const FOODMAP: Record<string, string> = { "Nötkött": "Nöt", "Nöt": "Nöt", "Kött": "Nöt", "Lamm": "Lamm", "Vilt": "Vilt", "Fläsk": "Fläsk", "Fågel": "Fågel", "Fisk": "Fisk", "Skaldjur": "Skaldjur", "Ost": "Ost", "Pasta": "Pasta", "Grönsaker": "Vegetariskt", "Vegetariskt": "Vegetariskt", "Dessert": "Dessert", "Aperitif": "Aperitif", "Sällskapsdryck": "Aperitif" };
const num = (v: unknown) => (v === null || v === undefined || v === "" ? "" : String(v));
const FOODWORDS: [RegExp, string][] = [[/nöt|biff|entrecôte|oxfilé/i, "Nöt"], [/lamm/i, "Lamm"], [/vilt|hjort|älg|rådjur/i, "Vilt"], [/fläsk|gris/i, "Fläsk"], [/kyckling|fågel|anka|kalkon/i, "Fågel"], [/fisk|lax|torsk/i, "Fisk"], [/skaldjur|räkor|hummer|ostron/i, "Skaldjur"], [/\bost/i, "Ost"], [/pasta/i, "Pasta"], [/vegetari|grönsak/i, "Vegetariskt"], [/dessert/i, "Dessert"], [/aperitif|sällskap/i, "Aperitif"]];
function foodFromText(t: string) {
  const part = (t.match(/(serveras[^.]*|passar[^.]*|till [^.]*)/i) ?? [""])[0];
  return FOODWORDS.filter(([re]) => re.test(part)).map(([, f]) => f);
}
const sentence = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : "");

function normalize(p: any) {
  // Mobilgränssnittet kan ange smakklockorna som en lista i stället för egna fält.
  if (Array.isArray(p.tasteClocks)) for (const t of p.tasteClocks) { const k = String(t.key ?? ""); const key = k.charAt(0).toLowerCase() + k.slice(1); if (p[key] === undefined || p[key] === null) p[key] = t.value; }
  const lvl = [p.categoryLevel2, p.categoryLevel1].filter(Boolean).join(" ");
  const type = (TYPES.find(([re]) => re.test(lvl)) ?? [null, "rott"])[1];
  // Bilder: samma bildproxy som systembolaget.se använder (direktlänkar till CDN fungerar inte alltid).
  const base = Array.isArray(p.images) && p.images[0]?.imageUrl ? p.images[0].imageUrl : (p.productId ? `https://product-cdn.systembolaget.se/productimages/${p.productId}/${p.productId}` : "");
  // Systembolaget har bilderna i storlekarna 20–800 px. _600 är skarp även förstorad på mobilen.
  const img = base ? `${SITE}/_next/image/?url=${encodeURIComponent(base + "_600.webp")}&w=640&q=85` : "";
  const imgCdn = base ? `${base}_600.png` : "";
  // Sökningen ger listor, streckkodsuppslaget ger text med semikolon ("Grenache;Syrah").
  const list = (v: any): string[] => Array.isArray(v) ? v.map(String) : (typeof v === "string" && v ? v.split(";").map((x) => x.trim()).filter(Boolean) : []);
  const grapes = list(p.grapes).join(", ");
  const desc = [p.color, p.aroma, p.taste, p.usage].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  const food = [...new Set([...list(p.tasteSymbols).map((s: string) => FOODMAP[s]).filter(Boolean), ...foodFromText(desc)])];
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
    price: num(p.price ?? p.priceInclVat),
    profile: noProf ? { body: "", tannin: "", acid: "", sweet: "" } : prof,
    food,
    desc,
    imgUrl: img,
    imgUrl2: imgCdn,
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
// UPCitemdb: gratis provnivå utan konto (begränsat antal uppslag per dag).
async function upcName(ean: string): Promise<{ name: string; brand: string } | null> {
  try {
    const r = await fetch(`https://api.upcitemdb.com/prod/trial/lookup?upc=${ean}`, { headers: { "Accept": "application/json" } });
    if (!r.ok) return null;
    const j = await r.json();
    const it = (j.items ?? [])[0];
    if (!it) return null;
    const name = String(it.title ?? "").trim(), brand = String(it.brand ?? "").trim();
    return name || brand ? { name, brand } : null;
  } catch (_) { return null; }
}
// Poäng för hur väl en träff matchar söktexten (märke + namn från streckkodsdatabasen).
const fold = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 ]/g, " ");
const STOP = new Set(["vin", "wine", "vino", "vins", "the", "de", "la", "le", "les", "du", "di", "del", "and", "et", "cl", "ml", "75cl", "750ml", "rouge", "blanc", "red", "white", "aop", "aoc", "doc", "docg"]);
function rank(products: any[], q: string) {
  const toks = [...new Set(fold(q).split(/\s+/).filter((t) => t.length > 1 && !STOP.has(t) && !/^\d{1,3}$/.test(t)))];
  const year = (q.match(/\b(19|20)\d{2}\b/) ?? [""])[0];
  for (const p of products) {
    const hay = fold(`${p.name} ${p.producer}`);
    const hit = toks.length ? toks.filter((t) => hay.includes(t)).length / toks.length : 0;
    p.score = Math.round((hit + (p.volume === 750 ? 0.05 : 0) + (year && p.vintage === year ? 0.1 : 0)) * 100) / 100;
  }
  products.sort((a, b) => b.score - a.score);
  if (products[0] && products[0].score >= 0.75 && (!products[1] || products[1].score <= products[0].score - 0.2)) products[0].best = true;
  return products;
}
// Hämta aktuell version av ett sparat vin via artikelnumret (ny årgång, nytt pris).
async function fresh(cached: any): Promise<any> {
  if (cached?.sbId) { try { const { status, data } = await sbGet(`/product/productId/${cached.sbId}`); if (status === 200 && data?.productId) return normalize(data); } catch (_) { /* prova sökningen */ } }
  if (!cached?.artnr) return null;
  try {
    const res = await sbSearch(cached.artnr, 5);
    const p = (res.products ?? []).find((x: any) => String(x.productNumber) === String(cached.artnr) || String(x.productNumberShort) === String(cached.artnr).slice(0, -2));
    return p ? normalize(p) : null;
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
      if (hit?.data) {
        const f = await fresh(hit.data);
        if (f) { await db.from("wine_cache").update({ data: f, artnr: f.artnr, fetched_at: new Date().toISOString() }).eq("ean", ean); return json({ products: [f], cached: true }); }
        return json({ products: [hit.data], cached: true, stale: true });
      }
      const g = await byGtin(ean);
      if (g) {
        const p = normalize(g);
        await db.from("wine_cache").upsert({ ean, artnr: p.artnr, data: p, fetched_at: new Date().toISOString() });
        return json({ products: [p], cached: false, source: "gtin" });
      }
      const res = await sbSearch(ean, 10);
      let products = (res.products ?? []).filter(isWineish).map(normalize);
      let off: { name: string; brand: string } | null = null, query = "";
      if (!products.length) {
        off = await offName(ean);
        let src = off ? "Open Food Facts" : "";
        if (!off) { off = await upcName(ean); if (off) src = "UPCitemdb"; }
        if (off) {
          (off as any).src = src;
          // Sök först på märke + namn, sedan bara namnet.
          const tries = [...new Set([[off.brand, off.name].filter(Boolean).join(" "), off.name].filter((x) => x && x.length > 2))];
          for (const q of tries) {
            products = rank(((await sbSearch(q, 20)).products ?? []).filter(isWineish).map(normalize), [off.brand, off.name].join(" "));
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
      return json({ products: rank((res.products ?? []).filter(isWineish).map(normalize), q) });
    }
    if (b.action === "stores") {
      // Sök butik på ort, namn eller gatuadress. Hittar sökningen inget filtreras hela butikslistan.
      const q = String(b.q ?? "").trim();
      const H = { "Ocp-Apim-Subscription-Key": apiKey, "Origin": SITE, "Accept": "application/json", "User-Agent": "Mozilla/5.0" };
      const cap = (t: string) => String(t ?? "").toLowerCase().replace(/(^|[\s-])\S/g, (m) => m.toUpperCase());
      const map = (x: any) => ({ id: String(x.siteId), name: x.alias ? `${x.alias}, ${cap(x.city)}` : `${cap(x.city)}, ${x.streetAddress ?? x.displayName ?? ""}`.replace(/, $/, ""), city: cap(x.city), address: x.streetAddress ?? "" });
      let list: any[] = [];
      const r = await fetch(`https://api-extern.systembolaget.se/sb-api-ecommerce/v1/sitesearch/site?includePredictions=true&q=${encodeURIComponent(q)}`, { headers: H });
      if (r.ok) { const j = await r.json(); list = (j.siteSearchResults ?? []).filter((x: any) => !x.isAgent); }
      if (!list.length && q) {
        const all = await fetch("https://api-extern.systembolaget.se/sb-api-ecommerce/v1/site/stores", { headers: H });
        if (all.ok) {
          const fold = (t: string) => String(t ?? "").toLowerCase();
          const words = fold(q).split(/[\s,]+/).filter((w) => w.length > 1 && !/^\d{3}$/.test(w));
          list = ((await all.json()) ?? []).filter((x: any) => !x.isAgent && words.every((w) => fold([x.alias, x.displayName, x.streetAddress, x.city, x.postalCode].join(" ")).includes(w)));
        }
      }
      return json({ stores: list.slice(0, 25).map(map) });
    }
    if (b.action === "stock") {
      // Lagersaldo för ett vin i en butik. Vin utan produkt-id slås upp via artikelnumret.
      const storeId = String(b.storeId ?? "").replace(/[^\w-]/g, "");
      let productId = String(b.productId ?? "").replace(/\D/g, "");
      if (!productId && b.artnr) {
        const res = await sbSearch(String(b.artnr), 5);
        const p = (res.products ?? []).find((x: any) => String(x.productNumber) === String(b.artnr)) ?? (res.products ?? [])[0];
        if (p) productId = String(p.productId);
      }
      if (!storeId || !productId) return json({ known: false });
      const r = await fetch(`https://api-extern.systembolaget.se/sb-api-ecommerce/v1/stockbalance/store/${storeId}/${productId}/`, { headers: { "Ocp-Apim-Subscription-Key": apiKey, "Origin": SITE, "Accept": "application/json", "User-Agent": "Mozilla/5.0" } });
      if (r.status === 404) return json({ known: true, productId, stock: 0, inAssortment: false });
      if (!r.ok) return json({ error: `Systembolaget svarade ${r.status}` }, 502);
      const j = await r.json();
      return json({ known: true, productId, stock: Number(j.stock ?? 0), shelf: j.shelf ?? "", inAssortment: !!j.isInStoreAssortment });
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
      const q = String(b.q ?? "").trim();
      if (/^\d{8,14}$/.test(q)) { const r = await sbGet(`/product/gtin/${q.padStart(14, "0")}`); return json(r.data ?? { status: r.status }); }
      const res = await sbSearch(q, 3);
      return json(res);
    }
    return json({ error: "Okänd åtgärd." }, 400);
  } catch (e) {
    return json({ error: String((e as Error).message ?? e) }, 502);
  }
});
