/* 12/20 사진 저장소: 등록 사진 원본은 IndexedDB(용량 큼), localStorage 공간 목록에는 키(photoKeys)와 작은 대표 썸네일(photo)만.
   - Yogi.listings()는 키를 이 기기의 사진 주소(blob:)로 바꿔서 돌려줌(준비 전에는 썸네일 1장)
   - 예전 데이터(사진 data:URL이 localStorage에 직접)는 자동으로 IndexedDB로 옮김 · IndexedDB를 못 쓰는 브라우저는 예전 방식 그대로
   - common.js 다음에 불러오기 */
(() => {
"use strict";
if (!window.Yogi || window.YogiPhotos) return;
const DB = "yogijogi-photos", ST = "p", KEY_RE = /^yjp-[a-z0-9]{4,40}$/;
const isKey = k => typeof k === "string" && KEY_RE.test(k);
const isInline = s => typeof s === "string" && /^(data:image\/|blob:)/.test(s);
let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    if (!window.indexedDB) return rej(Error("no idb"));
    let r; try { r = indexedDB.open(DB, 1); } catch (e) { return rej(e); }
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains(ST)) r.result.createObjectStore(ST); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error || Error("idb")); r.onblocked = () => rej(Error("blocked"));
  }).catch(e => { dbp = null; throw e; });
  return dbp;
}
function run(mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const t = d.transaction(ST, mode), s = t.objectStore(ST), out = {};
    fn(s, out);
    t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error || Error("tx"));
  }));
}
const cache = new Map();   // key -> blob: 주소
const byUrl = new Map();   // blob:/data: 주소 -> key
function dataToBlob(d) {
  const i = d.indexOf(","), meta = d.slice(5, i), b64 = /;base64/.test(meta), type = meta.split(";")[0] || "image/jpeg";
  const raw = b64 ? atob(d.slice(i + 1)) : decodeURIComponent(d.slice(i + 1));
  const a = new Uint8Array(raw.length); for (let k = 0; k < raw.length; k++) a[k] = raw.charCodeAt(k);
  return new Blob([a], { type });
}
const newKey = () => "yjp-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
async function put(src) {
  if (!isInline(src)) return src;
  if (byUrl.has(src)) return byUrl.get(src);
  const blob = src.startsWith("data:") ? dataToBlob(src) : await (await fetch(src)).blob();
  const key = newKey();
  await run("readwrite", s => s.put(blob, key));
  const u = URL.createObjectURL(blob); cache.set(key, u); byUrl.set(u, key); byUrl.set(src, key);
  return key;
}
async function load(keys) {
  const miss = [...new Set(keys.filter(k => isKey(k) && !cache.has(k)))];
  if (!miss.length) return;
  const out = await run("readonly", (s, o) => miss.forEach(k => { const r = s.get(k); r.onsuccess = () => { o[k] = r.result; }; }));
  for (const k of miss) if (out[k] instanceof Blob) { const u = URL.createObjectURL(out[k]); cache.set(k, u); byUrl.set(u, k); }
}
/* 대표 썸네일(목록 카드용, 긴 변 480): localStorage에 넣어 IndexedDB 준비 전·다른 화면에서도 바로 보이게 */
async function thumb(src, max = 480, q = .62) {
  const img = new Image(); img.src = src; await img.decode();
  const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * s)); c.height = Math.max(1, Math.round(img.naturalHeight * s));
  const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q);
}
const raw = Yogi.listings;
function hydrate(f) {
  if (!f || !Array.isArray(f.photoKeys) || !f.photoKeys.length) return f;
  const urls = f.photoKeys.map(k => isKey(k) ? cache.get(k) : (typeof k === "string" ? k : null)).filter(Boolean);
  if (!urls.length) return f;
  return { ...f, photos: urls.slice(0, 5), photo: urls[0] };
}
Yogi.listingsRaw = raw;
Yogi.listings = () => raw().map(hydrate);
const allKeys = rows => rows.flatMap(f => Array.isArray(f.photoKeys) ? f.photoKeys.filter(isKey) : []);
/* 예전 데이터 옮기기: photos/photo가 data:URL이면 IndexedDB에 넣고 키+썸네일로 바꿈 */
async function migrate() {
  const old = raw().filter(f => !Array.isArray(f.photoKeys) && (Yogi.photosOf(f).some(s => /^data:image\//.test(s))));
  if (!old.length) return 0;
  const done = {};
  for (const f of old) {
    try {
      const list = Yogi.photosOf(f), keys = [];
      for (const s of list) keys.push(await put(s));
      done[f.id] = { sig: list.join("|").length + ":" + list.length, keys, photo: await thumb(list[0]) };
    } catch {}
  }
  let n = 0;
  Yogi.update(cur => cur.map(f => {
    const d = f && done[f.id]; if (!d || Array.isArray(f.photoKeys)) return f;
    const list = Yogi.photosOf(f); if (list.join("|").length + ":" + list.length !== d.sig) return f;
    n++; return { ...f, photoKeys: d.keys, photos: null, photo: d.photo };
  }));
  return n;
}
/* 어느 공간에도 안 쓰이는 사진 지우기(keep: 지금 화면에서 쓰는 키) */
async function gc(keep = []) {
  try {
    const used = new Set([...allKeys(raw()), ...keep]);
    await run("readwrite", s => { const r = s.openKeyCursor ? s.openKeyCursor() : s.openCursor(); r.onsuccess = () => { const c = r.result; if (!c) return; if (isKey(c.key) && !used.has(c.key)) s.delete(c.key); c.continue(); }; });
  } catch {}
}
let ok = false;
const ready = (async () => {
  try { await db(); ok = true; await migrate(); await load(allKeys(raw())); }
  catch { ok = false; }
  /* 이미 그려진 화면은 Yogi.onChange(storage 이벤트)로 다시 그림 */
  try { dispatchEvent(new StorageEvent("storage", { key: Yogi.key })); } catch {}
  return ok;
})();
window.YogiPhotos = { ready, put, load, thumb, gc, hydrate, isKey, keyOf: u => byUrl.get(u) || null, get ok() { return ok; } };
})();
