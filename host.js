"use strict";
/* 12/20 등록 흐름: ① 주소(공공 데이터 확인) → ② 공간 형태(+쓰임 선택) → ③ 사진 → ④ 조건·요금 → ⑤ 확인. 화면마다 할 일 하나, 주 버튼 하나. */
const YJok=o=>!!(window.YJ&&YJ.okOutline(o));
const STD_USES=['주차','물품 보관','무인판매','촬영'];
const cleanPurpose=v=>String(v||'').replace(/[<>]/g,'').trim().slice(0,20);
const $=id=>document.getElementById(id), ce=(tag,cls,text)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const times=['평일','주말','상시','협의'], PRICE_MODES=['fixed','negotiable','free'], STEPS=5;
const RESTRICTED_LAND=['전','답','과수원','임야','도로','하천'];
const selectedValue=(options,value)=>options.includes(value)?value:'';
let lookedUpJimok='';
/* 12/20m 형태 2단(큰 분류 → 세부): 목록·아이콘은 common.js(Yogi.FORM_GROUPS·FORM_ICONS)에서 같이 씀 */
const formIcon=k=>{const s=document.createElement('span');s.className='yj-form-ic';s.setAttribute('aria-hidden','true');s.innerHTML=Yogi.formIconSvg(k,30);return s};
/* R56: 농지(형태 '농지' 또는 지목 전·답·과수원) 안내 — 막지는 않음 */
const FARM_NOTE='농지는 농지법상 임대·사용대가 제한될 수 있어요. 가능한 경우인지 확인 후 올려 주세요.';
/* 농지·임야: 계약 전 확인 안내(닫을 수 있음, 단정하지 않음) */
const FORM_NOTICE={농지:FARM_NOTE+' 법(농지법 제23조)이 정한 경우가 아니면 임대 계약은 효력이 없을 수 있어요. 농사 외 용도(주차·적치 등)는 따로 허가가 필요할 수 있어요. 계약 전 읍·면사무소나 농지은행에 확인해 주세요.',임야:'산지는 용도에 따라 허가가 필요할 수 있어요. 계약 전 시·군청에 확인해 주세요.'};
/* 형태별 넓이 추천(그리기 넓이 창·조건 단계) */
const AREA_HINT={주차장:[['주차 1칸',12.5],['주차 2칸',25]],'건물 주차 칸':[['주차 1칸',12.5],['주차 2칸',25]],'창고·공장':[['컨테이너 1대',15],['작은 창고 3평',10]],상가:[['매대 한 칸',3],['가게 앞 자리',6]],'대지·공터':[['차 1대 자리',12.5],['텐트 1동',9]],농지:[['텃밭 10평',33],['밭 100평',330]],임야:[['텐트 1동',9],['100평',330]],'주택 일부':[['마당 일부',20],['차고 1칸',15]],사무실:[['1인 자리',5],['작은 회의실',15]],기타:[['1평',3.3],['5평',16.5]]};
let mine=Yogi.listings();
let outline=null,step=1,photo='',photoLoading=false,uploadEpoch=0,regTime='',mode='',toastTimer,editId=null;
let formGroup='',noticeShut='',form='',uses=[],useCustomOn=false,land=null,landDraft=null,landState='idle',landSeq=0,manualAddress=false,formTouched=false;
/* 12/20 같은 건물 여러 공간·사진 여러 장 */
let photos=[],photoPending=false,groupId=null,lastSavedId=null,mainOn=null,mainStep=0;
const REDUCE=matchMedia('(prefers-reduced-motion: reduce)').matches, TOUCH=matchMedia('(hover:none)').matches;
const cleanSpot=v=>String(v||'').replace(/[<>]/g,'').trim().slice(0,20);
function toast(t,act){const el=$('toast');el.replaceChildren(ce('span','',t));if(act&&act.label){const b=ce('button','yj-toast-act',act.label);b.type='button';b.onclick=()=>{clearTimeout(toastTimer);el.hidden=true;act.run()};el.append(b)}el.hidden=false;clearTimeout(toastTimer);if(act&&act.stay)return;toastTimer=setTimeout(()=>{el.hidden=true;act&&act.done&&act.done()},act?6000:2500)}
/* R56: 로그인 상태면 서버 반영 결과를 기다려 성공일 때만 성공 문구, 실패면 '다시 시도' */
const serverOn=()=>!!(window.YogiData&&YogiData.enabled&&YogiData.user&&YogiData.syncNow);
const syncState=f=>window.YogiData&&YogiData.syncStatus?YogiData.syncStatus(f):'local';
async function reportPublish(id,msg){
 if(!serverOn()){toast(msg.local);return 'local'}
 toast(msg.wait||'서버에 올리는 중이에요…',{stay:true});
 let st='failed';try{await YogiData.syncNow();st=syncState(Yogi.listings().find(x=>x.id===id))}catch{}
 mine=Yogi.listings();if(!$('managePanel').hidden)renderMine();
 if(st==='ok'){toast(msg.ok);return st}
 if(st==='skip'){toast('이 기기에만 저장했어요. 다른 사람에게는 안 보여요.');return st}
 toast(msg.fail||'아직 공개되지 않았어요.',{label:'다시 시도',stay:true,run:()=>reportPublish(id,msg).then(s=>msg.after&&msg.after(s))});return st}
function chip(container,values,selectedValue,onClick,labelFn=x=>x){container.replaceChildren(...values.map(x=>{let b=ce('button','',labelFn(x));b.type='button';b.setAttribute('aria-pressed',String(x===selectedValue));b.onclick=()=>{onClick(x);let replacement=[...container.children].find(el=>el.textContent===labelFn(x));replacement?.focus({preventScroll:true})};return b}))}

// ── 요금 단위 여러 개(시간·하루·월·1년): 켠 단위마다 가격(천 단위 콤마)
const RATE_UNITS=['month','year','day','hour'];/* R57: 화면 순서 — 월 먼저. 저장·표시 정렬은 common.js UNITS가 따로 맡음 */
const digits=v=>String(v||'').replace(/[^\d]/g,'');
const rateNum=u=>{const d=digits($('rate-'+u).value);return d?Number(d):NaN};
function syncRates(){for(const u of RATE_UNITS){const on=$('rateOn-'+u).checked,inp=$('rate-'+u);inp.disabled=!on;inp.closest('.yj-rate').dataset.on=String(on)}}
function setRates(list){for(const u of RATE_UNITS){const r=(list||[]).find(x=>x.unit===u);$('rateOn-'+u).checked=!!r;$('rate-'+u).value=r?Number(r.price).toLocaleString('ko-KR'):''}syncRates()}
function readRates(){return RATE_UNITS.filter(u=>$('rateOn-'+u).checked).map(u=>({unit:u,price:rateNum(u)})).filter(r=>Number.isFinite(r.price))}
for(const u of RATE_UNITS){
 $('rateOn-'+u).addEventListener('change',()=>{syncRates();clearFieldError('rateOn-month');clearFieldError('rate-'+u);if($('rateOn-'+u).checked)$('rate-'+u).focus({preventScroll:true});renderStep()});
 $('rate-'+u).addEventListener('input',e=>{const el=e.target,d=digits(el.value).replace(/^0+(?=\d)/,'').slice(0,9);const f=d?Number(d).toLocaleString('ko-KR'):'';if(el.value!==f){el.value=f;try{el.setSelectionRange(f.length,f.length)}catch{}}});
}

// ── 공간 형태 카드 + 쓰임 칩
function ensureFormUi(){
 if(!$('formGroups')){const g=ce('div','yj-picks yj-forms yj-groups');g.id='formGroups';g.setAttribute('role','group');g.setAttribute('aria-label','큰 분류');g.tabIndex=-1;$('formPicks').before(g)}
 if(!$('formNotice')){const n=ce('div','yj-notice');n.id='formNotice';n.setAttribute('role','note');n.hidden=true;$('formCustomWrap').after(n)}
}
function pickForm(v){if(form!==v)noticeShut='';form=v;formGroup=Yogi.groupOf(v);formTouched=true;clearFieldError('formPicks');clearFieldError('formGroups');markDraft();renderStep()}
function renderForms(){
 ensureFormUi();
 const rec=recommendForm(land||landDraft),recG=rec?Yogi.groupOf(rec):'',cur=formGroup||(form?Yogi.groupOf(form):'');
 $('formGroups').replaceChildren(...Yogi.FORM_GROUPS.map(g=>{const b=ce('button','yj-pick yj-pick-g');b.type='button';b.dataset.group=g.name;b.setAttribute('aria-pressed',String(cur===g.name));
  b.append(formIcon(g.icon),ce('b','',g.name),ce('small','',g.sub));if(recG===g.name)b.append(ce('em','yj-rec','추천'));
  b.onclick=()=>{clearFieldError('formGroups');if(g.forms.length===1){pickForm(g.forms[0]);if(g.forms[0]==='기타')$('formCustom').focus();return}
   if(formGroup!==g.name||!g.forms.includes(form)){if(!g.forms.includes(form)){form='';noticeShut=''}formGroup=g.name}markDraft();renderStep();
   ($('formPicks').querySelector('[aria-pressed=true]')||$('formPicks').querySelector('button'))?.focus({preventScroll:true})};return b}));
 const grp=Yogi.FORM_GROUPS.find(g=>g.name===cur),subs=grp&&grp.forms.length>1?grp.forms:[];
 $('formPicks').hidden=!subs.length;$('formPicks').setAttribute('aria-label',(cur||'')+' 자세한 형태');
 $('formPicks').replaceChildren(...(subs.length?[ce('p','yj-sub-cap',cur+' · 자세히 골라 주세요')]:[]),...subs.map(v=>{const b=ce('button','yj-pick yj-pick-sub');b.type='button';b.dataset.form=v;b.setAttribute('aria-pressed',String(form===v));
  const tx=ce('span','yj-pick-tx');tx.append(ce('b','',v),ce('small','',Yogi.FORM_SUB[v]||''));b.append(formIcon(Yogi.FORM_ICON_KEY[v]),tx);if(rec===v)b.append(ce('em','yj-rec','추천'));
  b.onclick=()=>{pickForm(v);$('formPicks').querySelector('[data-form="'+v+'"]')?.focus({preventScroll:true})};return b}));
 $('formCustomWrap').hidden=form!=='기타';
 const nt=$('formNotice'),msg=FORM_NOTICE[form];nt.hidden=!msg||noticeShut===form;
 if(msg&&noticeShut!==form){const x=ce('button','yj-notice-x','×');x.type='button';x.setAttribute('aria-label','안내 닫기');x.onclick=()=>{noticeShut=form;nt.hidden=true;$('formPicks').querySelector('[aria-pressed=true]')?.focus({preventScroll:true})};
  const tx=ce('div','yj-notice-tx');tx.append(ce('strong','',form==='농지'?'농지를 빌려줄 때 확인해 주세요':'임야(산지)를 빌려줄 때 확인해 주세요'),ce('p','',msg));nt.replaceChildren(ce('i','yj-notice-ic','!'),tx,x)}
 const all=[...STD_USES,'__custom'];
 $('useChips').replaceChildren(...all.map(v=>{const on=v==='__custom'?useCustomOn:uses.includes(v);const b=ce('button','',v==='__custom'?'직접 적기':v);b.type='button';b.setAttribute('aria-pressed',String(on));
  b.onclick=()=>{if(v==='__custom'){useCustomOn=!useCustomOn}else uses=on?uses.filter(x=>x!==v):[...uses,v];markDraft();renderStep();$('useChips').children[all.indexOf(v)]?.focus({preventScroll:true});if(v==='__custom'&&useCustomOn)$('regPurposeCustom').focus()};return b}));
 $('regPurposeCustomWrap').hidden=!useCustomOn;
}
function allUses(){const c=cleanPurpose($('regPurposeCustom').value);return [...uses,...(useCustomOn&&c&&!uses.includes(c)?[c]:[])]}

