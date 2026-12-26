/* 요기조기 로그인·문의·받은 문의·신고 화면 — data-ui.js (12/20s · 12/20op 운영 진입점)
   data-store.js 다음에 불러오기. 서버 설정이 비어 있으면 로그인 버튼 대신 '지금은 이 기기에 저장돼요' 안내만 보여 줌. */
(() => {
"use strict";
if (window.YogiUI) return;
const D = () => window.YogiData || { enabled: false, ready: Promise.resolve(false) };
const NOTICE = "요기조기는 공간을 연결만 하고, 결제·계약은 당사자끼리 해요.";
const LOCAL_NOTE = "지금은 이 기기에 저장돼요. 로그인·문의 전달은 서버 연결 후 열려요.";
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const live = () => D().enabled && D().online;
function toast(msg) {
  let t = document.getElementById("yjdToast");
  if (!t) { t = el("div", "yjd-toast"); t.id = "yjdToast"; t.setAttribute("role", "status"); t.setAttribute("aria-live", "polite"); document.body.append(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => { t.hidden = true; }, 2800);
}
const ago = iso => { const s = (Date.now() - Date.parse(iso)) / 1000; if (!(s >= 0)) return ""; if (s < 60) return "방금"; if (s < 3600) return Math.floor(s / 60) + "분 전"; if (s < 86400) return Math.floor(s / 3600) + "시간 전"; if (s < 86400 * 30) return Math.floor(s / 86400) + "일 전"; return new Date(iso).toLocaleDateString("ko-KR"); };

/* ── 공통 하단 시트(폰) / 가운데 창(PC) ── */
let openSheet = null;
function sheet(title, build, opts = {}) {
  if (openSheet) openSheet.close(true);
  const back = el("div", "yjd-back"), box = el("div", "yjd-sheet");
  box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
  const head = el("div", "yjd-head"), h = el("h2", "yjd-title yj-kr", title), x = el("button", "yjd-x", "×");
  h.id = "yjdTitle" + Date.now(); box.setAttribute("aria-labelledby", h.id);
  x.type = "button"; x.setAttribute("aria-label", "닫기");
  head.append(h, x);
  const grab = el("div", "yjd-grab"); grab.setAttribute("aria-hidden", "true");
  const body = el("div", "yjd-body");
  box.append(grab, head, body);
  if (opts.id) box.id = opts.id;
  const last = document.activeElement;
  const api = {
    box, body,
    close(quick) {
      document.removeEventListener("keydown", key, true);
      box.classList.remove("on"); back.classList.remove("on");
      const done = () => { box.remove(); back.remove(); document.documentElement.classList.remove("yjd-lock"); };
      if (quick || matchMedia("(prefers-reduced-motion: reduce)").matches) done(); else setTimeout(done, 200);
      if (openSheet === api) openSheet = null;
      if (!quick && last && last.focus) try { last.focus({ preventScroll: true }); } catch {}
    }
  };
  function key(e) {
    if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); api.close(); return; }
    if (e.key === "Tab") {
      const f = [...box.querySelectorAll("button,input,select,textarea,a[href]")].filter(n => !n.disabled && n.offsetParent !== null);
      if (!f.length) return; const a = f[0], z = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    }
  }
  x.onclick = () => api.close(); back.onclick = () => api.close();
  build(body, api);
  /* 상세 창(dialog, 맨 위 층)이 열려 있으면 그 안에 띄워야 보임 */
  const host = document.querySelector("dialog[open]") || document.body;
  host.append(back, box);
  document.documentElement.classList.add("yjd-lock");
  document.addEventListener("keydown", key, true);
  openSheet = api;
  requestAnimationFrame(() => { box.classList.add("on"); back.classList.add("on"); (box.querySelector("[autofocus]") || x).focus({ preventScroll: true }); });
  return api;
}
const legalLine = () => { const p = el("p", "yjd-legal"); p.append("계속하면 만 14세 이상이며 "); const a = el("a", "", "이용약관"); a.href = "terms.html"; const b = el("a", "", "개인정보처리방침"); b.href = "privacy.html"; p.append(a, "과 ", b, "을 확인한 걸로 봐요."); return p; };
const localNote = () => { const p = el("p", "yjd-local"); p.append(el("b", "", "지금은 이 기기에 저장돼요"), el("span", "", "로그인·문의 전달은 서버 연결 후 열려요. 둘러보기와 등록은 지금도 그대로 쓸 수 있어요.")); return p; };

/* ── 로그인 시트 ── */
const REASON = { register: "공간을 올리려면 로그인이 필요해요", inquiry: "카카오로 3초 만에 시작하고 바로 대화해요", chat: "카카오로 3초 만에 시작하고 이 대화를 바로 이어가요", want: "구해요 글을 올리려면 로그인이 필요해요", report: "신고하려면 로그인이 필요해요", inbox: "카카오로 3초 만에 시작하고 받은 문의에 바로 답해요" };
/* 1220kk: 앱 안 브라우저(카톡·네이버·인스타 등) 판별, 로그인 오류 쉬운 말 */
const UA = navigator.userAgent || "";
const IS_ANDROID = /Android/i.test(UA), IS_IOS = /iPhone|iPad|iPod/i.test(UA);
const INAPP = (() => { for (const [re, name] of [[/KAKAOTALK/i, "카카오톡"], [/NAVER\(inapp/i, "네이버 앱"], [/Instagram/i, "인스타그램"], [/FBAN|FBAV|FB_IAB/i, "페이스북"], [/\bLine\//i, "라인"], [/DaumApps/i, "다음 앱"], [/everytimeApp/i, "에브리타임"], [/; wv\)/, "앱 안 브라우저"]]) if (re.test(UA)) return name; return ""; })();
const chromeIntent = () => "intent://" + location.host + location.pathname + location.search + "#Intent;scheme=" + location.protocol.replace(":", "") + ";S.browser_fallback_url=" + encodeURIComponent(location.href.split("#")[0]) + ";end";
function authMsg(e) {
  const t = ((e.error || "") + " " + (e.code || "") + " " + (e.description || "")).toLowerCase();
  if (/access_denied|cancel/.test(t)) return "로그인을 중간에 취소했거나 동의하지 않으셨어요. 다시 눌러 주세요.";
  if (/state|bad_oauth|flow_state|code verifier/.test(t)) return "로그인 확인이 맞지 않았어요. 다른 브라우저나 앱으로 넘어갔다 돌아왔을 수 있어요. 처음 연 브라우저에서 다시 눌러 주세요.";
  return "로그인을 끝내지 못했어요. 한 번 더 눌러 주세요. 계속 안 되면 카카오 화면에서 ‘카카오계정으로 로그인’(아이디·비밀번호)을 골라 보세요.";
}
function login(reason, opts = {}) {
  return sheet("로그인", (b, api) => {
    b.append(el("p", "yjd-lead", opts.error ? "로그인이 끝나지 않았어요" : (REASON[reason] || "로그인하고 계속해요")));
    if (!live()) { b.append(localNote()); return; }
    if (opts.error) {
      const eb = el("div", "yjd-errbox"); eb.setAttribute("role", "alert"); eb.append(el("p", "", authMsg(opts.error)));
      const why = [opts.error.error, opts.error.description].filter(Boolean).join(" · "); if (why) eb.append(el("small", "", "오류 내용: " + why.slice(0, 140)));
      b.append(eb);
    }
    if (INAPP) {
      const nb = el("div", "yjd-inapp"); nb.setAttribute("role", "note");
      nb.append(el("b", "", INAPP + " 안에서 열려 있어요"), el("span", "", "이 안에서는 로그인이 끝나지 않을 수 있어요. " + (IS_IOS ? "오른쪽 아래 공유·더보기 메뉴에서 ‘Safari로 열기’를 눌러 주세요." : "크롬·삼성 인터넷 같은 기본 브라우저에서 열어 주세요.")));
      if (IS_ANDROID) { const a = el("a", "yjd-main yjd-inapp-go", "기본 브라우저로 열기"); a.href = chromeIntent(); nb.append(a); }
      const cp = el("button", "yjd-inline", "주소 복사"); cp.type = "button";
      cp.onclick = async () => { try { await navigator.clipboard.writeText(location.href.split("#")[0]); cp.textContent = "복사했어요"; } catch { cp.textContent = "길게 눌러 복사해 주세요"; } };
      nb.append(cp); b.append(nb);
    }
    const recheck = () => { if (openSheet !== api) { removeEventListener("pageshow", recheck); document.removeEventListener("visibilitychange", vis); removeEventListener("focus", recheck); return; } D().recheck && D().recheck().then(ok => { if (ok && openSheet === api) { api.close(); toast("로그인됐어요."); } }); };
    const vis = () => { if (document.visibilityState === "visible") recheck(); };
    addEventListener("pageshow", recheck); addEventListener("focus", recheck); document.addEventListener("visibilitychange", vis);
    const err = el("p", "yjd-err"); err.setAttribute("role", "alert"); err.hidden = true;
    const btn = (prov, label, cls) => {
      const x = el("button", "yjd-oauth " + cls); x.type = "button"; x.dataset.provider = prov;
      x.append(el("i", "yjd-oi", ""), el("span", "", label));
      x.onclick = async () => {
        x.disabled = true; err.hidden = true;
        try { await D().signIn(prov); } catch (e) { x.disabled = false; err.textContent = "로그인 창을 열지 못했어요. 잠시 후 다시 눌러 주세요."; err.hidden = false; }
      };
      return x;
    };
    b.append(btn("kakao", "카카오로 계속하기", "kakao"), ...((window.YOGI_SUPABASE || {}).google ? [btn("google", "Google로 계속하기", "google")] : []), err,
      el("p", "yjd-sub", "둘러보기는 로그인 없이 할 수 있어요. 로그인하면 쓰던 화면으로 돌아와요."),
      ...((IS_ANDROID || IS_IOS) && !INAPP ? [el("p", "yjd-hint", "카카오톡 앱에서 인증한 뒤에도 이 화면이 그대로면, 이 브라우저로 돌아와 주세요. 그래도 로그인 전이면 카카오 화면에서 ‘카카오계정으로 로그인’을 골라 주세요.")] : []), legalLine());
  }, { id: "yjdLogin" });
}
async function requireLogin(reason) {
  const d = D();
  if (!d.enabled) return true;            // 서버 설정 전: 지금처럼 이 기기에 저장
  await d.ready;
  if (!d.online) return true;             // 서버 연결 실패: 이 기기 모드로 계속
  if (d.user) return true;
  login(reason); return false;
}

/* ── 1220pu: 문의 알림 켜기/끄기(계정 시트·받은 문의함). 누를 때만 권한을 물음 ── */
function pushBox() {
  const d = D(), P = d.push;
  if (!P || !live() || !d.user) return null;
  const box = el("div", "yjd-push"), st = el("p", "yjd-push-st"), btn = el("button", "yjd-sub-btn yjd-push-btn"), hint = el("p", "yjd-hint");
  btn.type = "button"; btn.hidden = true; box.append(st, btn, hint);
  const paint = async () => {
    if (!P.supported()) {
      st.textContent = "문의 알림: 이 화면에서는 켤 수 없어요"; btn.hidden = true;
      hint.textContent = IS_IOS ? "아이폰은 사파리 공유 버튼 → ‘홈 화면에 추가’로 요기조기를 연 다음 켤 수 있어요." : "이 브라우저는 알림을 지원하지 않아요. 크롬·삼성 인터넷에서 열면 켤 수 있어요.";
      return;
    }
    let s = "off"; try { s = await P.state(); } catch {}
    if (s === "blocked") { st.textContent = "문의 알림: 꺼짐(알림 차단됨)"; btn.hidden = true; hint.textContent = "브라우저 설정 → 사이트 설정 → 알림에서 yogijogi.kr을 허용해 주세요."; return; }
    const on = s === "on";
    st.textContent = on ? "문의 알림: 켜짐" : "문의 알림: 꺼짐";
    btn.hidden = false; btn.textContent = on ? "알림 끄기" : "문의 오면 폰으로 알림 받기"; btn.setAttribute("aria-pressed", String(on));
    hint.textContent = on ? "새 문의가 오면 이 기기로 알려 드려요." : (IS_IOS ? "아이폰은 ‘홈 화면에 추가’한 요기조기에서만 알림을 받을 수 있어요." : "누르면 알림 허용을 한 번 물어봐요.");
    btn.onclick = async () => {
      btn.disabled = true;
      try { if (on) { await P.disable(); toast("알림을 껐어요."); } else { await P.enable(); toast("알림을 켰어요. 새 문의가 오면 알려 드릴게요."); } }
      catch (e) { toast(e && e.code === "denied" ? "알림이 허용되지 않았어요. 브라우저 설정에서 허용해 주세요." : "알림을 켜지 못했어요. 잠시 후 다시 눌러 주세요."); }
      btn.disabled = false; paint();
    };
  };
  paint();
  return box;
}

/* ── 계정 버튼(헤더) ── */
function account() {
  sheet("내 계정", b => {
    const u = D().user;
    if (!live()) { b.append(localNote()); return; }
    if (!u) { b.append(el("p", "yjd-lead", "로그인하지 않았어요.")); const go = el("button", "yjd-main", "로그인"); go.type = "button"; go.onclick = () => login(); b.append(go); return; }
    b.append(el("p", "yjd-lead", u.nickname + "님, 반가워요."));
    const n0 = D().unread ? D().unread() : 0;
    const ln = el("a", "yjd-link", "채팅 전체 보기 (받은 문의·내 문의)" + (n0 ? " · 안 읽음 " + n0 : "")); ln.href = "host.html?tab=inbox";
    const out = el("button", "yjd-sub-btn", "로그아웃"); out.type = "button";
    out.onclick = async () => { out.disabled = true; try { await D().signOut(); } catch {} if (openSheet) openSheet.close(); toast("로그아웃했어요."); };
    const quit = el("button", "yjd-quit", "회원 탈퇴"); quit.type = "button";
    quit.onclick = async () => {
      if (!confirm("탈퇴하면 올린 공간·받은 문의·구해요 글이 모두 지워지고 되돌릴 수 없어요.\n정말 탈퇴할까요?")) return;
      quit.disabled = true;
      try { await D().deleteAccount(); if (openSheet) openSheet.close(); toast("탈퇴했어요. 그동안 고마웠어요."); }
      catch { quit.disabled = false; toast("탈퇴하지 못했어요. 잠시 후 다시 눌러 주세요."); }
    };
    b.append(ln, out, legalLine(), quit);
    { const pb = pushBox(); if (pb) ln.after(pb); }
    { const mini = threadMini(4); if (mini) ln.before(mini); }
    /* 12/20op: 운영자만 '운영' 진입점 */
    if (D().isAdmin) D().isAdmin().then(ok => { if (ok && ln.isConnected && !b.querySelector(".yjd-admin-link")) ln.after(adminLink()); }).catch(() => {});
  });
}
function mountAccount() {
  if (!D().enabled) return;
  const tools = document.querySelector(".yj-head-tools") || document.querySelector(".h-tools");
  if (!tools || tools.querySelector(".yjd-acct")) return;
  const b = el("button", "yjd-acct"); b.type = "button"; b.id = "yjdAccount";
  const sync = () => { const u = D().user; b.textContent = u ? u.nickname.slice(0, 6) : "로그인"; b.setAttribute("aria-label", u ? "내 계정 · " + u.nickname : "로그인");
    const n = D().unread ? D().unread() : 0; if (n) { const s = el("span", "yjd-badge", String(n > 99 ? "99+" : n)); s.setAttribute("aria-label", "안 읽은 문의 " + n + "개"); b.append(s); } };
  b.onclick = () => D().user ? account() : login();
  tools.prepend(b);
  let operation = document.querySelector(".h-operations");
  if (!operation && !document.body.classList.contains("ad-page")) {
    operation = adminLink();
    operation.classList.add("yjd-admin-head");
    operation.textContent = "운영";
    operation.setAttribute("aria-label", "운영 메뉴");
    operation.hidden = true;
    tools.prepend(operation);
  }
  let operationCheck = 0;
  function syncOperation() {
    if (!operation) return;
    const check = ++operationCheck;
    const d = D(), id = d.user?.id;
    operation.hidden = true;
    if (id && d.isAdmin) d.isAdmin().then(ok => {
      if (check === operationCheck && D().user?.id === id) operation.hidden = ok !== true;
    }).catch(() => {});
  }
  sync(); syncOperation();
  addEventListener("yogi-data", e => {
    const kind = e.detail?.what;
    if (["auth", "inbox"].includes(kind)) sync();
    if (["auth", "admin"].includes(kind)) syncOperation();
  });
}

const adminLink = () => { const a = el("a", "yjd-link yjd-admin-link", "운영 화면 열기"); a.href = "admin.html"; return a; };

/* ── 문의 보내기 ── */
const METHODS = [["전화", "전화번호", "tel"], ["문자", "휴대폰 번호", "tel"], ["카카오톡", "카카오톡 아이디", "text"], ["이메일", "이메일 주소", "email"]];
const PERIOD_CHIPS = ["하루", "일주일", "한 달", "1년", "협의"];
function inquiry(f) {
  return sheet("문의 보내기", (b, api) => {
    const fm = el("form", "yjd-form"); fm.noValidate = true;
    const head = el("p", "yjd-what"); head.append(el("b", "", f.title)); if (f.address) head.append(el("small", "", f.address)); fm.append(head);
    /* 희망 기간 */
    const pf = el("div", "yjd-field"), pl = el("label", "", "희망 기간"), pin = el("input"); pin.id = "yjdPeriod"; pl.htmlFor = pin.id;
    pin.maxLength = 40; pin.placeholder = "예) 1월 한 달, 주말 낮만"; pin.autocomplete = "off";
    const chips = el("div", "yjd-chips"); for (const c of PERIOD_CHIPS) { const x = el("button", "yjd-chip", c); x.type = "button"; x.onclick = () => { pin.value = c; for (const y of chips.children) y.setAttribute("aria-pressed", String(y === x)); }; x.setAttribute("aria-pressed", "false"); chips.append(x); }
    pf.append(pl, chips, pin);
    /* 내용 */
    const bf = el("div", "yjd-field"), bl = el("label", "", "내용 "), ta = el("textarea"); ta.id = "yjdBody"; bl.htmlFor = ta.id; bl.append(el("b", "", "필수"));
    ta.maxLength = 500; ta.rows = 4; ta.placeholder = "예) 승용차 1대, 평일 저녁 7시부터 세우고 싶어요. 가능할까요?";
    const cnt = el("small", "yjd-count", "0/500"); ta.oninput = () => { cnt.textContent = ta.value.length + "/500"; };
    bf.append(bl, ta, cnt);
    /* 연락 방법 */
    const mf = el("fieldset", "yjd-field"), lg = el("legend", "", "연락처 "); lg.append(el("small", "yjd-opt-note", "선택"));
    const opts = el("div", "yjd-chips"), cin = el("input"); cin.id = "yjdContact"; cin.maxLength = 60; cin.autocomplete = "off"; cin.placeholder = "먼저 연락 방법을 골라 주세요"; cin.disabled = true;
    cin.setAttribute("aria-label", "연락처");
    for (const [m, ph, type] of METHODS) {
      const l = el("label", "yjd-opt"), r = el("input"); r.type = "radio"; r.name = "yjdMethod"; r.value = m;
      r.onchange = () => { cin.disabled = false; cin.type = type; cin.placeholder = ph; cin.setAttribute("aria-label", ph); cin.inputMode = type === "tel" ? "tel" : type === "email" ? "email" : "text"; cin.focus(); };
      l.append(r, el("span", "", m)); opts.append(l);
    }
    mf.append(lg, opts, cin, el("p", "yjd-hint", "안 적어도 돼요. 적으면 이 공간 주인에게만 보여요."));
    const chatNote = el("p", "yjd-chatnote", "답장은 요기조기 채팅으로 와요. 보내면 바로 대화방이 열려요.");
    const note = el("p", "yjd-notice", NOTICE);
    const err = el("p", "yjd-err"); err.setAttribute("role", "alert"); err.hidden = true;
    const send = el("button", "yjd-main", "문의 보내기"); send.type = "submit";
    const safe = el("p", "yjd-safe", "직접 공간을 보고 확인하기 전에는 돈을 먼저 보내지 마세요.");
    fm.append(pf, bf, chatNote, mf, note, safe, err, send);
    fm.onsubmit = async e => {
      e.preventDefault(); err.hidden = true;
      const m = fm.querySelector('input[name="yjdMethod"]:checked'), body = ta.value.trim(), contact = cin.value.trim();
      let msg = "";
      if (!body) msg = "내용을 적어 주세요.";
      else if (contact && !m) msg = "연락처 종류(전화·문자·카카오톡·이메일)를 골라 주세요.";
      else if (contact && (m.value === "전화" || m.value === "문자") && !/^[0-9+\-\s()]{8,20}$/.test(contact)) msg = "전화번호를 숫자로 적어 주세요.";
      else if (contact && m.value === "이메일" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)) msg = "이메일 주소를 확인해 주세요.";
      if (msg) { err.textContent = msg; err.hidden = false; return; }
      if (!live()) { err.textContent = LOCAL_NOTE; err.hidden = false; return; }
      if (!D().user) { api.close(true); login("inquiry"); return; }
      send.disabled = true; send.textContent = "보내는 중…";
      askPush();
      try {
        const qid = await D().sendInquiry(f, { body, period: pin.value.trim(), method: contact && m ? m.value : "요기조기", contact: contact && m ? contact : "" });
        api.close(true); toast("문의를 보냈어요. 여기서 바로 대화해요.");
        if (qid) openChat(qid);
      } catch (e2) {
        send.disabled = false; send.textContent = "문의 보내기";
        err.textContent = e2 && e2.code === "login" ? "로그인이 필요해요." : "보내지 못했어요. 잠시 후 다시 눌러 주세요."; err.hidden = false;
      }
    };
    b.append(fm);
  }, { id: "yjdInquiry" });
}
/* 상세의 '문의하기' 버튼: 서버 공간이면 문의 시트(로그인 요구), 예시 공간이면 false(기존 안내 그대로) */
function ask(f) {
  if (!f || !f.server) return false;
  /* R58: 문의하기 버튼 누름 기록(익명 통계, 기다리지 않음) */
  try { if (!f.mine && D().log) D().log("inquiry_open", { region: window.YogiKR ? window.YogiKR.labelOf(f.address) : null, form: f.form, use: (f.uses || [])[0] || null, space: f.sid }); } catch {}
  (async () => { if (await requireLogin("inquiry")) inquiry(f); })();
  return true;
}

/* ── 신고 ── */
const REASONS = ["사기·거짓 정보", "내 공간이 아닌데 올림", "중개 영업·수수료 요구", "불법·위험한 공간", "욕설·불쾌한 내용", "개인정보 노출", "기타"];
function report(type, item) {
  return sheet("신고하기", (b, api) => {
    if (item && item.sample) { b.append(el("p", "yjd-lead", "예시로 넣어 둔 " + (type === "want" ? "글" : "공간") + "이라 신고를 받지 않아요.")); return; }
    if (!live()) { b.append(localNote()); return; }
    const fm = el("form", "yjd-form"); fm.noValidate = true;
    fm.append(el("p", "yjd-lead", "어떤 점이 문제인가요?"));
    const box = el("div", "yjd-reasons");
    for (const r of REASONS) { const l = el("label", "yjd-opt wide"), i = el("input"); i.type = "radio"; i.name = "yjdReason"; i.value = r; l.append(i, el("span", "", r)); box.append(l); }
    const ta = el("textarea"); ta.maxLength = 300; ta.rows = 3; ta.placeholder = "자세한 내용 (선택)"; ta.setAttribute("aria-label", "자세한 내용");
    const err = el("p", "yjd-err"); err.setAttribute("role", "alert"); err.hidden = true;
    const go = el("button", "yjd-main", "신고 보내기"); go.type = "submit";
    fm.append(box, ta, el("p", "yjd-hint", "신고한 분은 상대에게 알려지지 않아요. 운영자가 확인 후 조치해요."), err, go);
    fm.onsubmit = async e => {
      e.preventDefault(); err.hidden = true;
      const r = fm.querySelector('input[name="yjdReason"]:checked');
      if (!r) { err.textContent = "사유를 골라 주세요."; err.hidden = false; return; }
      if (!D().user) { api.close(true); login("report"); return; }
      go.disabled = true;
      try { await D().report(type, item.id, r.value, ta.value.trim()); api.close(); toast("신고를 접수했어요. 고마워요."); }
      catch { go.disabled = false; err.textContent = "보내지 못했어요. 잠시 후 다시 눌러 주세요."; err.hidden = false; }
    };
    b.append(fm);
  }, { id: "yjdReport" });
}
const reportBtn = (type, item, cls) => { const b = el("button", "yjd-report" + (cls ? " " + cls : ""), "신고"); b.type = "button"; b.setAttribute("aria-label", "이 " + (type === "want" ? "글" : "공간") + " 신고하기"); b.onclick = e => { e.stopPropagation(); report(type, item); }; return b; };

/* ── 공간 상세에 고지·신고 붙이기(common.js Yogi.detail에서 부름) ── */
function detail(f, info) {
  if (!f || f.mine || !info) return;
  const n = el("p", "yjd-notice sd-notice"); n.append(NOTICE + " ");
  const a = el("a", "", "이용약관"); a.href = "terms.html"; n.append(a);
  const row = el("div", "yjd-detail-row"); row.append(n, reportBtn("space", f));
  if (f.sample && D().enabled) info.prepend(el("p", "yjd-sample", "예시 공간 · 실제로 빌릴 수 없어요"));
  info.append(row);
}

/* ── 받은 문의(host.html '내 공간' 탭) ── */
function mountInbox() {
  const panel = document.getElementById("managePanel"), tab = document.getElementById("manageTab");
  if (!panel || document.getElementById("yjdInbox")) return;
  const sec = el("section", "yjd-inbox"); sec.id = "yjdInbox"; sec.setAttribute("aria-labelledby", "yjdInboxTitle");
  const h = el("h3", "yjd-inbox-h", "채팅"); h.id = "yjdInboxTitle";
  const cnt = el("span", "yjd-badge"); cnt.hidden = true; h.append(" ", cnt);
  const list = el("div", "yjd-inbox-list");
  sec.append(h, list);
  const anchor = document.getElementById("mySpaces"); anchor ? panel.insertBefore(sec, anchor) : panel.append(sec);
  let tb = null; if (tab) { tb = el("span", "yjd-badge yjd-tabbadge"); tb.hidden = true; tab.append(tb); }
  function render() {
    const d = D(), n = d.unread ? d.unread() : 0;
    cnt.hidden = !n; cnt.textContent = String(n); cnt.setAttribute("aria-label", "안 읽은 문의 " + n + "개");
    if (tb) { tb.hidden = !n; tb.textContent = String(n > 99 ? "99+" : n); tb.setAttribute("aria-label", "안 읽은 문의 " + n + "개"); }
    list.replaceChildren();
    if (!live()) { list.append(localNote()); return; }
    if (!d.user) { const p = el("p", "yjd-empty", "로그인하면 내 공간에 온 문의가 여기에 모여요. "); const go = el("button", "yjd-inline", "로그인"); go.type = "button"; go.onclick = () => login("inbox"); p.append(go); list.append(p); return; }
    { const pb = pushBox(); if (pb) list.append(pb); }
    const C = d.chat, rows = C ? C.threads() : [];
    const group = (title, arr, empty) => { const g = el("div", "yjc-group"); g.append(el("h4", "yjc-group-h", title + (arr.length ? " " + arr.length : ""))); if (!arr.length) g.append(el("p", "yjd-empty", empty)); for (const t of arr) g.append(threadRow(t)); list.append(g); };
    group("받은 문의", rows.filter(t => t.owner), "아직 받은 문의가 없어요. 공간을 올리면 문의가 채팅으로 와요.");
    group("내 문의", rows.filter(t => !t.owner), "공간 상세에서 ‘문의하기’를 누르면 여기서 대화가 이어져요.");
  }
  render();
  addEventListener("yogi-data", e => { if (["auth", "inbox"].includes(e.detail && e.detail.what)) render(); });
  /* 12/20op: 운영자면 '내 공간' 탭 맨 위에 운영 진입점 */
  const op = el("a", "yjd-admin-card"); op.id = "yjdAdminEntry"; op.href = "admin.html"; op.hidden = true;
  op.append(el("b", "", "운영"), el("span", "", "웹 콘텐츠·신고·공간·구해요·회원 관리"));
  panel.insertBefore(op, sec);
  const opSync = () => { const d = D(); if (!d.isAdmin || !d.user) { op.hidden = true; return; } d.isAdmin().then(ok => { op.hidden = !ok; }).catch(() => { op.hidden = true; }); };
  opSync();
  addEventListener("yogi-data", e => { if (["auth", "admin"].includes(e.detail && e.detail.what)) opSync(); });
  /* host.html?tab=inbox → 내 공간 탭 열고 받은 문의로 */
  if (new URLSearchParams(location.search).get("tab") === "inbox" && tab) setTimeout(() => { tab.click(); sec.scrollIntoView({ block: "start" }); }, 300);
}


/* ── 1220ch: 채팅 목록·채팅방 ── 참고: 당근 채팅(상단 상대·물건 카드, 말풍선·시간, 사진, 입력창 고정), 직방 문의 채팅(매물 카드 고정·안전 안내) */
const askPush = () => { try { const P = D().push; if (P && P.autoAsk && D().user) P.autoAsk(); } catch {} };
const hm = iso => { try { return new Date(iso).toLocaleTimeString("ko-KR", { hour: "numeric", minute: "2-digit" }); } catch { return ""; } };
const dayKey = iso => { try { return new Date(iso).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", weekday: "short" }); } catch { return ""; } };
function thumb(src, title) { const th = el("span", "yjc-thumb"); if (src) { const i = el("img"); i.src = src; i.alt = ""; i.loading = "lazy"; th.append(i); } else th.textContent = String(title || "공").slice(0, 1); return th; }
function threadRow(t) {
  const b = el("button", "yjc-item" + (t.unread ? " unread" : "")); b.type = "button"; b.dataset.id = t.id;
  const mid = el("span", "yjc-mid"), top = el("span", "yjc-top"); top.append(el("b", "", t.other), el("small", "", t.spaceTitle));
  mid.append(top, el("span", "yjc-last", (t.lastMine ? "나: " : "") + (t.lastBody || (t.lastPhoto ? "사진" : ""))));
  const side = el("span", "yjc-side"); side.append(el("time", "", ago(t.lastAt)));
  if (t.unread) side.append(el("span", "yjc-unread", String(t.unread > 99 ? "99+" : t.unread)));
  b.append(thumb(t.spacePhoto, t.spaceTitle), mid, side);
  b.setAttribute("aria-label", t.other + "님과 대화, " + t.spaceTitle + (t.unread ? ", 안 읽은 메시지 " + t.unread + "개" : ""));
  b.onclick = () => openChat(t.id);
  return b;
}
function threadMini(n) {
  const C = D().chat; if (!C || !live() || !D().user) return null;
  const rows = C.threads().slice(0, n), box = el("div", "yjc-mini");
  box.append(el("p", "yjc-group-h", "채팅"));
  if (!rows.length) box.append(el("p", "yjd-empty", "아직 대화가 없어요. 공간에 문의하면 여기서 이어져요."));
  for (const t of rows) box.append(threadRow(t));
  return box;
}
let room = null;
const SVG_BACK = '<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const SVG_CAM = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5" fill="none" stroke="currentColor" stroke-width="2"/></svg>';
function openChat(id) {
  const d = D(), C = d.chat;
  if (!C || !live()) { toast("지금은 채팅을 열 수 없어요."); return; }
  if (!d.user) { login("chat"); return; }
  if (room) room.close(true);
  if (openSheet) openSheet.close(true);
  const me = d.user.id;
  const wrap = el("div", "yjc-room"); wrap.id = "yjcRoom"; wrap.dataset.id = id;
  wrap.setAttribute("role", "dialog"); wrap.setAttribute("aria-modal", "true"); wrap.setAttribute("aria-labelledby", "yjcName");
  const head = el("div", "yjc-head"), back = el("button", "yjc-back"), who = el("div", "yjc-who"), nm = el("b", "", "불러오는 중…"), st = el("small", "", ""), rep = el("button", "yjc-rep", "신고");
  nm.id = "yjcName"; back.type = "button"; rep.type = "button"; back.innerHTML = SVG_BACK; back.setAttribute("aria-label", "채팅 닫기");
  rep.setAttribute("aria-label", "이 대화 신고하기"); rep.hidden = true; who.append(nm, st); head.append(back, who, rep);
  const card = el("a", "yjc-card"); card.hidden = true;
  const safe = el("p", "yjc-safe", "직접 보고 확인하기 전에는 돈을 먼저 보내지 마세요.");
  const list = el("div", "yjc-list"); list.setAttribute("role", "log"); list.setAttribute("aria-live", "polite"); list.tabIndex = 0;
  const form = el("form", "yjc-form"); form.noValidate = true; form.hidden = true;
  const pic = el("button", "yjc-pic"); pic.type = "button"; pic.innerHTML = SVG_CAM; pic.setAttribute("aria-label", "사진 보내기"); pic.setAttribute("aria-haspopup", "menu"); pic.setAttribute("aria-expanded", "false");
  const ta = el("textarea", "yjc-input"); ta.rows = 1; ta.maxLength = 1000; ta.placeholder = "메시지 보내기"; ta.setAttribute("aria-label", "메시지"); ta.enterKeyHint = "send";
  const go = el("button", "yjc-send", "보내기"); go.type = "submit";
  const fa = el("input", "yjc-file-album"), fc = el("input", "yjc-file-cam");
  fa.type = "file"; fc.type = "file"; fa.accept = "image/*"; fc.accept = "image/*"; fc.setAttribute("capture", "environment"); fa.hidden = true; fc.hidden = true;
  const menu = el("div", "yjc-menu"); menu.hidden = true; menu.setAttribute("role", "menu");
  const ma = el("button", "", "앨범에서 고르기"), mc = el("button", "", "카메라로 찍기"); ma.type = "button"; mc.type = "button"; ma.setAttribute("role", "menuitem"); mc.setAttribute("role", "menuitem"); menu.append(ma, mc);
  form.append(pic, ta, go, fa, fc);
  wrap.append(head, card, safe, list, menu, form);
  (document.querySelector("dialog[open]") || document.body).append(wrap);
  document.documentElement.classList.add("yjd-lock");
  let meta, msgs = [], closed = false, sig = "", lastDay = "";
  const seen = new Set();
  /* 폰 키보드가 올라와도 입력창이 가리지 않게: 보이는 화면(visualViewport) 높이에 맞춤 */
  const vv = window.visualViewport;
  const atBottom = () => list.scrollHeight - list.scrollTop - list.clientHeight < 90;
  const toBottom = () => { list.scrollTop = list.scrollHeight; };
  const fit = () => { if (!vv || closed) return; const keep = atBottom(); wrap.style.height = vv.height + "px"; wrap.style.top = vv.offsetTop + "px"; if (keep) toBottom(); };
  if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); fit(); }
  /* 폰 뒤로 가기 = 채팅 닫기. 대화 링크(?chat=)로 바로 연 경우는 닫으면 채팅 목록으로 */
  const direct = new URLSearchParams(location.search).get("chat") === id;
  if (!direct) { try { history.pushState({ yjc: id }, "", location.pathname + "?chat=" + encodeURIComponent(id)); } catch {} }
  const onPop = () => close(true);
  const onMsg = e => { const m = e.detail; if (closed || !meta || !m || m.inquiry_id !== id || seen.has(m.id)) return; add(m); if (m.sender !== me) C.read(id); };
  const onData = e => { if (e.detail && e.detail.what === "chatpoll") reload(); };
  const onVis = () => { if (document.visibilityState === "visible") reload(); };
  addEventListener("popstate", onPop); addEventListener("yogi-chat", onMsg); addEventListener("yogi-data", onData); document.addEventListener("visibilitychange", onVis);
  function close(fromPop) {
    if (closed) return; closed = true;
    removeEventListener("popstate", onPop); removeEventListener("yogi-chat", onMsg); removeEventListener("yogi-data", onData); document.removeEventListener("visibilitychange", onVis);
    if (vv) { vv.removeEventListener("resize", fit); vv.removeEventListener("scroll", fit); }
    wrap.remove(); if (!openSheet) document.documentElement.classList.remove("yjd-lock");
    if (room === api) room = null;
    if (fromPop !== true) {
      if (!direct) { try { history.back(); } catch {} }
      else {
        const host = /host\.html$/.test(location.pathname);
        try { const q = new URLSearchParams(location.search); q.delete("chat"); if (host) q.set("tab", "inbox"); const s = q.toString(); history.replaceState(null, "", location.pathname + (s ? "?" + s : "")); } catch {}
        if (host) { const tb = document.getElementById("manageTab"); if (tb && tb.getAttribute("aria-pressed") !== "true") tb.click(); const ib = document.getElementById("yjdInbox"); if (ib) ib.scrollIntoView({ block: "start" }); }
      }
    }
    C.refresh();
  }
  const api = { id, close };
  room = api;
  back.onclick = () => close(false);
  rep.onclick = () => report("inquiry", { id });
  wrap.addEventListener("keydown", e => { if (e.key === "Escape" && !openSheet) { e.preventDefault(); if (!menu.hidden) { menu.hidden = true; pic.focus(); } else close(false); } });
  function row(m) {
    const mine = m.sender === me;
    const r = el("div", "yjc-row" + (mine ? " me" : "") + (m._first ? " first" : "")); r.dataset.id = m.id;
    const bub = el("div", "yjc-bub");
    if (m._first) bub.append(el("small", "yjc-tag", "첫 문의"));
    if (m.photo_path || m._blob) {
      const im = el("img", "yjc-img"); im.alt = mine ? "보낸 사진" : "받은 사진";
      if (m._blob) im.src = m._blob; else im.dataset.path = m.photo_path;
      im.onclick = () => { if (im.src) window.open(im.src, "_blank", "noopener"); };
      bub.append(im);
    }
    if (m.body) bub.append(el("p", "", m.body));
    const t = el("time", "yjc-time", m._state === "sending" ? "보내는 중…" : m._state === "fail" ? "전송 실패" : hm(m.created_at));
    if (m.created_at) t.dateTime = m.created_at; if (m._state === "fail") t.classList.add("bad");
    r.append(bub, t);
    if (m._state === "fail") { const rb = el("button", "yjc-retry", "다시 보내기"); rb.type = "button"; rb.onclick = () => { askPush(); deliver(m); }; r.append(rb); }
    return r;
  }
  async function signPhotos() {
    const imgs = [...list.querySelectorAll("img[data-path]:not([src])")]; if (!imgs.length) return;
    try { const map = await C.photoUrls(imgs.map(i => i.dataset.path)); for (const i of imgs) if (map[i.dataset.path]) { const keep = atBottom(); i.onload = () => { if (keep) toBottom(); }; i.src = map[i.dataset.path]; } } catch {}
  }
  function add(m, quiet) {
    const keep = quiet || atBottom() || m.sender === me;
    seen.add(m.id); msgs.push(m);
    const k = dayKey(m.created_at); if (k && k !== lastDay) { lastDay = k; list.append(el("p", "yjc-day", k)); }
    list.append(row(m)); if (!quiet) signPhotos(); if (keep) toBottom();
  }
  function redraw(m) { if (closed) return; const old = list.querySelector('.yjc-row[data-id="' + m.id + '"]'); if (old) old.replaceWith(row(m)); }
  function paint(all) { list.replaceChildren(); lastDay = ""; seen.clear(); msgs = []; for (const m of all) add(m, true); signPhotos(); toBottom(); }
  const first = () => ({ id: "q-" + id, _first: true, sender: meta.owner ? meta.otherId : me, body: meta.firstBody + (meta.period ? "\n희망 기간: " + meta.period : ""), created_at: meta.created });
  async function reload() {
    if (closed || !meta) return;
    try {
      const rows = await C.messages(id); if (closed) return;
      const pend = msgs.filter(m => m._state && !rows.some(r => r.id === m.id));
      const all = [first(), ...rows, ...pend], s = all.map(m => m.id + (m._state || "")).join(",");
      if (s !== sig) { sig = s; paint(all); }
      C.read(id);
    } catch {}
  }
  async function deliver(m) {
    m._state = "sending"; redraw(m);
    try { const r = await C.send(id, { body: m.body, photo: m._file, mid: m.id }); Object.assign(m, r, { _state: null }); m._file = null; }
    catch (e) { m._state = "fail"; if (e && e.code === "size") toast("사진이 너무 커요. 다른 사진을 골라 주세요."); else if (e && e.code === "type") toast("사진 파일만 보낼 수 있어요."); }
    redraw(m);
  }
  function sendNew(body, file) {
    const m = { id: C.newId(), inquiry_id: id, sender: me, body, photo_path: null, created_at: new Date().toISOString(), _state: "sending", _file: file || null, _blob: file ? URL.createObjectURL(file) : "" };
    add(m); toBottom(); deliver(m);
  }
  const grow = () => { ta.style.height = "auto"; ta.style.height = Math.min(120, ta.scrollHeight + 4) + "px"; };
  ta.addEventListener("input", grow);
  ta.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !matchMedia("(pointer: coarse)").matches) { e.preventDefault(); go.click(); } });
  form.onsubmit = e => { e.preventDefault(); askPush(); const v = ta.value.trim(); if (!v) { ta.focus(); return; } ta.value = ""; grow(); sendNew(v.slice(0, 1000), null); ta.focus(); };
  pic.onclick = () => { askPush(); menu.hidden = !menu.hidden; pic.setAttribute("aria-expanded", String(!menu.hidden)); if (!menu.hidden) ma.focus(); };
  ma.onclick = () => { menu.hidden = true; pic.setAttribute("aria-expanded", "false"); fa.click(); };
  mc.onclick = () => { menu.hidden = true; pic.setAttribute("aria-expanded", "false"); fc.click(); };
  const pick = inp => () => { const f = inp.files && inp.files[0]; inp.value = ""; menu.hidden = true; if (!f) return; if (!/^image\//.test(f.type || "")) { toast("사진 파일만 보낼 수 있어요."); return; } if (f.size > 40 * 1024 * 1024) { toast("사진이 너무 커요. 다른 사진을 골라 주세요."); return; } sendNew("", f); };
  fa.onchange = pick(fa); fc.onchange = pick(fc);
  (async () => {
    try { meta = await C.thread(id); } catch { meta = undefined; }
    if (closed) return;
    if (!meta) {
      const gone = meta === null; nm.textContent = gone ? "볼 수 없는 대화예요" : "대화를 불러오지 못했어요"; safe.hidden = true;
      list.append(el("p", "yjc-none", gone ? "볼 수 없는 대화예요. 이 대화에 참여한 회원만 볼 수 있어요." : "잠시 후 다시 열어 주세요."));
      return;
    }
    nm.textContent = meta.other; st.textContent = (meta.owner ? "내 공간에 문의한 분 · " : "공간 주인 · ") + meta.spaceTitle; rep.hidden = false; form.hidden = false;
    card.replaceChildren(thumb(meta.spacePhoto, meta.spaceTitle)); const ct = el("span", "yjc-card-t"); ct.append(el("b", "", meta.spaceTitle), el("small", "", meta.spaceOpen ? "공간 보기 ›" : "지금은 내려간 공간이에요")); card.append(ct);
    if (meta.spaceOpen) card.href = "map.html?space=sv-" + encodeURIComponent(meta.spaceId); card.hidden = false;
    if (meta.owner && meta.contact) safe.after(el("p", "yjc-contact", "문의한 분이 남긴 연락처(" + meta.method + "): " + meta.contact));
    let rows = []; try { rows = await C.messages(id); } catch {}
    if (closed) return;
    const all = [first(), ...rows]; sig = all.map(m => m.id).join(","); paint(all); C.read(id);
    if (!matchMedia("(pointer: coarse)").matches) ta.focus();
  })();
  return api;
}
/* 대화 링크(…/host.html?chat=<id>): 로그인 전이면 바로 로그인 시트 → 로그인 뒤 그 대화방(카카오 로그인은 같은 주소로 돌아옴) */
function bootChat() {
  const id = new URLSearchParams(location.search).get("chat");
  if (!id || !/^[0-9a-f-]{36}$/i.test(id) || !D().enabled) return;
  Promise.resolve(D().ready).then(() => {
    if (!live()) return;
    if (D().user) { openChat(id); return; }
    login("chat");
    const on = e => { if (e.detail && e.detail.what === "auth" && D().user) { removeEventListener("yogi-data", on); openChat(id); } };
    addEventListener("yogi-data", on);
  });
}
/* (R56: 지금은 등록 때 부르지 않음 — 카톡 알림 동의는 선택) 등록 제출 직전에 현재 계정의 동의를 확인한다. */
function kakaoConsent() {
  return sheet("카톡 알림 켜기", b => {
    b.append(el("p", "yjd-lead", "문의가 오면 카톡으로 바로 알려 드려요"),
      el("p", "yjd-hint", "선택이에요(공간을 올리는 분께 권해요). 카카오 화면에서 ‘카카오톡 메시지 전송’에 동의하면 하던 화면으로 돌아와요."));
    const go = el("button", "yjd-main", "카카오로 동의하기"); go.type = "button";
    go.onclick = async () => { go.disabled = true; try { await D().signIn("kakao"); } catch { go.disabled = false; toast("카카오 화면을 열지 못했어요. 잠시 후 다시 눌러 주세요."); } };
    b.append(go);
  }, { id: "yjdKakaoMsg" });
}
async function checkRegistration() {
  const d = D();
  if (!d.configured) return true;
  await d.ready;
  if (!d.online) {
    toast("서버에 연결하지 못했어요. 작성한 내용을 두고 잠시 후 다시 눌러 주세요.");
    return false;
  }
  if (!(await requireLogin("register"))) return false;
  const state = await d.kakaoConsentStatus();
  if (state === "required") kakaoConsent();
  if (state === "unavailable") toast("카톡 알림 동의를 확인하지 못했어요. 잠시 후 다시 눌러 주세요.");
  if (state === "ready") askPush();
  return state === "ready";
}

/* ── 구해요 카드에 신고 버튼(board.js에서 부름) ── */
function wantCard(w, foot) { if (foot) foot.append(reportBtn("want", w, "small")); }

/* 서버 모드에서 '이 기기에만 저장' 문구 바꾸기 */
function wording() {
  if (!live()) return;
  const set = (sel, text) => { const n = document.querySelector(sel); if (n) n.textContent = text; };
  set(".host-page footer > span:not(.yj-brand)", "요기조기는 주인과 직접 연락하는 직거래 서비스예요. 수수료는 없어요.");
  set(".host-guide .guide-note", "등록하면 로그인한 계정으로 올라가요.");
  set("#managePanel .host-panel-head p", "올린 공간을 확인하고 고칠 수 있어요.");
  set(".bd-note p", "올린 글은 모두에게 보여요. 정확한 주소는 올라가지 않아요.");
}
function mount() {
  mountAccount(); mountInbox(); bootChat();
  if (D().enabled) D().ready.then(wording);
  const copyFields = [...document.querySelectorAll("[data-site-copy]")];
  if (copyFields.length && D().publicSiteContent) D().publicSiteContent().then(copy => {
    if (!copy) return;
    for (const node of copyFields) {
      const key = node.dataset.siteCopy;
      const value = typeof copy[key] === "string" ? copy[key].trim() : "";
      /* R57: 예전 기본 문구(시간 대여로 읽힘)가 서버에 남아 있으면 새 HTML 문구를 그대로 둠 — 운영 관리에서 새로 게시하면 그 값이 보임 */
      if (key === "intro" && /필요한 시간만큼/.test(value)) continue;
      if (value && node.textContent !== value) node.textContent = value;
      if (key === "notice") node.hidden = !value;
    }
  }).catch(() => {});
  /* 탐색 화면: 서버 공간이 있으면 '예시 공간이에요' 안내를 바꿈 */
  /* 12/20op: 공유 링크(map.html?space=sv-…)의 공간이 숨겨졌거나 지워졌으면 조용히 안내 */
  const want = new URLSearchParams(location.search).get("space");
  if (want && /^sv-/.test(want) && D().enabled) {
    const once = e => {
      if (!(e.detail && e.detail.what === "spaces")) return;
      removeEventListener("yogi-data", once);
      if (!D().spaces().some(f => f.id === want)) setTimeout(() => toast("이 공간은 지금 볼 수 없어요."), 300);
    };
    addEventListener("yogi-data", once);
  }
  const sn = document.querySelector(".sample-note");
  /* 12/20p1: 예시 공간을 숨겨서 안내 문구도 안 띄움 */
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
/* 1220kk: 로그인에서 돌아왔는데 주소에 오류가 붙어 있었으면 로그인 창에 쉬운 말로 보여 줌 */
const bootErr = () => { const d = D(), ae = d.takeAuthError && d.takeAuthError(); if (ae) Promise.resolve(d.ready).then(() => login(null, { error: ae })); };
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootErr); else bootErr();

window.YogiUI = { NOTICE, login, requireLogin, inquiry, ask, report, detail, checkRegistration, wantCard, toast, account, openChat };
})();
