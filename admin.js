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
const queries = new Map();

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
function item(off) { return el("li", "ad-item" + (off ? " off" : "")); }
function top(...parts) { const t = el("div", "ad-top"); t.append(...parts); return t; }
function time(iso) { const t = el("time", "", day(iso)); t.dateTime = iso || ""; return t; }
function title(text, href) { const h = el("p", "ad-title"); if (href) { const a = el("a", "", text); a.href = href; a.target = "_blank"; a.rel = "noopener"; h.append(a); } else h.textContent = text; return h; }
function empty(text) { return el("p", "ad-empty", text); }

function records(rows, { label, describe, render, filters = [], noResults, limit }) {
  const query = queries.get(tab) || { text: "", status: "all" };
  queries.set(tab, query);
  const tools = el("div", "ad-list-tools");
  const search = el("input");
  search.type = "search";
  search.value = query.text;
  const searchLabel = el("label", "ad-field");
  searchLabel.append(el("span", "", label), search);
  tools.append(searchLabel);
  let status;
  if (filters.length) {
    status = el("select");
    status.setAttribute("aria-label", "상태");
    for (const [value, name] of [["all", "전체"], ...filters]) {
      const option = el("option", "", name);
      option.value = value;
      status.append(option);
    }
    status.value = query.status;
    const statusLabel = el("label", "ad-field");
    statusLabel.append(el("span", "", "상태"), status);
    tools.append(statusLabel);
  }
  const total = el("p", "ad-more");
  total.setAttribute("role", "status");
  const list = el("div", "ad-results");
  function apply() {
    query.text = search.value;
    query.status = status?.value || "all";
    const keyword = query.text.trim().toLowerCase();
    const filter = filters.find(([value]) => value === query.status)?.[2];
    const visible = rows.filter(row => (!filter || filter(row)) && describe(row).join(" ").toLowerCase().includes(keyword));
    const items = el("ul", "ad-list");
    items.append(...visible.map(render));
    total.textContent = "결과 " + visible.length + "건 · 조회 " + rows.length + "건";
    if (limit && rows.length >= limit) total.textContent += " · 최근 " + limit + "건 기준";
    list.replaceChildren(visible.length ? items : empty(rows.length ? "검색 조건에 맞는 항목이 없어요." : noResults));
  }
  search.addEventListener("input", apply);
  status?.addEventListener("change", apply);
  apply();
  panel.replaceChildren(tools, total, list);
}

/* ── 신고 ── */
async function reports(my) {
  const rows = await D().admin.reports(); if (my !== seq) return;
  const list = rows.filter(r => tab === "reports" ? !r.done : r.done);
  records(list, { label: "신고 대상·사유 검색", describe: r => [r.label, r.reason, r.detail],
    noResults: tab === "reports" ? "접수된 신고가 없어요." : "처리한 신고가 없어요.",
    filters: Object.entries(TYPE).map(([key, name]) => [key, name, row => row.type === key]),
    render: r => {
    const li = item(r.done);
    const tags = [el("span", "ad-tag", TYPE[r.type] || r.type), el("span", "ad-tag pink", r.reason)];
    if (r.hidden) tags.push(el("span", "ad-tag gray", "숨김"));
    li.append(top(...tags, time(r.created)), title(r.label, r.link), el("p", "ad-meta", "신고한 사람: " + r.reporter));
    if (r.detail) li.append(el("p", "ad-meta", "내용: " + r.detail));
    const row = el("div", "ad-row");
    if (!r.done) row.append(act("처리완료", "main", async () => { await D().admin.setReport(r.id, true); toast("처리완료로 옮겼어요."); if (my === seq) draw(); }));
    else row.append(act("다시 접수로", "", async () => { await D().admin.setReport(r.id, false); if (my === seq) draw(); }));
    if (r.exists && !r.hidden && (r.type === "space" || r.type === "want"))
      row.append(act("이 " + (r.type === "want" ? "글" : "공간") + " 숨기기", "", async () => {
        if (r.type === "space") {
          await D().admin.setSpaceVisibility({id:r.targetId,hidden:false}, true, ("신고 확인 · " + r.reason).slice(0,200));
        } else await D().admin.setHidden(r.type, r.targetId, true);
        toast("숨겼어요. 다른 사람에게 안 보여요.");
        if (my === seq) draw();
      }));
    li.append(row); return li;
  } });
}

