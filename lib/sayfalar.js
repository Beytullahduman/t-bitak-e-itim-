// Bütün HTML burada üretilir. Dışarıdan gelen her metin e() ile kaçışlanır.
import { DESENLER, KOSELER, PERDELER, YAZILAR, gorunumOku, gorunumStili } from "./gorunum.js";
import { svg } from "./qr.js";

export const AD = "Raf";
export const ISIM_SAKLAMA_GUN = 30;
export const ISIM_MODLARI = {
  gizli: ["Sorma", "Alan görünmez. Kodu giren doğrudan kaynakları görür."],
  istege: ["İsteğe bağlı sor", "Alan görünür, boş geçilebilir."],
  zorunlu: ["Zorunlu tut", "Ad soyad yazmayan kaynakları göremez."],
};

const KACIS = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const e = (m) => String(m ?? "").replace(/[&<>"']/g, (k) => KACIS[k]);
const kodYaz = (kod) => `${kod.slice(0, 3)} ${kod.slice(3)}`;
const uyari = (m) => (m ? `<p class="uyari" role="alert">${e(m)}</p>` : "");
const tarih = (ms) => new Date(ms).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "short" });
export const toplamGiris = (raf) => raf.g_qr + raf.g_kod + raf.g_baglanti;

function sayfa(baslik, icerik, { g, sinif = "" } = {}) {
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${e(baslik)}</title>
<link rel="stylesheet" href="/stil.css">${g ? `<style>${gorunumStili(g)}</style>` : ""}<script src="/raf.js" defer></script>
</head><body class="${sinif}">${icerik}</body></html>`;
}

function kose(k) {
  if (!k.metin && !k.gorsel) return "<span></span>";
  const ic = (k.gorsel ? `<img src="/gorsel/${k.gorsel}" alt="${k.metin ? "" : "Logo"}">` : "") + (k.metin ? `<span>${e(k.metin)}</span>` : "");
  return k.baglanti ? `<a class="kose" href="${e(k.baglanti)}" target="_blank" rel="noopener noreferrer">${ic}</a>` : `<span class="kose">${ic}</span>`;
}
const doluMu = (k) => k.metin || k.gorsel;
/** Üst ya da alt iki köşe; orta verilirse aralarına yazılır. */
function koseler(g, yer, orta = "") {
  const sol = g.koseler[`sol${yer}`], sag = g.koseler[`sag${yer}`];
  return doluMu(sol) || doluMu(sag) || orta ? `<div class="koseler">${kose(sol)}${orta}${kose(sag)}</div>` : "";
}

/** Ortalanmış tek kutulu sayfa. */
function ortaSayfa(baslik, icerik, g = gorunumOku()) {
  return sayfa(baslik, `<div class="cerceve"><div>${koseler(g, "ust")}</div>
<main class="orta">${icerik}</main><div>${koseler(g, "alt")}</div></div>`, { g, sinif: "mat" });
}

export function bilgiSayfasi(baslik, metin) {
  return ortaSayfa(baslik, `<h1>${e(baslik)}</h1><p>${e(metin)}</p>`);
}

// ---------- Katılımcı ----------

export function girisSayfasi(hata, gorunum) {
  return ortaSayfa(`${AD}: kodu yaz`, `
  <h1 class="marka">${AD}</h1>
  <form class="kagit giris" method="post" action="/giris">
    <label for="kod">Ekrandaki kodu yaz</label>
    <input id="kod" name="kod" class="kod-kutusu" inputmode="numeric" autocomplete="off"
      maxlength="7" placeholder="000 000" required autofocus>
    ${uyari(hata)}
    <button>Rafı aç</button>
  </form>
  <a class="alt-link" href="/yonetim">Eğitmen girişi</a>`, gorunumOku(gorunum));
}

export function isimSayfasi(raf, hata) {
  const zorunlu = raf.isim_modu === "zorunlu";
  return ortaSayfa(raf.baslik, `
  <h1>${e(raf.baslik)}</h1>
  <form class="kagit giris" method="post" action="/${raf.kod}">
    <label for="ad">Adın ve soyadın${zorunlu ? "" : " (isteğe bağlı)"}</label>
    <input id="ad" name="ad" maxlength="80" autocomplete="name" ${zorunlu ? "required" : ""} autofocus>
    ${uyari(hata)}
    <p class="kucuk">Adını yalnızca eğitmen görür. ${ISIM_SAKLAMA_GUN} gün sonra silinir.</p>
    <button>Kaynakları gör</button>
    ${zorunlu ? "" : '<button class="ikincil" name="gec" value="1" formnovalidate>İsim yazmadan geç</button>'}
  </form>`, gorunumOku(raf.gorunum));
}

const TUR_SINIFI = { Video: "video", PDF: "pdf", Word: "word", Sunum: "sunum", Klasör: "klasor", Dosya: "dosya" };

function kaynakSatiri(k) {
  return `<span class="tur tur-${TUR_SINIFI[k.tur] ?? "site"}">${e(k.tur)}</span>` +
    `<span class="metin"><strong>${e(k.baslik)}</strong>${k.aciklama ? `<span class="kucuk">${e(k.aciklama)}</span>` : ""}</span>`;
}

export function rafSayfasi(raf, kaynaklar) {
  const liste = kaynaklar.map((k) =>
    `<li><a href="${e(k.adres)}" target="_blank" rel="noopener noreferrer">${kaynakSatiri(k)}</a></li>`).join("");
  const g = gorunumOku(raf.gorunum);
  return sayfa(raf.baslik, `
<header class="raf-basi dar">${koseler(g, "ust")}<h1>${e(raf.baslik)}</h1>${raf.aciklama ? `<p>${e(raf.aciklama)}</p>` : ""}</header>
<main class="dar raf-ici">${liste ? `<ul class="kaynaklar">${liste}</ul>`
    : '<p class="bos">Bu rafa henüz kaynak konmadı. Eğitmen ekleyince burada görünecek.</p>'}
<p class="kucuk son">Sonra dönmek için bu sayfayı kaydet ya da kodu not al: <b>${kodYaz(raf.kod)}</b>
${raf.kisa_ad ? `(kısa adres: /${e(raf.kisa_ad)})` : ""}</p>${koseler(g, "alt")}</main>`, { g, sinif: "mat" });
}

// ---------- Eğitmen ----------

const ustCubuk = `<nav class="ust"><a href="/yonetim">${AD}</a>
<form method="post" action="/yonetim/cikis"><button class="ikincil">Çıkış yap</button></form></nav>`;

export function sifreSayfasi(hata) {
  return ortaSayfa("Eğitmen girişi", `<h1>Eğitmen girişi</h1>
<form class="kagit giris" method="post" action="/yonetim/oturum">
<label for="sifre">Şifre</label>
<input id="sifre" name="sifre" type="password" required autocomplete="current-password" autofocus>
${uyari(hata)}<button>Giriş yap</button></form>
<a class="alt-link" href="/">Kod girişine dön</a>`);
}

function rafFormu(raf, eylem, dugme) {
  const secili = raf.isim_modu ?? "gizli";
  const modlar = Object.entries(ISIM_MODLARI).map(([k, [ad, acik]]) => `<label class="secenek">
<input type="radio" name="isim_modu" value="${k}" ${k === secili ? "checked" : ""}><span><b>${ad}</b><span class="kucuk">${acik}</span></span></label>`).join("");
  return `<form method="post" action="${eylem}" class="form">
<label>Raf adı<input name="baslik" maxlength="100" required value="${e(raf.baslik)}" placeholder="Robotik atölyesi"></label>
<label>Açıklama (isteğe bağlı)<input name="aciklama" maxlength="300" value="${e(raf.aciklama)}"></label>
<label>Kısa adres (isteğe bağlı)<input name="kisa_ad" maxlength="40" value="${e(raf.kisa_ad)}" placeholder="robotik"></label>
<fieldset><legend>Girişte ad soyad</legend>${modlar}</fieldset>
<button>${dugme}</button></form>`;
}

export function raflarSayfasi(raflar, veri = {}, hata) {
  const liste = raflar.map((r) => `<li><a href="/yonetim/${r.id}"><span class="mini-kod">${kodYaz(r.kod)}</span>
<span class="metin"><strong>${e(r.baslik)}</strong><span class="kucuk">${r.adet} kaynak, ${toplamGiris(r)} giriş</span></span></a></li>`).join("");
  return sayfa("Rafların", `${ustCubuk}<main class="dar"><div class="baslik-satiri"><h1>Rafların</h1><a class="dugme ikincil" href="/yonetim/gorunum">Site görünümü</a></div>
${liste ? `<ul class="kaynaklar">${liste}</ul>` : '<p class="bos">İlk rafını aşağıdan oluştur.</p>'}
<section><h2>Yeni raf</h2>${uyari(hata)}${rafFormu(veri, "/yonetim/yeni", "Rafı oluştur")}</section></main>`);
}

export function duzenleSayfasi(raf, kaynaklar, kisiler, { hata, kaynakHata, form = {} } = {}) {
  const taban = `/yonetim/${raf.id}`;
  const satirlar = kaynaklar.map((k, i) => `<li><div class="satir">${kaynakSatiri(k)}
<form method="post" action="${taban}/kaynak-islem"><input type="hidden" name="kaynak" value="${k.id}">
<button class="ikincil" name="islem" value="yukari" ${i ? "" : "disabled"} aria-label="${e(k.baslik)}: yukarı taşı">Yukarı</button>
<button class="ikincil" name="islem" value="sil" aria-label="${e(k.baslik)}: kaldır">Kaldır</button></form></div></li>`).join("");
  let kisiBolumu = "";
  if (kisiler.length || raf.isim_modu !== "gizli") {
    const adlar = kisiler.map((k) => `<li>${e(k.ad)} <span class="kucuk">${tarih(k.zaman)}</span></li>`).join("");
    kisiBolumu = `<section><h2>Adını yazanlar (${kisiler.length})</h2>
<p class="kucuk">İsimler ${ISIM_SAKLAMA_GUN} gün sonra kendiliğinden silinir.</p>
${adlar ? `<ol class="kisiler">${adlar}</ol><details><summary>Bütün isimleri sil</summary>
<form method="post" action="${taban}/isimleri-sil"><button class="tehlike">Evet, kalıcı olarak sil</button></form></details>`
    : '<p class="bos">Henüz adını yazan yok.</p>'}</section>`;
  }
  return sayfa(raf.baslik, `${ustCubuk}<main class="dar">
<div class="baslik-satiri"><h1>${e(raf.baslik)}</h1><div class="dugmeler"><a class="dugme ikincil" href="${taban}/gorunum">Görünüm</a>
<a class="dugme" href="${taban}/yansit">Ekrana yansıt</a></div></div>
<p>Kod <b>${kodYaz(raf.kod)}</b>. Girişler: QR ile ${raf.g_qr}, kod yazarak ${raf.g_kod}, bağlantıyla ${raf.g_baglanti}.
<a href="/${raf.kod}" target="_blank">Katılımcı gibi gör</a></p>
<section><h2>Kaynaklar</h2>${satirlar ? `<ul class="kaynaklar">${satirlar}</ul>` : '<p class="bos">Raf boş. İlk bağlantıyı ekle.</p>'}
<form method="post" action="${taban}/kaynak" class="form">${uyari(kaynakHata)}
<label>Bağlantı<input name="adres" type="url" required maxlength="2000" placeholder="https://" value="${e(form.adres)}"></label>
<label>Görünecek ad<input name="baslik" required maxlength="150" value="${e(form.baslik)}"></label>
<label>Not (isteğe bağlı)<input name="aciklama" maxlength="300" value="${e(form.aciklama)}"></label>
<p class="kucuk">Drive bağlantılarında erişimi "Bağlantıya sahip olan herkes" yap, sonra gizli pencerede dene.</p>
<button>Kaynağı ekle</button></form></section>
${kisiBolumu}
<section><h2>Raf ayarları</h2>${uyari(hata)}${rafFormu(raf, taban, "Ayarları kaydet")}
<details><summary>Rafı sil</summary><p>Kod çalışmaz olur; kaynak listesi ve isimler silinir. Geri alınamaz.</p>
<form method="post" action="${taban}/sil"><button class="tehlike">Evet, kalıcı olarak sil</button></form></details>
</section></main>`);
}

const secenekler = (liste, secili) => Object.entries(liste).map(([k, ad]) =>
  `<option value="${k}" ${k === String(secili) ? "selected" : ""}>${ad}</option>`).join("");

function gorselAlani(ad, etiket, id) {
  return `<label>${etiket}<input type="file" name="${ad}" accept="image/png,image/jpeg,image/webp,image/gif"></label>
${id ? `<div class="yuklu"><img src="/gorsel/${id}" alt="Şu anki görsel"><label class="kutu"><input type="checkbox" name="sil_${ad}" value="1"> Bu görseli kaldır</label></div>` : ""}`;
}

/** raf boşsa bütün sitenin görünümü düzenlenir. */
export function gorunumSayfasi(raf, g, { kendi, kayitli, hata }) {
  const yol = raf ? `/yonetim/${raf.id}/gorunum` : "/yonetim/gorunum";
  const aciklama = !raf ? "Kod yazma sayfasında ve kendi görünümü olmayan raflarda kullanılır."
    : kendi ? "Bu rafın kendi görünümü var." : "Bu raf şu an site görünümünü kullanıyor. Kaydedersen kendi görünümü olur.";
  const koseAlanlari = Object.entries(KOSELER).map(([k, ad]) => {
    const { metin, baglanti, gorsel } = g.koseler[k];
    return `<fieldset class="kose-ayar"><legend>${ad}</legend>
<label>Yazı<input name="metin_${k}" maxlength="80" value="${e(metin)}"></label>
${gorselAlani(k, "Logo veya görsel", gorsel)}
<label>Tıklanınca açılacak bağlantı<input name="baglanti_${k}" type="url" maxlength="2000" placeholder="https://" value="${e(baglanti)}"></label></fieldset>`;
  }).join("");
  return sayfa("Görünüm", `${ustCubuk}<main class="dar"><div class="baslik-satiri"><h1>${raf ? `${e(raf.baslik)}: görünüm` : "Site görünümü"}</h1>
<a class="dugme ikincil" href="${raf ? `/yonetim/${raf.id}` : "/yonetim"}">Geri dön</a></div><p>${aciklama}</p>
${uyari(hata)}${kayitli ? '<p class="tamam" role="status">Görünüm kaydedildi.</p>' : ""}
<div class="onizleme mat" role="group" aria-label="Kayıtlı görünümün önizlemesi"><div>${koseler(g, "ust")}</div>
<div class="ornek"><b>${e(raf?.baslik ?? AD)}</b><span class="site">${raf ? kodYaz(raf.kod) : "000 000"}</span></div><div>${koseler(g, "alt")}</div></div>
<form method="post" action="${yol}" enctype="multipart/form-data" class="form gorunum-formu">
<section><h2>Arka plan</h2><div class="ikili">
<label>Renk<input type="color" name="renk" value="${g.renk}"></label>
<label>Desen<select name="desen">${secenekler(DESENLER, g.desen)}</select></label>
<label>Yazı rengi<select name="yazi">${secenekler(YAZILAR, g.yazi)}</select></label>
<label>Görselin üstündeki perde<select name="perde">${secenekler(PERDELER, g.perde)}</select></label></div>
${gorselAlani("arka", "Arka plan görseli (isteğe bağlı)", g.arka)}
<p class="kucuk">Görsel varsa desenin yerine geçer. Perde, yazıların görsel üzerinde okunmasını sağlar.</p></section>
<section><h2>Köşeler</h2><p class="kucuk">Boş bıraktığın köşe görünmez. PNG, JPG, WebP ve hareketli GIF kullanabilirsin.</p>
<div class="ikili">${koseAlanlari}</div></section>
<button>Kaydet ve önizle</button></form>
${kendi ? `<details><summary>${raf ? "Site görünümüne dön" : "Baştaki görünüme dön"}</summary><p>Buradaki yazılar ve görseller silinir.</p>
<form method="post" action="${yol}"><button class="tehlike" name="sifirla" value="1">Evet, sil ve dön</button></form></details>` : ""}</main>`, { g });
}

export function yansitSayfasi(raf, koken) {
  const g = gorunumOku(raf.gorunum), ust = koseler(g, "ust");
  const { host, hostname } = new URL(koken);
  const kart = (s) => `<span class="uclu">${[...s].map((r) => `<span>${r}</span>`).join("")}</span>`;
  const yerel = ["localhost", "127.0.0.1"].includes(hostname)
    ? uyari("Bu deneme adresidir, telefonlar ulaşamaz. Yayındaki siteden yansıt.") : "";
  return sayfa(raf.baslik, `<main class="yansit${ust || Object.values(g.koseler).some(doluMu) ? " koseli" : ""}" data-sayac="/yonetim/${raf.id}/sayac">${ust}
<header><h1>${e(raf.baslik)}</h1>
<div><button class="ikincil" id="tam-ekran" type="button">Tam ekran</button>
<a class="dugme ikincil" href="/yonetim/${raf.id}">Kapat</a></div></header>
${yerel}
<div class="sahne"><div class="yaz">
<p class="yonerge">Tarayıcıya yaz</p><p class="site">${e(host)}</p>
<p class="yonerge">Kodu gir</p>
<p class="kartlar" aria-label="Kod ${raf.kod}">${kart(raf.kod.slice(0, 3))}${kart(raf.kod.slice(3))}</p>
</div><div class="okut">${svg(`${koken}/${raf.kod}?g=qr`)}<p class="yonerge">ya da kamerayla okut</p></div></div>
${koseler(g, "alt", `<p class="sayac"><b id="sayac">${toplamGiris(raf)}</b> giriş</p>`)}</main>`, { g, sinif: "mat" });
}
