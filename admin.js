/* 요기조기 운영 화면 — admin.js (12/20op)
   - 운영자 판단은 서버 is_admin()(YogiData.isAdmin). 아니면 '권한이 없어요'만 보이고 목록은 하나도 안 읽음.
   - 운영 메뉴와 하위 카테고리는 서버 권한 확인 후 표시한다. */
(() => {
"use strict";
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const D = () => window.YogiData;
const toast = m => { if (window.YogiUI && YogiUI.toast) YogiUI.toast(m); };
const day = iso => { const d = new Date(iso); return isNaN(d) ? "" : d.toLocaleDateString("ko-KR", { year: "2-digit", month: "numeric", day: "numeric" }); };
const TYPE = { space: "공간", want: "구해요", inquiry: "문의" };
const state = $("adState"), app = $("adApp"), panel = $("adPanel");
let tab = "overview", seq = 0, canLeave = null;
const filters = { spaces: "all", wants: "all" };

function show(msg, btn) {
  app.hidden = true; state.hidden = false; state.replaceChildren(el("span", "", msg));
  if (btn) state.append(el("br"), btn);
}

/* 지우기 확인창 */
function confirmBox(title, text, yes = "지우기") {
  const dlg = $("adConfirm");
  $("adConfirmTitle").textContent = title; $("adConfirmText").textContent = text; $("adConfirmYes").textContent = yes;
  return new Promise(res => {
    const done = () => { dlg.removeEventListener("close", done); res(dlg.returnValue === "yes"); };
    dlg.returnValue = ""; dlg.addEventListener("close", done);
    dlg.showModal(); dlg.querySelector('button[value="no"]').focus();
  });
}

/* 버튼 하나 = 동작 하나. 누르는 동안 막고, 실패하면 알림 */
function act(label, cls, fn) {
  const b = el("button", "ad-btn" + (cls ? " " + cls : ""), label); b.type = "button";
  b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { toast((e && e.code === "admin") ? "권한이 없어요." : (e && e.code === "P0001" && e.message) ? e.message : "처리하지 못했어요. 잠시 후 다시 눌러 주세요."); } finally { b.disabled = false; } };
  return b;
}
function seg(key, opts) {
  const s = el("div", "ad-seg"); s.setAttribute("role", "group"); s.setAttribute("aria-label", "보기");
  for (const [v, t] of opts) { const b = el("button", "", t); b.type = "button"; b.setAttribute("aria-pressed", String(filters[key] === v)); b.onclick = () => { filters[key] = v; draw(); }; s.append(b); }
  return s;
}
function item(off) { return el("li", "ad-item" + (off ? " off" : "")); }
function top(...parts) { const t = el("div", "ad-top"); t.append(...parts); return t; }
function time(iso) { const t = el("time", "", day(iso)); t.dateTime = iso || ""; return t; }
function title(text, href) { const h = el("p", "ad-title"); if (href) { const a = el("a", "", text); a.href = href; a.target = "_blank"; a.rel = "noopener"; h.append(a); } else h.textContent = text; return h; }
function empty(text) { return el("p", "ad-empty", text); }

/* ── 신고 ── */
async function reports(my) {
  const rows = await D().admin.reports(); if (my !== seq) return;
  const open = rows.filter(r => !r.done).length;
  const list = rows.filter(r => tab === "reports" ? !r.done : r.done);
  const box = el("ul", "ad-list");
  for (const r of list) {
    const li = item(r.done);
    const tags = [el("span", "ad-tag", TYPE[r.type] || r.type), el("span", "ad-tag pink", r.reason)];
    if (r.hidden) tags.push(el("span", "ad-tag gray", "숨김"));
    li.append(top(...tags, time(r.created)), title(r.label, r.link), el("p", "ad-meta", "신고한 사람: " + r.reporter));
    if (r.detail) li.append(el("p", "ad-meta", "내용: " + r.detail));
    const row = el("div", "ad-row");
    if (!r.done) row.append(act("처리완료", "main", async () => { await D().admin.setReport(r.id, true); toast("처리완료로 옮겼어요."); draw(); }));
    else row.append(act("다시 접수로", "", async () => { await D().admin.setReport(r.id, false); draw(); }));
    if (r.exists && !r.hidden && (r.type === "space" || r.type === "want"))
      row.append(act("이 " + (r.type === "want" ? "글" : "공간") + " 숨기기", "", async () => { await D().admin.setHidden(r.type, r.targetId, true); toast("숨겼어요. 다른 사람에게 안 보여요."); draw(); }));
    li.append(row); box.append(li);
  }
  panel.replaceChildren(el("p", "ad-meta", "접수 " + open + "건 · 완료 " + (rows.length - open) + "건"),
    list.length ? box : empty(tab === "reports" ? "접수된 신고가 없어요." : "처리한 신고가 없어요."));
}

/* ── 공간 ── */
async function spaces(my) {
  const rows = await D().admin.spaces(); if (my !== seq) return;
  const hid = rows.filter(r => r.hidden).length;
  const list = rows.filter(r => filters.spaces === "hidden" ? r.hidden : true);
  const box = el("ul", "ad-list");
  for (const r of list) {
    const li = item(r.hidden);
    const tags = [el("span", "ad-tag", r.form || "공간")];
    if (r.hidden) tags.push(el("span", "ad-tag gray", "숨김"));
    if (r.status !== "open") tags.push(el("span", "ad-tag gray", "주인이 내림"));
    li.append(top(...tags, time(r.created)), title(r.title, r.hidden ? "" : r.link), el("p", "ad-meta", r.address + " · " + r.owner));
    const row = el("div", "ad-row");
    row.append(act(r.hidden ? "다시 보이기" : "숨기기", r.hidden ? "main" : "", async () => { await D().admin.setHidden("space", r.id, !r.hidden); toast(r.hidden ? "다시 보여요." : "숨겼어요. 다른 사람에게 안 보여요."); draw(); }));
    row.append(act("삭제", "danger", async () => {
      if (!(await confirmBox("이 공간을 지울까요?", "‘" + r.title + "’ 공간과 사진이 지워지고 되돌릴 수 없어요. 잠깐 가리려면 ‘숨기기’를 쓰세요."))) return;
      await D().admin.remove("space", r.id); toast("지웠어요."); draw();
    }));
    li.append(row); box.append(li);
  }
  panel.replaceChildren(seg("spaces", [["all", "전체 " + rows.length], ["hidden", "숨김 " + hid]]), list.length ? box : empty(filters.spaces === "hidden" ? "숨긴 공간이 없어요." : "올라온 공간이 없어요."));
  if (rows.length >= 500) panel.append(el("p", "ad-more", "최근 500개까지 보여요."));
}

/* ── 구해요 ── */
async function wants(my) {
  const rows = await D().admin.wants(); if (my !== seq) return;
  const hid = rows.filter(r => r.hidden).length;
  const list = rows.filter(r => filters.wants === "hidden" ? r.hidden : true);
  const box = el("ul", "ad-list");
  for (const r of list) {
    const li = item(r.hidden);
    const tags = [el("span", "ad-tag", r.where)];
    if (r.hidden) tags.push(el("span", "ad-tag gray", "숨김"));
    if (r.status !== "open") tags.push(el("span", "ad-tag gray", "마감"));
    li.append(top(...tags, time(r.created)), title(r.text), el("p", "ad-meta", [r.form, r.use, r.period].filter(Boolean).join(" · ") + " · " + r.author));
    const row = el("div", "ad-row");
    row.append(act(r.hidden ? "다시 보이기" : "숨기기", r.hidden ? "main" : "", async () => { await D().admin.setHidden("want", r.id, !r.hidden); toast(r.hidden ? "다시 보여요." : "숨겼어요. 다른 사람에게 안 보여요."); draw(); }));
    row.append(act("삭제", "danger", async () => {
      if (!(await confirmBox("이 글을 지울까요?", "‘" + r.text + "’ 글이 지워지고 되돌릴 수 없어요."))) return;
      await D().admin.remove("want", r.id); toast("지웠어요."); draw();
    }));
    li.append(row); box.append(li);
  }
  panel.replaceChildren(seg("wants", [["all", "전체 " + rows.length], ["hidden", "숨김 " + hid]]), list.length ? box : empty(filters.wants === "hidden" ? "숨긴 글이 없어요." : "올라온 글이 없어요."));
}

/* ── 회원 ── */
async function members(my) {
  const all = await D().admin.members(); if (my !== seq) return;
  const rows = tab === "roles" ? all.filter(r => r.isAdmin) : all;
  const box = el("ul", "ad-list");
  for (const r of rows) {
    const li = item(r.banned);
    const tags = [];
    if (r.me) tags.push(el("span", "ad-tag pink", "나"));
    if (r.isAdmin) tags.push(el("span", "ad-tag pink", "운영자"));
    if (r.banned) tags.push(el("span", "ad-tag", "차단됨"));
    li.append(top(...tags, el("span", "", "가입 " + day(r.created))), title(r.nickname));
    if (!r.me) {
      const row = el("div", "ad-row");
      row.append(act(r.isAdmin ? "운영자 해제" : "운영자로 지정", r.isAdmin ? "" : "main", async () => {
        const ok = r.isAdmin
          ? await confirmBox("‘" + r.nickname + "’ 님을 운영자에서 뺄까요?", "더 이상 신고 처리·공간 숨기기·회원 차단을 할 수 없어요.", "해제")
          : await confirmBox("‘" + r.nickname + "’ 님을 운영자로 지정할까요?", "신고 처리·공간 숨기기·회원 차단을 할 수 있게 돼요.", "지정");
        if (!ok) return;
        await D().admin.setAdmin(r.id, !r.isAdmin); toast(r.isAdmin ? "운영자에서 뺐어요." : "운영자로 지정했어요."); draw();
      }));
      row.append(act(r.banned ? "차단 풀기" : "차단", r.banned ? "main" : "danger", async () => {
        if (!r.banned && !(await confirmBox("‘" + r.nickname + "’ 님을 차단할까요?", "차단하면 공간·구해요 글·문의를 새로 올릴 수 없어요. 이미 올린 건 그대로라, 필요하면 따로 숨겨 주세요.", "차단"))) return;
        await D().admin.setBanned(r.id, !r.banned); toast(r.banned ? "차단을 풀었어요." : "차단했어요."); draw();
      }));
      li.append(row);
    }
    box.append(li);
  }
  panel.replaceChildren(el("p", "ad-more", "회원 " + rows.length + "명"), rows.length ? box : empty("아직 회원이 없어요."));
}

const SECTIONS = {
  home: {
    title: "홈", revision: "revision", help: "공란은 기본 문구를 사용해요.",
    fields: [
      ["headline_first", "홈 제목 첫 줄", 24, "비어 있는 곳,"],
      ["headline_second", "홈 제목 둘째 줄", 24, "필요한 곳으로."],
      ["intro", "홈 소개 문구", 120, "남는 공간은 빌려주고, 필요한 공간은 필요한 시간만큼 빌려 쓰세요."],
    ],
  },
  notice: {
    title: "공지", revision: "notice_revision", help: "홈에 표시할 공지예요. 비운 뒤 게시하면 숨겨져요.",
    fields: [["notice", "공지 문구", 160, ""]],
  },
};

function matches(section, a, b) {
  return SECTIONS[section].fields.every(([key]) => a[key] === b[key]);
}

function showCopy(container, section, values) {
  const copy = SECTIONS[section].fields.map(([key, , , fallback]) => values[key] || fallback);
  if (section === "notice") {
    container.append(copy[0] ? el("p", "ad-preview-notice", copy[0]) : el("p", "ad-meta", "표시할 공지가 없어요."));
    return;
  }
  container.append(el("p", "ad-title", copy[0]), el("p", "ad-title", copy[1]), el("p", "ad-meta", copy[2]));
}

async function content(my) {
  const section = tab, def = SECTIONS[section];
  const loaded = await D().admin.siteContent();
  if (my !== seq) return;
  if (!loaded.draft || !loaded.published) throw Error("Missing content rows");
  let draft = loaded.draft, published = loaded.published, busy = false;
  const edit = el("div", "ad-item ad-content");
  const labels = el("div", "ad-fields");
  const preview = el("section", "ad-item ad-copy-preview");
  const current = el("section", "ad-item ad-copy-preview");
  preview.setAttribute("aria-label", def.title + " 미리보기");
  current.setAttribute("aria-label", "현재 공개 " + def.title);
  const fields = Object.fromEntries(def.fields.map(([key, label, max, fallback]) => {
    const wrapper = el("label", "ad-field");
    const input = el(max > 24 ? "textarea" : "input");
    input.maxLength = max;
    input.value = draft[key];
    if (fallback) input.placeholder = "기본 문구 사용";
    wrapper.append(el("span", "", label), input);
    labels.append(wrapper);
    return [key, input];
  }));
  const status = el("p", "ad-meta");
  status.setAttribute("role", "status");
  const values = () => Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value.trim()]));
  const dirty = () => !matches(section, values(), draft);
  const save = el("button", "ad-btn", "초안 저장");
  const publish = el("button", "ad-btn main", "게시");
  function refresh() {
    preview.replaceChildren(el("h2", "", "미리보기"));
    showCopy(preview, section, values());
    current.replaceChildren(el("h2", "", "현재 공개 " + def.title));
    showCopy(current, section, published);
    const differs = !matches(section, draft, published);
    status.textContent = dirty() ? "저장하지 않은 변경이 있어요." : differs
      ? "초안을 저장했어요. 아직 공개되지 않았어요." : "저장한 초안과 현재 공개 문구가 같아요.";
    save.disabled = busy || !dirty();
    publish.disabled = busy || dirty() || !differs;
    for (const input of Object.values(fields)) input.readOnly = busy;
  }
  function bind(button, action) {
    button.onclick = async () => {
      busy = true;
      refresh();
      let failure = "";
      try { await action(); }
      catch (e) {
        failure = e?.code === "PT409" ? "다른 화면에서 초안이 바뀌었어요. 다시 열어 확인해 주세요." : "저장 또는 게시에 실패했어요. 입력한 내용은 남아 있어요.";
      } finally {
        busy = false;
        refresh();
        if (failure) status.textContent = failure;
      }
    };
  }
  bind(save, async () => {
    const saved = values();
    const revision = await D().admin.saveSiteDraft(section, saved, draft[def.revision]);
    draft = { ...draft, ...saved, [def.revision]: revision };
    toast("초안을 저장했어요.");
  });
  bind(publish, async () => {
    if (!(await confirmBox(def.title + " 문구를 게시할까요?", "저장한 초안을 공개 홈에 반영해요.", "게시"))) return;
    await D().admin.publishSiteDraft(section, draft[def.revision]);
    published = { ...draft };
    toast(def.title + " 문구를 게시했어요.");
  });
  for (const input of Object.values(fields)) input.addEventListener("input", refresh);
  canLeave = () => !busy && (!dirty() || confirmBox("저장하지 않은 변경이 있어요.", "이 화면을 나가면 입력한 내용이 사라져요.", "나가기"));
  const row = el("div", "ad-row");
  row.append(save, publish);
  edit.append(el("p", "ad-meta", def.help), labels, row, status);
  panel.replaceChildren(edit, preview, current);
  refresh();
}

