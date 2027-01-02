(() => {
"use strict";
/* 요금 여러 개: 대표(가장 짧은 단위) 가격 + 외 N개. units는 기간 필터용 */
const toFixture=f=>{const rs=Yogi.prices(f),r=rs[0];return {...f,original:f,region:f.address,xy:[f.x,f.y],units:rs.map(x=>x.unit),price:{mode:f.mode==="fixed"&&r?"paid":f.mode==="fixed"?"negotiable":f.mode,amount:f.mode==="fixed"&&r?r.price:f.mode==="free"?0:null,unit:r?r.unit:"day",label:Yogi.price(f),more:Yogi.moreRates(f)}}};
/* 12/20 등록 확인 미리보기: host.html 안 iframe(map.html?preview=1)이면 작성 중인 공간 하나만 실제 화면 그대로 보여 줌 */
const PREVIEW=new URLSearchParams(location.search).get("preview")==="1"&&window.parent!==window;
function previewRows(){try{const d=parent.YogiPreviewDraft&&parent.YogiPreviewDraft();if(d){window.YogiPreviewSpaces=[d];return [d]}}catch{}return []}
if(PREVIEW)document.body.classList.add("yj-preview");
/* 12/20s 서버 공간(data-store.js) — 받아 오면 refreshOwn에서 합침. 예시 공간은 계속 함께 보임 */
const serverSpaces=()=>window.YogiData&&YogiData.enabled?YogiData.spaces():[];
let fixtures=(PREVIEW?previewRows():[...Yogi.listings().filter(f=>!f.closed),...serverSpaces(),...window.YogiSpaces]).map(toFixture);/* R58: 거래 마친 내 공간은 탐색에 안 보임 */
/* 카드·목록은 대표 가격만(외 N개는 작은 글씨로 따로), 지도 핀·읽기용은 "외 N개"까지 한 줄 */
const formatPrice=p=>p&&p.label?p.label:window.YogiOffer.formatPrice(p);
/* 1220w: 핀은 짧게 — "30만원/월~", "2,000원/시간~" (요금 여러 개면 ~) */
const shortWon=n=>n>=10000&&n%1000===0?(n/10000).toLocaleString("ko-KR",{maximumFractionDigits:1})+"만원":n.toLocaleString("ko-KR")+"원";
const UNIT_SHORT={hour:"시간",day:"일",month:"월",year:"년"};
const pinPrice=p=>p&&p.mode==="paid"&&Number.isFinite(p.amount)?shortWon(p.amount)+"/"+(UNIT_SHORT[p.unit]||"")+(p.more?"~":""):formatPrice(p);
const priceEl=(tag,cls,p)=>{const e=create(tag,cls);e.append(create("span","yj-amt",formatPrice(p)));if(p&&p.more)e.append(create("small","yj-more","외 "+p.more+"개 요금"));return e};
const $=id=>document.getElementById(id);
let type="전체 형태",purpose="전체",period="all",timeFilter="all",query="",selected=null,compose=false,timer=null,shown=fixtures;
const cards=new Map(),pins=new Map();
let onlyFavorites=false, savedIds=new Set(), toastTimer=null, undoId=null, pendingSpace=null, requestedSpace=null;
const favoriteKey="yogijogi-r15-favorites";
try{const stored=JSON.parse(localStorage.getItem(favoriteKey)||"[]");if(Array.isArray(stored))savedIds=new Set(stored.filter(id=>typeof id==="string"));}catch{}
function favoriteButton(f,cls="favorite-toggle"){const b=create("button",cls);b.type="button";b.dataset.favorite=f.id;b.setAttribute("aria-label",f.title+" 관심 저장");b.addEventListener("click",()=>toggleFavorite(f.id));updateFavorite(b);return b}
function updateFavorite(b){const f=fixtures.find(f=>f.id===b.dataset.favorite);if(!f)return;const yes=savedIds.has(f.id);b.setAttribute("aria-pressed",String(yes));b.setAttribute("aria-label",f.title+(yes?" 관심 해제":" 관심 저장"));b.textContent=b.classList.contains("detail-favorite")?(yes?"♥ 관심 해제":"♡ 관심 저장"):(yes?"♥":"♡");}
function toggleFavorite(id,{undo=false}={}){if(!fixtures.some(f=>f.id===id))return;const yes=!savedIds.has(id);if(yes)savedIds.add(id);else savedIds.delete(id);let stored=true;try{localStorage.setItem(favoriteKey,JSON.stringify([...savedIds]));}catch{stored=false;}for(const b of document.querySelectorAll("[data-favorite]"))updateFavorite(b);$("favoriteStatus").textContent=(yes?"관심 공간에 담았어요.":"관심 공간에서 뺐어요.")+(stored?"":" 브라우저에 저장하지 못해 이 화면에서만 유지돼요.");clearTimeout(toastTimer);undoId=!yes&&!undo?id:null;$("favoriteToastText").textContent=$("favoriteStatus").textContent;$("favoriteUndo").hidden=!undoId;$("favoriteToast").hidden=false;toastTimer=setTimeout(()=>{$("favoriteToast").hidden=true;undoId=null;},4200);if(onlyFavorites){areaIds=null;render();}}
function setFavorites(on){onlyFavorites=on;areaIds=null;groupIds=[];$("favoritesOnly").setAttribute("aria-pressed",String(on));render();}

const availability=Object.fromEntries(fixtures.map(f=>[f.id,Yogi.times[f.time]]));
const demoLocations=Object.fromEntries(fixtures.map(f=>[f.id,f.coords]));
const MOBILE=()=>matchMedia("(max-width:767px)").matches;let autoArea=0;
let groupIds=[], viewportIds=null, areaIds=null,locationMode=false,locationCenter=null;
/* R57: 검색 결과 0곳일 때 막다른 화면 대신 가까운 공간·전체 목록 + 안내 */
let searchFallback=false,searchNote="";
const kmTo=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*111*Math.cos(b[0]*Math.PI/180));
function nearestIds(center,pool){const located=pool.filter(f=>Array.isArray(demoLocations[f.id])).map(f=>({f,d:kmTo(demoLocations[f.id],center)})).sort((a,b)=>a.d-b.d);const close=located.filter(x=>x.d<=30);return new Set((close.length?close:located.slice(0,6)).map(x=>x.f.id))}
function clearFallback(){searchFallback=false;searchNote="";}
/* R58: 검색·필터 기록(익명 통계) — 지역은 시·군·구까지만, 검색어 40자, 같은 값 연속이면 한 번만. 기다리지 않음 */
let lastSearchLog="";
function regionOfQuery(q){try{const rs=Yogi.searchParts(q).region;const sido=(rs.find(r=>r.hit.kind==="sido")||{hit:{}}).hit.sido||null;let items=rs.filter(r=>r.hit.kind==="sgg").flatMap(r=>r.hit.items);if(sido)items=items.filter(x=>x.sido===sido);
 /* 지역은 regions-kr label 형식('경남 양산시')만 — 같은 이름 시·군·구가 여럿이면 시·도까지만 */
 if(items.length===1)return items[0].label;return sido}catch{}return null}
function logSearch(){try{if(PREVIEW||!window.YogiData||!YogiData.log)return;const raw=String($("query").value||"").trim(),q=(YogiData.cleanQ?YogiData.cleanQ(raw):raw)||"";
 const p={region:raw?regionOfQuery(raw):null,form:type!=="전체 형태"?type:null,use:purpose!=="전체"?purpose:null,q:q||null};const k=JSON.stringify(p);if(k===lastSearchLog)return;lastSearchLog=k;
 if(!p.q&&!p.form&&!p.use)return;YogiData.log("search",p)}catch{}}
const near=(a,b)=>!!a&&!!b&&Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*111*Math.cos(b[0]*Math.PI/180))<=2;
try{const kept=history.state&&history.state.yogiNav||null,fresh=JSON.parse(sessionStorage.getItem("yogi-r4-provider-switch")||sessionStorage.getItem("yogi-r16-bridge")||"null"),previous=fresh||kept;sessionStorage.removeItem("yogi-r4-provider-switch");sessionStorage.removeItem("yogi-r16-bridge");if(previous&&new URLSearchParams(location.search).get("entry")!=="home"){if(previous.locationCenter){locationMode=true;locationCenter=previous.locationCenter}type=Yogi.filterForm(previous.type);purpose=previous.purpose;period=["all",...Yogi.UNITS].includes(previous.period)?previous.period:"all";timeFilter=previous.timeFilter;query=previous.query;onlyFavorites=Boolean(previous.onlyFavorites);selected=fixtures.some(f=>f.id===previous.selected)?previous.selected:null;areaIds=Array.isArray(previous.areaIds)?new Set(previous.areaIds.filter(id=>fixtures.some(f=>f.id===id))):null;}}catch{}
function keepNav(){try{history.replaceState({...(history.state&&typeof history.state==="object"?history.state:{}),yogiNav:{type,purpose,period,timeFilter,onlyFavorites,query:$("query").value,selected,areaIds:areaIds&&!(locationMode&&!locationCenter)?[...areaIds]:null,locationCenter}},"")}catch{}}
addEventListener("pagehide",keepNav);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")keepNav()});
document.addEventListener("change",e=>{if(e.target.id==="providerSelect")try{sessionStorage.setItem("yogi-r4-provider-switch",JSON.stringify({type,purpose,period,timeFilter,onlyFavorites,query:$("query").value}));}catch{}},true);
document.addEventListener("yogi-r7-mode-switch",()=>{try{sessionStorage.setItem("yogi-r4-provider-switch",JSON.stringify({type,purpose,period,timeFilter,onlyFavorites,query: $("query").value,selected,areaIds:areaIds?[...areaIds]:null}));}catch{}});
/* 같은 건물(같은 좌표) 핀: 가장 싼 대표 가격~ · N곳 */
function formatGroup(rows){const fs=rows.map(r=>fixtures.find(f=>f.id===r.id)).filter(Boolean),paid=fs.filter(f=>f.price.mode==="paid").map(f=>f.price.amount);return (paid.length?shortWon(Math.min(...paid))+"~":fs.some(f=>f.price.mode==="free")?"무료":"가격 협의")+" 외 "+(rows.length-1)+"곳"}
const siblingsOf=f=>f.approximate?[]:fixtures.filter(g=>!g.approximate&&g.id!==f.id&&Yogi.sameBuilding(f,g));
function onPinGroup(ids){const fs=ids.map(id=>fixtures.find(f=>f.id===id)).filter(Boolean);if(fs.length>1&&fs.every(f=>!f.approximate&&Yogi.sameCoords(f,fs[0])))openBuilding(fs);else openGroup(ids)}
/* 같은 건물 공간 고르기 시트(휴대폰은 아래에서, PC는 가운데 작은 창) */
function openBuilding(list){
 let d=$("bldSheet");if(!d){d=create("dialog","yj-bld");d.id="bldSheet";d.setAttribute("aria-labelledby","bldTitle");document.body.append(d);d.addEventListener("click",e=>{if(e.target===d)d.close()})}
 const head=create("div","yj-bld-head"),h=create("h2","","이 건물 공간 "+list.length+"곳");h.id="bldTitle";const x=create("button","yj-bld-x","×");x.type="button";x.setAttribute("aria-label","닫기");x.onclick=()=>d.close();head.append(h,x);
 const ul=create("div","yj-bld-list");
 for(const f of list){const b=create("button","yj-bld-item");b.type="button";b.dataset.id=f.id;const ph=create("span","yj-bld-ph");const im=makeImage(f);im.loading="eager";ph.append(im);const tx=create("span","yj-bld-tx");tx.append(create("b","",Yogi.spot(f)||Yogi.formLabel(f)),create("span","",f.title),priceEl("strong","",f.price));b.append(ph,tx,create("i","yj-bld-go","›"));b.onclick=()=>{d.close();select(f.id);openDetail(f)};ul.append(b)}
 d.replaceChildren(head,create("p","yj-bld-addr",list[0].address),ul);if(!d.open)d.showModal();ul.firstChild?.focus();
}
const map=window.YogiMap({onSelect:select,onGroup:onPinGroup,formatPrice:pinPrice,formatGroup,onLocation(coords){if(!locationMode)return;locationCenter=coords;areaIds=new Set(fixtures.filter(f=>near(demoLocations[f.id],coords)).map(f=>f.id));if(coords&&!areaIds.size&&fixtures.length){const ids=nearestIds(coords,fixtures);if(ids.size){searchFallback=true;searchNote="이 근처엔 아직 올라온 공간이 없어요. 가까운 공간을 보여 드려요.";locationMode=false;areaIds=ids;render();map.fit(true);return}}render()},onViewport(ids){viewportIds=ids===null?null:new Set(ids);$("areaSearch").disabled=viewportIds===null||!userMoved;/* 1220w_C: 휴대폰은 '이 지역에서 찾기' 없이 지도가 멈추면 목록 자동 갱신 */if(MOBILE()&&viewportIds&&!locationMode&&!(searchFallback&&areaIds)&&document.body.dataset.view==="map"&&!PREVIEW){clearTimeout(autoArea);autoArea=setTimeout(()=>{if(!viewportIds||locationMode||(searchFallback&&areaIds))return;areaIds=new Set(viewportIds);if(!groupIds.length){applyScope();updateMapList();$("mapInfo").textContent=selected?"선택한 공간":scoped().length+"개 공간"}},200)}}});
/* 1220w: '이 지역에서 찾기'는 사용자가 지도를 직접 움직였을 때만 */
let userMoved=false;
{const lm=$("liveMap"),mark=()=>{userMoved=true;if(viewportIds)$("areaSearch").disabled=false;
 /* R58: 대체 결과(가까운 공간)를 보여 주는 중에 사용자가 지도를 직접 움직이면 대체 상태를 풀고 지금 화면 기준으로 */
 if(searchFallback&&areaIds){clearFallback();query="";$("query").value="";$("queryClear").hidden=true;areaIds=viewportIds?new Set(viewportIds):null;render();updateMapList()}};let down=null;
 lm.addEventListener("pointerdown",e=>{down=[e.clientX,e.clientY]});
 lm.addEventListener("pointerup",e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])>8)setTimeout(mark,350);down=null});
 lm.addEventListener("wheel",()=>setTimeout(mark,350),{passive:true});
 for(const id of ["zoomIn","zoomOut"])$(id)?.addEventListener("click",()=>setTimeout(mark,350));
 $("fitMap")?.addEventListener("click",()=>{userMoved=false;$("areaSearch").disabled=true});}
