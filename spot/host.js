"use strict";
/* 12/20 등록 흐름: ① 주소(공공 데이터 확인) → ② 공간 형태(+쓰임 선택) → ③ 사진 → ④ 조건·요금 → ⑤ 확인. 화면마다 할 일 하나, 주 버튼 하나. */
const YJok=o=>!!(window.YJ&&YJ.okOutline(o));
const STD_USES=['주차','물품 보관','무인판매','촬영'];
const cleanPurpose=v=>String(v||'').replace(/[<>]/g,'').trim().slice(0,20);
const $=id=>document.getElementById(id), ce=(tag,cls,text)=>{let e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const times=['평일','주말','상시','협의'], STEPS=5;
const FORM_INFO={대지:['B','나대지·공터·마당'],상가:['C','가게·매장 앞 자리'],주택:['E','집·빈 방·마당'],주차장:['A','주차 칸·주차 면'],창고:['D','창고·공장·컨테이너'],사무실:['E','사무실·회의실'],기타:['E','직접 적어 주세요']};
let mine=Yogi.listings();
let outline=null,step=1,photo='',photoLoading=false,uploadEpoch=0,regTime='협의',mode='negotiable',toastTimer,editId=null;
let form='',uses=[],useCustomOn=false,land=null,landDraft=null,landState='idle',landSeq=0,manualAddress=false,formTouched=false;
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3200)}
function chip(container,values,selectedValue,onClick,labelFn=x=>x){container.replaceChildren(...values.map(x=>{let b=ce('button','',labelFn(x));b.type='button';b.setAttribute('aria-pressed',String(x===selectedValue));b.onclick=()=>{onClick(x);let replacement=[...container.children].find(el=>el.textContent===labelFn(x));replacement?.focus({preventScroll:true})};return b}))}

// ── 요금 단위 여러 개(시간·하루·월·1년): 켠 단위마다 가격(천 단위 콤마)
const RATE_UNITS=['hour','day','month','year'];
const digits=v=>String(v||'').replace(/[^\d]/g,'');
const rateNum=u=>{const d=digits($('rate-'+u).value);return d?Number(d):NaN};
function syncRates(){for(const u of RATE_UNITS){const on=$('rateOn-'+u).checked,inp=$('rate-'+u);inp.disabled=!on;inp.closest('.yj-rate').dataset.on=String(on)}}
function setRates(list){for(const u of RATE_UNITS){const r=(list||[]).find(x=>x.unit===u);$('rateOn-'+u).checked=!!r;$('rate-'+u).value=r?Number(r.price).toLocaleString('ko-KR'):''}syncRates()}
function readRates(){return RATE_UNITS.filter(u=>$('rateOn-'+u).checked).map(u=>({unit:u,price:rateNum(u)})).filter(r=>Number.isFinite(r.price))}
for(const u of RATE_UNITS){
 $('rateOn-'+u).addEventListener('change',()=>{syncRates();clearFieldError('rateOn-hour');clearFieldError('rate-'+u);if($('rateOn-'+u).checked)$('rate-'+u).focus({preventScroll:true});updateDraft()});
 $('rate-'+u).addEventListener('input',e=>{const el=e.target,d=digits(el.value).replace(/^0+(?=\d)/,'').slice(0,9);const f=d?Number(d).toLocaleString('ko-KR'):'';if(el.value!==f){el.value=f;try{el.setSelectionRange(f.length,f.length)}catch{}}});
}