/* ── 공간 ── */
async function spaces(my) {
  const rows = await D().admin.spaces(); if (my !== seq) return;
  records(rows, { label: "공간명·주소·등록자 검색", describe: r => [r.title, r.address, r.owner], limit: 500,
    noResults: "올라온 공간이 없어요.",
    filters: [["public", "공개", r => !r.hidden && r.status === "open"], ["hidden", "숨김", r => r.hidden], ["closed", "등록자가 내림", r => !r.hidden && r.status !== "open"]],
    render: r => {
    const li = item(r.hidden);
    const tags = [el("span", "ad-tag", r.form || "공간")];
    if (r.hidden) tags.push(el("span", "ad-tag gray", "숨김"));
    if (r.status !== "open") tags.push(el("span", "ad-tag gray", "주인이 내림"));
    li.append(top(...tags, time(r.created)), title(r.title, r.hidden ? "" : r.link), el("p", "ad-meta", r.address + " · " + r.owner));
    const row = el("div", "ad-row");
    const reason = el("input"); reason.maxLength = 200;
    const reasonLabel = el("label", "ad-field"); reasonLabel.append(el("span", "", "조치 사유"), reason);
    const action = act(r.hidden ? "다시 보이기" : "숨기기", r.hidden ? "main" : "", async () => {
      if (!reason.value.trim()) { toast("조치 사유를 입력해 주세요."); reason.focus(); return; }
      await D().admin.setSpaceVisibility(r, !r.hidden, reason.value.trim());
      toast(r.hidden ? "숨김을 해제했어요." : "숨겼어요. 다른 사람에게 안 보여요.");
      if (my === seq) draw();
    });
    li.append(reasonLabel);
    row.append(action);
    row.append(act("삭제", "danger", async () => {
      if (!(await confirmBox("이 공간을 지울까요?", "‘" + r.title + "’ 공간과 사진이 지워지고 되돌릴 수 없어요. 잠깐 가리려면 ‘숨기기’를 쓰세요."))) return;
      await D().admin.remove("space", r.id); toast("지웠어요."); if (my === seq) draw();
    }));
    li.append(row); return li;
  } });
}

/* ── 구해요 ── */
async function wants(my) {
  const rows = await D().admin.wants(); if (my !== seq) return;
  records(rows, { label: "글·지역·작성자 검색", describe: r => [r.text, r.where, r.author], limit: 500,
    noResults: "올라온 글이 없어요.",
    filters: [["public", "공개", r => !r.hidden && r.status === "open"], ["hidden", "숨김", r => r.hidden], ["closed", "마감", r => !r.hidden && r.status !== "open"]],
    render: r => {
    const li = item(r.hidden);
    const tags = [el("span", "ad-tag", r.where)];
    if (r.hidden) tags.push(el("span", "ad-tag gray", "숨김"));
    if (r.status !== "open") tags.push(el("span", "ad-tag gray", "마감"));
    li.append(top(...tags, time(r.created)), title(r.text), el("p", "ad-meta", [r.form, r.use, r.period].filter(Boolean).join(" · ") + " · " + r.author));
    const row = el("div", "ad-row");
    row.append(act(r.hidden ? "다시 보이기" : "숨기기", r.hidden ? "main" : "", async () => { await D().admin.setHidden("want", r.id, !r.hidden); toast(r.hidden ? "다시 보여요." : "숨겼어요. 다른 사람에게 안 보여요."); if (my === seq) draw(); }));
    row.append(act("삭제", "danger", async () => {
      if (!(await confirmBox("이 글을 지울까요?", "‘" + r.text + "’ 글이 지워지고 되돌릴 수 없어요."))) return;
      await D().admin.remove("want", r.id); toast("지웠어요."); if (my === seq) draw();
    }));
    li.append(row); return li;
  } });
}

