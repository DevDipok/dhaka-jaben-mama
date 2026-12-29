// 🏆 সেরা স্কোর (leaderboard) — Supabase REST API দিয়ে স্কোর সেভ/পড়া।
// কোনো বাড়তি library নেই, শুধু fetch। নেটওয়ার্ক না থাকলেও গেম চলবে —
// তখন শুধু নিজের সেরা স্কোরটা এই ব্রাউজারেই (localStorage) দেখাবে।

// ⚠️ এখানে Supabase project-এর public client মান দুটো বসাতে হবে:
//   SUPABASE_URL      → যেমন "https://xxxxxxxxxxxx.supabase.co"
//   SUPABASE_ANON_KEY → anon / publishable key
// anon key ব্রাউজারের কোডে থাকা নিরাপদ — ডাটাবেসের Row Level Security (RLS)
// ঠিক করে দেয় কে কী করতে পারবে (এখানে: সবাই স্কোর দেখতে ও যোগ করতে
// পারবে, বদলাতে/মুছতে পারবে না)।
// 🚫 কখনোই এখানে service_role key বা ডাটাবেসের password বসাবেন না —
// ওগুলো গোপন, ফাঁস হলে পুরো ডাটাবেস হাতে চলে যাবে।
const SUPABASE_URL = "https://pndnhjsjlocqgofftlsn.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_O-2m4JikluQ5brT5iXwkXw_jM-sgykD";

const SCORES_TABLE = "scores";
const FETCH_TIMEOUT_MS = 6000;
export const MAX_NAME_LENGTH = 24;
export const MAX_SCORE = 1000000;

const LS_HIGHEST = "dhaka-jaben-mama:highest";
const LS_PLAYER_NAME = "dhaka-jaben-mama:player-name";

// ---------- নাম/স্কোর পরিষ্কার করা ----------
export function cleanPlayerName(name) {
  const cleaned = String(name ?? "").replace(/\s+/g, " ").trim();
  // অক্ষর গুনে কাটা, যাতে বাংলা/emoji মাঝখানে ভেঙে না যায়
  return [...cleaned].slice(0, MAX_NAME_LENGTH).join("").trim();
}

export function clampScore(score) {
  const n = Math.round(Number(score) || 0);
  return Math.max(0, Math.min(MAX_SCORE, n));
}

function cleanGrade(grade) {
  return String(grade ?? "").trim().slice(0, 4);
}

// ---------- নিজের সেরা স্কোর (localStorage) ----------
function defaultStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // কিছু ব্রাউজারে localStorage বন্ধ থাকতে পারে
  }
}

export function getLocalHighest(storage = defaultStorage()) {
  try {
    const raw = storage?.getItem(LS_HIGHEST);
    const n = raw === null || raw === undefined ? NaN : Number(raw);
    return Number.isFinite(n) && n > 0 ? clampScore(n) : null;
  } catch {
    return null;
  }
}

// খেলা শেষে ডাকুন: নতুন রেকর্ড হলে সেভ করে { highest, isNewRecord } ফেরত দেয়।
export function recordLocalScore(score, storage = defaultStorage()) {
  const value = clampScore(score);
  const previous = getLocalHighest(storage);
  const isNewRecord = previous === null || value > previous;
  const highest = isNewRecord ? value : previous;
  if (isNewRecord) {
    try { storage?.setItem(LS_HIGHEST, String(highest)); } catch { /* সেভ না হলেও গেম চলবে */ }
  }
  return { highest, isNewRecord, previous };
}

export function getSavedPlayerName(storage = defaultStorage()) {
  try {
    return cleanPlayerName(storage?.getItem(LS_PLAYER_NAME) ?? "");
  } catch {
    return "";
  }
}

export function savePlayerName(name, storage = defaultStorage()) {
  const cleaned = cleanPlayerName(name);
  try {
    if (cleaned) storage?.setItem(LS_PLAYER_NAME, cleaned);
  } catch { /* উপেক্ষা */ }
  return cleaned;
}