// ── 공간 형태 카드 + 쓰임 칩
function renderForms(){
 const rec=recommendForm(land||landDraft);
 $('formPicks').replaceChildren(...Yogi.FORMS.map(v=>{const [z,sub]=FORM_INFO[v];const b=ce('button','yj-pick'+(v==='기타'?' yj-pick-custom':''));b.type='button';b.dataset.form=v;b.setAttribute('aria-pressed',String(form===v));
  const zz=ce('span','yj-zone',z);zz.setAttribute('aria-hidden','true');b.append(zz,ce('b','',v),ce('small','',sub));if(rec===v)b.append(ce('em','yj-rec','추천'));
  b.onclick=()=>{form=v;formTouched=true;clearFieldError('formPicks');markDraft();renderStep();if(v==='기타')$('formCustom').focus();else $('formPicks').querySelector('[data-form="'+v+'"]')?.focus({preventScroll:true})};return b}));
 $('formCustomWrap').hidden=form!=='기타';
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
function recommendForm(l){
 if(!l)return '';const j=l.jimok||'',u=l.buildingUse||'';
 if(/주택/.test(u))return '주택';if(/업무/.test(u))return '사무실';if(/창고|공장/.test(u))return '창고';if(/근린생활|판매|숙박|위락|의료/.test(u))return '상가';if(/주차/.test(u))return '주차장';
 if(j==='주차장')return '주차장';if(/창고|공장/.test(j))return '창고';if(j==='대')return u?'상가':'대지';if(/^(전|답|과수원|목장용지|임야|잡종지)$/.test(j))return '대지';
 return '';
}
const fmtArea=n=>n?Number(n).toLocaleString('ko-KR',{maximumFractionDigits:1})+'㎡':'정보 없음';
function startLand(coords){
 const seq=++landSeq;land=null;landDraft=null;
 if(!coords){landState='manual';renderLand();return}
 landState='loading';renderLand();
 lookupLand(coords).then(r=>{if(seq!==landSeq)return;landDraft=r;landState='found';renderLand();renderStep()})
  .catch(()=>{if(seq!==landSeq)return;landState='failed';renderLand()});
}
function renderLand(){
 const box=$('landCard');box.replaceChildren();box.hidden=landState==='idle';box.dataset.state=landState;
 if(landState==='loading'){box.append(ce('p','yj-land-wait','공공 데이터에서 지번·지목·면적을 불러오는 중이에요…'));return}
 if(landState==='failed'||landState==='manual'){box.append(ce('strong','',landState==='manual'?'주소를 직접 적었어요':'자동으로 못 불러왔어요'),ce('p','','넓이와 공간 형태는 다음 화면에서 직접 적어 주세요.'));return}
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
 const dl=ce('dl');for(const [k,v] of [['지번 주소',l.jibunAddress||'정보 없음'],['지목',l.jimok||'정보 없음'],['토지 면적',fmtArea(l.landArea)],...(l.buildingUse?[['건물 용도',l.buildingUse]]:[])]){const c=ce('div');c.append(ce('dt','',k),ce('dd','',v));dl.append(c)}
 box.append(head,dl);
 if(landState==='confirmed'){const fix=ce('button','text-link','고치기');fix.type='button';fix.onclick=()=>{landState='edit';renderLand()};box.append(ce('p','yj-land-done','✓ 맞다고 확인했어요'+(land&&land.edited?' (직접 고침)':'')),fix);return}
 const row=ce('div','yj-land-actions'),yes=ce('button','btn secondary','맞아요'),fix=ce('button','text-link','고칠게요');yes.type=fix.type='button';
 yes.onclick=()=>{land={...landDraft,edited:false,confirmed:true};landDraft=null;landState='confirmed';applyLand();renderLand();renderStep();$('regNext').focus({preventScroll:true})};
 fix.onclick=()=>{landState='edit';renderLand()};
 row.append(yes,fix);box.append(row);
}
function applyLand(){
 if(!land)return;
 if(!formTouched){const r=recommendForm(land);if(r)form=r}
 if(land.landArea&&land.landArea<=1000000&&!$('regArea').value){$('regArea').value=land.landArea;$('areaNote').hidden=false}
 markDraft();updateDraft();
}

// ── 등록 열기·단계 표시
function openReg(f=null){saveDraft();document.querySelectorAll('#regForm .field-error').forEach(e=>e.remove());document.querySelectorAll('#regForm [aria-invalid]').forEach(e=>{e.removeAttribute('aria-invalid');e.removeAttribute('aria-describedby')});
 editId=f?.id||null;outline=null;closePostcode();addressSelection=null;resetAddressNote();uploadEpoch++;step=1;photo='';photoLoading=false;regTime='협의';mode='negotiable';
 form='';uses=[];useCustomOn=false;land=null;landDraft=null;landState='idle';landSeq++;manualAddress=false;formTouched=false;
 $('regForm').reset();setRates([]);$('areaNote').hidden=true;$('photoPreview').hidden=true;$('photoPlaceholder').hidden=false;$('regError').textContent='';syncOutline();
 if(f){$('address').value=f.address;form=Yogi.form(f);formTouched=true;$('formCustom').value=f.formCustom||'';
  const us=Yogi.uses(f);uses=us.filter(u=>STD_USES.includes(u));const custom=us.find(u=>!STD_USES.includes(u));if(custom){useCustomOn=true;$('regPurposeCustom').value=custom}
  $('regName').value=f.title;$('regArea').value=f.area||'';$('regStart').value=f.start||'';$('regEnd').value=f.end||'';setRates(Yogi.prices(f));regTime=f.time;mode=f.mode;
  addressSelection={address:f.address,source:f.addressSource,zonecode:f.zonecode,coords:f.coords};manualAddress=!f.coords;
  if(f.land){land=f.land;landState='confirmed'}
  setPhoto(f.photo);outline=YJok(f.outline)?f.outline:null;syncOutline();if(f.coords){$('addressNote').textContent='저장된 주소 · 지도에 표시돼요';$('addressNote').classList.add('verified')}}
 renderLand();$('registerTitle').textContent=f?'공간 수정':'공간 등록';$('cancelEdit').hidden=!f;renderStep();showTab('register');resume.hidden=!!f||!readDraft()}
function setPhoto(src){clearFieldError('photo');if(!editId)markDraft();photo=src;outline=null;$('photoPreview').src=src;$('photoPreview').hidden=false;$('photoPlaceholder').hidden=true;$('regError').textContent='';syncOutline();updateDraft()}
$('photo').addEventListener('change',async e=>{const f=e.target.files?.[0];if(!f)return;const epoch=++uploadEpoch;photoLoading=true;$('regNext').disabled=true;$('regError').textContent='사진을 준비하고 있어요.';try{if(!f.type.startsWith('image/'))throw Error('type');const u=URL.createObjectURL(f);let img=new Image();try{img.src=u;await img.decode();let scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight)),can=document.createElement('canvas');can.width=Math.max(1,Math.round(img.naturalWidth*scale));can.height=Math.max(1,Math.round(img.naturalHeight*scale));let ctx=can.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,can.width,can.height);ctx.drawImage(img,0,0,can.width,can.height);if(epoch===uploadEpoch)setPhoto(can.toDataURL('image/jpeg',.76))}finally{URL.revokeObjectURL(u)}}catch{if(epoch===uploadEpoch)$('regError').textContent='사진을 열 수 없어요. JPG나 PNG 사진을 다시 골라 주세요.'}finally{if(epoch===uploadEpoch){photoLoading=false;$('regNext').disabled=false}}});
const addressReady=()=>!!$('address').value.trim()&&(manualAddress||addressSelection?.address===$('address').value.trim());
let lastStep=0;
function renderStep(){
 if(step!==lastStep){lastStep=step;const el=$("step"+step);el.classList.remove("step-enter");requestAnimationFrame(()=>el.classList.add("step-enter"))}
 for(let i=1;i<=STEPS;i++)$('step'+i).hidden=step!==i;
 $('workspace').dataset.step=String(step);
 [...$('stepbar').children].forEach((s,i)=>{s.classList.toggle('active',i+1===step);s.classList.toggle('done',i+1<step);s.setAttribute('aria-current',i+1===step?'step':'false')});
 $('stepCount').textContent=step+' / '+STEPS+' 단계';
 $('regBack').hidden=step===1;
 $('regNext').textContent=step===1?(addressReady()?'다음':'주소 검색'):step===STEPS?(editId?'수정 내용 저장':'내 공간 저장'):'다음';
 $('regNext').disabled=photoLoading;$('regError').textContent='';
 chip($('regTime'),times,regTime,v=>{regTime=v;markDraft();renderStep()});
 chip($('priceMode'),['fixed','negotiable','free'],mode,v=>{mode=v;markDraft();renderStep()},v=>({negotiable:'가격 협의',free:'무료',fixed:'금액 정하기'}[v]));
 $('priceFields').hidden=mode!=='fixed';
 renderForms();
 if(step===STEPS)preview();updateDraft()}