/* ── 회원 ── */
async function members(my) {
  const all = await D().admin.members(); if (my !== seq) return;
  const rows = tab === "roles" ? all.filter(r => r.isAdmin) : all;
  records(rows, { label: "닉네임 검색", describe: r => [r.nickname], limit: 1000,
    noResults: "조회된 회원이 없어요.",
    filters: tab === "roles" ? [] : [["active", "이용 중", r => !r.banned], ["banned", "차단됨", r => r.banned], ["admin", "운영자", r => r.isAdmin]],
    render: r => {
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
        await D().admin.setAdmin(r.id, !r.isAdmin); toast(r.isAdmin ? "운영자에서 뺐어요." : "운영자로 지정했어요."); if (my === seq) draw();
      }));
      row.append(act(r.banned ? "차단 풀기" : "차단", r.banned ? "main" : "danger", async () => {
        if (!r.banned && !(await confirmBox("‘" + r.nickname + "’ 님을 차단할까요?", "차단하면 공간·구해요 글·문의를 새로 올릴 수 없어요. 이미 올린 건 그대로라, 필요하면 따로 숨겨 주세요.", "차단"))) return;
        await D().admin.setBanned(r.id, !r.banned); toast(r.banned ? "차단을 풀었어요." : "차단했어요."); if (my === seq) draw();
      }));
      li.append(row);
    }
    return li;
  } });
}

const SECTIONS = {
  home: {
    title: "홈", revision: "revision", help: "공란은 기본 문구를 사용해요.",
    fields: [
      ["headline_first", "홈 제목 첫 줄", 24, "비어 있는 곳,"],
      ["headline_second", "홈 제목 둘째 줄", 24, "필요한 곳으로."],
      ["intro", "홈 소개 문구", 120, "빈 땅·창고·주차 자리를 월 단위로, 주인과 직접. 수수료 없어요."],
    ],
  },
  notice: {
    title: "공지", revision: "notice_revision", help: "홈에 표시할 공지예요. 비운 뒤 게시하면 숨겨져요.",
    fields: [["notice", "공지 문구", 160, ""]],
  },
};

