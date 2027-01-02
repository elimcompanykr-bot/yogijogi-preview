/* 요기조기 공통 저장 계층 — data-store.js (12/20s · 12/20op 운영자)
   - config.js의 window.YOGI_SUPABASE에 url·anonKey가 있으면 Supabase(서버) 모드, 비어 있으면 지금처럼 이 기기(localStorage·IndexedDB) 모드.
   - 서버 모드여도 화면 코드는 그대로 동기 함수(Yogi.listings, YogiWants.list)를 쓰고, 서버 데이터는 여기서 받아 두었다가
     'storage'(Yogi.onChange)·'yogi-data' 이벤트로 화면을 다시 그리게 함.
   - 내 공간: 지금처럼 기기에 먼저 저장 → 로그인돼 있으면 서버로 올림(사진은 긴 변 1280px·품질 0.75로 줄여 space-photos 버킷에).
   - 어떤 오류가 나도 화면은 기기 모드처럼 계속 동작. R56: 내 공간 서버 반영 결과는 YogiData.syncNow()·syncStatus(f)·'yogi-sync' 이벤트로 화면에 알림.
   - <script src="data-store.js" data-lite> 처럼 data-lite가 붙으면(홈) 서버 '깨우기' 가벼운 읽기 1회와 운영자 정보 채우기만 함.
   - 12/20op: data-admin이 붙으면(admin.html) 로그인 확인만 하고 목록은 안 읽음 — 운영 화면은 YogiData.admin.*로 직접 읽음.
     운영자가 숨긴(hidden) 공간·글은 서버 정책으로 안 오고, 운영자 계정에서도 일반 목록엔 안 보이게 한 번 더 거름. */
