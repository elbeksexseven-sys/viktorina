import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { QUESTIONS, TOPICS } from "./questions.js";

const E = process.env, TOKEN = E.BOT_TOKEN, PASS = E.TEACHER_PASSWORD;
if (!TOKEN || !PASS) { console.error("BOT_TOKEN va TEACHER_PASSWORD o‘rnatilishi kerak"); process.exit(1); }
const API = (E.TG_API || "https://api.telegram.org") + "/bot" + TOKEN + "/";
const PUBLIC_URL = (E.PUBLIC_URL || E.RENDER_EXTERNAL_URL || "").replace(/\/$/, ""), PORT = Number(E.PORT) || 3000, DIR = path.dirname(fileURLToPath(import.meta.url));
const N = Number(E.QUESTIONS) || 20, COINS = [3, 2, 1];
const LV = ["Oson", "O‘rtacha", "Qiyin"], LVTXT = ["oson, maktab o‘quvchisi ham biladigan", "o‘rtacha, ko‘pchilik biladigan", "qiyin, yaxshi biladiganlar javob bera oladigan"];
const GKEY = E.GEMINI_API_KEY, GMODEL = E.AI_MODEL || "gemini-3.8-flash";
const OKEY = E.AI_API_KEY, OURL = (E.AI_BASE_URL || "").replace(/\/$/, ""), OMODEL = E.AI_MODEL;
const HAS_AI = !!(GKEY || (OKEY && OURL && OMODEL));
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmt = (ms) => (ms / 1000).toFixed(1).replace(".", ",");
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
async function tg(method, params = {}) {
  try {
    const r = await fetch(API + method, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(params) });
    const j = await r.json();
    if (!j.ok) console.error(method, j.description);
    return j.result;
  } catch (e) { console.error(method, e.message); }
}
const say = (chat, text, extra = {}) => tg("sendMessage", { chat_id: chat, text, ...extra });
const kb = (rows) => ({ reply_markup: { inline_keyboard: rows } });

