/* generated from offer.mjs; do not edit */
window.YogiOffer=(()=>{
// YOGIJOGI domain contract R1. Test data only. No network, auth or persistence.
const TYPES = ['나대지','상가','주택','사무실','공장·창고','기타 공간'];
const UNITS = ['hour','day','month'];
const UNIT_KR = {hour:'시간',day:'일',month:'월'};
function validatePrice(price) {
  if (!price || !UNITS.includes(price.unit)) return false;
  if (price.mode==='paid') return Number.isSafeInteger(price.amount) && price.amount > 0;
  if (price.mode==='free') return price.amount===0;
  if (price.mode==='negotiable') return price.amount===null;
  return false;
}
function formatPrice(price) {
  if (!validatePrice(price)) return '가격 미확인';
  if (price.mode==='free') return '무료';
  if (price.mode==='negotiable') return '가격 협의';
  return new Intl.NumberFormat('ko-KR').format(price.amount)+'원 / '+UNIT_KR[price.unit];
}
const minute=s=>typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):null;
function durationMinutes(start,end,overnight=false) {
  const a=minute(start), b=minute(end);
  if (a===null||b===null||a===b) return null;
  if (overnight && b<a) return b+1440-a;
  if (!overnight && b>a) return b-a;
  return null;
}
function validPublicLocation(location) {
  return location?.verified===true && Number.isFinite(location.lat) && Math.abs(location.lat)<=90 && Number.isFinite(location.lng) && Math.abs(location.lng)<=180;
}
// Only scalar values and explicitly reconstructed fields cross this test projection.
// Server authorization, coarse-coordinate derivation, and safe display strings remain requirements.
const scalarText=v=>typeof v==='string'?v:null;
const scalarId=v=>typeof v==='string'||Number.isSafeInteger(v)?v:null;
const publicPrice=p=>validatePrice(p)?{mode:p.mode,amount:p.amount,unit:p.unit}:null;
const timeDaySet=new Set(['mon','tue','wed','thu','fri','sat','sun']);
function publicAvailability(a) {
  if(!a || typeof a !== 'object' || Array.isArray(a) || typeof a.start!=='string' || typeof a.end!=='string' || typeof a.overnight!=='boolean' || !Array.isArray(a.days) || a.days.length===0 || !a.days.every(d=>timeDaySet.has(d)) || !durationMinutes(a.start,a.end,a.overnight)) return null;
  return {start:a.start,end:a.end,overnight:a.overnight,days:[...new Set(a.days)]};
}
function publicOffer(offer) {
  const { id, title, type, purposes, area, price, availability } = offer;
  const l=offer.publicLocation;
  return {id:scalarId(id),title:scalarText(title),type:TYPES.includes(type)?type:null,
    purposes:Array.isArray(purposes)?purposes.filter(v=>typeof v==='string'):[],
    area:Number.isFinite(area)&&area>0?area:null,price:publicPrice(price),availability:publicAvailability(availability),
    publicLocation:validPublicLocation(l)&&typeof l.region==='string'?{region:l.region,lat:l.lat,lng:l.lng,verified:true}:null};
}

return {formatPrice,validatePrice};
})();