function matches(section, a, b) {
  const fields = SECTIONS[section]?.fields || window.YogiComponents.definitions[section].fields;
  return fields.every(([key]) => (a[key] || "") === (b[key] || ""));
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
  const section = tab, managed = !SECTIONS[section];
  const def = managed ? window.YogiComponents.definitions[section] : SECTIONS[section];
  const admin = D().admin;
  const loaded = managed ? await admin.component(section) : await admin.siteContent();
  if (my !== seq) return;
  if (!loaded.draft || !loaded.published) throw Error("Missing content rows");
  let draft = loaded.draft, published = loaded.published, busy = false;
  let revision = managed ? loaded.revision : draft[def.revision];
  const edit = el("div", "ad-item ad-content");
  const labels = el("div", "ad-fields");
  const preview = el("section", "ad-item ad-copy-preview");
  const current = el("section", "ad-item ad-copy-preview");
  preview.setAttribute("aria-label", def.title + " 미리보기");
  current.setAttribute("aria-label", "현재 공개 " + def.title);
  const fields = Object.fromEntries(def.fields.map(([key, label, third, fourth]) => {
    const wrapper = el("label", "ad-field");
    const max = managed ? fourth : third;
    const fallback = managed ? third : fourth;
    const choices = typeof max === "object" ? max : null;
    const input = el(choices ? "select" : max > 28 ? "textarea" : "input");
    if (choices) {
      for (const [value, name] of [["", fallback ? "기본값 사용" : "사용 안 함"], ...Object.entries(choices)]) {
        const option = el("option", "", name); option.value = value; input.append(option);
      }
    } else {
      input.maxLength = max;
      if (fallback) input.placeholder = fallback;
    }
    input.value = draft[key] || "";
    const caption = el("span", "", label);
    caption.id = "ad-field-label-" + key;
    input.setAttribute("aria-labelledby", caption.id);
    wrapper.append(caption, input);
    labels.append(wrapper);
    return [key, input];
  }));
  const status = el("p", "ad-meta");
  status.setAttribute("role", "status");
  const values = () => Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value.trim()]));
  const dirty = () => !matches(section, values(), draft);
  const save = el("button", "ad-btn", "초안 저장");
  const publish = el("button", "ad-btn main", "게시");
  const renderPreview = (node, values) => managed
    ? window.YogiComponents.preview(node, section, values) : showCopy(node, section, values);
  function refresh() {
    preview.replaceChildren(el("h2", "", "미리보기"));
    renderPreview(preview, values());
    current.replaceChildren(el("h2", "", "현재 공개 " + def.title));
    renderPreview(current, published);
    const differs = !matches(section, draft, published);
    status.textContent = dirty() ? "저장하지 않은 변경이 있어요." : differs
      ? "초안을 저장했어요. 아직 공개되지 않았어요." : "저장한 초안과 현재 공개 문구가 같아요.";
    save.disabled = busy || !dirty();
    publish.disabled = busy || dirty() || !differs;
    for (const input of Object.values(fields)) input.disabled = busy;
  }
  function bind(button, action) {
    button.onclick = async () => {
      busy = true;
      refresh();
      let failure = "";
      try { await action(); }
      catch (e) {
        failure = e?.code === "PT409" ? "다른 화면에서 초안이 바뀌었어요. 다시 열어 확인해 주세요." :
          e?.code === "22023" ? e.message : "저장 또는 게시에 실패했어요. 입력한 내용은 남아 있어요.";
      } finally {
        busy = false;
        refresh();
        if (failure) status.textContent = failure;
      }
    };
  }
  bind(save, async () => {
    const saved = values();
    revision = managed ? await admin.saveComponent(section, saved, revision) : await admin.saveSiteDraft(section, saved, revision);
    draft = { ...draft, ...saved };
    toast("초안을 저장했어요.");
  });
  bind(publish, async () => {
    if (!(await confirmBox(def.title + " 게시", "저장한 초안을 공개 페이지에 반영해요.", "게시"))) return;
    if (managed) await admin.publishComponent(section, revision);
    else await admin.publishSiteDraft(section, revision);
    published = { ...draft };
    toast(def.title + " 문구를 게시했어요.");
  });
  for (const input of Object.values(fields)) input.addEventListener("input", refresh);
  canLeave = () => !busy && (!dirty() || confirmBox("저장하지 않은 변경이 있어요.", "이 화면을 나가면 입력한 내용이 사라져요.", "나가기"));
  const row = el("div", "ad-row");
  row.append(save, publish);
  edit.append(el("h3", "", "콘텐츠 편집"));
  if (def.help) edit.append(el("p", "ad-meta", def.help));
  edit.append(labels, row, status);
  const compare = el("div", "ad-preview-stack");
  compare.append(preview, current);
  const workspace = el("div", "ad-editor");
  workspace.append(edit, compare);
  panel.replaceChildren(workspace);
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
  const tools = el("div", "ad-tool-grid");
  for (const [key, title, description] of [
    ["home", "웹 콘텐츠 편집", "홈의 제목·소개와 공지 초안, 미리보기, 게시"],
    ["spaces", "공간 관리", "공간 검색, 공개 상태 확인, 숨김·복원"],
    ["reports", "신고 처리", "접수 확인, 대상 숨김, 완료·재접수"],
    ["members", "회원 및 권한", "닉네임 검색, 차단·해제, 운영자 지정"],
    ["history", "콘텐츠 게시 이력", "게시 시각과 변경 전후 문구 확인"],
  ]) {
    const link = navLink(key, title);
    link.append(el("span", "", description));
    tools.append(link);
  }
  panel.replaceChildren(box, el("h3", "ad-section-title", "운영 도구"), tools);
}

function summaryLink(key, label, count) {
  const link = navLink(key, label);
  link.append(el("strong", "", count));
  return link;
}

function siteLinks() {
  const links = [
    ["홈", "index.html", "제목·소개는 홈 도구에서 편집"],
    ["공간 찾기", "map.html", "지도·목록이 열리는지 확인"],
    ["구해요", "board.html", "공개 글 목록 확인"],
    ["공간 올리기", "host.html", "등록 양식 열기"],
    ["이용약관", "terms.html", "게시 중인 약관 보기"],
    ["개인정보처리방침", "privacy.html", "게시 중인 처리방침 보기"],
  ];
  const box = el("ul", "ad-list");
  for (const [label, href, description] of links) {
    const row = item(false);
    row.append(title(label, href), el("p", "ad-meta", description));
    box.append(row);
  }
  panel.replaceChildren(box);
}