async function overview(my) {
  const results = await Promise.allSettled([D().admin.siteContent(), D().admin.operationsCounts()]);
  if (my !== seq) return;
  const content = results[0].value, counts = results[1].value;
  const box = el("div", "ad-summary");
  for (const section of Object.keys(SECTIONS)) {
    const label = content?.draft && content?.published
      ? matches(section, content.draft, content.published) ? "변경 없음" : "게시 대기" : "조회 실패";
    box.append(summaryLink(section, SECTIONS[section].title + " 콘텐츠", label));
  }
  box.append(summaryLink("reports", "미처리 신고", counts ? counts.unresolved_reports + "건" : "조회 실패"),
    summaryLink("photos", "사진 점검", counts ? counts.legacy_photos + "개" : "조회 실패"));
  panel.replaceChildren(box);
}

function summaryLink(key, label, count) {
  const link = navLink(key, label);
  link.append(el("strong", "", count));
  return link;
}

async function photos(my) {
  const counts = await D().admin.operationsCounts();
  if (my !== seq) return;
  panel.replaceChildren(el("p", "ad-state", "기존 경로 사진 " + counts.legacy_photos + "개"),
    el("p", "ad-meta", "이 화면에서는 사진 현황을 확인할 수 있어요."));
}

async function historyView(my) {
  const rows = await D().admin.contentHistory();
  if (my !== seq) return;
  if (!rows.length) { panel.replaceChildren(empty("기록된 콘텐츠 게시가 없어요.")); return; }
  const box = el("ul", "ad-list");
  for (const row of rows) {
    const entry = item(false);
    const detail = el("details");
    detail.append(el("summary", "", "게시 전후 문구"), el("p", "ad-meta", "게시 전"));
    showCopy(detail, row.section, row.before_content);
    detail.append(el("p", "ad-meta", "게시 후"));
    showCopy(detail, row.section, row.published_content);
    entry.append(top(el("span", "ad-tag", SECTIONS[row.section].title), el("span", "", "버전 " + row.revision), time(row.published_at)), detail);
    box.append(entry);
  }
  panel.replaceChildren(box, el("p", "ad-more", "최근 게시 50건까지"));
}

