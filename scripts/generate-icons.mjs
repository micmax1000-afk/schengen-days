// Genera tutte le icone PNG dall'icona originale StampDays.
// Master: assets/stampdays-icon.png.b64 (PNG 512x512 in base64, cosi'
// viaggia nel repo come testo). Eseguito a ogni build.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";

const BLUE = { r: 0, g: 51, b: 153, alpha: 1 };
const master = Buffer.from(
  readFileSync("assets/stampdays-icon.png.b64", "utf8").replace(/\s/g, ""),
  "base64"
);

function write(path, buf) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buf);
}
const full = (size) => sharp(master).resize(size, size).png().toBuffer();

async function padded(size, scale, background) {
  const inner = Math.round(size * scale);
  const pad = Math.round((size - inner) / 2);
  const img = await sharp(master).resize(inner, inner).png().toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: img, left: pad, top: pad }])
    .png()
    .toBuffer();
}

async function round(size) {
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
  );
  return sharp(master)
    .resize(size, size)
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toBuffer();
}

// Foreground adaptive: fondo blu reso trasparente (chiave cromatica),
// contenuto scalato nella safe zone. Il blu interno di globo e badge
// diventa trasparente e lascia vedere il fondo adaptive, stesso blu.
async function foreground(size) {
  const { data, info } = await sharp(master)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - BLUE.r, dg = data[i + 1] - BLUE.g, db = data[i + 2] - BLUE.b;
    if (dr * dr + dg * dg + db * db < 40 * 40) data[i + 3] = 0;
  }
  const cut = await sharp(data, {
    raw: { width: info.width, height: info.height, channels: 4 },
  })
    .png()
    .toBuffer();
  const inner = Math.round(size * 0.72);
  const pad = Math.round((size - inner) / 2);
  const img = await sharp(cut).resize(inner, inner).png().toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite([{ input: img, left: pad, top: pad }])
    .png()
    .toBuffer();
}

const solid = (size) =>
  sharp({ create: { width: size, height: size, channels: 4, background: BLUE } })
    .png()
    .toBuffer();

// Web + store + master Capacitor
write("public/icon-192.png", await full(192));
write("public/icon-512.png", await full(512));
write("public/icon-maskable-512.png", await padded(512, 0.82, BLUE));
write("store/icon-512.png", await full(512));
write("store/icon-512-play.png", await full(512));
write("assets/icon.png", await full(1024));
write("assets/splash.png", await padded(2732, 0.34, BLUE));

// Android: densita' launcher (48dp) e adaptive (108dp)
const densities = { ldpi: 0.75, mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
for (const [name, f] of Object.entries(densities)) {
  const dir = `android/app/src/main/res/mipmap-${name}`;
  write(`${dir}/ic_launcher.png`, await full(Math.round(48 * f)));
  write(`${dir}/ic_launcher_round.png`, await round(Math.round(48 * f)));
  write(`${dir}/ic_launcher_foreground.png`, await foreground(Math.round(108 * f)));
  write(`${dir}/ic_launcher_background.png`, await solid(Math.round(108 * f)));
}
console.log("Icone generate dall'icona originale StampDays");