async function aiText(prompt) {
  const signal = AbortSignal.timeout(90000);
  if (GKEY) {
    const r = await fetch(`${E.GEMINI_URL || "https://generativelanguage.googleapis.com/v1beta"}/models/${GMODEL}:generateContent`, {
      method: "POST", signal, headers: { "Content-Type": "application/json", "x-goog-api-key": GKEY },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { responseMimeType: "application/json", temperature: 0.8, maxOutputTokens: 8192 } })
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error?.message || "HTTP " + r.status);
    return (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
  }
  const r = await fetch(OURL + "/chat/completions", {
    method: "POST", signal, headers: { "Content-Type": "application/json", Authorization: "Bearer " + OKEY },
    body: JSON.stringify({ model: OMODEL, temperature: 0.8, messages: [{ role: "user", content: prompt }] })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || "HTTP " + r.status);
  return j.choices?.[0]?.message?.content || "";
}
const okQ = (x) => x && typeof x.q === "string" && Array.isArray(x.o) && x.o.length === 4 && x.o.every((s) => typeof s === "string" && s) && new Set(x.o).size === 4 && Number.isInteger(x.a) && x.a >= 0 && x.a < 4;
async function genPool(topic, level) {
  const out = [], seen = new Set();
  for (let part = 0; part < 2; part++) {
    try {
      const txt = await aiText(`"${topic}" mavzusida 30 ta viktorina savoli yoz. Qiyinlik: ${LVTXT[level]}. Til: mavzuda boshqa til ko‘rsatilmagan bo‘lsa, o‘zbek tilida (lotin yozuvida). ` +
        `Har bir savolda 4 ta javob varianti va aniq bitta to‘g‘ri javob bo‘lsin. To‘g‘ri javob 100% to‘g‘ri bo‘lsin, ishonching komil bo‘lmagan savolni yozma. Savollar bir-biriga o‘xshamasin. ` +
        (part ? "Oldingi savollardan butunlay farqli, mavzuning boshqa jihatlaridan tanla. " : "") +
        `Faqat JSON qaytar: {"savollar":[{"q":"savol","o":["A","B","C","D"],"a":0}]}, bu yerda a to‘g‘ri javobning 0 dan 3 gacha raqami.`);
      const obj = JSON.parse(txt.slice(txt.indexOf("{"), txt.lastIndexOf("}") + 1));
      for (const x of obj.savollar || []) if (okQ(x) && !seen.has(x.q)) { seen.add(x.q); out.push({ t: topic, q: x.q, o: x.o, a: x.a }); }
    } catch (e) { console.error("AI xatosi:", e.message); }
  }
  return out;
}
const bankPool = () => QUESTIONS.map((x) => ({ t: TOPICS[x.t], l: x.l, q: x.q, o: x.o, a: x.a }));

function pick(room) {
  return room.pool.map((x) => ({ x, s: (x.l != null ? Math.abs(x.l - room.level) : 0) + Math.random() * 1.5 }))
    .sort((a, b) => a.s - b.s).slice(0, room.n)
    .map(({ x }) => { const idx = shuffle([0, 1, 2, 3]); return { t: x.t, q: x.q, o: idx.map((k) => x.o[k]), a: idx.indexOf(x.a) }; });
}

const avgMs = (p) => (p.res.length ? p.res.reduce((s, x) => s + x.ms, 0) / p.res.length : 0);
function classStats(r, ps) {
  const res = ps.flatMap((p) => p.res);
  if (!res.length) return "Statistika uchun ma’lumot yo‘q.";
  const asked = {};
  res.forEach((x) => { const a = (asked[x.q] ||= { n: 0, bad: 0 }); a.n++; if (!x.ok) a.bad++; });
  const hard = Object.entries(asked).filter(([, a]) => a.n >= 2 && a.bad > 0).sort((a, b) => b[1].bad / b[1].n - a[1].bad / a[1].n || b[1].n - a[1].n).slice(0, 5);
  const weak = ps.filter((p) => p.res.length && pct(p.correct, p.res.length) < 50).map((p) => p.name);
  const topics = [...new Set(res.map((x) => x.t))];
  let t = `📊 Sinf statistikasi\nIshtirokchilar: ${ps.length} ta\nO‘rtacha ball: ${Math.round(ps.reduce((s, p) => s + p.score, 0) / ps.length)}\nTo‘g‘ri javoblar: ${pct(res.filter((x) => x.ok).length, res.length)}%\nO‘rtacha javob vaqti: ${fmt(res.reduce((s, x) => s + x.ms, 0) / res.length)} soniya\nVaqtida javob bermaganlar: ${res.filter((x) => x.chosen === null).length} ta savol`;
  if (topics.length > 1) {
    const by = topics.map((n) => { const a = res.filter((x) => x.t === n); return { n, p: pct(a.filter((x) => x.ok).length, a.length) }; }).sort((a, b) => a.p - b.p);
    t += `\nEng kuchli mavzu: ${by[by.length - 1].n} (${by[by.length - 1].p}%)\nEng zaif mavzu: ${by[0].n} (${by[0].p}%)`;
  }
  if (hard.length) t += "\n\nEng ko‘p xato qilingan savollar:\n" + hard.map(([q, a]) => `• ${q}\n  ${pct(a.bad, a.n)}% xato (${a.bad}/${a.n})`).join("\n");
  if (weak.length) t += `\n\nYordam kerak bo‘lishi mumkin (50% dan kam): ${weak.join(", ")}`;
  return t;
}

/* ---------- Ma'lumotlar ---------- */
const DATA = path.join(DIR, "data.json");
let db = { teachers: [], roster: {} };
try { db = JSON.parse(fs.readFileSync(DATA, "utf8")); db.teachers ||= []; db.roster ||= {}; } catch {}
let saveT; const save = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.writeFileSync(DATA, JSON.stringify(db)); } catch {} }, 400); };
const isT = (id) => db.teachers.includes(id);
const rooms = new Map(), tRoom = new Map(), where = new Map();
const newPlayer = (id, name) => ({ id, name, qs: null, i: 0, score: 0, correct: 0, res: [], done: false, started: false, qStart: 0, viol: 0, kicked: false, coinsWon: 0 });