const create=(tag,cls,value)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(value!==undefined)x.textContent=value;return x};
function makeImage(f,cls=""){if(!f.photo)return create("div","photo-placeholder "+cls,"사진 없음");const img=create("img",cls);img.src=f.photo;img.alt=f.title;img.loading="lazy";img.decoding="async";img.width=760;img.height=570;img.addEventListener("error",()=>{img.hidden=true;img.parentElement?.classList.add("photo-missing")},{once:true});return img}
const scoped=()=>shown.filter(f=>!areaIds||areaIds.has(f.id));
function sheet(expanded){document.body.dataset.sheet=expanded?"expanded":"collapsed";$("sheetToggle").setAttribute("aria-expanded",String(expanded));$("sheetToggle").textContent=expanded?"목록 접기":"목록 펼치기";}
function applyScope(){
 const active=new Set(scoped().map(f=>f.id));
 for(const c of cards.values())c.hidden=!active.has(c.dataset.id);
 document.querySelector(".empty")?.remove();
 if(!active.size&&!fixtures.length&&!PREVIEW){const e=create("div","empty empty-none");e.append(create("strong","","아직 올라온 공간이 없어요"),create("p","","첫 공간을 올리면 여기 지도에 보여요."));const go=create("a","btn primary","첫 공간 올리기");go.href="host.html";e.append(go);$("cards").append(e)}
 else if(!active.size){const e=create("div","empty");e.append(create("strong","",onlyFavorites&&!savedIds.size?"관심 공간이 아직 없어요.":locationMode?(locationCenter?"주변에 등록된 공간이 없어요.":"지도 위 목록에서 장소를 골라 주세요."):"조건에 맞는 공간이 없어요."),create("p","",onlyFavorites&&!savedIds.size?"마음에 드는 공간의 ♡를 누르면 여기에 모여요.":areaIds?"지도를 옮기거나 전체 지역으로 넓혀 보세요.":"지역이나 조건을 바꿔 보세요."));const b=create("button","btn outline",areaIds?"전체 지역 보기":"조건 초기화");b.onclick=areaIds?clearArea:reset;e.append(b);const explore=create("button","btn primary",onlyFavorites?"전체 공간 보기":"내 공간 등록하기");explore.type="button";explore.onclick=()=>onlyFavorites?setFavorites(false):$("register").click();e.append(explore);$("cards").append(e)}
 {const t=searchFallback&&active.size?(areaIds?searchNote:"찾는 조건과 맞는 공간이 없어 전체 공간을 보여 드려요."):"";
  for(const [id,where] of [["searchNote",()=>document.querySelector(".results-header")?.after(n)],["mapNote",()=>$("mapControls")?.querySelector(".tray-header")?.after(n)]]){let n=$(id);if(!n){n=create("div","search-note");n.id=id;if(id==="searchNote")n.setAttribute("role","status");const host=id==="searchNote"?document.querySelector(".results-header"):$("mapControls")?.querySelector(".tray-header");if(!host)continue;host.after(n)}
   n.replaceChildren();n.hidden=!t;if(t){n.append(create("span","",t));if(areaIds){const w=create("button","btn text","전체 보기");w.type="button";w.onclick=()=>{areaIds=null;applyScope();updateMapList();map.fit(true)};n.append(w)}}}}
 $("count").textContent=(searchFallback&&areaIds?"가까운 ":locationMode?"주변 ":areaIds?"이 지역 ":"")+active.size+"개 공간";
 $("areaClear").hidden=!areaIds;
}
function clearArea(){if(searchFallback&&areaIds){areaIds=null;applyScope();updateMapList();map.fit(true);return}if(locationMode){locationMode=false;locationCenter=null;query="";$("query").value="";$("queryClear").hidden=true;map.searchLocation("");areaIds=null;render();map.fit();return}areaIds=null;applyScope();select(selected,{keepGroup:true});}
function updateMapList(){
 let entries=groupIds.length?shown.filter(f=>groupIds.includes(f.id)):scoped();
 const active=groupIds.length>0;
 document.body.dataset.group=String(active);
 $("mapListLabel").textContent=(active?"같은 위치 ":"검색 결과 ")+entries.length+"개";
 const list=$("mapOffers");const focused=document.activeElement?.dataset.offer;
 const old=new Map([...list.children].map(b=>[b.dataset.offer,b]));
 const desired=new Set(entries.map(f=>f.id));for(const [id,b] of old)if(!desired.has(id))b.remove();
 for(const f of entries){let b=old.get(f.id);if(!b){b=create("button","");b.type="button";b.dataset.offer=f.id;const t=create("span","",Yogi.titleSpot(f)+(Yogi.located(f)?"":" · 지도 위치 없음")),pr=priceEl("span","",f.price);b.append(t,pr);list.append(b)}
 b.setAttribute("aria-pressed",String(selected===f.id));b.onclick=()=>{select(f.id,{keepGroup:active});if(Yogi.located(f))map.focus(f.id);else openDetail(f)};}
 $("mapList").hidden=!entries.length;
 if(active||document.body.dataset.sheet==="expanded"&&!selected)$("mapList").open=true;
 if(focused&&desired.has(focused)&&document.activeElement===document.body)old.get(focused)?.focus({preventScroll:true});
 {const none=!fixtures.length&&!PREVIEW,me=$("mapEmpty");if(none&&!me.dataset.none){me.dataset.none="1";const t=create("strong","","아직 올라온 공간이 없어요"),g=create("a","btn primary","첫 공간 올리기");g.href="host.html";me.replaceChildren(t,create("span","","첫 공간을 올리면 여기 지도에 보여요."),g)}else if(!none&&me.dataset.none){delete me.dataset.none;me.textContent="조건에 맞는 공간이 없어요. 조건을 줄이거나 지도를 옮겨 보세요."}}
 $("mapEmpty").hidden=entries.length!==0;
}
function select(id,{keepGroup=false}={}){
 if(id&&areaIds&&!areaIds.has(id)){areaIds=null;applyScope()}
 selected=shown.some(f=>f.id===id)?id:null;if(!keepGroup)groupIds=[];
 map.select(selected);for(const [k,c] of cards)c.dataset.selected=String(k===selected);
 for(const p of pins.values())p.setAttribute("aria-pressed",String(p.dataset.ids.split(",").includes(selected)));
 const f=shown.find(x=>x.id===selected);
 $("mapPreview").hidden=!f;$("resetSelection").hidden=!f&&!groupIds.length;
 $("mapInfo").textContent=f?(f.approximate?"대략적인 위치":"선택한 공간"):groupIds.length?groupIds.length+"개 공간 · 같은 위치":scoped().length?scoped().length+"개 공간":!fixtures.length&&!PREVIEW?"아직 올라온 공간이 없어요":locationMode?"주변에 등록된 공간이 없어요":"조건에 맞는 공간이 없어요.";
 if(f){sheet(true);if($("mapPreview").dataset.id!==f.id){const photo=create("div","preview-photo");const previewImage=makeImage(f);previewImage.loading="eager";photo.append(previewImage);const body=create("div","preview-body");body.append(create("p","type",(f.mine?"내 공간 · ":"")+Yogi.formLabel(f)+(Yogi.usesText(f)?" · "+Yogi.usesText(f):"")),create("h3","",Yogi.titleSpot(f)),priceEl("p","card-price",f.price),create("p","meta",Yogi.address(f)),create("p","meta",Yogi.schedule(f)));const actions=create("div","preview-actions");const b=create("button","btn primary",Yogi.located(f)?"공간 자세히 보기":"상세 보기 · 지도 위치 없음");b.type="button";b.onclick=()=>openDetail(f);actions.append(b);/* 12/20m: 고른 공간 카드 오른쪽 위 — 관심·공유(상세와 같은 아이콘) */const icons=create("div","yj-pv-icons");icons.append(favoriteButton(f,"favorite-toggle yj-pv-fav"),Yogi.shareButton(f,"yj-pv-share"));$("mapPreview").replaceChildren(photo,body,actions,icons);$("mapPreview").dataset.id=f.id;}const card=cards.get(f.id);if(document.body.dataset.view==="map"&&card&&matchMedia("(min-width:768px)").matches)card.scrollIntoView({block:"nearest",inline:"nearest"});}
 else {$("mapPreview").replaceChildren();delete $("mapPreview").dataset.id;}
 updateMapList();
}
function openGroup(ids){
 if(areaIds&&ids.some(id=>!areaIds.has(id))){areaIds=null;applyScope()}
 groupIds=ids.filter(id=>shown.some(f=>f.id===id));sheet(true);select(null,{keepGroup:true});$("mapList").open=true;
 [...$("mapOffers").children][0]?.focus({preventScroll:true});
}
$("resetSelection").onclick=()=>{sheet(false);select(null);$("mapList").open=false;const p=$("toggleMap");p.focus({preventScroll:true})};
$("sheetToggle").onclick=()=>{const expanded=document.body.dataset.sheet!=="expanded";sheet(expanded);if(!expanded){select(null);$("mapList").open=false}else updateMapList()};
$("areaSearch").onclick=()=>{if(!viewportIds)return;areaIds=new Set(viewportIds);groupIds=[];if(!areaIds.has(selected))selected=null;applyScope();select(selected);userMoved=false;$("areaSearch").disabled=true;};
$("areaClear").onclick=clearArea;
function openDetail(f){
 if(selected!==f.id)select(f.id);
 const sibs=siblingsOf(f);
 Yogi.detail(f.original,()=>savedIds.has(f.id),()=>toggleFavorite(f.id),()=>{
   if(Yogi.located(f)){select(f.id);map.focus(f.id)}
   else {
     $("query").value=query=f.address;$("queryClear").hidden=false;
     locationMode=true;locationCenter=null;areaIds=null;selected=null;
     render();map.searchLocation(query);
   }
 },{siblings:sibs.map(g=>g.original),openSibling(id){const g=fixtures.find(x=>x.id===id);if(g){select(g.id);openDetail(g)}}});
 detailUrl(f.id);
}
/* 1220w_C: 상세 = 고유 주소(map.html?space=ID). 열면 주소 바뀜, 닫거나 뒤로 가면 원래대로 */
function detailUrl(id){if(PREVIEW)return;try{const u=new URL(location.href);if(u.searchParams.get("space")===id)return;u.searchParams.set("space",id);const st={...(history.state&&typeof history.state==="object"?history.state:{}),yjDetail:id};if(history.state&&history.state.yjDetail)history.replaceState(st,"",u);else history.pushState(st,"",u)}catch{}}
$("detail").addEventListener("close",()=>{if(PREVIEW)return;try{if(history.state&&history.state.yjDetail){history.back();return}const u=new URL(location.href);if(u.searchParams.has("space")){u.searchParams.delete("space");history.replaceState(history.state,"",u)}}catch{}});
window.addEventListener("popstate",()=>{const d=$("detail");if(d.open&&!(history.state&&history.state.yjDetail))d.close()});
function createCard(f,i){
 const c=create("article","space-card");c.dataset.id=f.id;c.dataset.selected="false";
 const photo=create("div","card-photo"),img=makeImage(f);img.loading=i?"lazy":"eager";photo.append(img);
 const info=create("div","card-info"),top=create("div","card-top"),price=priceEl("p","card-price",f.price),kind=create("span","card-badge",(f.sample&&window.YogiData&&YogiData.enabled?"예시 · ":"")+Yogi.formLabel(f));
 photo.append(kind);top.append(price);
 const b=create("button","btn outline card-action");b.type="button";b.append(create("span","","공간 보기"));b.setAttribute("aria-label",f.title+" 공간 보기");b.addEventListener("click",()=>{if(document.body.dataset.view==="map"){select(f.id);if(Yogi.located(f))map.focus(f.id);else openDetail(f)}else openDetail(f)});
 const title=create("h2","card-title",f.title);if(Yogi.spot(f))title.append(" ",create("span","yj-spot",Yogi.spot(f)));
 if(f.photoPending)photo.append(create("span","yj-pending","사진 준비 중"));
 info.append(top,title,create("p","meta",Yogi.address(f)),create("p","purpose",(Yogi.usesText(f)||Yogi.formLabel(f))+" · "+Yogi.schedule(f)));
 const sibs=PREVIEW?[]:siblingsOf(f);if(sibs.length){const sl=create("button","yj-sib-link","이 건물 다른 공간 "+sibs.length+"곳 ›");sl.type="button";sl.onclick=e=>{e.stopPropagation();openBuilding([f,...siblingsOf(f)])};info.append(sl)}
 info.append(b);c.append(photo,info,favoriteButton(f),Yogi.shareButton(f,"card-share"));/* 12/20m: 지도 목록에서 고른 카드 오른쪽 위 — 공유(상세와 같은 동작) */return c;
}
function syncPins(){
 if($("mapPanel").hidden)return;
 map.update(shown.filter(Yogi.located).map(f=>({id:f.id,title:f.title,price:f.price,coords:demoLocations[f.id],approx:f.approximate===true,allowListingParcel:f.mine===true&&f.approximate!==true})),selected,{refit:!locationMode});
 const groups=new Map();for(const f of shown){if(f.mine||!demoLocations[f.id])continue;/* 12/20m: 미리보기(등록 중 초안)는 위치가 없을 수 있음 */const key=demoLocations[f.id].join(",");if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f)}
 for(const [key,rs] of groups){let b=pins.get(key);if(!b){b=create("button","pin");b.type="button";pins.set(key,b);$("mapCanvas").append(b)}
 const f=rs[0];b.dataset.ids=rs.map(x=>x.id).join(",");b.style.left=f.id==="e"?"27%":f.xy[0]+"%";b.style.top=f.id==="e"?"24%":f.xy[1]+"%";
 b.textContent=rs.length>1?formatGroup(rs):pinPrice(f.price);b.setAttribute("aria-label",rs.length>1?"같은 건물 "+rs.length+"곳 "+formatGroup(rs):f.title+" "+pinPrice(f.price));
 b.onclick=()=>rs.length>1?onPinGroup(rs.map(x=>x.id)):select(f.id);b.hidden=false;b.setAttribute("aria-pressed",String(rs.some(x=>x.id===selected)))}
 for(const [k,p] of pins)p.hidden=!groups.has(k);

 groupIds=groupIds.filter(id=>shown.some(f=>f.id===id));select(selected,{keepGroup:true});
}
function render(){const q=query.trim().toLowerCase();shown=fixtures.filter(f=>(!onlyFavorites||savedIds.has(f.id))&&Yogi.inFilter(f,type)&&(purpose==="전체"||Yogi.uses(f).includes(purpose))&&(period==="all"||f.units.includes(period))&&(timeFilter==="all"||availability[f.id]===timeFilter||availability[f.id]==="always")&&(locationMode||searchFallback?true:(!q||Yogi.matches(f,q))));if(locationMode&&areaIds===null)areaIds=new Set(shown.filter(f=>near(demoLocations[f.id],locationCenter)).map(f=>f.id));const ids=new Set(shown.map(f=>f.id));if(!ids.has(selected))selected=null;applyScope();$("clear").hidden=!(q||type!=="전체 형태"||purpose!=="전체"||period!=="all"||timeFilter!=="all");syncPins();if($("mapPanel").hidden)select(selected);}
/* 1220w: 입력 중에는 목록을 거르지 않음(자동완성만) — Enter·검색·제안 선택 때만 적용 */
function schedule(){$("queryClear").hidden=!$("query").value;clearTimeout(timer);timer=setTimeout(suggest,compose?60:120);
 if(!$("query").value.trim()&&query.trim()&&!compose){clearTimeout(timer);hideSuggest();clearFallback();areaIds=null;locationMode=false;locationCenter=null;query="";map.searchLocation("");render()}}