const GROUPS = [
  ["웹 콘텐츠", [["home", "홈", content], ["notice", "공지", content], ["legal", "이용약관·개인정보처리방침"], ["links", "메뉴·링크"]]],
  ["매물 운영", [["spaces", "공간", spaces], ["wants", "구해요", wants], ["photos", "사진 점검", photos]]],
  ["신고·문의", [["reports", "신고 접수", reports], ["in-progress", "신고 처리 중"], ["done", "신고 완료", reports], ["support", "고객 문의"]]],
  ["회원·권한", [["members", "회원", members], ["roles", "운영자 권한", members]]],
  ["변경 이력", [["history", "콘텐츠 게시", historyView], ["listing-history", "매물 조치"], ["roles-history", "권한 변경"]]],
];
const VIEWS = Object.fromEntries([["overview", "운영 현황", overview], ...GROUPS.flatMap(([, links]) => links)]
  .map(([id, label, render]) => [id, { label, render }]));
const Aliases = { content: "home" };
function navLink(key, label, active = false) {
  const link = el("a", "ad-nav-link", label);
  link.href = "#" + key;
  if (active) link.setAttribute("aria-current", "page");
  link.addEventListener("click", event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    pick(key, true);
  });
  return link;
}

function showNavigation() {
  const navigation = $("adNavigation");
  navigation.replaceChildren(navLink("overview", VIEWS.overview.label, tab === "overview"));
  for (const [label, links] of GROUPS) {
    const group = el("details", "ad-nav-group");
    group.open = links.some(([key]) => key === tab);
    group.append(el("summary", "", label));
    for (const [key, name, render] of links) {
      if (render) group.append(navLink(key, name, tab === key));
      else group.append(el("span", "ad-nav-pending", name + " · 준비 중"));
    }
    navigation.append(group);
  }
}

