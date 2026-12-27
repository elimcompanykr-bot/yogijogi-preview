window.Yogi = (() => {
  const key='yogijogi-r15-local-listings';
  const times={평일:'weekday',주말:'weekend',상시:'always',협의:'negotiable'};
  const located=f=>Array.isArray(f.coords)&&f.coords.length===2&&f.coords.every(Number.isFinite)&&f.coords[0]>=33&&f.coords[0]<=39&&f.coords[1]>=124&&f.coords[1]<=132;
  /* 직접 그린 표시: [{kind:'rect|ellipse|line|arrow|poly',closed:boolean,pts:[[x,y]…]}] 0~1, 최대 10개·점 200개 */
  const okPt=p=>Array.isArray(p)&&p.length===2&&p.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=1);
  const okOutline=o=>Array.isArray(o)&&o.length>=1&&o.length<=10&&o.reduce((n,x)=>n+(Array.isArray(x&&x.pts)?x.pts.length:999),0)<=200&&
    o.every(x=>x&&typeof x==='object'&&['rect','ellipse','line','arrow','poly','dim'].includes(x.kind)&&typeof x.closed==='boolean'&&Array.isArray(x.pts)&&(x.label===undefined||(typeof x.label==='string'&&x.label.length<=12))&&
      (x.kind==='poly'?x.pts.length>=2:x.pts.length===2)&&x.pts.every(okPt));
  /* 요금 단위 여러 개: prices=[{unit:'hour'|'day'|'month'|'year',price:정수 1~1억}] — 짧은 단위가 대표 */
  const UNITS=['hour','day','month','year'], UNIT_KR={hour:'시간',day:'하루',month:'월',year:'1년'};
  const LEGACY={'시간':'hour','일':'day','하루':'day','월':'month','년':'year','1년':'year',hour:'hour',day:'day',month:'month',year:'year'};
  const okPrices=a=>Array.isArray(a)&&a.length>=1&&a.length<=UNITS.length&&new Set(a.map(r=>r&&r.unit)).size===a.length&&
    a.every(r=>r&&typeof r==='object'&&UNITS.includes(r.unit)&&Number.isInteger(r.price)&&r.price>=1&&r.price<=100000000);
  /* 예전 형식(price+unit 하나)도 읽을 때 prices로 바꿔 줌 */
  function prices(f){
    if(!f||f.mode!=='fixed')return [];
    const raw=Array.isArray(f.prices)?f.prices.map(r=>({unit:LEGACY[r&&r.unit]||r&&r.unit,price:Number(r&&r.price)})):
      (f.price!=null&&f.price!==''?[{unit:LEGACY[f.unit]||'day',price:Number(f.price)}]:[]);
    return raw.sort((a,b)=>UNITS.indexOf(a.unit)-UNITS.indexOf(b.unit));
  }
  const won=n=>Number(n).toLocaleString('ko-KR');
  const rateText=r=>won(r.price)+'원 / '+UNIT_KR[r.unit];
  /* 공간 형태(첫 분류) + 쓰임(선택, 여러 개). 예전 데이터는 type·purpose에서 읽어 옴 */
  /* 12/20m 공간 형태 2단: 큰 분류 4개 → 세부. form 칸에는 세부 이름을 저장. 예전 값(대지·주택·창고…)은 읽을 때 자동 변환 */
  const FORM_GROUPS=[
    {name:'땅',icon:'land',sub:'공터·농지·임야',forms:['대지·공터','농지','임야']},
    {name:'건물 안 공간',icon:'bldg',sub:'상가·사무실·창고·집',forms:['상가','사무실','창고·공장','주택 일부']},
    {name:'주차',icon:'park',sub:'주차장·주차 칸',forms:['주차장','건물 주차 칸']},
    {name:'기타',icon:'etc',sub:'직접 적어 주세요',forms:['기타']}];
  const FORMS=FORM_GROUPS.flatMap(g=>g.forms), GROUP_NAMES=FORM_GROUPS.map(g=>g.name);
  const FORM_SUB={'대지·공터':'빈 땅·공터','농지':'전·답·과수원','임야':'산·숲','상가':'가게·매장 앞 자리','사무실':'사무실·회의실','창고·공장':'창고·공장·컨테이너','주택 일부':'마당·창고·차고','주차장':'주차장·주차 면','건물 주차 칸':'건물·상가 주차 칸','기타':'직접 적어 주세요'};
  const FORM_ICON_KEY={'대지·공터':'land','농지':'farm','임야':'forest','상가':'shop','사무실':'office','창고·공장':'store','주택 일부':'house','주차장':'park','건물 주차 칸':'bpark','기타':'etc'};
  /* 구역 표시용 한글 짧은 이름(세부 기준) — '주차-3' */
  const ZONE_NAME={'대지·공터':'공터','농지':'농지','임야':'임야','상가':'상가','사무실':'사무실','창고·공장':'창고','주택 일부':'주택','주차장':'주차','건물 주차 칸':'주차칸','기타':'기타'};
  const OLD_FORM={'대지':'대지·공터','주택':'주택 일부','창고':'창고·공장','공장·창고':'창고·공장','나대지':'대지·공터','기타 공간':'기타','주차':'주차장'};
  const normForm=v=>typeof v!=='string'?'':FORMS.includes(v)?v:(OLD_FORM[v]||'');
  const TYPE_FORM={'나대지':'대지·공터','상가':'상가','주택':'주택 일부','사무실':'사무실','공장·창고':'창고·공장','기타 공간':'기타'};
  const FORM_TYPE={'대지·공터':'나대지','농지':'나대지','임야':'나대지','상가':'상가','사무실':'사무실','창고·공장':'공장·창고','주택 일부':'주택','주차장':'기타 공간','건물 주차 칸':'기타 공간','기타':'기타 공간'};
  const cleanText=(v,n)=>typeof v==='string'?v.replace(/[<>]/g,'').trim().slice(0,n):'';
  const form=f=>(f&&normForm(f.form))||(f&&TYPE_FORM[f.type])||'기타';
  const formLabel=f=>form(f)==='기타'&&f&&cleanText(f.formCustom,20)?cleanText(f.formCustom,20):form(f);
  const groupOf=v=>(FORM_GROUPS.find(g=>g.forms.includes(normForm(v)))||FORM_GROUPS[FORM_GROUPS.length-1]).name;
  const formGroup=f=>groupOf(form(f));
  /* 탐색 필터 값: '전체 형태' | 큰 분류 | 세부(예전 값도 변환) */
  const filterForm=v=>v==='전체 형태'||GROUP_NAMES.includes(v)?v:(normForm(v)||'전체 형태');
  const inFilter=(f,t)=>t==='전체 형태'||form(f)===t||(GROUP_NAMES.includes(t)&&formGroup(f)===t);
  const zoneName=f=>ZONE_NAME[form(f)]||'기타';
  /* 형태 아이콘(브랜드 선 아이콘, 32칸): class a=핑크 선, f=핑크 면, dot=점 */
  const FORM_ICONS={
    park:'<rect x="5" y="4" width="22" height="24" rx="3"/><path d="M12 22V10h5a4 4 0 0 1 0 8h-5" class="a"/>',
    bpark:'<path d="M3 11 16 4l13 7"/><path d="M6 10v18M26 10v18M3 28h26"/><rect x="10" y="15" width="12" height="13" class="f"/><path d="M14 25v-7h3a2 2 0 0 1 0 4h-3"/>',
    land:'<path d="M3 24 11 14l5 6 4-4 9 8z" class="f"/><path d="M3 24h26"/><circle cx="23" cy="8" r="3" class="a"/>',
    farm:'<path d="M4 27 9 17h14l5 10z" class="f"/><path d="M3 27h26M13 17l-2 10M19 17l2 10"/><path d="M16 14V6M16 10c-3 0-4.5-2-4.5-3.5 2.5 0 4.5 1.2 4.5 3.5zM16 9c3 0 4.5-2 4.5-3.5-2.5 0-4.5 1.2-4.5 3.5z" class="a"/>',
    forest:'<path d="M11 4 4 19h14z" class="f"/><path d="M22 9l-6 12h12z"/><path d="M11 19v8M22 21v6M3 27h26"/>',
    bldg:'<path d="M5 28V9l11-5 11 5v19"/><rect x="10" y="15" width="12" height="8" class="f"/><path d="M3 28h26M13 10h6" />',
    shop:'<path d="M5 13v14h22V13"/><path d="M4 6h24l2 7H2z" class="f"/><path d="M13 27v-8h6v8"/>',
    house:'<path d="M4 15 16 5l12 10"/><path d="M7 13v14h18V13"/><rect x="13" y="18" width="6" height="9" class="f"/>',
    store:'<path d="M3 12 16 5l13 7v15H3z"/><path d="M8 27V16h16v11M8 20h16M8 24h16" class="a"/>',
    office:'<rect x="7" y="4" width="18" height="24" rx="1"/><path d="M11 9h3M18 9h3M11 14h3M18 14h3M11 19h3M18 19h3" class="a"/><path d="M14 28v-4h4v4"/>',
    etc:'<circle cx="16" cy="16" r="11"/><path d="M12.5 13a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3v.5" class="a"/><circle cx="16" cy="23" r="1.2" class="dot"/>'};
  const formIconSvg=(k,size)=>'<svg viewBox="0 0 32 32" width="'+(size||30)+'" height="'+(size||30)+'" aria-hidden="true">'+(FORM_ICONS[k]||FORM_ICONS.etc)+'</svg>';
  /* R59 공유: 정적 OG 페이지를 거쳐 상세로 이동. */
  function shareId(f){const raw=f&&((f.sid)||((f.id||'').startsWith('sv-')?f.id.slice(3):window.YogiData?.serverIdOf?.(f.id)));return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(raw||''))?String(raw):null}
  async function share(f,host){
    const sid=shareId(f);if(!sid)return 'unavailable';const url=location.origin+'/s/'+encodeURIComponent(sid)+'/?src=share';const t=f.title+' · 요기조기';
    if(navigator.share){try{await navigator.share({title:t,url});return 'shared'}catch(e){if(e&&e.name==='AbortError')return 'cancel'}}
    let ok=false;try{await navigator.clipboard.writeText(url);ok=true}catch{}
    let tt=document.getElementById('yjShareToast');const parent=host||document.body;
    if(!tt){tt=document.createElement('div');tt.className='yj-share-toast';tt.id='yjShareToast';tt.setAttribute('role','status')}
    if(tt.parentNode!==parent)parent.append(tt);
    tt.textContent=ok?'링크를 복사했어요':url;tt.hidden=false;clearTimeout(tt._t);tt._t=setTimeout(()=>{tt.hidden=true},2400);return ok?'copied':'shown';
  }
  const SHARE_SVG='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3.5"/><path d="m7.5 8 4.5-4.5L16.5 8"/><path d="M5 11.5V19a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-7.5"/></svg>';
  function shareButton(f,cls,host){const b=document.createElement('button');b.type='button';b.className='yj-share-ic'+(cls?' '+cls:'');b.setAttribute('aria-label',f.title+' 공유');b.title='공유';b.innerHTML=SHARE_SVG;b.addEventListener('click',e=>{e.stopPropagation();share(f,typeof host==='function'?host():host)});return b}
  const uses=f=>!f?[]:Array.isArray(f.uses)?f.uses.filter(u=>typeof u==='string'&&u.trim()):(typeof f.purpose==='string'&&f.purpose.trim()?[f.purpose.trim()]:[]);
  const usesText=f=>uses(f).join('·');
  const okUses=a=>a===undefined||(Array.isArray(a)&&a.length<=6&&a.every(u=>typeof u==='string'&&u.length>=1&&u.length<=20));
  /* 공공 데이터(브이월드)로 불러와 사장님이 확인한 기본 정보: 글자·숫자만 남김 */
  function cleanLand(l){if(!l||typeof l!=='object'||l.confirmed!==true)return null;const n=Number(l.landArea);
    return {pnu:/^\d{19}$/.test(l.pnu)?l.pnu:null,jibunAddress:cleanText(l.jibunAddress,80),jimok:cleanText(l.jimok,10),landArea:Number.isFinite(n)&&n>0&&n<1e9?n:null,buildingUse:cleanText(l.buildingUse,30)||null,edited:l.edited===true,source:'vworld',confirmed:true}}
  /* 12/20 같은 건물 여러 공간: spot=건물 안 위치(선택 20자), groupId=같은 주소 첫 공간 id. 사진 여러 장(최대 5) */
  const okPhotos=a=>Array.isArray(a)&&a.length>=1&&a.length<=5&&a.every(s=>typeof s==='string'&&s.length>0);
  const spot=f=>cleanText(f&&f.spot,20);
  const titleSpot=f=>f.title+(spot(f)?' · '+spot(f):'');
  const photoPlaceholder='assets/spot-mark.svg';
  const photosOf=f=>f&&okPhotos(f.photos)?f.photos:(f&&f.photo?[f.photo]:[]);
  const sameCoords=(a,b)=>located(a)&&located(b)&&a.coords[0]===b.coords[0]&&a.coords[1]===b.coords[1];
  const sameBuilding=(a,b)=>!!a&&!!b&&((a.groupId||a.id)===(b.groupId||b.id)||sameCoords(a,b)||(!!a.address&&a.address===b.address&&!!a.mine&&!!b.mine));
  function listings(){
    try {
      const rows=JSON.parse(localStorage.getItem(key));
      /* 이용 목적: 기본 4개 또는 직접 입력 1~20자(<,> 제거). outline: 선택, 0~1 숫자 배열만 */
      return rows.filter(f=>f&&typeof f==='object').map(f=>({...f,purpose:typeof f.purpose==='string'?f.purpose.replace(/[<>]/g,'').trim():f.purpose,uses:Array.isArray(f.uses)?f.uses.map(u=>cleanText(u,20)).filter(Boolean):f.uses,form:f.form===undefined?undefined:(normForm(f.form)||f.form),formCustom:cleanText(f.formCustom,20)||null,land:cleanLand(f.land),outline:okOutline(f.outline)?f.outline:null,spot:cleanText(f.spot,20)||null,groupId:/^own-\d+$/.test(f.groupId)&&f.groupId!==f.id?f.groupId:null,photos:okPhotos(f.photos)?f.photos:null,photoPending:f.photoPending===true})).filter(f=>/^own-\d+$/.test(f.id)&&['address','title','photo'].every(k=>typeof f[k]==='string')&&
        ['나대지','상가','주택','사무실','공장·창고','기타 공간'].includes(f.type)&&
        (['주차','물품 보관','무인판매','촬영'].includes(f.purpose)||(typeof f.purpose==='string'&&f.purpose.length>=1&&f.purpose.length<=20)||(f.purpose===''&&Array.isArray(f.uses)))&&okUses(f.uses)&&(f.form===undefined||FORMS.includes(f.form))&&Object.hasOwn(times,f.time)&&
        ['fixed','free','negotiable'].includes(f.mode)&&(f.mode!=='fixed'||okPrices(prices(f)))).map(f=>({...f,prices:prices(f),mine:true,coords:located(f)?f.coords:null,...(f.photoPending?{photo:photoPlaceholder,photos:null,photoKeys:undefined,outline:null}:{})}));
    } catch {return []}
  }
  const schedule=f=>f.time+(f.start&&f.end?' '+f.start+'–'+f.end+(f.end<f.start?' (다음 날)':''):'');
  const address=f=>f.address+(f.area?' · '+f.area+'㎡':'');
  const price=f=>{const p=prices(f);return f.mode==='fixed'?(p.length?rateText(p[0]):'가격 협의'):f.mode==='free'?'무료':'가격 협의'};
  const moreRates=f=>Math.max(0,prices(f).length-1);
  const moreText=f=>moreRates(f)?'외 '+moreRates(f)+'개 요금':'';
  const priceAll=f=>{const p=prices(f);return f.mode==='fixed'&&p.length?p.map(rateText).join(' · '):price(f)};
  const unitsText=f=>prices(f).map(r=>UNIT_KR[r.unit]).join('·');
  /* R57 검색: 입력을 띄어쓰기로 나눠, 지역어(시·도·시·군·구·동)는 주소로, 나머지는 형태·쓰임·제목으로 각각 맞춤 ('양산 공터') */
  const KR=()=>window.YogiKR||null;
  const SYN={공터:['공터','대지'],빈땅:['대지','농지','임야','공터'],땅:['대지','농지','임야','공터'],토지:['대지','농지','임야'],주차장:['주차'],자리:[''],캠핑카:['주차'],트레일러:['주차'],화물차:['주차'],트럭:['주차'],보관:['보관','창고'],창고:['창고'],매장:['상가','무인판매'],가게:['상가','무인판매']};
  const searchParts=q=>{const toks=String(q||'').normalize('NFKC').toLowerCase().trim().split(/\s+/).filter(Boolean),k=KR(),region=[],other=[];
    for(const t of toks){const h=k&&k.regionHit(t);(h?region:other).push(h?{tok:t,hit:h}:t)}return {region,other}};
  const regionOk=(f,r)=>{const k=KR(),a=String(f.address||'');if(k?k.addressHas(a,r.tok):a.includes(r.tok))return true;
    /* 동 후보 단어(…동·읍·면·리·가)는 주소가 아니어도 제목·형태에 맞으면 통과 */
    return r.hit&&r.hit.kind==='dong'&&otherOk(f,r.tok)};
  const otherOk=(f,t)=>{const hay=[f.title,f.type,formLabel(f),usesText(f),f.spot,f.form].join(' ').toLowerCase();if(hay.includes(t))return true;
    const syn=SYN[t];if(syn&&syn.some(w=>w===''||hay.includes(w)))return true;return String(f.address||'').toLowerCase().includes(t)};
  const matchParts=(f,p,{regionOnly=false}={})=>p.region.every(r=>regionOk(f,r))&&(regionOnly||p.other.every(t=>otherOk(f,t)));
  const matches=(f,q)=>{const p=searchParts(q);if(!p.region.length&&!p.other.length)return true;
    if([f.title,f.address,f.type,formLabel(f),usesText(f)].join(' ').toLowerCase().includes(String(q).trim().toLowerCase()))return true;return matchParts(f,p)};
  /* 지역어의 대표 좌표(시·군·구청 근사) — 0건일 때 가까운 공간 찾기용 */
  /* 같은 이름의 시·군·구('고성', '중구')는 평균 내지 않고 후보 좌표를 모두 돌려줌 — 시·도만 쓴 경우는 그 시·도 중심 하나 */
  const regionCenters=q=>{const p=searchParts(q);for(const r of p.region){const it=r.hit.items;if(!it||!it.length)continue;
    if(r.hit.kind==='sido'){const lat=it.reduce((s,x)=>s+x.lat,0)/it.length,lng=it.reduce((s,x)=>s+x.lng,0)/it.length;return [[lat,lng]]}
    return it.map(x=>[x.lat,x.lng])}return []};
  const regionCenter=q=>regionCenters(q)[0]||null;
  function lightbox(srcs,start,title){
    let d=document.getElementById('yjLightbox');
    if(!d){d=document.createElement('dialog');d.id='yjLightbox';d.className='yj-lb';d.setAttribute('aria-label','사진 크게 보기');
      d.innerHTML='<div class="yj-lb-top"><span aria-live="polite"></span><button type="button" class="yj-lb-x" aria-label="닫기">×</button></div><div class="yj-lb-track"></div><button type="button" class="yj-lb-nav prev" aria-label="이전 사진">‹</button><button type="button" class="yj-lb-nav next" aria-label="다음 사진">›</button>';
      document.body.append(d);
      const track=d.querySelector('.yj-lb-track'),count=d.querySelector('.yj-lb-top span');
      const at=()=>Math.round(track.scrollLeft/Math.max(1,track.clientWidth));
      const go=i=>{const n=track.children.length;i=Math.max(0,Math.min(n-1,i));track.scrollTo({left:i*track.clientWidth,behavior:'smooth'})};
      const sync=()=>{const n=track.children.length,i=at();count.textContent=(d.dataset.title||'')+(n>1?'  '+(i+1)+' / '+n:'');d.querySelector('.prev').hidden=n<2||i<=0;d.querySelector('.next').hidden=n<2||i>=n-1};
      track.addEventListener('scroll',()=>{clearTimeout(d._t);d._t=setTimeout(sync,60)},{passive:true});
      d.querySelector('.yj-lb-x').onclick=()=>d.close();d.querySelector('.prev').onclick=()=>go(at()-1);d.querySelector('.next').onclick=()=>go(at()+1);
      d.addEventListener('keydown',e=>{if(e.key==='ArrowRight'){e.preventDefault();go(at()+1)}else if(e.key==='ArrowLeft'){e.preventDefault();go(at()-1)}});
      d.addEventListener('click',e=>{if(e.target===d||e.target.tagName==='FIGURE')d.close()});
      d._sync=sync;}
    const track=d.querySelector('.yj-lb-track');d.dataset.title=title||'';
    track.replaceChildren(...srcs.map((src,i)=>{const fg=document.createElement('figure');const im=document.createElement('img');im.src=src;im.alt=(title||'사진')+' '+(i+1)+'번째';im.decoding='async';fg.append(im);return fg}));
    if(!d.open)d.showModal();
    requestAnimationFrame(()=>{track.scrollLeft=(start||0)*track.clientWidth;d._sync();d.querySelector('.yj-lb-x').focus()});
  }
  function detail(f, saved, toggle, focus, opts){
    /* R58: 조회 기록 — 서버 공간만, 내 공간 제외, 같은 기기·같은 공간은 하루 한 번(localStorage). 기다리지 않음 */
    try{if(f&&f.server&&!f.mine&&f.sid&&window.YogiData&&YogiData.log){const K='yogijogi-view-log',day=new Date().toISOString().slice(0,10);let m={};try{m=JSON.parse(localStorage.getItem(K)||'{}')||{}}catch{}
      if(m[f.sid]!==day){for(const k of Object.keys(m))if(m[k]!==day)delete m[k];m[f.sid]=day;try{localStorage.setItem(K,JSON.stringify(m))}catch{}YogiData.log('view',{region:window.YogiKR?YogiKR.labelOf(f.address):null,form:f.form,use:(f.uses||[])[0]||null,space:f.sid})}}}catch{}
    const dialog=document.getElementById('detail'), body=document.getElementById('detailBody'), YJ=window.YJ;
    const dt=document.getElementById('detailTitle');dt.textContent=f.title;if(spot(f)){const sp=document.createElement('span');sp.className='yj-spot';sp.textContent=spot(f);dt.append(' ',sp)}
    opts=opts||{};
    const el=(tag,text,cls)=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
    /* 사진: 상세는 컬러 기본 + 빈자리 핑크 윤곽 + 구역 번호 */
    const photo=el('div','','sd-photo');photo.dataset.respray='';
    const img=el('img');img.src=f.photo;img.alt=f.title;photo.append(img);
    /* 핑크 윤곽은 저장된 outline이 있을 때만 (자동 윤곽 없음) */
    if(YJ){const mk=YJ.markFor(f,img,{sw:7});if(mk){photo.append(mk);photo.append(el('span',YJ.zone(f),'sd-zone'))}
      if(f.area){const a=el('span',f.area+'㎡','sd-area');photo.append(a)}}
    if(f.photoPending)photo.append(el('span','사진 준비 중','yj-pending'));
    const gallery=f.photoPending?[]:photosOf(f).filter(src=>src!==photoPlaceholder);let strip=null,cur=0;
    if(gallery.length>1){strip=el('div','','yj-strip');strip.setAttribute('aria-label','사진 '+gallery.length+'장');gallery.forEach((src,i)=>{const b=el('button','','yj-strip-b');b.type='button';b.setAttribute('aria-label',(i+1)+'번째 사진 보기');b.setAttribute('aria-pressed',String(i===0));const t=el('img');t.src=src;t.alt='';b.append(t);
      b.onclick=()=>{cur=i;img.src=src;photo.querySelector('.yj-mk')?.toggleAttribute('hidden',i!==0);for(const x of strip.children)x.setAttribute('aria-pressed',String(x===b))};strip.append(b)})}
    /* 1220w: 사진을 누르면 전체 화면(여러 장은 좌우로 넘김, 닫기·Esc) */
    if(gallery.length){const z=el('button','','sd-zoom');z.type='button';z.setAttribute('aria-label','사진 크게 보기'+(gallery.length>1?' · '+gallery.length+'장':''));z.textContent='⤢ 크게'+(gallery.length>1?' · '+gallery.length+'장':'');photo.append(z);
      photo.addEventListener('click',e=>{if(e.target.closest('.yj-strip'))return;lightbox(gallery,cur,f.title)})}
    const info=el('div','','sd-info');
    const tags=el('div','','sd-tags');tags.append(el('span',formLabel(f),'sd-tag pk'));for(const u of uses(f))tags.append(el('span',u,'sd-tag'));tags.append(el('span',f.time,'sd-tag'));
    const addr=el('p',f.address+(f.mine?'':' · 정확한 자리는 문의 후 알려 드려요'),'sd-addr');
    /* 상단 대표 가격(가장 짧은 단위) + 외 N개 요금 */
    const top=el('p','','sd-top-price');top.append(el('b',price(f)));if(moreRates(f))top.append(el('small',moreText(f),'yj-more'));
    const parts=[top,tags,addr];if(spot(f))tags.prepend(el('span','건물 안 · '+spot(f),'sd-tag yj-spot-tag'));
    if(YJ){const st=el('p','','sd-status');st.innerHTML='<i aria-hidden="true"></i>';st.append(YJ.status(f));parts.push(st)}
    /* 조건 칸 */
    const facts=el('dl','','sd-facts');
    const when=f.start&&f.end?f.start+'–'+f.end+(f.end<f.start?' (다음 날)':''):'협의';
    const rates=prices(f);
    for(const [label,value] of [['넓이',f.area?f.area+'㎡':'협의'],['단위',f.mode==='fixed'&&rates.length?unitsText(f):f.mode==='free'?'무료':'협의'],['요일',f.time],['시간',when]]){
      const cell=el('div');cell.append(el('dt',label),el('dd',value));facts.append(cell)}
    parts.push(facts);
    /* 요금 표: 단위별 가격 */
    if(f.mode==='fixed'&&rates.length){const sec=el('section','','sd-rates');const h=el('h3','요금');const tb=el('table');tb.append(el('caption','단위별 요금','sr-only'));const hd=el('thead'),hr=el('tr');hr.append(el('th','단위'),el('th','가격'));hd.append(hr);const bd=el('tbody');for(const r of rates){const tr=el('tr');const th=el('th',UNIT_KR[r.unit]);th.scope='row';tr.append(th,el('td',won(r.price)+'원'));bd.append(tr)}tb.append(hd,bd);sec.append(h,tb);parts.push(sec)}
    /* 조건 칩 */
    if(Array.isArray(f.perks)&&f.perks.length){const pk=el('ul','','sd-perks');pk.setAttribute('aria-label','공간 조건');for(const t of f.perks)pk.append(el('li',t));parts.push(pk)}
    /* 이번 주 비는 날 — R57: 월·1년 단위로만 빌려주는 공간은 숨김(주간 달력이 맞지 않음) */
    const monthOnly=f.mode==='fixed'&&rates.length>0&&rates.every(r=>r.unit==='month'||r.unit==='year');
    if(YJ&&!monthOnly){const wk=el('section','','sd-week');wk.setAttribute('aria-labelledby','sdWeekTitle');const h=el('h3','이번 주 비는 날');h.id='sdWeekTitle';
      const row=el('ol');for(const d of YJ.week(f)){const li=el('li','',(d.open?'open':'')+(d.past?' past':'')+(d.today?' today':''));li.append(el('span',d.label),el('b',String(d.date)));li.setAttribute('aria-label',d.label+'요일 '+d.date+'일 '+(d.open?'비어요':'안 비어요'));row.append(li)}
      wk.append(h,row);if(f.time==='협의')wk.append(el('p','요일은 문의해서 정해요.','sd-week-note'));parts.push(wk)}
    /* 사장님 한마디 + 응답 시간 */
    if(!f.mine){const hc=el('div','','sd-host');const av=el('span',(f.address.split(' ').pop()||'요기').slice(0,2),'sd-avatar');av.setAttribute('aria-hidden','true');
      const tx=el('div');tx.append(el('strong',f.host||'공간 주인'),el('p',f.note||'편하게 물어보세요.','sd-note'),el('span',(f.reply||'문의하면 공간 주인에게 바로 전달돼요')+(f.server?'':' (예시)'),'sd-reply'));hc.append(av,tx);parts.push(hc)}
    const sib=Array.isArray(opts.siblings)?opts.siblings.filter(x=>x.id!==f.id):[];
    if(sib.length){const sec=el('section','','yj-sibs');sec.append(el('h3','이 건물 다른 공간 '+sib.length+'곳'));for(const s of sib){const b=el('button','','yj-sib');b.type='button';const t=el('img');t.src=photosOf(s)[0]||'';t.alt='';const tx=el('span');tx.append(el('b',spot(s)||s.title),el('small',price(s)));b.append(t,tx);b.onclick=()=>opts.openSibling&&opts.openSibling(s.id);sec.append(b)}parts.push(sec)}
    if(f.mine)parts.push(el('p',(window.YogiData&&YogiData.enabled&&YogiData.user?'내가 올린 공간이에요.':'이 기기에만 저장된 내 공간이에요.')+(located(f)?'':' 지도에 표시하려면 내 공간에서 주소를 검색해 골라 주세요.'),'sd-mine'));
    const actions=el('div','','sd-actions');
    const go=el('button',located(f)?'지도에서 보기':'주소로 검색','sd-go'), fav=el('button','','sd-fav');go.type=fav.type='button';
    go.onclick=()=>{dialog.close();focus()};
    function sync(){fav.textContent=saved()?'♥ 찜 해제':'♡ 찜하기';fav.setAttribute('aria-pressed',String(saved()))}
    sync();fav.onclick=()=>{toggle();sync();fav.classList.remove('yj-stamped');void fav.offsetWidth;fav.classList.add('yj-stamped');YJ&&YJ.fx('stamp')};
    actions.append(go,fav);parts.push(actions);/* 1220w_C: 상단 바 오른쪽 — 공유·관심 아이콘(에어비앤비 상세 방식) */{const hd=dialog.querySelector('.dialog-head');if(hd){let ic=hd.querySelector('.sd-icons');if(!ic){ic=el('div','','sd-icons');const x=hd.querySelector('#closeDetail');x?hd.insertBefore(ic,x):hd.append(ic)}const sh=el('button','','sd-ic sd-share');sh.type='button';sh.setAttribute('aria-label','공유');sh.title='공유';sh.innerHTML=SHARE_SVG;const hf=el('button','','sd-ic sd-hfav');hf.type='button';const hsync=()=>{const on=saved();hf.setAttribute('aria-pressed',String(on));hf.setAttribute('aria-label',on?'관심 해제':'관심 저장');hf.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="'+(on?'#FF2D87':'none')+'" stroke="'+(on?'#FF2D87':'currentColor')+'" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 7.5 2.7c0 5.6-7.5 10.2-7.5 10.2z"/></svg>'};hsync();hf.onclick=()=>{toggle();hsync();sync()};const of=fav.onclick;fav.onclick=()=>{of();hsync()};sh.onclick=()=>share(f,dialog);ic.replaceChildren(sh,hf)}}
    info.append(...parts);
    /* 하단 고정: 가격 + 문의하기 */
    const bar=el('div','','sd-bar');const pr=el('div','','sd-price');
    if(f.mode==='fixed'&&rates.length){pr.append(el('b',won(rates[0].price)),el('span','원 / '+UNIT_KR[rates[0].unit]));if(rates.length>1)pr.append(el('small',moreText(f),'yj-more'))}else pr.append(el('b',f.mode==='free'?'무료':'가격 협의','word'));
    bar.append(pr);
    if(!f.mine){
      const ask=el('button','문의하기 →','sd-ask yj-ask'), note=el('p','','ask-note sd-asknote');
      ask.type='button';note.setAttribute('aria-live','polite');
      ask.onclick=()=>{/* 12/20s 서버 공간이면 문의 보내기 시트(data-ui.js) */if(window.YogiUI&&YogiUI.ask(f))return;if(ask.getAttribute('aria-disabled')==='true')return;ask.setAttribute('aria-disabled','true');note.textContent='예시 공간이라 문의는 전달되지 않았어요.';ask.textContent='예시 공간 · 전송 안 됨';/* 12/20 평가: 안내가 화면 밖에 떠서 버튼 자체에 표시 */};
      bar.append(ask);info.append(note);
    }else bar.append(el('a','내 공간에서 고치기','sd-edit')),bar.lastChild.href='host.html';
    /* 12/20s 연결 고지·신고 버튼·예시 표시(data-ui.js) */if(window.YogiUI)YogiUI.detail(f,info);
    body.replaceChildren(...(strip?[photo,strip,info,bar]:[photo,info,bar]));dialog.dataset.id=f.id;dialog.classList.add('space-detail','sd');if(opts.inline){if(!dialog.open)dialog.show()}else if(!dialog.open)dialog.showModal();dialog.scrollTop=0;
  }
  const favoritesKey='yogijogi-r15-favorites';
  // Other tabs write the same localStorage keys; always merge against the latest saved copy.
  function update(change){const next=change(listings());localStorage.setItem(key,JSON.stringify(next));return next}
  function onChange(cb){window.addEventListener('storage',e=>{if(e.key===null||e.key===key||e.key===favoritesKey)cb({listings:e.key!==favoritesKey,favorites:e.key!==key})})}
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
  return {lightbox,spot,titleSpot,photosOf,photoPlaceholder,sameBuilding,sameCoords,okPhotos,key,favoritesKey,update,onChange,listings,located,schedule,address,price,times,matches,searchParts,matchParts,regionCenter,regionCenters,detail,FORMS,FORM_TYPE,FORM_GROUPS,GROUP_NAMES,FORM_SUB,FORM_ICON_KEY,FORM_ICONS,formIconSvg,normForm,groupOf,formGroup,filterForm,inFilter,zoneName,share,shareButton,form,formLabel,uses,usesText,cleanLand,UNITS,UNIT_KR,prices,okPrices,moreRates,moreText,priceAll,unitsText,rateText};
})();
