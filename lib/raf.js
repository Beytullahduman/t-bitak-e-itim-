// Raf: isteği karşılar, kuralları uygular, sayfayı seçer.
import { createHash, createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { SEMA, dbAc } from "./db.js";
import * as S from "./sayfalar.js";

const DAKIKA = 60_000, GUN = 86_400_000;
const OTURUM_SN = 12 * 3600;
const DENEME_SURESI = 10 * DAKIKA;
// Atölyede herkes aynı Wi-Fi adresinden çıkabilir; kod sınırı ona göre geniş.
const KOD_SINIRI = 100, SIFRE_SINIRI = 10;
const AYRILMIS = new Set(["yonetim", "giris", "api", "nabiz"]);

// ---------- Hazırlık ----------

let baglanti = null; // Promise<{ calistir, anahtar } | null>

async function hazirla(db) {
  if (!db) return null;
  const sonuc = await db([
    ...SEMA.map((s) => [s]),
    ["INSERT OR IGNORE INTO ayar VALUES ('anahtar', ?)", randomBytes(32).toString("hex")],
    ["SELECT deger FROM ayar WHERE anahtar='anahtar'"],
  ]);
  return { calistir: db, anahtar: sonuc.at(-1)[0].deger };
}

/** Testlerde kullanılacak veritabanını verir. */
export function dbKullan(db) { baglanti = hazirla(db); }

async function baglan() {
  baglanti ??= dbAc().then(hazirla);
  try { return await baglanti; } catch (hata) { baglanti = null; throw hata; }
}

// ---------- Yardımcılar ----------

const html = (govde, durum = 200, cerezler = []) => {
  const y = new Response(govde, { status: durum, headers: { "Content-Type": "text/html; charset=utf-8" } });
  for (const c of cerezler) y.headers.append("Set-Cookie", c);
  return y;
};
const git = (yol, cerezler = []) => {
  const y = new Response(null, { status: 303, headers: { Location: yol } });
  for (const c of cerezler) y.headers.append("Set-Cookie", c);
  return y;
};
const cerezYap = (i, ad, deger, sn) =>
  `${ad}=${deger}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sn}${i.koken.startsWith("https:") ? "; Secure" : ""}`;
const esit = (a, b) => timingSafeEqual(createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest());
const imzala = (i, metin) => createHmac("sha256", i.anahtar).update(metin).digest("hex");

export function kisaAdYap(metin) {
  const harf = { ç: "c", ğ: "g", ı: "i", ö: "o", ş: "s", ü: "u" };
  return metin.trim().toLocaleLowerCase("tr").replace(/[çğıöşü]/g, (h) => harf[h])
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "");
}

export function kaynakTuru(adres) {
  const { hostname, pathname } = new URL(adres);
  const yol = pathname.toLowerCase();
  const alanda = (...a) => a.some((x) => hostname === x || hostname.endsWith(`.${x}`));
  if (alanda("youtube.com", "youtu.be", "vimeo.com")) return "Video";
  if (yol.endsWith(".pdf")) return "PDF";
  if (/\.docx?$/.test(yol) || (alanda("docs.google.com") && yol.startsWith("/document"))) return "Word";
  if (/\.pptx?$/.test(yol) || (alanda("docs.google.com") && yol.startsWith("/presentation"))) return "Sunum";
  if (alanda("drive.google.com")) return yol.includes("/folders/") ? "Klasör" : "Dosya";
  return "Site";
}

function adresGecerli(adres) {
  if (adres.length > 2000 || /\s/.test(adres)) return false;
  try { return ["http:", "https:"].includes(new URL(adres).protocol); } catch { return false; }
}

// IP adresi açık halde saklanmaz: anahtarlı özeti tutulur, süresi dolunca silinir.
const denemeAnahtari = (i, tur) => imzala(i, `deneme:${tur}:${i.ip}`).slice(0, 32);
const denemeSay = (i, tur) =>
  ["SELECT COUNT(*) n FROM deneme WHERE anahtar=? AND zaman>?", denemeAnahtari(i, tur), Date.now() - DENEME_SURESI];
const denemeEkle = (i, tur) => i.calistir([
  ["DELETE FROM deneme WHERE zaman<?", Date.now() - DENEME_SURESI],
  ["INSERT INTO deneme VALUES (?,?)", denemeAnahtari(i, tur), Date.now()],
]);
const eskiIsimleriSil = () =>
  ["DELETE FROM katilimci WHERE zaman<?", Date.now() - S.ISIM_SAKLAMA_GUN * GUN];

// ---------- Katılımcı ----------