function currentDraft(){let address=$('address').value.trim(),fl=form==='기타'&&cleanPurpose($('formCustom').value)?cleanPurpose($('formCustom').value):form,us=allUses();
 return {id:editId||'own-'+Date.now(),title:$('regName').value.trim()||address+' '+(fl||'공간'),address,addressSource:addressSelection?.address===address?(addressSelection.source||"postcode"):"manual",zonecode:addressSelection?.address===address?addressSelection.zonecode:null,coords:addressSelection?.address===address?addressSelection.coords||null:null,
  form,formCustom:form==='기타'?cleanPurpose($('formCustom').value)||null:null,type:Yogi.FORM_TYPE[form]||'기타 공간',uses:us,purpose:us[0]||'',land:land&&land.confirmed?land:null,
  time:regTime,area:$('regArea').value?Number($('regArea').value):null,start:$('regStart').value||null,end:$('regEnd').value||null,mode,prices:mode==='fixed'?readRates():[],price:null,unit:null,photo,outline:YJok(outline)?outline:null,mine:true}}
const summary=f=>Yogi.formLabel(f)+(Yogi.usesText(f)?' · '+Yogi.usesText(f):'')+' · '+f.time+(f.start&&f.end?' '+f.start+'–'+f.end+(f.end<f.start?' (다음 날)':''):'')+(f.area?' · '+f.area+'㎡':'');
function preview(){let f=currentDraft(),wrap=ce('div','preview-card'),img=ce('img');img.src=f.photo;img.alt='선택한 공간 사진';let info=ce('div');info.append(ce('span','card-price',Yogi.priceAll(f)),ce('h3','',f.title),ce('p','',f.address),ce('p','',summary(f)));
 if(f.land)info.append(ce('p','yj-land-line','공공 데이터 확인: 지목 '+(f.land.jimok||'정보 없음')+' · 토지 '+fmtArea(f.land.landArea)+(f.land.buildingUse?' · '+f.land.buildingUse:'')));
 if(!Yogi.located(f)){const note=ce('p','', '지도에 핀이 표시되지 않아요. 아래 버튼을 눌러 주소를 검색해 골라 주세요.');const back=ce('button','btn secondary','주소 다시 고르기');back.type='button';back.onclick=()=>{step=1;renderStep();scrollForm();$('address').focus()};info.append(note,back)}
 wrap.append(img,info);$('registrationPreview').replaceChildren(wrap)}