// ---------- Supabase REST ----------
export function isLeaderboardConfigured(url = SUPABASE_URL, key = SUPABASE_ANON_KEY) {
  return Boolean(String(url).trim() && String(key).trim());
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetchImpl(url, { ...options, signal: controller?.signal });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function offline(reason) {
  return { ok: false, offline: true, reason, scores: [] };
}

// সেরা ১০ স্কোর আনে। ব্যর্থ হলে { ok:false, offline:true, reason, scores:[] } —
// কখনো throw করে না, যাতে গেম আটকে না যায়।
export async function fetchTopScores(options = {}) {
  const url = options.supabaseUrl ?? SUPABASE_URL;
  const key = options.supabaseKey ?? SUPABASE_ANON_KEY;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const limit = options.limit ?? 10;
  if (!isLeaderboardConfigured(url, key) || typeof fetchImpl !== "function") {
    return offline("not-configured");
  }
  const endpoint =
    `${String(url).replace(/\/+$/, "")}/rest/v1/${SCORES_TABLE}` +
    `?select=player_name,score,grade,created_at&order=score.desc,created_at.asc&limit=${limit}`;
  try {
    const res = await fetchWithTimeout(fetchImpl, endpoint, {
      method: "GET",
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
      },
    }, options.timeoutMs ?? FETCH_TIMEOUT_MS);
    if (!res.ok) return offline(`http-${res.status}`);
    const rows = await res.json();
    if (!Array.isArray(rows)) return offline("bad-response");
    const scores = rows.map((row) => ({
      playerName: cleanPlayerName(row?.player_name),
      score: clampScore(row?.score),
      grade: cleanGrade(row?.grade),
      createdAt: row?.created_at ?? null,
    })).filter((row) => row.playerName);
    return { ok: true, offline: false, scores };
  } catch (err) {
    return offline(err?.name === "AbortError" ? "timeout" : "network");
  }
}

// একটা স্কোর পাঠায়। সফল হলে { ok:true }, না হলে { ok:false, offline:true, reason }।
export async function submitScore({ playerName, score, grade } = {}, options = {}) {
  const url = options.supabaseUrl ?? SUPABASE_URL;
  const key = options.supabaseKey ?? SUPABASE_ANON_KEY;
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const name = cleanPlayerName(playerName);
  if (!name) return { ok: false, offline: false, reason: "empty-name" };
  if (!isLeaderboardConfigured(url, key) || typeof fetchImpl !== "function") {
    return { ok: false, offline: true, reason: "not-configured" };
  }
  const payload = {
    player_name: name,
    score: clampScore(score),
    grade: cleanGrade(grade),
  };
  try {
    const res = await fetchWithTimeout(fetchImpl,
      `${String(url).replace(/\/+$/, "")}/rest/v1/${SCORES_TABLE}`, {
        method: "POST",
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
          Prefer: "return=minimal",
        },
        body: JSON.stringify(payload),
      }, options.timeoutMs ?? FETCH_TIMEOUT_MS);
    if (!res.ok) return { ok: false, offline: true, reason: `http-${res.status}` };
    return { ok: true, offline: false, submitted: payload };
  } catch (err) {
    return { ok: false, offline: true, reason: err?.name === "AbortError" ? "timeout" : "network" };
  }
}

// ---------- তালিকা আঁকা (নাম সবসময় textContent দিয়ে — HTML হিসেবে নয়) ----------
const MEDALS = ["🥇", "🥈", "🥉"];

// container-এর ভেতরে সেরা স্কোরের তালিকা বসায়।
// result = fetchTopScores()-এর ফল; formatNumber দিয়ে বাংলা সংখ্যা করা যায়।
export function renderLeaderboard(container, result, { formatNumber = String } = {}) {
  container.replaceChildren();

  if (!result?.ok) {
    const p = document.createElement("p");
    p.className = "leaderboard-msg";
    p.textContent = result?.reason === "not-configured"
      ? "অনলাইন সেরা স্কোর এখনো চালু হয়নি — আপনার নিজের রেকর্ড এই ব্রাউজারেই সেভ থাকবে।"
      : "সেরা স্কোর আনা গেল না (নেটওয়ার্ক সমস্যা হতে পারে)। গেম খেলতে কোনো সমস্যা নেই!";
    container.append(p);
    return;
  }

  if (!result.scores.length) {
    const p = document.createElement("p");
    p.className = "leaderboard-msg";
    p.textContent = "এখনো কেউ স্কোর সেভ করেনি — প্রথম নামটা আপনারই হোক! 🚚";
    container.append(p);
    return;
  }

  const list = document.createElement("ol");
  list.className = "leaderboard-list";
  result.scores.forEach((row, i) => {
    const li = document.createElement("li");

    const rank = document.createElement("span");
    rank.className = "lb-rank";
    rank.textContent = MEDALS[i] ?? formatNumber(i + 1);

    const name = document.createElement("span");
    name.className = "lb-name";
    name.textContent = row.playerName; // textContent — নামে HTML থাকলেও চলবে না

    const grade = document.createElement("span");
    grade.className = "lb-grade";
    grade.textContent = row.grade;

    const score = document.createElement("span");
    score.className = "lb-score";
    score.textContent = formatNumber(row.score);

    li.append(rank, name, grade, score);
    list.append(li);
  });
  container.append(list);
}