// ── 공공 데이터(브이월드): 필지(지번·지목·PNU) → 토지 면적·지목명 → 건물 용도. 실패하면 직접 입력.
// 키는 지도(map-adapter.js)와 같은 규칙: yogijogi.kr 정식 키, 그 밖(github.io 미리보기)은 미리보기 키.
const VWORLD_KEY=/(^|\.)yogijogi\.kr$/.test(location.hostname)?'E758E1E9-2FDC-4088-AE9F-9137B72B4EDD':'90055F4F-341C-4758-8321-38F8B0331703';
const JIMOK={전:'전',답:'답',과:'과수원',목:'목장용지',임:'임야',광:'광천지',염:'염전',대:'대',장:'공장용지',학:'학교용지',차:'주차장',주:'주유소용지',창:'창고용지',도:'도로',철:'철도용지',제:'제방',천:'하천',구:'구거',유:'유지',양:'양어장',수:'수도용지',공:'공원',체:'체육용지',원:'유원지',종:'종교용지',사:'사적지',묘:'묘지',잡:'잡종지'};
function vw(url){return new Promise((resolve,reject)=>{const cb='yogiHostVw'+Date.now()+Math.floor(Math.random()*1e4),el=document.createElement('script');
 const done=v=>{clearTimeout(t);delete window[cb];el.remove();v instanceof Error?reject(v):resolve(v)};const t=setTimeout(()=>done(Error('timeout')),8000);
 window[cb]=d=>done(d);el.onerror=()=>done(Error('network'));
 el.src='https://api.vworld.kr/'+url+(url.includes('?')?'&':'?')+'key='+VWORLD_KEY+'&domain='+encodeURIComponent(location.origin)+'&format=json&callback='+cb;document.head.append(el)})}
async function lookupLand(coords){
 const [lat,lng]=coords;
 const d=await vw('req/data?service=data&request=GetFeature&data=LP_PA_CBND_BUBUN&crs=EPSG:4326&size=1&geometry=false&geomFilter='+encodeURIComponent('POINT('+lng+' '+lat+')'));
 const p=d&&d.response&&d.response.status==='OK'&&d.response.result&&d.response.result.featureCollection&&d.response.result.featureCollection.features&&d.response.result.featureCollection.features[0]&&d.response.result.featureCollection.features[0].properties;
 if(!p||!p.pnu)throw Error('no parcel');
 const last=String(p.jibun||'').trim().slice(-1),out={pnu:String(p.pnu),jibunAddress:String(p.addr||''),jimok:JIMOK[last]||'',landArea:null,buildingUse:null};
 const [a,b]=await Promise.allSettled([vw('ned/data/ladfrlList?numOfRows=1&pageNo=1&pnu='+p.pnu),vw('ned/data/getBuildingUse?numOfRows=10&pageNo=1&pnu='+p.pnu)]);
 try{const r=a.value.ladfrlVOList.ladfrlVOList[0];const n=Number(r.lndpclAr);if(Number.isFinite(n)&&n>0)out.landArea=n;if(r.lndcgrCodeNm)out.jimok=String(r.lndcgrCodeNm)}catch{}
 try{const rows=b.value.buildingUses.field||[];const main=rows.find(r=>r.buldMainAtachSeCode==='0')||rows[0];if(main&&main.mainPrposCodeNm)out.buildingUse=String(main.mainPrposCodeNm)}catch{}
 return out;
}
/* 12/20m 지목·건물 용도 → 세부 형태 추천. 대(대지)는 건물이 있으면 그 건물 형태 */
function buildingForm(u){if(!u)return '';if(/주택/.test(u))return '주택 일부';if(/업무/.test(u))return '사무실';if(/창고|공장/.test(u))return '창고·공장';if(/주차/.test(u))return '건물 주차 칸';if(/근린생활|판매|숙박|위락|의료/.test(u))return '상가';return ''}
function recommendForm(l){
 if(!l)return '';const j=l.jimok||'',u=l.buildingUse||'';
 if(/^(전|답|과수원)$/.test(j))return '농지';if(j==='임야')return '임야';if(j==='주차장')return '주차장';if(/^(창고용지|공장용지)$/.test(j))return '창고·공장';
 if(j==='대')return buildingForm(u)||'대지·공터';
 return buildingForm(u)||(/^(목장용지|잡종지)$/.test(j)?'대지·공터':'');
}
const fmtArea=n=>n?Number(n).toLocaleString('ko-KR',{maximumFractionDigits:1})+'㎡':'정보 없음';
function startLand(coords){
 const seq=++landSeq;land=null;landDraft=null;lookedUpJimok='';$('landRightsOk').checked=false;
 if(!coords){landState='manual';renderLand();return}
 landState='loading';renderLand();
 lookupLand(coords).then(r=>{if(seq!==landSeq)return;landDraft=r;lookedUpJimok=r.jimok||'';landState='found';renderLand();renderStep()})
  .catch(()=>{if(seq!==landSeq)return;landState='failed';renderLand();renderStep();syncMain()});
}
function landRestriction(){
 const categories=[lookedUpJimok,land?.jimok,landDraft?.jimok];
 if(categories.includes('도로')||categories.includes('하천'))return 'blocked';
 return RESTRICTED_LAND.some(j=>categories.includes(j))?'confirm':'';
}
function renderLand(){
 const box=$('landCard');box.replaceChildren();box.hidden=landState==='idle';box.dataset.state=landState;
 if(landState==='loading'){box.append(ce('p','yj-land-wait','공공 데이터에서 지번·지목·면적을 불러오는 중이에요…'));return}
 if(landState==='failed'||landState==='manual'){box.append(ce('strong','',landState==='manual'?'적은 주소 그대로 쓸게요':'땅 정보를 지금 불러오지 못했어요'),ce('p','','넓이와 공간 형태는 다음 화면에서 직접 적어 주세요.'));return}
 const l=land||landDraft;if(!l)return;
 if(landState==='edit'){
  box.append(ce('strong','','기본 정보 고치기'));
  const r1=ce('label','field','지목');const j=ce('input');j.id='landJimok';j.maxLength=10;j.value=l.jimok||'';j.placeholder='예: 대, 전, 주차장';r1.append(j);
  const r2=ce('label','field','토지 면적(㎡)');const a=ce('input');a.id='landArea';a.type='number';a.min='0.1';a.step='0.1';a.inputMode='decimal';a.value=l.landArea||'';r2.append(a);
  const ok=ce('button','btn secondary yj-land-ok','고친 내용으로 확정');ok.type='button';
  ok.onclick=()=>{const n=Number(a.value);land={...l,jimok:cleanPurpose(j.value).slice(0,10),landArea:a.value&&Number.isFinite(n)&&n>0?n:null,edited:true,confirmed:true};landDraft=null;landState='confirmed';applyLand();renderLand();renderStep();$('landCard').querySelector('button')?.focus({preventScroll:true})};
  const no=ce('button','text-link','불러온 정보 쓰지 않기');no.type='button';no.onclick=()=>{land=null;landDraft=null;landState='manual';renderLand();renderStep()};
  box.append(r1,r2,ok,no);setTimeout(()=>j.focus({preventScroll:true}));return;
 }
 const head=ce('div','yj-land-head');head.append(ce('strong','',landState==='confirmed'?'확인한 기본 정보':'이 정보 맞나요?'),ce('small','','공공 데이터(브이월드) · 참고용'));
 const dl=ce('dl');for(const [k,v] of [['지번 주소',l.jibunAddress||'정보 없음'],['지목',l.jimok||'정보 없음'],['필지 전체 면적(참고)',fmtArea(l.landArea)],...(l.buildingUse?[['건물 용도',l.buildingUse]]:[])]){const c=ce('div');c.append(ce('dt','',k),ce('dd','',v));dl.append(c)}
 box.append(head,dl);
 if(/^(전|답|과수원)$/.test(l.jimok||'')){const fn=ce('p','yj-farm-note',FARM_NOTE);fn.setAttribute('role','note');box.append(fn)}
 if(landState==='confirmed'){const fix=ce('button','text-link','고치기');fix.type='button';fix.onclick=()=>{landState='edit';renderLand()};box.append(ce('p','yj-land-done','✓ 맞다고 확인했어요'+(land&&land.edited?' (직접 고침)':'')),fix);return}
 const row=ce('div','yj-land-actions'),yes=ce('button','btn secondary','맞아요'),fix=ce('button','text-link','고칠게요');yes.type=fix.type='button';
 yes.onclick=()=>{land={...landDraft,edited:false,confirmed:true};landDraft=null;landState='confirmed';applyLand();renderLand();renderStep();$('regNext').focus({preventScroll:true})};
 fix.onclick=()=>{landState='edit';renderLand()};
 row.append(yes,fix);box.append(row);
}
function syncAreaRef(){const n=$('areaNote'),a=land&&land.landArea;n.hidden=!a;if(a)n.textContent='참고: 필지 전체 '+fmtArea(a)+' · 빌려줄 부분 넓이만 적어 주세요'}
function renderAreaHints(){const box=$('areaHints');if(!box)return;const list=AREA_HINT[form]||AREA_HINT.기타;box.replaceChildren(...list.map(([t,v])=>{const b=ce('button','',t+' 약 '+v+'㎡');b.type='button';b.onclick=()=>{$('regArea').value=v;clearFieldError('regArea');markDraft();updateDraft()};return b}))}
function applyLand(){
 if(!land)return;
 $('landRightsOk').checked=false;
 if(!formTouched){const r=recommendForm(land);if(r){form=r;formGroup=Yogi.groupOf(r);noticeShut=''}}
 /* 12/20: 토지 면적(필지 전체)은 넓이 칸에 넣지 않음 — 참고 표시만 */syncAreaRef();
 markDraft();updateDraft();
}

// ── 등록 열기·단계 표시
function openReg(f=null){saveDraft();document.querySelectorAll('#regForm .field-error').forEach(e=>e.remove());document.querySelectorAll('#regForm [aria-invalid]').forEach(e=>{e.removeAttribute('aria-invalid');e.removeAttribute('aria-describedby')});
 editId=f?.id||null;outline=null;closePostcode();addressSelection=null;resetAddressNote();uploadEpoch++;step=1;photo='';photoLoading=false;regTime='';mode='';
 form='';formGroup='';noticeShut='';uses=[];useCustomOn=false;land=null;landDraft=null;landState='idle';landSeq++;lookedUpJimok='';$('landRightsOk').checked=false;manualAddress=false;formTouched=false;photos=[];photoPending=false;groupId=null;$('sameNote').hidden=true;
 $('regForm').reset();setRates([]);/* R57: 월 단위가 기본 */$('rateOn-month').checked=true;syncRates();$('areaNote').hidden=true;$('photoFrame').classList.remove('is-portrait');$('photoPreview').hidden=true;$('photoPlaceholder').hidden=false;$('regError').textContent='';syncOutline();
 if(f){$('address').value=f.address;form=Yogi.form(f);formGroup=Yogi.groupOf(form);formTouched=true;$('formCustom').value=f.formCustom||'';
  const us=Yogi.uses(f);uses=us.filter(u=>STD_USES.includes(u));const custom=us.find(u=>!STD_USES.includes(u));if(custom){useCustomOn=true;$('regPurposeCustom').value=custom}
  $('regName').value=f.title;$('regSpot').value=f.spot||'';groupId=f.groupId||null;$('regArea').value=f.area||'';$('regStart').value=f.start||'';$('regEnd').value=f.end||'';setRates(Yogi.prices(f));regTime=selectedValue(times,f.time);mode=selectedValue(PRICE_MODES,f.mode);
  addressSelection={address:f.address,source:f.addressSource,zonecode:f.zonecode,coords:f.coords};manualAddress=!f.coords;
  if(f.land){land=f.land;landState='confirmed'}
  setPhotos(Yogi.photosOf(f),{pending:!!f.photoPending});outline=!photoPending&&YJok(f.outline)?f.outline:null;syncOutline();if(f.coords){$('addressNote').textContent='저장된 주소 · 지도에 표시돼요';$('addressNote').classList.add('verified')}}
 renderShots();renderLand();$('registerTitle').textContent=f?'공간 수정':'공간 등록';$('cancelEdit').hidden=!f;renderStep();showTab('register');resume.hidden=!!f||!readDraft()}
function setPhotos(list,{pending=false}={}){clearFieldError('photo');if(!editId)markDraft();const before=photos[0];photos=pending?[Yogi.photoPlaceholder]:(list||[]).filter(Boolean).slice(0,5);photo=photos[0]||'';photoPending=pending;if(pending||photo!==before)outline=null;
 const pv=$('photoPreview'),bg=$('photoBg'),fr=$('photoFrame'),cp=$('photoCardPv');if(photo){pv.src=photo;pv.hidden=false;$('photoPlaceholder').hidden=true;bg.src=photo;bg.hidden=false;cp.hidden=false;cp.querySelector('img').src=photo;const im=new Image();im.onload=()=>{if(photo===im.src||pv.src===im.src)fr.classList.toggle('is-portrait',im.naturalHeight>im.naturalWidth*1.05)};im.src=photo}else{pv.hidden=true;pv.removeAttribute('src');$('photoPlaceholder').hidden=false;bg.hidden=true;bg.removeAttribute('src');cp.hidden=true;fr.classList.remove('is-portrait')}
 $('regError').textContent='';renderShots();syncOutline();updateDraft();syncMain()}