async function draw() {
  const my = ++seq;
  canLeave = null;
  if (!panel.firstChild) panel.append(el("p", "ad-empty", "불러오는 중…"));
  try { await VIEWS[tab].render(my); }
  catch (e) {
    if (my !== seq) return;
    if (e?.code === "admin") { show("권한이 없어요."); return; }
    panel.replaceChildren(empty("불러오지 못했어요. 잠시 후 다시 열어 주세요."));
  }
}

async function pick(key, focus = false) {
  if (canLeave && !(await canLeave())) return;
  tab = key;
  showNavigation();
  const heading = $("adViewTitle");
  heading.textContent = VIEWS[tab].label;
  panel.replaceChildren();
  history.replaceState(null, "", "#" + tab);
  if (focus) heading.focus();
  draw();
}

let started = false, accountCheck = 0;
async function check() {
  const checkId = ++accountCheck;
  const d = D();
  if (!d || !d.configured) { show("서버가 연결되지 않아 운영 화면을 쓸 수 없어요."); return; }
  await d.ready;
  if (checkId !== accountCheck) return;
  if (!d.online) { show("서버에 연결하지 못했어요. 잠시 후 다시 열어 주세요."); return; }
  if (!d.user) {
    const b = el("button", "ad-btn main", "로그인"); b.type = "button"; b.onclick = () => window.YogiUI && YogiUI.login();
    show("운영자 계정으로 로그인해 주세요.", b); started = false; return;
  }
  const uid = d.user.id;
  const allowed = await d.isAdmin();
  if (checkId !== accountCheck || d.user?.id !== uid) return;
  if (!allowed) { show("권한이 없어요."); started = false; return; }
  state.hidden = true; app.hidden = false;
  if (!started) {
    started = true;
    const hash = location.hash.slice(1);
    const key = Object.hasOwn(Aliases, hash) ? Aliases[hash] : hash;
    pick(Object.hasOwn(VIEWS, key) && VIEWS[key].render ? key : "overview");
  }
}
addEventListener("yogi-data", e => {
  if (e.detail?.what !== "auth") return;
  ++seq; started = false; canLeave = null; panel.replaceChildren();
  show("확인하는 중…"); check();
});
check();
})();
