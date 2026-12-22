// Çalıştırma: node --test
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { beforeEach, describe, test } from "node:test";
import { dbAc, dosyaDb, tursoDb } from "../lib/db.js";
import { gorunumOku, gorunumStili } from "../lib/gorunum.js";
import { bicimBitleri, hataDuzeltme, matris } from "../lib/qr.js";
import { dbKullan, isle, kisaAdYap } from "../lib/raf.js";

const SIFRE = "yalnizca-test-icin";

/** Turso'nun belgelerdeki HTTP yanıt biçimini taklit eder. */
async function sahteTurso() {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(":memory:");
  const sar = (d) => d === null ? { type: "null" }
    : typeof d === "number" ? { type: "integer", value: String(d) } : { type: "text", value: d };
  return tursoDb("libsql://ornek.turso.io", "belirtec", async (url, { body, headers }) => {
    assert.equal(url, "https://ornek.turso.io/v2/pipeline");
    assert.equal(headers.Authorization, "Bearer belirtec");
    const results = JSON.parse(body).requests.map((r) => {
      if (r.type === "close") return { type: "ok", response: { type: "close" } };
      try {
        const args = r.stmt.args.map((a) => a.type === "null" ? null : a.type === "integer" ? Number(a.value) : a.value);
        const satirlar = db.prepare(r.stmt.sql).all(...args), adlar = Object.keys(satirlar[0] ?? {});
        return { type: "ok", response: { type: "execute", result: {
          cols: adlar.map((name) => ({ name })), rows: satirlar.map((s) => adlar.map((a) => sar(s[a]))) } } };
      } catch (hata) { return { type: "error", error: { message: hata.message } }; }
    });
    return Response.json({ baton: null, base_url: null, results });
  });
}

class Tarayici {
  cerez = {};
  constructor(ip = "198.51.100.1") { this.ip = ip; }

  async iste(yol, form, { izle = true, ...basliklar } = {}) {
    const url = new URL(yol, "https://raf.test");
    url.searchParams.set("__yol", url.pathname);
    url.pathname = "/api";
    const y = await isle(new Request(url, {
      method: form ? "POST" : "GET", body: form instanceof FormData ? form : form && new URLSearchParams(form).toString(),
      headers: { host: "raf.test", "x-forwarded-proto": "https", "x-real-ip": this.ip,
        cookie: Object.entries(this.cerez).map((c) => c.join("=")).join("; "), ...basliklar },
    }));
    for (const c of y.headers.getSetCookie()) {
      const [ad, deger] = c.split(";")[0].split("=");
      this.cerez[ad] = deger;
      assert.match(c, /HttpOnly.*Secure/);
    }
    const konum = y.headers.get("location");
    if (izle && konum) return this.iste(konum);
    return { durum: y.status, metin: await y.text(), konum, basliklar: y.headers };
  }
}

