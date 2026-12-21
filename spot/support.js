(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const data = window.YogiData;
  const form = $('supportForm'), status = $('supportStatus'), login = $('supportLogin');
  const history = $('supportHistory'), list = $('supportList');
  const labels = {open:'접수', 'in-progress':'처리 중', resolved:'완료'};
  const subject = form.elements.subject, body = form.elements.body;
  let account, pending = null, generation = 0, notice = "";
  login.onclick = () => window.YogiUI.login();
  function text(tag, value) {
    const node = document.createElement(tag); node.textContent = value; return node;
  }
  async function refresh(message = '') {
    const run = ++generation;
    await data.ready;
    if (run !== generation) return;
    const current = data.user?.id;
    if (account !== current) { form.reset(); pending = null; notice = ""; list.replaceChildren(); account = current; }
    if (message) notice = message;
    form.hidden = !current;
    history.hidden = !current;
    login.hidden = Boolean(current) || !data.online;
    status.textContent = !data.online ? '서버에 연결하지 못했어요.' : !current ? '로그인하면 문의를 보내고 답변을 볼 수 있어요.' : notice || '문의 내역을 불러오는 중…';
    if (!current) return;
    try {
      const tickets = await data.support.list();
      if (run !== generation || data.user?.id !== current) return;
      list.replaceChildren(...tickets.map(ticket => {
        const li = text('li',''); li.className = 'ad-item';
        const summary = text('summary',ticket.subject + ' · ' + labels[ticket.status]);
        const detail = text('details',''); detail.className = 'ad-support-detail';
        const question = text('p',ticket.body); question.className = 'ad-text-body';
        detail.append(summary,question);
        if (ticket.reply) {
          const answer = text('p',ticket.reply); answer.className = 'ad-text-body';
          detail.append(text('h3','운영팀 답변'),answer);
        }
        li.append(detail); return li;
      }));
      if (!tickets.length) list.append(text('li','접수한 문의가 없어요.'));
      status.textContent = notice;
    } catch {
      if (run !== generation) return;
      status.textContent = [notice, '문의 내역을 불러오지 못했어요.'].filter(Boolean).join(' ');
      const retry = text('button','다시 시도'); retry.type = 'button'; retry.className = 'ad-btn';
      retry.onclick = () => refresh(); const li = text('li',''); li.append(retry); list.replaceChildren(li);
    }
  }
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const button = form.querySelector('button[type=submit]');
    if (button.disabled || !data.user) return;
    if (!subject.value.trim() || !body.value.trim()) { status.textContent='제목과 내용을 입력해 주세요.'; return; }
    button.disabled = true; subject.readOnly = true; body.readOnly = true;
    const payload = [subject.value.trim(),body.value.trim()];
    const owner = data.user.id;
    if (!pending || pending.payload.join('\u0000') !== payload.join('\u0000')) pending = {id:crypto.randomUUID(),payload};
    try {
      await data.support.submit(pending.id,...payload);
      if (data.user?.id === owner) { form.reset(); pending = null; await refresh('문의를 접수했어요.'); }
    } catch (error) {
      if (data.user?.id === owner) status.textContent = error?.code === 'PT429' ? '잠시 후 다시 접수해 주세요.' : '문의 접수에 실패했어요. 입력한 내용은 남아 있어요.';
    } finally { button.disabled = false; subject.readOnly = false; body.readOnly = false; }
  });
  addEventListener('yogi-data', event => { if (event.detail?.what === 'auth') refresh(); });
  refresh();
})();
