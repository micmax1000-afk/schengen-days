// StampDays — sostituzione screenshot telefono su Google Play via Developer API.
//
// Perché esiste: gli screenshot generati usano cartelle con codici "normali"
// (he-IL per l'ebraico), ma Play usa codici propri (iw-IL). Inoltre l'API
// tratta una lingua senza scheda come no-op silenzioso: senza controlli, la
// run potrebbe risultare verde avendo aggiornato solo alcune lingue.
// Questo script quindi, PRIMA di cancellare qualsiasi cosa:
//   1. legge le schede esistenti nell'edit;
//   2. mappa ogni set di screenshot sul codice Play corretto;
//   3. in mode=check si ferma lì (edit abbandonata, nessuna modifica);
//   4. in mode=write abortisce se manca anche una sola scheda, altrimenti
//      deleteall + upload dei 6 file, riverifica il conteggio per lingua
//      e solo allora committa. Titoli e descrizioni non vengono mai toccati.
//
// Uso (GitHub Actions, chiave solo da secret):
//   MODE=check|write SCREENSHOTS_DIR=store/screenshots \
//   PLAY_SERVICE_ACCOUNT_JSON=... node scripts/play-screenshots.mjs
// Le cartelle in SCREENSHOTS_DIR sono quelle generate (it-IT, he-IL, ...),
// ognuna con 01.png..06.png a 1080x1920.
import { createSign } from "node:crypto";
import { readFileSync, existsSync, mkdirSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Cartella generata -> codice lingua della scheda Play.
export const LOCALE_MAP = {
  "it-IT": "it-IT",
  "en-US": "en-US",
  "fr-FR": "fr-FR",
  "es-ES": "es-ES",
  "pt-PT": "pt-PT",
  "ru-RU": "ru-RU",
  "zh-CN": "zh-CN",
  "ar": "ar",
  "he-IL": "iw-IL", // Play usa il vecchio codice ISO "iw" per l'ebraico
  "hi-IN": "hi-IN",
};
// Schede Play aggiuntive esistenti (dal check del 2026-12-14) che riusano
// gli screenshot della stessa lingua: [cartella generata, codice Play].
export const EXTRA_TARGETS = [
  ["es-ES", "es-419"], // spagnolo America Latina
  ["fr-FR", "fr-CA"],  // francese Canada
  ["pt-PT", "pt-BR"],  // portoghese Brasile
];
export const TARGETS = [...Object.entries(LOCALE_MAP), ...EXTRA_TARGETS];
export const FILES = ["01.png", "02.png", "03.png", "04.png", "05.png", "06.png"];
const IMAGE_TYPE = "phoneScreenshots";

// Dimensioni da header PNG (IHDR), senza dipendenze.
export function pngSize(buf) {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length < 24 || sig.some((b, i) => buf[i] !== b)) return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

export function inventory(dir) {
  const problems = [];
  for (const folder of Object.keys(LOCALE_MAP)) {
    for (const file of FILES) {
      const path = join(dir, folder, file);
      if (!existsSync(path)) { problems.push(`manca ${folder}/${file}`); continue; }
      const size = pngSize(readFileSync(path));
      if (!size || size.width !== 1080 || size.height !== 1920)
        problems.push(`${folder}/${file}: dimensioni ${size ? `${size.width}x${size.height}` : "non PNG"}, atteso 1080x1920`);
    }
  }
  return problems;
}

// Lingue Play per cui NON esiste ancora una scheda: caricare screenshot lì
// sarebbe un no-op silenzioso, quindi vanno segnalate prima di scrivere.
export function missingListings(existingLanguages) {
  const existing = new Set(existingLanguages);
  return TARGETS
    .filter(([, playCode]) => !existing.has(playCode))
    .map(([folder, playCode]) => ({ folder, playCode }));
}

// Nel repo gli screenshot viaggiano come bundle base64 per lingua
// (store/screenshots/<cartella>.json), perché il push accetta solo testo:
// qui vengono materializzati in una cartella temporanea.
function materializeBundles(bundleDir) {
  const out = mkdtempSync(join(tmpdir(), "stampdays-shots-"));
  for (const folder of Object.keys(LOCALE_MAP)) {
    const bundlePath = join(bundleDir, `${folder}.json`);
    if (!existsSync(bundlePath)) continue;
    const data = JSON.parse(readFileSync(bundlePath, "utf8"));
    mkdirSync(join(out, folder), { recursive: true });
    for (const [file, b64] of Object.entries(data))
      writeFileSync(join(out, folder, file), Buffer.from(b64, "base64"));
  }
  return out;
}

if (process.env.SELF_TEST === "1") {
  const assert = (cond, msg) => { if (!cond) throw new Error(`SELF_TEST: ${msg}`); };
  assert(LOCALE_MAP["he-IL"] === "iw-IL", "ebraico deve mappare a iw-IL");
  assert(Object.keys(LOCALE_MAP).length === 10, "10 lingue");
  assert(new Set(Object.values(LOCALE_MAP)).size === 10, "codici Play distinti");
  assert(missingListings(["it-IT", "en-US"]).length === 11, "11 schede mancanti su 13");
  assert(missingListings(TARGETS.map(([, c]) => c)).length === 0, "nessuna mancante se ci sono tutte");
  const dir = process.env.SCREENSHOTS_DIR;
  if (dir) {
    const problems = inventory(existsSync(join(dir, "it-IT", "01.png")) ? dir : materializeBundles(dir));
    assert(problems.length === 0, `inventario: ${problems.join("; ")}`);
    console.log(`SELF_TEST ok: mapping, schede mancanti, inventario 60 file 1080x1920 in ${dir}`);
  } else console.log("SELF_TEST ok: mapping e schede mancanti (inventario saltato)");
  process.exit(0);
}

const pkg = "schengendayscalculator.micmax1000_afk.twa";
const mode = process.env.MODE || "check";
if (!["check", "write"].includes(mode)) throw new Error(`MODE non valido: ${mode} (check|write)`);
const bundleDir = process.env.SCREENSHOTS_DIR || "store/screenshots";
const dir = existsSync(join(bundleDir, "it-IT", "01.png")) ? bundleDir : materializeBundles(bundleDir);
const problems = inventory(dir);
if (problems.length) throw new Error(`Screenshot non pronti:\n- ${problems.join("\n- ")}`);

const key = JSON.parse(process.env.PLAY_SERVICE_ACCOUNT_JSON);
const b64url = (buf) => Buffer.from(buf).toString("base64url");
const now = Math.floor(Date.now() / 1000);
const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
const claims = b64url(JSON.stringify({
  iss: key.client_email,
  scope: "https://www.googleapis.com/auth/androidpublisher",
  aud: "https://oauth2.googleapis.com/token",
  iat: now, exp: now + 3600,
}));
const signer = createSign("RSA-SHA256");
signer.update(`${header}.${claims}`);
const jwt = `${header}.${claims}.${signer.sign(key.private_key, "base64url")}`;

const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
  method: "POST",
  headers: { "content-type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: jwt,
  }),
});
if (!tokenRes.ok) throw new Error(`token: ${tokenRes.status} ${await tokenRes.text()}`);
const { access_token } = await tokenRes.json();

