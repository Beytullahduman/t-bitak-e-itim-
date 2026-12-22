// Bağımlılıksız QR kod üretici: bayt modu, M hata düzeltme, sürüm 1-6 (en çok 106 bayt).

// [blok sayısı, blok başına veri, blok başına hata düzeltme, hizalama merkezi]
const SURUMLER = [
  [1, 16, 10, 0], [1, 28, 16, 18], [1, 44, 26, 22], [2, 32, 18, 26], [2, 43, 24, 30], [4, 27, 16, 34],
];
const MASKELER = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function gfCarp(a, b) {
  let sonuc = 0;
  for (; b; b >>= 1) {
    if (b & 1) sonuc ^= a;
    a <<= 1;
    if (a & 0x100) a ^= 0x11d;
  }
  return sonuc;
}

export function hataDuzeltme(veri, adet) {
  let uretec = [1], kok = 1;
  for (let n = 0; n < adet; n++) {
    const yeni = [...uretec, 0];
    uretec.forEach((k, i) => { yeni[i + 1] ^= gfCarp(k, kok); });
    uretec = yeni;
    kok = gfCarp(kok, 2);
  }
  const kalan = [...veri, ...Array(adet).fill(0)];
  for (let i = 0; i < veri.length; i++) {
    const carpan = kalan[i];
    if (carpan) uretec.forEach((k, j) => { kalan[i + j] ^= gfCarp(k, carpan); });
  }
  return kalan.slice(-adet);
}

export function bicimBitleri(maske) {
  let kalan = maske; // M düzeyinin göstergesi 00
  for (let i = 0; i < 10; i++) kalan = (kalan << 1) ^ ((kalan >> 9) * 0x537);
  return ((maske << 10) | kalan) ^ 0x5412;
}

const ikili = (b) => b.toString(2).padStart(8, "0");

function kodla(veri, [blok, blokVeri, blokHd]) {
  const toplam = blok * blokVeri;
  let bitler = "0100" + ikili(veri.length) + [...veri].map(ikili).join("");
  bitler += "0".repeat(Math.min(4, toplam * 8 - bitler.length));
  bitler += "0".repeat((8 - (bitler.length % 8)) % 8);
  const kod = bitler.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0; kod.length < toplam; i++) kod.push(i % 2 ? 0x11 : 0xec);
  const bloklar = Array.from({ length: blok }, (_, i) => kod.slice(i * blokVeri, (i + 1) * blokVeri));
  const hd = bloklar.map((b) => hataDuzeltme(b, blokHd));
  const sirala = (d, n) => Array.from({ length: n }, (_, i) => d.map((b) => b[i])).flat();
  return [...sirala(bloklar, blokVeri), ...sirala(hd, blokHd)];
}

function ceza(m) {
  const n = m.length;
  let puan = 0;
  for (const satirlar of [m, m.map((_, x) => m.map((s) => s[x]))]) {
    for (const s of satirlar) {
      const metin = s.map(Number).join("");
      for (const [dizi] of metin.matchAll(/0{5,}|1{5,}/g)) puan += dizi.length - 2;
      for (let i = 0; i + 11 <= n; i++) {
        if (["10111010000", "00001011101"].includes(metin.slice(i, i + 11))) puan += 40;
      }
    }
  }
  for (let y = 0; y < n - 1; y++) {
    for (let x = 0; x < n - 1; x++) {
      if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) puan += 3;
    }
  }
  const koyu = (m.flat().filter(Boolean).length * 100) / (n * n);
  return puan + Math.floor(Math.abs(koyu - 50) / 5) * 10;
}

/** Metni QR matrisine çevirir: m[y][x] true ise koyu kare. */
export function matris(metin) {
  const veri = new TextEncoder().encode(metin);
  const sira = SURUMLER.findIndex(([b, v]) => veri.length <= b * v - 2);
  if (sira < 0) throw new Error("Adres QR kod için çok uzun");
  const surum = SURUMLER[sira], hizalama = surum[3], n = 21 + 4 * sira;
  const m = Array.from({ length: n }, () => Array(n).fill(false));
  const sabit = Array.from({ length: n }, () => Array(n).fill(false));
  const koy = (x, y, koyu) => { m[y][x] = Boolean(koyu); sabit[y][x] = true; };

  for (let i = 0; i < n; i++) { koy(6, i, i % 2 === 0); koy(i, 6, i % 2 === 0); }
  for (const [mx, my] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = mx + dx, y = my + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) koy(x, y, ![2, 4].includes(Math.max(Math.abs(dx), Math.abs(dy))));
      }
    }
  }
  if (hizalama) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) koy(hizalama + dx, hizalama + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  const bicimYaz = (maske) => {
    const b = bicimBitleri(maske), bit = (i) => (b >> i) & 1;
    for (let i = 0; i < 6; i++) koy(8, i, bit(i));
    koy(8, 7, bit(6)); koy(8, 8, bit(7)); koy(7, 8, bit(8));
    for (let i = 9; i < 15; i++) koy(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) koy(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) koy(8, n - 15 + i, bit(i));
    koy(8, n - 8, true);
  };
  bicimYaz(0);

  const bitler = kodla(veri, surum).map(ikili).join("");
  let k = 0;
  for (let sag = n - 1; sag >= 1; sag -= 2) {
    if (sag === 6) sag = 5;
    for (let dikey = 0; dikey < n; dikey++) {
      for (const x of [sag, sag - 1]) {
        const y = ((sag + 1) & 2) === 0 ? n - 1 - dikey : dikey;
        if (!sabit[y][x]) m[y][x] = bitler[k++] === "1";
      }
    }
  }
  const maskele = (maske) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) if (!sabit[y][x] && MASKELER[maske](x, y)) m[y][x] = !m[y][x];
    }
  };
  const puanlar = MASKELER.map((_, maske) => {
    maskele(maske); bicimYaz(maske);
    const p = ceza(m);
    maskele(maske);
    return p;
  });
  const enIyi = puanlar.indexOf(Math.min(...puanlar));
  maskele(enIyi); bicimYaz(enIyi);
  return m;
}

export function svg(metin) {
  const m = matris(metin), n = m.length + 8; // dört yanda 4 karelik boşluk zorunlu
  const yol = m.flatMap((s, y) => s.map((koyu, x) => (koyu ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join("");
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="Rafı açan QR kod" shape-rendering="crispEdges">` +
    `<path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${yol}"/></svg>`;
}
