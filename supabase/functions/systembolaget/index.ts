// WineVault – systembolaget
// Hämtar vinets uppgifter från Systembolaget. Det finns inget officiellt API för produkter längre,
// så funktionen använder samma sökning som systembolaget.se. Kan sluta fungera om de ändrar något.
// Bara inloggade användare i WineVault kan använda funktionen.
//   {action:'ean', ean}         slå upp en streckkod (cache först)
//   {action:'search', q}        sök på namn eller artikelnummer
//   {action:'raw', q}           visa Systembolagets svar oförändrat (för felsökning)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
// Versionen visas i appen under Inställningar, så att man ser att rätt kod är deployad.
const FN_VERSION = "3.8.3";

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
const FOODMAP: Record<string, string> = { "Nötkött": "Nöt", "Nöt": "Nöt", "Kött": "Nöt", "Lamm": "Lamm", "Vilt": "Vilt", "Fläsk": "Fläsk", "Fågel": "Fågel", "Fisk": "Fisk", "Skaldjur": "Skaldjur", "Ost": "Ost", "Pasta": "Pasta", "Grönsaker": "Grönsaker", "Vegetariskt": "Grönsaker", "Dessert": "Dessert", "Aperitif": "Aperitif", "Sällskapsdryck": "Sällskapsdryck", "Asiatiskt": "Asiatiskt", "Asiatisk mat": "Asiatiskt", "Avec/digestif": "Avec/digestif", "Avec": "Avec/digestif", "Digestif": "Avec/digestif", "Buffémat": "Buffémat", "Buffé": "Buffémat", "Drinkingrediens": "Drinkingrediens", "Grillat": "Grillat", "Hamburgare": "Hamburgare", "Kryddstarkt": "Kryddstarkt", "Kryddstark mat": "Kryddstarkt", "Pizza": "Pizza", "Snacks": "Snacks" };
const num = (v: unknown) => (v === null || v === undefined || v === "" ? "" : String(v));
const FOODWORDS: [RegExp, string][] = [[/nöt|biff|entrecôte|oxfilé/i, "Nöt"], [/lamm/i, "Lamm"], [/vilt|hjort|älg|rådjur/i, "Vilt"], [/fläsk|gris/i, "Fläsk"], [/kyckling|fågel|anka|kalkon/i, "Fågel"], [/fisk|lax|torsk/i, "Fisk"], [/skaldjur|räkor|hummer|ostron/i, "Skaldjur"], [/\bost/i, "Ost"], [/pasta/i, "Pasta"], [/vegetari|grönsak/i, "Grönsaker"], [/dessert/i, "Dessert"], [/aperitif/i, "Aperitif"], [/sällskap/i, "Sällskapsdryck"], [/asiat|sushi|thai/i, "Asiatiskt"], [/\bavec|digestif/i, "Avec/digestif"], [/buffé/i, "Buffémat"], [/grill/i, "Grillat"], [/hamburgare|burgare/i, "Hamburgare"], [/kryddstark|stark mat/i, "Kryddstarkt"], [/pizza/i, "Pizza"], [/snacks|tilltugg|chips/i, "Snacks"]];
function foodFromText(t: string) {
  const part = (t.match(/(serveras[^.]*|passar[^.]*|till [^.]*)/i) ?? [""])[0];
  return FOODWORDS.filter(([re]) => re.test(part)).map(([, f]) => f);
}
const sentence = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : "");

// Lagringsråd: leta i alla textfält efter meningar om lagring eller att vinet är drickfärdigt.
function findStorage(p: any): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(p ?? {})) {
    if (typeof v !== "string" || v.length > 2000) continue;
    for (const sent of v.split(/(?<=[.!?])\s+/)) if (/lagr|drickfärdig|drickklar/i.test(sent) && !/lagrats på|fatlagr|lagrad på/i.test(sent)) out.push(sent.trim());
    if (/^(isStorable|storage|preservable|cellaring)/i.test(k)) out.push(String(v));
  }
  return [...new Set(out)].slice(0, 3).join(" ");
}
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
    launch: String(p.productLaunchDate ?? "").slice(0, 10),
    storage: findStorage(p),
    casque: num(p.tasteClockCasque),
    assortment: p.assortmentText ?? "",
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