function setPhoto(src){setPhotos(src?[src]:[])}
function renderShots(){const box=$('shotList');box.replaceChildren();box.hidden=photos.length<1;
 if(photoPending){box.hidden=true;return}
 photos.forEach((src,i)=>{const it=ce('div','yj-shot');it.setAttribute('role','listitem');const im=ce('img');im.src=src;im.alt=(i+1)+'번째 사진';it.append(im);if(i===0)it.append(ce('span','yj-shot-main-tag','대표'));
  const tools=ce('span','yj-shot-tools');const mk=(t,l,fn,dis)=>{const b=ce('button','',t);b.type='button';b.setAttribute('aria-label',l);b.disabled=!!dis;b.onclick=fn;tools.append(b)};
  mk('‹',(i+1)+'번째 사진 앞으로',()=>moveShot(i,-1),i===0);mk('›',(i+1)+'번째 사진 뒤로',()=>moveShot(i,1),i===photos.length-1);mk('×',(i+1)+'번째 사진 빼기',()=>dropShot(i));it.append(tools);box.append(it)});
 const full=photos.length>=5;for(const id of ['shotMain','shotAlt'])$(id).disabled=full;
 $('shotCount').textContent=photos.length?photos.length+' / 5장 · 첫 장이 대표 사진이에요'+(photoPending?' · 지금은 임시 사진이에요':''):'최대 5장까지 · 첫 장이 대표 사진이에요';
 $('noPhoto').hidden=photos.length>0&&!photoPending}
