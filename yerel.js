// Yayına almadan bu bilgisayarda denemek için: node yerel.js
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { isle } from "./lib/raf.js";

const PORT = Number(process.env.PORT || 3000);
const STATIK = { "/stil.css": "text/css", "/raf.js": "text/javascript" };

createServer(async (istek, yanit) => {
  try {
    const url = new URL(istek.url, `http://localhost:${PORT}`);
    if (STATIK[url.pathname]) {
      yanit.writeHead(200, { "Content-Type": `${STATIK[url.pathname]}; charset=utf-8`, "Cache-Control": "no-store" });
      return yanit.end(await readFile(new URL(`public${url.pathname}`, import.meta.url)));
    }
    const parcalar = [];
    for await (const p of istek) parcalar.push(p);
    const headers = new Headers(Object.entries(istek.headers).map(([k, v]) => [k, String(v)]));
    headers.set("x-real-ip", istek.socket.remoteAddress);
    const y = await isle(new Request(url, {
      method: istek.method, headers, body: istek.method === "POST" ? Buffer.concat(parcalar) : undefined,
    }));
    const basliklar = Object.fromEntries(y.headers);
    basliklar["set-cookie"] = y.headers.getSetCookie();
    yanit.writeHead(y.status, basliklar);
    yanit.end(Buffer.from(await y.arrayBuffer()));
  } catch (hata) {
    console.error(hata);
    if (!yanit.headersSent) yanit.writeHead(500);
    yanit.end();
  }
}).listen(PORT, "127.0.0.1", () => console.log(`http://localhost:${PORT}/yonetim`));