// ── 검사·오류 표시
$('regForm').noValidate=true;const failIds=['photo','address','formPicks','formCustom','regPurposeCustom','rateOn-hour','rate-hour','rate-day','rate-month','rate-year','regArea','regStart','regEnd'];
function clearFieldError(id){document.getElementById('err-'+id)?.remove();const f=$(id);if(f){f.removeAttribute('aria-invalid');f.removeAttribute('aria-describedby')}}
function fail(msg,id){$('regError').textContent='';const f=$(id);if(!f){$('regError').textContent=msg;return}const d=f.closest('details');if(d)d.open=true;const anchor=id==='photo'?$('samplePhoto'):(f.closest('.price-fields')||f.closest('.address-row')||f.closest('.field')||f);const e=document.createElement('p');e.className='field-error';e.id='err-'+id;e.setAttribute('role','alert');e.textContent=msg;anchor.after(e);f.setAttribute('aria-invalid','true');f.setAttribute('aria-describedby',e.id);f.focus({preventScroll:false});if(document.activeElement!==f&&id==='photo')$('samplePhoto').focus()}
for(const id of failIds)$(id)?.addEventListener('input',()=>clearFieldError(id));for(const id of failIds)$(id)?.addEventListener('change',()=>clearFieldError(id));
function checkStep(n){
 if(n===1){if(!$('address').value.trim()){fail('주소가 비어 있어요. 공간 주소를 입력해 주세요.','address');return false}return true}
 if(n===2){if(!form){fail('공간 형태를 하나 골라 주세요.','formPicks');return false}if(form==='기타'&&!cleanPurpose($('formCustom').value)){fail('어떤 공간인지 적어 주세요.','formCustom');return false}if(useCustomOn&&!cleanPurpose($('regPurposeCustom').value)){fail('쓰임을 적거나 ‘직접 적기’를 꺼 주세요.','regPurposeCustom');return false}return true}
 if(n===3){if(photoLoading)return false;if(!photo){fail('사진이 필요해요. 사진을 추가하거나 예시 사진을 써 주세요.','photo');return false}return true}
 if(n===4){if(mode==='fixed'){const on=RATE_UNITS.filter(u=>$('rateOn-'+u).checked);if(!on.length){fail('요금 단위를 하나 이상 켜고 가격을 적어 주세요.','rateOn-hour');return false}const bad=on.find(u=>{const v=rateNum(u);return !Number.isInteger(v)||v<1||v>100000000});if(bad){fail(Yogi.UNIT_KR[bad]+' 가격을 1원부터 1억 원까지 숫자로 적어 주세요.','rate-'+bad);return false}if(!Yogi.okPrices(readRates())){fail('요금 단위를 다시 확인해 주세요.','rateOn-hour');return false}}
  if($('regArea').value&&(!Number.isFinite(Number($('regArea').value))||Number($('regArea').value)<0.1||Number($('regArea').value)>1000000)){fail('면적은 0.1㎡부터 1,000,000㎡까지 입력할 수 있어요.','regArea');return false}
  if(Boolean($('regStart').value)!==Boolean($('regEnd').value)||($('regStart').value&&$('regStart').value===$('regEnd').value)){fail(Boolean($('regStart').value)!==Boolean($('regEnd').value)?'시작과 종료 시간을 모두 입력해 주세요.':'시작과 종료 시간이 같아요. 서로 다르게 입력해 주세요.',$('regStart').value?'regEnd':'regStart');return false}return true}
 return true;
}
$('regForm').addEventListener('submit',e=>{e.preventDefault();$('regError').textContent='';for(const id of failIds)clearFieldError(id);
 if(step===1&&!addressReady()){if(!$('address').value.trim()&&!$('postcodePanel').hidden)return;searchAddress();return}
 if(step<STEPS){if(!checkStep(step))return;if(step===1)closePostcode();markDraft();step++;renderStep();scrollForm();return}
 for(let n=1;n<STEPS;n++)if(!checkStep(n)){step=n;renderStep();checkStep(n);return}
 let f=currentDraft(),gone=false;try{let next=Yogi.update(cur=>{gone=!!editId&&!cur.some(x=>x.id===editId);if(!editId&&cur.some(x=>x.id===f.id))f.id='own-'+(Math.max(...cur.map(x=>Number(x.id.slice(4))))+1);return gone?cur:editId?cur.map(x=>x.id===editId?f:x):[f,...cur]});mine=next}catch{$('regError').textContent='기기 저장 공간이 부족해 저장하지 못했어요. 더 작은 사진을 쓰거나 전에 등록한 공간을 삭제해 주세요.';return}
 if(gone){$('regError').textContent='다른 창에서 삭제된 공간이에요. 수정 내용은 저장되지 않았어요.';$('mineCount').textContent=mine.length;return}
 if(!mine.some(x=>x.id===f.id)){$('regError').textContent='저장한 내용을 다시 읽지 못했어요. 입력값을 확인해 주세요.';return}
 if(!editId)clearDraft();showTab('manage');editId=null;toast('내 공간에 저장했어요.');$('manageTab').focus({preventScroll:true})});
