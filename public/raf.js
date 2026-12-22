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