/** Rafı bulur ya da gösterilecek hata sayfasını döndürür: [raf, yanit]. */
async function rafBul(i, anahtar) {
  const [[{ n }], [raf]] = await i.calistir([
    denemeSay(i, "kod"), ["SELECT * FROM raf WHERE kod=? OR kisa_ad=?", anahtar, anahtar],
  ]);
  if (n >= KOD_SINIRI) return [null, html(S.girisSayfasi("Çok fazla yanlış kod denendi. 10 dakika sonra tekrar dene."), 429)];
  if (raf) return [raf];
  await denemeEkle(i, "kod");
  return [null, html(S.girisSayfasi("Bu kodla bir raf yok. Ekrandaki 6 rakamı kontrol edip tekrar yaz."), 404)];
}

async function katilimci(i) {
  if (i.yol === "/") return html(S.girisSayfasi());
  if (i.yol === "/giris") {
    if (!i.post) return git("/");
    const kod = (i.form.kod ?? "").replace(/\s/g, "");
    const [raf, hata] = await rafBul(i, /^\d+$/.test(kod) ? kod : kisaAdYap(kod));
    return hata ?? git(`/${raf.kod}?g=kod`);
  }

  const [raf, hata] = await rafBul(i, i.yol.replace(/^\/+|\/+$/g, "").toLowerCase());
  if (hata) return hata;
  const isimCerezi = `isim_${raf.id}`, sayacCerezi = `sayac_${raf.id}`;

  if (i.post) {
    if (raf.isim_modu === "gizli") return git(`/${raf.kod}`);
    const ad = (i.form.ad ?? "").split(/\s+/).filter(Boolean).join(" ").slice(0, 80);
    const durum = ad && !("gec" in i.form) ? "var" : "yok";
    if (durum === "yok" && raf.isim_modu === "zorunlu") {
      return html(S.isimSayfasi(raf, "Kaynakları görmek için adını ve soyadını yaz."));
    }
    if (durum === "var") {
      await i.calistir([["INSERT INTO katilimci (raf_id, ad, zaman) VALUES (?,?,?)", raf.id, ad, Date.now()]]);
    }
    return git(`/${raf.kod}`, [cerezYap(i, isimCerezi, `${durum}.${imzala(i, `isim:${raf.id}:${durum}`)}`, 180 * 86400)]);
  }

  // Kişiyi tanımlamayan giriş sayacı: aynı tarayıcı 12 saatte bir kez sayılır.
  const cerezler = [];
  if (!(sayacCerezi in i.cerez)) {
    const sutun = { qr: "g_qr", kod: "g_kod" }[i.sorgu.get("g")] ?? "g_baglanti";
    await i.calistir([[`UPDATE raf SET ${sutun}=${sutun}+1 WHERE id=?`, raf.id]]);
    cerezler.push(cerezYap(i, sayacCerezi, "1", OTURUM_SN));
  }
  if (i.sorgu.has("g")) return git(`/${raf.kod}`, cerezler);

  if (raf.isim_modu !== "gizli") {
    const [durum, imza = ""] = (i.cerez[isimCerezi] ?? "").split(".");
    if (!esit(imza, imzala(i, `isim:${raf.id}:${durum}`)) || (raf.isim_modu === "zorunlu" && durum !== "var")) {
      return html(S.isimSayfasi(raf), 200, cerezler);
    }
  }
  const [kaynaklar] = await i.calistir([["SELECT * FROM kaynak WHERE raf_id=? ORDER BY sira, id", raf.id]]);
  return html(S.rafSayfasi(raf, kaynaklar), 200, cerezler);
}

// ---------- Eğitmen ----------

// Şifre imzaya katılır: şifre değişince eski oturumlar kapanır.
const oturumImzasi = (i, bitis) => imzala(i, `oturum:${bitis}:${i.sifre}`);

function oturumAcik(i) {
  const [bitis, imza = ""] = (i.cerez.oturum ?? "").split(".");
  return /^\d{1,15}$/.test(bitis) && Number(bitis) > Date.now() && esit(imza, oturumImzasi(i, bitis));
}

async function oturumAkisi(i) {
  if (i.sifre.length < 10) {
    return html(S.bilgiSayfasi("Kurulum bekleniyor",
      "Vercel ayarlarında EGITMEN_SIFRESI değerini en az 10 karakter olarak gir, sonra siteyi yeniden yayımla."), 503);
  }
  if (!i.post || i.yol !== "/yonetim/oturum") return html(S.sifreSayfasi());
  const [[{ n }]] = await i.calistir([denemeSay(i, "sifre")]);
  if (n >= SIFRE_SINIRI) return html(S.sifreSayfasi("Çok fazla yanlış deneme. 10 dakika sonra tekrar dene."), 429);
  if (!esit(i.form.sifre ?? "", i.sifre)) {
    await denemeEkle(i, "sifre");
    return html(S.sifreSayfasi("Şifre yanlış."));
  }
  const bitis = String(Date.now() + OTURUM_SN * 1000);
  return git("/yonetim", [cerezYap(i, "oturum", `${bitis}.${oturumImzasi(i, bitis)}`, OTURUM_SN)]);
}

