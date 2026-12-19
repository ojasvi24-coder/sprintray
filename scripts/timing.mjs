// Times each main page against a running server, signed in as a demo role. Usage: node scripts/timing.mjs [baseUrl] [role]
const base = process.argv[2] ?? "http://localhost:3300";
const role = process.argv[3] ?? "dentist";
const jar = new Map();
const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
const keep = (res) => { for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(";"); const i = kv.indexOf("="); jar.set(kv.slice(0, i), kv.slice(i + 1)); } };

async function login() {
  const csrfRes = await fetch(`${base}/api/auth/csrf`); keep(csrfRes);
  const { csrfToken } = await csrfRes.json();
  const emails = { dentist: "dentist@demo.test", front: "frontdesk@demo.test", lab: "lab@demo.test", admin: "admin@demo.test" };
  const res = await fetch(`${base}/api/auth/callback/credentials`, {
    method: "POST", redirect: "manual",
    headers: { "content-type": "application/x-www-form-urlencoded", cookie: cookie() },
    body: new URLSearchParams({ csrfToken, email: emails[role], password: "Demo-Practice-2026!", callbackUrl: base }),
  });
  keep(res);
}

async function time(path) {
  const t0 = performance.now();
  const res = await fetch(base + path, { headers: { cookie: cookie() }, redirect: "follow" });
  const body = await res.text();
  return { path, status: res.status, ms: Math.round(performance.now() - t0), kb: Math.round(body.length / 1024) };
}

await login();
const home = await time("/");
const links = new Set();
for (const p of ["/patients", "/cases", "/claims"]) {
  const res = await fetch(base + p, { headers: { cookie: cookie() } });
  const html = await res.text();
  for (const m of html.matchAll(/href="(\/(?:patients|cases|claims)\/[a-z0-9]{20,})"/g)) { links.add(m[1]); if (links.size > 40) break; }
}
const pick = (prefix) => [...links].find((l) => l.startsWith(prefix));
const paths = ["/patients", "/schedule", "/cases", "/claims", "/insights", "/fees", "/schedule/recalls", "/schedule/new", pick("/patients/"), pick("/cases/"), pick("/claims/")].filter(Boolean);
console.log(home);
for (const p of paths) { const cold = await time(p); const r = await time(p); console.log(`${r.status} cold ${String(cold.ms).padStart(5)} ms  warm ${String(r.ms).padStart(5)} ms ${String(r.kb).padStart(4)} KB ${r.path}`); }
