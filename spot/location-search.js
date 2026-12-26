/* Shared address lookup; only request on user search.
   R14: Naver Maps geocoder first (same Client ID as the map, Geocoding API enabled 12/19, free 3M/month on the 대표 계정).
   Kakao is kept only as an optional fallback when map-config.json with a Kakao key exists. */
(() => {
"use strict";
let loading;
const clean=q=>String(q||"").trim().replace(/(\d)\s*번지$/,"$1");
function load(){
 if(window.kakao?.maps?.services?.Geocoder)return Promise.resolve(window.kakao.maps);
 if(loading)return loading;
 loading=new Promise(async(resolve,reject)=>{
  let script,done=false;
  const finish=(err,maps)=>{if(done)return;done=true;clearTimeout(timer);if(err){script?.remove();reject(err)}else resolve(maps)};
  const timer=setTimeout(()=>finish(Error("지도 검색 연결 지연")),8500);
  try{
   const response=await fetch("map-config.json");
   if(!response.ok)throw Error("설정 없음");
   const {appKey}=await response.json();
   if(!/^[a-zA-Z0-9]{32}$/.test(appKey))throw Error("설정 오류");
   if(done)return;
   script=document.createElement("script");script.async=true;
   script.src="https://dapi.kakao.com/v2/maps/sdk.js?"+new URLSearchParams({appkey:appKey,autoload:"false",libraries:"services"});
   script.onerror=()=>finish(Error("지도 검색 연결 실패"));
   script.onload=()=>{try{window.kakao.maps.load(()=>{const sdk=window.kakao.maps;finish(sdk?.services?.Geocoder?null:Error("주소 검색 미지원"),sdk)})}catch(e){finish(e)}};
   document.head.append(script);
  }catch(e){finish(e)}
 }).catch(e=>{loading=null;throw e});return loading;
}
function invoke(maps,method,query){
 return new Promise((resolve,reject)=>{
  let done=false;const timer=setTimeout(()=>finish(Error("검색 응답 지연")),7000);
  function finish(err,value){if(done)return;done=true;clearTimeout(timer);err?reject(err):resolve(value)}
  try{
   const service=method==="addressSearch"?new maps.services.Geocoder():new maps.services.Places();
   service[method](clean(query),(rows,status)=>{const S=maps.services.Status;if(status===S.OK)finish(null,rows);else if(status===S.ZERO_RESULT)finish(null,[]);else finish(Error("검색 응답 실패"))});
  }catch(e){finish(e)}
 })
}
const valid=p=>p.name&&p.coords.every(Number.isFinite)&&p.coords[0]>=33&&p.coords[0]<=39&&p.coords[1]>=124&&p.coords[1]<=132;
let naverLoading;
function loadNaver(){
 if(window.naver?.maps?.Service?.geocode)return Promise.resolve(window.naver.maps);
 if(naverLoading)return naverLoading;
 naverLoading=new Promise(async(resolve,reject)=>{
  try{
   const r=await fetch("naver-map-config.json",{cache:"no-store"});if(!r.ok)throw Error("설정 없음");
   const {clientId}=await r.json();if(!/^[a-z0-9]{6,20}$/i.test(clientId||""))throw Error("설정 오류");
   const wait=Date.now()+8500;const ready=()=>window.naver?.maps?.Service?.geocode;
   if(!window.naver?.maps){const s=document.createElement("script");s.async=true;s.src="https://oapi.map.naver.com/openapi/v3/maps.js?"+new URLSearchParams({ncpKeyId:clientId,submodules:"geocoder"});s.onerror=()=>reject(Error("주소 검색 연결 실패"));document.head.append(s);}
   (function poll(){if(ready())resolve(window.naver.maps);else if(Date.now()>wait)reject(Error("주소 검색 연결 지연"));else setTimeout(poll,120)})();
  }catch(e){reject(e)}
 }).catch(e=>{naverLoading=null;throw e});return naverLoading;
}
async function naverAddress(query){
 const nm=await loadNaver();
 const res=await new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error("검색 응답 지연")),7000);
  nm.Service.geocode({query:clean(query)},(status,response)=>{clearTimeout(t);if(status===nm.Service.Status.OK)resolve(response?.v2?.addresses||[]);else if(status===nm.Service.Status.ERROR)reject(Error("검색 응답 실패"));else resolve([])})});
 return res.flatMap(p=>{const road=p.roadAddress,jibun=p.jibunAddress,zone=(p.addressElements||[]).find(e=>(e.types||[]).includes("POSTAL_CODE"))?.longName||null;
  return [...new Set([jibun,road].filter(Boolean))].map(name=>({name,address:name,category:name===road?"도로명":"지번",coords:[Number(p.y),Number(p.x)],zonecode:zone,source:"naver-geocoder"}));}).filter(valid);
}
async function address(query,maps){
 try{return await naverAddress(query)}catch(e){if(!maps)throw e}  /* R56: 없는 map-config.json 요청 제거 — 카카오 지도 객체를 받은 경우에만 카카오로 다시 찾기 */
 maps=maps||await load();
 const rows=await invoke(maps,"addressSearch",query);
 return rows.flatMap(p=>{
  let addr=p.address?.address_name||p.address_name,road=p.road_address?.address_name;
  return [...new Set([addr,road].filter(Boolean))].map(name=>({name,address:name,category:name===road?"도로명":"지번",coords:[Number(p.y),Number(p.x)],zonecode:p.road_address?.zone_no||null,source:"kakao-geocoder"}));
 }).filter(valid);
}
/* 1220w: 주소 결과 정렬 — 지도 중심에서 가까운 순. (R57: 울산·부산·경남 우선 제거 — 전국 같은 기준)
   같은 이름이 여러 지역에 있으면(신정동: 울산 남구·서울 양천구) 자동 이동하지 않고 목록을 먼저 보여 줌(ambiguous 표시). */