function rafFormuOku({ form }) {
  const veri = {
    baslik: (form.baslik ?? "").slice(0, 100), aciklama: (form.aciklama ?? "").slice(0, 300),
    kisa_ad: kisaAdYap(form.kisa_ad ?? "") || null, isim_modu: form.isim_modu ?? "gizli",
  };
  let hata;
  if (!veri.baslik) hata = "Rafa bir ad ver.";
  else if (!Object.hasOwn(S.ISIM_MODLARI, veri.isim_modu)) hata = "Ad soyad seçeneklerinden birini seç.";
  else if (AYRILMIS.has(veri.kisa_ad) || /^\d+$/.test(veri.kisa_ad ?? "")) {
    hata = "Bu kısa adres kullanılamaz. İçinde harf olan başka bir ad dene.";
  }
  return [veri, hata];
}

/** Kaydeder ve raf kimliğini döndürür; kısa adres doluysa undefined. */
async function rafKaydet(i, veri, id = null) {
  const degerler = [veri.baslik, veri.aciklama, veri.kisa_ad, veri.isim_modu];
  if (veri.kisa_ad) {
    const [[dolu]] = await i.calistir([["SELECT 1 FROM raf WHERE kisa_ad=? AND id IS NOT ?", veri.kisa_ad, id]]);
    if (dolu) return undefined;
  }
  if (id) {
    await i.calistir([["UPDATE raf SET baslik=?, aciklama=?, kisa_ad=?, isim_modu=? WHERE id=?", ...degerler, id]]);
    return id;
  }
  for (;;) {
    // Kod daha önce kullanıldıysa satır eklenmez, yeni kodla denenir.
    const [[yeni]] = await i.calistir([[
      `INSERT INTO raf (baslik, aciklama, kisa_ad, isim_modu, kod, olusma) VALUES (?,?,?,?,?,?)
       ON CONFLICT (kod) DO NOTHING RETURNING id`,
      ...degerler, String(randomInt(100000, 1000000)), Date.now()]]);
    if (yeni) return yeni.id;
  }
}

async function raflar(i, veri, hata) {
  const [, liste] = await i.calistir([eskiIsimleriSil(),
    ["SELECT r.*, (SELECT COUNT(*) FROM kaynak WHERE raf_id=r.id) adet FROM raf r ORDER BY olusma DESC, id DESC"]]);
  return html(S.raflarSayfasi(liste, veri, hata));
}

async function duzenle(i, raf, ek) {
  const [, kaynaklar, kisiler] = await i.calistir([eskiIsimleriSil(),
    ["SELECT * FROM kaynak WHERE raf_id=? ORDER BY sira, id", raf.id],
    ["SELECT * FROM katilimci WHERE raf_id=? ORDER BY zaman DESC, id DESC", raf.id]]);
  return html(S.duzenleSayfasi(raf, kaynaklar, kisiler, ek));
}

async function yonetim(i) {
  if (!oturumAcik(i)) return oturumAkisi(i);
  const [ilk, islem = "", fazla] = i.yol.split("/").filter(Boolean).slice(1);
  if (!ilk || ilk === "oturum") return i.post ? git("/yonetim") : raflar(i);
  if (ilk === "cikis" && i.post) return git("/", [cerezYap(i, "oturum", "", 0)]);
  if (ilk === "yeni" && i.post) {
    const [veri, hata] = rafFormuOku(i);
    const id = hata ? undefined : await rafKaydet(i, veri);
    return id ? git(`/yonetim/${id}`) : raflar(i, veri, hata ?? "Bu kısa adres başka bir rafta kullanılıyor.");
  }

  const [[raf]] = /^\d{1,9}$/.test(ilk) && !fazla
    ? await i.calistir([["SELECT * FROM raf WHERE id=?", Number(ilk)]]) : [[]];
  if (!raf) return git("/yonetim");
  const taban = `/yonetim/${raf.id}`;

  if (!i.post) {
    if (islem === "yansit") return html(S.yansitSayfasi(raf, i.koken));
    if (islem === "sayac") return Response.json({ giris: S.toplamGiris(raf) });
    return islem ? git(taban) : duzenle(i, raf);
  }
  if (islem === "") {
    const [veri, hata] = rafFormuOku(i);
    if (hata) return duzenle(i, { ...raf, ...veri }, { hata });
    if (!await rafKaydet(i, veri, raf.id)) {
      return duzenle(i, { ...raf, ...veri }, { hata: "Bu kısa adres başka bir rafta kullanılıyor." });
    }
  } else if (islem === "sil") {
    await i.calistir([
      ["DELETE FROM kaynak WHERE raf_id=?", raf.id], ["DELETE FROM katilimci WHERE raf_id=?", raf.id],
      ["DELETE FROM raf WHERE id=?", raf.id]]);
    return git("/yonetim");
  } else if (islem === "isimleri-sil") {
    await i.calistir([["DELETE FROM katilimci WHERE raf_id=?", raf.id]]);
  } else if (islem === "kaynak") {
    const adres = i.form.adres ?? "", baslik = (i.form.baslik ?? "").slice(0, 150);
    if (!adresGecerli(adres) || !baslik) {
      return duzenle(i, raf, { form: i.form, kaynakHata: "Bağlantı https:// ile başlamalı ve kaynağın bir adı olmalı." });
    }
    await i.calistir([[`INSERT INTO kaynak (raf_id, sira, baslik, adres, tur, aciklama)
      VALUES (?, (SELECT COALESCE(MAX(sira),0)+1 FROM kaynak WHERE raf_id=?), ?,?,?,?)`,
    raf.id, raf.id, baslik, adres, kaynakTuru(adres), (i.form.aciklama ?? "").slice(0, 300)]]);
  } else if (islem === "kaynak-islem") {
    const [satirlar] = await i.calistir([["SELECT id FROM kaynak WHERE raf_id=? ORDER BY sira, id", raf.id]]);
    const sirali = satirlar.map((k) => k.id), yer = sirali.indexOf(Number(i.form.kaynak));
    if (yer >= 0 && i.form.islem === "sil") {
      await i.calistir([["DELETE FROM kaynak WHERE id=?", sirali[yer]]]);
    } else if (yer > 0 && i.form.islem === "yukari") {
      [sirali[yer - 1], sirali[yer]] = [sirali[yer], sirali[yer - 1]];
      await i.calistir(sirali.map((id, s) => ["UPDATE kaynak SET sira=? WHERE id=?", s, id]));
    }
  }
  return git(taban);
}

