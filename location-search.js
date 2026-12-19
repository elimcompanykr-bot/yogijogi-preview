/* Shared official Kakao address and keyword lookup; only request on user search. */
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
async function address(query,maps){
 maps=maps||await load();
 const rows=await invoke(maps,"addressSearch",query);
 return rows.flatMap(p=>{
  let addr=p.address?.address_name||p.address_name,road=p.road_address?.address_name;
  return [...new Set([addr,road].filter(Boolean))].map(name=>({name,address:name,category:name===road?"도로명":"지번",coords:[Number(p.y),Number(p.x)],zonecode:p.road_address?.zone_no||null,source:"kakao-geocoder"}));
 }).filter(valid);
}
async function places(query,maps){
 maps=maps||await load();
 const a=await address(query,maps).catch(()=>[]);
 if(a.length)return a;
 const rows=await invoke(maps,"keywordSearch",query);
 return rows.map(p=>({name:p.place_name,address:p.road_address_name||p.address_name,category:p.category_group_name||"장소",coords:[Number(p.y),Number(p.x)],source:"kakao-place"})).filter(valid);
}
window.YogiLocationSearch={address,places,clean,load};
})();