const HOME=[36.35,127.85]; /* R57: 지도 중심이 없으면 국토 중심 기준 */
const km=(a,b)=>{const r=Math.PI/180,dl=(b[0]-a[0])*r,dg=(b[1]-a[1])*r,x=Math.sin(dl/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(dg/2)**2;return 12742*Math.asin(Math.sqrt(x))};
const regionOf=n=>String(n||"").split(/\s+/).slice(0,2).join(" ");
function rank(rows,center){const c=Array.isArray(center)&&center.every(Number.isFinite)?center:HOME;
 rows.forEach(p=>{p.distanceKm=Math.round(km(c,p.coords)*10)/10});
 rows.sort((x,y)=>x.distanceKm-y.distanceKm);
 const regions=new Set(rows.map(p=>regionOf(p.address)));rows.ambiguous=regions.size>1&&rows.some(p=>km(p.coords,rows[0].coords)>5);return rows}
/* 역·터미널·학교·관공서처럼 주소가 아닌 이름(주소 검색 0건)용 무료 대안: 자주 찾는 곳 목록(좌표는 대략, 건물 입구 기준 아님) */
const LANDMARKS=[
 ["울산역(KTX)","울산 울주군 삼남읍 신화리",35.5516,129.1385],["태화강역","울산 남구 삼산동",35.5390,129.3532],["울산시외버스터미널","울산 남구 삼산동",35.5389,129.3425],["울산고속버스터미널","울산 남구 삼산동",35.5385,129.3406],
 ["울산시청","울산 남구 신정동",35.5394,129.3114],["울산대학교","울산 남구 무거동",35.5440,129.2563],["울산대공원","울산 남구 옥동",35.5327,129.2970],["태화강 국가정원","울산 중구 태화동",35.5486,129.2970],
 ["롯데백화점 울산점","울산 남구 삼산동",35.5385,129.3388],["현대백화점 울산점","울산 남구 삼산동",35.5378,129.3360],["울산공항","울산 북구 송정동",35.5935,129.3518],["UNIST","울산 울주군 언양읍",35.5729,129.1903],
 ["성남동 젊음의거리","울산 중구 성남동",35.5553,129.3220],["혁신도시(우정동)","울산 중구 우정동",35.5560,129.3080],["언양터미널","울산 울주군 언양읍",35.5641,129.1229],["방어진항","울산 동구 방어동",35.4880,129.4290],
 ["부산역","부산 동구 초량동",35.1151,129.0420],["서면역","부산 부산진구 부전동",35.1578,129.0592],["해운대역","부산 해운대구 우동",35.1636,129.1588],["부산종합버스터미널(노포)","부산 금정구 노포동",35.2834,129.0952],
 ["사상터미널","부산 사상구 괘법동",35.1647,128.9802],["광안리해수욕장","부산 수영구 광안동",35.1532,129.1186],["센텀시티","부산 해운대구 우동",35.1692,129.1310],["부산대학교","부산 금정구 장전동",35.2335,129.0790],
 ["김해국제공항","부산 강서구 대저동",35.1731,128.9466],["양산역","경남 양산시 중부동",35.3380,129.0270],["물금역","경남 양산시 물금읍",35.3070,129.0080],["창원중앙역","경남 창원시 의창구",35.2420,128.6960]
].map(([name,address,lat,lng])=>({name,address,category:"주요 장소",coords:[lat,lng],source:"yogi-landmark"}));
const norm=s=>String(s||"").replace(/\s+/g,"").replace(/\(.*?\)/g,"").toLowerCase();
function landmarks(q){const n=norm(q);if(n.length<2)return [];return LANDMARKS.filter(p=>{const m=norm(p.name);return m.includes(n)||n.includes(m)})}
async function places(query,maps,opts){
 const center=opts&&opts.center;
 let a=await address(query,maps).catch(()=>[]);
 /* 지역 없이 동네·도로 이름만 쓴 경우 0건이면, 지금 지도 중심에서 가까운 시·군·구 두 곳을 붙여 한 번 더(무료 지오코더).
    R57: 예전엔 울산·부산·경남을 고정으로 붙였음 → 전국 어디서든 같은 기준 */
 if(!a.length&&!/^(울산|부산|경남|경상남도|서울|경기|대구|인천|광주|대전|세종|강원|충|전|경북|경상북도|제주)/.test(clean(query))){
  const K=window.YogiKR,c=Array.isArray(center)&&center.every(Number.isFinite)?center:null;
  const pre=K&&c?K.list().map(x=>({l:x.label,d:km(c,[x.lat,x.lng])})).sort((x,y)=>x.d-y.d).slice(0,2).map(x=>x.l+" "):[];
  if(pre.length){const more=await Promise.all(pre.map(r=>address(r+query,maps).catch(()=>[])));a=more.flat()}}
 if(a.length){const seen=new Set();a=a.filter(p=>{const k=p.name;if(seen.has(k))return false;seen.add(k);return true});return rank(a,center)}
 const lm=landmarks(query);if(lm.length)return rank(lm,center);
 if(!maps)return [];
 const rows=await invoke(maps,"keywordSearch",query);
 return rows.map(p=>({name:p.place_name,address:p.road_address_name||p.address_name,category:p.category_group_name||"장소",coords:[Number(p.y),Number(p.x)],source:"kakao-place"})).filter(valid);
}
window.YogiLocationSearch={address,places,clean,load,landmarks,rank};
})();
