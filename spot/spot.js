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
    /* 12/20: 형태 기준 (A 주차장 · B 대지 · C 상가 · D 창고 · E 주택·사무실·기타). 예전 데이터는 type에서 형태를 읽음 */
    const fm = window.Yogi && Yogi.form ? Yogi.form(f) : ({ 나대지: "대지", 상가: "상가", "공장·창고": "창고" })[f.type];
    /* 12/20(B담당): 글자(A~E)·넓이 대신 한글 짧은 표기 + 건물 안 위치 번호 → '주차-3', 번호 없으면 '주차' */
    const name = ({ 주차장: "주차", 대지: "땅", 상가: "상가", 창고: "창고", 주택: "주택", 사무실: "사무실" })[fm] || "기타";
    const no = (String(f.spot || "").match(/\d+/g) || []).pop();
    return no ? name + "-" + no : name;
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


  /* ───── 직접 그린 빈자리 표시(outline): 도형 목록 [{kind, closed, pts:[[x,y]…]}] (사진 기준 0~1) ─────
     kind: rect·ellipse(두 모서리) / line·arrow(두 끝점) / poly(점 잇기, closed면 면) — 최대 10개, 점 합계 200개 */
  const STD = ["주차", "물품 보관", "무인판매", "촬영"];
  const KINDS = ["rect", "ellipse", "line", "arrow", "poly", "dim"];
  const okPt = p => Array.isArray(p) && p.length === 2 && p.every(n => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= 1);
  function okOutline(o) {
    if (!Array.isArray(o) || !o.length || o.length > 10) return false;
    let total = 0;
    for (const s of o) {
      if (!s || typeof s !== "object" || !KINDS.includes(s.kind) || typeof s.closed !== "boolean" || !Array.isArray(s.pts)) return false;
      if (s.label !== undefined && (typeof s.label !== "string" || s.label.length > 12)) return false;
      const n = s.pts.length; total += n;
      if (s.kind === "poly" ? n < 2 || n > 200 : n !== 2) return false;
      if (!s.pts.every(okPt)) return false;
    }
    return total <= 200;
  }
  const f1 = n => (Math.round(n * 10) / 10).toString();
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /* 도형 → SVG 조각 (숫자만 들어가므로 문자열 조립 안전) */
  function shapesMarkup(shapes, W, H, sw, cls) {
    let out = "";
    const stroke = (tag, attrs) => "<" + tag + ' class="' + cls + '" pathLength="1" ' + attrs + ' style="stroke-width:' + f1(sw) + '"/>';
    const fill = (tag, attrs) => "<" + tag + ' class="yj-shape-fill" ' + attrs + "/>";
    for (const s of shapes) {
      const P = s.pts.map(([x, y]) => [x * W, y * H]);
      if (s.kind === "rect" || s.kind === "ellipse") {
        const x0 = Math.min(P[0][0], P[1][0]), y0 = Math.min(P[0][1], P[1][1]), w = Math.abs(P[1][0] - P[0][0]), h = Math.abs(P[1][1] - P[0][1]);
        const a = s.kind === "rect" ? 'x="' + f1(x0) + '" y="' + f1(y0) + '" width="' + f1(w) + '" height="' + f1(h) + '"'
          : 'cx="' + f1(x0 + w / 2) + '" cy="' + f1(y0 + h / 2) + '" rx="' + f1(w / 2) + '" ry="' + f1(h / 2) + '"';
        const tag = s.kind === "rect" ? "rect" : "ellipse";
        out += fill(tag, a) + stroke(tag, a);
      } else if (s.kind === "dim") {
        /* 길이 표시: 양쪽 화살표 + 가운데 길이 칸 */
        const [a, b] = P, ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = Math.max(sw * 3, 18);
        const head = (q, t) => [[q[0] + L * Math.cos(t - .5), q[1] + L * Math.sin(t - .5)], q, [q[0] + L * Math.cos(t + .5), q[1] + L * Math.sin(t + .5)]];
        out += '<line class="yj-dim" x1="' + f1(a[0]) + '" y1="' + f1(a[1]) + '" x2="' + f1(b[0]) + '" y2="' + f1(b[1]) + '" style="stroke-width:' + f1(sw * .7) + '"/>';
        for (const h of [head(a, ang), head(b, ang + Math.PI)]) out += '<polyline class="yj-dim" points="' + h.map(q => f1(q[0]) + "," + f1(q[1])).join(" ") + '" style="stroke-width:' + f1(sw * .7) + '"/>';
        const t = esc(s.label || ""), fs = Math.max(sw * 3.2, 22), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, bw = Math.max(fs * 2.2, fs * .62 * [...(t || "길이?")].length + fs * .9), bh = fs * 1.5;
        out += '<rect class="yj-dim-box" x="' + f1(mx - bw / 2) + '" y="' + f1(my - bh / 2) + '" width="' + f1(bw) + '" height="' + f1(bh) + '" rx="' + f1(bh * .3) + '"/>';
        out += '<text class="yj-dim-txt' + (t ? "" : " empty") + '" x="' + f1(mx) + '" y="' + f1(my) + '" font-size="' + f1(fs) + '" text-anchor="middle" dominant-baseline="central">' + (t || "길이?") + "</text>";
      } else if (s.kind === "line" || s.kind === "arrow") {
        const [a, b] = P;
        out += stroke("line", 'x1="' + f1(a[0]) + '" y1="' + f1(a[1]) + '" x2="' + f1(b[0]) + '" y2="' + f1(b[1]) + '"');
        if (s.kind === "arrow") {
          const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = Math.max(sw * 4, 26);
          const w1 = [b[0] - L * Math.cos(ang - .45), b[1] - L * Math.sin(ang - .45)], w2 = [b[0] - L * Math.cos(ang + .45), b[1] - L * Math.sin(ang + .45)];
          out += stroke("polyline", 'points="' + [w1, b, w2].map(p => f1(p[0]) + "," + f1(p[1])).join(" ") + '"');
        }
      } else {
        const pts = 'points="' + P.map(p => f1(p[0]) + "," + f1(p[1])).join(" ") + '"';
        if (s.closed && P.length >= 3) {
          out += fill("polygon", pts) + stroke("polygon", pts);
          if (s.label) { /* 면 넓이 칸 */
            const t = esc(s.label), fs = Math.max(sw * 3.2, 22), cx = P.reduce((n, q) => n + q[0], 0) / P.length, cy = P.reduce((n, q) => n + q[1], 0) / P.length, bw = fs * .62 * [...t].length + fs * .9, bh = fs * 1.5;
            out += '<rect class="yj-dim-box" x="' + f1(cx - bw / 2) + '" y="' + f1(cy - bh / 2) + '" width="' + f1(bw) + '" height="' + f1(bh) + '" rx="' + f1(bh * .3) + '"/><text class="yj-dim-txt" x="' + f1(cx) + '" y="' + f1(cy) + '" font-size="' + f1(fs) + '" text-anchor="middle" dominant-baseline="central">' + t + "</text>";
          }
        }
        else out += stroke("polyline", pts);
      }
    }
    return out;
  }
  /* 사진 비율에 맞춘 핑크 스프레이 표시. img 원본 비율을 읽어 cover 자르기와 맞춘다. */
  function outlineMark(shapes, img, { sw = 7 } = {}) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "yj-mk yj-mk-own"); svg.setAttribute("preserveAspectRatio", "xMidYMid slice"); svg.setAttribute("aria-hidden", "true");
    const fit = () => {
      const W = 1000, H = img && img.naturalWidth ? Math.round(W * img.naturalHeight / img.naturalWidth) : 750;
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      svg.innerHTML = shapesMarkup(shapes, W, H, sw * 1.25, "yj-spray yj-draw");
    };
    fit();
    if (img && !(img.complete && img.naturalWidth)) img.addEventListener("load", fit, { once: true });
    return svg;
  }
  /* 저장된 outline이 있을 때만 표시. 없으면 사진만 깨끗하게 (자동 윤곽 없음) */
  function markFor(f, img, { sw = 7 } = {}) {
    return f && okOutline(f.outline) ? outlineMark(f.outline, img, { sw }) : null;
  }

  /* 평 → ㎡ (1평 = 3.3058㎡) */
  const PYEONG = 3.3058;
  function parseArea(v) {
    const t = String(v == null ? "" : v).replace(/,/g, "").trim();
    let m = /^(\d+(?:\.\d+)?)\s*평/.exec(t); if (m) return Math.round(parseFloat(m[1]) * PYEONG * 10) / 10;
    m = /^(\d+(?:\.\d+)?)\s*(?:㎡|m2|m²|제곱미터)?$/i.exec(t); return m ? parseFloat(m[1]) : NaN;
  }
  /* 라벨 속 넓이(㎡): '5평(16.5㎡)' · '12㎡' · '12' */
  function labelArea(l) { const m = /\((\d+(?:\.\d+)?)㎡\)/.exec(String(l || "")); return m ? parseFloat(m[1]) : parseArea(l); }
  function pyeongLabel(n, sqm) { /* 12자 안 */
    for (const t of [n + "평(" + sqm + "㎡)", n + "평(" + Math.round(sqm) + "㎡)"]) if (t.length <= 12) return t;
    return (Math.round(sqm) + "㎡").slice(0, 12);
  }

  /* ───── 빈자리 그리기 편집기 ─────
     도구: 면 그리기(점 잇기) · 길이 · 네모 면 · 점 고치기. 최대 10개.
     결과: Promise<{outline, area}|{skipped:true}|null(닫기)> */
  function drawOutline({ src, outline = null, area = null, presets = [] } = {}) {
    return new Promise(resolve => {
      /* 12/19 대표: 전부 면적 기준 → 꼭짓점을 찍어 면을 만든다. 12/20: 네모는 끌어서도 만든다(휴대폰). */
      const HOVER = matchMedia("(hover:hover)").matches, TAP = HOVER ? "클릭하세요" : "누르세요";
      const TOOLS = [
        ["poly", "면 그리기", '<path d="M4 18 8 6l8 3 4 9z" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2"/><circle cx="4" cy="18" r="2.3"/><circle cx="8" cy="6" r="2.3"/><circle cx="16" cy="9" r="2.3"/><circle cx="20" cy="18" r="2.3"/>'],
        ["dim", "길이", '<path d="M3 12h18M3 12l4-3.5M3 12l4 3.5M21 12l-4-3.5M21 12l-4 3.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>'],
        ["rect", "네모 면", '<rect x="3.5" y="6" width="17" height="12" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2.2"/><circle cx="3.5" cy="6" r="2.3"/><circle cx="20.5" cy="18" r="2.3"/>'],
        ["select", "점 고치기", '<path d="M5 3l14 8-6 1.6L10 19z"/>']
      ];
      const dlg = document.createElement("dialog");
      dlg.className = "yj-draw-dlg"; dlg.setAttribute("aria-labelledby", "yjDrawTitle");
      dlg.innerHTML =
        '<div class="yjd-head"><h2 id="yjDrawTitle">빈자리 직접 그리기 <small>(선택)</small></h2><button type="button" class="yjd-x" data-act="close" aria-label="그리기 닫기">×</button></div>' +
        '<div class="yjd-draw">' +
          '<div class="yjd-tools" role="radiogroup" aria-label="그리기 도구">' +
            TOOLS.map(([k, l, ic]) => '<button type="button" role="radio" data-tool="' + k + '"><svg viewBox="0 0 24 24" aria-hidden="true">' + ic + "</svg><span>" + l + "</span></button>").join("") +
          '</div>' +
          '<p class="yjd-hint" aria-live="polite"></p>' +
          '<div class="yjd-stagewrap"><div class="yjd-stage"><img alt="" draggable="false"><svg class="yjd-svg" aria-hidden="true"></svg></div></div>' +
          '<div class="yjd-poly off"><button type="button" data-act="straight" class="yjd-straight" aria-pressed="false" hidden>반듯하게</button><button type="button" data-act="closepoly">면으로 닫기</button></div>' +
          '<div class="yjd-bar">' +
            '<button type="button" data-act="delete">삭제</button>' +
            '<button type="button" data-act="undo">되돌리기</button>' +
            '<button type="button" data-act="clear">다시 그리기</button>' +
            '<button type="button" data-act="skip" class="yjd-skip">그리지 않고 넘어가기</button>' +
            '<button type="button" data-act="done" class="yjd-done">완료</button>' +
          '</div>' +
        '</div>' +
        '<form class="yjd-area" hidden novalidate>' +
          '<label for="yjdAreaInput">그린 자리 넓이를 적어 주세요 (㎡)</label>' +
          '<div class="yjd-area-row"><input id="yjdAreaInput" type="text" inputmode="decimal" autocomplete="off" maxlength="12" placeholder="예: 12.5 또는 5평"><span>㎡</span></div>' +
          '<p class="yjd-area-note" hidden>적은 넓이 합계예요, 맞게 고쳐 주세요.</p>' +
          '<p class="yjd-area-err" role="alert"></p>' +
          '<div class="yjd-area-presets">' + (presets || []).map(([t, v]) => '<button type="button" data-preset="' + Number(v) + '">' + String(t).replace(/[<>"]/g, "") + ' 약 ' + Number(v) + '㎡</button>').join("") + '</div>' +
          '<p class="yjd-area-tip">주차 한 칸은 보통 약 12㎡(2.5m × 5m)예요. ‘5평’처럼 평으로 적어도 돼요.</p>' +
          '<div class="yjd-area-acts"><button type="button" data-act="areaskip" class="yjd-skip">모르면 건너뛰기</button><button type="submit" class="yjd-done">넓이 넣기</button></div>' +
        '</form>';
      document.body.append(dlg);
      const $q = s => dlg.querySelector(s);
      const stage = $q(".yjd-stage"), img = $q(".yjd-stage img"), svg = $q(".yjd-svg"), hint = $q(".yjd-hint");
      const clone = a => JSON.parse(JSON.stringify(a));
      let shapes = okOutline(outline) ? clone(outline) : [], sel = -1, draft = -1, tool = "select", drag = null, ghost = null, rectA = null, dimA = null, undo = [], W = 1000, H = 750;
      let straight = false, lastTap = { i: -1, t: 0 }, downAt = [0, 0];
      const MAX = 10, MAXPTS = 200, SNAP = 14;
      const totalPts = () => shapes.reduce((n, s) => n + s.pts.length, 0);
      const push = () => { undo.push({ shapes: clone(shapes), sel, draft }); if (undo.length > 40) undo.shift(); };
      const HINT = HOVER ? {
        poly: "꼭짓점을 차례로 클릭하세요. 첫 점을 다시 누르거나 ‘면으로 닫기’를 누르면 면이 돼요. Shift를 누르면 반듯한 선.",
        rect: "한쪽 모서리를 클릭하고 맞은편 모서리를 클릭하거나, 끌어서 만드세요. Shift를 누르면 정사각형.",
        dim: "길이를 잴 시작점과 끝점을 클릭하세요. 길이 칸이 바로 열려요. Shift를 누르면 반듯한 선.",
        select: "면을 눌러 고르고 꼭짓점이나 면을 끌어 고쳐요. 숫자 칸을 누르면 넓이·길이를 고칠 수 있어요."
      } : {
        poly: "꼭짓점을 차례로 누르세요. 첫 점을 다시 누르면 면이 돼요. 아래 ‘반듯하게’를 켜면 반듯한 선.",
        rect: "한쪽 모서리를 누르고 맞은편 모서리를 누르거나, 손가락으로 끌어 만드세요.",
        dim: "길이를 잴 시작점과 끝점을 누르세요. 길이 칸이 바로 열려요.",
        select: "면을 눌러 고르고 꼭짓점이나 면을 끌어 고쳐요. 숫자 칸을 누르면 넓이·길이를 고칠 수 있어요."
      };
      const clamp = v => Math.min(1, Math.max(0, v));
      function say(t) { hint.textContent = t; }
      function finishDraft() {
        if (draft < 0) return;
        const d = shapes[draft];
        if (d.pts.length < 3) { shapes.splice(draft, 1); sel = -1; } else { d.closed = true; delete d._autoClose; sel = draft; }
        draft = -1;
      }
      function setTool(t) {
        if (draft >= 0 && t !== "poly") finishDraft(); if (rectA && t !== "rect") { shapes.pop(); rectA = null; } if (dimA && t !== "dim") { shapes.pop(); dimA = null; } ghost = null;
        tool = t; stage.dataset.tool = t;
        dlg.querySelectorAll("[data-tool]").forEach(b => { const on = b.dataset.tool === t; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; });
        say(HINT[t]); render();
      }
      function layout() {
        const wrap = $q(".yjd-stagewrap"), mw = wrap.clientWidth, mh = Math.max(160, wrap.clientHeight);
        const r = W / H; let w = mw, h = mw / r; if (h > mh) { h = mh; w = mh * r; }
        stage.style.width = Math.floor(w) + "px"; stage.style.height = Math.floor(h) + "px"; render();
      }
      const k = () => stage.clientWidth ? 1000 / stage.clientWidth : 1;
      const VH = () => 1000 * H / W;
      /* 도형의 손잡이(꼭짓점) 위치 (0~1) */
      function handles(s) {
        if (!s) return [];
        if (s.kind === "rect" || s.kind === "ellipse") { const [a, b] = s.pts; return [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]]; }
        return s.pts;
      }
      function render() {
        const vh = VH(), kk = k();
        svg.setAttribute("viewBox", "0 0 1000 " + f1(vh));
        let html = shapesMarkup(shapes, 1000, vh, 5 * kk, "yjd-line");
        const cur = shapes[draft >= 0 ? draft : sel];
        if (cur) {
          if (cur.kind === "rect" || cur.kind === "ellipse") {
            const [a, b] = cur.pts; html += '<rect class="yjd-selbox" x="' + f1(Math.min(a[0], b[0]) * 1000) + '" y="' + f1(Math.min(a[1], b[1]) * vh) + '" width="' + f1(Math.abs(b[0] - a[0]) * 1000) + '" height="' + f1(Math.abs(b[1] - a[1]) * vh) + '" style="stroke-width:' + f1(2 * kk) + ";stroke-dasharray:" + f1(6 * kk) + " " + f1(5 * kk) + '"/>';
          }
          handles(cur).forEach(([x, y], i) => {
            const first = draft >= 0 && i === 0 && cur.pts.length >= 3;
            html += '<circle class="yjd-h' + (first ? " first" : "") + '" cx="' + f1(x * 1000) + '" cy="' + f1(y * vh) + '" r="' + f1((first ? 13 : 10) * kk) + '" style="stroke-width:' + f1(3 * kk) + '"/>';
          });
        }
        if (draft >= 0 && ghost && shapes[draft].pts.length) {
          const P = shapes[draft].pts, a = P[P.length - 1], st = 'style="stroke-width:' + f1(3 * kk) + ";stroke-dasharray:" + f1(8 * kk) + " " + f1(6 * kk) + '"';
          html += '<line class="yjd-ghost" x1="' + f1(a[0] * 1000) + '" y1="' + f1(a[1] * vh) + '" x2="' + f1(ghost[0] * 1000) + '" y2="' + f1(ghost[1] * vh) + '" ' + st + '/>';
          if (P.length >= 2) html += '<line class="yjd-ghost back" x1="' + f1(ghost[0] * 1000) + '" y1="' + f1(ghost[1] * vh) + '" x2="' + f1(P[0][0] * 1000) + '" y2="' + f1(P[0][1] * vh) + '" ' + st + ' opacity=".45"/>';
          html += '<circle class="yjd-h" cx="' + f1(ghost[0] * 1000) + '" cy="' + f1(ghost[1] * vh) + '" r="' + f1(7 * kk) + '" style="stroke-width:' + f1(2 * kk) + '" opacity=".8"/>';
        }
        svg.innerHTML = html; placeLabel();
        const d = shapes[draft], cp = $q('[data-act="closepoly"]');
        $q(".yjd-poly").classList.toggle("off", !d); /* 자리는 늘 차지 → 그리는 중 사진이 밀리지 않음 */
        cp.setAttribute("aria-hidden", String(!d)); cp.tabIndex = d ? 0 : -1;
        if (d) cp.disabled = d.pts.length < 3;
        $q('[data-act="delete"]').disabled = sel < 0 && draft < 0;
        $q('[data-act="undo"]').disabled = !undo.length;
        $q('[data-act="clear"]').disabled = !shapes.length;
        $q('[data-act="done"]').disabled = !shapes.some((s, i) => i === draft ? s.pts.length >= 3 : s.pts.length >= 2) || !!rectA || !!dimA;
      }
      const norm = e => { const r = stage.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)]; };
      const px = p => { const r = stage.getBoundingClientRect(); return [p[0] * r.width, p[1] * r.height]; };
      const dist = (a, b) => { const A = px(a), B = px(b); return Math.hypot(A[0] - B[0], A[1] - B[1]); };
      /* 12/19 대표: 엑셀처럼 Shift(휴대폰은 ‘반듯하게’) — 선은 0°/45°/90°로, 네모는 정사각형으로 (화면 픽셀 기준) */
      function snapLine(a, p) {
        const r = stage.getBoundingClientRect(), dx = (p[0] - a[0]) * r.width, dy = (p[1] - a[1]) * r.height, L = Math.hypot(dx, dy);
        const ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
        return [clamp(a[0] + L * Math.cos(ang) / r.width), clamp(a[1] + L * Math.sin(ang) / r.height)];
      }
      function snapSquare(a, p) {
        const r = stage.getBoundingClientRect(), dx = (p[0] - a[0]) * r.width, dy = (p[1] - a[1]) * r.height, L = Math.max(Math.abs(dx), Math.abs(dy));
        return [clamp(a[0] + Math.sign(dx || 1) * L / r.width), clamp(a[1] + Math.sign(dy || 1) * L / r.height)];
      }
      /* 다른 도형의 꼭짓점 14px 안이면 그 점에 착 붙인다 (skip: 지금 만드는 도형) */
      function vsnap(p, skip) {
        let best = null, bd = SNAP;
        shapes.forEach((s, si) => { if (si !== skip) handles(s).forEach(h => { const d = dist(p, h); if (d < bd) { bd = d; best = h; } }); });
        return best ? [best[0], best[1]] : null;
      }
      /* 점 놓기: 꼭짓점 붙이기 → 없으면 반듯하게(Shift) */
      function place(a, p, shift, skip, square) {
        const v = vsnap(p, skip); if (v) return v;
        return shift && a ? (square ? snapSquare(a, p) : snapLine(a, p)) : p;
      }
      const setRect = (s, a, b) => { s.pts = [a, [b[0], a[1]], b, [a[0], b[1]]]; };
      let hoverRaw = null;
      function applyHover(shift) {
        if (!hoverRaw) return;
        const last = shapes.length - 1;
        if (draft >= 0) { const P = shapes[draft].pts; ghost = place(P[P.length - 1], hoverRaw, shift, draft); render(); }
        else if (rectA) { setRect(shapes[last], rectA, place(rectA, hoverRaw, shift, last, true)); render(); }
        else if (dimA) { shapes[last].pts[1] = place(dimA, hoverRaw, shift, last); render(); }
      }
      /* 숫자 칸: 화살표 가운데·면 가운데에 입력칸이 뜨고, 점을 옮기면 따라온다 */
      let labelBox = null;
      function placeLabel() {
        if (!labelBox) return; const s = shapes[labelBox.idx]; if (!s) { closeLabel(false); return; }
        const c = s.kind === "dim" ? [(s.pts[0][0] + s.pts[1][0]) / 2, (s.pts[0][1] + s.pts[1][1]) / 2] : centroid(s.pts), m = px(c);
        labelBox.el.style.left = m[0] + "px"; labelBox.el.style.top = m[1] + "px";
      }
      function closeLabel(save) {
        if (!labelBox) return; const { el, idx } = labelBox; labelBox = null;
        if (save && shapes[idx]) {
          const isDim = shapes[idx].kind === "dim";
          let v = el.value.replace(/[<>&"']/g, "").trim();
          const pm = !isDim && /^(\d+(?:\.\d+)?)\s*평/.exec(v);
          if (pm) { const n = parseFloat(pm[1]); v = n > 0 ? pyeongLabel(String(n), Math.round(n * PYEONG * 10) / 10) : ""; }
          else if (/^\d+(\.\d+)?$/.test(v)) v = v.slice(0, 10) + (isDim ? "m" : "㎡");
          else v = v.slice(0, 12);
          if (v) shapes[idx].label = v; else delete shapes[idx].label;
        }
        el.remove(); render();
      }
      function editLabel(idx) {
        closeLabel(true);
        const isDim = shapes[idx] && shapes[idx].kind === "dim";
        const el = document.createElement("input"); el.className = "yjd-dim-input"; el.maxLength = 12; el.placeholder = isDim ? "예: 5m" : "예: 12㎡·5평"; el.setAttribute("aria-label", isDim ? "길이 적기 (예: 5m)" : "넓이 적기 (예: 12㎡ 또는 5평)");
        el.value = (shapes[idx] && shapes[idx].label) || ""; stage.append(el); labelBox = { el, idx }; placeLabel();
        el.addEventListener("keydown", e => { e.stopPropagation(); if (e.key === "Enter") { e.preventDefault(); closeLabel(true); say(isDim ? "길이를 적었어요. 끝점은 ‘점 고치기’로 옮길 수 있어요." : "넓이를 적었어요. 더 그리거나 ‘완료’를 눌러 주세요."); } if (e.key === "Escape") { e.preventDefault(); closeLabel(true); } });
        el.addEventListener("pointerdown", e => e.stopPropagation());
        el.addEventListener("blur", () => closeLabel(true));
        el.focus(); setTimeout(() => el.focus(), 60); /* 클릭 직후 바로 타자 쳐도 들어가게 */ say(isDim ? "길이를 적고 Enter를 누르세요. (예: 5m, 2.5m)" : "이 면의 넓이를 적고 Enter를 누르세요. (예: 12㎡, 5평) 모르면 그냥 넘어가도 돼요.");
      }
      function centroid(P) { let x = 0, y = 0; P.forEach(q => { x += q[0]; y += q[1]; }); return [x / P.length, y / P.length]; }
      /* 숫자 칸(라벨 상자)을 눌렀나 — shapesMarkup과 같은 크기 계산 */
      function labelHit(s, p) {
        if (!s || (s.kind !== "dim" && !(s.closed && s.label))) return false;
        const kk = k(), fs = Math.max(5 * kk * 3.2, 22), n = [...esc(s.label || "길이?")].length;
        const bw = s.kind === "dim" ? Math.max(fs * 2.2, fs * .62 * n + fs * .9) : fs * .62 * n + fs * .9, bh = fs * 1.5;
        const c = s.kind === "dim" ? [(s.pts[0][0] + s.pts[1][0]) / 2, (s.pts[0][1] + s.pts[1][1]) / 2] : centroid(s.pts), A = px(c), B = px(p);
        return Math.abs(A[0] - B[0]) <= bw / 2 / kk + 6 && Math.abs(A[1] - B[1]) <= bh / 2 / kk + 6;
      }
      function segDist(p, a, b) {
        const P = px(p), A = px(a), B = px(b), dx = B[0] - A[0], dy = B[1] - A[1], L = dx * dx + dy * dy;
        const t = L ? Math.max(0, Math.min(1, ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / L)) : 0;
        return Math.hypot(P[0] - A[0] - t * dx, P[1] - A[1] - t * dy);
      }
      function hitShape(p) {
        for (let i = shapes.length - 1; i >= 0; i--) {
          const s = shapes[i], P = s.pts;
          if (s.kind === "rect" || s.kind === "ellipse") {
            const x0 = Math.min(P[0][0], P[1][0]), x1 = Math.max(P[0][0], P[1][0]), y0 = Math.min(P[0][1], P[1][1]), y1 = Math.max(P[0][1], P[1][1]);
            const r = stage.getBoundingClientRect(), padX = 10 / r.width, padY = 10 / r.height;
            if (s.kind === "rect" ? p[0] >= x0 - padX && p[0] <= x1 + padX && p[1] >= y0 - padY && p[1] <= y1 + padY
              : (((p[0] - (x0 + x1) / 2) / ((x1 - x0) / 2 + padX)) ** 2 + ((p[1] - (y0 + y1) / 2) / ((y1 - y0) / 2 + padY)) ** 2) <= 1) return i;
          } else {
            if (labelHit(s, p)) return i;
            for (let j = 0; j + 1 < P.length; j++) if (segDist(p, P[j], P[j + 1]) < 16) return i;
            if (s.kind === "poly" && s.closed && P.length >= 3) {
              if (segDist(p, P[P.length - 1], P[0]) < 16) return i;
              let inside = false; for (let a = 0, b = P.length - 1; a < P.length; b = a++) if ((P[a][1] > p[1]) !== (P[b][1] > p[1]) && p[0] < (P[b][0] - P[a][0]) * (p[1] - P[a][1]) / (P[b][1] - P[a][1]) + P[a][0]) inside = !inside;
              if (inside) return i;
            }
          }
        }
        return -1;
      }
      function hitHandle(p) {
        const s = shapes[draft >= 0 ? draft : sel]; if (!s) return -1;
        let best = -1, bd = 24; handles(s).forEach((h, i) => { const d = dist(p, h); if (d < bd) { bd = d; best = i; } });
        return best;
      }
      function moveHandle(s, i, p) {
        if (s.kind === "rect" || s.kind === "ellipse") {
          const [a, b] = s.pts;
          if (i === 0) { a[0] = p[0]; a[1] = p[1]; } else if (i === 1) { b[0] = p[0]; a[1] = p[1]; } else if (i === 2) { b[0] = p[0]; b[1] = p[1]; } else { a[0] = p[0]; b[1] = p[1]; }
        } else s.pts[i] = p;
      }
      function finishRect() {
        const s = shapes[shapes.length - 1]; rectA = null;
        if (dist(s.pts[0], s.pts[2]) < 12) { shapes.pop(); undo.pop(); sel = -1; say(HINT.rect); render(); return; }
        sel = shapes.length - 1; fx("tick"); render(); editLabel(sel);
      }
      function finishDim() {
        const s = shapes[shapes.length - 1]; dimA = null;
        if (dist(s.pts[0], s.pts[1]) < 12) { shapes.pop(); undo.pop(); sel = -1; say(HINT.dim); render(); return; }
        sel = shapes.length - 1; fx("tick"); render(); editLabel(sel);
      }
      stage.addEventListener("pointerdown", e => {
        if (e.button > 0) return;
        e.preventDefault(); stage.setPointerCapture(e.pointerId); downAt = [e.clientX, e.clientY];
        const p = norm(e), sh = e.shiftKey || straight, cur = draft >= 0 ? draft : sel, last = shapes.length - 1;
        /* 12/20: 길이·네모·새 면을 그릴 땐 기존 도형 손잡이를 잡지 않는다 — 대신 꼭짓점에 착 붙는다 */
        const h = tool === "select" || (tool === "poly" && draft >= 0) ? hitHandle(p) : -1;
        if (draft >= 0 && h === 0 && shapes[draft].pts.length >= 3) { push(); const di = draft; shapes[draft].closed = true; finishDraft(); drag = { kind: "noop" }; ghost = null; render(); fx("tick"); editLabel(di); return; }
        if (h >= 0) { push(); drag = { kind: "handle", s: cur, i: h, moved: false }; return; }
        if (tool === "poly") {
          if (draft < 0) {
            if (shapes.length >= MAX) { say("도형은 10개까지 그릴 수 있어요."); drag = { kind: "noop" }; return; }
            push(); shapes.push({ kind: "poly", closed: false, pts: [place(null, p, false, -1)] }); draft = shapes.length - 1; sel = -1;
            drag = { kind: "noop" }; ghost = null; render(); fx("tick"); return;
          }
          if (totalPts() >= MAXPTS) { say("점은 모두 200개까지 찍을 수 있어요."); drag = { kind: "noop" }; return; }
          /* 누르는 동안 가상선이 따라오고, 손을 떼는 곳에 점이 찍힌다 */
          const P = shapes[draft].pts; ghost = place(P[P.length - 1], p, sh, draft); drag = { kind: "place" }; render(); return;
        }
        if (tool === "select") {
          const i = hitShape(p), now = performance.now(), canLabel = i >= 0 && (shapes[i].kind === "dim" || shapes[i].closed);
          /* 12/20: e.detail이 Chrome에서 0이라 직접 잰다 — 같은 도형 350ms 안 두 번, 또는 고른 도형의 숫자 칸 한 번 */
          const twice = canLabel && lastTap.i === i && now - lastTap.t < 350, onBox = canLabel && sel === i && labelHit(shapes[i], p);
          lastTap = { i, t: twice ? 0 : now }; sel = i;
          if (twice || onBox) { drag = { kind: "noop" }; render(); editLabel(i); return; }
          if (i >= 0) { push(); drag = { kind: "move", s: i, from: p, orig: clone(shapes[i].pts), moved: false }; } else drag = { kind: "noop" };
          render(); return;
        }
        if (tool === "dim") {
          if (!dimA) {
            if (shapes.length >= MAX) { say("도형은 10개까지 그릴 수 있어요."); drag = { kind: "noop" }; return; }
            push(); dimA = place(null, p, false, -1); shapes.push({ kind: "dim", closed: false, pts: [dimA, dimA.slice()] }); sel = shapes.length - 1;
            drag = { kind: "dim", first: true, moved: false }; say("끝점을 " + TAP + ". 끌어서 그려도 돼요."); fx("tick"); render(); return;
          }
          shapes[last].pts[1] = place(dimA, p, sh, last); drag = { kind: "dim", first: false }; render(); return;
        }
        if (tool === "rect") {
          if (!rectA) {
            if (shapes.length >= MAX) { say("면은 10개까지 그릴 수 있어요."); drag = { kind: "noop" }; return; }
            push(); rectA = place(null, p, false, -1); shapes.push({ kind: "poly", closed: true, pts: [rectA, rectA.slice(), rectA.slice(), rectA.slice()] }); sel = shapes.length - 1;
            drag = { kind: "rect", first: true, moved: false }; say("맞은편 모서리를 " + TAP + ". 끌어서 만들어도 돼요."); fx("tick"); render(); return;
          }
          /* 12/20: 휴대폰은 마우스 따라오기가 없으니 두 번째 탭 좌표를 맞은편 모서리로 쓴다 */
          setRect(shapes[last], rectA, place(rectA, p, sh, last, true)); drag = { kind: "rect", first: false }; render(); return;
        }
        drag = { kind: "noop" };
      });
      stage.addEventListener("pointermove", e => {
        const p = norm(e), sh = e.shiftKey || straight, last = shapes.length - 1;
        if (!drag || drag.kind === "noop") { hoverRaw = p; applyHover(sh); return; }
        if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) >= 12) drag.far = true;
        if (drag.kind === "place") { const P = shapes[draft].pts; ghost = place(P[P.length - 1], p, sh, draft); }
        else if (drag.kind === "rect") { if (drag.first && !drag.far) return; drag.moved = true; setRect(shapes[last], rectA, place(rectA, p, sh, last, true)); }
        else if (drag.kind === "dim") { if (drag.first && !drag.far) return; drag.moved = true; shapes[last].pts[1] = place(dimA, p, sh, last); }
        else if (drag.kind === "handle") { moveHandle(shapes[drag.s], drag.i, p); drag.moved = true; placeLabel(); }
        else if (drag.kind === "move") {
          const o = drag.orig; let dx = p[0] - drag.from[0], dy = p[1] - drag.from[1];
          const xs = o.map(q => q[0]), ys = o.map(q => q[1]);
          dx = Math.max(-Math.min(...xs), Math.min(1 - Math.max(...xs), dx)); dy = Math.max(-Math.min(...ys), Math.min(1 - Math.max(...ys), dy));
          shapes[drag.s].pts = o.map(q => [q[0] + dx, q[1] + dy]); drag.moved = true;
        }
        render();
      });
      const end = e => {
        if (!drag) return;
        const d = drag, up = !!e && e.type === "pointerup"; drag = null;
        if (e && e.type === "pointerup") hoverRaw = norm(e);
        if (d.kind === "place") {
          if (up && draft >= 0 && ghost && totalPts() < MAXPTS) { push(); shapes[draft].pts.push(ghost); fx("tick"); }
          ghost = null; if (e && e.pointerType === "mouse") applyHover(e.shiftKey || straight);
        }
        else if (d.kind === "rect" && rectA) { if (!d.first || d.moved) finishRect(); }
        else if (d.kind === "dim" && dimA) { if (!d.first || d.moved) finishDim(); }
        if ((d.kind === "move" || d.kind === "handle") && !d.moved) undo.pop();
        render();
      };
      stage.addEventListener("pointerleave", e => { if (ghost && !drag && e.pointerType === "mouse") { ghost = null; render(); } });
      stage.addEventListener("pointerup", e => { end(e); if (labelBox) labelBox.el.focus(); }); stage.addEventListener("pointercancel", end); stage.addEventListener("lostpointercapture", end);
      function cleaned() {
        const r = n => Math.round(clamp(n) * 10000) / 10000;
        return shapes.filter(s => s.pts.length >= 2).map(s => {
          let pts = s.pts.map(([x, y]) => [r(x), r(y)]);
          if (s.kind === "poly" && pts.length < 3) return null;
          if (s.kind === "rect" || s.kind === "ellipse") pts = [[Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1])], [Math.max(pts[0][0], pts[1][0]), Math.max(pts[0][1], pts[1][1])]];
          const o = { kind: s.kind, closed: s.kind === "poly" ? !!s.closed && pts.length >= 3 : s.kind === "rect" || s.kind === "ellipse", pts };
          if (s.label && (s.kind === "dim" || o.closed)) o.label = String(s.label).slice(0, 12);
          return o;
        }).filter(Boolean).slice(0, MAX);
      }
      let result = null;
      function finish(r) { result = r; dlg.close(); }
      /* 12/20: 그린 게 있으면 닫기 전에 묻는다 (Esc·×·넘어가기) */
      function askClose(r) {
        if (shapes.length && !confirm("그린 내용이 사라져요. 닫을까요?")) return;
        finish(r);
      }
      const busy = () => draft >= 0 || !!rectA || !!dimA;
      function cancelBusy() {
        if (rectA || dimA) { shapes.pop(); undo.pop(); rectA = dimA = null; sel = -1; }
        else if (draft >= 0) { push(); shapes.splice(draft, 1); draft = -1; sel = -1; }
        ghost = null; drag = null; render(); say("그리던 것을 취소했어요. " + HINT[tool]);
      }
      /* 첫 Esc는 그리던 선·네모만 취소, 그다음 Esc는 닫기(확인) */
      function onEsc() {
        if (labelBox) { closeLabel(true); return; }
        if (!$q(".yjd-draw").hidden && busy()) { cancelBusy(); return; }
        askClose(null);
      }
      const onResize = () => layout();
      dlg.addEventListener("close", () => { removeEventListener("resize", onResize); dlg.remove(); resolve(result); });
      dlg.addEventListener("cancel", e => { if (e.cancelable) { e.preventDefault(); onEsc(); } else result = null; });
      function showArea(o, partial) {
        result = { outline: o, area: null };
        $q(".yjd-draw").hidden = true; $q(".yjd-area").hidden = false;
        $q("#yjDrawTitle").firstChild.textContent = "그린 자리 넓이 ";
        const inp = $q("#yjdAreaInput"), note = $q(".yjd-area-note");
        note.hidden = !partial; if (partial) inp.value = partial; else if (area) inp.value = area;
        inp.focus();
      }
      function del() { const i = draft >= 0 ? draft : sel; if (i < 0) return; push(); shapes.splice(i, 1); sel = -1; draft = -1; render(); say("도형을 지웠어요."); }
      dlg.addEventListener("click", e => {
        const pre = e.target.closest("[data-preset]"); if (pre) { const inp = $q("#yjdAreaInput"); inp.value = pre.dataset.preset; $q(".yjd-area-err").textContent = ""; inp.focus(); return; }
        const t = e.target.closest("[data-tool],[data-act]"); if (!t) return;
        if (t.dataset.tool) { if (t.dataset.tool !== tool) setTool(t.dataset.tool); return; }
        const act = t.dataset.act;
        if (act === "close") askClose(null);
        else if (act === "delete") del();
        else if (act === "undo") { const s = undo.pop(); if (s) { shapes = s.shapes; sel = s.sel; draft = s.draft; rectA = dimA = null; render(); } }
        else if (act === "clear") { push(); shapes = []; sel = draft = -1; rectA = dimA = null; render(); }
        else if (act === "closepoly") { push(); const di = draft; shapes[draft].closed = true; finishDraft(); ghost = null; render(); fx("tick"); editLabel(di); }
        else if (act === "straight") { straight = !straight; t.setAttribute("aria-pressed", String(straight)); say(straight ? "반듯하게 켜짐: 선은 45°·90°, 네모는 정사각형으로 그려져요." : "반듯하게 꺼짐: 누르는 곳 그대로 그려져요."); if (HOVER) applyHover(straight); }
        else if (act === "skip") askClose({ skipped: true });
        else if (act === "done") { closeLabel(true); if (rectA) { shapes.pop(); rectA = null; } if (dimA) { shapes.pop(); dimA = null; } if (draft >= 0) { shapes[draft]._autoClose = true; finishDraft(); } const o = cleaned(); if (okOutline(o)) { fx("spray"); const faces = o.filter(x => x.closed), nums = faces.map(x => labelArea(x.label)).filter(n => Number.isFinite(n) && n > 0), sum = Math.round(nums.reduce((a, b) => a + b, 0) * 10) / 10;
            if (faces.length && nums.length === faces.length) finish({ outline: o, area: sum });
            else if (faces.length) showArea(o, nums.length ? sum : null); else finish({ outline: o, area: null }); } else render(); }
        else if (act === "areaskip") finish({ outline: result.outline, area: null });
      });
      dlg.addEventListener("keyup", e => { if (e.key === "Shift") applyHover(straight); });
      dlg.addEventListener("keydown", e => {
        if (e.key === "Escape") { e.preventDefault(); onEsc(); return; }
        if (e.key === "Shift") applyHover(true);
        if ((e.key === "Delete" || e.key === "Backspace") && !e.target.matches("input")) { e.preventDefault(); del(); }
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.target.matches("input")) { e.preventDefault(); $q('[data-act="undo"]').click(); }
      });
      $q('[role="radiogroup"]').addEventListener("keydown", e => {
        const list = [...dlg.querySelectorAll("[data-tool]")], i = list.findIndex(b => b.dataset.tool === tool);
        const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
        if (!d) return; e.preventDefault(); const nb = list[(i + d + list.length) % list.length]; setTool(nb.dataset.tool); nb.focus();
      });
      $q(".yjd-area").addEventListener("submit", e => {
        e.preventDefault(); const inp = $q("#yjdAreaInput"), v = parseArea(inp.value), err = $q(".yjd-area-err");
        if (!inp.value.trim()) { err.textContent = "넓이를 적거나 ‘모르면 건너뛰기’를 눌러 주세요."; inp.focus(); return; }
        if (!Number.isFinite(v) || v < .1 || v > 1000000) { err.textContent = "넓이는 숫자로 적어 주세요. (예: 12.5 또는 5평, 0.1~1,000,000㎡)"; inp.focus(); return; }
        finish({ outline: result.outline, area: Math.round(v * 10) / 10 });
      });
      if (!HOVER) $q('[data-act="straight"]').hidden = false;
      addEventListener("resize", onResize);
      if (window.ResizeObserver) { const ro = new ResizeObserver(() => layout()); ro.observe($q(".yjd-stagewrap")); dlg.addEventListener("close", () => ro.disconnect()); }
      img.onload = () => { W = img.naturalWidth || 1000; H = img.naturalHeight || 750; layout(); };
      img.src = src;
      dlg.showModal();
      setTool(shapes.length ? "select" : "poly");
      requestAnimationFrame(layout);
      dlg.querySelector('[aria-checked="true"]').focus();
    });
  }

  window.YJ = { mark, photoKey, zone, status, week, fx, POLY, outlineMark, markFor, okOutline, drawOutline, STD };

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
    const all = [...(window.YogiPreviewSpaces || []), ...((window.Yogi && Yogi.listings && Yogi.listings()) || []), ...(window.YogiSpaces || [])];
    return all.find(f => f.id === id);
  }
  function decoratePhoto(box, f, sw) {
    if (!box || box.querySelector(".yj-mk")) return;
    const img = box.querySelector("img"); if (!img) return;
    const m = markFor(f, img, { sw }); if (!m) return;
    box.classList.add("yj-photo");
    box.append(m);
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
    if (!ask || !form || !step1 || !purpose) { hostPhotoMark(); return; }
    let chosen = false, customOpen = false;
    const customBox = document.getElementById("yjAskCustom"), customIn = document.getElementById("askPurposeCustom"), customErr = document.getElementById("askPurposeErr"), regCustom = document.getElementById("regPurposeCustom");
    function confirmCustom() {
      const v = (customIn.value || "").replace(/[<>]/g, "").trim();
      if (!v) { customErr.textContent = "이용 목적을 적어 주세요."; customErr.hidden = false; customIn.setAttribute("aria-invalid", "true"); customIn.setAttribute("aria-describedby", "askPurposeErr"); customIn.focus(); return; }
      customErr.hidden = true; customIn.removeAttribute("aria-invalid");
      regCustom.value = v.slice(0, 20); purpose.value = "__custom";
      purpose.dispatchEvent(new Event("change", { bubbles: true })); regCustom.dispatchEvent(new Event("input", { bubbles: true }));
      chosen = true; customOpen = false; sync(); fx("tick");
      requestAnimationFrame(() => document.getElementById("photo")?.closest("label")?.focus?.());
    }
    if (customBox) {
      document.getElementById("askPurposeOk").addEventListener("click", confirmCustom);
      customIn.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); confirmCustom(); } });
      customIn.addEventListener("input", () => { customErr.hidden = true; customIn.removeAttribute("aria-invalid"); });
    }
    function sync() {
      const show = !step1.hidden && !purpose.value && !chosen;
      ask.hidden = !show; form.classList.toggle("yj-asking", show);
      again.hidden = show || step1.hidden || !purpose.value;
      if (!again.hidden) {
        const custom = purpose.value === "__custom", label = custom ? (document.getElementById("regPurposeCustom")?.value.trim() || "직접 입력") : purpose.value;
        again.replaceChildren();
        const z = document.createElement("span"); z.className = "yj-zone"; z.textContent = custom ? "E" : ({ 주차: "A", 촬영: "B", 무인판매: "C", "물품 보관": "D" })[purpose.value] || "E";
        const u = document.createElement("u"); u.textContent = "바꾸기";
        again.append(z, " " + label + " 자리 · ", u);
      }
      ask.querySelectorAll(".yj-pick").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.pick === (customOpen ? "__custom" : purpose.value))));
      if (customBox) customBox.hidden = !(show && customOpen);
    }
    ask.addEventListener("click", e => {
      const b = e.target.closest(".yj-pick"); if (!b) return;
      if (b.dataset.pick === "__custom") { customOpen = true; sync(); fx("tick"); customIn.value = regCustom.value; customIn.focus(); customBox.scrollIntoView({ block: "nearest" }); return; }
      customOpen = false;
      purpose.value = b.dataset.pick; purpose.dispatchEvent(new Event("change", { bubbles: true }));
      chosen = true; sync(); fx("tick");
      requestAnimationFrame(() => document.getElementById("photo")?.closest("label")?.focus?.());
    });
    again.addEventListener("click", () => { chosen = false; customOpen = purpose.value === "__custom"; if (customOpen) customIn.value = regCustom.value; purpose.value = ""; purpose.dispatchEvent(new Event("change", { bubbles: true })); sync(); ask.querySelector(".yj-pick")?.focus(); });
    form.addEventListener("reset", () => { chosen = false; customOpen = false; if (customIn) customIn.value = ""; setTimeout(sync); });
    new MutationObserver(() => setTimeout(sync)).observe(step1, { attributes: true, attributeFilter: ["hidden"] });
    purpose.addEventListener("change", () => setTimeout(sync));
    document.getElementById("cancelEdit")?.addEventListener("click", () => setTimeout(sync));
    setTimeout(sync, 0);
    hostPhotoMark();
  }
  /* 올린 사진: 사용자가 직접 그린 윤곽만 표시 (자동 윤곽 없음) */
  function hostPhotoMark() {
    const pv = document.getElementById("photoPreview");
    if (pv) {
      const box = pv.closest("label");
      const put = () => {
        const sp = document.getElementById("samplePhoto"); if (sp) sp.hidden = !pv.hidden && !!pv.getAttribute("src"); /* 12/20: 사진을 올리면 예시 사진 버튼은 숨김 */
        box.querySelector(".yj-mk")?.remove(); box.querySelector(".yj-auto-note")?.remove(); box.classList.remove("yj-photo-host");
        if (pv.hidden || !pv.getAttribute("src")) return;
        let own = null; try { own = JSON.parse(pv.dataset.outline || "null"); } catch {}
        if (!okOutline(own)) return; /* 직접 그렸을 때만 표시 */
        box.classList.add("yj-photo-host");
        box.append(outlineMark(own, pv, { sw: 7 }));
        const n = document.createElement("span"); n.className = "yj-auto-note"; n.textContent = (typeof photoPending !== "undefined" && photoPending) ? "땅 경계 · 공공 데이터" : "직접 그린 빈자리예요"; box.append(n);
      };
      new MutationObserver(put).observe(pv, { attributes: true, attributeFilter: ["src", "hidden", "data-outline"] }); put();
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