let sugIdx=-1;
function hideSuggest(){const s=$("querySuggest");if(s){s.hidden=true;s.replaceChildren()}sugIdx=-1;$("query").setAttribute("aria-expanded","false");$("query").removeAttribute("aria-activedescendant")}
function suggest(){
 const raw=$("query").value,q=raw.trim().toLowerCase(),box=$("querySuggest");if(!box)return;
 if(!q||document.activeElement!==$("query")){hideSuggest();return}
 const items=[];
 const regions=[...new Set(fixtures.map(f=>f.address))].filter(a=>a.toLowerCase().includes(q)).slice(0,3);
 for(const a of regions)items.push({kind:"area",label:a,sub:fixtures.filter(f=>f.address===a).length+"개 공간",run(){applyQuery(a)}});
 for(const f of fixtures.filter(f=>Yogi.matches(f,q)).slice(0,5))items.push({kind:"space",label:Yogi.titleSpot(f),sub:f.address+" · "+formatPrice(f.price),run(){applyQuery("");select(f.id);if(Yogi.located(f)&&document.body.dataset.view==="map")map.focus(f.id);else openDetail(f)}});
 items.push({kind:"place",label:"‘"+raw.trim()+"’ 지도에서 찾기",sub:"주소·동네·역·건물 이름으로 이동",run(){goPlace(raw.trim())}});
 box.replaceChildren(...items.map((it,i)=>{const li=create("li","sug-"+it.kind);li.id="sug"+i;li.setAttribute("role","option");li.append(create("b","",it.label),create("small","",it.sub));li.addEventListener("pointerdown",e=>{e.preventDefault()});li.addEventListener("click",()=>{hideSuggest();it.run()});li._run=it.run;return li}));
 box.hidden=false;sugIdx=-1;$("query").setAttribute("aria-expanded","true");
}
function moveSug(d){const box=$("querySuggest");if(!box||box.hidden)return false;const n=box.children.length;if(!n)return false;sugIdx=(sugIdx+d+n+1)%(n+1)-1;[...box.children].forEach((li,i)=>li.setAttribute("aria-selected",String(i===sugIdx)));if(sugIdx>=0)$("query").setAttribute("aria-activedescendant","sug"+sugIdx);else $("query").removeAttribute("aria-activedescendant");return true}
function applyQuery(v){clearTimeout(timer);hideSuggest();clearFallback();setTimeout(logSearch,0);$("query").value=v;$("queryClear").hidden=!v;areaIds=null;locationMode=false;locationCenter=null;query=v;map.searchLocation("");render()}
function goPlace(v){clearTimeout(timer);hideSuggest();clearFallback();setTimeout(logSearch,0);$("query").value=v;$("queryClear").hidden=!v;areaIds=null;query=v;locationMode=true;locationCenter=null;render();if(document.body.dataset.view!=="map")setView("map");map.searchLocation(v)}
function setType(t,keepOpen){setTimeout(logSearch,0);areaIds=null;if(!compose){clearTimeout(timer);}type=Yogi.filterForm(t);syncTypes();$("types").open=!!keepOpen;render()}
/* 12/20m 형태 필터 2단: 큰 분류 칩 → 누르면 세부 칩 펼침(큰 분류만 골라도 그 안 전체) */
function syncTypes(){const g=type==="전체 형태"?"":Yogi.GROUP_NAMES.includes(type)?type:Yogi.groupOf(type);$("typesLabel").textContent=type;for(const b of $("typeOptions").querySelectorAll("button[data-type]"))b.setAttribute("aria-pressed",String(b.dataset.type===type));for(const b of $("typeOptions").querySelectorAll("button[data-group]")){b.classList.toggle("yj-type-on",b.dataset.group===g);if(b.hasAttribute("aria-expanded"))b.setAttribute("aria-expanded",String(b.dataset.group===g))}for(const d of $("typeOptions").querySelectorAll(".yj-type-sub"))d.hidden=d.dataset.groupOf!==g}
function buildTypes(){const box=$("typeOptions"),row=create("div","yj-type-groups"),focusSum=()=>$("types").querySelector("summary").focus();box.classList.add("yj-types2");
 const all=create("button","","전체 형태");all.type="button";all.dataset.type="전체 형태";all.onclick=()=>{setType("전체 형태");focusSum()};row.append(all);const subs=[];
 for(const g of Yogi.FORM_GROUPS){const b=create("button","yj-type-g");b.type="button";b.dataset.type=g.name;b.dataset.group=g.name;b.innerHTML=Yogi.formIconSvg(g.icon,18);b.append(create("span","",g.name));
  if(g.forms.length>1){b.setAttribute("aria-expanded","false");b.onclick=()=>{setType(g.name,true);box.querySelector('.yj-type-sub[data-group-of="'+g.name+'"] button')?.focus({preventScroll:true})};
   const sub=create("div","yj-type-sub");sub.dataset.groupOf=g.name;sub.hidden=true;sub.setAttribute("role","group");sub.setAttribute("aria-label",g.name+" 자세히");sub.append(create("span","yj-type-cap",g.name+" 중에서"));
   for(const v of g.forms){const d=create("button","",v);d.type="button";d.dataset.type=v;d.onclick=()=>{setType(v);focusSum()};sub.append(d)}subs.push(sub)}
  else b.onclick=()=>{setType(g.forms[0]);focusSum()};row.append(b)}
 box.replaceChildren(row,...subs);syncTypes()}
