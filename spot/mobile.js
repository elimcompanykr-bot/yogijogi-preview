/* 요기조기 휴대폰 전용 화면 (1220w_C) — 767px 이하에서만 동작. PC(768px 이상)는 손대지 않음.
 * 1) 모든 페이지: 아래 탭 바(찾기·구해요·올리기·내 공간)
 * 2) 지도(map.html): 지도 전체 화면 + 위 검색줄 한 줄 + 오른쪽 원형 버튼 + 아래 3단 시트 + 필터/지도 설정 시트 + 구해요 핀 */
(() => {
  "use strict";
  const MQ = matchMedia("(max-width:767px)");
  const isM = () => MQ.matches;
  const $ = id => document.getElementById(id);
  const ce = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
  const page = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const PREVIEW = new URLSearchParams(location.search).get("preview") === "1" && window.parent !== window;
  if (PREVIEW) return;

  /* ---------- 1. 탭 바 ---------- */
  const ICON = {
    find: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    want: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/>',
    add: '<path d="M12 5v14M5 12h14"/>',
    mine: '<path d="M4 11 12 4l8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>'
  };
  function tabBar() {
    if (document.querySelector(".m-tabs")) return;
    const mineHash = page === "host.html" && location.hash === "#mine";
    const cur = page === "map.html" || page === "explore.html" ? "find" : page === "board.html" ? "want" : page === "host.html" ? (mineHash ? "mine" : "add") : "";
    const nav = ce("nav", "m-tabs"); nav.setAttribute("aria-label", "주요 메뉴");
    for (const [k, href, label] of [["find", "map.html", "찾기"], ["want", "board.html", "구해요"], ["add", "host.html", "올리기"], ["mine", "host.html#mine", "내 공간"]]) {
      const a = ce("a", "m-tab m-tab-" + k); a.href = href; a.dataset.tab = k;
      a.innerHTML = '<span class="m-ic"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="' + (k === "add" ? 2.4 : 1.8) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[k] + "</svg></span>";
      a.append(ce("span", "m-lb", label));
      if (k === cur) a.setAttribute("aria-current", "page");
      nav.append(a);
    }
    document.body.append(nav);
    document.body.classList.add("m-has-tabs");
    if (page === "host.html") {
      const sync = () => {
        const mine = location.hash === "#mine";
        for (const a of nav.children) a.removeAttribute("aria-current");
        nav.querySelector(mine ? ".m-tab-mine" : ".m-tab-add").setAttribute("aria-current", "page");
        const t = $(mine ? "manageTab" : "newTab");
        if (t && t.getAttribute("aria-pressed") !== "true") t.click();
      };
      window.addEventListener("hashchange", sync);
      nav.querySelector(".m-tab-add").addEventListener("click", e => { if (location.hash === "#mine") { e.preventDefault(); history.pushState(null, "", "host.html"); sync(); } });
      if (location.hash === "#mine") setTimeout(sync, 0);
    }
  }
  tabBar();

  /* R57: 768px 이상 헤더 메뉴 — 폰 아래 탭과 같은 곳(찾기·구해요·공간 올리기·내 공간)으로 연결. 767px 이하에선 CSS로 숨김 */
  function deskNav() {
    if (document.querySelector(".yj-desk-nav")) return;
    const host = document.querySelector(".masthead .yj-head-tools, .header .yj-head-tools, .h-head .h-tools");
    if (!host) return;
    const mineHash = page === "host.html" && location.hash === "#mine";
    const cur = page === "map.html" || page === "explore.html" ? "find" : page === "board.html" ? "want" : page === "host.html" ? (mineHash ? "mine" : "add") : "";
    const nav = ce("nav", "yj-desk-nav"); nav.setAttribute("aria-label", "주요 메뉴");
    for (const [k, href, label] of [["find", "map.html", "찾기"], ["want", "board.html", "구해요"], ["add", "host.html", "공간 올리기"], ["mine", "host.html#mine", "내 공간"]]) {
      const a = ce("a", "yj-dn yj-dn-" + k, label); a.href = href; a.dataset.tab = k;
      if (k === cur) a.setAttribute("aria-current", "page");
      nav.append(a);
    }
    host.prepend(nav);
    document.body.classList.add("yj-has-desknav");
    if (page === "host.html") {
      const sync = () => { const mine = location.hash === "#mine"; for (const a of nav.children) a.removeAttribute("aria-current"); nav.querySelector(mine ? ".yj-dn-mine" : ".yj-dn-add").setAttribute("aria-current", "page"); };
      window.addEventListener("hashchange", sync);
      nav.querySelector(".yj-dn-add").addEventListener("click", e => { if (location.hash === "#mine") { e.preventDefault(); history.pushState(null, "", "host.html"); window.dispatchEvent(new HashChangeEvent("hashchange")); } });
    }
  }
  deskNav();

  if (!document.body.classList.contains("yj-explore")) return;

  /* ---------- 2. 지도 화면 ---------- */
  const body = document.body;
  const tray = $("mapControls"), cards = $("cards");
  const homes = new Map(); // 원래 자리(PC로 돌아갈 때 복원)
  const remember = el => { if (el && !homes.has(el)) homes.set(el, [el.parentNode, el.nextSibling]); };
  const restoreAll = () => { for (const [el, [p, n]] of homes) { if (n && n.parentNode === p) p.insertBefore(el, n); else p.append(el); } };

  /* 시트 머리: 손잡이 + "이 화면 n곳" */
  const head = ce("div", "m-sheet-head");
  head.innerHTML = '<span class="m-grip" aria-hidden="true"></span>';
  const title = ce("strong", "m-sheet-title", ""); title.id = "mSheetTitle"; title.setAttribute("aria-live", "polite");
  const back = ce("button", "m-sheet-back", "‹ 목록"); back.type = "button"; back.hidden = true;
  const mapPill = ce("button", "m-map-pill", "지도 보기"); mapPill.type = "button"; mapPill.hidden = true;
  head.append(back, title);

  /* 필터 시트 */
  const scrim = ce("div", "m-scrim"); scrim.hidden = true;
  const fsheet = ce("section", "m-sheet m-filter"); fsheet.id = "mFilter"; fsheet.hidden = true; fsheet.setAttribute("role", "dialog"); fsheet.setAttribute("aria-label", "필터");
  fsheet.innerHTML = '<div class="m-pop-head"><strong>필터</strong><button type="button" class="m-x" aria-label="필터 닫기">×</button></div><div class="m-pop-body"></div><div class="m-pop-foot"><button type="button" class="m-reset">초기화</button><button type="button" class="m-apply">결과 보기</button></div>';
  const fbody = fsheet.querySelector(".m-pop-body");
  const sec = (label) => { const s = ce("div", "m-sec"); s.append(ce("h3", "", label)); fbody.append(s); return s; };
  const favRow = ce("button", "m-fav-only", "♡ 관심 공간만 보기"); favRow.type = "button";
  favRow.onclick = () => { $("favoritesOnly")?.click(); setTimeout(syncFilter, 30); };

  /* 지도 설정 시트 */
  const ssheet = ce("section", "m-sheet m-settings"); ssheet.id = "mSettings"; ssheet.hidden = true; ssheet.setAttribute("role", "dialog"); ssheet.setAttribute("aria-label", "지도 설정");
  ssheet.innerHTML = '<div class="m-pop-head"><strong>지도 설정</strong><button type="button" class="m-x" aria-label="지도 설정 닫기">×</button></div><div class="m-pop-body"></div>';
  const sbody = ssheet.querySelector(".m-pop-body");
  const proxies = [];
  function proxyRow(label, items) {
    const s = ce("div", "m-sec"); s.append(ce("h3", "", label)); const row = ce("div", "m-chips");
    for (const [txt, id, close] of items) {
      const b = ce("button", "", txt); b.type = "button"; b.dataset.proxy = id;
      b.onclick = () => { const t = $(id); if (t) t.click(); setTimeout(syncProxies, 60); if (close) closePop(); };
      row.append(b); proxies.push(b);
    }
    s.append(row); sbody.append(s);
  }
  proxyRow("지도 종류", [["일반", "roadMap"], ["위성", "skyMap"]]);
  proxyRow("겹쳐 보기", [["지적도", "r7Parcel"], ["교통", "r7Traffic"]]);
  proxyRow("찾아보기", [["장소 검색", "r10Place", 1], ["주변 시설", "r8Nearby", 1], ["지도 스타일", "r23Style", 1]]);
  const wantsSec = ce("div", "m-sec");
  const wantsBtn = ce("button", "m-wants-toggle", ""); wantsBtn.type = "button";
  wantsSec.append(ce("h3", "", "구해요 글"), wantsBtn); sbody.append(wantsSec);
  function syncProxies() {
    for (const b of proxies) { const t = $(b.dataset.proxy); if (!t) continue; const v = t.getAttribute("aria-pressed"); if (v != null) b.setAttribute("aria-pressed", v); }
  }

  /* 오른쪽 세로 원형 버튼: 지도 설정 */
  const setBtn = ce("button", "m-fab m-set"); setBtn.type = "button"; setBtn.setAttribute("aria-label", "지도 설정");
  setBtn.innerHTML = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 12.5 9 5 9-5"/><path d="m3 17 9 5 9-5"/></svg>';
  setBtn.onclick = () => openPop(ssheet);

  let filterBadge = null;
  function openPop(el) { syncProxies(); syncFilter(); scrim.hidden = false; el.hidden = false; body.dataset.mpop = el.id; requestAnimationFrame(() => el.classList.add("on")); el.querySelector(".m-x")?.focus({ preventScroll: true }); }
  function closePop() { for (const el of [fsheet, ssheet]) { el.classList.remove("on"); el.hidden = true; } scrim.hidden = true; delete body.dataset.mpop; }
  scrim.onclick = closePop;
  for (const x of [fsheet, ssheet]) x.querySelector(".m-x").onclick = closePop;
  document.addEventListener("keydown", e => { if (e.key === "Escape" && body.dataset.mpop) closePop(); });
  fsheet.querySelector(".m-apply").onclick = closePop;
  fsheet.querySelector(".m-reset").onclick = () => { $("clear")?.click(); if ($("favoritesOnly")?.getAttribute("aria-pressed") === "true") $("favoritesOnly").click(); setTimeout(syncFilter, 30); };

  function activeFilters() {
    let n = 0;
    const t = document.querySelector("#typeOptions [aria-pressed=true]"); if (t && t.dataset.type && t.dataset.type !== "전체 형태") n++;
    const p = document.querySelector("[data-purpose][aria-pressed=true]"); if (p && p.dataset.purpose !== "전체") n++;
    const r = document.querySelector("[data-period][aria-pressed=true]"); if (r && r.dataset.period !== "all") n++;
    if ($("timeFilter") && $("timeFilter").value !== "all") n++;
    if ($("favoritesOnly")?.getAttribute("aria-pressed") === "true") n++;
    return n;
  }
  function countNum() { const m = ($("count")?.textContent || "").match(/(\d+)/); return m ? +m[1] : 0; }
  function syncFilter() {
    const n = activeFilters();
    if (filterBadge) { filterBadge.textContent = n; filterBadge.hidden = !n; }
    fsheet.querySelector(".m-apply").textContent = countNum() + "곳 보기";
    const fav = $("favoritesOnly")?.getAttribute("aria-pressed") === "true";
    favRow.setAttribute("aria-pressed", String(fav)); favRow.textContent = fav ? "♥ 관심 공간만 보는 중" : "♡ 관심 공간만 보기";
  }

  /* ---------- 시트 3단: peek(64) / half(50%) / full ---------- */
  let snap = "peek", listSnap = "peek";
  const tabH = () => (document.querySelector(".m-tabs")?.offsetHeight || 56);
  const topH = () => { const f = $("filters"); return f ? Math.round(f.getBoundingClientRect().bottom) + 8 : 72; };
  const fullH = () => innerHeight - topH() - tabH();
  const snapH = s => s === "peek" ? 64 : s === "half" ? Math.round((innerHeight - tabH()) * 0.5) : fullH();
  function setSnap(s, { remember: keep = true } = {}) {
    snap = s; body.dataset.msnap = s; tray.style.height = curH(s) + "px";
    if (keep && !selectedOn()) listSnap = s;
    syncPill();
    head.setAttribute("aria-expanded", String(s !== "peek"));
  }
  const curH = s => { const h = snapH(s); if (s !== "half" || !selectedOn()) return h; const p = $("mapPreview"); return Math.min(h, head.offsetHeight + p.offsetHeight + 22); };
  window.YJInsets = () => {
    if (!isM() || body.dataset.view !== "map") return null;
    const s = snap === "full" || selectedOn() ? "half" : snap, r = ($("liveMap") || tray).getBoundingClientRect();
    return { t: Math.max(0, topH() + 6 - r.top), r: 70, b: Math.max(0, r.bottom - (innerHeight - tabH() - curH(s)) + 6), l: 14 };
  };
  const selectedOn = () => !$("mapPreview").hidden;

  /* 끌기 */
  let drag = null;
  head.addEventListener("pointerdown", e => {
    if (e.target.closest("button")) return;
    drag = { y: e.clientY, h: tray.offsetHeight, moved: false, id: e.pointerId };
    head.setPointerCapture(e.pointerId); tray.classList.add("m-dragging");
  });
  head.addEventListener("pointermove", e => {
    if (!drag) return; const dy = e.clientY - drag.y; if (Math.abs(dy) > 4) drag.moved = true;
    tray.style.height = Math.max(64, Math.min(fullH(), drag.h - dy)) + "px";
  });
  const end = e => {
    if (!drag) return; tray.classList.remove("m-dragging");
    const h = tray.offsetHeight, moved = drag.moved, v = e.clientY - drag.y; drag = null;
    if (!moved) { setSnap(snap === "peek" ? "half" : snap === "half" ? "full" : "half"); return; }
    const opts = ["peek", "half", "full"].map(s => [s, snapH(s)]);
    let best = opts.reduce((a, b) => Math.abs(b[1] - h) < Math.abs(a[1] - h) ? b : a)[0];
    if (Math.abs(v) > 40) { const i = ["peek", "half", "full"].indexOf(snap); best = ["peek", "half", "full"][Math.max(0, Math.min(2, i + (v < 0 ? 1 : -1)))]; if (selectedOn() && best === "peek") best = "half"; }
    setSnap(best);
  };
  head.addEventListener("pointerup", end); head.addEventListener("pointercancel", end);
  head.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSnap(snap === "peek" ? "half" : snap === "half" ? "full" : "peek"); } });
  function syncPill() { mapPill.hidden = !(body.dataset.view === "list" || snap === "full"); }
  mapPill.onclick = () => { if (body.dataset.view === "list") $("toggleMap")?.click(); else setSnap("peek"); };
  back.onclick = () => { $("resetSelection")?.click(); };

  /* 제목·선택 상태 따라가기 */
  let noneOpened = false;
  function syncTitle() {
    const n = countNum(), area = /이 지역/.test($("count")?.textContent || "");
    const grp = body.dataset.group === "true";
    const none = !!document.querySelector("#cards .empty-none");   /* 1220kk: 전체 0곳이면 제목을 안내로 바꾸고 시트를 한 번 펼쳐 안내가 보이게 */
    title.textContent = selectedOn() ? "선택한 공간" : grp ? ($("mapListLabel")?.textContent || "같은 위치") : none ? "아직 올라온 공간이 없어요" : (area ? "이 화면 " : "") + n + "곳";
    if (none && !noneOpened && snap === "peek") { noneOpened = true; setSnap("half", { remember: false }); }
    back.hidden = !selectedOn() && !grp;
    mapPill.textContent = "지도 보기";
    syncFilter();
  }
  let wasSel = false, wasGrp = false, lastFocus = null;
  function onState() {
    if (!isM()) return;
    const sel = selectedOn(), grp = body.dataset.group === "true";
    if (sel && !wasSel) setSnap("half", { remember: false });
    else if (!sel && wasSel && !grp) setSnap(listSnap);
    if (grp && !wasGrp) setSnap("half", { remember: false });
    if (sel) { const id = $("mapPreview").dataset.id; if (id && id !== lastFocus) { lastFocus = id; setTimeout(() => { try { window.YJMapRef?.focus?.(id); } catch {} }, 80); } } else lastFocus = null;
    wasSel = sel; wasGrp = grp; placeCards(); syncPill(); syncTitle();
  }
  new MutationObserver(onState).observe($("mapPreview"), { attributes: true, attributeFilter: ["hidden", "data-id"] });
  new MutationObserver(onState).observe(body, { attributes: true, attributeFilter: ["data-group", "data-view"] });
  new MutationObserver(syncTitle).observe($("count"), { childList: true, characterData: true, subtree: true });

  function placeCards() {
    if (!mounted) return;
    const home = homes.get(cards);
    if (body.dataset.view === "map") { if (cards.parentNode !== tray) tray.append(cards); }
    else if (home && cards.parentNode === tray) { const [p, n] = home; if (n && n.parentNode === p) p.insertBefore(cards, n); else p.append(cards); }
  }
  /* 카드 누르면: 시트가 펼쳐져 있으면 바로 상세, 아니면 지도에서 선택 */
  cards.addEventListener("click", e => {
    if (!isM() || body.dataset.view !== "map") return;
    const card = e.target.closest(".space-card"); if (!card) return;
    if (e.target.closest(".favorite-toggle,.yj-sib-link,.yj-share-ic")) return;
    const act = card.querySelector(".card-action");
    if (!e.target.closest(".card-action")) { e.preventDefault(); act?.click(); return; }
    if (snap === "full") setTimeout(() => $("mapPreview").querySelector(".preview-actions button")?.click(), 0);
  }, true);

  /* ---------- 구해요 핀 ---------- */
  const WKEY = "yj-m-wants";
  let wantsOn = localStorage.getItem(WKEY) !== "0", wantMarkers = [];
  function drawWants() {
    for (const m of wantMarkers) m.setMap(null); wantMarkers = [];
    wantsBtn.textContent = wantsOn ? "구해요 보기 · 켜짐" : "구해요 보기 · 꺼짐"; wantsBtn.setAttribute("aria-pressed", String(wantsOn));
    const ref = window.YJMapRef; if (!wantsOn || !isM() || !ref || !ref.map || ref.isKakao || !window.YogiWants) return;
    const { map, maps } = ref; let list = []; try { list = window.YogiWants.list(); } catch {}
    const seen = new Map();
    for (const w of list.slice(0, 40)) {
      const k = w.lat + "," + w.lng, i = seen.get(k) || 0; seen.set(k, i + 1);
      const html = '<a class="m-want-pin" href="' + w.link + '" aria-label="구해요 ' + String(w.form || "공간").replace(/[<>&"]/g, "") + ' (' + String(w.region || "").replace(/[<>&"]/g, "") + ')"><i></i><span>구해요 · ' + String(w.form || "공간").replace(/[<>&"]/g, "") + "</span></a>";
      const mk = new maps.Marker({ position: new maps.LatLng(w.lat + i * 0.0009, w.lng + i * 0.0011), map, zIndex: 1, icon: { content: html, anchor: new maps.Point(14, 14) } });
      maps.Event.addListener(mk, "click", () => { location.href = w.link; });
      wantMarkers.push(mk);
    }
    const far = () => { try { $("liveMap").classList.toggle("m-wz-far", map.getZoom() < 13); } catch {} };
    far(); if (!map.__yjWz) { map.__yjWz = 1; maps.Event.addListener(map, "zoom_changed", far); }
  }
  window.addEventListener("yogi-data", e => { if (e.detail && e.detail.what === "wants") drawWants(); }); /* 12/20s 서버 구해요 글 받아 오면 다시 그림 */
  wantsBtn.onclick = () => { wantsOn = !wantsOn; try { localStorage.setItem(WKEY, wantsOn ? "1" : "0"); } catch {} drawWants(); };
  let lastRef = null;
  setInterval(() => { const r = window.YJMapRef; if (r && r.map !== lastRef && isM()) { lastRef = r.map; setTimeout(drawWants, 400); } }, 700);

  /* ---------- 휴대폰 배치 켜기/끄기 ---------- */
  let mounted = false;
  function mount() {
    if (mounted) return; mounted = true;
    const types = $("typeOptions"), purposes = $("purposeChoices"), periods = $("periodChoices"), time = document.querySelector("#filters .time-field");
    [types, purposes, periods, time, cards].forEach(remember);
    fbody.replaceChildren();
    sec("공간 형태").append(types); sec("쓰임").append(purposes); sec("기간").append(periods);
    const ts = sec("이용 시간"); if (time) ts.append(time);
    sec("관심").append(favRow);
    if (!fsheet.parentNode) { body.append(scrim, fsheet); }
    tray.prepend(head); body.append(mapPill); placeCards();
    const acts = document.querySelector(".r11-map-actions"); if (acts && !setBtn.parentNode) acts.prepend(setBtn);
    if (!ssheet.parentNode) body.append(ssheet);
    const ft = $("mapFilterToggle");
    if (ft && !filterBadge) { filterBadge = ce("span", "m-badge", "0"); filterBadge.hidden = true; ft.append(filterBadge); }
    body.classList.add("m-app");
    setSnap(selectedOn() ? "half" : listSnap);
    syncTitle(); drawWants();
  }
  function unmount() {
    if (!mounted) return; mounted = false; closePop();
    restoreAll(); homes.clear();
    head.remove(); mapPill.remove(); setBtn.remove(); tray.style.height = "";
    body.classList.remove("m-app"); delete body.dataset.msnap;
    for (const m of wantMarkers) m.setMap(null); wantMarkers = [];
  }
  document.addEventListener("click", e => {
    if (!isM() || !e.target.closest("#mapFilterToggle")) return;
    e.preventDefault(); e.stopPropagation(); openPop(fsheet);
  }, true);
  document.addEventListener("click", e => { if (mounted && e.target.closest("#mFilter")) setTimeout(syncFilter, 40); });
  document.addEventListener("change", e => { if (mounted && e.target.closest("#mFilter")) setTimeout(syncFilter, 40); });

  /* 거리뷰 시트: 손잡이로 높이 조절 */
  const road = $("r6RoadPanel");
  if (road) {
    const grip = ce("span", "m-grip m-road-grip"); grip.setAttribute("aria-hidden", "true"); road.prepend(grip);
    let rd = null;
    grip.addEventListener("pointerdown", e => { rd = { y: e.clientY, h: road.offsetHeight }; grip.setPointerCapture(e.pointerId); });
    grip.addEventListener("pointermove", e => { if (rd) road.style.setProperty("--m-road-h", Math.max(220, Math.min(innerHeight - 80, rd.h - (e.clientY - rd.y))) + "px"); });
    const rend = () => { rd = null; window.dispatchEvent(new Event("resize")); };
    grip.addEventListener("pointerup", rend); grip.addEventListener("pointercancel", rend);
  }

  const apply = () => { if (isM()) mount(); else unmount(); };
  MQ.addEventListener ? MQ.addEventListener("change", apply) : MQ.addListener(apply);
  window.addEventListener("resize", () => { if (mounted && !drag) tray.style.height = curH(snap) + "px"; });
  apply();
})();