// ---------- Vivino (inofficiellt, används när Systembolaget saknar vinet) ----------
const VIV = "https://www.vivino.com";
const VUA = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0", "Accept-Language": "sv-SE,sv;q=0.9,en;q=0.8" };
const VTYPE: Record<number, string> = { 1: "rott", 2: "vitt", 3: "mouss", 4: "rose", 7: "sott", 24: "stark" };
const VCOUNTRY: Record<string, string> = { France: "Frankrike", Italy: "Italien", Spain: "Spanien", Portugal: "Portugal", Germany: "Tyskland", Austria: "Österrike", "United States": "USA", Chile: "Chile", Argentina: "Argentina", Australia: "Australien", "New Zealand": "Nya Zeeland", "South Africa": "Sydafrika", Hungary: "Ungern", Greece: "Grekland", Lebanon: "Libanon", Sweden: "Sverige", Uruguay: "Uruguay", Slovenia: "Slovenien", Croatia: "Kroatien", Georgia: "Georgien", Romania: "Rumänien", Bulgaria: "Bulgarien", Switzerland: "Schweiz", Canada: "Kanada", Israel: "Israel", Moldova: "Moldavien" };
const VFOOD: Record<string, string> = { Beef: "Nöt", Lamb: "Lamm", Pork: "Fläsk", Poultry: "Fågel", "Game (deer, venison)": "Vilt", Venison: "Vilt", Fish: "Fisk", "Lean fish": "Fisk", "Rich fish (salmon, tuna etc)": "Fisk", Shellfish: "Skaldjur", Pasta: "Pasta", Vegetarian: "Grönsaker", "Spicy food": "Kryddstarkt", "Appetizers and snacks": "Snacks", "Cured Meat": "Snacks", "Mild and soft cheese": "Ost", "Mature and hard cheese": "Ost", "Goat's Milk Cheese": "Ost", "Blue cheese": "Ost", Aperitif: "Aperitif", Appetizers: "Aperitif", Sweet: "Dessert", "Fruity desserts": "Dessert" };
const to12 = (v: unknown) => (typeof v === "number" && v > 0 ? String(Math.max(0, Math.min(12, Math.round((v - 1) / 4 * 12)))) : "");
const vimg = (u: string) => (u ? (u.startsWith("//") ? "https:" + u : u) : "");
function vivinoNorm(v: any, taste?: any) {
  const w = v.wine ?? {}, region = w.region ?? {}, country = region.country?.name ?? region.country ?? "";
  const st = taste?.structure ?? w.taste?.structure ?? {};
  const flavor = (taste?.flavor ?? w.taste?.flavor ?? []).slice(0, 4).map((f: any) => (f.primary_keywords ?? []).slice(0, 2).map((k: any) => k.name).join(", ")).filter(Boolean);
  const img = v.image?.variations?.bottle_large ?? v.image?.variations?.bottle_medium ?? v.image?.location ?? "";
  const foods = (w.foods ?? []).map((f: any) => VFOOD[f.name]).filter(Boolean);
  const grapes = (w.grapes ?? v.grapes ?? []).map((g: any) => g.name).filter(Boolean).join(", ");
  const sweetWhite = ["vitt", "rose", "mouss", "sott"].includes(VTYPE[w.type_id] ?? "");
  return {
    src: "vivino", vivinoWineId: String(w.id ?? ""), vivinoVintageId: String(v.id ?? ""),
    artnr: "", sbId: "", name: (w.winery?.name && w.name && !String(w.name).toLowerCase().includes(String(w.winery.name).toLowerCase()) ? `${w.winery.name} ${w.name}` : (w.name ?? v.name ?? "")), producer: w.winery?.name ?? "", vintage: v.year && v.year !== "N.V." ? String(v.year) : "",
    type: VTYPE[w.type_id] ?? "rott", style: "", country: VCOUNTRY[country] ?? country, region: region.name ?? "", grape: grapes,
    volume: 750, abv: v.wine_facts?.alcohol ? String(v.wine_facts.alcohol) : "", price: "",
    profile: { body: to12(st.intensity), tannin: sweetWhite ? "" : to12(st.tannin), acid: to12(st.acidity), sweet: sweetWhite ? to12(st.sweetness) : "" },
    food: [...new Set(foods)], desc: flavor.length ? `Smaknoter enligt Vivino: ${flavor.join("; ")}.` : "",
    imgUrl: vimg(img), imgUrl2: "", organic: false,
    rating: v.statistics?.ratings_average ?? w.statistics?.ratings_average ?? null, ratings: v.statistics?.ratings_count ?? null,
    vivinoUrl: w.id ? `${VIV}/w/${w.id}${v.year ? `?year=${v.year}` : ""}` : "",
  };
}
// Städa en söktext: bort med årgång, volym, alkoholhalt och ord som inte hjälper sökningen.
const NOISE = new Set(["aoc", "aop", "doc", "docg", "igt", "igp", "do", "doca", "ava", "vdp", "qba", "vin", "vino", "vinho", "wine", "wein", "rouge", "blanc", "rose", "rosé", "red", "white", "rot", "weiss", "weiß", "tinto", "blanco", "bianco", "rosso", "rött", "vitt", "flaska", "bottle", "cl", "ml", "l", "vol", "alc", "the", "de", "la", "le", "les", "du", "des", "di", "del", "della", "von", "and", "et", "y", "e"]);
function cleanQuery(q: string): string {
  const t = String(q ?? "").replace(/\b(19|20)\d{2}\b/g, " ").replace(/\b\d+([.,]\d+)?\s?(cl|ml|l|%)/gi, " ").replace(/[()\[\]"“”'’,;:/+&*!?–-]/g, " ").split(/\s+/).filter((w) => w && !NOISE.has(w.toLowerCase()) && !/^\d+$/.test(w));
  return t.join(" ").trim();
}
// Poäng för hur väl en Vivino-träff matchar söktexten (producent + namn + årgång).
function vRank(list: any[], q: string, year: string) {
  const toks = [...new Set(fold(q).split(/\s+/).filter((t) => t.length > 1 && !STOP.has(t)))];
  for (const p of list) {
    const hay = fold(`${p.name} ${p.producer} ${p.region}`);
    const hit = toks.length ? toks.filter((t) => hay.includes(t)).length / toks.length : 0;
    p.score = Math.round((hit + (year && p.vintage === year ? 0.15 : 0) + (p.ratings ? Math.min(0.05, Math.log10(p.ratings + 1) / 100) : 0)) * 100) / 100;
  }
  list.sort((a, b) => b.score - a.score);
  if (list[0] && list[0].score >= 0.75 && (!list[1] || list[1].score <= list[0].score - 0.15)) list[0].best = true;
  return list;
}
// Flera försök: hela den städade texten, sedan kortare varianter, sist bara producenten.
async function vivinoSmart(q: string): Promise<{ products: any[]; tried: string[]; debug: string }> {
  const year = (String(q).match(/\b(19|20)\d{2}\b/) ?? [""])[0];
  const clean = cleanQuery(q) || String(q).trim();
  const words = clean.split(/\s+/);
  const tries = [...new Set([clean, words.slice(0, 3).join(" "), words.slice(0, 2).join(" "), words[0]].filter((x) => x && x.length > 2))];
  const tried: string[] = []; let debug = "";
  for (const t of tries) {
    tried.push(t);
    const { list, debug: d } = await vivinoSearch(t); debug = d;
    if (list.length) {
      let ps = vRank(list.slice(0, 25).map((v) => vivinoNorm(v)), clean, year);
      // Vivino fyller på med populära viner som inte har med sökningen att göra: släng dem när det finns riktiga träffar.
      if (ps[0] && ps[0].score >= 0.6) ps = ps.filter((p) => p.score >= 0.4);
      return { products: ps.slice(0, 15), tried, debug };
    }
  }
  return { products: [], tried, debug };
}
// Sökning: Vivinos söksida har resultaten som JSON i sidan (data-preloaded-state).
async function vivinoSearch(q: string): Promise<{ list: any[]; debug: string }> {
  const r = await fetch(`${VIV}/search/wines?q=${encodeURIComponent(q)}`, { headers: { ...VUA, "Accept": "text/html" } });
  const html = await r.text();
  const unesc = (t: string) => t.replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  // 1) Äldre sidor: data-preloaded-state. 2) Nyare: JSON i <script>-taggar (__NEXT_DATA__, application/json, ld+json).
  const blobs: string[] = [];
  const pre = html.match(/data-preloaded-state="([^"]+)"/); if (pre) blobs.push(unesc(pre[1]));
  for (const m of html.matchAll(/<script[^>]*type="application\/(?:ld\+)?json"[^>]*>([\s\S]*?)<\/script>/g)) blobs.push(m[1]);
  for (const m of html.matchAll(/<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/g)) blobs.push(m[1]);
  for (const m of html.matchAll(/window\.__[A-Z_]+__\s*=\s*(\{[\s\S]*?\});\s*<\/script>/g)) blobs.push(m[1]);
  // 4) Vivinos nuvarande sida: JSON inbäddat i HTML-attribut (data-...="{&quot;...&quot;}").
  for (const m of html.matchAll(/=\s*"([\[{][^"]*?&quot;[^"]*)"/g)) blobs.push(unesc(m[1]));
  const found: any[] = []; const seen = new Set<string>();
  const walk = (o: any, depth = 0) => {
    if (!o || typeof o !== "object" || depth > 14) return;
    if (Array.isArray(o)) { for (const x of o) walk(x, depth + 1); return; }
    const v = o.vintage && o.vintage.wine ? o.vintage : (o.wine && o.wine.name ? o : null);
    if (v) { const k = String(v.id ?? v.wine.id); if (!seen.has(k)) { seen.add(k); found.push(v); } return; }
    for (const k of Object.keys(o)) walk(o[k], depth + 1);
  };
  let parsed = 0;
  for (const b of blobs) { try { walk(JSON.parse(b)); parsed++; } catch (_) { /* inte JSON */ } }
  if (found.length) return { list: found, debug: `status ${r.status}, ${found.length} träffar ur ${parsed} JSON-block` };
  // 3) Algolia: söksidan kan använda Vivinos Algolia-index direkt. Leta upp app-id och publik nyckel i sidan.
  const appId = (html.match(/["']?(?:applicationId|appId|algoliaAppId|ALGOLIA_APP_ID|application_id)["']?\s*[:=]\s*["']([A-Z0-9]{10})["']/) ?? [])[1];
  const apiKey = (html.match(/["']?(?:apiKey|searchApiKey|algoliaApiKey|ALGOLIA_API_KEY|search_api_key)["']?\s*[:=]\s*["']([a-f0-9]{32})["']/) ?? [])[1];
  if (appId && apiKey) {
    try {
      const a = await fetch(`https://${appId.toLowerCase()}-dsn.algolia.net/1/indexes/WINES_prod/query`, { method: "POST", headers: { "X-Algolia-Application-Id": appId, "X-Algolia-API-Key": apiKey, "Content-Type": "application/json" }, body: JSON.stringify({ query: q, hitsPerPage: 25 }) });
      if (a.ok) {
        const j = await a.json();
        const hits = (j.hits ?? []).map((h: any) => ({ id: h.vintages?.[0]?.id ?? h.id, year: h.vintages?.[0]?.year ?? "", image: h.image, statistics: h.statistics, wine: { id: h.id, name: h.name, seo_name: h.seo_name, type_id: h.type_id, winery: h.winery, region: h.region, statistics: h.statistics } }));
        return { list: hits, debug: `status ${r.status}, Algolia ${a.status}, ${hits.length} träffar` };
      }
      return { list: [], debug: `Algolia ${a.status}` };
    } catch (e) { return { list: [], debug: `Algolia fel: ${e}` }; }
  }
  const marks = ["preloaded", "__NEXT_DATA__", "application/json", "ld+json", "algolia", "Algolia", "search_results", "\"matches\"", "vintage", "__next_f"].map((m) => `${m}:${html.indexOf(m)}`).join(" ");
  return { list: [], debug: `status ${r.status}, ${html.length} tecken, ${blobs.length} block (${parsed} JSON), markörer ${marks}` };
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
    if (b.action === "version") return json({ version: FN_VERSION });
    // Ord för etikettläsningen: producenter, namn, områden och druvor från alla viner som appen känner till.
    if (b.action === "ocrwords") {
      const { data } = await db.from("wine_cache").select("data").order("fetched_at", { ascending: false }).limit(5000);
      const words = new Set<string>();
      for (const r of data ?? []) {
        const d: any = r.data ?? {};
        for (const t of [d.producer, d.name, d.region, d.grape, d.style].join(" ").split(/[\s,/()·&+-]+/)) {
          const w = t.replace(/^[^\p{L}]+|[^\p{L}']+$/gu, "");
          if (w.length >= 4 && w.length <= 30) words.add(w);
        }
      }
      // Gemensam ordlista för alla användare (tabellen ocr_dict): ord och rättelser som någon lärt appen.
      const fixes: Record<string, string> = {};
      try {
        const { data: od } = await db.from("ocr_dict").select("word, fix").order("updated_at", { ascending: false }).limit(20000);
        for (const r of od ?? []) { if (r.fix) fixes[r.word] = r.fix; else words.add(r.word); }
      } catch (_) { /* tabellen finns inte än */ }
      return json({ words: [...words].slice(0, 25000), fixes });
    }
    // Nytt på Systembolaget: veckans lansering i tillfälligt sortiment (viner). Prövar flera sätt att fråga.
    if (b.action === "news") {
      const base = `${API}?size=100&page=1&sortBy=ProductLaunchDate&sortDirection=Descending`;
      const tries = [
        `${base}&categoryLevel1=Vin&assortmentText=${encodeURIComponent("Tillfälligt sortiment")}`,
        `${base}&categoryLevel1=Vin`,
        `${base}&assortmentText=${encodeURIComponent("Tillfälligt sortiment")}`,
        base,
      ];
      const day = (d: Date) => d.toISOString().slice(0, 10);
      const now = new Date(), soon = day(new Date(now.getTime() + 21 * 864e5)), weekAgo = day(new Date(now.getTime() - 6 * 864e5));
      const dbg: string[] = [];
      for (const url of tries) {
        const call = () => fetch(url, { headers: { "Ocp-Apim-Subscription-Key": apiKey, "Origin": SITE, "Referer": SITE + "/", "Accept": "application/json", "User-Agent": "Mozilla/5.0" } });
        let r = await call();
        if (r.status === 401 || r.status === 403) { const k = await findKey(); if (k && k !== apiKey) { apiKey = k; r = await call(); } }
        if (!r.ok) { dbg.push(`${r.status}`); continue; }
        const data: any = await r.json().catch(() => null);
        const raw: any[] = data?.products ?? [];
        const wine = raw.filter((p) => /vin/i.test(String(p.categoryLevel1 ?? "")) && /tillfälligt/i.test(String(p.assortmentText ?? "")) && p.productLaunchDate);
        dbg.push(`${raw.length}→${wine.length}`);
        if (!wine.length) continue;
        const dates = [...new Set(wine.map((p) => String(p.productLaunchDate).slice(0, 10)))].filter((d) => d <= soon).sort();
        // Veckans släpp: första lanseringen från förra veckan och framåt, annars den senaste.
        const pick = dates.find((d) => d >= weekAgo) ?? dates[dates.length - 1];
        if (!pick) continue;
        const list = wine.filter((p) => String(p.productLaunchDate).slice(0, 10) === pick).map((p) => normalize(p));
        return json({ date: pick, upcoming: pick > day(now), products: list, debug: dbg.join(" | ") });
      }
      return json({ date: "", products: [], debug: dbg.join(" | ") });
    }
    if (b.action === "ocrlearn") {
      const clean = (t: unknown) => String(t ?? "").normalize("NFC").replace(/^[^\p{L}]+|[^\p{L}']+$/gu, "").slice(0, 30);
      const rows: any[] = []; const now = new Date().toISOString();
      for (const w of (Array.isArray(b.words) ? b.words : []).slice(0, 60)) { const t = clean(w); if (t.length >= 4 && /^[\p{L}' ]+$/u.test(t)) rows.push({ word: t, fix: null, updated_at: now }); }
      for (const [k, v] of Object.entries(b.fixes ?? {}).slice(0, 40)) { const raw = String(k).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 30), t = clean(v); if (raw.length >= 4 && t.length >= 4) rows.push({ word: raw, fix: t, updated_at: now }); }
      if (!rows.length) return json({ ok: true, n: 0 });
      const seen = new Set<string>(); const uniq = rows.filter((r) => !seen.has(r.word) && seen.add(r.word));
      const { error } = await db.from("ocr_dict").upsert(uniq, { onConflict: "word" });
      if (error) return json({ ok: false, error: error.message });
      return json({ ok: true, n: uniq.length });
    }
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
          const tries = [...new Set([cleanQuery([off.brand, off.name].filter(Boolean).join(" ")), cleanQuery(off.name), [off.brand, off.name].filter(Boolean).join(" ")].filter((x) => x && x.length > 2))];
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
      let res = await sbSearch(q, 20);
      let products = rank((res.products ?? []).filter(isWineish).map(normalize), q);
      let used = q;
      // Inga träffar: prova den städade texten innan vi ger upp.
      const c = cleanQuery(q);
      if (!products.length && c && c !== q) { res = await sbSearch(c, 20); products = rank((res.products ?? []).filter(isWineish).map(normalize), c); used = c; }
      return json({ products, used, didYouMean: res.metadata?.didYouMeanQuery ?? null });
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
    if (b.action === "vivino") {
      const q = String(b.q ?? "").trim();
      if (q.length < 2) return json({ products: [] });
      const r = await vivinoSmart(q);
      return json(r);
    }
    if (b.action === "vivinoWine") {
      // Hämta smakstrukturen för valt vin och slå ihop med sökträffen.
      const p = b.data ?? {};
      try {
        const r = await fetch(`${VIV}/api/wines/${String(b.wineId ?? p.vivinoWineId).replace(/\D/g, "")}/tastes`, { headers: { ...VUA, "Accept": "application/json" } });
        if (r.ok) {
          const j = await r.json(); const t = j.tastes ?? j;
          const n = vivinoNorm({ id: p.vivinoVintageId, year: p.vintage, wine: { id: p.vivinoWineId, name: p.name, winery: { name: p.producer }, type_id: Object.entries(VTYPE).find(([, v]) => v === p.type)?.[0] }, image: { location: p.imgUrl } }, t);
          return json({ product: { ...p, profile: n.profile, desc: n.desc || p.desc } });
        }
        return json({ product: p, debug: `tastes ${r.status}` });
      } catch (e) { return json({ product: p, debug: String(e) }); }
    }
    if (b.action === "vivinoRaw") {
      // Felsökning: visa korta utdrag runt intressanta ställen i Vivinos söksida.
      const r = await fetch(`${VIV}/search/wines?q=${encodeURIComponent(String(b.q ?? ""))}`, { headers: { ...VUA, "Accept": "text/html" } });
      const html = await r.text();
      const at = (m: string) => { const i = html.indexOf(m); return i < 0 ? null : html.slice(Math.max(0, i - 80), i + 320); };
      return json({ status: r.status, length: html.length, title: (html.match(/<title>([^<]*)/) ?? [])[1] ?? "", snippets: Object.fromEntries(["algolia", "Algolia", "__NEXT_DATA__", "application/json", "ld+json", "__next_f", "vintage", "Hofstudien"].map((m) => [m, at(m)])) });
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
