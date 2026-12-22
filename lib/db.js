// Veritabanı erişimi. Yayında Turso'ya HTTP ile bağlanır, bu bilgisayarda raf.db dosyasını kullanır.
// Her ikisi de aynı arayüzü sunar: calistir([[sql, ...değerler], ...]) -> her sorgu için satır dizisi.

export const SEMA = [
  `CREATE TABLE IF NOT EXISTS ayar (anahtar TEXT PRIMARY KEY, deger TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS raf (
     id INTEGER PRIMARY KEY, kod TEXT NOT NULL UNIQUE, kisa_ad TEXT UNIQUE,
     baslik TEXT NOT NULL, aciklama TEXT NOT NULL DEFAULT '',
     isim_modu TEXT NOT NULL DEFAULT 'gizli', olusma INTEGER NOT NULL,
     g_qr INTEGER NOT NULL DEFAULT 0, g_kod INTEGER NOT NULL DEFAULT 0,
     g_baglanti INTEGER NOT NULL DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS kaynak (
     id INTEGER PRIMARY KEY, raf_id INTEGER NOT NULL, sira INTEGER NOT NULL,
     baslik TEXT NOT NULL, adres TEXT NOT NULL, tur TEXT NOT NULL,
     aciklama TEXT NOT NULL DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS katilimci (
     id INTEGER PRIMARY KEY, raf_id INTEGER NOT NULL, ad TEXT NOT NULL, zaman INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS deneme (anahtar TEXT NOT NULL, zaman INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS gorunum (raf_id INTEGER PRIMARY KEY, veri TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS gorsel (id TEXT PRIMARY KEY, tur TEXT NOT NULL, veri TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS kaynak_raf ON kaynak (raf_id)`,
  `CREATE INDEX IF NOT EXISTS katilimci_raf ON katilimci (raf_id)`,
  `CREATE INDEX IF NOT EXISTS deneme_anahtar ON deneme (anahtar)`,
];

function yaz(d) {
  if (d === null) return { type: "null" };
  if (typeof d === "number") return { type: "integer", value: String(d) };
  return { type: "text", value: String(d) };
}

function oku(h) {
  if (h.type === "null") return null;
  return h.type === "integer" || h.type === "float" ? Number(h.value) : h.value;
}

export function tursoDb(adres, anahtar, getir = fetch) {
  const url = adres.replace(/^(libsql|turso):/, "https:").replace(/\/$/, "") + "/v2/pipeline";
  return async function calistir(sorgular) {
    const y = await getir(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${anahtar}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: [
          ...sorgular.map(([sql, ...d]) => ({ type: "execute", stmt: { sql, args: d.map(yaz) } })),
          { type: "close" },
        ],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!y.ok) throw new Error(`Veritabanı ${y.status} döndürdü: ${(await y.text()).slice(0, 300)}`);
    const { results } = await y.json();
    return sorgular.map((_, i) => {
      const s = results[i];
      if (s?.type !== "ok") throw new Error(`Sorgu hatası: ${s?.error?.message}`);
      const { cols, rows } = s.response.result;
      return rows.map((satir) => Object.fromEntries(satir.map((h, j) => [cols[j].name, oku(h)])));
    });
  };
}

export async function dosyaDb(yol) {
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(yol);
  return async (sorgular) => sorgular.map(([sql, ...d]) => db.prepare(sql).all(...d));
}

/** Ortama göre veritabanını açar; yayında ayar eksikse null döner. */
export async function dbAc(env = process.env) {
  if (env.TURSO_DATABASE_URL && env.TURSO_AUTH_TOKEN) return tursoDb(env.TURSO_DATABASE_URL, env.TURSO_AUTH_TOKEN);
  if (env.VERCEL) return null;
  return dosyaDb(env.RAF_DB || "raf.db");
}