$('regBack').onclick=()=>{if(step>1){step--;renderStep();scrollForm()}};$('samplePhoto').onclick=()=>{uploadEpoch++;photoLoading=false;$('regNext').disabled=false;setPhoto('assets/parking.webp')};
$('formCustom').addEventListener('input',()=>{clearFieldError('formCustom')});

// ── 주소 검색 (도로명·지번 → 우편번호 검색 대체)
let addressSelection=null,postcodeEpoch=0,postcodeLoad;
function resetAddressNote(){ $('addressNote').textContent='주소를 검색해 결과에서 고르면 지도에 핀이 표시되고, 지번·지목·면적을 공공 데이터에서 불러와요.'; $('addressNote').classList.remove('verified','pending') }
function closePostcode(){postcodeEpoch++;$('postcodePanel').hidden=true;$('postcodeEmbed').replaceChildren();$('postcodeEmbed').classList.remove('address-results');$('addressSearch').disabled=false}
function loadPostcode(){if(window.daum?.Postcode)return Promise.resolve();if(postcodeLoad)return postcodeLoad;postcodeLoad=new Promise((resolve,reject)=>{const script=document.createElement('script');script.src='https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';script.async=true;const timer=setTimeout(()=>{script.remove();reject(Error('timeout'))},10000);script.onload=()=>{clearTimeout(timer);window.daum?.Postcode?resolve():reject(Error('unavailable'))};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('network'))};document.head.append(script)}).catch(e=>{postcodeLoad=null;throw e});return postcodeLoad}
function useTyped(){const a=$('address').value.trim();if(!a){$('address').focus();return}closePostcode();manualAddress=true;addressSelection=null;$('addressNote').textContent='적은 주소 그대로 써요 · 지도에는 표시되지 않아요';$('addressNote').classList.remove('verified');$('addressNote').classList.add('pending');startLand(null);markDraft();renderStep();$('regNext').focus({preventScroll:true})}
function manualLink(){const m=ce('button','text-link yj-manual','검색 없이 적은 주소 그대로 쓰기');m.type='button';m.onclick=useTyped;return m}
async function searchPostcode(){closePostcode();const epoch=postcodeEpoch,query=$('address').value.trim();$('postcodePanel').hidden=false;$('postcodeEmbed').textContent='주소 검색을 불러오고 있어요.';$('addressSearch').disabled=true;try{await loadPostcode();if(epoch!==postcodeEpoch)return;$('postcodeEmbed').replaceChildren();new window.daum.Postcode({width:'100%',height:'100%',oncomplete(data){if(epoch!==postcodeEpoch)return;const address=(data.userSelectedType==='R'?data.roadAddress:data.jibunAddress)||data.address;if(!address)return;addressSelection={address,zonecode:data.zonecode||null};manualAddress=false;$('address').value=address;updateDraft();closePostcode();$('addressNote').textContent='주소를 골랐어요'+(data.zonecode?' · '+data.zonecode:'')+' · 지도 위치는 확인되지 않았어요';$('addressNote').classList.remove('verified');$('addressNote').classList.add('pending');$('regError').textContent='';startLand(null);renderStep();$('regNext').focus({preventScroll:true})}}).embed($('postcodeEmbed'),{q:query,autoClose:true});$('postcodePanel').scrollIntoView({block:'nearest',behavior:'instant'})}catch{if(epoch!==postcodeEpoch)return;$('postcodeEmbed').replaceChildren(ce('p','','주소 검색을 연결하지 못했어요. 다시 검색하거나 적은 주소를 그대로 써 주세요.'),manualLink());$('addressSearch').disabled=false}}
async function searchAddress(){
 const query=$('address').value.trim();
 if(!query)return searchPostcode();
 closePostcode();const epoch=postcodeEpoch;
 $('postcodePanel').hidden=false;$('postcodeEmbed').classList.add('address-results');$('postcodeEmbed').textContent='도로명·지번 검색 중…';$('addressSearch').disabled=true;
 try{
  const rows=await window.YogiLocationSearch.address(query);
  if(epoch!==postcodeEpoch)return;
  if(!rows.length){$('postcodeEmbed').replaceChildren(ce('p','','검색 결과가 없어요. 주소를 다시 적거나 아래에서 골라 주세요.'));const more=ce('button','text-link','우편번호로 검색');more.type='button';more.onclick=searchPostcode;$('postcodeEmbed').append(more,manualLink());$('addressSearch').disabled=false;return}
  $('postcodeEmbed').replaceChildren();
  rows.slice(0,10).forEach(r=>{const b=ce('button','address-result');b.type='button';b.append(ce('strong','',r.address),ce('small','',r.category));b.onclick=()=>{addressSelection={address:r.address,zonecode:r.zonecode,coords:r.coords,source:r.source};manualAddress=false;$('address').value=r.address;updateDraft();closePostcode();const ok=Yogi.located(r);$('addressNote').textContent=ok?'주소를 골랐어요 · 지도에 표시돼요':'지도 위치를 확인하지 못했어요. 다른 검색 결과를 선택해 주세요.';$('addressNote').classList.toggle('verified',ok);$('addressNote').classList.toggle('pending',!ok);$('regError').textContent='';markDraft();startLand(ok?r.coords:null);renderStep();$('landCard').scrollIntoView({block:'nearest',behavior:'instant'})};$('postcodeEmbed').append(b)});
  const more=ce('button','text-link','찾는 주소가 없으면 우편번호로 검색');more.type='button';more.onclick=searchPostcode;$('postcodeEmbed').append(more,manualLink());
  $('postcodePanel').scrollIntoView({block:'nearest',behavior:'instant'});
 }catch{if(epoch===postcodeEpoch)searchPostcode()}
}
$('addressSearch').onclick=searchAddress;$('postcodeClose').onclick=()=>{closePostcode();$('address').focus()};
$('address').addEventListener('input',()=>{addressSelection=null;manualAddress=false;land=null;landDraft=null;landState='idle';landSeq++;renderLand();closePostcode();resetAddressNote();if(step===1)$('regNext').textContent='주소 검색'});
$('address').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();searchAddress()}});

