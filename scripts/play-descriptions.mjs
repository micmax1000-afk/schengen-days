// StampDays — aggiornamento descrizione breve e completa in tutte le lingue
// su Google Play via Developer API, con protezioni. TITOLI NON TOCCATI:
// il titolo viene riletto da ogni scheda e rimandato identico nella PUT.
//
// Testi in store/play-descriptions/<codice>.json (shortDescription max 80,
// fullDescription max 4000). IT/EN: testi fusi preparati 2026-12-13.
// Altre 8 lingue: traduzione DeepL dall'italiano (2026-12-14), con
// back-translation di controllo su dichiarazione non ufficiale, privacy e
// disclaimer per ar/he/hi/zh/ru.
//
// Schede Play aggiornate: 13. Le 10 lingue app (ebraico: iw-IL su Play)
// più es-419, fr-CA, pt-BR che riusano i testi es-ES, fr-FR, pt-PT.
//
// mode=check : apre edit, stampa per scheda titolo, conteggi attuali e nuovi,
//              e i testi completi attuali; abbandona l'edit, nessuna modifica.
// mode=write : abortisce se manca anche una scheda; PUT breve+completa con
//              titolo identico; ri-GET e verifica testi nuovi e titolo
//              invariato; solo allora commit.
//
// Uso (GitHub Actions, chiave solo da secret):
//   MODE=check|write PLAY_SERVICE_ACCOUNT_JSON=... node scripts/play-descriptions.mjs
import { createSign } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

export const DIR = process.env.DESCRIPTIONS_DIR || "store/play-descriptions";
// [file testi, codice scheda Play]
export const TARGETS = [
  ["it-IT", "it-IT"], ["en-US", "en-US"], ["fr-FR", "fr-FR"],
  ["es-ES", "es-ES"], ["pt-PT", "pt-PT"], ["ru-RU", "ru-RU"],
  ["zh-CN", "zh-CN"], ["ar", "ar"], ["he-IL", "iw-IL"], ["hi-IN", "hi-IN"],
  ["es-ES", "es-419"], ["fr-FR", "fr-CA"], ["pt-PT", "pt-BR"],
];
export const MAX_SHORT = 80;
export const MAX_FULL = 4000;
const EURLEX = "https://eur-lex.europa.eu/eli/reg/2016/399/oj";

export function loadTexts(dir = DIR) {
  const texts = {};
  for (const [file] of TARGETS) {
    if (texts[file]) continue;
    texts[file] = JSON.parse(readFileSync(join(dir, `${file}.json`), "utf8"));
  }
  return texts;
}

export function validateTexts(texts) {
  const problems = [];
  for (const [file, t] of Object.entries(texts)) {
    if (!t.shortDescription || t.shortDescription.length > MAX_SHORT)
      problems.push(`${file}: breve ${t.shortDescription?.length ?? 0} caratteri (max ${MAX_SHORT})`);
    if (!t.fullDescription || t.fullDescription.length > MAX_FULL)
      problems.push(`${file}: completa ${t.fullDescription?.length ?? 0} caratteri (max ${MAX_FULL})`);
    if (t.fullDescription && !t.fullDescription.includes(EURLEX))
      problems.push(`${file}: manca il link al Regolamento (UE) 2016/399`);
    const urls = t.fullDescription?.match(/https?:\/\/\S+/g) ?? [];
    if (urls.length !== 4) problems.push(`${file}: ${urls.length} URL nella completa, attesi 4`);
  }
  return problems;
}

// Corpo PUT: titolo dalla scheda esistente, identico; cambiano solo i testi.
export function buildUpdate(existing, texts) {
  return {
    language: existing.language,
    title: existing.title,
    shortDescription: texts.shortDescription,
    fullDescription: texts.fullDescription,
  };
}