const api = async (method, path, body) => {
  const res = await fetch(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}${path}`,
    {
      method,
      headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    },
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : {};
};

const uploadImage = async (editId, playCode, filePath) => {
  const res = await fetch(
    `https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/${pkg}` +
      `/edits/${editId}/listings/${playCode}/${IMAGE_TYPE}?uploadType=media`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${access_token}`, "content-type": "image/png" },
      body: readFileSync(filePath),
    },
  );
  const text = await res.text();
  if (!res.ok) throw new Error(`upload ${playCode}/${filePath}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : {};
};

const edit = await api("POST", "/edits", {});
console.log("edit aperta:", edit.id);
try {
  const listings = await api("GET", `/edits/${edit.id}/listings`);
  const existing = (listings.listings ?? []).map((l) => l.language);
  console.log("schede esistenti su Play:", existing.join(", ") || "(nessuna)");

  for (const [folder, playCode] of TARGETS) {
    if (!existing.includes(playCode)) {
      console.log(`- ${folder} -> ${playCode}: SCHEDA MANCANTE (upload sarebbe un no-op)`);
      continue;
    }
    const images = await api("GET", `/edits/${edit.id}/listings/${playCode}/${IMAGE_TYPE}`);
    console.log(`- ${folder} -> ${playCode}: scheda ok, screenshot telefono attuali: ${(images.images ?? []).length}`);
  }

  const missing = missingListings(existing);
  if (mode === "check") {
    await api("DELETE", `/edits/${edit.id}`);
    console.log(missing.length
      ? `CHECK: ${missing.length} lingue senza scheda (${missing.map((m) => m.playCode).join(", ")}). ` +
        "Vanno create le schede (titolo/descrizioni) prima degli screenshot, oppure caricare solo le lingue esistenti. Nessuna modifica."
      : "CHECK: tutte le 13 schede esistono, si può scrivere. Nessuna modifica.");
  } else {
    if (missing.length)
      throw new Error(
        `Abortisco prima di cancellare: mancano le schede ${missing.map((m) => m.playCode).join(", ")}. ` +
        "Crearle prima (o ridurre il set), altrimenti quelle lingue resterebbero invariate in silenzio.",
      );
    for (const [folder, playCode] of TARGETS) {
      await api("DELETE", `/edits/${edit.id}/listings/${playCode}/${IMAGE_TYPE}`);
      for (const file of FILES) await uploadImage(edit.id, playCode, join(dir, folder, file));
      const images = await api("GET", `/edits/${edit.id}/listings/${playCode}/${IMAGE_TYPE}`);
      const count = (images.images ?? []).length;
      if (count !== FILES.length)
        throw new Error(`${playCode}: dopo l'upload ci sono ${count} screenshot, attesi ${FILES.length}. Non committo.`);
      console.log(`- ${playCode}: ${count} screenshot caricati e verificati`);
    }
    await api("POST", `/edits/${edit.id}:commit`);
    console.log("COMMIT eseguito: screenshot aggiornati in tutte le 13 schede, titoli e descrizioni intatti");
  }
} catch (err) {
  await api("DELETE", `/edits/${edit.id}`).catch(() => {});
  throw err;
}