function updateDraft(){const img=$('draftPhoto');if(photo){img.src=photo;img.hidden=false;$('draftPlaceholder').hidden=true}else{img.hidden=true;img.removeAttribute('src');$('draftPlaceholder').hidden=false}
 const addr=$('address').value.trim(),fl=form==='기타'&&cleanPurpose($('formCustom').value)?cleanPurpose($('formCustom').value):form,us=allUses().join('·');
 $('draftTitle').textContent=$('regName').value.trim()||(fl&&addr?addr+' '+fl:fl?fl+' 공간':'공간 이름');$('draftAddress').textContent=addr||'공간 주소';
 const rs=readRates().filter(r=>r.price>0);
 $('draftTerms').textContent=[fl,us,fl?regTime:'',fl?(mode==='fixed'?(rs.length?Yogi.priceAll({mode,prices:rs}):''):mode==='free'?'무료':'가격 협의'):''].filter(Boolean).join(' · ')||'이용 조건을 골라 주세요'}
$('regForm').addEventListener('input',()=>{$('regError').textContent='';updateDraft()});$('regForm').addEventListener('change',updateDraft);
function scrollForm(){$('registerDialog').scrollIntoView({block:'start',behavior:'instant'});$('regNext').focus({preventScroll:true})}
function showTab(tab){const managing=tab==='manage';$('workspace').dataset.tab=tab;$('registerDialog').hidden=managing;$('managePanel').hidden=!managing;$('newTab').setAttribute('aria-pressed',String(!managing));$('manageTab').setAttribute('aria-pressed',String(managing));$('mineCount').textContent=mine.length;if(managing){saveDraft();closePostcode();uploadEpoch++;photoLoading=false;renderMine()} }
function renderMine(){const root=$('mySpaces');root.replaceChildren();if(!mine.length){const empty=ce('div','host-empty');empty.append(ce('h3','','아직 등록한 공간이 없어요.'),ce('p','','주소와 사진 한 장만 있으면 시작할 수 있어요.'));const b=ce('button','btn solid','첫 공간 등록하기');b.onclick=()=>openReg();empty.append(b);root.append(empty);return}
for(const f of mine){const row=ce('article','host-listing'),img=ce('img');img.src=f.photo;img.alt='';const thumb=ce('span','yj-thumb');thumb.append(img);const mk=window.YJ&&YJ.markFor(f,img,{sw:14});if(mk)thumb.append(mk,ce('span','yj-zone',YJ.zone(f)));const info=ce('div','host-info');info.append(ce('h3','',f.title),ce('p','',f.address),ce('p','',summary(f)),ce('strong','',Yogi.priceAll(f)),ce('small','',f.coords?'지도에 표시됨 · 이 기기에 저장됨':'주소 직접 입력(지도 미표시) · 이 기기에 저장됨'));const controls=ce('div','host-actions'),edit=ce('button','btn secondary','수정'),del=ce('button','btn secondary','삭제');edit.onclick=()=>{openReg(f);scrollForm()};del.onclick=()=>{if(!confirm('이 공간을 삭제할까요? 삭제하면 되돌릴 수 없어요.'))return;try{const next=Yogi.update(cur=>cur.filter(x=>x.id!==f.id));mine=next;showTab('manage');toast('공간을 삭제했어요.')}catch{toast('삭제하지 못했어요. 잠시 후 다시 눌러 주세요.')}};const view=ce('button','btn solid','상세 보기');view.onclick=()=>location.href='map.html?space='+encodeURIComponent(f.id);controls.append(view,edit,del);row.append(thumb,info,controls);root.append(row)}}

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
 try{sessionStorage.setItem(draftKey,JSON.stringify({fields,photo,outline,regTime,mode,addressSelection,step,form,uses,useCustomOn,land,manualAddress,formTouched}));dirty=false}
 catch{toast('기기 저장 공간이 부족해 작성 중인 내용을 임시 저장하지 못했어요.')}
}
restore.onclick=()=>{
 const d=readDraft();if(!d)return;
 for(const e of $('regForm').querySelectorAll('input:not([type=file]),select'))if(e.id&&Object.hasOwn(d.fields,e.id)){if(e.type==='checkbox')e.checked=d.fields[e.id]===true;else e.value=d.fields[e.id]}syncRates();
 regTime=times.includes(d.regTime)?d.regTime:'협의';mode=['fixed','free','negotiable'].includes(d.mode)?d.mode:'negotiable';addressSelection=d.addressSelection;manualAddress=!!d.manualAddress;
 form=Yogi.FORMS.includes(d.form)?d.form:'';uses=Array.isArray(d.uses)?d.uses.filter(u=>STD_USES.includes(u)):[];useCustomOn=!!d.useCustomOn;formTouched=!!d.formTouched;
 land=Yogi.cleanLand(d.land);landState=land?'confirmed':'idle';renderLand();
 step=Math.min(Math.max(1,Number(d.step)||1),d.photo?STEPS:3);
 if(d.photo)setPhoto(d.photo);
 outline=YJok(d.outline)?d.outline:null;syncOutline();
 if(addressSelection&&Yogi.located(currentDraft()))$('addressNote').textContent='저장된 주소 · 지도에 표시돼요';
 resume.hidden=true;renderStep();scrollForm();
};
discard.onclick=clearDraft;
function markDraft(){if(!editId){dirty=true;resume.hidden=true}}
$('regForm').addEventListener('input',markDraft);
$('regForm').addEventListener('click',e=>{if(e.target.closest('#samplePhoto,#regTime,#priceMode,.address-result,#regBack'))markDraft()});
window.addEventListener('pagehide',saveDraft);
document.addEventListener('visibilitychange',()=>{if(document.hidden)saveDraft()});
$('newTab').onclick=()=>{if($('registerDialog').hidden)openReg();};$('manageTab').onclick=()=>showTab('manage');$('addSpace').onclick=()=>{openReg();scrollForm()};$('cancelEdit').onclick=()=>{showTab('manage');editId=null};openReg();if(new URLSearchParams(location.search).get('tab')==='manage')showTab('manage');