function moveShot(i,d){const j=i+d;if(j<0||j>=photos.length)return;const a=[...photos];[a[i],a[j]]=[a[j],a[i]];const hadOutline=YJok(outline)&&(i===0||j===0);setPhotos(a,{pending:photoPending});if(hadOutline)toast('대표 사진이 바뀌어 그린 표시를 지웠어요.');$('shotList').children[j]?.querySelector('button:not(:disabled)')?.focus({preventScroll:true})}
function dropShot(i){const a=photos.filter((_,k)=>k!==i);const hadOutline=YJok(outline)&&i===0;setPhotos(a,{pending:photoPending&&a.length>0});if(hadOutline)toast('대표 사진을 빼서 그린 표시도 지웠어요.');($('shotList').children[Math.min(i,a.length-1)]?.querySelector('button:not(:disabled)')||$('shotMain')).focus({preventScroll:true})}
async function shrink(file,max=1280,q=.75){const u=URL.createObjectURL(file);try{const img=new Image();img.src=u;await img.decode();const s=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)}finally{URL.revokeObjectURL(u)}}
async function shrinkData(src,max,q){if(!/^data:image\//.test(src))return src;const img=new Image();img.src=src;await img.decode();const s=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*s));c.height=Math.max(1,Math.round(img.naturalHeight*s));const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(img,0,0,c.width,c.height);return c.toDataURL('image/jpeg',q)}
async function addFiles(list){const files=[...(list||[])].filter(f=>f&&f.type&&f.type.startsWith('image/'));if(!files.length){if(list&&list.length)$('regError').textContent='사진을 열 수 없어요. JPG나 PNG 사진을 다시 골라 주세요.';return}
 const room=photoPending?5:5-photos.length;if(room<=0){toast('사진은 5장까지 올릴 수 있어요.');return}
 const epoch=++uploadEpoch,first=!photos.length||photoPending;photoLoading=true;syncMain();$('regNext').disabled=true;$('regError').textContent='사진을 준비하고 있어요.';
 const out=[];for(const f of files.slice(0,room)){try{out.push(await shrink(f))}catch{}}
 if(epoch!==uploadEpoch)return;photoLoading=false;$('regNext').disabled=false;
 if(!out.length){$('regError').textContent='사진을 열 수 없어요. JPG나 PNG 사진을 다시 골라 주세요.';syncMain();return}
 setPhotos([...(photoPending?[]:photos),...out]);if(files.length>room)toast('사진은 5장까지라 앞의 '+room+'장만 넣었어요.');
 /* R57: 사진을 올리면 바로 그리기 안내 — 버튼이 보이게 스크롤 + 말풍선(처음 한 번) */
 if(first)setTimeout(()=>{const r=$('drawRow');if(r&&!r.hidden)try{r.scrollIntoView({block:'nearest',behavior:REDUCE?'auto':'smooth'})}catch{}coach($('drawSpot'),'draw','사진에 빌려줄 자리를 칠해 볼까요? 추천해요.',false,true)},REDUCE?0:120)}
$('photo').addEventListener('change',e=>{addFiles(e.target.files);e.target.value=''});
$('photoCam').addEventListener('change',e=>{addFiles(e.target.files);e.target.value=''});
/* 휴대폰은 '지금 찍기'(카메라 바로)가 주 버튼, PC는 '사진 올리기' */
$('shotMain').textContent=TOUCH?'지금 찍기':'사진 올리기';$('shotAlt').hidden=!TOUCH;
$('shotMain').onclick=()=>$(TOUCH?'photoCam':'photo').click();$('shotAlt').onclick=()=>$('photo').click();

// 사진이 준비되지 않은 공간은 공개 화면과 같은 기본 이미지를 미리 본다.
function usePhotoPlaceholder(){setPhotos([], {pending:true})}
$('noPhoto').onclick=()=>{usePhotoPlaceholder();toast('기본 이미지로 먼저 올리고, 나중에 공간 사진을 추가할 수 있어요.')};
/* (12/20 정리) 예전 한 장짜리 사진 처리기 삭제: addFiles 하나로 */
const addressReady=()=>!!$('address').value.trim()&&(manualAddress||addressSelection?.address===$('address').value.trim());
let lastStep=0;
function renderStep(){
 let changed=false;if(step!==lastStep){const back=step<lastStep,first=lastStep===0;lastStep=step;changed=!first;const el=$("step"+step);el.classList.remove("step-enter","yj-in-f","yj-in-b");void el.offsetWidth;if(!first)el.classList.add(back?"yj-in-b":"yj-in-f");requestAnimationFrame(()=>stepGuide(step,!first))}
 for(let i=1;i<=STEPS;i++)$('step'+i).hidden=step!==i;
 $('workspace').dataset.step=String(step);document.body.classList.toggle('yj-reg-going',step>1||!!editId);syncAreaRef();renderAreaHints();
 const displayStep=step<=2?1:step<=4?2:3;
 [...$('stepbar').children].forEach((s,i)=>{s.classList.toggle('active',i+1===displayStep);s.classList.toggle('done',i+1<displayStep);s.setAttribute('aria-current',i+1===displayStep?'step':'false')});
 $('stepCount').textContent=displayStep+'/3';
 $('regBack').hidden=step===1;
 $('regNext').textContent=step===1?(addressReady()?'다음':'주소 검색'):step===STEPS?(editId?'수정 내용 저장':'이대로 올리기'):'다음';$('saveMore').hidden=step!==STEPS;
 $('regNext').disabled=photoLoading;$('regError').textContent='';
 chip($('regTime'),times,regTime,v=>{regTime=v;clearFieldError('regTime');markDraft();renderStep()});
 chip($('priceMode'),PRICE_MODES,mode,v=>{mode=v;clearFieldError('priceMode');markDraft();renderStep()},v=>({negotiable:'가격 협의',free:'무료',fixed:'금액 정하기'}[v]));
 $('priceFields').hidden=mode!=='fixed';
 $('landRightsWrap').hidden=landRestriction()!=='confirm';
 $('storagePermitNote').hidden=!(allUses().includes('물품 보관')&&mode==='fixed'&&['month','year'].some(u=>$('rateOn-'+u).checked));
 renderForms();
 if(step===STEPS)preview();updateDraft();syncMain()}
/* 자동 제목: '형태 · 건물 안 위치 · 동 이름' (짧게) */
function dongOf(a){const t=String(a||'').split(/\s+/);const d=t.find(x=>/^[가-힣0-9]+(동|읍|면|리|가)$/.test(x)&&!/(시|도)$/.test(x));if(d)return d;const L=land||landDraft;const j=L&&L.jibunAddress?dongOf(L.jibunAddress):'';if(j)return j;return t.find(x=>/(로|길)$/.test(x))||''}
function autoTitle(fl,address){return [fl||'공간',cleanSpot($('regSpot').value),dongOf(address)].filter(Boolean).join(' · ')}
function currentDraft(){let address=$('address').value.trim(),fl=form==='기타'&&cleanPurpose($('formCustom').value)?cleanPurpose($('formCustom').value):form,us=allUses();
 return {id:editId||'own-'+Date.now(),title:$('regName').value.trim()||autoTitle(fl,address),address,addressSource:addressSelection?.address===address?(addressSelection.source||"postcode"):"manual",zonecode:addressSelection?.address===address?addressSelection.zonecode:null,coords:addressSelection?.address===address?addressSelection.coords||null:null,
  form,formCustom:form==='기타'?cleanPurpose($('formCustom').value)||null:null,type:Yogi.FORM_TYPE[form]||'기타 공간',uses:us,purpose:us[0]||'',land:land&&land.confirmed?land:null,
  time:regTime,area:$('regArea').value?Number($('regArea').value):null,start:$('regStart').value||null,end:$('regEnd').value||null,mode,prices:mode==='fixed'?readRates():[],price:null,unit:null,photo,photos:!photoPending&&photos.length?photos:null,photoPending,spot:cleanSpot($('regSpot').value)||null,groupId:groupId&&groupId!==editId?groupId:null,outline:!photoPending&&YJok(outline)?outline:null,mine:true}}
const summary=f=>Yogi.formLabel(f)+(Yogi.usesText(f)?' · '+Yogi.usesText(f):'')+' · '+f.time+(f.start&&f.end?' '+f.start+'–'+f.end+(f.end<f.start?' (다음 날)':''):'')+(f.area?' · '+f.area+'㎡':'');
function preview(){let f=currentDraft(),wrap=ce('div','preview-card yj-pv-note');let info=ce('div');info.append(ce('p','',Yogi.priceAll(f)+' · '+summary(f)));renderPreview(true);
 if(f.land)info.append(ce('p','yj-land-line','공공 데이터 확인: 지목 '+(f.land.jimok||'정보 없음')+' · 필지 전체 '+fmtArea(f.land.landArea)+(f.land.buildingUse?' · '+f.land.buildingUse:'')));
 if(!Yogi.located(f)){const note=ce('p','', '지도에 핀이 표시되지 않아요. 아래 버튼을 눌러 주소를 검색해 골라 주세요.');const back=ce('button','btn secondary','주소 다시 고르기');back.type='button';back.onclick=()=>{step=1;renderStep();scrollForm();$('address').focus()};info.append(note,back)}
 wrap.append(info);$('registrationPreview').replaceChildren(wrap)}

// ── 검사·오류 표시
$('regForm').noValidate=true;const failIds=['photo','address','landRightsOk','regTime','priceMode','formGroups','formPicks','formCustom','regPurposeCustom','rateOn-month','rateOn-hour','rate-hour','rate-day','rate-month','rate-year','regArea','regStart','regEnd'];
function clearFieldError(id){document.getElementById('err-'+id)?.remove();const f=$(id);if(f){f.removeAttribute('aria-invalid');f.removeAttribute('aria-describedby')}}
function fail(msg,id){$('regError').textContent='';document.querySelectorAll('.yj-tip').forEach(t=>t.remove());const f=$(id);if(!f){$('regError').textContent=msg;return}const d=f.closest('details');if(d)d.open=true;const anchor=id==='photo'?$('noPhoto').closest('p'):(f.closest('.price-fields')||f.closest('.address-row')||f.closest('.field')||f);const e=document.createElement('p');e.className='field-error';e.id='err-'+id;e.setAttribute('role','alert');e.textContent=msg;anchor.after(e);f.setAttribute('aria-invalid','true');f.setAttribute('aria-describedby',e.id);const box=id==='photo'?$('photoFrame'):anchor;box.classList.remove('yj-shake');void box.offsetWidth;box.classList.add('yj-shake');setTimeout(()=>box.classList.remove('yj-shake'),600);(id==='photo'?$('photoFrame'):f).scrollIntoView({block:'center',behavior:REDUCE?'auto':'smooth'});(id==='photo'?$('shotMain'):f).focus({preventScroll:true})}
for(const id of failIds)$(id)?.addEventListener('input',()=>clearFieldError(id));for(const id of failIds)$(id)?.addEventListener('change',()=>clearFieldError(id));
function checkStep(n){
 if(n===1){if(!$('address').value.trim()){fail('주소부터 적어 주세요. 예: 울산 남구 신정동 646-4','address');return false}if(landState==='loading'){fail('지목 확인이 끝날 때까지 기다려 주세요.','address');return false}const restriction=landRestriction();if(restriction==='blocked'){fail('도로·하천은 등록할 수 없어요. 다른 주소를 선택해 주세요.','address');return false}if(restriction==='confirm'&&!$('landRightsOk').checked){fail('이 땅을 해당 용도로 빌려줄 수 있는지 확인해 주세요.','landRightsOk');return false}return true}
 if(n===2){if(!form){if(formGroup)fail('자세한 형태를 하나 골라 주세요.','formPicks');else fail('큰 분류를 하나 골라 주세요.','formGroups');return false}if(form==='기타'&&!cleanPurpose($('formCustom').value)){fail('어떤 공간인지 적어 주세요.','formCustom');return false}if(useCustomOn&&!cleanPurpose($('regPurposeCustom').value)){fail('쓰임을 적거나 ‘직접 적기’를 꺼 주세요.','regPurposeCustom');return false}return true}
 if(n===3){if(photoLoading)return false;if(!photo){fail('사진이 한 장은 필요해요. 지금 찍거나 앨범에서 골라 주세요.','photo');return false}return true}
 if(n===4){if(!regTime){fail('이용 가능한 일정을 골라 주세요.','regTime');return false}if(!mode){fail('이용료 방식을 골라 주세요.','priceMode');return false}if(mode==='fixed'){const on=RATE_UNITS.filter(u=>$('rateOn-'+u).checked);if(!on.length){fail('요금 단위를 하나 이상 켜고 가격을 적어 주세요.','rateOn-month');return false}const bad=on.find(u=>{const v=rateNum(u);return !Number.isInteger(v)||v<1||v>100000000});if(bad){fail(Yogi.UNIT_KR[bad]+' 가격을 1원부터 1억 원까지 숫자로 적어 주세요.','rate-'+bad);return false}if(!Yogi.okPrices(readRates())){fail('요금 단위를 다시 확인해 주세요.','rateOn-month');return false}}
  if($('regArea').value&&(!Number.isFinite(Number($('regArea').value))||Number($('regArea').value)<0.1||Number($('regArea').value)>1000000)){fail('면적은 0.1㎡부터 1,000,000㎡까지 입력할 수 있어요.','regArea');return false}
  if(Boolean($('regStart').value)!==Boolean($('regEnd').value)||($('regStart').value&&$('regStart').value===$('regEnd').value)){fail(Boolean($('regStart').value)!==Boolean($('regEnd').value)?'시작과 종료 시간을 모두 입력해 주세요.':'시작과 종료 시간이 같아요. 서로 다르게 입력해 주세요.',$('regStart').value?'regEnd':'regStart');return false}return true}
 if(n===STEPS){if(!$('rightsOk').checked){const w=$('rightsWrap');$('regError').textContent='빌려줄 권리가 있는 공간인지 확인하고 체크해 주세요.';w.classList.add('is-err');w.classList.remove('yj-shake');void w.offsetWidth;w.classList.add('yj-shake');setTimeout(()=>w.classList.remove('yj-shake'),600);w.scrollIntoView({block:'center',behavior:REDUCE?'auto':'smooth'});$('rightsOk').focus({preventScroll:true});return false}return true}
 return true;
}
$('rightsOk').addEventListener('change',()=>{$('rightsWrap').classList.remove('is-err');if($('rightsOk').checked)$('regError').textContent=''});
$('regForm').addEventListener('submit',async e=>{e.preventDefault();$('regError').textContent='';for(const id of failIds)clearFieldError(id);
 if($('regNext').getAttribute('aria-disabled')==='true'){if(step===1&&!$('address').value.trim()){checkStep(1);return}if(!checkStep(step))return}
 if(step===1&&!addressReady()){if(!$('address').value.trim()&&!$('postcodePanel').hidden)return;searchAddress();return}
 if(step<STEPS){if(!checkStep(step))return;if(step===1)closePostcode();markDraft();step++;renderStep();scrollForm();return}
 /* R60: 신규 등록 성공 측정. 서버 로그 허용은 DB 제안서에서 별도 승인한다. */
 const f=await saveListing();if(!f)return;const wasEdit=!!editId;if(!wasEdit)clearDraft();editId=null;lastSavedId=f.id;showTab('manage');showSaved(f,wasEdit,serverOn()?'pending':'local');$('manageTab').focus({preventScroll:true});const mt=$('managePanel').getBoundingClientRect().top+scrollY-72;scrollTo({top:Math.max(0,mt),behavior:REDUCE?'auto':'smooth'});
 try{if(!wasEdit&&window.YogiData?.log)YogiData.log('listing_created',{form:f.form||null,region:publicAddress(f.address)})}catch{}
 const after=st=>{if($('savedMore').dataset.id===f.id)showSaved(Yogi.listings().find(x=>x.id===f.id)||f,wasEdit,st)};
 const st=await reportPublish(f.id,{ok:wasEdit?'수정 내용을 저장했어요 · 공개 중이에요.':'내 공간에 올렸어요 · 공개 중이에요.',local:window.YogiData&&YogiData.enabled?(wasEdit?'수정 내용을 이 기기에 저장했어요. 로그인하면 공개돼요.':'이 기기에 저장했어요. 로그인하면 공개돼요.'):(wasEdit?'수정 내용을 저장했어요.':'내 공간에 올렸어요.'),fail:'아직 공개되지 않았어요.',after});after(st)});
let savingListing=false;
async function saveListing(){
 if(savingListing)return null;
 savingListing=true;
 try{return await saveListingOnce()}finally{savingListing=false}
}
async function saveListingOnce(){
 for(let n=1;n<STEPS;n++)if(!checkStep(n)){step=n;renderStep();checkStep(n);return null}
 /* 12/20 마지막 단계 필수 확인: 빌려줄 권리 (체크 안 하면 저장 안 함) */
 if(step===STEPS&&!checkStep(STEPS))return null;
 /* 12/20s 서버 모드면 마지막 '등록' 때만 로그인 요구(작성 중인 내용은 이 탭에 남아 있어 로그인 후 다시 누르면 돼요) */
 if(window.YogiUI&&!editId){markDraft();try{saveDraft()}catch{}if(!(await YogiUI.requireLogin('register')))return null}
 let f=currentDraft(),gone=false;
 /* 12/20 사진 원본은 IndexedDB로, 목록에는 키+작은 썸네일만 (못 쓰면 예전처럼 목록에 직접) */
 if(window.YogiPhotos&&photos.some(x=>/^(data|blob):/.test(x))){try{if(!(await YogiPhotos.ready))throw 0;const keys=[];for(const x of photos)keys.push(await YogiPhotos.put(x));const th=await YogiPhotos.thumb(photos[0]);f={...f,photoKeys:keys,photos:null,photo:th}}catch{}}
 const put=()=>{let next=Yogi.update(cur=>{gone=!!editId&&!cur.some(x=>x.id===editId);if(!editId&&cur.some(x=>x.id===f.id))f.id='own-'+(Math.max(...cur.map(x=>Number(x.id.slice(4))))+1);return gone?cur:editId?cur.map(x=>x.id===editId?f:x):[f,...cur]});mine=Yogi.listings()};
 try{put()}catch{
  /* 기기 저장 공간이 모자라면 사진을 한 번 더 줄여(긴 변 1000px) 다시 저장 */
  try{const small=[];for(const s of photos)small.push(await shrinkData(s,1000,.72));photos=small;photo=photos[0]||'';f={...f,photos:photos.length?photos:null,photo};put();toast('저장 공간이 모자라 사진을 조금 줄여 저장했어요.')}
  catch{$('regError').textContent='기기 저장 공간이 부족해 저장하지 못했어요. 사진 수를 줄이거나 전에 등록한 공간을 삭제해 주세요.';return null}}
 if(gone){$('regError').textContent='다른 창에서 삭제된 공간이에요. 수정 내용은 저장되지 않았어요.';$('mineCount').textContent=mine.length;return null}
 if(window.YogiPhotos&&f.photoKeys)setTimeout(()=>YogiPhotos.gc(),0);
 const saved=mine.find(x=>x.id===f.id);if(!saved){$('regError').textContent='저장한 내용을 다시 읽지 못했어요. 입력값을 확인해 주세요.';return null}
 return saved}
function showSaved(f,wasEdit,st='ok'){const box=$('savedMore');box.replaceChildren();box.dataset.id=f.id;box.dataset.sync=st;const n=mine.filter(x=>Yogi.sameBuilding(x,f)).length;
 const head=st==='ok'?'✓ '+(wasEdit?'수정했어요':'올렸어요')+' · 공개 중':st==='local'?(window.YogiData&&YogiData.enabled?'✓ 이 기기에 저장했어요 · 로그인하면 공개돼요':'✓ '+(wasEdit?'수정했어요':'올렸어요')):st==='skip'?'이 기기에만 저장했어요':st==='pending'?'저장했어요 · 공개하는 중…':'저장했어요 · 아직 공개되지 않았어요';
 box.append(ce('strong',st==='failed'?'yj-sync-fail':'',head+(n>1?' · 이 주소에 '+n+'곳':'')));
 const sid=signServerId(f);
 if(sid){const qr=ce('a','btn solid yj-sign-success','전단지 만들기(QR)');qr.href='sign.html?id='+encodeURIComponent(sid);box.append(qr)}else if(st==='pending')box.append(ce('span','muted yj-sign-pending','저장 중…'));
 if(st==='failed'){const r=ce('button','btn secondary yj-retry','다시 시도');r.type='button';r.onclick=()=>reportPublish(f.id,{ok:'공개됐어요.',local:'로그인하면 공개돼요.'}).then(s=>showSaved(Yogi.listings().find(x=>x.id===f.id)||f,wasEdit,s));box.append(r)}const b=ce('button','btn secondary','같은 주소로 공간 하나 더 올리기');b.type='button';b.onclick=()=>openSibling(f);box.append(b);box.hidden=false;if(st==='ok'&&!wasEdit)alertPrompt(box)}
/* R57: 올리기 완료 화면에서 바로 '문의가 오면 알림 받기' — 이미 구독했거나 카톡 알림이 연결돼 있으면 안 띄움 */
const IS_IOS_UA=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const STANDALONE=()=>{try{return navigator.standalone===true||matchMedia('(display-mode: standalone)').matches}catch{return false}};
async function alertPrompt(box){try{
 const D=window.YogiData,P=D&&D.push;if(!D||!D.enabled||!P||!D.user)return;
 let st='off';try{st=await P.state()}catch{}if(st==='on')return;
 const kakao=D.user.app_metadata&&D.user.app_metadata.provider==='kakao';
 if(kakao&&D.kakaoConsentStatus){let k='';try{k=await D.kakaoConsentStatus()}catch{}if(k==='ready')return}
 if(!box.isConnected||box.querySelector('.yj-alert-ask'))return;
 const w=ce('div','yj-alert-ask'),h=ce('p','yj-alert-h','문의가 오면 알림 받기'),t=ce('p','muted','새 문의가 오면 이 기기로 바로 알려 드려요.');w.append(h,t);
 if(!P.supported()){if(IS_IOS_UA&&!STANDALONE()){t.textContent='아이폰은 사파리 공유 버튼 → ‘홈 화면에 추가’로 요기조기를 연 다음 알림을 켤 수 있어요.'}else{t.textContent='이 브라우저는 알림을 지원하지 않아요. 크롬·삼성 인터넷에서 열면 켤 수 있어요.'}box.append(w);return}
 if(st==='blocked'){t.textContent='알림이 차단돼 있어요. 브라우저 설정 → 사이트 설정 → 알림에서 yogijogi.kr을 허용해 주세요.';box.append(w);return}
 const go=ce('button','btn solid yj-alert-btn','알림 받기');go.type='button';
 go.onclick=async()=>{go.disabled=true;try{await P.enable();w.replaceChildren(ce('p','yj-alert-h','알림을 켰어요'),ce('p','muted','새 문의가 오면 이 기기로 알려 드려요.'))}catch(e){go.disabled=false;t.textContent=e&&e.code==='denied'?'알림이 허용되지 않았어요. 브라우저 설정에서 허용해 주세요.':'알림을 켜지 못했어요. 잠시 후 다시 눌러 주세요.'}};
 w.append(go);box.append(w)}catch{}}
/* 같은 주소로 하나 더: 주소·좌표·공공 데이터 확인값·형태를 그대로, 사진·요금·위치는 새로. groupId=첫 공간 id */
function openSibling(base){openReg();groupId=base.groupId||base.id;
 $('address').value=base.address;addressSelection={address:base.address,source:base.addressSource,zonecode:base.zonecode||null,coords:base.coords||null};manualAddress=!base.coords;
 if(base.land){land=base.land;landState='confirmed'}renderLand();
 form=Yogi.form(base);formGroup=Yogi.groupOf(form);formTouched=true;$('formCustom').value=base.formCustom||'';
 $('addressNote').textContent=base.coords?'같은 주소 · 지도에 표시돼요':'같은 주소 · 직접 적은 주소';$('addressNote').classList.toggle('verified',!!base.coords);
 const n=mine.filter(x=>Yogi.sameBuilding(x,base)).length;$('sameNote').textContent='같은 주소에 '+(n+1)+'번째 공간 · '+base.address;$('sameNote').hidden=false;
 markDraft();step=2;lastStep=1;renderStep();scrollForm()}
$('saveMore').onclick=async()=>{const f=await saveListing();if(!f)return;if(!editId)clearDraft();editId=null;lastSavedId=f.id;$('mineCount').textContent=mine.length;toast('올렸어요. 같은 주소로 하나 더 올려요.');openSibling(f)};
$('regBack').onclick=()=>{if(step>1){step--;renderStep();scrollForm()}};
$('formCustom').addEventListener('input',()=>{clearFieldError('formCustom')});

// ── 주소 검색 (도로명·지번 → 우편번호 검색 대체)
let addressSelection=null,postcodeEpoch=0,postcodeLoad;
function resetAddressNote(){ $('addressNote').textContent='주소를 검색해 결과에서 고르면 지도에 핀이 표시되고, 지번·지목·면적을 공공 데이터에서 불러와요.'; $('addressNote').classList.remove('verified','pending') }
function closePostcode(){postcodeEpoch++;$('address').setAttribute('aria-expanded','false');$('address').removeAttribute('aria-activedescendant');$('postcodePanel').hidden=true;$('postcodeEmbed').replaceChildren();$('postcodeEmbed').classList.remove('address-results');$('addressSearch').disabled=false}
function loadPostcode(){if(window.daum?.Postcode)return Promise.resolve();if(postcodeLoad)return postcodeLoad;postcodeLoad=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';script.async=true;const timer=setTimeout(()=>{script.remove();reject(Error('timeout'))},10000);script.onload=()=>{clearTimeout(timer);window.daum?.Postcode?resolve():reject(Error('unavailable'))};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('network'))};document.head.append(script)}).catch(e=>{postcodeLoad=null;throw e});return postcodeLoad}
function useTyped(){const a=$('address').value.trim();if(!a){$('address').focus();return}closePostcode();manualAddress=true;addressSelection=null;$('addressNote').textContent='적은 주소 그대로 써요 · 지도에는 표시되지 않아요';$('addressNote').classList.remove('verified');$('addressNote').classList.add('pending');startLand(null);markDraft();renderStep();$('regNext').focus({preventScroll:true})}
function manualLink(){const m=ce('button','text-link yj-manual','검색 없이 적은 주소 그대로 쓰기');m.type='button';m.onclick=useTyped;return m}
async function searchPostcode(){closePostcode();const epoch=postcodeEpoch,query=$('address').value.trim();$('postcodePanel').hidden=false;$('postcodeEmbed').textContent='주소 검색을 불러오고 있어요.';$('addressSearch').disabled=true;try{await loadPostcode();if(epoch!==postcodeEpoch)return;$('postcodeEmbed').replaceChildren();new window.daum.Postcode({width:'100%',height:'100%',oncomplete(data){if(epoch!==postcodeEpoch)return;const address=(data.userSelectedType==='R'?data.roadAddress:data.jibunAddress)||data.address;if(!address)return;addressSelection={address,zonecode:data.zonecode||null};manualAddress=false;$('address').value=address;updateDraft();closePostcode();$('addressNote').textContent='주소를 골랐어요'+(data.zonecode?' · '+data.zonecode:'')+' · 지도 핀은 저장 후 맞출 수 있어요';$('addressNote').classList.remove('verified');$('addressNote').classList.add('pending');$('regError').textContent='';startLand(null);renderStep();$('regNext').focus({preventScroll:true})}}).embed($('postcodeEmbed'),{q:query,autoClose:true});$('postcodePanel').scrollIntoView({block:'nearest',behavior:'instant'})}catch{if(epoch!==postcodeEpoch)return;$('postcodeEmbed').replaceChildren(ce('p','','주소 검색을 연결하지 못했어요. 다시 검색하거나 적은 주소를 그대로 써 주세요.'),manualLink());$('addressSearch').disabled=false}}
/* 12/20 결과 정렬: 최근 고른 위치(없으면 울산시청) 가까운 순 */
const LAST_KEY='yogi-last-coords';
function lastCoords(){try{const c=JSON.parse(localStorage.getItem(LAST_KEY));if(Array.isArray(c)&&c.length===2&&c.every(Number.isFinite))return c}catch{}const m=mine.find(x=>Yogi.located(x));return m?m.coords:[35.5384,129.3114]}
function saveLastCoords(c){try{localStorage.setItem(LAST_KEY,JSON.stringify(c))}catch{}}
const REGION_SHORT=w=>({서울특별시:'서울',부산광역시:'부산',대구광역시:'대구',인천광역시:'인천',광주광역시:'광주',대전광역시:'대전',울산광역시:'울산',세종특별자치시:'세종',경기도:'경기',강원특별자치도:'강원',강원도:'강원',충청북도:'충북',충청남도:'충남',전북특별자치도:'전북',전라북도:'전북',전라남도:'전남',경상북도:'경북',경상남도:'경남',제주특별자치도:'제주'})[w]||w||'';
function hl(text,q){const frag=document.createDocumentFragment(),toks=[...new Set(String(q||'').trim().split(/\s+/).filter(t=>t.length>0))].sort((a,b)=>b.length-a.length);
 if(!toks.length){frag.append(text);return frag}const re=new RegExp('('+toks.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')','gi');let last=0;String(text).replace(re,(m,_,i)=>{if(i>last)frag.append(text.slice(last,i));frag.append(ce('strong','',m));last=i+m.length;return m});if(last<text.length)frag.append(text.slice(last));return frag}
const PIN_SVG='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 22s7-7.1 7-12.2A7 7 0 0 0 5 9.8C5 14.9 12 22 12 22z" fill="#FF2D87" stroke="#141416" stroke-width="1.6"/><circle cx="12" cy="9.6" r="2.6" fill="#fff" stroke="#141416" stroke-width="1.4"/></svg>';
let addrActive=-1;
function addrItems(){return [...$('postcodeEmbed').querySelectorAll('.yj-addr')]}
function addrMove(d){const it=addrItems();if(!it.length)return false;addrActive=(addrActive+d+it.length)%it.length;it.forEach((b,i)=>{b.classList.toggle('is-active',i===addrActive);b.setAttribute('aria-selected',String(i===addrActive))});it[addrActive].scrollIntoView({block:'nearest'});$('address').setAttribute('aria-activedescendant',it[addrActive].id);return true}
function addrFoot(){const foot=ce('p','yj-addr-foot');const more=ce('button','text-link','우편번호로 찾기');more.type='button';more.onclick=searchPostcode;foot.append(more,ce('span','',' · '),manualLink());return foot}
async function searchAddress(){
 const query=$('address').value.trim();
 if(!query)return searchPostcode();
 document.querySelectorAll('.yj-tip').forEach(t=>t.remove());closePostcode();const epoch=postcodeEpoch;addrActive=-1;$('address').removeAttribute('aria-activedescendant');
 $('postcodePanel').hidden=false;$('postcodeEmbed').classList.add('address-results');$('postcodeEmbed').textContent='도로명·지번 찾는 중…';$('addressSearch').disabled=true;
 try{
  const rows=await window.YogiLocationSearch.address(query);
  if(epoch!==postcodeEpoch)return;
  if(!rows.length){const em=ce('div','yj-addr-empty');em.append(ce('strong','','결과가 없어요'),ce('p','','이렇게 쳐 보세요 · 예: 울산 남구 신정동 646-4, 신정로 123'));$('postcodeEmbed').replaceChildren(em,addrFoot());$('addressSearch').disabled=false;return}
  /* 같은 위치의 도로명·지번은 한 칸에 2줄로 */
  const ref=lastCoords();const dist=c=>Array.isArray(c)&&c.length===2?Math.hypot(c[0]-ref[0],(c[1]-ref[1])*Math.cos(ref[0]*Math.PI/180)):1e9;
  const items=[];for(const r of rows){const k=(r.coords||[]).join(',');let it=items.find(x=>x.k===k&&k);if(!it){it={k,road:'',jibun:'',r};items.push(it)}if(r.category==='도로명')it.road=r.address;else it.jibun=r.address;if(r.category==='도로명')it.r=r}
  items.sort((a,b)=>dist(a.r.coords)-dist(b.r.coords));
  const regionOf=t=>{const w=String(t||'').split(/\s+/);return [REGION_SHORT(w[0]),w[1]&&/(시|군|구)$/.test(w[1])?w[1]:''].filter(Boolean).join(' ')};
  const tailOf=t=>String(t||'').split(/\s+/).slice(2).join(' ');
  const multi=new Set(items.map(it=>regionOf(it.road||it.jibun))).size>1;
  const list=ce('div','yj-addr-list');list.id='addrList';list.setAttribute('role','listbox');list.setAttribute('aria-label','주소 검색 결과');
  items.slice(0,10).forEach((it,i)=>{const main=it.road||it.jibun,sub=it.road&&it.jibun?it.jibun:'';const b=ce('button','yj-addr address-result');b.type='button';b.id='addrOpt'+i;b.setAttribute('role','option');b.setAttribute('aria-selected','false');
   const pin=ce('span','yj-addr-pin');pin.innerHTML=PIN_SVG;const tx=ce('span','yj-addr-tx');if(multi){const rg=ce('span','yj-addr-region',regionOf(main));tx.append(rg)}const m=ce('span','yj-addr-main');m.append(hl(multi?tailOf(main)||main:main,query));tx.append(m);if(sub){const sm=ce('span','yj-addr-sub');sm.append(ce('em','','지번'),hl(sub,query));tx.append(sm)}else tx.append(ce('span','yj-addr-sub',it.road?'도로명 주소':'지번 주소'));
   b.append(pin,tx,ce('span','yj-addr-go','선택 ›'));
   const r={...it.r,address:main};
   b.onclick=()=>{addressSelection={address:r.address,zonecode:r.zonecode,coords:r.coords,source:r.source};manualAddress=false;$('address').value=r.address;updateDraft();closePostcode();const ok=Yogi.located(r);$('addressNote').textContent=ok?'주소를 골랐어요 · 지도에 표시돼요':'지도 위치를 확인하지 못했어요. 다른 검색 결과를 선택해 주세요.';$('addressNote').classList.toggle('verified',ok);$('addressNote').classList.toggle('pending',!ok);$('regError').textContent='';if(ok)saveLastCoords(r.coords);markDraft();startLand(ok?r.coords:null);renderStep();$('landCard').scrollIntoView({block:'nearest',behavior:'instant'});$('regNext').focus({preventScroll:true})};
   b.onmouseenter=()=>{addrActive=i-1;addrMove(1)};list.append(b)});
  $('postcodeEmbed').replaceChildren(list,addrFoot());$('address').setAttribute('aria-expanded','true');
  $('postcodePanel').scrollIntoView({block:'nearest',behavior:'instant'});
 }catch{if(epoch===postcodeEpoch)searchPostcode()}
}
$('addressSearch').onclick=searchAddress;$('postcodeClose').onclick=()=>{closePostcode();$('address').focus()};
$('address').addEventListener('input',()=>{if(!editId&&groupId){groupId=null;$('sameNote').hidden=true}addressSelection=null;manualAddress=false;land=null;landDraft=null;landState='idle';landSeq++;lookedUpJimok='';$('landRightsOk').checked=false;renderLand();closePostcode();resetAddressNote();if(step===1)$('regNext').textContent='주소 검색'});
$('address').addEventListener('keydown',e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){if(addrMove(e.key==='ArrowDown'?1:-1))e.preventDefault();return}if(e.key==='Enter'){e.preventDefault();const it=addrItems();if(addrActive>=0&&it[addrActive])it[addrActive].click();else searchAddress()}else if(e.key==='Escape'&&!$('postcodePanel').hidden){closePostcode()}});

function updateDraft(){const img=$('draftPhoto');if(photo){img.src=photo;img.hidden=false;$('draftPlaceholder').hidden=true}else{img.hidden=true;img.removeAttribute('src');$('draftPlaceholder').hidden=false}
 const addr=$('address').value.trim(),fl=form==='기타'&&cleanPurpose($('formCustom').value)?cleanPurpose($('formCustom').value):form,us=allUses().join('·');
 $('draftTitle').textContent=$('regName').value.trim()||(fl||addr?autoTitle(fl,addr):'공간 이름');$('draftAddress').textContent=addr||'공간 주소';
 const rs=readRates().filter(r=>r.price>0);
 $('draftTerms').textContent=[fl,us,fl?regTime:'',fl?(mode==='fixed'?(rs.length?Yogi.priceAll({mode,prices:rs}):''):mode==='free'?'무료':mode==='negotiable'?'가격 협의':''):''].filter(Boolean).join(' · ')||'이용 조건을 골라 주세요'}
$('regForm').addEventListener('input',()=>{$('regError').textContent='';updateDraft();syncMain()});$('regForm').addEventListener('change',()=>{updateDraft();syncMain()});
function scrollForm(){const top=$('registerDialog').getBoundingClientRect().top+scrollY-72;if(top<scrollY||matchMedia('(max-width:800px)').matches)scrollTo({top:Math.max(0,top),behavior:REDUCE?'auto':'smooth'})}
function showTab(tab){const managing=tab==='manage';$('workspace').dataset.tab=tab;$('registerDialog').hidden=managing;$('managePanel').hidden=!managing;$('newTab').setAttribute('aria-pressed',String(!managing));$('manageTab').setAttribute('aria-pressed',String(managing));$('mineCount').textContent=mine.length;if(managing){saveDraft();closePostcode();uploadEpoch++;photoLoading=false;renderMine()} }
function renderMine(){const root=$('mySpaces');root.replaceChildren();if(!mine.length){const empty=ce('div','host-empty');empty.append(ce('h3','','아직 등록한 공간이 없어요.'),ce('p','','주소와 사진 한 장만 있으면 시작할 수 있어요.'));const b=ce('button','btn solid','첫 공간 등록하기');b.onclick=()=>openReg();empty.append(b);root.append(empty);return}
const groups=[];for(const f of mine){const g=groups.find(g=>g.some(x=>Yogi.sameBuilding(x,f)));if(g)g.push(f);else groups.push([f])}
for(const g of groups){if(g.length===1){root.append(listingRow(g[0],true));continue}
 const sec=ce('section','yj-bldg'),head=ce('div','yj-bldg-head'),tg=ce('button','yj-bldg-toggle'),bodyId='bldg-'+g[0].id;tg.type='button';const open=g.some(x=>x.id===lastSavedId);tg.setAttribute('aria-expanded',String(open));tg.setAttribute('aria-controls',bodyId);
 const t1=ce('span','yj-bldg-addr',g[0].address),t2=ce('span','yj-bldg-sum','공간 '+g.length+'곳 · '+g.map(x=>x.spot||Yogi.formLabel(x)).join(' · '));tg.append(ce('i','yj-bldg-ic',''),ce('span','yj-bldg-tx'),ce('b','yj-bldg-chev','⌄'));tg.children[1].append(t1,t2);
 const add=ce('button','text-link yj-bldg-add','+ 이 주소에 공간 추가');add.type='button';add.onclick=()=>openSibling(g.find(x=>!x.groupId)||g[g.length-1]);
 head.append(tg,add);const list=ce('div','yj-bldg-list');list.id=bodyId;list.hidden=!open;for(const f of g)list.append(listingRow(f));
 tg.onclick=()=>{const o=tg.getAttribute('aria-expanded')!=='true';tg.setAttribute('aria-expanded',String(o));list.hidden=!o};sec.append(head,list);root.append(sec)}}
function togglePause(id){let f;try{Yogi.update(cur=>cur.map(x=>x.id===id?{...x,paused:!x.paused}:x));mine=Yogi.listings();showTab('manage');f=mine.find(x=>x.id===id)}catch{toast('바꾸지 못했어요. 잠시 후 다시 눌러 주세요.');return}
 const p=f&&f.paused;reportPublish(id,{wait:'서버에 반영하는 중이에요…',ok:p?'잠시 내렸어요. 다른 사람에게 안 보여요.':'다시 올렸어요. 모두에게 보여요.',local:p?'이 기기에서 내렸어요. 로그인하면 반영돼요.':'이 기기에서 다시 올렸어요. 로그인하면 공개돼요.',fail:p?'아직 서버에서 내려지지 않았어요.':'아직 공개되지 않았어요.'})}
function signServerId(f){const sid=window.YogiData&&YogiData.serverIdOf?YogiData.serverIdOf(f.id):null;return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(sid||''))?sid:null}
function makeSign(f){const sid=signServerId(f);if(!sid){toast('서버에 등록된 공간만 안내판을 만들 수 있어요.');return}let d=document.getElementById('signSheet');if(!d){d=ce('dialog','yj-sign-sheet');d.id='signSheet';d.innerHTML='<form method="dialog"><h2>안내판 만들기</h2><p>인쇄할 크기와 가격 표시 여부를 골라 주세요.</p><label>크기 <select name="size"><option value="A4">A4</option><option value="A3">A3</option></select></label><label><input type="checkbox" name="price" checked> 월 가격 표시</label><div><button type="button" data-cancel class="btn secondary">취소</button><button type="submit" class="btn solid">안내판 열기</button></div></form>';document.body.append(d);d.querySelector('[data-cancel]').onclick=()=>d.close()}d.showModal();d.querySelector('form').onsubmit=e=>{e.preventDefault();const form=e.currentTarget,size=form.elements.size.value,price=form.elements.price.checked?'1':'0';d.close();location.href='sign.html?id='+encodeURIComponent(sid)+'&size='+size+'&price='+price}}
function listingRow(f,single){const row=ce('article','host-listing'),img=ce('img');img.src=f.photo;img.alt='';const thumb=ce('span','yj-thumb');thumb.append(img);const mk=window.YJ&&YJ.markFor(f,img,{sw:14});if(mk)thumb.append(mk,ce('span','yj-zone',YJ.zone(f)));const info=ce('div','host-info');const h=ce('h3','',f.title);if(f.spot)h.append(' ',ce('span','yj-spot',f.spot));if(f.photoPending)thumb.append(ce('span','yj-pending','사진 준비 중'));info.append(h,ce('p','',f.address),ce('p','',summary(f)),ce('strong','',Yogi.priceAll(f)),syncLine(f));const controls=ce('div','host-actions'),edit=ce('button','btn secondary','수정'),del=ce('button','btn secondary','삭제'),pause=ce('button','btn secondary',f.paused?'다시 올리기':'잠시 내리기');pause.onclick=()=>togglePause(f.id);/* R58: 거래 마치기 */const done=ce('button','btn secondary yj-done-btn','거래 마치기');done.type='button';done.onclick=()=>openCloseSheet(f.id);edit.onclick=()=>openEdit(f.id);del.onclick=()=>removeSpace(f.id);const view=ce('button','btn solid','상세 보기');view.onclick=()=>location.href='map.html?space='+encodeURIComponent(f.id);if(f.closed){const back=ce('button','btn secondary yj-reopen-btn','다시 올리기');back.type='button';back.onclick=()=>reopenSpace(f.id);controls.append(back,del)}else {const sign=ce('button','btn secondary','안내판 만들기');sign.type='button';sign.dataset.signFor=f.id;sign.onclick=()=>makeSign(f);controls.append(view,edit,sign,pause,done,del)}/* R58: 조회·문의 수 자리(서버 공간만) */info.append(statsLine(f));if(single&&!f.closed){const more=ce('button','text-link yj-one-more','+ 같은 주소로 하나 더');more.type='button';more.onclick=()=>openSibling(f);controls.append(more)}
 if(f.photoPending){const tip=ce('p','yj-photo-tip','사진을 올리면 문의가 늘어요.');const ad=ce('button','btn solid yj-photo-add','사진 추가');ad.type='button';ad.onclick=()=>openEdit(f.id,3);tip.append(' ',ad);info.append(tip)}
 row.append(thumb,info,controls);return row}