function reset(){clearFallback();onlyFavorites=false;$("favoritesOnly").setAttribute("aria-pressed","false");locationMode=false;locationCenter=null;areaIds=null;groupIds=[];timeFilter="all";$("timeFilter").value="all";clearTimeout(timer);type="전체 형태";purpose="전체";period="all";for(const b of document.querySelectorAll("[data-period]"))b.setAttribute("aria-pressed",String(b.dataset.period==="all"));periodLabel();query="";$("query").value="";$("queryClear").hidden=true;setType(type);for(const b of document.querySelectorAll("[data-purpose]"))b.setAttribute("aria-pressed",String(b.dataset.purpose===purpose));render();map.searchLocation("");map.fit()}
for(const [i,f] of fixtures.entries()){const c=createCard(f,i);cards.set(f.id,c);$("cards").append(c)}
buildTypes();
$("query").addEventListener("compositionstart",()=>{compose=true;clearTimeout(timer)});
$("query").addEventListener("compositionend",()=>{compose=false;schedule()});
$("query").addEventListener("input",schedule);
{const qi=$("query"),sb=document.createElement("ul");sb.id="querySuggest";sb.className="query-suggest";sb.setAttribute("role","listbox");sb.setAttribute("aria-label","검색어 제안");sb.hidden=true;qi.closest(".search-field").append(sb);
 qi.setAttribute("role","combobox");qi.setAttribute("aria-autocomplete","list");qi.setAttribute("aria-controls","querySuggest");qi.setAttribute("aria-expanded","false");
 qi.addEventListener("keydown",e=>{if(compose||e.isComposing)return;if(e.key==="ArrowDown"){if(moveSug(1))e.preventDefault()}else if(e.key==="ArrowUp"){if(moveSug(-1))e.preventDefault()}else if(e.key==="Escape"){hideSuggest()}else if(e.key==="Enter"&&sugIdx>=0){e.preventDefault();const li=$("querySuggest").children[sugIdx];hideSuggest();li&&li._run&&li._run()}});
 qi.addEventListener("focus",()=>{if(qi.value.trim())suggest()});qi.addEventListener("blur",()=>setTimeout(hideSuggest,120));}
