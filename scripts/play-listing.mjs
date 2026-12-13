// Google Play Developer API: lettura scheda (mode=read) o aggiornamento
// testi da store/play-listing/*.json (mode=write, solo con commit esplicito).
// La chiave service account arriva da env PLAY_SERVICE_ACCOUNT_JSON
// (GitHub Actions secret): non viene mai stampata.
import { createSign } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const pkg = "schengendayscalculator.micmax1000_afk.twa";
const mode = process.env.MODE || "read";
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
  const res = await fetch(`https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}${path}`, {
    method,
    headers: { authorization: `Bearer ${access_token}`, "content-type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : {};
};

const edit = await api("POST", "/edits", {});
console.log("edit aperta:", edit.id);
try {
  const listings = await api("GET", `/edits/${edit.id}/listings`);
  for (const l of listings.listings ?? []) {
    console.log(`- ${l.language}: titolo="${l.title}" breve=${(l.shortDescription ?? "").length}ch completa=${(l.fullDescription ?? "").length}ch`);
  }
  if (mode === "write") {
    for (const file of readdirSync("store/play-listing").filter((f) => f.endsWith(".json"))) {
      const data = JSON.parse(readFileSync(`store/play-listing/${file}`, "utf8"));
      await api("PUT", `/edits/${edit.id}/listings/${data.language}`, data);
      console.log("aggiornata:", data.language);
    }
    await api("POST", `/edits/${edit.id}:commit`);
    console.log("COMMIT eseguito: modifiche inviate a Play");
  } else {
    await api("DELETE", `/edits/${edit.id}`);
    console.log("edit abbandonata: nessuna modifica (sola lettura)");
  }
} catch (err) {
  await api("DELETE", `/edits/${edit.id}`).catch(() => {});
  throw err;
}
