// Görünüm: arka plan ve dört köşe. raf_id 0 bütün sitenin görünümüdür, kendi görünümü olmayan raflar onu kullanır.
import { randomBytes } from "node:crypto";

export const KOSELER = { solust: "Sol üst", sagust: "Sağ üst", solalt: "Sol alt", sagalt: "Sağ alt" };
export const DESENLER = { kareli: "Kareli", noktali: "Noktalı", duz: "Düz" };
export const YAZILAR = { otomatik: "Otomatik", beyaz: "Beyaz", koyu: "Koyu" };
export const PERDELER = { 0: "Yok", 25: "Hafif", 45: "Orta", 65: "Güçlü" };
export const GORSEL_SINIRI = 1_500_000, FORM_SINIRI = 4_000_000;

const KOYU = "#12342c", SARI = "#ffd22e";
const bosKose = () => ({ metin: "", baglanti: "", gorsel: null });
const varsayilan = () => ({
  renk: "#0d6351", desen: "kareli", yazi: "otomatik", perde: "45", arka: null,
  koseler: Object.fromEntries(Object.keys(KOSELER).map((k) => [k, bosKose()])),
});

export function gorunumOku(metin) {
  const g = varsayilan();
  if (!metin) return g;
  const { koseler, ...ust } = JSON.parse(metin);
  Object.assign(g, ust);
  for (const k of Object.keys(KOSELER)) Object.assign(g.koseler[k], koseler?.[k]);
  return g;
}

// ---------- Renk ----------

function parlaklik(renk) {
  const [r, g, b] = [1, 3, 5].map((n) => {
    const d = parseInt(renk.slice(n, n + 2), 16) / 255;
    return d <= 0.04045 ? d / 12.92 : ((d + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function karsitlik(a, b) {
  const [az, cok] = [parlaklik(a), parlaklik(b)].sort((x, y) => x - y);
  return (cok + 0.05) / (az + 0.05);
}

/** Sayfaya konacak CSS. Yalnızca gorunumFormu'nun doğruladığı değerleri içerir. */
export function gorunumStili(g) {
  const koyuYazi = g.yazi === "koyu" ||
    (g.yazi === "otomatik" && !g.arka && karsitlik(g.renk, KOYU) > karsitlik(g.renk, "#ffffff"));
  const ton = koyuYazi ? "18,52,44" : "255,255,255";
  const vurguOlur = !koyuYazi && (g.arka || karsitlik(g.renk, SARI) >= 3);
  let fon;
  if (g.arka) {
    const p = `rgba(${koyuYazi ? "255,255,255" : "0,0,0"},${Number(g.perde) / 100})`;
    fon = `linear-gradient(${p},${p}),url(/gorsel/${g.arka}) center/cover no-repeat ${g.renk}`;
  } else if (g.desen === "duz") {
    fon = g.renk;
  } else if (g.desen === "noktali") {
    fon = `radial-gradient(rgba(${ton},.28) 2px,transparent 2.5px) 0 0/28px 28px ${g.renk}`;
  } else {
    const cizgi = (yon, saydam, boy) => `linear-gradient(${yon}rgba(${ton},${saydam}) 1px,transparent 1px) 0 0/${boy} ${boy}`;
    fon = [cizgi("", ".16", "120px"), cizgi("90deg,", ".16", "120px"), cizgi("", ".08", "24px"),
      `${cizgi("90deg,", ".08", "24px")} ${g.renk}`].join(",");
  }
  return `:root{--fon:${fon};--yazi:${koyuYazi ? KOYU : "#fff"};--vurgu:${vurguOlur ? SARI : "var(--yazi)"}}`;
}

// ---------- Form ----------

/** Dosya uzantısına değil içeriğine bakar. SVG betik taşıyabildiği için kabul edilmez. */
export function gorselTuru(b) {
  const metin = (bas, son) => b.toString("latin1", bas, son);
  if (metin(0, 8) === "\x89PNG\r\n\x1a\n") return "image/png";
  if (metin(0, 3) === "\xff\xd8\xff") return "image/jpeg";
  if (["GIF87a", "GIF89a"].includes(metin(0, 6))) return "image/gif";
  if (metin(0, 4) === "RIFF" && metin(8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Formu doğrular: { g, gorseller: [[id, tur, base64]], hata }. */
export async function gorunumFormu(eski, form, dosyalar, adresGecerli) {
  const g = structuredClone(eski), gorseller = [];
  let hata;
  const sec = (ad, liste) => { if (Object.hasOwn(liste, form[ad] ?? "")) g[ad] = form[ad]; };
  if (/^#[0-9a-f]{6}$/i.test(form.renk ?? "")) g.renk = form.renk.toLowerCase();
  sec("desen", DESENLER);
  sec("yazi", YAZILAR);
  sec("perde", PERDELER);

  async function gorselAl(ad, simdiki) {
    const dosya = dosyalar[ad];
    if (!dosya?.size) return `sil_${ad}` in form ? null : simdiki;
    if (dosya.size > GORSEL_SINIRI) { hata = "Görsel çok büyük. En fazla 1,5 MB olabilir."; return simdiki; }
    const veri = Buffer.from(await dosya.arrayBuffer()), tur = gorselTuru(veri);
    if (!tur) { hata = "Görsel açılamadı. PNG, JPG, WebP veya GIF dosyası seç."; return simdiki; }
    const id = randomBytes(12).toString("hex");
    gorseller.push([id, tur, veri.toString("base64")]);
    return id;
  }

  g.arka = await gorselAl("arka", g.arka);
  for (const [k, ad] of Object.entries(KOSELER)) {
    const kose = g.koseler[k];
    kose.metin = (form[`metin_${k}`] ?? "").slice(0, 80);
    kose.baglanti = form[`baglanti_${k}`] ?? "";
    if (kose.baglanti && !adresGecerli(kose.baglanti)) hata = `${ad} köşesinin bağlantısı https:// ile başlamalı.`;
    kose.gorsel = await gorselAl(k, kose.gorsel);
  }
  return { g, gorseller, hata };
}
