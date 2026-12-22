// Sayfalar JavaScript olmadan da çalışır; buradakiler yalnızca kolaylık.
const kod = document.getElementById("kod");
if (kod) {
  kod.addEventListener("input", () => {
    if (/^[\d\s]+$/.test(kod.value)) {
      const r = kod.value.replace(/\s/g, "").slice(0, 6);
      kod.value = r.length > 3 ? r.slice(0, 3) + " " + r.slice(3) : r;
    }
  });
}

const tam = document.getElementById("tam-ekran");
if (tam) {
  tam.addEventListener("click", () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen());
}

const yansit = document.querySelector("[data-sayac]");
if (yansit) {
  setInterval(async () => {
    try {
      const y = await fetch(yansit.dataset.sayac);
      if (y.ok) document.getElementById("sayac").textContent = (await y.json()).giris;
    } catch { /* bağlantı gelince yeniden denenir */ }
  }, 4000);
}

// Görseller yüklenmeden önce burada küçültülür. GIF hareketini kaybetmesin diye olduğu gibi gider.
for (const alan of document.querySelectorAll(".gorunum-formu input[type=file]")) {
  alan.addEventListener("change", async () => {
    const dosya = alan.files[0], dugme = alan.form.querySelector("button");
    if (!dosya || dosya.type === "image/gif") return;
    dugme.disabled = true;
    try {
      const arka = alan.name === "arka", resim = await createImageBitmap(dosya);
      const oran = Math.min(1, (arka ? 1920 : 600) / Math.max(resim.width, resim.height));
      const tuval = document.createElement("canvas");
      tuval.width = Math.max(1, Math.round(resim.width * oran));
      tuval.height = Math.max(1, Math.round(resim.height * oran));
      tuval.getContext("2d").drawImage(resim, 0, 0, tuval.width, tuval.height);
      // Köşedeki logonun saydam kısmı korunmalı, arka plan ise küçük olmalı.
      const yeni = await new Promise((r) => tuval.toBlob(r, arka ? "image/jpeg" : "image/webp", .82));
      if (yeni && yeni.size < dosya.size) {
        const d = new DataTransfer();
        d.items.add(new File([yeni], "gorsel", { type: yeni.type }));
        alan.files = d.files;
      }
    } catch { /* küçültülemezse asıl dosya gider, sunucu denetler */ }
    dugme.disabled = false;
  });
}