$("queryClear").onclick=()=>{clearTimeout(timer);compose=false;clearFallback();locationMode=false;locationCenter=null;areaIds=null;query="";$("query").value="";$("queryClear").hidden=true;render();map.searchLocation("");map.fit();$("query").focus()};
$("favoritesOnly").onclick=()=>setFavorites(!onlyFavorites);
$("favoriteUndo").onclick=()=>{const id=undoId;undoId=null;if(id&&!savedIds.has(id))toggleFavorite(id,{undo:true});};
/* R56: 새 검색은 이전 장소 검색이 남긴 지역 범위를 지우고 전체 공간에서 먼저 찾음 — 맞는 공간이 없을 때만 장소(주소) 검색 */
function submitSearch(){clearTimeout(timer);hideSuggest();clearFallback();setTimeout(logSearch,0);const wasPlace=locationMode||document.body.dataset.placeOpen==="true";areaIds=null;groupIds=[];locationMode=false;locationCenter=null;query=$("query").value;render();
 if(query.trim()&&!shown.length){
  /* R57: 지역어가 있으면 → 그 지역의 다른 공간 → 없으면 가까운 공간. 지역어가 없으면 예전처럼 주소·장소 검색 */
  const parts=Yogi.searchParts(query);
  /* R57: 동·읍·면만 쓴 경우('신정동', '물금읍')는 r56처럼 장소 검색으로 넘겨 지도를 그 위치로 옮김 */
  const dongOnly=parts.region.length>0&&!parts.other.length&&parts.region.every(r=>r.hit.kind==='dong');
  if(parts.region.length&&!dongOnly){searchFallback=true;render();const pool=shown.slice();const same=pool.filter(f=>Yogi.matchParts(f,parts,{regionOnly:true}));
   if(same.length&&parts.other.length){areaIds=new Set(same.map(f=>f.id));searchNote="찾는 형태는 이 지역에 아직 없어요. 이 지역의 다른 공간을 보여 드려요."}
   else{const cs=Yogi.regionCenters(query);let ids=null;if(cs.length&&pool.length){ids=new Set();for(const c of cs)for(const id of nearestIds(c,pool))ids.add(id)}areaIds=ids;searchNote="이 근처엔 아직 올라온 공간이 없어요. 가까운 공간을 보여 드려요."}
   render();map.searchLocation("");map.fit(true);return}
  locationMode=true;render();if(document.body.dataset.view!=="map")setView("map");map.searchLocation(query)}else{map.searchLocation("");if(wasPlace&&shown.length)map.fit()}}