// Reflect saves and deletions made in another open tab.
Yogi.onChange(({listings})=>{if(!listings)return;mine=Yogi.listings();$('mineCount').textContent=mine.length;if(!$('managePanel').hidden)renderMine()});

// 빈자리 직접 그리기 (선택): 그린 모양은 outline(0~1 좌표), 넓이는 regArea 칸으로. 안 그리면 사진만 깨끗하게.
function syncOutline(){const has=YJok(outline);$('drawRow').hidden=!photo;$('drawSpot').firstChild.textContent=has?'그린 빈자리 고치기 ':'빈자리 직접 그리기 ';$('drawClear').hidden=!has;$('photoPreview').dataset.outline=has?JSON.stringify(outline):''}
$('drawSpot').onclick=async()=>{if(!photo||!window.YJ)return;const r=await YJ.drawOutline({src:photo,outline,area:$('regArea').value});if(r&&!r.skipped){if(YJok(r.outline))outline=r.outline;if(r.area!=null){$('regArea').value=r.area;$('areaNote').hidden=true;clearFieldError('regArea')}markDraft();syncOutline();updateDraft();toast(r.area!=null?'그린 자리와 넓이 '+r.area+'㎡를 넣었어요.':'그린 자리를 넣었어요. 넓이는 다음 화면에서 적어도 돼요.')}$('drawSpot').focus({preventScroll:true})};
$('drawClear').onclick=()=>{outline=null;markDraft();syncOutline();toast('그린 표시를 지웠어요.');$('drawSpot').focus({preventScroll:true})};
$('regArea').addEventListener('input',()=>{$('areaNote').hidden=true});
syncOutline();