const SUPPORT_STATUS = {open:"접수", "in-progress":"처리 중", resolved:"완료"};
async function support(my) {
  const rows = await D().admin.supportTickets();
  if (my !== seq) return;
  records(rows, {label:"제목·문의 내용 검색", describe:r => [r.subject,r.body], limit:100, noResults:"접수된 고객 문의가 없어요.",
    filters:Object.entries(SUPPORT_STATUS).map(([key,name]) => [key,name,r => r.status === key]),
    render:r => {
      const entry = item(r.status === "resolved");
      const detail = el("details", "ad-support-detail");
      const summary = el("summary", "", r.subject);
      const body = el("p", "ad-text-body", r.body);
      const reply = el("textarea"); reply.maxLength = 2000; reply.value = r.reply;
      const replyLabel = el("label", "ad-field"); replyLabel.append(el("span", "", "고객 공개 답변"), reply);
      const status = el("select");
      status.setAttribute("aria-label", "처리 상태");
      for (const [key,name] of Object.entries(SUPPORT_STATUS)) {
        const option = el("option", "", name); option.value = key; status.append(option);
      }
      status.value = r.status;
      const statusLabel = el("label", "ad-field"); statusLabel.append(el("span", "", "처리 상태"), status);
      const save = act("답변·상태 저장", "main", async () => {
        await D().admin.updateSupport(r, status.value, reply.value.trim());
        toast("고객 문의를 저장했어요.");
        if (my === seq) draw();
      });
      detail.append(summary, body, replyLabel, statusLabel, save);
      entry.append(top(el("span","ad-tag", SUPPORT_STATUS[r.status]),time(r.updated_at)), detail);
      return entry;
    },
  });
}

async function actions(my) {
  const rows = await D().admin.spaceActions();
  if (my !== seq) return;
  records(rows, {label:"매물명·조치 사유 검색", describe:r => [r.title,r.reason], limit:100, noResults:"기록된 매물 조치가 없어요.",
    filters:[["hidden","숨김",r=>r.hidden],["restored","복원",r=>!r.hidden]],
    render:r => {
      const entry = item(r.hidden);
      entry.append(top(el("span","ad-tag",r.hidden ? "숨김" : "복원"),time(r.created_at)),title(r.title),el("p","ad-meta",r.reason));
      return entry;
    },
  });
}

async function componentHistory(my) {
  const rows = await D().admin.componentHistory();
  if (my !== seq) return;
  const components = window.YogiComponents;
  records(rows, {label:"구성 요소·버전 검색", describe:r => [components.definitions[r.section]?.title,r.revision], limit:50,
    noResults:"구성 요소를 게시한 기록이 없어요.",
    render:r => {
      const entry = item(false), def = components.definitions[r.section];
      const changes = el("details");
      changes.append(el("summary","","게시 전후 비교"),el("h3","","게시 전"));
      components.preview(changes,r.section,r.previous);
      changes.append(el("h3","","게시 후"));
      components.preview(changes,r.section,r.published);
      entry.append(top(el("span","ad-tag",def.title),el("span","","버전 " + r.revision),time(r.created_at)),changes);
      return entry;
    },
  });
}

async function photos(my) {
  const counts = await D().admin.operationsCounts();
  if (my !== seq) return;
  const box = el("div", "ad-summary");
  const count = el("div", "", "기존 경로 사진");
  count.append(el("strong", "", counts.legacy_photos + "개"));
  box.append(count);
  const link = title("공개 공간 목록 열기", "map.html?view=list&entry=home");
  panel.replaceChildren(box, link, el("p", "ad-meta", "목록과 상세에서 썸네일이 보이는지 확인할 수 있어요."));
}

async function historyView(my) {
  const rows = await D().admin.contentHistory();
  if (my !== seq) return;
  records(rows, { label: "게시 문구·버전 검색", limit: 50,
    describe: row => [SECTIONS[row.section].title, row.revision, ...Object.values(row.published_content)],
    noResults: "기록된 콘텐츠 게시가 없어요.",
    filters: [["home", "홈", row => row.section === "home"], ["notice", "공지", row => row.section === "notice"]],
    render: row => {
    const entry = item(false);
    const detail = el("details");
    detail.append(el("summary", "", "게시 전후 문구"), el("p", "ad-meta", "게시 전"));
    showCopy(detail, row.section, row.before_content);
    detail.append(el("p", "ad-meta", "게시 후"));
    showCopy(detail, row.section, row.published_content);
    entry.append(top(el("span", "ad-tag", SECTIONS[row.section].title), el("span", "", "버전 " + row.revision), time(row.published_at)), detail);
    return entry;
  } });
}

