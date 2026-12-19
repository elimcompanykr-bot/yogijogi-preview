/* 요기조기 SPOT MARK — 공용 그래픽·소리·커서 (디자인 층. 기존 동작 로직은 건드리지 않음) */
(function () {
  "use strict";
  const RM = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const NS = "http://www.w3.org/2000/svg";

  /* 예시 사진별 빈자리 윤곽(800x600 원본 기준). 올린 사진은 자동 제안 윤곽을 씀. */
  const POLY = {
    parking: [[190, 350], [420, 344], [656, 464], [150, 504]],
    land: [[70, 345], [480, 330], [505, 505], [45, 515]],
    vending: [[282, 92], [640, 82], [645, 515], [276, 524]],
    storage: [[110, 440], [740, 425], [770, 585], [70, 590]],
    auto: [[150, 380], [650, 372], [690, 540], [110, 548]]
  };
  const photoKey = src => { const m = /assets\/(parking|land|vending|storage)\.webp/.exec(src || ""); return m ? m[1] : null; };

  function mark(key, { sw = 7, delay = 0, flecks = true } = {}) {
    const pts = POLY[key] || POLY.auto;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "yj-mk"); svg.setAttribute("viewBox", "0 0 800 600");
    svg.setAttribute("preserveAspectRatio", "xMidYMid slice"); svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(NS, "path");
    path.setAttribute("class", "yj-spray yj-draw"); path.setAttribute("pathLength", "1");
    path.setAttribute("d", "M" + pts.map(p => p.join(" ")).join(" L") + " Z");
    path.style.strokeWidth = sw; path.style.animationDelay = delay + "s";
    svg.append(path);
    if (flecks) pts.forEach((p, i) => {
      const c = document.createElementNS(NS, "circle");
      c.setAttribute("class", "yj-fleck"); c.setAttribute("cx", p[0]); c.setAttribute("cy", p[1]); c.setAttribute("r", sw * 1.3);
      c.style.animationDelay = (delay + .45 + i * .04) + "s"; svg.append(c);
    });
    return svg;
  }

  /* 구역 번호: 종류 글자 + 넓이 (A 주차 · B 땅 · C 무인판매 · D 창고) */
  function zone(f) {
    const letter = f.type === "나대지" ? "B" : ({ 주차: "A", 촬영: "B", 무인판매: "C", "물품 보관": "D" })[f.purpose] || "E";
    return f.area ? letter + "-" + Math.round(f.area) : letter;
  }

  /* 한 줄 상태: '오늘 18시부터 비어요' */
  const DAYS = ["일", "월", "화", "수", "목", "금", "토"];
  function status(f, now = new Date()) {
    const d = now.getDay(), weekday = d >= 1 && d <= 5, weekend = !weekday;
    const hour = f.start ? Number(f.start.slice(0, 2)) : null;
    const openToday = f.time === "상시" || (f.time === "평일" && weekday) || (f.time === "주말" && weekend);
    if (f.time === "협의") return "비는 때는 문의해서 정해요";
    if (hour !== null) {
      if (openToday) return now.getHours() >= hour ? "지금 비어 있어요" : "오늘 " + hour + "시부터 비어요";
      return (f.time === "평일" ? "월요일 " : "토요일 ") + hour + "시부터 비어요";
    }
    if (openToday) return f.time === "상시" ? "지금 비어 있어요" : "오늘 하루 비어요";
    return f.time === "평일" ? "월요일부터 비어요" : "이번 주말 비어요";
  }

  /* 이번 주 비는 날: 오늘부터 7일 */
  function week(f, now = new Date()) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Array.from({ length: 7 }, (_, i) => {
      const day = new Date(start); day.setDate(start.getDate() + i);
      const w = day.getDay(), open = f.time === "상시" || (f.time === "평일" && w >= 1 && w <= 5) || (f.time === "주말" && (w === 0 || w === 6));
      return { label: DAYS[w], date: day.getDate(), open, past: false, today: i === 0 };
    });
  }

  /* 소리(기본 꺼짐)·진동 */
  let ac = null, soundOn = false;
  try { soundOn = sessionStorage.getItem("yj-sound") === "on"; } catch {}
  const actx = () => ac || (ac = new (window.AudioContext || window.webkitAudioContext)());
  function noise(dur, freq, q, gain) {
    const a = actx(), n = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const s = a.createBufferSource(); s.buffer = n;
    const f = a.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = freq; f.Q.value = q;
    const g = a.createGain(), t = a.currentTime;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    s.connect(f).connect(g).connect(a.destination); s.start();
  }
  function tone(f0, f1, dur, gain) {
    const a = actx(), o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
    o.connect(g).connect(a.destination); o.start(); o.stop(t + dur);
  }
  const SFX = {
    spray() { noise(.22, 5200, .7, .18); },
    rattle() { [0, 70, 140].forEach(ms => setTimeout(() => tone(2400, 1800, .035, .08), ms)); },
    stamp() { tone(140, 60, .14, .35); noise(.06, 900, 1, .12); },
    tick() { tone(1600, 1500, .02, .05); }
  };
  const HAP = { spray: [12], rattle: [8, 40, 8, 40, 8], stamp: [22], tick: [4] };
  function fx(name) {
    if (!soundOn) return;
    try { SFX[name] && SFX[name](); } catch {}
    try { navigator.vibrate && HAP[name] && navigator.vibrate(HAP[name]); } catch {}
  }

  window.YJ = { mark, photoKey, zone, status, week, fx, POLY };

  function soundButton() {
    const b = document.createElement("button");
    b.type = "button"; b.className = "yj-sound";
    const sync = () => { b.setAttribute("aria-pressed", String(soundOn)); b.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M1 4h3l3-3v10L4 8H1z" fill="currentColor"/></svg><span>' + (soundOn ? "소리 켜짐" : "소리 꺼짐") + "</span>"; };
    sync();
    b.addEventListener("click", () => { soundOn = !soundOn; try { sessionStorage.setItem("yj-sound", soundOn ? "on" : "off"); } catch {} sync(); if (soundOn) fx("rattle"); });
    return b;
  }

  /* 목록 카드·지도 미리보기 꾸미기: 흑백 사진 + 핑크 윤곽 + 구역 번호 + 한 줄 상태 */
  function spaceById(id) {
    const all = [...((window.Yogi && Yogi.listings && Yogi.listings()) || []), ...(window.YogiSpaces || [])];
    return all.find(f => f.id === id);
  }
  function decoratePhoto(box, f, sw) {
    if (!box || box.querySelector(".yj-mk")) return;
    const img = box.querySelector("img"); if (!img) return;
    const key = photoKey(img.getAttribute("src"));
    box.classList.add("yj-photo");
    box.append(mark(key || "auto", { sw, flecks: !!key }));
    const z = document.createElement("span"); z.className = "yj-zone"; z.textContent = zone(f); box.append(z);
  }
  function statusLine(f) {
    const p = document.createElement("p"); p.className = "yj-status";
    p.innerHTML = '<i aria-hidden="true"></i>'; p.append(status(f)); return p;
  }
  function decorateCard(card) {
    if (card.dataset.yj) return;
    const f = spaceById(card.dataset.id); if (!f) return;
    card.dataset.yj = "1";
    decoratePhoto(card.querySelector(".card-photo"), f, 11);
    const title = card.querySelector(".card-title");
    if (title) title.after(statusLine(f));
  }
  function decoratePreview(pv) {
    const id = pv.dataset.id; if (!id || pv.dataset.yj === id) return;
    const f = spaceById(id); if (!f) return;
    pv.dataset.yj = id;
    decoratePhoto(pv.querySelector(".preview-photo"), f, 11);
    const h = pv.querySelector(".preview-body h3");
    if (h && !pv.querySelector(".yj-status")) h.after(statusLine(f));
  }
  function scan() {
    document.querySelectorAll("#cards .space-card").forEach(decorateCard);
    const pv = document.getElementById("mapPreview"); if (pv) decoratePreview(pv);
  }

  /* 상호작용 소리 연결 (이벤트 위임, 기존 핸들러와 별개) */
  function wireSounds() {
    document.addEventListener("click", e => {
      const t = e.target.closest("button,a"); if (!t) return;
      if (t.matches("[data-favorite]")) { t.classList.remove("yj-stamped"); void t.offsetWidth; t.classList.add("yj-stamped"); fx("stamp"); }
      else if (t.matches(".yj-ask,.btn.primary,.solid,#regNext")) fx("spray");
      else if (t.matches("[aria-pressed],.yj-pick")) fx("tick");
    }, true);
  }

  /* 데스크톱 커서: 핑크 노즐 + 옅은 분사 자국 (움직임 줄이기면 끔) */
  function cursor() {
    if (RM || !matchMedia("(pointer:fine)").matches) return;
    const c = document.createElement("div"); c.className = "yj-cursor"; c.setAttribute("aria-hidden", "true"); c.hidden = true;
    document.body.append(c); document.documentElement.classList.add("yj-has-cursor");
    const cv = document.createElement("canvas"); cv.className = "yj-trail"; cv.setAttribute("aria-hidden", "true");
    document.body.append(cv); const g = cv.getContext("2d");
    const fit = () => { cv.width = innerWidth; cv.height = innerHeight; }; fit(); addEventListener("resize", fit);
    let dots = [], running = false;
    function loop() {
      g.clearRect(0, 0, cv.width, cv.height); dots = dots.filter(d => (d.a -= .018) > 0);
      dots.forEach(d => { g.fillStyle = `rgba(255,45,135,${d.a})`; g.beginPath(); g.arc(d.x, d.y, d.r, 0, 7); g.fill(); });
      if (dots.length) requestAnimationFrame(loop); else { running = false; g.clearRect(0, 0, cv.width, cv.height); }
    }
    addEventListener("pointermove", e => {
      if (e.pointerType !== "mouse") return;
      c.style.transform = `translate(${e.clientX}px,${e.clientY}px)`;
      const overMap = e.target.closest && e.target.closest("#liveMap,#r6RoadCanvas");
      // Hide the ring over the map and whenever a detail/dialog is open (a top-layer dialog would cover it).
      c.hidden = !!overMap || !!document.querySelector("dialog[open]") || document.body.classList.contains("detail-open");
      const hot = !overMap && e.target.closest && e.target.closest("a,button,.space-card,summary,label,select,[data-hot]");
      c.classList.toggle("hot", !!hot);
      if (hot) { for (let i = 0; i < 3; i++) dots.push({ x: e.clientX + (Math.random() - .5) * 18, y: e.clientY + (Math.random() - .5) * 18, r: Math.random() * 1.8 + .4, a: .55 }); if (!running) { running = true; requestAnimationFrame(loop); } }
    }, { passive: true });
    document.addEventListener("mouseleave", () => { c.hidden = true; });
  }


  /* 등록 1단계: 한 화면 한 질문 + 큰 선택 카드 (host.js 흐름은 그대로, 이용 목적 칸만 미리 채움) */
  function hostAsk() {
    const ask = document.getElementById("yjAsk"), form = document.getElementById("regForm"), step1 = document.getElementById("step1"), purpose = document.getElementById("regPurpose"), again = document.getElementById("yjAskAgain");
    if (!ask || !form || !step1 || !purpose) return;
    let chosen = false;
    function sync() {
      const show = !step1.hidden && !purpose.value && !chosen;
      ask.hidden = !show; form.classList.toggle("yj-asking", show);
      again.hidden = show || step1.hidden || !purpose.value;
      if (!again.hidden) again.innerHTML = '<span class="yj-zone">' + ({ 주차: "A", 촬영: "B", 무인판매: "C", "물품 보관": "D" })[purpose.value] + "</span> " + purpose.value + " 자리 · <u>바꾸기</u>";
      ask.querySelectorAll(".yj-pick").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.pick === purpose.value)));
    }
    ask.addEventListener("click", e => {
      const b = e.target.closest(".yj-pick"); if (!b) return;
      purpose.value = b.dataset.pick; purpose.dispatchEvent(new Event("change", { bubbles: true }));
      chosen = true; sync(); fx("tick");
      requestAnimationFrame(() => document.getElementById("photo")?.closest("label")?.focus?.());
    });
    again.addEventListener("click", () => { chosen = false; purpose.value = ""; purpose.dispatchEvent(new Event("change", { bubbles: true })); sync(); ask.querySelector(".yj-pick")?.focus(); });
    form.addEventListener("reset", () => { chosen = false; setTimeout(sync); });
    new MutationObserver(() => setTimeout(sync)).observe(step1, { attributes: true, attributeFilter: ["hidden"] });
    purpose.addEventListener("change", () => setTimeout(sync));
    document.getElementById("cancelEdit")?.addEventListener("click", () => setTimeout(sync));
    setTimeout(sync, 0);
    /* 올린 사진에 빈자리 자동 제안 윤곽 (선택 사항, 저장 데이터엔 안 들어감) */
    const pv = document.getElementById("photoPreview");
    if (pv) {
      const box = pv.closest("label");
      const put = () => {
        box.querySelector(".yj-mk")?.remove(); box.querySelector(".yj-auto-note")?.remove();
        if (pv.hidden || !pv.getAttribute("src")) return;
        box.classList.add("yj-photo-host");
        box.append(mark(photoKey(pv.getAttribute("src")) || "auto", { sw: 7, flecks: true }));
        const n = document.createElement("span"); n.className = "yj-auto-note"; n.textContent = "빈자리를 자동으로 칠해 봤어요 · 표시는 선택이에요"; box.append(n);
      };
      new MutationObserver(put).observe(pv, { attributes: true, attributeFilter: ["src", "hidden"] });
    }
  }

  function init() {
    if (!document.getElementById("yjRough")) document.body.insertAdjacentHTML("afterbegin", '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="yjRough" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="7"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter></svg>');
    document.querySelectorAll("[data-yj-sound]").forEach(slot => slot.replaceWith(soundButton()));
    wireSounds(); cursor(); scan(); hostAsk();
    const root = document.getElementById("cards"), pv = document.getElementById("mapPreview");
    if (root || pv) {
      const mo = new MutationObserver(scan);
      if (root) mo.observe(root, { childList: true });
      if (pv) mo.observe(pv, { childList: true, attributes: true, attributeFilter: ["data-id"] });
    }
    /* 다시 칠하기 */
    document.addEventListener("click", e => {
      const box = e.target.closest("[data-respray]"); if (!box || e.target.closest("a,button")) return;
      box.querySelectorAll(".yj-draw").forEach(p => { p.style.animation = "none"; void p.getBoundingClientRect(); p.style.animation = ""; });
      fx("spray");
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
