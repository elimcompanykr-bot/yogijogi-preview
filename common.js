window.Yogi = (() => {
  const key='yogijogi-r15-local-listings';
  const times={평일:'weekday',주말:'weekend',상시:'always',협의:'negotiable'};
  const located=f=>Array.isArray(f.coords)&&f.coords.length===2&&f.coords.every(Number.isFinite)&&f.coords[0]>=33&&f.coords[0]<=39&&f.coords[1]>=124&&f.coords[1]<=132;
  function listings(){
    try {
      const rows=JSON.parse(localStorage.getItem(key));
      return rows.filter(f=>f&&/^own-\d+$/.test(f.id)&&['address','title','photo'].every(k=>typeof f[k]==='string')&&
        ['나대지','상가','주택','사무실','공장·창고','기타 공간'].includes(f.type)&&
        ['주차','물품 보관','무인판매','촬영'].includes(f.purpose)&&Object.hasOwn(times,f.time)&&
        ['fixed','free','negotiable'].includes(f.mode)).map(f=>({...f,mine:true,coords:located(f)?f.coords:null}));
    } catch {return []}
  }
  const schedule=f=>f.time+(f.start&&f.end?' '+f.start+'–'+f.end+(f.end<f.start?' (다음 날)':''):'');
  const address=f=>f.address+(f.area?' · '+f.area+'㎡':'');
  const price=f=>f.mode==='fixed'?Number(f.price).toLocaleString('ko-KR')+'원 / '+f.unit:f.mode==='free'?'무료':'가격 협의';
  const matches=(f,q)=>[f.title,f.address,f.type,f.purpose].join(' ').toLowerCase().includes(q.trim().toLowerCase());
  function detail(f, saved, toggle, focus){
    const dialog=document.getElementById('detail'), body=document.getElementById('detailBody');
    document.getElementById('detailTitle').textContent=f.title;
    const el=(tag,text)=>{const e=document.createElement(tag);e.textContent=text;return e};
    const img=el('img','');img.src=f.photo;img.alt=f.title;
    const info=el('section',''), facts=el('dl',''), actions=el('div','');
    for(const [label,value] of [['공간',f.type+' · '+f.purpose],['위치',address(f)],['이용 시간',schedule(f)]])
      facts.append(el('dt',label),el('dd',value));
    const go=el('button',located(f)?'지도에서 보기':'주소로 검색'), fav=el('button','');
    go.onclick=()=>{dialog.close();focus()};
    function sync(){fav.textContent=saved()?'♥ 관심 해제':'♡ 관심 저장';fav.setAttribute('aria-pressed',String(saved()))}
    sync();fav.onclick=()=>{toggle();sync()};
    actions.append(go,fav);
    const parts=[el('strong',price(f)),facts];
    if(f.mine)parts.push(el('p','이 기기에만 저장된 내 공간이에요.'+(located(f)?'':' 지도에 표시하려면 내 공간에서 주소를 검색해 골라 주세요.')));
    if(!f.mine){
      const cta=el('div',''), ask=el('button','이 공간 문의하기'), note=el('p','');
      cta.className='cta';ask.type='button';note.className='ask-note';note.setAttribute('aria-live','polite');
      ask.onclick=()=>{if(ask.getAttribute('aria-disabled')==='true')return;ask.setAttribute('aria-disabled','true');note.textContent='예시 공간이라 문의는 전달되지 않았어요.'};
      cta.append(ask);parts.push(cta,note);
    }
    info.append(...parts,actions);
    body.replaceChildren(img,info);dialog.dataset.id=f.id;dialog.classList.add('space-detail');dialog.showModal();dialog.scrollTop=0;
  }
  const favoritesKey='yogijogi-r15-favorites';
  // Other tabs write the same localStorage keys; always merge against the latest saved copy.
  function update(change){const next=change(listings());localStorage.setItem(key,JSON.stringify(next));return next}
  function onChange(cb){window.addEventListener('storage',e=>{if(e.key===null||e.key===key||e.key===favoritesKey)cb({listings:e.key!==favoritesKey,favorites:e.key!==key})})}
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  return {key,favoritesKey,update,onChange,listings,located,schedule,address,price,times,matches,detail};
})();