for (const [ad, ac] of [["dosya", () => dosyaDb(":memory:")], ["turso", sahteTurso]]) {
  describe(`uygulama (${ad})`, () => {
    let egitmen, taban, db;

    beforeEach(async () => {
      process.env.EGITMEN_SIFRESI = SIFRE;
      db = await ac();
      dbKullan(db);
      egitmen = new Tarayici();
      await egitmen.iste("/yonetim/oturum", { sifre: SIFRE });
    });

    async function rafAc(isim_modu = "gizli", ek = {}) {
      taban = (await egitmen.iste("/yonetim/yeni", { baslik: "Robotik", isim_modu, ...ek }, { izle: false })).konum;
      const { metin } = await egitmen.iste(`${taban}/kaynak`, { adres: "https://youtu.be/abc", baslik: "Ders videosu" });
      return metin.match(/Kod <b>(\d{3}) (\d{3})/).slice(1).join("");
    }

    test("isim gizli: kodla doğrudan kaynaklara geçilir", async () => {
      const kod = await rafAc();
      const { metin } = await new Tarayici().iste("/giris", { kod: `${kod.slice(0, 3)} ${kod.slice(3)}` });
      assert.match(metin, /Ders videosu/);
      assert.doesNotMatch(metin, /name="ad"/);
    });

    test("isim isteğe bağlı: boş geçilir ve tekrar sorulmaz", async () => {
      const kod = await rafAc("istege"), t = new Tarayici();
      const ilk = await t.iste(`/${kod}`);
      assert.match(ilk.metin, /name="ad"/);
      assert.doesNotMatch(ilk.metin, /Ders videosu/);
      assert.match((await t.iste(`/${kod}`, { ad: "", gec: "1" })).metin, /Ders videosu/);
      assert.match((await t.iste(`/${kod}`)).metin, /Ders videosu/);
      assert.match((await egitmen.iste(taban)).metin, /Adını yazanlar \(0\)/);
    });

    test("isim zorunlu: boş, atlanmış ve sahte çerez geçemez", async () => {
      const kod = await rafAc("zorunlu"), t = new Tarayici();
      for (const form of [{ ad: "  " }, { ad: "Ayşe Yılmaz", gec: "1" }]) {
        assert.doesNotMatch((await t.iste(`/${kod}`, form)).metin, /Ders videosu/);
      }
      t.cerez.isim_1 = "var.sahte";
      assert.doesNotMatch((await t.iste(`/${kod}`)).metin, /Ders videosu/);
      assert.match((await t.iste(`/${kod}`, { ad: "Ayşe Yılmaz" })).metin, /Ders videosu/);
      assert.match((await egitmen.iste(taban)).metin, /Ayşe Yılmaz/);
    });

    test("isteğe bağlıyken geçen kişiye zorunlu olunca yeniden sorulur", async () => {
      const kod = await rafAc("istege"), t = new Tarayici();
      await t.iste(`/${kod}`, { gec: "1" });
      await egitmen.iste(taban, { baslik: "Robotik", isim_modu: "zorunlu" });
      assert.doesNotMatch((await t.iste(`/${kod}`)).metin, /Ders videosu/);
    });

    test("günlük görev 30 günü dolan isimleri siler", async () => {
      const kod = await rafAc("zorunlu");
      await new Tarayici().iste(`/${kod}`, { ad: "Eski Kişi" });
      await new Tarayici().iste(`/${kod}`, { ad: "Yeni Kişi" });
      await db([["UPDATE katilimci SET zaman=? WHERE ad='Eski Kişi'", Date.now() - 31 * 86400000]]);
      assert.equal((await new Tarayici().iste("/nabiz")).metin, "tamam");
      const [kalan] = await db([["SELECT ad FROM katilimci"]]);
      assert.deepEqual(kalan.map((k) => k.ad), ["Yeni Kişi"]);
    });

    test("girişler türüne göre bir kez sayılır", async () => {
      const kod = await rafAc(), t = new Tarayici();
      await t.iste(`/${kod}?g=qr`);
      await t.iste(`/${kod}`);
      await new Tarayici().iste("/giris", { kod });
      assert.match((await egitmen.iste(taban)).metin, /QR ile 1, kod yazarak 1, bağlantıyla 0/);
      assert.equal((await egitmen.iste(`${taban}/sayac`)).metin, '{"giris":2}');
    });

    test("kısa adres çalışır, çakışan ve ayrılmış adlar reddedilir", async () => {
      await rafAc("gizli", { kisa_ad: "Işık Atölyesi" });
      assert.match((await new Tarayici().iste("/isik-atolyesi")).metin, /Ders videosu/);
      const yeni = (kisa_ad) => egitmen.iste("/yonetim/yeni", { baslik: "B", kisa_ad });
      assert.match((await yeni("isik atolyesi")).metin, /başka bir rafta/);
      assert.match((await yeni("yonetim")).metin, /kullanılamaz/);
      assert.match((await yeni("123456")).metin, /kullanılamaz/);
    });

    test("oturumsuz kişi yönetemez", async () => {
      await rafAc();
      const t = new Tarayici();
      assert.doesNotMatch((await t.iste(taban)).metin, /Ders videosu/);
      await t.iste(`${taban}/sil`, {});
      t.cerez.oturum = `${Date.now() + 1e6}.sahte`;
      await t.iste(`${taban}/sil`, {});
      assert.match((await egitmen.iste(taban)).metin, /Ders videosu/);
    });

    test("şifre değişince oturum kapanır, kısa şifreyle açılmaz", async () => {
      process.env.EGITMEN_SIFRESI = "baska-bir-test-sifresi";
      assert.match((await egitmen.iste("/yonetim")).metin, /Eğitmen girişi/);
      process.env.EGITMEN_SIFRESI = "";
      assert.equal((await egitmen.iste("/yonetim/oturum", { sifre: "" })).durum, 503);
    });

    test("başka siteden gönderilen form reddedilir", async () => {
      await rafAc();
      assert.equal((await egitmen.iste(`${taban}/sil`, {}, { origin: "https://kotu.example" })).durum, 403);
      assert.equal((await egitmen.iste(taban, {}, { origin: "https://raf.test" })).durum, 200);
    });

    test("zararlı bağlantı ve HTML etkisizdir", async () => {
      await rafAc();
      await egitmen.iste(`${taban}/kaynak`, { adres: "https://a.test/\"><script>", baslik: "<script>k</script>" });
      const { metin } = await egitmen.iste(taban);
      assert.doesNotMatch(metin, /<script>/);
      await egitmen.iste(`${taban}/kaynak`, { adres: "javascript:alert(1)", baslik: "x" });
      assert.doesNotMatch((await egitmen.iste(taban)).metin, /javascript:/);
    });

    test("yanlış denemeler IP başına sınırlanır", async () => {
      const kod = await rafAc(), t = new Tarayici("203.0.113.5");
      for (let n = 0; n < 600; n++) await t.iste("/giris", { kod: "000000" });
      assert.equal((await t.iste("/giris", { kod })).durum, 429);
      assert.equal((await new Tarayici("203.0.113.6").iste(`/${kod}`)).durum, 200);
      for (let n = 0; n < 10; n++) await t.iste("/yonetim/oturum", { sifre: "yanlis" });
      assert.equal((await t.iste("/yonetim/oturum", { sifre: SIFRE })).durum, 429);
    });

    test("kaynak sıralama, kaldırma ve raf silme", async () => {
      const kod = await rafAc();
      await egitmen.iste(`${taban}/kaynak`, { adres: "https://a.test/n.pdf", baslik: "Notlar" });
      const { metin } = await egitmen.iste(`${taban}/kaynak-islem`, { kaynak: "2", islem: "yukari" });
      assert.ok(metin.indexOf("Notlar") < metin.indexOf("Ders videosu"));
      assert.doesNotMatch((await egitmen.iste(`${taban}/kaynak-islem`, { kaynak: "2", islem: "sil" })).metin, /Notlar/);
      await egitmen.iste(`${taban}/sil`, {});
      assert.equal((await new Tarayici().iste(`/${kod}`)).durum, 404);
    });

    const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
    const formYap = (alanlar) => {
      const f = new FormData();
      for (const [k, v] of Object.entries(alanlar)) f.append(k, v instanceof Buffer ? new Blob([v]) : v);
      return f;
    };
    const gorselSayisi = async () => (await db([["SELECT COUNT(*) n FROM gorsel"]]))[0][0].n;

    test("görünüm: raf kendi arka planını ve köşelerini gösterir, görsel sunulur", async () => {
      const kod = await rafAc(), g = `${taban}/gorunum`;
      const y = await egitmen.iste(g, formYap({ renk: "#112233", desen: "duz", arka: PNG, solust: PNG,
        metin_sagalt: "Bilim <b>Kulübü", baglanti_sagalt: "https://ornek.test/" }));
      assert.match(y.metin, /Görünüm kaydedildi/);
      const s = await new Tarayici().iste(`/${kod}`);
      assert.match(s.metin, /Bilim &lt;b&gt;Kulübü/);
      assert.match(s.metin, /href="https:\/\/ornek\.test\/"/);
      const stil = s.metin.match(/<style>([^<]*)<\/style>/)[1];
      assert.match(stil, /#112233/);
      const ozet = createHash("sha256").update(stil).digest("base64");
      assert.ok(s.basliklar.get("content-security-policy").includes(`'sha256-${ozet}'`));
      const resim = await new Tarayici().iste(stil.match(/\/gorsel\/[0-9a-f]+/)[0]);
      assert.equal(resim.basliklar.get("content-type"), "image/png");
      assert.match(resim.basliklar.get("cache-control"), /immutable/);
      assert.match((await egitmen.iste(`${taban}/yansit`)).metin, /Bilim &lt;b&gt;/);
      assert.doesNotMatch((await new Tarayici().iste("/")).metin, /Bilim/);
    });

    test("görünüm: site ayarı devralınır, kullanılmayan görsel silinir", async () => {
      const kod = await rafAc();
      await egitmen.iste("/yonetim/gorunum", formYap({ metin_solust: "Site adı", solust: PNG }));
      for (const yol of ["/", `/${kod}`]) assert.match((await new Tarayici().iste(yol)).metin, /Site adı/);
      await egitmen.iste(`${taban}/gorunum`, formYap({ metin_solust: "Raf adı" }));
      await egitmen.iste("/yonetim/gorunum", { sifirla: "1" });
      assert.equal(await gorselSayisi(), 1); // raf görseli devraldı, hâlâ kullanıyor
      assert.match((await new Tarayici().iste(`/${kod}`)).metin, /Raf adı/);
      await egitmen.iste(`${taban}/gorunum`, formYap({ sil_solust: "1" }));
      assert.equal(await gorselSayisi(), 0);
      await egitmen.iste(`${taban}/gorunum`, formYap({ arka: PNG }));
      await egitmen.iste(`${taban}/sil`, {});
      assert.equal(await gorselSayisi(), 0);
    });

    test("görünüm: oturumsuz, SVG, büyük dosya ve bozuk değer reddedilir", async () => {
      await rafAc();
      const g = `${taban}/gorunum`, svg = Buffer.from("<svg onload='x()'/>");
      await new Tarayici().iste(g, formYap({ metin_solust: "Sızdı", arka: PNG }));
      assert.match((await egitmen.iste(g, formYap({ arka: svg }))).metin, /Görsel açılamadı/);
      assert.match((await egitmen.iste(g, formYap({ arka: Buffer.concat([PNG, Buffer.alloc(1_500_000)]) }))).metin, /çok büyük/);
      assert.equal((await egitmen.iste(g, formYap({ arka: Buffer.alloc(4_100_000) }))).durum, 413);
      assert.match((await egitmen.iste(g, formYap({ metin_solust: "a", baglanti_solust: "javascript:x" }))).metin, /https:\/\/ ile/);
      assert.equal(await gorselSayisi(), 0);
      const { metin } = await egitmen.iste(g, formYap({ renk: "red}</style>", desen: "constructor" }));
      assert.match(metin, /value="#0d6351"/);
      assert.doesNotMatch(metin, /Sızdı|red\}/);
    });

    test("yansıtma ekranı yayın adresini gösterir", async () => {
      await rafAc();
      const { metin } = await egitmen.iste(`${taban}/yansit`);
      assert.match(metin, /class="site">raf\.test</);
      assert.match(metin, /<svg class="qr"/);
    });
  });
}