(() => {
"use strict";
if (window.YogiData) return;
const ME = document.currentScript;
const LITE = !!(ME && ME.hasAttribute("data-lite"));
const ADMIN_PAGE = !!(ME && ME.hasAttribute("data-admin"));
const CFG = window.YOGI_SUPABASE || {};
const URL_OK = typeof CFG.url === "string" && /^https:\/\/[^\s/]+/.test(CFG.url.trim());
const enabled = URL_OK && typeof CFG.anonKey === "string" && CFG.anonKey.trim().length > 20;
const BASE = enabled ? CFG.url.trim().replace(/\/+$/, "") : "";
const KEY = enabled ? CFG.anonKey.trim() : "";
const SDK = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
const BUCKET = "space-photos";
const SYNC_KEY = "yogijogi-sync-v1";            // { own-N: { uid, sid, sig, paths:{ref:path} } }
const PHOTO_MAX = 1280, PHOTO_Q = 0.75;
const warn = (...a) => { try { console.warn("[요기조기 서버]", ...a); } catch {} };
const emit = (what) => { try { dispatchEvent(new CustomEvent("yogi-data", { detail: { what } })); } catch {} };

/* 1220kk: 로그인에서 돌아올 때 주소에 #error=… 가 붙어 오면(지금까지는 조용히 무시) 먼저 챙겨 두고 주소에서 지움 → 로그인 창이 쉬운 말로 보여 줌 */
/* 1220ch: 카카오 로그인에서 막 돌아온 순간인지(이때만 카카오 refresh token 저장) */
const FRESH_LOGIN = /(^|[#&])provider_refresh_token=/.test(location.hash || "");
let authError = null;
try {
  const hp = new URLSearchParams((location.hash || "").replace(/^#/, "")), qp = new URLSearchParams(location.search);
  const src = (hp.get("error") || hp.get("error_description")) ? hp : (qp.get("error_description") ? qp : null);
  if (src) {
    authError = { error: String(src.get("error") || "").slice(0, 60), code: String(src.get("error_code") || "").slice(0, 60), description: String(src.get("error_description") || "").replace(/\+/g, " ").slice(0, 160) };
    if (src === hp) history.replaceState(history.state, "", location.pathname + location.search);
    else { ["error", "error_code", "error_description"].forEach(k => qp.delete(k)); const q = qp.toString(); history.replaceState(history.state, "", location.pathname + (q ? "?" + q : "") + location.hash); }
  }
} catch {}

/* ── 운영자 정보 채우기(config.js의 YOGI_OPERATOR, 비어 있으면 '추후 기재' 그대로) ── */
function fillOperator() {
  const op = window.YOGI_OPERATOR || {};
  const contact = typeof op.contact === "string" ? op.contact : "";
  const emailPattern = /[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
  for (const el of document.querySelectorAll("[data-op]")) {
    const key = el.dataset.op;
    const v = typeof op[key] === "string" ? op[key].trim() : "";
    if (key === "phone") {
      const clean = (value) => value.replace(/[ .()-]/g, "");
      const isPhone = (value) => /^\+?\d{7,15}$/.test(clean(value));
      const matches = contact.replace(emailPattern, " ").match(
        /(?<![\w+.-])(?:\+82[ .-]?\(?(?:2|[13-7]\d)\)?[ .-]?\d{3,4}[ .-]?\d{4}|\(?0(?:2|[13-7]\d)\)?[ .-]?\d{3,4}[ .-]?\d{4}|1[568]\d{2}[ .-]?\d{4})(?![\w.-])/g
      ) || [];
      const phone = isPhone(v) ? v : matches.length === 1 ? matches[0] : "";
      if (phone) { el.textContent = phone; el.href = "tel:" + clean(phone); }
    } else if (key === "email") {
      const email = v || contact.match(/[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}/i)?.[0] || "";
      if (/^[a-z0-9._+%-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email)) { el.textContent = email; el.href = "mailto:" + email; }
    } else if (v) el.textContent = v;
  }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fillOperator); else fillOperator();

/* ── 서버 깨우기: 방문 때마다 아주 가벼운 읽기 1회(무료 플랜 '일주일 무활동 멈춤' 방지) ── */
let pinged = false;
function ping() {
  if (!enabled || pinged) return; pinged = true;
  fetch(BASE + "/rest/v1/spaces_public?select=id&limit=1", { headers: { apikey: KEY, Authorization: "Bearer " + KEY } }).catch(() => {});
}

if (LITE) ping();

/* ── supabase-js 불러오기(서버 모드일 때만) ── */
let sdkP = null;
function loadSdk() {
  if (window.supabase && window.supabase.createClient) return Promise.resolve(window.supabase);
  if (sdkP) return sdkP;
  sdkP = new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = SDK; s.async = true; s.crossOrigin = "anonymous";
    s.onload = () => window.supabase && window.supabase.createClient ? res(window.supabase) : rej(Error("sdk"));
    s.onerror = () => rej(Error("sdk load")); document.head.append(s);
  });
  return sdkP;
}

let client = null, user = null, nickname = "";
let spaceRows = [], wantRows = [], inboxRows = [];
let threadRows = [], chatChan = null, chatPoll = null, chatLive = false, threadT = null;   // 1220ch 채팅
const cleanText = (v, n) => typeof v === "string" ? v.replace(/[<>]/g, "").trim().slice(0, n) : "";

/* ── 공간: 서버 행 → 화면용(예시 공간과 같은 모양) ── */
const PLACEHOLDER = "assets/spot-mark.svg";
function photoUrl(p) {
  if (typeof p !== "string" || !p) return "";
  if (/^https?:\/\//.test(p)) return p;
  return BASE + "/storage/v1/object/public/" + BUCKET + "/" + p.split("/").map(encodeURIComponent).join("/");
}
function bucketPhotoPath(value) {
  if (typeof value !== "string" || !value) return "";
  if (!/^https?:\/\//.test(value)) return value;
  const prefix = BASE + "/storage/v1/object/public/" + BUCKET + "/";
  if (!value.startsWith(prefix)) return "";
  try { return decodeURIComponent(value.slice(prefix.length).split(/[?#]/)[0]); } catch { return ""; }
}
function fromServerSpace(r, names) {
  const Y = window.Yogi || {};
  const photos = (Array.isArray(r.space_photos) ? r.space_photos : []).slice().sort((a, b) => (a.sort || 0) - (b.sort || 0)).map(x => photoUrl(x.path)).filter(Boolean).slice(0, 5);
  const form = Y.normForm ? (Y.normForm(r.form) || "기타") : r.form;
  const uses = Array.isArray(r.uses) ? r.uses.map(u => cleanText(u, 20)).filter(Boolean).slice(0, 6) : [];
  const located = Number.isFinite(r.lat) && Number.isFinite(r.lng);
  return {
    id: "sv-" + r.id, sid: r.id, server: true, ownerId: r.owner,
    title: cleanText(r.title, 60) || "빈자리", form, formCustom: cleanText(r.form_custom, 20) || null, uses, purpose: uses[0] || "",
    type: (Y.FORM_TYPE && Y.FORM_TYPE[form]) || "기타 공간",
    address: cleanText(r.address, 100), spot: cleanText(r.spot, 20) || null,
    coords: located ? [r.lat, r.lng] : null, approximate: !r.owner, area: Number(r.area) > 0 ? Number(r.area) : null,
    mode: ["fixed", "free", "negotiable"].includes(r.price_mode) ? r.price_mode : "negotiable",
    prices: Array.isArray(r.prices) ? r.prices.filter(p => p && ((Y && Y.UNITS) || ["hour", "day", "month", "year"]).includes(p.unit) && Number.isInteger(p.price) && p.price > 0) : [],
    time: ["평일", "주말", "상시", "협의"].includes(r.time_kind) ? r.time_kind : "협의",
    start: r.start_time || "", end: r.end_time || "",
    outline: Y.okOutline ? (Y.okOutline(r.outline) ? r.outline : null) : (Array.isArray(r.outline) ? r.outline : null),
    photo: photos[0] || PLACEHOLDER, photos: photos.length ? photos : null, photoPending: photos.length === 0,
    host: cleanText(r.host_name, 20) || (names && names[r.owner]) || "공간 주인", note: cleanText(r.description, 300) || "편하게 물어보세요.", reply: "",
    created: r.created_at, paused: r.status === "hidden"
  };
}
const SPACE_COLS = "id,owner,title,form_group,form,form_custom,uses,address,spot,lat,lng,area,price_mode,prices,time_kind,start_time,end_time,description,outline,land,group_key,local_id,status,closed_reason,deal_price,closed_at,created_at,space_photos(path,sort)";
async function nicknames(ids) {
  const out = {}; ids = [...new Set(ids.filter(Boolean))];
  if (!ids.length) return out;
  try {
    const { data } = await client.from("public_profiles").select("id,nickname").in("id", ids.slice(0, 200));
    for (const p of data || []) out[p.id] = cleanText(p.nickname, 20);
  } catch {}
  return out;
}
async function refreshSpaces() {
  if (!client) return;
  const { data, error } = await client.from("spaces_public").select("id,title,form,form_custom,uses,address,lat,lng,area,price_mode,prices,time_kind,start_time,end_time,description,outline,created_at,host_name,mine,space_photos").order("created_at", { ascending: false }).limit(300);
  if (error) { warn("공간 목록", error.message); return; }
  spaceRows = (data || []).filter(r => !r.mine).map(r => fromServerSpace(r, {}));
  pokeListings(); emit("spaces");
}
/* 다른 화면(app.js·host.js)은 Yogi.onChange(storage 이벤트)로 다시 그림 */
function pokeListings() { try { if (window.Yogi) dispatchEvent(new StorageEvent("storage", { key: window.Yogi.key })); } catch {} }

/* ── 내 공간 → 서버로 올리기(기기 저장 후 자동) ── */
function readSync() { try { const m = JSON.parse(localStorage.getItem(SYNC_KEY)); return m && typeof m === "object" ? m : {}; } catch { return {}; } }
function writeSync(m) { try { localStorage.setItem(SYNC_KEY, JSON.stringify(m)); } catch {} }
const refsOf = f => {
  if (f.photoPending) return [];
  const refs = f.photoKeys?.length ? f.photoKeys : window.Yogi?.photosOf(f) || [];
  return refs.filter(ref => ref !== PLACEHOLDER).slice(0, 5);
};
const refSig = r => typeof r === "string" && r.startsWith("data:") ? "d" + r.length + ":" + r.slice(-48) : String(r);
function sigOf(f) {
  return JSON.stringify([f.title, f.form, f.formCustom, f.uses, f.address, f.spot, f.coords, f.area, f.mode, f.prices, f.time, f.start, f.end, f.photoPending ? null : f.outline, f.land, f.groupId, refsOf(f).map(refSig), !!f.paused, f.closed || null]);
}
/* R58: 검색어에서 이메일·번지(12-3)·3자리 이상 숫자를 지움(서버 log_event와 같은 규칙) — 남는 게 없으면 null */
const cleanQ = q => { const x = String(q || "").replace(/[^\s@]+@[^\s@]+/g, " ").replace(/\d+(-\d+)+/g, " ").replace(/\d{3,}/g, " ").replace(/\s+/g, " ").trim(); return x || null; };
const closedOf = f => !!(f && f.closed && (f.closed.reason === "dealt" || f.closed.reason === "withdrawn") && typeof f.closed.at === "string");
function toRow(f) {
  const Y = window.Yogi, form = Y.form(f);
  return {
    title: cleanText(f.title, 60) || "빈자리", form_group: Y.groupOf(form), form, form_custom: cleanText(f.formCustom, 20) || null,
    uses: Y.uses(f).map(u => cleanText(u, 20)).filter(Boolean).slice(0, 6),
    address: cleanText(f.address, 100) || "주소 미정", spot: cleanText(f.spot, 20) || null,
    lat: Y.located(f) ? f.coords[0] : null, lng: Y.located(f) ? f.coords[1] : null,
    area: Number(f.area) > 0 ? Number(f.area) : null,
    price_mode: f.mode, prices: f.mode === "fixed" ? Y.prices(f) : [],
    time_kind: f.time, start_time: /^\d\d:\d\d$/.test(f.start || "") ? f.start : null, end_time: /^\d\d:\d\d$/.test(f.end || "") ? f.end : null,
    outline: f.photoPending ? null : f.outline || null, land: f.land || null, group_key: cleanText(f.groupId || f.id, 60), local_id: cleanText(f.id, 40), status: closedOf(f) ? "closed" : f.paused ? "hidden" : "open",
    /* R58: 거래 마치기 — status closed + 이유·날짜·실제 월세(선택) */
    closed_reason: closedOf(f) ? f.closed.reason : null, closed_at: closedOf(f) ? f.closed.at : null,
    /* deal_price: 거래 마친 공간은 방침 시행 뒤 실제 월세를 적었을 때만 보냄(비면 키 자체를 안 보냄).
       공개 중인 공간(다시 올리기 포함)은 null로 비움 */
    ...(!closedOf(f) ? { deal_price: null }
      : f.closed.reason === "dealt" && window.YOGI_POLICY && window.YOGI_POLICY.live() && Number.isInteger(f.closed.price) && f.closed.price > 0 && f.closed.price <= 1000000000 ? { deal_price: f.closed.price } : {})
  };
}
/* 사진 줄이기: 긴 변 1280px, JPEG 품질 0.75 (기존 등록 화면과 같은 기준) */
async function shrink(src) {
  const img = new Image(); img.crossOrigin = "anonymous"; img.src = src; await img.decode();
  const s = Math.min(1, PHOTO_MAX / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return await new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(Error("toBlob")), "image/jpeg", PHOTO_Q));
}
async function srcOfRef(ref) {
  const P = window.YogiPhotos;
  if (P && P.isKey(ref)) { await P.load([ref]); const h = P.hydrate({ photoKeys: [ref] }); return h.photo || null; }
  return typeof ref === "string" ? ref : null;
}
async function uploadPhoto(src) {
  const blob = await shrink(src);
  const path = "published/" + crypto.randomUUID().replaceAll("-", "") + ".jpg";
  const { error } = await client.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" });
  if (error) throw error;
  return path;
}
async function pushSpace(f, prev) {
  const row = toRow(f);
  let sid = prev && prev.sid;
  if (sid) {
    const { data, error } = await client.from("spaces").update(row).eq("id", sid).select("id");
    if (error) throw error;
    if (!data || !data.length) sid = null;     // 서버에서 지워졌으면 새로 만듦
  }
  if (!sid) {
    const { data, error } = await client.from("spaces").insert({ ...row, owner: user.id }).select("id").single();
    if (error) throw error;
    sid = data.id;
  }
  /* 사진: 이미 올린 건 다시 안 올림 */
  const oldPaths = (prev && prev.sid === sid && prev.paths) || {}, paths = {}, list = [];
  const refs = refsOf(f);
  try {
    for (const ref of refs) {
      const key = refSig(ref);
      const stored = bucketPhotoPath(oldPaths[key]) ||
        (typeof ref === "string" && /^https?:\/\//.test(ref) ? bucketPhotoPath(ref) : "");
      if (stored) { paths[key] = stored; list.push(stored); continue; }
      const src = await srcOfRef(ref);
      if (!src) throw Error("사진을 불러오지 못했어요.");
      const path = await uploadPhoto(src);
      paths[key] = path;
      list.push(path);
    }
    const { error } = await client.rpc("replace_space_photos", { p_space: sid, p_paths: list });
    if (error) throw error;
  } catch (error) {
    // A failed response can follow a committed transaction. Keep uploaded
    // files intact until owner-scoped reconciliation confirms they are unused.
    warn("사진 목록 저장", error && error.message || error);
    return { sid, paths: { ...oldPaths, ...paths }, pendingPhotos: true };
  }
  return { sid, paths };
}
/* R56: 서버 반영 결과를 화면이 기다릴 수 있게 — 한 번에 하나씩 차례로 돌고(syncChain), 실패한 공간은 syncErr·delErr에 남김 */
let syncT = null, syncChain = Promise.resolve(), syncErr = {}, delErr = {};
const syncEmit = () => { try { dispatchEvent(new CustomEvent("yogi-sync")); } catch {} };
function scheduleSync(ms = 1500) { if (!enabled) return; clearTimeout(syncT); syncT = setTimeout(syncAll, ms); }
function syncAll() {
  clearTimeout(syncT);
  const run = syncChain.then(syncOnce);
  syncChain = run.catch(() => {});
  return run;
}
async function syncOnce() {
  if (!client || !user || !window.Yogi) return { ok: false, offline: true, failed: {}, delFailed: {} };
  const failed = {}, delFailed = {};
  try {
    if (window.YogiPhotos) await window.YogiPhotos.ready;
    /* 기기 목록을 못 읽으면(깨진 저장값) 아무것도 지우지 않음 */
    let rawOk = true; try { const r = localStorage.getItem(Yogi.key); if (r !== null && !Array.isArray(JSON.parse(r))) rawOk = false; } catch { rawOk = false; }
    if (!rawOk) return { ok: false, failed, delFailed };
    const rows = (Yogi.listingsRaw || Yogi.listings)(), map = readSync(), seen = new Set();
    /* 로그인 전에 이 기기에만 저장해 둔 공간은 한 번 물어본 뒤에만 공개 */
    const askKey = "yogi-sync-asked-" + user.id;
    if (!localStorage.getItem(askKey)) {
      const fresh = rows.filter(f => !map[f.id]);
      if (fresh.length) {
        const ok = window.confirm("이 기기에 저장해 둔 공간 " + fresh.length + "개가 있어요.\n지금 로그인한 계정으로 공개할까요?\n(취소하면 이 기기에만 남아요)");
        if (!ok) { for (const f of fresh) map[f.id] = { uid: user.id, skip: true }; writeSync(map); }
      }
      localStorage.setItem(askKey, "1");
    }
    for (const f of rows) {
      seen.add(f.id);
      const sig = sigOf(f), m = map[f.id];
      if (m && m.skip) continue;
      if (m && m.uid === user.id && m.sig === sig && !m.pendingPhotos) continue;
      if (m && m.uid !== user.id) continue;      // 다른 계정이 올린 기기 공간은 건드리지 않음
      try { const r = await pushSpace(f, m); map[f.id] = { uid: user.id, sid: r.sid, sig, paths: r.paths, pendingPhotos: !!r.pendingPhotos }; writeSync(map); if (r.pendingPhotos) failed[f.id] = "사진 저장 실패"; }
      catch (e) { warn("공간 올리기", e && e.message || e); failed[f.id] = String(e && e.message || e || "저장 실패"); }
    }
    for (const id of Object.keys(map)) {
      if (seen.has(id) || map[id].uid !== user.id) continue;
      if (map[id].skip) { delete map[id]; writeSync(map); continue; }
      try {
        const paths = Object.values(map[id].paths || {}).filter(p => !/^https?:/.test(p));
        const { error } = await client.from("spaces").delete().eq("id", map[id].sid);
        if (error) throw error;
        if (paths.length) client.storage.from(BUCKET).remove(paths).catch(() => {});
        delete map[id]; writeSync(map);
      } catch (e) { warn("공간 지우기", e && e.message || e); delFailed[id] = String(e && e.message || e || "삭제 실패"); }
    }
  } finally {
    syncErr = failed; delErr = delFailed; syncEmit();
  }
  return { ok: !Object.keys(failed).length && !Object.keys(delFailed).length, failed, delFailed };
}
/* R56: 내 공간 카드에 보일 서버 상태 — local(로그인 전) · skip(이 기기에만) · ok(공개됨) · failed(실패) · pending(공개 대기) */
function syncStatus(f) {
  if (!f) return null;
  if (!enabled || LITE || !client || !user) return "local";
  const m = readSync()[f.id];
  if (m && m.skip) return "skip";
  if (syncErr[f.id]) return "failed";
  if (m && m.uid === user.id && m.sig === sigOf(f) && !m.pendingPhotos) return "ok";
  return "pending";
}
/* 다른 기기에서 올린 내 공간을 이 기기 목록으로 가져오기 */
async function pullMine() {
  if (!client || !user || !window.Yogi) return;
  const { data, error } = await client.from("spaces").select(SPACE_COLS).eq("owner", user.id).order("created_at", { ascending: true }).limit(100);
  if (error || !data) return;
  const map = readSync(), known = new Set(Object.values(map).filter(m => m.uid === user.id).map(m => m.sid));
  const add = data.filter(r => !known.has(r.id));
  if (!add.length) return;
  const made = [];
  Yogi.update(cur => {
    let n = Math.max(0, ...cur.map(x => Number(String(x.id).slice(4)) || 0));
    const rows = add.map(r => {
      const v = fromServerSpace(r, {}), id = "own-" + (++n), urls = v.photos || [];
      made.push({ id, sid: r.id, paths: Object.fromEntries(urls.map(u => [u, u])) });
      return { id, title: v.title, address: v.address || "주소 미정", form: v.form, formCustom: v.formCustom, uses: v.uses, purpose: "", type: v.type, spot: v.spot,
        coords: v.coords, area: v.area, mode: v.mode, prices: v.prices, time: v.time, start: v.start, end: v.end, outline: v.outline,
        land: r.land && r.land.confirmed ? r.land : null, photo: urls[0] || PLACEHOLDER, photoPending: urls.length === 0, photoKeys: urls.length ? urls : undefined,
        /* R58: 다른 기기에서 가져올 때 잠시 내림·거래 마침 상태도 그대로 — 안 그러면 다음 동기화 때 다시 공개됨 */
        paused: r.status === "hidden" || undefined,
        closed: r.status === "closed" ? { reason: r.closed_reason === "dealt" ? "dealt" : "withdrawn", price: Number.isInteger(r.deal_price) ? r.deal_price : null, at: r.closed_at || r.created_at } : undefined };
    });
    return [...cur, ...rows];
  });
  const raw = (Yogi.listingsRaw || Yogi.listings)(), m2 = readSync();
  for (const x of made) { const f = raw.find(r => r.id === x.id); if (f) m2[x.id] = { uid: user.id, sid: x.sid, sig: sigOf(f), paths: x.paths }; }
  writeSync(m2);
}

/* ── 구해요 ── */
function fromServerWant(r) {
  return { id: "sw-" + r.id, sid: r.id, server: true, gu: r.gu, dong: r.dong, form: r.form, use: r.use_type, period: r.period,
    budget: Number.isInteger(r.budget) && r.budget > 0 ? r.budget : null, text: cleanText(r.body, 60), created: r.created_at, sample: false, mine: r.mine === true || (!!user && r.author === user.id) };
}
async function refreshWants() {
  if (!client) return;
  const { data, error } = await client.from("wants_public").select("id,gu,dong,form,use_type,period,budget,body,created_at,mine").order("created_at", { ascending: false }).limit(200);
  if (error) { warn("구해요 목록", error.message); return; }
  wantRows = (data || []).map(fromServerWant); emit("wants");
}

/* ── 받은 문의 ── */
async function refreshInbox() {
  if (!client || !user) { inboxRows = []; emit("inbox"); return; }
  const { data, error } = await client.from("inquiries").select("id,space_id,from_user,to_user,body,period,contact_method,contact,is_read,created_at,spaces(title)")
    .eq("to_user", user.id).order("created_at", { ascending: false }).limit(100);
  if (error) { warn("받은 문의", error.message); return; }
  const names = await nicknames((data || []).map(r => r.from_user));
  inboxRows = (data || []).map(r => ({ id: r.id, spaceId: r.space_id, spaceTitle: cleanText(r.spaces && r.spaces.title, 60) || "내 공간", from: names[r.from_user] || "요기조기 회원",
    body: cleanText(r.body, 500), period: cleanText(r.period, 40), method: r.contact_method, contact: cleanText(r.contact, 60), read: !!r.is_read, created: r.created_at }));
  emit("inbox");
}

/* ── 로그인 ── */
async function loadNick() {
  nickname = "";
  if (!user) return;
  try { const { data } = await client.from("profiles").select("nickname").eq("id", user.id).maybeSingle(); nickname = cleanText(data && data.nickname, 20); } catch {}
  if (!nickname) { const m = user.user_metadata || {}; nickname = cleanText(m.nickname || m.name || m.full_name || "", 20) || "요기조기 회원"; }
}
async function afterLogin() {
  await loadNick(); emit("auth");
  saveKakaoToken();
  isAdmin().then(ok => { if (ok) emit("admin"); });
  if (ADMIN_PAGE) return;
  chatListen();
  await Promise.allSettled([pullMine(), refreshInbox(), refreshThreads(), refreshSpaces(), refreshWants()]);
  scheduleSync(200);
}
const ready = !enabled || LITE ? Promise.resolve(false) : (async () => {
  const sb = await loadSdk();
  client = sb.createClient(BASE, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: "implicit" } });
  try { const { data } = await client.auth.getSession(); user = data && data.session ? data.session.user : null; } catch { user = null; }
  client.auth.onAuthStateChange((ev, s) => {
    const nu = s && s.user || null;
    if ((nu && nu.id) === (user && user.id)) return;
    user = nu;
    adminP = null;
    if (user) afterLogin(); else { nickname = ""; inboxRows = []; threadRows = []; chatStop(); emit("auth"); emit("inbox"); emit("chats"); if (!ADMIN_PAGE) { refreshSpaces(); refreshWants(); } }
  });
  pinged = true;   // 아래 목록 읽기가 '깨우기' 역할
  if (!ADMIN_PAGE) await Promise.allSettled([refreshSpaces(), refreshWants()]);
  if (user) afterLogin(); else emit("auth");
  return true;
})().catch(e => { warn("연결 실패 — 이 기기 모드로 계속", e && e.message || e); client = null; return false; });

/* ── 운영자(12/20op): 서버 함수 is_admin()으로만 판단(화면 쪽 판단은 표시용, 실제 권한은 DB 정책) ── */
let adminP = null, adminUid = null;
function isAdmin() {
  if (!client || !user) return Promise.resolve(false);
  if (adminP && adminUid === user.id) return adminP;
  const id = user.id;
  adminUid = id;
  const failed = error => {
    if (adminP === request) adminP = null;
    if (error?.message) warn("운영자 확인", error.message);
    return false;
  };
  const request = client.rpc("is_admin").then(({ data, error }) =>
    error ? failed(error) : user?.id === id && data === true, failed);
  adminP = request;
  return request;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
async function needAdmin() {
  await ready; need();
  if (!(await isAdmin())) throw Object.assign(Error("권한이 없어요."), { code: "admin" });
}
const chk = ({ data, error }) => { if (error) throw error; return data || []; };
async function byIds(table, cols, ids) {
  ids = [...new Set(ids.filter(x => UUID.test(String(x))))];
  if (!ids.length) return {};
  const rows = chk(await client.from(table).select(cols).in("id", ids.slice(0, 200)));
  return Object.fromEntries(rows.map(r => [r.id, r]));
}
const SITE_CONTENT_COLS = "headline_first,headline_second,intro,notice,revision";
const adminApi = {
  async component(section) {
    await needAdmin();
    return chk(await client.rpc("admin_web_component", {p_section: section}));
  },
  async saveComponent(section, content, revision) {
    await needAdmin();
    return chk(await client.rpc("save_web_component", {p_section: section, p_content: content, p_expected: revision}));
  },
  async publishComponent(section, revision) {
    await needAdmin();
    return chk(await client.rpc("publish_web_component", {p_section: section, p_expected: revision}));
  },
  async componentHistory() {
    await needAdmin();
    return chk(await client.rpc("read_component_history"));
  },
  async supportTickets() {
    await needAdmin();
    return chk(await client.rpc("read_support_tickets", {p_admin: true}));
  },
  async updateSupport(ticket, status, reply) {
    await needAdmin();
    return chk(await client.rpc("update_support_ticket", {p_id: ticket.id, p_expected: ticket.revision, p_status: status, p_reply: reply}));
  },
  async setSpaceVisibility(listing, hidden, reason) {
    await needAdmin();
    return chk(await client.rpc("set_space_visibility", {p_id: listing.id, p_expected: listing.hidden, p_hidden: hidden, p_reason: reason}));
  },
  async spaceActions() {
    await needAdmin();
    return chk(await client.rpc("read_space_actions"));
  },
  async siteContent() {
    await needAdmin();
    const rows = chk(await client.from("site_content").select("state,notice_revision," + SITE_CONTENT_COLS));
    return { draft: rows.find(r => r.state === "draft"), published: rows.find(r => r.state === "published") };
  },
  async saveSiteDraft(section, fields, revision) {
    await needAdmin();
    return chk(await client.rpc("save_site_section", { section_name: section, fields, expected_revision: revision }));
  },
  async publishSiteDraft(section, revision) {
    await needAdmin();
    return chk(await client.rpc("publish_site_section", { section_name: section, expected_revision: revision }));
  },
  async contentHistory() {
    await needAdmin();
    return chk(await client.from("site_content_history")
      .select("section,revision,before_content,published_content,published_at").order("id", { ascending: false }).limit(50));
  },
  async operationsCounts() {
    await needAdmin();
    return chk(await client.rpc("site_operations_counts"));
  },
  async reports() {
    await needAdmin();
    const rows = chk(await client.from("reports").select("id,reporter,target_type,target_id,reason,detail,status,created_at").order("created_at", { ascending: false }).limit(300));
    const pick = t => rows.filter(r => r.target_type === t).map(r => r.target_id);
    const [names, sp, wt, iq] = await Promise.all([nicknames(rows.map(r => r.reporter)),
      byIds("spaces", "id,title,address,hidden", pick("space")), byIds("wants", "id,gu,dong,body,hidden", pick("want")), byIds("inquiries", "id,body,space_id", pick("inquiry"))]);
    return rows.map(r => {
      const t = r.target_type === "space" ? sp[r.target_id] : r.target_type === "want" ? wt[r.target_id] : iq[r.target_id];
      const label = !t ? "지워졌거나 찾을 수 없어요" : r.target_type === "space" ? cleanText(t.title, 60) + (t.address ? " · " + cleanText(t.address, 100) : "")
        : r.target_type === "want" ? cleanText(t.gu + " " + t.dong, 40) + " · " + cleanText(t.body, 60) : "문의: " + cleanText(t.body, 120);
      const link = !t ? "" : r.target_type === "space" ? "map.html?space=sv-" + t.id : r.target_type === "want" ? "board.html#sw-" + t.id : "";
      return { id: r.id, type: r.target_type, targetId: r.target_id, exists: !!t, hidden: !!(t && t.hidden), label, link,
        reason: r.reason, detail: cleanText(r.detail, 300), reporter: names[r.reporter] || "요기조기 회원", done: r.status === "처리완료", created: r.created_at };
    });
  },
  async spaces() {
    await needAdmin();
    const rows = chk(await client.from("spaces").select("id,owner,title,form,address,status,hidden,created_at").order("created_at", { ascending: false }).limit(500));
    const names = await nicknames(rows.map(r => r.owner));
    return rows.map(r => ({ id: r.id, title: cleanText(r.title, 60) || "빈자리", form: r.form, address: cleanText(r.address, 100), status: r.status, hidden: !!r.hidden,
      owner: names[r.owner] || "요기조기 회원", link: "map.html?space=sv-" + r.id, created: r.created_at }));
  },
  async wants() {
    await needAdmin();
    const rows = chk(await client.from("wants").select("id,author,gu,dong,form,use_type,period,body,status,hidden,created_at").order("created_at", { ascending: false }).limit(500));
    const names = await nicknames(rows.map(r => r.author));
    return rows.map(r => ({ id: r.id, text: cleanText(r.body, 60), where: cleanText(r.gu + " " + r.dong, 40), form: r.form, use: r.use_type, period: r.period, status: r.status,
      hidden: !!r.hidden, author: names[r.author] || "요기조기 회원", created: r.created_at }));
  },
  async members() {
    await needAdmin();
    const rows = chk(await client.from("profiles").select("id,nickname,banned,created_at").order("created_at", { ascending: false }).limit(1000));
    let adm = new Set();
    try { adm = new Set(chk(await client.from("admins").select("user_id")).map(a => a.user_id)); } catch (e) { warn("운영자 명단", e && e.message); }
    return rows.map(r => ({ id: r.id, nickname: cleanText(r.nickname, 20) || "요기조기 회원", banned: !!r.banned, isAdmin: adm.has(r.id), created: r.created_at, me: r.id === user.id }));
  },
  async setAdmin(id, make) {
    await needAdmin();
    if (!UUID.test(String(id))) throw Error("회원 정보가 올바르지 않아요.");
    if (!make && id === user.id) throw Error("나 자신은 운영자에서 뺄 수 없어요.");
    const { error } = await client.rpc("set_admin", { target: id, make: !!make });
    if (error) throw error;
    return !!make;
  },
  async setHidden(kind, id, hidden) {
    await needAdmin();
    const rows = chk(await client.from(kind === "want" ? "wants" : "spaces").update({ hidden: !!hidden }).eq("id", id).select("id,hidden"));
    if (!rows.length) throw Error("바꾸지 못했어요.");
    return !!rows[0].hidden;
  },
  async remove(kind, id) {
    await needAdmin();
    let paths = [];
    if (kind !== "want") { try { paths = chk(await client.from("space_photos").select("path").eq("space_id", id)).map(x => x.path).filter(p => p && !/^https?:/.test(p)); } catch {} }
    const rows = chk(await client.from(kind === "want" ? "wants" : "spaces").delete().eq("id", id).select("id"));
    if (!rows.length) throw Error("지우지 못했어요.");
    if (paths.length) client.storage.from(BUCKET).remove(paths).catch(() => {});
    return true;
  },
  async setReport(id, done) {
    await needAdmin();
    const rows = chk(await client.from("reports").update({ status: done ? "처리완료" : "접수" }).eq("id", id).select("id,status"));
    if (!rows.length) throw Error("바꾸지 못했어요.");
    return rows[0].status === "처리완료";
  },
  async setBanned(id, banned) {
    await needAdmin();
    if (id === user.id) throw Error("나 자신은 차단할 수 없어요.");
    const rows = chk(await client.from("profiles").update({ banned: !!banned }).eq("id", id).select("id,banned"));
    if (!rows.length) throw Error("바꾸지 못했어요.");
    return !!rows[0].banned;
  }
};

/* 기기 저장(Yogi.update)이 일어나면 서버로도 올림 */
function hookYogi() {
  const Y = window.Yogi; if (!Y || Y.__yjHooked || !enabled || LITE) return;
  Y.__yjHooked = true;
  const orig = Y.update;
  Y.update = change => { const r = orig(change); scheduleSync(); return r; };
}
hookYogi();

const need = () => { if (!client) throw Object.assign(Error("서버에 연결되지 않았어요."), { code: "offline" }); if (!user) throw Object.assign(Error("로그인이 필요해요."), { code: "login" }); };
window.YogiData = {
  enabled: enabled && !LITE,
  configured: enabled,
  ready,
  get online() { return !!client; },
  get user() { return user ? { id: user.id, nickname: nickname || "요기조기 회원" } : null; },
  spaces: () => spaceRows.slice(),
  wants: () => wantRows.slice(),
  inbox: () => inboxRows.slice(),
  unread: () => threadRows.reduce((n, t) => n + t.unread, 0),
  refresh: () => Promise.allSettled([refreshSpaces(), refreshWants(), refreshInbox()]),
  async isAdmin() { await ready; return isAdmin(); },
  async publicSiteContent() {
    if (!(await ready) || !client) return null;
    return chk(await client.from("site_content").select(SITE_CONTENT_COLS).eq("state", "published"))[0] || null;
  },
  admin: adminApi,
  support: {
    async list() {
      await ready;
      need();
      return chk(await client.rpc("read_support_tickets", {p_admin: false}));
    },
    async submit(id, subject, body) {
      await ready;
      need();
      return chk(await client.rpc("submit_support_ticket", {p_id: id, p_subject: subject, p_body: body}));
    },
  },
  sync: () => syncAll(),
  /* R56: 바로 서버에 반영하고 결과({ok, failed:{id:msg}, delFailed:{id:msg}})를 돌려줌 */
  syncNow: () => syncAll(),
  syncStatus,
  cleanQ,
  /* R58: 서비스 이용 기록(검색·조회·문의 버튼) — 로그인 정보와 연결하지 않는 익명 통계. 기다리지 않고 보내며 실패는 조용히 무시 */
  log(kind, d) {
    try {
      if (!enabled || LITE || !["search", "view", "inquiry_open", "visit", "flyer_preview", "flyer_print", "listing_created"].includes(kind)) return;
      if (!(window.YOGI_POLICY && window.YOGI_POLICY.live())) return; /* 방침 시행(2027-01-02 KST) 전엔 보내지 않음 */
      d = d || {};
      const t = (v, n) => { const x = typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : ""; return x || null; };
      const sp = typeof d.space === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(d.space) ? d.space : null;
      const args = { p_kind: kind, p_region: t(d.region, 30), p_form: t(d.form, 20), p_use: t(d.use, 20), p_q: t(cleanQ(d.q), 40), p_space: sp, p_src: yogiSrc() };
      ready.then(() => client ? client.rpc("log_event", args) : null).then(() => {}, () => {});
    } catch {}
  },
  /* R58: 내 공간별 조회·문의 수 — {서버 id: {views, inquiries}} */
  async spaceStats() {
    await ready; if (!client || !user) return {};
    const { data, error } = await client.rpc("my_space_stats");
    if (error || !Array.isArray(data)) return {};
    const out = {}; for (const r of data) if (r && r.space_id) out[r.space_id] = { views: Number(r.views) || 0, inquiries: Number(r.inquiry_opens) || 0 };
    return out;
  },
  /* 기기 공간 id → 서버 id */
  serverIdOf(localId) { const m = readSync()[localId]; return m && user && m.uid === user.id ? m.sid || null : null; },
  photoUrl, shrink,
  async kakaoConsentStatus() {
    await ready;
    if (!client || !user) return "unavailable";
    const account = user;
    if (account.app_metadata?.provider !== "kakao") return "ready";
    try {
      const { data, error } = await client.rpc("kakao_msg_ok");
      if (error || user?.id !== account.id || typeof data !== "boolean") return "unavailable";
      return data ? "ready" : "required";
    } catch { return "unavailable"; }
  },
  async signIn(provider) {
    await ready; if (!client) throw Error("서버에 연결되지 않았어요.");
    const redirectTo = location.href.split("#")[0];
    const opt = { redirectTo };
    if (provider === "kakao") opt.scopes = "profile_nickname profile_image talk_message";
    const { error } = await client.auth.signInWithOAuth({ provider, options: opt });
    if (error) throw error;
  },
  async deleteAccount() {   /* 12/20p1: 회원 탈퇴 — 내 사진 지우고 계정 삭제(공간·문의·글은 DB에서 함께 지워짐) */
    await ready; need(); const uid = user.id, st = client.storage.from(BUCKET);
    try { const { data: dirs } = await st.list(uid, { limit: 200 });
      for (const d of dirs || []) { const { data: fs } = await st.list(uid + "/" + d.name, { limit: 200 });
        const ps = (fs || []).map(x => uid + "/" + d.name + "/" + x.name); if (ps.length) await st.remove(ps); } }
    catch (e) { warn("사진 지우기", e && e.message || e); }
    try {
      const pageSize = 100;
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await client.from("space_photos").select("path")
          .eq("owner", uid).like("path", "published/%").order("id").range(offset, offset + pageSize - 1);
        if (error) throw error;
        if (data.length) {
          const { error: removeError } = await st.remove(data.map(row => row.path));
          if (removeError) throw removeError;
        }
        if (data.length < pageSize) break;
      }
    } catch (e) { warn("사진 지우기", e && e.message || e); }
    try { const cs = client.storage.from(CHAT_BUCKET);   /* 1220ch: 내가 보낸 채팅 사진 */
      for (const t of threadRows) { const { data: fs } = await cs.list(t.id, { limit: 500 }); const ps = (fs || []).map(x => t.id + "/" + x.name); if (ps.length) await cs.remove(ps); } }
    catch (e) { warn("채팅 사진 지우기", e && e.message || e); }
    const { error } = await client.rpc("delete_me"); if (error) throw error;
    try { localStorage.removeItem(SYNC_KEY); } catch {}
    try { if (window.Yogi && Yogi.update) Yogi.update(() => []); } catch {}
    await this.signOut();
  },
  async signOut() {   /* 12/20: 서버 응답과 상관없이 이 기기 로그인은 반드시 지움(로그아웃 안 되던 오류) */
    await ready; if (!client) return;
    try { await client.auth.signOut({ scope: "local" }); } catch (e) { warn("로그아웃", e && e.message || e); }
    try { Object.keys(localStorage).filter(k => /^sb-.*-auth-token/.test(k)).forEach(k => localStorage.removeItem(k)); } catch {}
    if (user) { user = null; adminP = null; nickname = ""; inboxRows = []; threadRows = []; chatStop(); emit("auth"); emit("inbox"); emit("chats"); if (!ADMIN_PAGE) { refreshSpaces(); refreshWants(); } }
  },
  takeAuthError() { const e = authError; authError = null; return e; },
  /* 1220kk: 카톡 앱·다른 탭에서 로그인을 마치고 돌아왔을 때 저장된 로그인을 다시 확인 */
  async recheck() {
    await ready; if (!client) return !!user;
    try { const { data } = await client.auth.getSession(); const nu = data && data.session ? data.session.user : null; if (nu && !user) { user = nu; adminP = null; afterLogin(); } } catch {}
    return !!user;
  },
  async sendInquiry(space, { body, period, method, contact }) {
    await ready; need();
    const sid = space && (space.sid || String(space.id || "").replace(/^sv-/, ""));
    if (!sid) throw Error("문의할 수 없는 공간이에요.");
    const { data, error } = await client.from("inquiries").insert({ space_id: sid, from_user: user.id, body: cleanText(body, 500), period: cleanText(period, 40) || null,
      contact_method: method || "요기조기", contact: cleanText(contact, 60) || null }).select("id").single();
    if (error) throw error;
    refreshThreads();
    return data && data.id;
  },
  async markRead(id) {
    await ready; need();
    const { error } = await client.from("inquiries").update({ is_read: true }).eq("id", id);
    if (error) throw error;
    inboxRows = inboxRows.map(x => x.id === id ? { ...x, read: true } : x); emit("inbox");
  },
  refreshInbox,
  async addWant(w) {
    await ready; need();
    const { data, error } = await client.from("wants").insert({ author: user.id, gu: w.gu, dong: w.dong, form: w.form, use_type: w.use, period: w.period,
      budget: w.budget || null, body: cleanText(w.text, 60) }).select("id,author,gu,dong,form,use_type,period,budget,body,created_at").single();
    if (error) throw error;
    const v = fromServerWant(data); wantRows = [v, ...wantRows]; emit("wants"); return v;
  },
  async removeWant(id) {
    await ready; need();
    const sid = String(id).replace(/^sw-/, "");
    const { error } = await client.from("wants").delete().eq("id", sid);
    if (error) throw error;
    wantRows = wantRows.filter(w => w.id !== id); emit("wants");
  },
  async report(type, id, reason, detail) {
    await ready; need();
    const tid = String(id).replace(/^(sv|sw)-/, "");
    const { error } = await client.from("reports").insert({ reporter: user.id, target_type: type, target_id: tid.slice(0, 60), reason, detail: cleanText(detail, 300) || null });
    if (error) throw error;
    return true;
  }
};

/* ── 1220pu: 문의 알림(웹 푸시) — 부가 기능이라 어떤 오류도 문의 전송·화면을 막지 않음 ── */
const VAPID = String((window.YOGI_PUSH || {}).vapidPublicKey || "");
const PUSH_FLAG = "yogijogi-push-v1";
const b64u = v => { const p = "=".repeat((4 - v.length % 4) % 4); const r = atob((v + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, ch => ch.charCodeAt(0)); };
const u64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const pushOk = () => { try { return enabled && !!VAPID && window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window; } catch { return false; } };
async function pushSub() { try { const r = await navigator.serviceWorker.getRegistration("sw.js"); return r ? await r.pushManager.getSubscription() : null; } catch { return null; } }
window.YogiData.push = {
  supported: pushOk,
  async state() {
    if (!pushOk() || !user) return "off";
    try { if (Notification.permission === "denied") return "blocked"; } catch {}
    const sub = await pushSub(); let flag = ""; try { flag = localStorage.getItem(PUSH_FLAG) || ""; } catch {}
    return sub && flag === user.id ? "on" : "off";
  },
  async enable() {
    await ready; need();
    if (!pushOk()) throw Object.assign(Error("unsupported"), { code: "unsupported" });
    const perm = await Notification.requestPermission();
    if (perm !== "granted") throw Object.assign(Error("denied"), { code: "denied" });
    const reg = await navigator.serviceWorker.register("sw.js");
    await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    try { const k = sub && sub.options && sub.options.applicationServerKey; if (k && u64(k) !== VAPID) { await sub.unsubscribe(); sub = null; } } catch {}
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID) });
    const j = sub.toJSON();
    const { error } = await client.rpc("push_subscribe", { p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth });
    if (error) throw error;
    try { localStorage.setItem(PUSH_FLAG, user.id); localStorage.setItem(PUSH_ASKED, "on"); } catch {}
    emit("push"); return true;
  },
  async disable() {
    const sub = await pushSub();
    if (sub) {
      try { if (client && user) await client.rpc("push_unsubscribe", { p_endpoint: sub.endpoint }); } catch (e) { warn("알림 끄기", e && e.message || e); }
      try { await sub.unsubscribe(); } catch {}
    }
    try { localStorage.removeItem(PUSH_FLAG); localStorage.setItem(PUSH_ASKED, "off"); } catch {}
    emit("push"); return true;
  }
};

/* ── 1220ch: 사이트 안 1:1 채팅 ──────────────────────────────
   문의 1건 = 대화방 1개. 첫 문의 본문(inquiries.body)을 대화의 첫 메시지로 보여 줌(복사 안 함).
   새 메시지: Supabase Realtime(무료)로 즉시, 연결이 안 되면 10초마다 다시 읽음. 사진: 비공개 chat-photos 버킷, 긴 변 1600px·5MB 이하, 화면은 서명 주소. */
const CHAT_BUCKET = "chat-photos", CHAT_MAX = 1600, CHAT_BYTES = 5 * 1024 * 1024;
const PUSH_ASKED = "yogijogi-push-asked";
const MSG_COLS = "id,inquiry_id,sender,body,photo_path,created_at,read_at";
const newId = () => { try { if (crypto.randomUUID) return crypto.randomUUID(); } catch {} const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = [...b].map(x => x.toString(16).padStart(2, "0")).join(""); return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20); };
const txt = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").slice(0, n);
function fromThread(r) {
  return { id: r.id, spaceId: r.space_id, spaceTitle: txt(r.space_title, 60) || "공간", spacePhoto: r.space_photo ? photoUrl(r.space_photo) : "", spaceOpen: !!r.space_open,
    owner: !!r.i_am_owner, otherId: r.other_id, other: txt(r.other_name, 20) || "요기조기 회원", firstBody: txt(r.first_body, 500), period: txt(r.period, 40),
    method: r.contact_method || "", contact: txt(r.contact, 60), created: r.created_at, lastBody: txt(r.last_body, 200), lastPhoto: !!r.last_photo, lastAt: r.last_at,
    lastMine: !!r.last_mine, unread: Math.max(0, r.unread | 0) };
}
async function refreshThreads() {
  if (!client || !user || ADMIN_PAGE) { threadRows = []; emit("chats"); return; }
  const { data, error } = await client.rpc("chat_threads", { p_id: null });
  if (error) { warn("채팅 목록", error.message); return; }
  threadRows = (data || []).map(fromThread); emit("chats"); emit("inbox");
}
function soonThreads() { clearTimeout(threadT); threadT = setTimeout(refreshThreads, 400); }
function chatEmit(m) { try { dispatchEvent(new CustomEvent("yogi-chat", { detail: m })); } catch {} }
function chatStop() { clearInterval(chatPoll); chatPoll = null; chatLive = false; if (chatChan && client) { try { client.removeChannel(chatChan); } catch {} } chatChan = null; }
async function chatListen() {
  chatStop();
  if (!client || !user || ADMIN_PAGE) return;
  chatPoll = setInterval(() => { if (!chatLive && user && document.visibilityState === "visible") { refreshThreads(); emit("chatpoll"); } }, 10000);
  try {
    const { data } = await client.auth.getSession(); const tk = data && data.session && data.session.access_token;
    if (tk && client.realtime && client.realtime.setAuth) { try { await client.realtime.setAuth(tk); } catch {} }
    chatChan = client.channel("yj-chat-" + user.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, p => { const m = p && p.new; if (m && m.id) chatEmit(m); soonThreads(); })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "inquiries" }, () => soonThreads())
      .subscribe(st => { const was = chatLive; chatLive = st === "SUBSCRIBED"; if (was !== chatLive) emit("chatlive"); });
  } catch (e) { warn("실시간 연결", e && e.message || e); }
}
async function chatShrink(file) {
  if (!file || !/^image\//.test(file.type || "")) throw Object.assign(Error("type"), { code: "type" });
  let src, url = "";
  try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
  catch { url = URL.createObjectURL(file); src = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }); }
  const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight, k = Math.min(1, CHAT_MAX / Math.max(w, h, 1));
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
  if (url) URL.revokeObjectURL(url);
  for (const q of [0.82, 0.7, 0.55]) { const b = await new Promise(r => c.toBlob(r, "image/jpeg", q)); if (b && b.size <= CHAT_BYTES) return b; }
  throw Object.assign(Error("size"), { code: "size" });
}
/* 카카오 로그인 직후(주소에 토큰이 붙어 돌아온 그 한 번만) refresh token을 서버에 저장 → 새 문의·메시지를 카톡 '나에게 보내기'로 알림. 값은 어디에도 출력 안 함 */
async function saveKakaoToken() {
  if (!FRESH_LOGIN || !client || !user) return;
  try {
    const { data } = await client.auth.getSession(); const s = data && data.session;
    if (!s || !s.provider_refresh_token || !(user.app_metadata && user.app_metadata.provider === "kakao")) return;
    const { error } = await client.rpc("kakao_token_save", { p_token: s.provider_refresh_token });
    if (error) warn("카톡 알림 준비", error.code || "error");
  } catch { warn("카톡 알림 준비", "error"); }
}
const signed = {};
window.YogiData.chat = {
  threads: () => threadRows.slice(),
  unread: () => threadRows.reduce((n, t) => n + t.unread, 0),
  get live() { return chatLive; },
  newId,
  refresh: () => refreshThreads(),
  async thread(id) { await ready; need(); const { data, error } = await client.rpc("chat_threads", { p_id: id }); if (error) throw error; return data && data[0] ? fromThread(data[0]) : null; },
  async messages(id) {
    await ready; need();
    const { data, error } = await client.from("messages").select(MSG_COLS).eq("inquiry_id", id).order("created_at", { ascending: false }).limit(300);
    if (error) throw error; return (data || []).reverse();
  },
  async send(id, { body, photo, mid }) {
    await ready; need();
    let path = null;
    if (photo) {
      const blob = await chatShrink(photo); path = id + "/" + newId() + ".jpg";
      const { error: ue } = await client.storage.from(CHAT_BUCKET).upload(path, blob, { contentType: "image/jpeg", upsert: false }); if (ue) throw ue;
    }
    const row = { id: mid || newId(), inquiry_id: id, sender: user.id, body: txt(body, 1000), photo_path: path };
    const { data, error } = await client.from("messages").insert(row).select(MSG_COLS).single();
    if (error) { if (error.code === "23505") return { ...row, created_at: new Date().toISOString() }; if (path) client.storage.from(CHAT_BUCKET).remove([path]).catch(() => {}); throw error; }
    soonThreads(); return data;
  },
  async read(id) {
    await ready; if (!client || !user) return;
    const { error } = await client.rpc("chat_read", { p_inq: id }); if (error) { warn("읽음 표시", error.message); return; }
    threadRows = threadRows.map(t => t.id === id ? { ...t, unread: 0 } : t); emit("chats"); emit("inbox");
  },
  async photoUrls(paths) {
    await ready; need(); const now = Date.now();
    const want = [...new Set(paths)].filter(p => p && !(signed[p] && signed[p].exp > now));
    if (want.length) { const { data, error } = await client.storage.from(CHAT_BUCKET).createSignedUrls(want, 3600); if (error) throw error;
      for (const x of data || []) if (x && x.signedUrl && x.path) signed[x.path] = { url: x.signedUrl, exp: now + 3300e3 }; }
    const o = {}; for (const p of paths) if (signed[p]) o[p] = signed[p].url; return o;
  }
};
/* 1220ch: 알림 기본 켜기 — 문의 보내기·채팅 보내기·공간 저장을 누른 그 순간에 한 번만 권한을 묻고 바로 구독. 거절·끄기 후엔 다시 안 물음(계정 시트 버튼으로만) */
window.YogiData.push.autoAsk = function () {
  try {
    if (!pushOk() || !user || !client) return false;
    let asked = "", flag = ""; try { asked = localStorage.getItem(PUSH_ASKED) || ""; flag = localStorage.getItem(PUSH_FLAG) || ""; } catch {}
    if (asked || flag === user.id) return false;
    const perm = Notification.permission;
    try { localStorage.setItem(PUSH_ASKED, perm === "denied" ? "denied" : "auto"); } catch {}
    if (perm === "denied") return false;
    const p = perm === "default" ? Notification.requestPermission() : Promise.resolve(perm);
    Promise.resolve(p).then(r => r === "granted" ? window.YogiData.push.enable() : null).catch(e => warn("알림 자동 켜기", e && e.message || e));
    return true;
  } catch (e) { warn("알림 자동 켜기", e && e.message || e); return false; }
};
})();

/* 0102: 유입 경로(?src=yt1 등) — 이번 방문(탭)에만 기억, 처음 들어온 순간 'visit' 한 번 기록 */
function yogiSrc() {
  try { const v = sessionStorage.getItem("yogi_src"); return /^[a-z0-9_-]{1,20}$/.test(v || "") ? v : null; } catch { return null; }
}
(function () {
  try {
    const v = new URLSearchParams(location.search).get("src");
    if (!v || !/^[a-z0-9_-]{1,20}$/.test(v)) return;
    let seen = null; try { seen = sessionStorage.getItem("yogi_src"); sessionStorage.setItem("yogi_src", v); } catch {}
    if (seen !== v && window.YogiData && window.YogiData.log) window.YogiData.log("visit", {});
  } catch {}
})();