/* R56: 카드의 공개 상태 — 서버에 실제로 반영된 경우만 '공개 중' */
function syncLine(f){const st=syncState(f),wrap=ce('small',st==='failed'?'yj-sync-fail':st==='pending'?'yj-sync-wait':f.paused?'yj-paused':'');
  if(st==='failed'&&f.closed){wrap.append('반영 실패 · 아직 서버에서 안 내려졌어요 ');const r=ce('button','text-link yj-retry','다시 시도');r.type='button';r.onclick=()=>reportPublish(f.id,{ok:'거래를 마쳤어요. 이제 다른 사람에게 안 보여요.',local:'로그인하면 반영돼요.',fail:'아직 서버에서 내려지지 않았어요.'});wrap.append(r);return wrap}
 if(st==='failed'){wrap.append(f.paused?'반영 실패 · 아직 서버에서 안 내려졌어요 ':'공개 실패 · 아직 다른 사람에게 안 보여요 ');const r=ce('button','text-link yj-retry','다시 시도');r.type='button';r.onclick=()=>reportPublish(f.id,{ok:f.paused?'잠시 내렸어요.':'공개됐어요.',local:'로그인하면 공개돼요.'});wrap.append(r);return wrap}
 if(st==='pending'){wrap.textContent=f.closed?'내리는 중 · 서버 반영 대기':f.paused?'잠시 내림 · 서버 반영 대기':'공개 대기 · 서버에 올리는 중';return wrap}
 if(st==='skip'){wrap.textContent='이 기기에만 저장됨 · 공개 안 함';return wrap}
 if(f.closed){wrap.className='yj-closed';wrap.textContent=f.closed.reason==='dealt'?'거래 완료'+(f.closed.price?' · 월 '+Number(f.closed.price).toLocaleString('ko-KR')+'원':'')+' · 다른 사람에게 안 보여요':'내림 · 다른 사람에게 안 보여요';return wrap}
 if(f.paused){wrap.textContent='잠시 내림 · 다른 사람에게 안 보여요';return wrap}
 wrap.textContent=st==='local'?'로그인하면 모두에게 공개돼요':(f.coords?'공개 중 · 지도에 표시됨':'공개 중 · 주소 직접 입력(지도 미표시)');return wrap}