// ---------- Giriş noktası ----------

async function istekOku(istek) {
  const url = new URL(istek.url);
  const host = istek.headers.get("host") ?? url.host;
  const sema = istek.headers.get("x-forwarded-proto") ?? url.protocol.slice(0, -1);
  const i = {
    // vercel.json bütün adresleri tek işleve yönlendirir, asıl yolu __yol ile taşır.
    yol: url.searchParams.get("__yol") ?? url.pathname,
    sorgu: url.searchParams, post: istek.method === "POST", form: {},
    ip: istek.headers.get("x-real-ip") ?? "", koken: `${sema}://${host}`,
    sifre: (process.env.EGITMEN_SIFRESI ?? "").trim(),
    cerez: Object.fromEntries((istek.headers.get("cookie") ?? "").split(/;\s*/).map((c) => {
      const k = c.indexOf("=");
      return [c.slice(0, k), c.slice(k + 1)];
    })),
  };
  if (i.post) {
    const koken = istek.headers.get("origin");
    if (koken && koken !== i.koken) return [null, new Response("Bu istek başka bir siteden geldi.", { status: 403 })];
    const govde = await istek.text();
    if (govde.length > 65536) return [null, new Response("Gönderilen form çok büyük.", { status: 413 })];
    i.form = Object.fromEntries([...new URLSearchParams(govde)].map(([k, v]) => [k, v.trim()]));
  }
  return [i];
}

async function yanitla(istek) {
  if (!["GET", "HEAD", "POST"].includes(istek.method)) return new Response("Desteklenmeyen istek.", { status: 405 });
  const [i, ret] = await istekOku(istek);
  if (ret) return ret;
  if (i.yol === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n");
  if (i.yol === "/favicon.ico") return new Response(null, { status: 204 });
  const db = await baglan();
  if (!db) {
    return html(S.bilgiSayfasi("Kurulum bekleniyor", "Vercel projesine Turso veritabanını bağla, sonra siteyi yeniden yayımla."), 503);
  }
  Object.assign(i, db);
  if (i.yol === "/nabiz") {
    // Günlük görev: süresi dolan kayıtları siler, ücretsiz veritabanının uykuya geçmesini önler.
    await i.calistir([eskiIsimleriSil(), ["DELETE FROM deneme WHERE zaman<?", Date.now() - DENEME_SURESI]]);
    return new Response("tamam");
  }
  return i.yol === "/yonetim" || i.yol.startsWith("/yonetim/") ? yonetim(i) : katilimci(i);
}

export async function isle(istek) {
  let y;
  try {
    y = await yanitla(istek);
  } catch (hata) {
    console.error(hata);
    y = html(S.bilgiSayfasi("Sayfa açılamadı", "Birkaç saniye bekleyip sayfayı yenile."), 500);
  }
  const b = y.headers;
  b.set("Cache-Control", "no-store");
  b.set("X-Content-Type-Options", "nosniff");
  b.set("Referrer-Policy", "same-origin");
  b.set("Content-Security-Policy", "default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self'; " +
    "connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  return y;
}