const GROUPS = [
  ["웹 콘텐츠", [["home", "홈", content], ["notice", "공지", content],
    ...Object.entries(window.YogiComponents.definitions).map(([section,def]) => [section,def.title,content]),
    ["links", "공개 페이지 점검", siteLinks]]],
  ["매물 운영", [["spaces", "공간", spaces], ["wants", "구해요", wants], ["photos", "사진 점검", photos]]],
  ["신고·문의", [["reports", "신고 접수", reports], ["done", "신고 완료", reports], ["support", "고객 문의", support]]],
  ["회원·권한", [["members", "회원", members], ["roles", "운영자 권한", members]]],
  ["변경 이력", [["history", "콘텐츠 게시", historyView], ["component-history","구성 요소 게시",componentHistory], ["listing-history","매물 조치",actions]]],
];
const VIEWS = Object.fromEntries([
  ["overview", { label: "운영 현황", render: overview }],
  ...GROUPS.flatMap(([group, links]) => links.map(([id, label, render]) => [id, { label, render, group }])),
]);
const Aliases = { content: "home", legal: "terms" };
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
  const select = $("adToolSelect");
  const option = (key, label) => { const i = el("option", "", label); i.value = key; return i; };
  select.replaceChildren(option("overview", VIEWS.overview.label));
  for (const [label, links] of GROUPS) {
    const group = el("div", "ad-nav-group");
    group.append(el("p", "ad-nav-label", label));
    const choices = el("optgroup");
    choices.label = label;
    for (const [key, name] of links) {
      group.append(navLink(key, name, tab === key));
      choices.append(option(key, name));
    }
    navigation.append(group);
    select.append(choices);
  }
  select.value = tab;
  select.onchange = async () => { if (!(await pick(select.value, true))) select.value = tab; };
}

async function draw() {
  const my = ++seq;
  canLeave = null;
  if (!panel.firstChild) panel.append(el("p", "ad-empty", "불러오는 중…"));
  try { await VIEWS[tab].render(my); }
  catch (e) {
    if (my !== seq) return;
    if (e?.code === "admin") { show("권한이 없어요."); return; }
    const retry = el("div", "ad-retry");
    retry.append(empty("불러오지 못했어요."), act("다시 시도", "", async () => draw()));
    panel.replaceChildren(retry);
  }
}

async function pick(key, focus = false) {
  if (canLeave && !(await canLeave())) return false;
  tab = key;
  showNavigation();
  const heading = $("adViewTitle");
  heading.textContent = VIEWS[tab].label;
  const group = $("adViewGroup");
  group.textContent = VIEWS[tab].group || "";
  group.hidden = !VIEWS[tab].group;
  panel.replaceChildren();
  history.replaceState(null, "", "#" + tab);
  if (focus) heading.focus();
  draw();
  return true;
}

let started = false, accountCheck = 0, checkedUser;
function requestedView() {
  const hash = location.hash.slice(1);
  const key = Object.hasOwn(Aliases, hash) ? Aliases[hash] : hash;
  return Object.hasOwn(VIEWS, key) ? key : "overview";
}
async function check() {
  const checkId = ++accountCheck;
  const d = D();
  if (!d || !d.configured) { show("서버가 연결되지 않아 운영 화면을 쓸 수 없어요."); return; }
  await d.ready;
  if (checkId !== accountCheck) return;
  if (!d.online) { show("서버에 연결하지 못했어요. 잠시 후 다시 열어 주세요."); return; }
  checkedUser = d.user?.id || null;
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
    pick(requestedView());
  }
}
addEventListener("yogi-data", e => {
  if (e.detail?.what !== "auth") return;
  if ((D()?.user?.id || null) === checkedUser) return;
  ++seq; started = false; canLeave = null; panel.replaceChildren();
  show("확인하는 중…"); check();
});
addEventListener("hashchange", async () => {
  if (app.hidden || requestedView() === tab) return;
  if (!(await pick(requestedView(), true))) history.replaceState(null, "", "#" + tab);
});
check();
})();