addEventListener('yogi-sync',()=>{if(!$('managePanel').hidden)renderMine()});
/* R58: 내 공간 카드의 '조회 N · 문의 N' — my_space_stats, 1분 동안은 다시 묻지 않음. 0이면 안 보임 */
let statsCache={at:0,data:null,p:null};
function loadStats(){const D=window.YogiData;if(!D||!D.enabled||!D.user||!D.spaceStats)return Promise.resolve(null);
 if(statsCache.data&&Date.now()-statsCache.at<60e3)return Promise.resolve(statsCache.data);
 if(!statsCache.p)statsCache.p=D.spaceStats().then(d=>{statsCache={at:Date.now(),data:d||{},p:null};return statsCache.data},()=>{statsCache.p=null;return null});return statsCache.p}
function statsLine(f){const el=ce('small','yj-stats');el.hidden=true;const D=window.YogiData,sid=D&&D.serverIdOf?D.serverIdOf(f.id):null;if(!sid)return el;
 loadStats().then(d=>{const x=d&&d[sid];if(!x||(!x.views&&!x.inquiries))return;const parts=[];if(x.views)parts.push('조회 '+x.views);if(x.inquiries)parts.push('문의 '+x.inquiries);el.textContent=parts.join(' · ');el.hidden=false});return el}
