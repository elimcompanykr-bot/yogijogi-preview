/* 요기조기 구해요 게시판 — board.js
 * 저장은 saveWant / loadWants / removeWant 한 곳에만 모았습니다. 서버 저장으로 바꿀 때 이 세 함수만 교체하세요.
 * 지도 연동: window.YogiWants.list() — 좌표는 동 중심 근사값(소수 3자리), 정확 주소 없음. */
(function () {
  'use strict';
  var KEY = 'yogi-wants-v1';
  /* 12/20m 형태 2단(큰 분류 → 세부). common.js와 같은 목록 — board.html은 common.js를 안 불러서 여기 같이 둠. 예전 값은 읽을 때 변환 */
  var GROUPS = [['땅', ['대지·공터', '농지', '임야']], ['건물 안 공간', ['상가', '사무실', '창고·공장', '주택 일부']], ['주차', ['주차장', '건물 주차 칸']], ['기타', ['기타']]];
  var FORMS = [].concat.apply([], GROUPS.map(function (g) { return g[1]; }));
  var OLD_FORM = { '대지': '대지·공터', '주택': '주택 일부', '창고': '창고·공장', '공장·창고': '창고·공장', '나대지': '대지·공터' };
  function normForm(v) { return FORMS.indexOf(v) > -1 ? v : (OLD_FORM[v] || ''); }
  function groupOf(v) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][1].indexOf(v) > -1) return GROUPS[i][0]; return '기타'; }
  function formMatch(w, f) { return !f || (f.indexOf('g:') === 0 ? groupOf(w.form) === f.slice(2) : w.form === f); }
  var USES = ['주차', '캠핑카·트레일러', '화물차', '물품 보관', '무인판매', '촬영', '기타'];
  /* R57: '캠핑카·트레일러'·'화물차'는 use_type에 그대로 저장(wants.use_type 제약 확장 전제).
     R57 초기 빌드에서 '주차 + 본문 꼬리표 [캠핑카·트레일러]'로 저장된 예전 글이 있을 수 있어 읽을 때 꼬리표를 떼는 코드는 남겨 둠 */
  var VEHICLE = ['캠핑카·트레일러', '화물차'];
  var USE_PICK = ['주차', '캠핑카·트레일러', '화물차', '물품 보관', '무인판매', '촬영', '기타'];
  var TAG_RE = /^\[(캠핑카·트레일러|화물차)\]\s*/;
  function tagOf(text) { var m = TAG_RE.exec(String(text || '')); return m ? m[1] : ''; }
  function untag(text) { return String(text || '').replace(TAG_RE, ''); }
  /* R57: 기간은 월이 먼저 */
  var PERIODS = ['월', '1년', '하루', '시간'];
  var KR = window.YogiKR || null;
  /* 예전 글(울산·부산)의 동 중심 좌표 — 지금도 그 글을 지도에 그대로 그리려고 둠. 새 글은 시·군·구 좌표를 씀 */
  var REGIONS = {
    '울산 남구': { '신정동': [35.540, 129.326], '삼산동': [35.539, 129.338], '달동': [35.537, 129.330], '옥동': [35.523, 129.317], '야음동': [35.516, 129.337], '선암동': [35.498, 129.330], '무거동': [35.538, 129.268] },
    '울산 중구': { '성남동': [35.555, 129.317], '우정동': [35.561, 129.304], '다운동': [35.568, 129.337], '태화동': [35.553, 129.297], '반구동': [35.561, 129.330], '학성동': [35.553, 129.333] },
    '울산 북구': { '천곡동': [35.605, 129.360], '송정동': [35.623, 129.353], '매곡동': [35.602, 129.339] },
    '울산 동구': { '전하동': [35.514, 129.426], '일산동': [35.493, 129.430], '화정동': [35.530, 129.417] },
    '울산 울주군': { '범서읍': [35.556, 129.241], '언양읍': [35.571, 129.119] },
    '부산 해운대구': { '우동': [35.163, 129.162], '중동': [35.168, 129.175], '좌동': [35.169, 129.192], '재송동': [35.180, 129.125] },
    '부산 수영구': { '광안동': [35.153, 129.113], '민락동': [35.156, 129.125] },
    '부산 부산진구': { '부전동': [35.159, 129.059], '전포동': [35.155, 129.065] },
    '부산 동래구': { '온천동': [35.210, 129.078], '명륜동': [35.200, 129.083] },
    '부산 남구': { '대연동': [35.137, 129.087] }
  };

  /* ---------- 저장 (이 세 함수만 서버용으로 교체) ---------- */
  var mem = [];
  function readUser() {
    var raw = null;
    try { raw = window.localStorage.getItem(KEY); } catch (e) { return mem.slice(); }
    if (!raw) return [];
    try { var a = JSON.parse(raw); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function writeUser(a) {
    try { window.localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) { mem = a.slice(); }
  }
  function seeds() {
    if (window.YOGI_SHOW_SAMPLES === false) return [];
    var now = Date.now(), H = 3600e3, D = 24 * H;
    function s(id, ago, gu, dong, form, use, period, budget, text) {
      return { id: id, gu: gu, dong: dong, form: form, use: use, period: period, budget: budget, text: text, created: new Date(now - ago).toISOString(), sample: true };
    }
    return [
      s('sample-1', 3 * H, '울산 남구', '신정동', '창고·공장', '물품 보관', '월', 100000, '소형 가구 몇 개 둘 1평 남짓 창고 찾아요. 1층이면 좋아요.'),
      s('sample-2', 1 * D, '울산 중구', '다운동', '주차장', '주차', '월', 80000, '회사 승합차 1대 세울 자리 구해요. 평일 낮에만 써요.'),
      s('sample-3', 2 * D, '울산 남구', '옥동', '대지·공터', '무인판매', '1년', 300000, '무인 아이스크림 가게를 열 작은 자리 찾아요.'),
      s('sample-4', 4 * D, '부산 해운대구', '우동', '상가', '촬영', '하루', 200000, '하루 촬영용 빈 상가 구해요. 통창이 크면 좋아요.'),
      s('sample-5', 6 * D, '부산 수영구', '광안동', '주차장', '주차', '시간', null, '주말에 몇 시간씩 승용차 세울 곳 구해요.'),
      s('sample-6', 9 * D, '울산 남구', '삼산동', '사무실', '기타', '월', 500000, '1인 작업실로 쓸 작은 사무실 찾아요. 책상 두 개 정도.')
    ];
  }
  /* R57: 전국 시·군·구(regions-kr.js) + 동은 직접 입력. 예전 글(REGIONS)도 그대로 통과 */
  function coordOf(gu, dong) {
    if (REGIONS[gu] && REGIONS[gu][dong]) return REGIONS[gu][dong];
    var it = KR && KR.byLabel(gu); return it ? [it.lat, it.lng] : null;
  }
  function okDong(d) { return typeof d === 'string' && d.trim().length >= 1 && d.length <= 20; }
  /* 공개 뷰(wants_public)는 동을 빈 값으로 줌 → 서버 글은 동이 비어도 통과, 좌표는 시·군·구 기준 */
  function regionText(w) { return w.dong ? w.gu + ' ' + w.dong : w.gu + ' · 동은 문의 후 안내'; }
  function valid(w) {
    return w && typeof w.id === 'string' && typeof w.text === 'string' && typeof w.gu === 'string' && !!coordOf(w.gu, w.dong) && (okDong(w.dong) || (w.server === true && w.dong === '')) &&
      normForm(w.form) && USES.indexOf(w.use) > -1 && PERIODS.indexOf(w.period) > -1 && !isNaN(Date.parse(w.created));
  }
  function useLabel(w) { return (w.use === '주차' && tagOf(w.text)) || w.use; }
  /* 12/20s 서버 모드(data-store.js)면 서버 글도 함께 — 예시 글은 그대로 '예시' */
  function srv() { return window.YogiData && window.YogiData.enabled ? window.YogiData : null; }
  function loadWants() {
    var sv = srv() ? srv().wants().filter(valid) : [];
    var u = readUser().filter(valid).map(function (w) {
      return { id: w.id, gu: w.gu, dong: w.dong, form: normForm(w.form), use: w.use, period: w.period,
        budget: (typeof w.budget === 'number' && w.budget > 0) ? w.budget : null, text: w.text.slice(0, 60), created: w.created, sample: false, mine: true };
    });
    return seeds().concat(u, sv).sort(function (a, b) { return Date.parse(b.created) - Date.parse(a.created); });
  }
  function saveWant(w) {
    var u = readUser(); u.push(w); writeUser(u); return w;
  }
  function removeWant(id) {
    if (/^sw-/.test(id) && srv()) return srv().removeWant(id);
    writeUser(readUser().filter(function (w) { return w.id !== id; }));
  }

  /* ---------- 지도 연동용 ---------- */
  function mapItem(w) {
    var c = coordOf(w.gu, w.dong);
    return { id: w.id, lat: c[0], lng: c[1], approx: true, region: regionText(w), form: w.form, use: useLabel(w), period: w.period,
      budget: w.budget, text: untag(w.text), created: w.created, sample: !!w.sample, title: w.form + ' 구해요', link: 'board.html#' + w.id, offerLink: 'host.html?want=' + encodeURIComponent(w.id) };
  }
  window.YogiWants = {
    list: function (opt) {
      opt = opt || {};
      return loadWants().filter(function (w) { return (!opt.gu || w.gu === opt.gu) && formMatch(w, opt.form && normForm(opt.form) || opt.form); }).map(mapItem);
    },
    get: function (id) { var w = loadWants().filter(function (x) { return x.id === id; })[0]; return w ? mapItem(w) : null; },
    regions: function () { return JSON.parse(JSON.stringify(REGIONS)); },
    coordOf: coordOf
  };

  /* ---------- 화면 ---------- */
  if (!document.getElementById('list')) return;
  var $ = function (id) { return document.getElementById(id); };
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  var state = { gu: '', dong: '', form: '', period: '' };

  function won(n) {
    if (!n) return '예산 협의';
    if (n >= 10000) { var m = Math.round(n / 1000) / 10; return '~' + String(m).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '만원'; }
    return '~' + n.toLocaleString('ko-KR') + '원';
  }
  function ago(iso) {
    var s = (Date.now() - Date.parse(iso)) / 1000;
    if (s < 60) return '방금';
    if (s < 3600) return Math.floor(s / 60) + '분 전';
    if (s < 86400) return Math.floor(s / 3600) + '시간 전';
    if (s < 86400 * 7) return Math.floor(s / 86400) + '일 전';
    if (s < 86400 * 30) return Math.floor(s / 86400 / 7) + '주 전';
    return Math.floor(s / 86400 / 30) + '달 전';
  }
  function chip(label, on, cb, count) {
    var b = el('button', 'bd-chip'); b.type = 'button'; b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.appendChild(document.createTextNode(label));
    if (count != null) b.appendChild(el('span', 'bd-n', String(count)));
    b.addEventListener('click', cb); return b;
  }

  function renderChips(all) {
    var gus = {}, order = [];
    all.forEach(function (w) { if (!gus[w.gu]) { gus[w.gu] = 0; order.push(w.gu); } gus[w.gu]++; });
    var box = $('guChips'); box.textContent = '';
    box.appendChild(chip('전체', !state.gu, function () { state.gu = ''; state.dong = ''; render(); }, all.length));
    order.forEach(function (g) {
      box.appendChild(chip(g, state.gu === g, function () { state.gu = g; state.dong = ''; render(); }, gus[g]));
    });
    var sub = $('dongChips'); sub.textContent = '';
    if (state.gu) {
      var ds = {}, dorder = [];
      all.filter(function (w) { return w.gu === state.gu; }).forEach(function (w) { if (!w.dong) return; if (!ds[w.dong]) { ds[w.dong] = 0; dorder.push(w.dong); } ds[w.dong]++; });
      sub.appendChild(chip('전체 동', !state.dong, function () { state.dong = ''; render(); }));
      dorder.forEach(function (d) { sub.appendChild(chip(d, state.dong === d, function () { state.dong = d; render(); }, ds[d])); });
      sub.hidden = false;
    } else sub.hidden = true;
  }

  function card(w) {
    var a = el('article', 'bd-card'); a.id = w.id;
    var head = el('div', 'bd-card-top');
    head.appendChild(el('h3', 'bd-title', w.form + ' 구해요'));
    if (w.sample) head.appendChild(el('span', 'bd-badge', '예시'));
    a.appendChild(head);
    a.appendChild(el('p', 'bd-meta', [regionText(w), w.period, won(w.budget)].join(' · ')));
    var tags = el('div', 'bd-tags'); tags.appendChild(el('span', '', useLabel(w))); tags.appendChild(el('span', '', w.period + ' 단위')); a.appendChild(tags);
    a.appendChild(el('p', 'bd-text', untag(w.text)));
    var foot = el('div', 'bd-card-foot');
    var t = el('time', 'bd-ago', ago(w.created)); t.dateTime = w.created; foot.appendChild(t);
    if (w.mine) {
      var del = el('button', 'bd-del', '삭제'); del.type = 'button';
      del.addEventListener('click', function () { if (window.confirm('이 글을 지울까요?')) { Promise.resolve(removeWant(w.id)).then(function () { render(); toast('지웠어요'); }, function () { toast('지우지 못했어요. 잠시 후 다시 눌러 주세요.'); }); } });
      foot.appendChild(del);
    }
    if (!w.mine && window.YogiUI) window.YogiUI.wantCard(w, foot);
    a.appendChild(foot);
    var go = el('a', 'bd-offer', '이 글에 내 공간 제안하기'); go.href = 'host.html?want=' + encodeURIComponent(w.id);
    a.appendChild(go);
    return a;
  }

  function render() {
    var all = loadWants();
    if (state.gu && !all.some(function (w) { return w.gu === state.gu; })) { state.gu = ''; state.dong = ''; }
    renderChips(all);
    var rows = all.filter(function (w) {
      return (!state.gu || w.gu === state.gu) && (!state.dong || w.dong === state.dong) && formMatch(w, state.form) && (!state.period || w.period === state.period);
    });
    var list = $('list'); list.textContent = '';
    rows.forEach(function (w) { list.appendChild(card(w)); });
    var where = state.gu ? (state.gu + (state.dong ? ' ' + state.dong : '')) : '전체 지역';
    $('countText').textContent = where + ' · ' + rows.length + '개';
    var em = $('empty');
    if (!rows.length) {
      em.hidden = false;
      em.textContent = '조건에 맞는 글이 아직 없어요. 필터를 줄이거나, 첫 글을 올려 보세요.';
    } else em.hidden = true;
  }

  /* 필터 */
  function fillSel(sel, label, items) {
    sel.textContent = ''; var o = el('option', '', label); o.value = ''; sel.appendChild(o);
    items.forEach(function (v) { var x = el('option', '', v); x.value = v; sel.appendChild(x); });
  }
  fillSel($('fForm'), '전체', []); GROUPS.forEach(function (g) {
    var og = document.createElement('optgroup'); og.label = g[0];
    if (g[1].length > 1) { var a = el('option', '', g[0] + ' 전체'); a.value = 'g:' + g[0]; og.appendChild(a); }
    g[1].forEach(function (v) { var x = el('option', '', v); x.value = v; og.appendChild(x); }); $('fForm').appendChild(og);
  });
  fillSel($('fPeriod'), '전체', PERIODS);
  $('fForm').addEventListener('change', function () { state.form = this.value; render(); });
  $('fPeriod').addEventListener('change', function () { state.period = this.value; render(); });

  /* 글쓰기 시트 */
  function radios(box, name, items) {
    box.textContent = '';
    items.forEach(function (v, i) {
      var l = el('label', 'bd-opt'); var r = document.createElement('input'); r.type = 'radio'; r.name = name; r.value = v;
      l.appendChild(r); l.appendChild(el('span', '', v)); box.appendChild(l);
    });
  }
  /* 형태는 큰 분류 줄마다 세부 칩 */
  (function () { var box = $('wForm'); box.textContent = ''; GROUPS.forEach(function (g) { var row = el('div', 'bd-optrow'); row.appendChild(el('span', 'bd-optcap', g[0])); var inner = el('div', 'bd-opts'); radios(inner, 'wForm', g[1]); row.appendChild(inner); box.appendChild(row); }); })();
  radios($('wUse'), 'wUse', USE_PICK); radios($('wPeriod'), 'wPeriod', PERIODS);
  /* R57: 시·도 → 시·군·구 고르고, 동은 직접 입력 */
  function defaultPeriod() { var r = document.querySelector('#wPeriod input[value="월"]'); if (r) r.checked = true; }
  defaultPeriod();
  fillSel($('wSido'), '시·도', KR ? KR.sidos() : []);
  function fillGu() {
    var sd = $('wSido').value, sel = $('wGu'); sel.textContent = '';
    var o = el('option', '', sd ? '시·군·구' : '먼저 시·도'); o.value = ''; sel.appendChild(o);
    (sd && KR ? KR.sgg(sd) : []).forEach(function (g) { var x = el('option', '', g.name); x.value = g.label; sel.appendChild(x); });
    sel.disabled = !sd; fillDong();
  }
  function fillDong() {
    var g = $('wGu').value, dl = $('wDongList'); dl.textContent = '';
    Object.keys(REGIONS[g] || {}).forEach(function (d) { var x = document.createElement('option'); x.value = d; dl.appendChild(x); });
    $('wDong').disabled = !g;
  }
  function setRegion(gu, dong) {
    var it = KR && KR.byLabel(gu); if (!it) return;
    $('wSido').value = it.sido; fillGu(); $('wGu').value = gu; fillDong(); if (dong) $('wDong').value = dong;
  }
  $('wSido').addEventListener('change', fillGu); $('wGu').addEventListener('change', fillDong); fillGu();
  function syncTextMax() {
    var room = 60, t = $('wText');
    t.maxLength = room; if (t.value.length > room) t.value = t.value.slice(0, room);
    $('textMax').textContent = String(room); $('textCount').textContent = String(t.value.length);
  }
  $('wUse').addEventListener('change', syncTextMax);

  var lastFocus = null;
  function openSheet() {
    lastFocus = document.activeElement;
    $('backdrop').hidden = false; $('sheet').hidden = false; document.body.classList.add('bd-lock');
    $('formError').hidden = true;
    if (state.gu) setRegion(state.gu, state.dong);
    requestAnimationFrame(function () { $('sheet').classList.add('on'); $('backdrop').classList.add('on'); $('wSido').focus(); });
  }
  function closeSheet() {
    $('sheet').classList.remove('on'); $('backdrop').classList.remove('on');
    var done = function () { $('sheet').hidden = true; $('backdrop').hidden = true; document.body.classList.remove('bd-lock'); if (lastFocus && lastFocus.focus) lastFocus.focus(); };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) done(); else setTimeout(done, 220);
  }
  $('openWrite').addEventListener('click', openSheet);
  $('closeWrite').addEventListener('click', closeSheet);
  $('backdrop').addEventListener('click', closeSheet);
  document.addEventListener('keydown', function (e) {
    if ($('sheet').hidden) return;
    if (e.key === 'Escape') { closeSheet(); return; }
    if (e.key === 'Tab') { /* 포커스 가두기 */
      var f = [].slice.call($('sheet').querySelectorAll('button,select,input,textarea,a[href]')).filter(function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return; var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  $('wText').addEventListener('input', function () { $('textCount').textContent = String(this.value.length); });
  $('wBudget').addEventListener('input', function () {
    this.value = this.value.replace(/[^0-9]/g, '').slice(0, 10);
    var n = parseInt(this.value, 10);
    $('budgetHint').textContent = n ? ('= ' + won(n).replace('~', '') + ' 이하로 보여요') : '비워두면 ‘협의’로 보여요.';
  });

  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { t.hidden = true; }, 2600);
  }
  function hasPhone(t) {
    var c = String(t || '').replace(/[\s.\-()\/]/g, '').replace(/공/g, '0').replace(/일/g, '1');
    return /(?:\+?82|0)1[016789]\d{7,8}/.test(c) || /(?:^|\D)0(?:2|[3-6][1-5]|70)\d{7,8}(?!\d)/.test(c);
  }
  function checked(name) { var r = document.querySelector('#sheet input[name="' + name + '"]:checked'); return r ? r.value : ''; }

  $('sheet').addEventListener('submit', function (e) {
    e.preventDefault();
    var gu = $('wGu').value, dong = $('wDong').value.replace(/\s+/g, ' ').trim(), text = $('wText').value.trim(), msg = '';
    var form = checked('wForm'), use = checked('wUse'), period = checked('wPeriod');
    if (!gu) msg = '지역(시·도와 시·군·구)을 골라 주세요.';
    else if (!dong) msg = '동·읍·면을 적어 주세요. 예) 물금읍';
    else if (dong.length > 20 || !/^[가-힣0-9·\s]+$/.test(dong)) msg = '동·읍·면 이름만 한글로 적어 주세요. 예) 물금읍';
    else if (!form) msg = '어떤 형태의 자리인지 골라 주세요.';
    else if (!use) msg = '쓰임을 골라 주세요.';
    else if (!period) msg = '기간을 골라 주세요.';
    else if (!text) msg = '한 줄 설명을 써 주세요.';
    /* R56: 본문에 전화번호를 적으면 막기 — 연락은 요기조기 대화로 */
    else if (hasPhone(text)) msg = '전화번호는 적지 말고 요기조기 대화로 받아요. 본문에서 번호를 지워 주세요.';
    var err = $('formError');
    if (msg) { err.textContent = msg; err.hidden = false; try { err.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e) {} return; }
    var b = parseInt($('wBudget').value, 10);
    var body = text;
    var draft = { id: 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), gu: gu, dong: dong, form: form, use: use, period: period,
      budget: b > 0 ? b : null, text: body.slice(0, 60), created: new Date().toISOString() };
    var ui = window.YogiUI, submit = $('sheet').querySelector('.bd-submit');
    /* 12/20s 서버 모드: 올리기 때만 로그인 요구 → 서버에 저장. 설정 전이면 지금처럼 이 기기에 저장 */
    if (ui && srv()) {
      submit.disabled = true;
      ui.requireLogin('want').then(function (ok) {
        if (!ok) { submit.disabled = false; return; }
        if (!srv().online) { submit.disabled = false; posted(saveWant(draft), true); return; }
        return srv().addWant(draft).then(function (w) { submit.disabled = false; posted(w, false); }, function () {
          submit.disabled = false; err.textContent = '올리지 못했어요. 잠시 후 다시 눌러 주세요.'; err.hidden = false;
        });
      });
      return;
    }
    posted(saveWant(draft), true);
  });
  function posted(w, local) {
    var gu = w.gu, dong = w.dong;
    state.gu = gu; state.dong = dong; state.form = ''; state.period = ''; $('fForm').value = ''; $('fPeriod').value = '';
    $('sheet').reset(); fillGu(); defaultPeriod(); syncTextMax(); $('textCount').textContent = '0';
    closeSheet(); render(); toast(local ? '올렸어요. 이 기기에만 저장돼요.' : '올렸어요. 이제 모두에게 보여요.');
    var c = document.getElementById(w.id); if (c && c.scrollIntoView) c.scrollIntoView({ block: 'center' });
  }
  /* 서버 글을 받아 오거나 로그인 상태가 바뀌면 다시 그림 */
  window.addEventListener('yogi-data', function (e) { if (e.detail && (e.detail.what === 'wants' || e.detail.what === 'auth')) render(); });

  render();
  if (location.hash.length > 1) { var tgt = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (tgt) tgt.scrollIntoView({ block: 'center' }); }
})();