function record(r, p, i, k) {
  const q = p.qs[i], real = Date.now() - p.qStart, el = Math.min(real, r.secs * 1000), ok = k === q.a && real <= (r.secs + 2) * 1000;
  if (ok) { p.score += 100 + Math.round(((r.secs * 1000 - el) / (r.secs * 1000)) * 50); p.correct++; }
  p.res.push({ q: q.q, t: q.t, ok, ms: k < 0 ? r.secs * 1000 : el, right: q.o[q.a], chosen: k >= 0 ? q.o[k] : null });
  p.i++; p.qStart = 0;
  if (p.i >= r.n) p.done = true;
}
function current(r, p) {
  while (!p.done && p.qStart && Date.now() - p.qStart > (r.secs + 1.5) * 1000) record(r, p, p.i, -1);
  if (p.done) return null;
  if (!p.qStart) p.qStart = Date.now();
  return p.qs[p.i];
}
async function createRoom(uid, o) {
  const level = [0, 1, 2].includes(o.level) ? o.level : 1, secs = Math.min(120, Math.max(5, Math.round(Number(o.secs)) || 20)), topic = String(o.topic || "").trim().slice(0, 80);
  let pool = [], note = "";
  if (HAS_AI && topic) { pool = await genPool(topic, level); if (pool.length < 10) { pool = []; note = "Sun’iy intellekt savol yozib bera olmadi, tayyor baza (aralash mavzu) ishlatildi."; } }
  else if (!HAS_AI) note = "Sun’iy intellekt ulanmagan, tayyor savollar bazasi (aralash mavzu) ishlatilmoqda.";
  const bank = !pool.length; if (bank) pool = bankPool();
  let code; do { code = String(Math.floor(10000 + Math.random() * 90000)); } while (rooms.has(code));
  const r = { code, teacher: uid, topic: bank ? "" : topic, level, secs, n: Math.min(N, pool.length), pool, status: "lobby", players: new Map(), createdAt: Date.now(), note };
  rooms.set(code, r); tRoom.set(uid, code); return r;
}
function finishRoom(r) {
  if (r.status === "done") return;
  r.status = "done";
  const ps = [...r.players.values()];
  const ok = ps.filter((p) => !p.kicked).sort((a, b) => b.score - a.score || b.correct - a.correct || avgMs(a) - avgMs(b));
  let c = 0; ok.forEach((p) => { p.coinsWon = p.viol === 0 && p.score > 0 && c < 3 ? COINS[c++] : 0; });
  r.rk = [...ok, ...ps.filter((p) => p.kicked)];
}
function tView(r) {
  const v = { state: r.status, code: r.code, topic: r.topic || "Aralash", level: LV[r.level], secs: r.secs, n: r.n, note: r.note,
    players: [...r.players.values()].map((p) => ({ name: p.name, done: p.done, i: p.i, score: r.status === "lobby" ? 0 : p.score, viol: p.viol, kicked: p.kicked })) };
  if (r.status === "done") { v.ranking = r.rk.map((x) => ({ name: x.name, score: x.score, correct: x.correct, ms: Math.round(avgMs(x)), coins: x.coinsWon, viol: x.viol, kicked: x.kicked })); v.stats = classStats(r, r.rk.filter((p) => !p.kicked)); }
  return v;
}
function authUser(initData) {
  const sp = new URLSearchParams(initData || ""), hash = sp.get("hash");
  if (!hash) return null;
  sp.delete("hash");
  const dcs = [...sp.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(TOKEN).digest();
  if (crypto.createHmac("sha256", secret).update(dcs).digest("hex") !== hash) return null;
  if (Date.now() / 1000 - Number(sp.get("auth_date") || 0) > 86400) return null;
  try { return JSON.parse(sp.get("user")); } catch { return null; }
}
function appState(r, p) {
  const base = { name: p.name, code: r.code, n: r.n, secs: r.secs, count: r.players.size, topic: r.topic || "Aralash", viol: p.viol };
  if (p.kicked) return { ...base, state: "kicked" };
  if (r.status === "lobby") return { ...base, state: "lobby" };
  if (r.status === "playing") {
    if (!p.qs) p.qs = pick(r);
    if (p.done) return { ...base, state: "waiting" };
    if (!p.started) return { ...base, state: "ready" };
    const q = current(r, p);
    if (!q) return { ...base, state: "waiting" };
    return { ...base, state: "play", i: p.i, q: q.q, o: q.o, left: Math.max(0, r.secs - (Date.now() - p.qStart) / 1000) };
  }
  const rk = r.rk || [], good = rk.filter((x) => !x.kicked), me = good.indexOf(p);
  return { ...base, state: "done", ranking: good.slice(0, 10).map((x) => ({ name: x.name, score: x.score, coins: x.coinsWon, me: x === p })),
    my: { rank: me + 1, total: good.length, score: p.score, correct: p.correct, avgMs: Math.round(avgMs(p)), coins: p.coinsWon, review: p.res.map((x) => ({ q: x.q, ok: x.ok, right: x.right, chosen: x.chosen })) } };
}
const rl = () => ({ list: Object.entries(db.roster).map(([id, v]) => ({ id, ...v })) });
const T = (f) => async (c, j) => (isT(c.uid) ? f(c, j) : { error: "Ruxsat yo‘q" });
const P = (f) => (c, j) => { const r = rooms.get(where.get(c.uid)), p = r?.players.get(c.uid); return p ? f(r, p, j) : { state: "none" }; };
const myRoom = (c) => rooms.get(tRoom.get(c.uid));
const openBtn = kb([[{ text: "🎁 O‘yinni ochish", web_app: { url: PUBLIC_URL } }]]);
const A = {
  me: (c) => ({ teacher: isT(c.uid), reg: db.roster[c.uid] || null, ai: HAS_AI }),
  tlogin: (c, j) => { if (j.password !== PASS) return { error: "Parol noto‘g‘ri" }; if (!isT(c.uid)) { db.teachers.push(c.uid); save(); } return { teacher: true }; },
  apply: (c, j) => {
    const name = String(j.name || "").trim().slice(0, 40);
    if (name.length < 2) return { error: "Ism va familiyangizni yozing" };
    if (db.roster[c.uid]?.status === "ok") return { reg: db.roster[c.uid] };
    db.roster[c.uid] = { name, status: "pending", at: Date.now() }; save();
    db.teachers.forEach((t) => say(t, `🔔 Yangi ariza: ${name}`, openBtn));
    return { reg: db.roster[c.uid] };
  },
  roster: T(() => rl()),
  decide: T((c, j) => { const x = db.roster[j.id]; if (x) { x.status = j.ok ? "ok" : "no"; save(); say(Number(j.id), j.ok ? "✅ Arizangiz qabul qilindi! Endi o‘yinlarga kod bilan kira olasiz." : "❌ Arizangiz rad etildi.", j.ok ? openBtn : {}); } return rl(); }),
  remove: T((c, j) => { delete db.roster[j.id]; save(); return rl(); }),
  create: T(async (c, j) => tView(await createRoom(c.uid, j))),
  tstate: T((c) => { const r = myRoom(c); return r ? tView(r) : { state: "none" }; }),
  start: T((c) => { const r = myRoom(c); if (r && r.status === "lobby" && r.players.size) { r.status = "playing"; r.players.forEach((p) => { p.qs = pick(r); }); } return r ? tView(r) : { state: "none" }; }),
  finish: T((c) => { const r = myRoom(c); if (r) finishRoom(r); return r ? tView(r) : { state: "none" }; }),
  reset: T((c) => { tRoom.delete(c.uid); return { state: "none" }; }),
  join: (c, j) => {
    const reg = db.roster[c.uid];
    if (reg?.status !== "ok") return { error: "Avval ariza yuboring va o‘qituvchi tasdiqlashini kuting" };
    const r = rooms.get(String(j.code || ""));
    if (!r) return { error: "Bunday kod topilmadi" };
    if (r.status === "done") return { error: "Bu o‘yin tugagan" };
    let p = r.players.get(c.uid);
    if (!p) { p = newPlayer(c.uid, reg.name); r.players.set(c.uid, p); if (r.status === "playing") p.qs = pick(r); }
    where.set(c.uid, r.code); return appState(r, p);
  },
  state: P((r, p) => appState(r, p)),
  begin: P((r, p) => { if (r.status === "playing" && !p.done && !p.kicked) p.started = true; return appState(r, p); }),
  answer: P((r, p, j) => {
    if (r.status === "playing" && p.started && !p.done && p.qs && p.i === j.i && Number.isInteger(j.k) && j.k >= -1 && j.k < 4) { if (!p.qStart) p.qStart = Date.now(); record(r, p, j.i, j.k); }
    return appState(r, p);
  }),
  viol: P((r, p) => { if (r.status === "playing" && p.started && !p.done) { p.viol++; if (p.viol >= 2) { p.kicked = true; p.done = true; } } return appState(r, p); })
};

/* ---------- Server ---------- */
const HOOK = "/tg/" + crypto.createHash("sha256").update(TOKEN).digest("hex").slice(0, 24);
http.createServer((req, res) => {
  if (req.method === "GET") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }); return res.end(fs.readFileSync(path.join(DIR, "public", "index.html"))); }
  let b = "";
  req.on("data", (d) => { b += d; if (b.length > 30000) req.destroy(); });
  req.on("end", async () => {
    const send = (o, c = 200) => { res.writeHead(c, { "Content-Type": "application/json" }); res.end(JSON.stringify(o)); };
    try {
      const j = JSON.parse(b || "{}");
      if (req.url === HOOK) { send({ ok: true }); if (j.message) say(j.message.chat.id, "🎄 Yangi yil viktorinasiga xush kelibsiz!\nO‘yinni ochish uchun tugmani bosing.", openBtn); return; }
      if (!req.url.startsWith("/api/")) return send({ error: "yo‘q" }, 404);
      const u = authUser(j.initData); if (!u) return send({ error: "auth" }, 401);
      const fn = A[req.url.slice(5)]; if (!fn) return send({ error: "yo‘q" }, 404);
      send(await fn({ uid: u.id }, j));
    } catch (e) { console.error(e); send({ error: "xato" }, 400); }
  });
}).listen(PORT, async () => {
  console.log(HAS_AI ? "Sun’iy intellekt ulangan." : "Sun’iy intellekt ulanmagan: tayyor savollar bazasi ishlatiladi.");
  if (!PUBLIC_URL) return console.warn("PUBLIC_URL yo‘q: Telegram botni ulay olmaydi. README ni o‘qing.");
  await tg("setWebhook", { url: PUBLIC_URL + HOOK, allowed_updates: ["message"] });
  await tg("setChatMenuButton", { menu_button: { type: "web_app", text: "🎄 O‘yin", web_app: { url: PUBLIC_URL } } });
  console.log("Tayyor: " + PUBLIC_URL);
});
setInterval(() => { const old = Date.now() - 8 * 3600e3; for (const [c, r] of rooms) if (r.createdAt < old) rooms.delete(c); }, 600e3);