/* R58: 거래 마치기 — 당근 '거래완료'처럼 시트 하나, 질문은 하나(거래됐어요 / 그냥 내릴게요) + 거래됐으면 실제 월세(선택) */
function openCloseSheet(id){const f=Yogi.listings().find(x=>x.id===id);if(!f)return;
 let d=$('yjCloseSheet');if(d)d.remove();d=ce('dialog','yj-close-sheet');d.id='yjCloseSheet';d.setAttribute('aria-labelledby','yjCloseTitle');
 const head=ce('div','yj-close-head'),h=ce('h2','','거래를 마칠까요?');h.id='yjCloseTitle';const x=ce('button','yj-close-x','×');x.type='button';x.setAttribute('aria-label','닫기');x.onclick=()=>d.close();head.append(h,x);
 const sub=ce('p','muted','내리면 다른 사람에게 더는 보이지 않아요.');
 const opts=ce('div','yj-close-opts');opts.setAttribute('role','radiogroup');opts.setAttribute('aria-label','내리는 이유');
 const policyLive=!!(window.YOGI_POLICY&&YOGI_POLICY.live());/* 방침 시행 전엔 실제 월세를 받지 않음 */let reason='';const pick=(r)=>{reason=r;for(const b of opts.children)b.setAttribute('aria-checked',String(b.dataset.r===r));priceBox.hidden=r!=='dealt'||!policyLive;go.disabled=false;if(r==='dealt'&&policyLive)setTimeout(()=>inp.focus({preventScroll:true}),0)};
 for(const [r,t] of [['dealt','거래됐어요'],['withdrawn','그냥 내릴게요']]){const b=ce('button','yj-close-opt',t);b.type='button';b.dataset.r=r;b.setAttribute('role','radio');b.setAttribute('aria-checked','false');b.onclick=()=>pick(r);opts.append(b)}
 const priceBox=ce('label','yj-close-price');priceBox.hidden=true;const month=(Yogi.prices(f)||[]).find(r=>r.unit==='month');
 const inp=ce('input');inp.inputMode='numeric';inp.autocomplete='off';inp.maxLength=13;/* R58: 올린 가격을 미리 채우면 실제 거래가처럼 저장돼 통계가 흐려짐 → 비워 두고 힌트만 */inp.placeholder='예: '+(month?Number(month.price).toLocaleString('ko-KR'):'300,000')+'(올린 가격)';inp.value='';
 inp.addEventListener('input',()=>{const v=inp.value.replace(/[^\d]/g,'').replace(/^0+(?=\d)/,'').slice(0,10);const t=v?Number(v).toLocaleString('ko-KR'):'';if(inp.value!==t)inp.value=t});
 const row=ce('span','yj-close-won');row.append(inp,ce('span','','원'));priceBox.append(ce('span','yj-close-cap','실제 월세 (선택)'),row,ce('small','muted','지역·유형별 통계로만 써요. 비워도 돼요.'));
 const go=ce('button','btn solid yj-close-go','내리기');go.type='button';go.disabled=true;
 go.onclick=()=>{if(!reason)return;const v=Number(inp.value.replace(/[^\d]/g,''));const price=policyLive&&reason==='dealt'&&Number.isInteger(v)&&v>0&&v<=1e9?v:null;d.close();finishSpace(id,{reason,price,at:new Date().toISOString()})};
 d.append(head,sub,opts,priceBox,go);document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal()}
/* R58: 거래 마친 공간 다시 올리기 — status open, closed_reason·closed_at·deal_price 비움. 서버 확인 뒤에만 성공 */
function reopenSpace(id){try{Yogi.update(cur=>cur.map(x=>{if(x.id!==id)return x;const y={...x};delete y.closed;return y}));mine=Yogi.listings();showTab('manage')}catch{toast('바꾸지 못했어요. 잠시 후 다시 눌러 주세요.');return}
 reportPublish(id,{wait:'서버에 반영하는 중이에요…',ok:'다시 올렸어요. 모두에게 보여요.',local:'이 기기에서 다시 올렸어요. 로그인하면 공개돼요.',fail:'아직 공개되지 않았어요.'})}
function finishSpace(id,closed){let f;try{Yogi.update(cur=>cur.map(x=>x.id===id?{...x,closed}:x));mine=Yogi.listings();showTab('manage');f=mine.find(x=>x.id===id)}catch{toast('바꾸지 못했어요. 잠시 후 다시 눌러 주세요.');return}
 /* R56 방식: 로그인 상태면 서버가 확인해 준 뒤에만 성공 문구, 실패면 '다시 시도' */
 reportPublish(id,{wait:'서버에 반영하는 중이에요…',ok:closed.reason==='dealt'?'거래를 마쳤어요. 이제 다른 사람에게 안 보여요.':'내렸어요. 이제 다른 사람에게 안 보여요.',local:'이 기기에서 내렸어요. 로그인하면 반영돼요.',fail:'아직 서버에서 내려지지 않았어요.'})}
/* 12/20 수정: 5단계 미리보기 + '고칠게요'로 열기(사진 원본 준비 후) · 삭제: 바로 빼고 토스트로 되돌리기 */
async function openEdit(id,at=STEPS){if(window.YogiPhotos)await YogiPhotos.ready;const f=Yogi.listings().find(x=>x.id===id);if(!f){toast('다른 창에서 삭제된 공간이에요.');return}openReg(f);step=at;renderStep();scrollForm()}
async function removeSpace(id){const rawList=(Yogi.listingsRaw||Yogi.listings)(),idx=rawList.findIndex(x=>x.id===id);if(idx<0)return;let saved=[];try{saved=JSON.parse(localStorage.getItem(Yogi.key)||'[]')}catch{}const rec=saved.find(x=>x&&x.id===id);if(!rec)return;
/* R59: 되돌리기는 blob URL이 아니라 삭제 직전의 photoKeys 원본을 복원해 경로가 바뀌지 않게 함. */
const putBack=()=>{let rows=[];try{rows=JSON.parse(localStorage.getItem(Yogi.key)||'[]')}catch{}if(!rows.some(x=>x&&x.id===id)){rows.splice(Math.min(idx,rows.length),0,rec);localStorage.setItem(Yogi.key,JSON.stringify(rows));try{dispatchEvent(new StorageEvent('storage',{key:Yogi.key}))}catch{}}mine=Yogi.listings();showTab('manage')};
 try{Yogi.update(cur=>cur.filter(x=>x.id!==id));mine=Yogi.listings();showTab('manage')}catch{toast('삭제하지 못했어요. 잠시 후 다시 눌러 주세요.');return}
 /* R56: 로그인 상태면 서버에서 지워진 뒤에만 '삭제했어요' — 실패하면 목록에 다시 보이고 '다시 시도' */
 if(serverOn()&&rec){toast('서버에서 지우는 중이에요…',{stay:true});
  let r=null;try{r=await YogiData.syncNow()}catch{}
  if(!r||r.offline||(r.delFailed&&r.delFailed[id])){try{putBack()}catch{}toast('삭제하지 못했어요. 서버에 아직 남아 있어요.',{label:'다시 시도',stay:true,run:()=>removeSpace(id)});return}}
 toast('공간을 삭제했어요.',{label:'되돌리기',run:()=>{try{putBack();if(serverOn())reportPublish(id,{ok:'되돌렸어요 · 공개 중이에요.',local:'되돌렸어요.'});else toast('되돌렸어요.')}catch{toast('되돌리지 못했어요.')}},done:()=>window.YogiPhotos&&YogiPhotos.gc()})}
// Keep one unfinished new listing in this tab, separate from saved spaces.
const draftKey='yogi-new-space-v25',resume=ce('div','', '작성하던 공간이 있어요. ');
resume.id='draftResume';
const restore=ce('button','btn secondary','이어서 쓰기'),discard=ce('button','text-link','초안 지우기');
resume.append(restore,discard);
$('regForm').before(resume);
let dirty=false;
function readDraft(){try{return JSON.parse(sessionStorage.getItem(draftKey))}catch{return null}}
function clearDraft(){dirty=false;resume.hidden=true;try{sessionStorage.removeItem(draftKey)}catch{}}
function saveDraft(){
 if(!dirty||editId||$('registerDialog').hidden)return;
 const fields={};
 for(const e of $('regForm').querySelectorAll('input:not([type=file]),select'))if(e.id)fields[e.id]=e.type==='checkbox'?e.checked:e.value;
 try{sessionStorage.setItem(draftKey,JSON.stringify({conditionsVersion:1,fields,photo,photos,photoPending,groupId,outline,regTime,mode,addressSelection,step,form,formGroup,uses,useCustomOn,land,lookedUpJimok,manualAddress,formTouched}));dirty=false}
 catch{toast('기기 저장 공간이 부족해 작성 중인 내용을 임시 저장하지 못했어요.')}
}
restore.onclick=()=>{
 const d=readDraft();if(!d)return;
 for(const e of $('regForm').querySelectorAll('input:not([type=file]),select'))if(e.id&&Object.hasOwn(d.fields,e.id)){if(e.type==='checkbox')e.checked=d.fields[e.id]===true;else e.value=d.fields[e.id]}syncRates();
 // Older drafts saved implicit 'negotiable' defaults and cannot prove those choices.
 regTime=d.conditionsVersion===1||d.regTime!=='협의'?selectedValue(times,d.regTime):'';
 mode=d.conditionsVersion===1||d.mode!=='negotiable'?selectedValue(PRICE_MODES,d.mode):'';addressSelection=d.addressSelection;manualAddress=!!d.manualAddress;
 form=Yogi.normForm(d.form)||'';formGroup=form?Yogi.groupOf(form):(Yogi.GROUP_NAMES.includes(d.formGroup)?d.formGroup:'');uses=Array.isArray(d.uses)?d.uses.filter(u=>STD_USES.includes(u)):[];useCustomOn=!!d.useCustomOn;formTouched=!!d.formTouched;
 land=Yogi.cleanLand(d.land);lookedUpJimok=selectedValue(RESTRICTED_LAND,d.lookedUpJimok);landState=land?'confirmed':'idle';renderLand();
 step=Math.min(Math.max(1,Number(d.step)||1),d.photo?STEPS:3);
 if(d.photoPending)usePhotoPlaceholder();else if(Yogi.okPhotos(d.photos))setPhotos(d.photos);else if(d.photo)setPhoto(d.photo);groupId=typeof d.groupId==='string'&&/^own-\d+$/.test(d.groupId)?d.groupId:null;
 outline=!photoPending&&YJok(d.outline)?d.outline:null;syncOutline();
 if(addressSelection&&Yogi.located(currentDraft()))$('addressNote').textContent='저장된 주소 · 지도에 표시돼요';
 resume.hidden=true;renderStep();scrollForm();
};
discard.onclick=clearDraft;
function markDraft(){if(!editId){dirty=true;resume.hidden=true}}
$('regForm').addEventListener('input',markDraft);
$('regForm').addEventListener('click',e=>{if(e.target.closest('#regTime,#priceMode,.address-result,#regBack'))markDraft();if(e.target.closest('#regTime,#priceMode,#formPicks,#useChips'))syncMain()});
window.addEventListener('pagehide',saveDraft);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveDraft()});
$('newTab').onclick=()=>{if($('registerDialog').hidden)openReg();};$('manageTab').onclick=()=>showTab('manage');$('addSpace').onclick=()=>{openReg();scrollForm()};$('cancelEdit').onclick=()=>{showTab('manage');editId=null};$('newTab').addEventListener('click',()=>{$('savedMore').hidden=true});openReg();if(new URLSearchParams(location.search).get('tab')==='manage')showTab('manage');

// Reflect saves and deletions made in another open tab.
Yogi.onChange(({listings})=>{if(!listings)return;mine=Yogi.listings();$('mineCount').textContent=mine.length;if(!$('managePanel').hidden)renderMine()});
try{const fd=JSON.parse(sessionStorage.getItem('yogi-flyer-draft')||'null');if(fd&&new URLSearchParams(location.search).get('from')==='flyer'){sessionStorage.removeItem('yogi-flyer-draft');$('address').value=fd.address||'';addressSelection=null;manualAddress=true;form=Yogi.normForm(fd.form==='공터'?'대지·공터':fd.form==='주차칸'?'주차장':fd.form)||'';formGroup=form?Yogi.groupOf(form):'';if(fd.area)$('regArea').value=fd.area;if(fd.price){mode='fixed';$('rateOn-month').checked=true;$('rate-month').value=Number(fd.price).toLocaleString('ko-KR');syncRates()}markDraft();renderStep()}}catch{}