$("filters").onsubmit=e=>{e.preventDefault();if(!compose)submitSearch()};
document.querySelectorAll("[data-purpose]").forEach(b=>b.onclick=()=>{setTimeout(logSearch,0);if(!compose){clearTimeout(timer);}areaIds=null;purpose=b.dataset.purpose;document.querySelectorAll("[data-purpose]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));render()});
/* 기간 필터: 해당 단위 요금이 있는 공간만 */
const PERIOD_KR={all:"기간",hour:"시간",day:"하루",month:"월",year:"1년"};
function periodLabel(){const l=$("periodLabel");if(l)l.textContent=period==="all"?"기간":"기간 · "+PERIOD_KR[period];$("periodDrop")?.classList.toggle("on",period!=="all")}
document.querySelectorAll("[data-period]").forEach(b=>b.onclick=()=>{setTimeout(logSearch,0);if(!compose){clearTimeout(timer);}areaIds=null;period=b.dataset.period;document.querySelectorAll("[data-period]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));periodLabel();if($("periodDrop"))$("periodDrop").open=false;render()});
document.addEventListener("pointerdown",e=>{const d=$("periodDrop");if(d&&d.open&&!d.contains(e.target))d.open=false});
$("types").addEventListener("toggle",()=>{$("types").querySelector("summary").setAttribute("aria-expanded",String($("types").open));});$("types").querySelector("summary").setAttribute("aria-controls","typeOptions");$("types").querySelector("summary").setAttribute("aria-expanded","false");
document.addEventListener("pointerdown",e=>{if(!$("types").contains(e.target))$("types").open=false});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$("types").open){$("types").open=false;$("types").querySelector("summary").focus()}});
$("clear").onclick=reset;
$("timeFilter").onchange=()=>{areaIds=null;timeFilter=$("timeFilter").value;render()};
function setView(next){const p=$("mapPanel");if(document.body.dataset.view===next&&p.dataset.opened===next)return;p.dataset.opened=next;try{const u=new URL(location.href);if(u.searchParams.get("view")!==next&&!PREVIEW){u.searchParams.set("view",next);history.replaceState(history.state,"",u)}}catch{}
 document.body.dataset.view=next;for(const [id,c] of cards){const b=c.querySelector(".card-action");b.firstElementChild.textContent=next==="map"&&Yogi.located(fixtures.find(f=>f.id===id))?"지도에서 보기":"공간 보기";b.setAttribute("aria-label",fixtures.find(f=>f.id===id).title+" "+b.firstElementChild.textContent)}p.hidden=next==="list";$("toggleMap").setAttribute("aria-pressed",String(next==="map"));$("showList").setAttribute("aria-pressed",String(next==="list"));
 if(p.hidden){map.close();$("showList").focus({preventScroll:true})}
 else{syncPins();map.open();if(selected)map.focus(selected);if(matchMedia("(max-width:767px)").matches)window.scrollTo(0,0)}
}
$("toggleMap").onclick=()=>setView("map");function returnHome(register=false){sessionStorage.setItem("yogi-r16-return",JSON.stringify({type,purpose,period,timeFilter,query:$("query").value,areaIds:locationMode&&!locationCenter?null:areaIds&&[...areaIds],locationCenter,onlyFavorites}));location.href="host.html";}
$("showList").onclick=()=>setView("list");
/* 1220w_C: 지도 연결 실패 → 빈 화면 대신 목록 + 안내 */
document.addEventListener("yj-map-fail",()=>{if(PREVIEW||document.body.dataset.view!=="map")return;setView("list");let n=$("mapFailNote");if(!n){n=create("div","yj-mapfail");n.id="mapFailNote";n.setAttribute("role","status");n.append(create("span","","지도를 불러오지 못해 목록으로 보여 드려요"));const b=create("button","btn text","다시 시도");b.type="button";b.onclick=()=>{n.hidden=true;setView("map")};n.append(b);document.querySelector(".results-layout").before(n)}n.hidden=false});
document.addEventListener("yj-map-live",()=>{const n=$("mapFailNote");if(n)n.hidden=true});document.querySelector("a.brand").onclick=e=>{e.preventDefault();location.href="index.html"};document.addEventListener("click",e=>{if(e.target.closest("#register")){e.preventDefault();e.stopImmediatePropagation();returnHome(true)}},true);
$("mapFilterToggle").onclick=()=>{const b=$("mapFilterToggle"),next=b.getAttribute("aria-expanded")!=="true";b.setAttribute("aria-expanded",String(next));document.body.dataset.filterOpen=String(next);if(!next)$("types").open=false};

$("closeDetail").onclick=()=>$("detail").close();
// Another tab saved, edited or deleted own spaces, or changed favorites: rebuild only what changed.
function refreshOwn(){
 if(PREVIEW)return;
 const own=Yogi.listings().filter(f=>!f.closed).map(toFixture),others=[...serverSpaces(),...window.YogiSpaces].map(toFixture),next=[...own,...others],ids=new Set(next.map(f=>f.id));
 for(const [id,c] of cards)if(!ids.has(id)){c.remove();cards.delete(id);delete availability[id];delete demoLocations[id]}
 fixtures=next;
 for(const f of own){availability[f.id]=Yogi.times[f.time];demoLocations[f.id]=f.coords;const c=createCard(f,1),old=cards.get(f.id);if(old)old.replaceWith(c);cards.set(f.id,c)}
 $("cards").prepend(...own.map(f=>cards.get(f.id)));
 /* 12/20s 서버 공간: 새로 온 것만 카드 만들고, 바뀐 건 다시 그림 */
 for(const f of others){availability[f.id]=Yogi.times[f.time];demoLocations[f.id]=f.coords;const old=cards.get(f.id);if(old&&!f.server)continue;const c=createCard(f,1);if(old)old.replaceWith(c);else $("cards").append(c);cards.set(f.id,c)}
 if(serverSpaces().length)$("cards").append(...next.map(f=>cards.get(f.id)).filter(Boolean));/* 순서: 내 공간 → 실제(서버) 공간 → 예시 */
 if(pendingSpace){const g=fixtures.find(x=>x.id===pendingSpace);if(g){pendingSpace=null;setTimeout(()=>openDetail(g),0)}}
 if(requestedSpace&&!fixtures.some(x=>x.id===requestedSpace)){const old=document.querySelector('.cards .empty');if(old)old.remove();const e=create('div','empty empty-none');e.append(create('strong','','지금은 이용할 수 없는 공간이에요'),create('p','','공간이 숨겨졌거나 거래가 끝났을 수 있어요.'));const w=create('a','btn primary','구해요에 남기기');w.href='board.html';const other=create('a','btn outline','다른 공간 보기');other.href='map.html';e.append(w,other);$('cards').append(e)}
 if(areaIds)areaIds=new Set([...areaIds].filter(id=>ids.has(id)));
 $("mapPreview").dataset.id="";
}
Yogi.onChange(({listings,favorites})=>{
 if(listings)refreshOwn();
 if(favorites){try{const stored=JSON.parse(localStorage.getItem(favoriteKey)||"[]");savedIds=new Set(Array.isArray(stored)?stored.filter(id=>typeof id==="string"):[])}catch{}for(const b of document.querySelectorAll("[data-favorite]"))updateFavorite(b)}
 const d=$("detail");if(d.open&&d.dataset.id&&!fixtures.some(f=>f.id===d.dataset.id))d.close();
 render();
});
$("query").value=query;$("queryClear").hidden=!query;$("favoritesOnly").setAttribute("aria-pressed",String(onlyFavorites));$("timeFilter").value=timeFilter;$("typesLabel").textContent=type;
syncTypes();
for(const b of document.querySelectorAll("[data-purpose]"))b.setAttribute("aria-pressed",String(b.dataset.purpose===purpose));
for(const b of document.querySelectorAll("[data-period]"))b.setAttribute("aria-pressed",String(b.dataset.period===period));
periodLabel();render();
const initialSpace=fixtures.find(f=>f.id===selected);
if(initialSpace&&Yogi.located(initialSpace)){map.focus(initialSpace.id)}else if(initialSpace){
 $("query").value=query=initialSpace.address;$("queryClear").hidden=false;selected=null;
 locationMode=true;locationCenter=null;areaIds=null;render();map.searchLocation(query);
}else if(query.trim()&&!shown.length&&!areaIds){locationMode=true;render();map.searchLocation(query);}

// R13: explore.html merged here — ?space=ID opens that detail, ?saved=1 shows favorites only.
{const q=new URLSearchParams(location.search);if(q.get("saved")==="1"&&!onlyFavorites)$('favoritesOnly').click();let want=q.get('space');if(want&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(want))want='sv-'+want;const f=want&&fixtures.find(x=>x.id===want);if(f)openDetail(f);else if(want&&/^sv-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(want)){requestedSpace=want;pendingSpace=want;window.YogiData?.ready?.then(()=>setTimeout(()=>{if(!fixtures.some(x=>x.id===want)){const old=document.querySelector('.cards .empty');if(old)old.remove();const e=create('div','empty empty-none');e.append(create('strong','','지금은 이용할 수 없는 공간이에요'),create('p','','공간이 숨겨졌거나 거래가 끝났을 수 있어요.'));const w=create('a','btn primary','구해요에 남기기');w.href='board.html';const other=create('a','btn outline','다른 공간 보기');other.href='map.html';e.append(w,other);$('cards').append(e);if(matchMedia('(max-width:820px)').matches&&!document.getElementById('yjMissing')){const m=e.cloneNode(true);m.id='yjMissing';m.style.cssText='position:relative;z-index:50;margin:12px;padding:16px;border-radius:14px;background:#fff;color:#292924;border:1px solid #d9d0c4';(document.querySelector('main')||document.body).prepend(m)}}},0));} }
if(PREVIEW){
 /* 등록 화면이 고칠 때마다 불러 실제 카드·상세를 다시 그림 */
 window.YogiPreviewUpdate=d=>{window.YogiPreviewSpaces=d?[d]:[];for(const c of cards.values())c.remove();cards.clear();fixtures=(d?[d]:[]).map(toFixture);for(const g of fixtures){availability[g.id]=Yogi.times[g.time];demoLocations[g.id]=g.coords;const c=createCard(g,0);cards.set(g.id,c);$("cards").append(c)}render();const dd=$("detail");if(dd.open&&fixtures[0])openDetail(fixtures[0])};
 window.YogiPreviewDetail=open=>{const dd=$("detail");if(!open){if(dd.open)dd.close();return}if(fixtures[0])openDetail(fixtures[0])};
 window.YogiPreviewPin=()=>fixtures[0]?pinPrice(fixtures[0].price):"";
}
})();
