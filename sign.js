(()=>{
  const q=new URLSearchParams(location.search),localId=q.get('id')||'',size=q.get('size')==='A3'?'A3':'A4',show=q.get('price')!=='0';
  document.body.dataset.size=size;
  const rows=(()=>{try{return JSON.parse(localStorage.getItem('yogijogi-r15-local-listings')||'[]')}catch{return []}})();
  const f=rows.find(x=>x&&x.id===localId), form=f&&((f.form&&String(f.form))||f.type)||'';
  const title=/창고/.test(form)?'이 창고 빌려요':/주차/.test(form)?'월주차 자리 있어요':/공터|대지|농지|임야/.test(form)?'이 공터 빌려요':'이 공간 빌려요';
  const text=(id,v)=>{const el=document.getElementById(id);if(el)el.textContent=v};
  text('title',title);
  const address=String(f?.address||'').trim().split(/\s+/).slice(0,2).join(' ');
  text('region',address||'지역 정보 없음');
  text('area',f?.area?`약 ${f.area}㎡`:'면적 협의');
  const month=f&&Array.isArray(f.prices)&&f.prices.find(x=>x.unit==='month'),price=document.getElementById('price');
  if(show&&month){price.hidden=false;price.textContent=`월 ${Number(month.price).toLocaleString('ko-KR')}원`}
  const qr=document.getElementById('qr'),note=document.getElementById('signNote');
  const fail=message=>{if(qr)qr.hidden=true;if(note){note.hidden=false;note.textContent=message}};
  const draw=sid=>{
    if(!sid||!qrcode)return fail('서버에 등록된 공간만 안내판을 만들 수 있어요.');
    const value=`https://yogijogi.kr/s/${encodeURIComponent(sid)}/?src=qr`,code=qrcode(0,'H');
    code.addData(value,'Byte');code.make();qr.innerHTML=code.createSvgTag(10,4,'요기조기 공간 QR','요기조기 공간 QR');qr.dataset.qrValue=value;
  };
  const run=async()=>{try{await window.YogiData?.ready;const sid=window.YogiData?.serverIdOf?.(localId);draw(sid)}catch{fail('서버 연결을 확인한 뒤 다시 만들어 주세요.')}};
  run();
})();