// 빈자리 직접 그리기 (선택): 그린 모양은 outline(0~1 좌표), 넓이는 regArea 칸으로. 안 그리면 사진만 깨끗하게.
function syncOutline(){const has=YJok(outline);$('drawRow').hidden=!photo||photoPending;$('drawSpot').firstChild.textContent=has?'그린 빈자리 고치기 ':'빈자리 직접 그리기 ';$('drawClear').hidden=!has;if($('drawHint'))$('drawHint').hidden=has;$('photoPreview').dataset.outline=has?JSON.stringify(outline):''}
$('drawSpot').onclick=async()=>{if(!photo||photoPending||!window.YJ)return;const r=await YJ.drawOutline({src:photo,outline,area:$('regArea').value,presets:AREA_HINT[form]||AREA_HINT.기타});if(r&&!r.skipped){if(YJok(r.outline))outline=r.outline;if(r.area!=null){$('regArea').value=r.area;clearFieldError('regArea')}markDraft();syncOutline();updateDraft();toast(r.area!=null?'그린 자리와 넓이 '+r.area+'㎡를 넣었어요.':'그린 자리를 넣었어요. 넓이는 다음 화면에서 적어도 돼요.')}$('drawSpot').focus({preventScroll:true})};
$('drawClear').onclick=()=>{outline=null;markDraft();syncOutline();toast('그린 표시를 지웠어요.');$('drawSpot').focus({preventScroll:true})};
/* 넓이 칸: 참고(필지 전체) 표시는 그대로 둠 */
syncOutline();
new MutationObserver(()=>$('photoFrame').querySelectorAll('svg.yj-mk').forEach(v=>v.setAttribute('preserveAspectRatio','xMidYMid meet'))).observe($('photoFrame'),{childList:true});

// ── 12/20 안내 모션: 새 단계가 뜨면 할 일 칸에 포커스 + 핑크 맥박 1회 + 말풍선 한 줄(같은 안내는 한 번만). 주 버튼은 채워지는 순간 켜짐
const GUIDE_KEY='yogi-guide-seen-v1';
function seen(){try{return JSON.parse(localStorage.getItem(GUIDE_KEY))||[]}catch{return []}}
let tipTimer;function closeTip(){clearTimeout(tipTimer);document.querySelectorAll('.yj-tip').forEach(t=>t.remove())}
/* 누르는 순간 지우면 아래 칸이 밀려 누른 곳이 바뀜 → 누르면 흐리게, 손 뗀 뒤 지움 */
function fadeTip(){document.querySelectorAll('.yj-tip').forEach(t=>t.classList.remove('on'));clearTimeout(tipTimer);tipTimer=setTimeout(closeTip,450)}
$('regForm').addEventListener('pointerdown',fadeTip,true);$('regForm').addEventListener('input',closeTip,true);$('regForm').addEventListener('keydown',e=>{if(e.key!=='Tab')closeTip()},true);
function coach(el,key,msg,focus,force){if(!el||el.hidden||!el.offsetParent)return;el.classList.remove('yj-pulse');void el.offsetWidth;el.classList.add('yj-pulse');setTimeout(()=>el.classList.remove('yj-pulse'),700);
 if(focus)el.focus({preventScroll:true});
 const s=seen();if(!msg||s.includes(key))return;if(!force&&stepReady(step))return;try{localStorage.setItem(GUIDE_KEY,JSON.stringify([...s,key]))}catch{}
 /* 12/20: 말풍선은 띄워서 덮지 않고 할 일 칸 바로 아래 흐름에 끼움 → 첫 터치·입력이나 3초 뒤 닫힘 */
 closeTip();const anchor=el.closest('.yj-picks,.chips,.yj-shot-actions,.yj-draw-row,.address-row,.modal-actions')||el,tip=ce('div','yj-tip yj-tip-inline',msg);tip.setAttribute('role','status');
 if(anchor.classList.contains('modal-actions')){tip.classList.add('up');anchor.before(tip)}else anchor.after(tip);
 requestAnimationFrame(()=>tip.classList.add('on'));tipTimer=setTimeout(closeTip,3000)}
function stepGuide(n,focus){const sib=!!groupId&&!editId;
 const T={1:()=>$('address'),2:()=>sib?$('regSpot'):(!$('formPicks').hidden&&($('formPicks').querySelector('[aria-pressed=true]')||$('formPicks').querySelector('.yj-pick'))||$('formGroups')?.querySelector('[aria-pressed=true]')||$('formGroups')?.querySelector('.yj-pick')),3:()=>photos.length&&!photoPending?$('drawSpot'):$('shotMain'),4:()=>$('regTime').querySelector('[aria-pressed=true]')||$('regTime').firstElementChild,5:()=>$('regNext')};
 const M={1:'주소부터 적어 주세요',2:sib?'이번 공간의 건물 안 위치를 적어 주세요 (선택)':(formGroup&&!form?'자세한 형태를 골라 주세요':'큰 분류부터 골라 주세요'),3:TOUCH?'지금 찍어서 바로 올려요':'사진 한 장이면 돼요',4:'언제 빌려줄지 골라 주세요',5:'괜찮으면 ‘이대로 올리기’만 누르면 끝'};
 coach(T[n]&&T[n](),'s'+n+(sib?'s':''),M[n],focus&&!(n===1&&TOUCH))}
function stepReady(n){if(n===1){const restriction=landRestriction();return !!$('address').value.trim()&&landState!=='loading'&&restriction!=='blocked'&&(restriction!=='confirm'||$('landRightsOk').checked)}
 if(n===2)return !!form&&(form!=='기타'||!!cleanPurpose($('formCustom').value))&&(!useCustomOn||!!cleanPurpose($('regPurposeCustom').value));
 if(n===3)return photos.length>0&&!photoLoading;
 if(n===4){if(!regTime||!mode)return false;if(mode!=='fixed')return true;const on=RATE_UNITS.filter(u=>$('rateOn-'+u).checked);return on.length>0&&on.every(u=>{const v=rateNum(u);return Number.isInteger(v)&&v>=1&&v<=1e8})}return true}
function syncMain(){const b=$('regNext');if(!b)return;const on=stepReady(step);b.setAttribute('aria-disabled',String(!on));b.classList.toggle('is-off',!on);
 if(on&&mainOn===false&&mainStep===step){b.classList.remove('yj-bump');void b.offsetWidth;b.classList.add('yj-bump');setTimeout(()=>b.classList.remove('yj-bump'),450)}mainOn=on;mainStep=step}
for(const u of RATE_UNITS)$('rate-'+u).addEventListener('input',syncMain);
$('landRightsOk').addEventListener('change',syncMain);

// ── 미리보기: 탐색 화면(map.html)의 실제 카드·상세 렌더를 iframe으로. 확인 단계 + PC 오른쪽 패널(실시간)
const EMPTY_PH='data:image/svg+xml;charset=utf-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900"><rect width="1200" height="900" fill="#E4E0D8"/><rect x="40" y="40" width="1120" height="820" fill="none" stroke="#B9B3A8" stroke-width="8" stroke-dasharray="28 22" rx="16"/><text x="600" y="470" text-anchor="middle" font-family="sans-serif" font-size="58" font-weight="700" fill="#77726A">사진을 올리면 여기에 보여요</text></svg>');
/* R57: 미리보기는 실제 공개 뷰(spaces_public)와 같은 범위로 — 주소는 시·군·구까지, 좌표는 소수 2자리(대략 위치), 제목의 전화번호·링크는 빠짐, 건물 안 위치(spot)는 안 보임 */
const PUB_CUT=/(https?:\/\/\S+|www\.\S+|0\d{1,2}[-. ]?\d{3,4}[-. ]?\d{4}|\d{6,})/g;
function publicAddress(a){const m=String(a||'').match(/^\s*((?:[가-힣]+(?:특별시|광역시|특별자치시|특별자치도|시|군|구|도)(?:\s+|$)){1,4})/);return m&&m[1].trim()||'위치는 문의 후 안내'}
window.YogiPreviewDraft=()=>{const d=currentDraft(),r2=v=>Math.round(v*100)/100,title=String(d.title||'').replace(PUB_CUT,'').trim()||(d.form||'')+' 공간';
 return {...d,id:'preview',mine:false,title,address:publicAddress(d.address),coords:Array.isArray(d.coords)?[r2(d.coords[0]),r2(d.coords[1])]:null,approximate:true,spot:null,formCustom:null,uses:(d.uses||[]).filter(u=>['주차','물품 보관','무인판매','촬영','기타'].includes(u)),host:'공간 주인',outline:d.photos?d.outline:null,photo:d.photo||EMPTY_PH,photos:d.photos||null}};
const PV_SRC='map.html?view=list&preview=1';let pvTimer=null;
function pvFit(fr){requestAnimationFrame(()=>{try{if(fr.classList.contains('is-detail')){fr.style.height='';return}const c=fr.contentDocument.getElementById('cards');const h=Math.ceil(c.getBoundingClientRect().bottom+20);if(h>160)fr.style.height=h+'px'}catch{}})}
function pvPush(fr){try{const w=fr.contentWindow;if(w&&w.YogiPreviewUpdate){w.YogiPreviewUpdate(window.YogiPreviewDraft());pvFit(fr);return true}}catch{}return false}
function pvEnsure(fr){if(!fr.getAttribute('src')){fr.addEventListener('load',()=>{pvPush(fr);if(fr.id==='pvFrame')pvTab($('pvTabDetail').getAttribute('aria-selected')==='true')});fr.src=PV_SRC}else pvPush(fr)}
function pvTab(detail){$('pvTabCard').setAttribute('aria-selected',String(!detail));$('pvTabDetail').setAttribute('aria-selected',String(detail));$('pvFrame').classList.toggle('is-detail',detail);pvFit($('pvFrame'));try{$('pvFrame').contentWindow.YogiPreviewDetail&&$('pvFrame').contentWindow.YogiPreviewDetail(detail)}catch{}}
$('pvTabCard').onclick=()=>pvTab(false);$('pvTabDetail').onclick=()=>pvTab(true);
$('pvBox').addEventListener('keydown',e=>{if((e.key==='ArrowRight'||e.key==='ArrowLeft')&&e.target.closest('[role=tab]')){const d=e.target.id==='pvTabCard';pvTab(d);$(d?'pvTabDetail':'pvTabCard').focus()}});
function renderPreview(main){const d=window.YogiPreviewDraft();
 $('pvPin').textContent=Yogi.price(d)+(Yogi.moreRates(d)?' 외 '+Yogi.moreRates(d)+'개':'');
 const raw=currentDraft(),sibs=mine.filter(x=>x.id!==editId&&Yogi.sameBuilding(x,{...raw,id:editId||'preview',mine:true})&&Yogi.sameCoords(x,raw));
 if(sibs.length){const all=[d,...sibs],paid=all.filter(x=>x.mode==='fixed'&&Yogi.prices(x).length).map(x=>Yogi.prices(x)[0].price);$('pvPinGroup').textContent=(paid.length?Math.min(...paid).toLocaleString('ko-KR')+'원~':'가격 협의')+' · '+all.length+'곳';$('pvPinGroup').hidden=false;$('pvPinGroup').title='같은 건물 공간이 함께 있으면 이렇게 묶여 보여요'}else $('pvPinGroup').hidden=true;
 if(main){pvEnsure($('pvFrame'));const fix=$('pvFix');fix.replaceChildren(ce('span','yj-pv-fix-h','고칠게요'));[[1,'주소'],[2,'형태·건물 안 위치'],[3,'사진'],[4,'조건·요금']].forEach(([n,t])=>{const b=ce('button','',t);b.type='button';b.onclick=()=>{step=n;renderStep();scrollForm()};fix.append(b)})}}
function sidePreview(){const fr=$('pvSide'),aside=fr.closest('.host-guide');if(!aside||getComputedStyle(aside).display==='none'||step===STEPS)return;if(!photo&&!form&&!fr.getAttribute('src'))return;/* 12/20 사진·형태가 생길 때 처음 불러옴 */fr.hidden=false;aside.classList.add('yj-has-pv');pvEnsure(fr)}
const _ud=updateDraft;updateDraft=function(){_ud();clearTimeout(pvTimer);pvTimer=setTimeout(sidePreview,250)};
addEventListener('resize',()=>{clearTimeout(pvTimer);pvTimer=setTimeout(sidePreview,250)});
renderShots();syncMain();sidePreview();
function refreshSignButtons(){document.querySelectorAll('button').forEach(b=>{if(b.textContent.trim()!=='안내판 만들기')return;const f=mine.find(x=>x&&String(x.id)===b.dataset.signFor),sid=f&&signServerId(f);b.disabled=!sid;b.title=sid?'':'서버에 등록된 공간만 만들 수 있어요.'})}
new MutationObserver(refreshSignButtons).observe($('mySpaces'),{childList:true,subtree:true});window.YogiData?.ready?.then(refreshSignButtons);refreshSignButtons();