if (process.env.SELF_TEST === "1") {
  const assert = (cond, msg) => { if (!cond) throw new Error(`SELF_TEST: ${msg}`); };
  const texts = loadTexts();
  assert(Object.keys(texts).length === 10, "10 file testi");
  assert(TARGETS.length === 13, "13 schede target");
  assert(new Set(TARGETS.map(([, c]) => c)).size === 13, "codici Play distinti");
  const problems = validateTexts(texts);
  assert(problems.length === 0, problems.join("; "));
  const fake = { language: "iw-IL", title: "Titolo attuale", shortDescription: "vecchia", fullDescription: "vecchia" };
  const upd = buildUpdate(fake, texts["he-IL"]);
  assert(upd.title === fake.title, "titolo preservato");
  assert(upd.shortDescription === texts["he-IL"].shortDescription, "breve nuova");
  assert(upd.fullDescription === texts["he-IL"].fullDescription, "completa nuova");
  for (const [file, t] of Object.entries(texts))
    console.log(`- ${file}: breve ${t.shortDescription.length}/${MAX_SHORT}, completa ${t.fullDescription.length}/${MAX_FULL}`);
  console.log("SELF_TEST ok: 10 lingue valide, 13 schede, titolo preservato");
  process.exit(0);
}

const texts = loadTexts();
const problems = validateTexts(texts);
if (problems.length) throw new Error(`Descrizioni non pronte:\n- ${problems.join("\n- ")}`);

const pkg = "schengendayscalculator.micmax1000_afk.twa";
const mode = process.env.MODE || "check";
if (!["check", "write"].includes(mode)) throw new Error(`MODE non valido: ${mode} (check|write)`);
console.log("MODE:", mode);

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

const edit = await api("POST", "/edits", {});
console.log("edit aperta:", edit.id);
try {
  const listings = await api("GET", `/edits/${edit.id}/listings`);
  const byLang = new Map((listings.listings ?? []).map((l) => [l.language, l]));
  console.log("schede esistenti su Play:", [...byLang.keys()].join(", ") || "(nessuna)");

  const missing = TARGETS.filter(([, code]) => !byLang.has(code)).map(([, code]) => code);
  for (const [file, code] of TARGETS) {
    const cur = byLang.get(code);
    if (!cur) { console.log(`- ${code}: SCHEDA MANCANTE`); continue; }
    const t = texts[file];
    console.log(`- ${code} (testi ${file}): titolo="${cur.title}" ` +
      `breve ${(cur.shortDescription ?? "").length}->${t.shortDescription.length}ch ` +
      `completa ${(cur.fullDescription ?? "").length}->${t.fullDescription.length}ch ` +
      `giaAggiornata=${cur.shortDescription === t.shortDescription && cur.fullDescription === t.fullDescription}`);
  }

  if (mode === "check") {
    for (const [, code] of TARGETS) {
      const cur = byLang.get(code);
      if (!cur) continue;
      console.log(`\n===== TESTI ATTUALI ${code} =====\nBREVE: ${cur.shortDescription ?? ""}\n${cur.fullDescription ?? ""}\n===== FINE ${code} =====`);
    }
    await api("DELETE", `/edits/${edit.id}`);
    console.log(missing.length
      ? `CHECK: mancano le schede ${missing.join(", ")}. Nessuna modifica.`
      : "CHECK: tutte le 13 schede esistono, si può scrivere. Nessuna modifica.");
  } else {
    if (missing.length)
      throw new Error(`Abortisco prima di scrivere: mancano le schede ${missing.join(", ")}.`);
    for (const [file, code] of TARGETS) {
      const cur = byLang.get(code);
      const t = texts[file];
      await api("PUT", `/edits/${edit.id}/listings/${code}`, buildUpdate(cur, t));
      const after = await api("GET", `/edits/${edit.id}/listings/${code}`);
      if (after.shortDescription !== t.shortDescription || after.fullDescription !== t.fullDescription)
        throw new Error(`${code}: testi dopo PUT diversi dagli attesi. Non committo.`);
      if (after.title !== cur.title)
        throw new Error(`${code}: titolo cambiato dopo PUT. Non committo.`);
      console.log(`- ${code}: breve e completa aggiornate e verificate, titolo intatto`);
    }
    await api("POST", `/edits/${edit.id}:commit`);
    console.log("COMMIT eseguito: descrizioni breve e completa aggiornate in tutte le 13 schede, titoli intatti");
  }
} catch (err) {
  await api("DELETE", `/edits/${edit.id}`).catch(() => {});
  throw err;
}