test("yayında veritabanı ayarı eksikse dosyaya düşülmez", async () => {
  assert.equal(await dbAc({ VERCEL: "1" }), null);
  dbKullan(null);
  assert.equal((await new Tarayici().iste("/")).durum, 503);
});

test("veritabanı hatası kullanıcıya ayrıntı sızdırmaz", async (t) => {
  t.mock.method(console, "error", () => {});
  dbKullan(tursoDb("libsql://x", "gizli-belirtec", async () => new Response("ayrıntı", { status: 401 })));
  const y = await new Tarayici().iste("/");
  assert.equal(y.durum, 500);
  assert.doesNotMatch(y.metin, /ayrıntı|gizli-belirtec/);
});

test("görünüm: yazı rengi arka plana göre okunur kalır", () => {
  const yazi = (renk) => gorunumStili({ ...gorunumOku(), renk }).match(/--yazi:(#\w+)/)[1];
  assert.equal(yazi("#0d6351"), "#fff");
  assert.equal(yazi("#ffffff"), "#12342c");
  assert.equal(yazi("#ffd22e"), "#12342c");
});

test("kısa ad Türkçe harfleri çevirir", () => {
  assert.equal(kisaAdYap(" İÇ Mimarlık & ÖĞÜŞ "), "ic-mimarlik-ogus");
});

test("QR: bilinen örnekler", () => {
  const veri = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(hataDuzeltme(veri, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  assert.equal(bicimBitleri(0).toString(2), "101010000010010");
  assert.equal(matris("a".repeat(106)).length, 41);
  assert.throws(() => matris("a".repeat(107)));
});
