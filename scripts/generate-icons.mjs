// Genera tutte le icone PNG da assets/icon.svg (sorgente vettoriale).
// Eseguito a ogni build: cosi' l'AAB e il sito hanno sempre l'icona
// StampDays anche se i PNG nel repo non vengono aggiornati a mano.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { Resvg } from "@resvg/resvg-js";

const BLUE = "#00339c";
const source = readFileSync("assets/icon.svg", "utf8");
const inner = source.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");

function render(svg, size) {
  const r = new Resvg(svg, {
    fitTo: { mode: "width", value: size },
    font: { loadSystemFonts: true, defaultFontFamily: "DejaVu Sans" },
  });
  return r.render().asPng();
}
function write(path, buf) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
}
const full = (size) => render(source, size);
// Icona con contenuto scalato e centrato su fondo dato (safe zone).
function padded(size, scale, bg) {
  const off = (512 * (1 - scale)) / 2;
  const bgRect = bg ? `<rect width="512" height="512" fill="${bg}"/>` : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">${bgRect}<g transform="translate(${off} ${off}) scale(${scale})">${inner}</g></svg>`;
  return render(svg, size);
}
// Icona tonda: maschera circolare sull'icona piena.
function round(size) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs><clipPath id="c"><circle cx="256" cy="256" r="256"/></clipPath></defs><g clip-path="url(#c)">${inner}</g></svg>`;
  return render(svg, size);
}
const solid = (size) =>
  render(`<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="${BLUE}"/></svg>`, size);

// Web + store
write("public/icon-192.png", full(192));
write("public/icon-512.png", full(512));
write("public/icon-maskable-512.png", padded(512, 0.82, BLUE));
write("store/icon-512.png", full(512));
write("store/icon-512-play.png", full(512));

// Android: densita' launcher (48dp) e adaptive (108dp)
const densities = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, f] of Object.entries(densities)) {
  const dir = `android/app/src/main/res/mipmap-${name}`;
  write(`${dir}/ic_launcher.png`, full(Math.round(48 * f)));
  write(`${dir}/ic_launcher_round.png`, round(Math.round(48 * f)));
  write(`${dir}/ic_launcher_foreground.png`, padded(Math.round(108 * f), 0.52, null));
  write(`${dir}/ic_launcher_background.png`, solid(Math.round(108 * f)));
}
console.log("Icone generate da assets/icon.svg");
