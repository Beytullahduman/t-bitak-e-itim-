// Bütün HTML burada üretilir. Dışarıdan gelen her metin e() ile kaçışlanır.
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

function sayfa(baslik, icerik) {
  return `<!doctype html>
<html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${e(baslik)}</title>
<link rel="stylesheet" href="/stil.css"><script src="/raf.js" defer></script>
</head><body>${icerik}</body></html>`;
}

export function bilgiSayfasi(baslik, metin) {
  return sayfa(baslik, `<main class="mat orta"><h1>${e(baslik)}</h1><p>${e(metin)}</p></main>`);
}

// ---------- Katılımcı ----------

export function girisSayfasi(hata) {
  return sayfa(`${AD}: kodu yaz`, `
<main class="mat orta">
  <h1 class="marka">${AD}</h1>
  <form class="kagit giris" method="post" action="/giris">
    <label for="kod">Ekrandaki kodu yaz</label>
    <input id="kod" name="kod" class="kod-kutusu" inputmode="numeric" autocomplete="off"
      maxlength="7" placeholder="000 000" required autofocus>
    ${uyari(hata)}
    <button>Rafı aç</button>
  </form>
  <a class="alt-link" href="/yonetim">Eğitmen girişi</a>
</main>`);
}

export function isimSayfasi(raf, hata) {
  const zorunlu = raf.isim_modu === "zorunlu";
  return sayfa(raf.baslik, `
<main class="mat orta">
  <h1>${e(raf.baslik)}</h1>
  <form class="kagit giris" method="post" action="/${raf.kod}">
    <label for="ad">Adın ve soyadın${zorunlu ? "" : " (isteğe bağlı)"}</label>
    <input id="ad" name="ad" maxlength="80" autocomplete="name" ${zorunlu ? "required" : ""} autofocus>
    ${uyari(hata)}
    <p class="kucuk">Adını yalnızca eğitmen görür. ${ISIM_SAKLAMA_GUN} gün sonra silinir.</p>
    <button>Kaynakları gör</button>
    ${zorunlu ? "" : '<button class="ikincil" name="gec" value="1" formnovalidate>İsim yazmadan geç</button>'}
  </form>
</main>`);
}

const TUR_SINIFI = { Video: "video", PDF: "pdf", Word: "word", Sunum: "sunum", Klasör: "klasor", Dosya: "dosya" };

function kaynakSatiri(k) {
  return `<span class="tur tur-${TUR_SINIFI[k.tur] ?? "site"}">${e(k.tur)}</span>` +
    `<span class="metin"><strong>${e(k.baslik)}</strong>${k.aciklama ? `<span class="kucuk">${e(k.aciklama)}</span>` : ""}</span>`;
}

export function rafSayfasi(raf, kaynaklar) {
  const liste = kaynaklar.map((k) =>
    `<li><a href="${e(k.adres)}" target="_blank" rel="noopener noreferrer">${kaynakSatiri(k)}</a></li>`).join("");
  return sayfa(raf.baslik, `
<header class="mat raf-basi"><div class="dar"><h1>${e(raf.baslik)}</h1>${raf.aciklama ? `<p>${e(raf.aciklama)}</p>` : ""}</div></header>
<main class="dar">${liste ? `<ul class="kaynaklar">${liste}</ul>`
    : '<p class="bos">Bu rafa henüz kaynak konmadı. Eğitmen ekleyince burada görünecek.</p>'}
<p class="kucuk son">Sonra dönmek için bu sayfayı kaydet ya da kodu not al: <b>${kodYaz(raf.kod)}</b>
${raf.kisa_ad ? `(kısa adres: /${e(raf.kisa_ad)})` : ""}</p></main>`);
}

// ---------- Eğitmen ----------

const ustCubuk = `<nav class="ust"><a href="/yonetim">${AD}</a>
<form method="post" action="/yonetim/cikis"><button class="ikincil">Çıkış yap</button></form></nav>`;

export function sifreSayfasi(hata) {
  return sayfa("Eğitmen girişi", `
<main class="mat orta"><h1>Eğitmen girişi</h1>
<form class="kagit giris" method="post" action="/yonetim/oturum">
<label for="sifre">Şifre</label>
<input id="sifre" name="sifre" type="password" required autocomplete="current-password" autofocus>
${uyari(hata)}<button>Giriş yap</button></form>
<a class="alt-link" href="/">Kod girişine dön</a></main>`);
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
  return sayfa("Rafların", `${ustCubuk}<main class="dar"><h1>Rafların</h1>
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
<div class="baslik-satiri"><h1>${e(raf.baslik)}</h1><a class="dugme" href="${taban}/yansit">Ekrana yansıt</a></div>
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

export function yansitSayfasi(raf, koken) {
  const { host, hostname } = new URL(koken);
  const kart = (s) => `<span class="uclu">${[...s].map((r) => `<span>${r}</span>`).join("")}</span>`;
  const yerel = ["localhost", "127.0.0.1"].includes(hostname)
    ? uyari("Bu deneme adresidir, telefonlar ulaşamaz. Yayındaki siteden yansıt.") : "";
  return sayfa(raf.baslik, `<main class="mat yansit" data-sayac="/yonetim/${raf.id}/sayac">
<header><h1>${e(raf.baslik)}</h1>
<div><button class="ikincil" id="tam-ekran" type="button">Tam ekran</button>
<a class="dugme ikincil" href="/yonetim/${raf.id}">Kapat</a></div></header>
${yerel}
<div class="sahne"><div class="yaz">
<p class="yonerge">Tarayıcıya yaz</p><p class="site">${e(host)}</p>
<p class="yonerge">Kodu gir</p>
<p class="kartlar" aria-label="Kod ${raf.kod}">${kart(raf.kod.slice(0, 3))}${kart(raf.kod.slice(3))}</p>
</div><div class="okut">${svg(`${koken}/${raf.kod}?g=qr`)}<p class="yonerge">ya da kamerayla okut</p></div></div>
<p class="sayac"><b id="sayac">${toplamGiris(raf)}</b> giriş</p></main>`);
}
