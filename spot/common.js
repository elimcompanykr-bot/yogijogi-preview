window.Yogi = (() => {
  const key='yogijogi-r15-local-listings';
  const times={평일:'weekday',주말:'weekend',상시:'always',협의:'negotiable'};
  const located=f=>Array.isArray(f.coords)&&f.coords.length===2&&f.coords.every(Number.isFinite)&&f.coords[0]>=33&&f.coords[0]<=39&&f.coords[1]>=124&&f.coords[1]<=132;
  /* 직접 그린 표시: [{kind:'rect|ellipse|line|arrow|poly',closed:boolean,pts:[[x,y]…]}] 0~1, 최대 10개·점 200개 */
  const okPt=p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1);
  const okOutline=o=>Array.isArray(o)&&o.length>=1&&o.length<=10&&o.reduce((n,x)=>n+(Array.isArray(x&&x.pts)?x.pts.length:999),0)<=200&&
    o.every(x=>x&&typeof x==='object'&&['rect','ellipse','line','arrow','poly','dim'].includes(x.kind)&&typeof x.closed==='boolean'&&Array.isArray(x.pts)&&(x.label===undefined||(typeof x.label==='string'&&x.label.length<=12))&&
      (x.kind==='poly'?x.pts.length>=2:x.pts.length===2)&&x.pts.every(okPt));
  function listings(){
    try {
      const rows=JSON.parse(localStorage.getItem(key));
      /* 이용 목적: 기본 4개 또는 직접 입력 1~20자(<,> 제거). outline: 선택, 0~1 숫자 배열만 */
      return rows.filter(f=>f&&typeof f==='object').map(f=>({...f,purpose:typeof f.purpose==='string'?f.purpose.replace(/[<>]/g,'').trim():f.purpose,outline:okOutline(f.outline)?f.outline:null})).filter(f=>/^own-\d+$/.test(f.id)&&['address','title','photo'].every(k=>typeof f[k]==='string')&&
        ['나대지','상가','주택','사무실','공장·창고','기타 공간'].includes(f.type)&&
        (['주차','물품 보관','무인판매','촬영'].includes(f.purpose)||(typeof f.purpose==='string'&&f.purpose.length>=1&&f.purpose.length<=20))&&Object.hasOwn(times,f.time)&&
        ['fixed','free','negotiable'].includes(f.mode)).map(f=>({...f,mine:true,coords:located(f)?f.coords:null}));
    } catch {return []}
  }
  const schedule=f=>f.time+(f.start&&f.end?' '+f.start+'–'+f.end+(f.end<f.start?' (다음 날)':''):'');
  const address=f=>f.address+(f.area?' · '+f.area+'㎡':'');
  const price=f=>f.mode==='fixed'?Number(f.price).toLocaleString('ko-KR')+'원 / '+f.unit:f.mode==='free'?'무료':'가격 협의';
  const matches=(f,q)=>[f.title,f.address,f.type,f.purpose].join(' ').toLowerCase().includes(q.trim().toLowerCase());
  function detail(f, saved, toggle, focus){
    const dialog=document.getElementById('detail'), body=document.getElementById('detailBody'), YJ=window.YJ;
    document.getElementById('detailTitle').textContent=f.title;
    const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
    /* 사진: 상세는 컬러 기본 + 빈자리 핑크 윤곽 + 구역 번호 */
    const photo=el('div','','sd-photo');photo.dataset.respray='';
    const img=el('img');img.src=f.photo;img.alt=f.title;photo.append(img);
    /* 핑크 윤곽은 저장된 outline이 있을 때만 (자동 윤곽 없음) */
    if(YJ){const mk=YJ.markFor(f,img,{sw:7});if(mk){photo.append(mk);photo.append(el('span',YJ.zone(f),'sd-zone'))}
      if(f.area){const a=el('span',f.area+'㎡','sd-area');photo.append(a)}}
    const info=el('div','','sd-info');
    const tags=el('div','','sd-tags');tags.append(el('span',f.purpose,'sd-tag pk'),el('span',f.time,'sd-tag'),el('span',f.type,'sd-tag'));
    const addr=el('p',f.address+(f.mine?'':' · 정확한 자리는 문의 후 알려 드려요'),'sd-addr');
    const parts=[tags,addr];
    if(YJ){const st=el('p','','sd-status');st.innerHTML='<i aria-hidden="true"></i>';st.append(YJ.status(f));parts.push(st)}
    /* 조건 칸 */
    const facts=el('dl','','sd-facts');
    const when=f.start&&f.end?f.start+'–'+f.end+(f.end<f.start?' (다음 날)':''):'협의';
    for(const [label,value] of [['넓이',f.area?f.area+'㎡':'협의'],['단위',f.mode==='fixed'?f.unit:f.mode==='free'?'무료':'협의'],['요일',f.time],['시간',when]]){
      const cell=el('div');cell.append(el('dt',label),el('dd',value));facts.append(cell)}
    parts.push(facts);
    /* 조건 칩 */
    if(Array.isArray(f.perks)&&f.perks.length){const pk=el('ul','','sd-perks');pk.setAttribute('aria-label','공간 조건');for(const t of f.perks)pk.append(el('li',t));parts.push(pk)}
    /* 이번 주 비는 날 */
    if(YJ){const wk=el('section','','sd-week');wk.setAttribute('aria-labelledby','sdWeekTitle');const h=el('h3','이번 주 비는 날');h.id='sdWeekTitle';
      const row=el('ol');for(const d of YJ.week(f)){const li=el('li','',(d.open?'open':'')+(d.past?' past':'')+(d.today?' today':''));li.append(el('span',d.label),el('b',String(d.date)));li.setAttribute('aria-label',d.label+'요일 '+d.date+'일 '+(d.open?'비어요':'안 비어요'));row.append(li)}
      wk.append(h,row);if(f.time==='협의')wk.append(el('p','요일은 문의해서 정해요.','sd-week-note'));parts.push(wk)}
    /* 사장님 한마디 + 응답 시간 */
    if(!f.mine){const hc=el('div','','sd-host');const av=el('span',(f.address.split(' ').pop()||'요기').slice(0,2),'sd-avatar');av.setAttribute('aria-hidden','true');
      const tx=el('div');tx.append(el('strong',f.host||'공간 주인'),el('p',f.note||'편하게 물어보세요.','sd-note'),el('span',(f.reply||'답이 오면 알려 드려요')+' (예시)','sd-reply'));hc.append(av,tx);parts.push(hc)}
    if(f.mine)parts.push(el('p','이 기기에만 저장된 내 공간이에요.'+(located(f)?'':' 지도에 표시하려면 내 공간에서 주소를 검색해 골라 주세요.'),'sd-mine'));
    const actions=el('div','','sd-actions');
    const go=el('button',located(f)?'지도에서 보기':'주소로 검색','sd-go'), fav=el('button','','sd-fav');go.type=fav.type='button';
    go.onclick=()=>{dialog.close();focus()};
    function sync(){fav.textContent=saved()?'♥ 찜 해제':'♡ 찜하기';fav.setAttribute('aria-pressed',String(saved()))}
    sync();fav.onclick=()=>{toggle();sync();fav.classList.remove('yj-stamped');void fav.offsetWidth;fav.classList.add('yj-stamped');YJ&&YJ.fx('stamp')};
    actions.append(go,fav);parts.push(actions);
    info.append(...parts);
    /* 하단 고정: 가격 + 문의하기 */
    const bar=el('div','','sd-bar');const pr=el('div','','sd-price');
    if(f.mode==='fixed'){pr.append(el('b',Number(f.price).toLocaleString('ko-KR')),el('span','원 / '+f.unit))}else pr.append(el('b',f.mode==='free'?'무료':'가격 협의','word'));
    bar.append(pr);
    if(!f.mine){
      const ask=el('button','문의하기 →','sd-ask yj-ask'), note=el('p','','ask-note sd-asknote');
      ask.type='button';note.setAttribute('aria-live','polite');
      ask.onclick=()=>{if(ask.getAttribute('aria-disabled')==='true')return;ask.setAttribute('aria-disabled','true');note.textContent='예시 공간이라 문의는 전달되지 않았어요.';ask.textContent='예시 공간 · 전송 안 됨';/* 12/20 평가: 안내가 화면 밖에 떠서 버튼 자체에 표시 */};
      bar.append(ask);info.append(note);
    }else bar.append(el('a','내 공간에서 고치기','sd-edit')),bar.lastChild.href='host.html';
    body.replaceChildren(photo,info,bar);dialog.dataset.id=f.id;dialog.classList.add('space-detail','sd');dialog.showModal();dialog.scrollTop=0;
  }
  const favoritesKey='yogijogi-r15-favorites';
  // Other tabs write the same localStorage keys; always merge against the latest saved copy.
  function update(change){const next=change(listings());localStorage.setItem(key,JSON.stringify(next));return next}
  function onChange(cb){window.addEventListener('storage',e=>{if(e.key===null||e.key===key||e.key===favoritesKey)cb({listings:e.key!==favoritesKey,favorites:e.key!==key})})}
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  return {key,favoritesKey,update,onChange,listings,located,schedule,address,price,times,matches,detail};
})();
