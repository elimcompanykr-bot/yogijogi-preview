/* Shared choices and preview/published renderers for managed website components. */
(() => {
  'use strict';
  const images = {'vending.webp':'무인판매 공간', 'parking.webp':'주차 공간', 'storage.webp':'보관 공간', 'land.webp':'빈터'};
  const pages = {
    map:['지도에서 찾기','map.html'], host:['공간 올리기','host.html'],
    board:['구해요','board.html'], support:['고객 문의','support.html'],
    terms:['이용약관','terms.html'], privacy:['개인정보처리방침','privacy.html'],
  };
  const pageChoices = Object.fromEntries(Object.entries(pages).map(([key,[label]]) => [key,label]));
  const definitions = {
    'home-image': { title:'홈 이미지', fields:[['hero','메인 이미지','vending.webp',images],['find','공간 찾기 이미지','parking.webp',images],['offer','공간 올리기 이미지','land.webp',images]] },
    'home-buttons': { title:'홈 버튼', fields:[['find_label','공간 찾기 버튼 이름','근처 빈자리 찾기',28],['find_page','공간 찾기 연결 페이지','map',pageChoices],['offer_label','공간 올리기 버튼 이름','빈자리 올리기',28],['offer_page','공간 올리기 연결 페이지','host',pageChoices]] },
    menu: { title:'홈 메뉴', fields:[['label','첫 메뉴 이름','지도에서 찾기',24],['page','첫 메뉴 연결 페이지','map',pageChoices],['secondary_label','추가 메뉴 이름','',24],['secondary_page','추가 메뉴 연결 페이지','',pageChoices]] },
    terms: { title:'이용약관', fields:[['body','이용약관 본문','',16000]], legacy:'terms.html' },
    privacy: { title:'개인정보처리방침', fields:[['body','개인정보처리방침 본문','',16000]], legacy:'privacy.html' },
  };
  function element(tag, text) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    return node;
  }
  function renderLegal(container, body) {
    const blocks = body.trim().split(/\n\s*\n/).filter(Boolean);
    container.replaceChildren(...blocks.map(block => element('p', block)));
  }
  function renderLink(anchor, name, page) {
    if (name) anchor.textContent = name;
    if (Object.hasOwn(pages, page)) anchor.href = pages[page][1];
  }
  function preview(container, section, content) {
    const def = definitions[section];
    if (def.legacy) {
      if (content.body) {
        const body = element('div'); body.className = 'ad-legal-preview';
        renderLegal(body, content.body); container.append(body);
      } else {
        const a = element('a','기본 문서 보기'); a.href = def.legacy; a.target = '_blank'; a.rel = 'noopener';
        container.append(a);
      }
      return;
    }
    for (const [key,label,fallback] of def.fields) {
      const value = content[key] || fallback;
      if (section === 'home-image') {
        const figure = element('figure');
        const img = element('img'); img.src = 'assets/' + (Object.hasOwn(images,value) ? value : fallback); img.alt = '';
        figure.append(img,element('figcaption',label)); container.append(figure);
      } else {
        container.append(element('p', label + ' · ' + (pageChoices[value] && key.endsWith('page') ? pageChoices[value] : value || '사용 안 함')));
      }
    }
  }
  async function mount() {
    const cfg = window.YOGI_SUPABASE;
    if (!cfg?.url || !cfg.anonKey) return;
    const response = await fetch(new URL('/rest/v1/rpc/read_web_components',cfg.url), {
      method:'POST', headers:{apikey:cfg.anonKey,'Content-Type':'application/json'}, body:'{}',
    });
    if (!response.ok) return;
    const data = await response.json();
    for (const img of document.querySelectorAll('[data-managed-image]')) {
      const val = data['home-image']?.[img.dataset.managedImage];
      if (Object.hasOwn(images,val)) img.src = 'assets/' + val;
    }
    for (const link of document.querySelectorAll('[data-managed-cta]')) {
      const key = link.dataset.managedCta;
      const label = data['home-buttons']?.[key + '_label'];
      const page = data['home-buttons']?.[key + '_page'];
      if (label) {
        link.querySelector('[data-cta-label]').textContent = label + ' ';
        link.setAttribute('aria-label',label);
      }
      if (Object.hasOwn(pages,page)) link.href = pages[page][1];
    }
    const primary = document.querySelector('[data-managed-menu]');
    if (primary && data.menu && Object.keys(data.menu).length) {
      const defaultTarget = primary.getAttribute('href');
      renderLink(primary,data.menu.label,data.menu.page);
      const menu = element('nav'); menu.className = 'h-managed-nav'; menu.setAttribute('aria-label','홈 메뉴');
      const mobilePrimary = element('a', primary.textContent); mobilePrimary.className = 'h-managed-primary';
      mobilePrimary.href = primary.getAttribute('href') || defaultTarget;
      menu.append(mobilePrimary);
      if (data.menu.secondary_label && Object.hasOwn(pages,data.menu.secondary_page)) {
        const secondary = element('a');
        renderLink(secondary,data.menu.secondary_label,data.menu.secondary_page);
        menu.append(secondary);
      }
      primary.closest('header').after(menu);
    }
    const legal = document.querySelector('[data-managed-legal]');
    const body = legal && data[legal.dataset.managedLegal]?.body;
    if (body) renderLegal(legal,body);
  }
  window.YogiComponents = { definitions, preview };
  if (document.querySelector('[data-managed-image],[data-managed-legal]')) mount().catch(() => {});
})();
