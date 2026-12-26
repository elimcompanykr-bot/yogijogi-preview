/* Provider-neutral YOGIJOGI map trial. Public browser keys are supplied by
   a local, uncommitted JSON config. Only one SDK is loaded per document.
   Official Naver JS v3 docs: Getting Started, Map, MapSystemProjection, Marker.
   Kakao Maps Web API: Map, MapProjection, Marker, events. */
"use strict";
window.YogiMap = ({onSelect, onGroup, onViewport = () => {}, onLocation = () => {}, formatPrice, formatGroup}) => {
  const $ = id => document.getElementById(id);
  const host = $("liveMap"), mock = $("mapCanvas"), status = $("mapStatus");
  const tools = $("mapTools"), retry = $("mapRetry"), chooser = $("providerSelect");
  const requested = new URL(window.location.href).searchParams.get("provider");
  const provider = requested === "kakao" ? "kakao" : "naver";
  const isKakao = provider === "kakao";
  // Owner-published YOGIJOGI Soft Stone, version 20261218165055.
  const customStyleId = "c411f9c2-1f25-4008-afa2-1156ebb466b3";
  let custom = !isKakao && new URL(location.href).searchParams.get("style") === "custom";
  let searchRange=null, roadPin=null, savedCamera=null, fitPending=false, fitAttempts=0, naverLayers=new Map(), naverPano=null;
  try{const v=JSON.parse(sessionStorage.getItem("yogi-r7-camera")||"null");sessionStorage.removeItem("yogi-r7-camera");if(v&&Array.isArray(v.coords)&&v.coords.length===2&&v.coords.every(Number.isFinite)&&Number.isFinite(v.zoom))savedCamera=v;}catch{}
  try{const v=history.state&&history.state.yogiCam;if(!savedCamera&&v&&Array.isArray(v.coords)&&v.coords.length===2&&v.coords.every(Number.isFinite)&&Number.isFinite(v.zoom))savedCamera=v;}catch{}
  const keepCamera=()=>{try{if(!map||isKakao)return;const c=map.getCenter();history.replaceState({...(history.state&&typeof history.state==="object"?history.state:{}),yogiCam:{coords:[c.lat(),c.lng()],zoom:map.getZoom()}},"")}catch{}};
  addEventListener("pagehide",keepCamera);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")keepCamera()});
  let nextAction = new URL(location.href).searchParams.get("field");
  let nearbyMarkers = [], querySeq = 0, roadSeq = 0, roadview = null, roadListener = null;
  const overlays = new Set();
  const notice = (message) => {const n=$("r6Notice");n.textContent=message;n.hidden=!message;};
  const press = (id,value)=>$(id).setAttribute("aria-pressed",String(value));
  function clearNearby(){closePlace();querySeq++;nearbyMarkers.forEach(m=>m.setMap(null));nearbyMarkers=[];press("r6Nearby",false);press("r8Nearby",false);press("r9KakaoPoi",false);$("r8Poi").hidden=true;document.body.dataset.poiOpen="false";press(isKakao?"r11KakaoExplore":"r6Default",true);}
  let searchPlace=null,roadPick=false,roadPickDetach=null,roadLayer=null,roadTargetMarker=null;
  function resetRoadViewer(){
    roadSeq++;$("r6RoadPanel").hidden=true;try{document.body.removeAttribute("data-road-dock");}catch{}
    if(roadListener){roadListener();roadListener=null;}if(naverPano){naverPano.destroy?.();naverPano=null;}roadview=null;$("r6RoadCanvas").replaceChildren();
  }
  function roadTarget(){if(searchPlace)return{coords:searchPlace.coords,label:"검색한 위치"};const r=byId.get(selected);return r?{coords:r.coords,label:"이 공간"}:null;}
  function closeRoad(){if(roadPin){try{roadPin.remove()}catch{}roadPin=null;}
    resetRoadViewer();roadPick=false;
    if(roadPickDetach){roadPickDetach();roadPickDetach=null;}
    if(roadTargetMarker){roadTargetMarker.setMap(null);roadTargetMarker=null;}
    if(roadLayer&&map){if(isKakao)map.removeOverlayMapTypeId(maps.MapTypeId.ROADVIEW);else roadLayer.setMap(null);}roadLayer=null;
    $("r12RoadPickBar").hidden=true;host.dataset.roadPick="false";document.body.dataset.roadPick="false";host.style.cursor="";
    press("r6Roadview",false);press("r7Roadview",false);press("r11Road",false);
  }
  function chooseRoadPoint(point){
    if(!roadPick||!point||!map||!open)return;
    resetRoadViewer();$("r12RoadPickBar").hidden=true;
    if(roadTargetMarker)roadTargetMarker.setMap(null);
    roadTargetMarker=new maps.Marker({map,position:point,title:"거리뷰 선택 위치",zIndex:40});
    host.dataset.roadTarget=(isKakao?point.getLat():point.lat()).toFixed(6)+","+(isKakao?point.getLng():point.lng()).toFixed(6);
    if(isKakao)showRoad(point);else showNaverRoad(point);
  }
  function beginRoadPick(){
    if(!map||!firstTile)return;
    if(roadPick){closeRoad();return;}
    const tgt=roadTarget();
    if(!isKakao&&!custom&&tgt&&!forcePick){closeRoad();mapMessage("");fieldOpen(false);showNaverRoad(pos(tgt.coords));return;}
    clearNearby();notice("");mapMessage("");fieldOpen(false);kakaoSettings(false);
    if(!isKakao&&custom){switchNaver("roadpick");return;}
    closeRoad();roadPick=true;host.dataset.roadPick="true";document.body.dataset.roadPick="true";host.style.cursor="crosshair";
    press("r11Road",true);$("r12RoadPickBar").hidden=false;
    const row=byId.get(selected);
    if(isKakao){if(map.getLevel()>5){if(row)map.setCenter(pos(row.coords));map.setLevel(4);}map.addOverlayMapTypeId(maps.MapTypeId.ROADVIEW);roadLayer=true;}
    else{if(map.getZoom()<15){if(row)map.setCenter(pos(row.coords));map.setZoom(16);}roadLayer=pinkStreetLayer();}
    roadPickDetach=addListener(map,"click",e=>chooseRoadPoint(isKakao?e.latLng:e.coord));
    scheduleRender();
  }
  let forcePick=false;
  // 12/20 대표: 거리뷰 도로 파란 선이 안 보임 → 거리뷰 도로만 따로 받아 굵은 핑크로 칠하고, 고르는 동안 바탕 지도는 흐리게.
  // 네이버 기본 거리뷰 층이 막히면 원래 파란 층으로 돌아간다.
  function pinkStreetLayer(){
    try{const t=[...document.querySelectorAll('img[src*="nrbe.pstatic.net/styles/"]')].map(i=>i.src).find(Boolean),m=t&&t.match(/nrbe\.pstatic\.net\/styles\/([^/]+)\/(\d+)\//);
      if(!m||typeof maps.ImageMapType!=="function"||typeof maps.Layer!=="function")throw Error("fallback");
      const mt=new maps.ImageMapType({name:"yj-street",minZoom:6,maxZoom:21,tileSize:new maps.Size(256,256),getTileUrl:(x,y,z)=>"https://nrbe.pstatic.net/styles/"+m[1]+"/"+m[2]+"/"+z+"/"+x+"/"+y+".png?mt=ps"});
      const l=new maps.Layer("yj-street",mt);l.setMap(map);host.classList.add("road-picking");
      return{setMap(v){l.setMap(v);if(!v)host.classList.remove("road-picking");}};
    }catch(e){try{const l=new maps.StreetLayer();l.setMap(map);return l;}catch{return null;}}
  }
  // 12/19: 공간을 골라 바로 열린 거리뷰에서는 고르기 모드가 아니라 '다른 지점'이 아무 일도 안 했음 → 지도에서 다른 도로를 누르는 모드로 전환
  function pickAgain(){if(!roadPick){forcePick=true;try{beginRoadPick();}finally{forcePick=false;}return;}resetRoadViewer();$("r12RoadPickBar").hidden=false;press("r11Road",true);if(roadTargetMarker){roadTargetMarker.setMap(null);roadTargetMarker=null;}}
  function layer(id,type){if(!map||!firstTile)return; if(overlays.has(type)){map.removeOverlayMapTypeId(type);overlays.delete(type);press(id,false);}else{map.addOverlayMapTypeId(type);overlays.add(type);press(id,true);}notice(overlays.has(maps.MapTypeId.USE_DISTRICT)?"지적도는 참고용이에요. 정확한 경계는 공식 서류로 확인해 주세요.":"");}
  function naverLayer(id,Class){
    if(!map||!firstTile||custom)return;
    try{let v=naverLayers.get(id);if(v){v.setMap(null);naverLayers.delete(id);press(id,false);}else{v=new Class();v.setMap(map);naverLayers.set(id,v);press(id,true);}notice(naverLayers.has("r7Parcel")?"지적도는 참고용이에요. 정확한 경계는 공식 서류로 확인해 주세요.":"");}catch(e){notice("레이어 연결 실패");}
  }
  let searchParcelLayer = null, parcelShape = null, parcelSeq = 0;
  function clearSearchParcel() {
    parcelSeq++; if (parcelShape) { parcelShape.setMap(null); parcelShape = null; }
    if (searchRange) { searchRange.setMap(null); searchRange = null; }
    if (!searchParcelLayer) return;
    searchParcelLayer.setMap(null);
    searchParcelLayer = null;
    notice(naverLayers.has("r7Parcel") ? "지적도는 참고용이에요. 정확한 경계는 공식 서류로 확인해 주세요." : "");
  }
  // R17: the searched lot itself, from VWorld 2D data (연속지적도, key bound to the site's domain).
  // One key per registered site address: yogijogi.kr (정식) and the github.io preview.
  const VWORLD_KEY = (typeof location !== "undefined" && /(^|\.)yogijogi\.kr$/.test(location.hostname)) ? "E758E1E9-2FDC-4088-AE9F-9137B72B4EDD" : "90055F4F-341C-4758-8321-38F8B0331703";
  function fetchParcel(lat, lng) { return fetchVw("POINT(" + lng + " " + lat + ")", 1); }
  function fetchVw(geom, size) {
    return new Promise((resolve, reject) => {
      const cb = "yogiVw" + Date.now() + Math.floor(Math.random()*1e4), el = document.createElement("script");
      const done = v => { clearTimeout(t); delete window[cb]; el.remove(); v instanceof Error ? reject(v) : resolve(v); };
      const t = setTimeout(() => done(Error("timeout")), 8000);
      window[cb] = d => done(d);
      el.onerror = () => done(Error("network"));
      el.src = "https://api.vworld.kr/req/data?service=data&request=GetFeature&data=LP_PA_CBND_BUBUN&format=json&crs=EPSG:4326&size=" + size
        + "&key=" + VWORLD_KEY + "&domain=" + encodeURIComponent(location.origin)
        + "&geomFilter=" + encodeURIComponent(geom) + "&callback=" + cb;
      document.head.appendChild(el);
    });
  }
  function drawParcel(place) {
    const seq = ++parcelSeq, [lat, lng] = place.coords;
    fetchParcel(lat, lng).then(d => {
      if (seq !== parcelSeq || !map) return;
      const f = d && d.response && d.response.status === "OK" && d.response.result.featureCollection.features[0];
      if (!f) { notice("이 위치의 필지 경계를 찾지 못했어요. 주변 지적도만 표시했어요."); return; }
      const rings = (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.flat() : f.geometry.coordinates)
        .map(r => r.map(([x, y]) => new maps.LatLng(y, x)));
      parcelShape = new maps.Polygon({ map, paths: rings, fillColor: "#FF2D87", fillOpacity: 0.22, strokeColor: "#FF2D87", strokeOpacity: 1, strokeWeight: 3, strokeStyle: "shortdash", clickable: false, zIndex: 5 });
      styleSearchParcel();
      host.dataset.parcel = f.properties.pnu || "";
      try { const b = f.bbox || d.response.result.featureCollection.bbox; if (b) { map.fitBounds(new maps.LatLngBounds(new maps.LatLng(b[1], b[0]), new maps.LatLng(b[3], b[2])), { top: 90, right: 90, bottom: 90, left: 90 }); const z = map.getZoom(); if (z > 19) map.setZoom(19); if (z < 17) map.setZoom(17); } } catch {}
      notice((f.properties.addr || "") + " 필지 · 브이월드 연속지적도 참고용");
    }).catch(() => { if (seq === parcelSeq) notice("정확한 땅 경계는 지금 못 그렸어요. 위치 핀으로 확인해 주세요."); });
  }
  // R19: every listing in view shows its own lot (VWorld 연속지적도), selected one stronger. Cached per listing.
  const parcelGeo = new Map(), listingShapes = new Map();
  // R19c: every lot in view gets a thin outline (VWorld 연속지적도), independent of the 지적도 layer.
  // Zoom ≥17 only (lots are unreadable further out); hairline so it reads as a base layer under the pink highlights.
  const lotLines = new Map(); let lotSeq = 0, lotBox = "";
  function lotStyle() { const z = map ? map.getZoom() : 17; return { strokeColor: sky ? "#FFFFFF" : "#FF2D87", strokeOpacity: sky ? 0.55 : 0.45, strokeWeight: z >= 19 ? 1.5 : 1 }; }
  function clearLotLines() { lotSeq++; lotBox = ""; for (const l of lotLines.values()) l.setMap(null); lotLines.clear(); }
  function refreshLotLines() {
    if (!map || isKakao || custom || typeof location === "undefined" || !/^https?:$/.test(location.protocol) || /^(localhost|127\.)/.test(location.hostname)) return;
    if (map.getZoom() < 17) { clearLotLines(); return; }
    const b = map.getBounds(), sw = b.getSW ? b.getSW() : b.getMin(), ne = b.getNE ? b.getNE() : b.getMax();
    const key = [sw.lng(), sw.lat(), ne.lng(), ne.lat()].map(v => v.toFixed(4)).join(",");
    if (key === lotBox) { const st = lotStyle(); for (const l of lotLines.values()) l.setOptions(st); return; }
    lotBox = key; const seq = ++lotSeq;
    fetchVw("BOX(" + sw.lng() + "," + sw.lat() + "," + ne.lng() + "," + ne.lat() + ")", 1000).then(d => {
      if (seq !== lotSeq || !map) return;
      const fs = (d && d.response && d.response.status === "OK" && d.response.result.featureCollection.features) || [];
      const keep = new Set(), st = lotStyle();
      for (const f of fs) {
        const id = (f.properties && f.properties.pnu) || f.id; keep.add(id);
        if (lotLines.has(id)) { lotLines.get(id).setOptions(st); continue; }
        const rings = (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.flat() : f.geometry.coordinates);
        const paths = rings.map(r => r.map(([x, y]) => new maps.LatLng(y, x)));
        lotLines.set(id, new maps.Polygon(Object.assign({ map, paths, fillOpacity: 0, clickable: false, zIndex: 1 }, st)));
      }
      for (const [id, l] of lotLines) if (!keep.has(id)) { l.setMap(null); lotLines.delete(id); }
    }).catch(() => {});
  }
  const listingParcelKey = row => row?.allowListingParcel === true ? row.coords.join(",") : null;
  function clearListingParcels() { for (const { polygon } of listingShapes.values()) polygon.setMap(null); listingShapes.clear(); }
  function styleListingParcel(id) {
    const s = listingShapes.get(id)?.polygon; if (!s) return;
    const on = id === selected;
    // R19b: on 위성 the pink is lost on dark aerial photos — brighter fill, heavier line.
    s.setOptions(sky ? { fillColor: "#FF2D87", fillOpacity: on ? 0.42 : 0.3, strokeColor: on ? "#FFFFFF" : "#FF5FA8", strokeWeight: on ? 4 : 3, strokeOpacity: 1, zIndex: on ? 6 : 3 }
                     : { fillColor: "#FF2D87", fillOpacity: on ? 0.28 : 0.12, strokeColor: "#FF2D87", strokeWeight: on ? 3 : 2, strokeOpacity: on ? 1 : 0.85, zIndex: on ? 6 : 3 });
  }
  function styleSearchParcel() {
    if (!parcelShape) return;
    parcelShape.setOptions(sky ? { fillOpacity: 0.42, strokeColor: "#FFFFFF", strokeWeight: 4 } : { fillOpacity: 0.22, strokeColor: "#FF2D87", strokeWeight: 3 });
  }
  function restyleParcels() { styleSearchParcel(); lotBox = ""; try { refreshLotLines(); } catch {} for (const id of listingShapes.keys()) styleListingParcel(id); }
  function refreshListingParcels() {
    if (!map || isKakao || custom || typeof location === "undefined" || !/^https?:$/.test(location.protocol)) return;
    const zm = map.getZoom();
    if (zm < 13) { clearListingParcels(); return; }
    const canDraw = id => map.getZoom() >= (id === selected ? 13 : 16);
    for (const [id, shape] of listingShapes) {
      if (canDraw(id) && listingParcelKey(byId.get(id)) === shape.key) continue;
      shape.polygon.setMap(null);
      listingShapes.delete(id);
    }
    const b = map.getBounds();
    const activeMap = map;
    for (const row of rows) {
      const key = listingParcelKey(row);
      if (!key || listingShapes.has(row.id) || !canDraw(row.id)) continue;
      const p = pos(row.coords); if (b && b.hasLatLng && !b.hasLatLng(p)) continue;
      const draw = rings => {
        if (!open || map !== activeMap || !canDraw(row.id) || listingShapes.has(row.id) ||
            listingParcelKey(byId.get(row.id)) !== key) return;
        const polygon = new maps.Polygon({ map, paths: rings, fillColor: "#FF2D87", fillOpacity: 0.12, strokeColor: "#FF2D87", strokeOpacity: 0.85, strokeWeight: 2, clickable: false, zIndex: 3 });
        listingShapes.set(row.id, { polygon, key });
        styleListingParcel(row.id);
      };
      if (parcelGeo.has(key)) { const g = parcelGeo.get(key); if (g) draw(g); continue; }
      parcelGeo.set(key, null);
      fetchParcel(row.coords[0], row.coords[1]).then(d => {
        const f = d && d.response && d.response.status === "OK" && d.response.result.featureCollection.features[0];
        if (!f) { parcelGeo.delete(key); return; }
        const rings = (f.geometry.type === "MultiPolygon" ? f.geometry.coordinates.flat() : f.geometry.coordinates).map(r => r.map(([x, y]) => new maps.LatLng(y, x)));
        parcelGeo.set(key, rings); draw(rings);
      }).catch(() => parcelGeo.delete(key));
    }
  }
  function showSearchParcel(place) {
    clearSearchParcel();
    if (!/-geocoder$/.test(place.source||"") || isKakao || custom) { notice(""); return; } /* 12/20: 이전 검색의 필지 실패 문구가 남던 문제 */
    // R17: no circle — it read as a parcel. The searched lot is outlined from VWorld (drawParcel).
    // R19: the lot is outlined on the ordinary map too; the cadastral layer stays a user choice (지도 설정 > 지적도).
    notice("검색한 필지를 불러오는 중…");
    // 12/19 대표: 주소를 검색하면 기본은 위성 지도(땅 모양이 바로 보이게). 다시 '일반'을 누르면 그대로 둠.
    try { if (!sky) setType(true); } catch {}
    try { if (typeof location !== "undefined" && /^https?:$/.test(location.protocol) && !/^(localhost|127\.)/.test(location.hostname)) drawParcel(place); } catch {}
  }
  let roadTilt=-6;
  // 12/19: 창 크기를 바꾸면 거리뷰 사진도 같이 커지고 작아지게. 네이버 setSize가 캔버스에 고정 px를 박아 넣으므로
  // 캔버스가 아니라 창(패널)에서 남는 자리를 재서 맞춘다.
  function fitRoad(){try{const panel=$("r6RoadPanel"),c=$("r6RoadCanvas");if(!naverPano||!panel||!c||panel.hidden)return;
    let other=0;for(const k of panel.children)if(k!==c&&!k.classList.contains("road-grip")&&getComputedStyle(k).position!=="absolute")other+=k.offsetHeight;
    const w=panel.clientWidth,h=Math.max(120,panel.clientHeight-other);c.style.width=w+"px";c.style.height=h+"px";naverPano.setSize(new maps.Size(w,h));roadDockVar();}catch{}}
  // 12/20 QA: 오른쪽에 붙은 거리뷰 창이 지도 버튼(거리뷰·내 위치·확대/축소·전체 보기)을 가림 → 창 너비만큼 왼쪽으로 비켜 줌
  function roadDockVar(){try{const pn=$("r6RoadPanel"),hb=(pn.offsetParent||document.body).getBoundingClientRect(),pb=pn.getBoundingClientRect(),on=!pn.hidden&&pb.width&&hb.right-pb.right<40&&innerWidth>=768;document.body.toggleAttribute("data-road-dock",!!on);document.body.style.setProperty("--road-w",(on?Math.round(hb.right-pb.left):0)+"px");}catch{}}
  // R19d: 거리뷰 창 — 머리줄을 잡고 옮기고, 오른쪽 아래 모서리로 크기 조절(PC). 창 크기가 바뀌면 파노라마도 맞춰 다시 그림.
  function roadDrag(){
    const panel=$("r6RoadPanel"),head=panel&&panel.firstElementChild;if(!panel||!head||panel.dataset.drag)return;panel.dataset.drag="1";
    // 12/19 대표: "더 멀리서 보기" — 카메라를 목표 반대쪽으로 약 15m씩 물려 다음 촬영 지점으로 옮김(방향은 다시 목표를 향함).
    try{const bb=document.createElement("button");bb.type="button";bb.id="r19RoadBack";bb.textContent="뒤로 물러서기";const box=head.querySelector(".r12-road-buttons")||head;box.insertBefore(bb,box.firstChild);
      bb.addEventListener("click",()=>{try{const cam=naverPano.getPosition(),tg0=roadTarget(),tg=tg0?pos(tg0.coords):null;if(!tg)return;
        let dy=cam.lat()-tg.lat(),dx=cam.lng()-tg.lng();const L=Math.hypot(dy,dx*Math.cos(cam.lat()*Math.PI/180))*111320||1;const k=15/L;
        if(L<1){dy=0.00009;dx=0;}naverPano.setPosition(new maps.LatLng(cam.lat()+dy*k,cam.lng()+dx*k));}catch{}});}catch{}
    head.style.cursor="move";head.style.touchAction="none";head.title="끌어서 옮기기";
    head.addEventListener("pointerdown",e=>{if(e.target.closest("button"))return;const host=panel.offsetParent||document.body,hb=host.getBoundingClientRect(),pb=panel.getBoundingClientRect(),dx=e.clientX-pb.left,dy=e.clientY-pb.top;
      Object.assign(panel.style,{inset:"auto",left:(pb.left-hb.left)+"px",top:(pb.top-hb.top)+"px",width:pb.width+"px",height:pb.height+"px"});head.setPointerCapture(e.pointerId);
      const move=ev=>{const x=Math.max(0,Math.min(hb.width-Math.min(pb.width,hb.width),ev.clientX-hb.left-dx)),y=Math.max(0,Math.min(hb.height-Math.min(pb.height,hb.height),ev.clientY-hb.top-dy));/* 12/20: 창이 지도 밖으로 못 나가게 */panel.style.left=x+"px";panel.style.top=y+"px";};
      const up=()=>{head.removeEventListener("pointermove",move);head.removeEventListener("pointerup",up);head.removeEventListener("pointercancel",up);};
      head.addEventListener("pointermove",move);head.addEventListener("pointerup",up);head.addEventListener("pointercancel",up);e.preventDefault();});
    // 12/19: 브라우저 기본 크기조절 모서리는 거리뷰 화면에 가려 안 잡혀서, 오른쪽 아래에 직접 손잡이를 둔다(터치도 됨).
    // 네 모서리 모두 끌어서 크기 조절(마우스·터치). 반대쪽 모서리는 고정.
    for(const c of ["se","sw","ne","nw"]){const grip=document.createElement("div");grip.className="road-grip "+c;grip.title="끌어서 크기 조절";grip.setAttribute("aria-hidden","true");panel.appendChild(grip);
      grip.addEventListener("pointerdown",e=>{const host=panel.offsetParent||document.body,hb=host.getBoundingClientRect(),pb=panel.getBoundingClientRect(),sx=e.clientX,sy=e.clientY,L=pb.left-hb.left,T=pb.top-hb.top;
        Object.assign(panel.style,{inset:"auto",left:L+"px",top:T+"px",width:pb.width+"px",height:pb.height+"px"});grip.setPointerCapture(e.pointerId);
        const move=ev=>{const dx=ev.clientX-sx,dy=ev.clientY-sy;let x=L,y=T,w=pb.width,h=pb.height;
          if(c.includes("e"))w=pb.width+dx;else{w=pb.width-dx;x=L+dx;} if(c.includes("s"))h=pb.height+dy;else{h=pb.height-dy;y=T+dy;}
          if(w<280){if(!c.includes("e"))x-=280-w;w=280;} if(h<220){if(!c.includes("s"))y-=220-h;h=220;}
          x=Math.max(0,x);y=Math.max(0,y);w=Math.min(w,hb.width-x);h=Math.min(h,hb.height-y);
          Object.assign(panel.style,{left:x+"px",top:y+"px",width:w+"px",height:h+"px"});};
        const up=()=>{grip.removeEventListener("pointermove",move);grip.removeEventListener("pointerup",up);grip.removeEventListener("pointercancel",up);};
        grip.addEventListener("pointermove",move);grip.addEventListener("pointerup",up);grip.addEventListener("pointercancel",up);e.preventDefault();e.stopPropagation();});}
    try{new ResizeObserver(()=>fitRoad()).observe(panel);}catch{}
  }
  function showNaverRoad(chosen){
    if(!map||!firstTile||custom)return;
    const selectedRow=byId.get(selected),p=chosen||(selectedRow?pos(selectedRow.coords):map.getCenter()),seq=++roadSeq;
    {const panel=$("r6RoadPanel");if(!panel.dataset.sized){panel.hidden=false;const host=panel.offsetParent||document.body,hb=host.getBoundingClientRect(),mob=hb.width<768;
      // 12/19 대표: 작게 시작 — 화면을 꽉 채우면 가로로 너무 넓어져 초점이 흐려짐. PC 4:3 작은 창(오른쪽 위), 휴대폰은 아래쪽 절반.
      const w=mob?hb.width-16:Math.min(460,Math.max(360,Math.round(hb.width*.28))),h=mob?Math.max(300,Math.round(hb.height*.8)):hb.height;/* 12/20 대표 캡처 기준: 지도 오른쪽에 위아래 꽉, 오른쪽 끝에 붙여 정돈 *//* 12/19 대표: PC는 세로 최대가 기본 */
      if(!mob)panel.classList.add("docked");Object.assign(panel.style,{inset:"auto",width:w+"px",height:h+"px",left:(mob?8:hb.width-w)+"px",top:(mob?8:0)+"px"});panel.dataset.sized="1";}}
    /* 창이 지도를 덮어 목표가 가려지지 않게: 목표를 남은 지도 영역 가운데로(지점을 직접 고른 경우는 지도를 움직이지 않음) */
    try{const pn=$("r6RoadPanel");const tg=roadTarget();if(pn.classList.contains("docked")&&tg&&(!chosen||Math.abs(chosen.lat()-tg.coords[0])+Math.abs(chosen.lng()-tg.coords[1])<1e-6)){{map.setCenter(pos(tg.coords));map.panBy(new maps.Point(Math.round(pn.offsetWidth/2),0));}}}catch{}
    $("r6RoadPanel").hidden=false;press("r7Roadview",true);press("r11Road",true);$("r6RoadStatus").textContent="네이버 거리뷰 확인 중";
    try{if(typeof maps.Panorama!=="function")throw Error("module unavailable");
      naverPano=new maps.Panorama($("r6RoadCanvas"),{position:p,visible:true,aroundControl:false,zoomControl:false});try{const old=$("r6RoadZoom");if(old&&!$("r6RoadCanvas").contains(old))old.remove();const zb=($("r6RoadZoom")&&$("r6RoadCanvas").contains($("r6RoadZoom"))?$("r6RoadZoom"):null)||(()=>{const d=document.createElement("div");d.id="r6RoadZoom";d.className="road-zoom";d.innerHTML='<button type="button" aria-label="거리뷰 확대">+</button><button type="button" aria-label="거리뷰 축소">−</button>';const cv=$("r6RoadCanvas");cv.style.position="relative";cv.appendChild(d);return d})();const [zi,zo]=zb.querySelectorAll("button");const step=k=>{try{const v=naverPano.getPov();naverPano.setPov({...v,fov:Math.max(20,Math.min(120,(v.fov||100)*k))})}catch{}};zi.onclick=()=>step(0.75);zo.onclick=()=>step(1/0.75);}catch{}
      const token=maps.Event.addListener(naverPano,"pano_status",v=>{if(seq!==roadSeq)return;$("r6RoadStatus").textContent=v==="OK"?"네이버 거리뷰 · 촬영 시점과 지금 모습은 다를 수 있어요.":"이 위치엔 거리뷰가 없어요. 다른 도로를 눌러 보세요.";if(v==="OK"){let pan=0;try{const cam=naverPano.getPosition(),la1=cam.lat()*Math.PI/180,tgo=roadTarget(),tg=tgo?pos(tgo.coords):p,la2=tg.lat()*Math.PI/180,dl=(tg.lng()-cam.lng())*Math.PI/180;pan=(Math.atan2(Math.sin(dl)*Math.cos(la2),Math.cos(la1)*Math.sin(la2)-Math.sin(la1)*Math.cos(la2)*Math.cos(dl))*180/Math.PI+360)%360;const R=6371000,dist=Math.max(4,R*Math.acos(Math.min(1,Math.sin(la1)*Math.sin(la2)+Math.cos(la1)*Math.cos(la2)*Math.cos(dl))));roadTilt=Math.atan2(-1.5,dist)*180/Math.PI;naverPano.setPov({pan,tilt:roadTilt-7,fov:100});/* 12/19: 살짝 내려다보게 시작 → 바닥의 이동 화살표가 아래 끝에서 위로 올라옴. 목표 핀은 roadTilt 기준이라 제자리 */fitRoad();}catch{}try{const box=$("r6RoadCanvas");box.style.position="relative";if(roadPin)roadPin.remove();roadPin=document.createElement("span");roadPin.className="road-target";roadPin.innerHTML='<span class="r10-place-pin" aria-hidden="true"></span><b>'+((roadTarget()||{}).label||"선택한 위치")+'</b>';box.appendChild(roadPin);const place=()=>{try{const v=naverPano.getPov(),fov=v.fov||100;let d=((pan-v.pan+540)%360)-180;if(Math.abs(d)>fov/2){roadPin.hidden=true;return}roadPin.hidden=false;roadPin.style.left=(50+50*Math.tan(d*Math.PI/180)/Math.tan(fov*Math.PI/360))+"%";const bx=box.getBoundingClientRect(),vt=Math.tan(fov*Math.PI/360)*(bx.height/(bx.width||1)),y=50-50*Math.tan((roadTilt-(v.tilt||0))*Math.PI/180)/(vt||1);if(y<4||y>100){roadPin.hidden=true;return}roadPin.style.top=y+"%";}catch{}};place();maps.Event.addListener(naverPano,"pov_changed",place);}catch{roadPin=null}}});
      roadListener=()=>maps.Event.removeListener(token);
      try{roadDrag();}catch{}
      setTimeout(()=>{if(seq===roadSeq&&$("r6RoadStatus").textContent.includes("확인 중"))$("r6RoadStatus").textContent="거리뷰가 늦어지고 있어요. 다시 눌러 주세요.";},12000);
    }catch(e){$("r6RoadStatus").textContent="거리뷰를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.";}
  }
  function switchNaver(action=null){
    if(isKakao||!map||pending)return;
    const c=map.getCenter();try{sessionStorage.setItem("yogi-r7-camera",JSON.stringify({coords:[isKakao?c.getLat():c.lat(),isKakao?c.getLng():c.lng()],zoom:map.getZoom()}));}catch{}
    document.dispatchEvent(new Event("yogi-r7-mode-switch")); const u=new URL(location.href);u.searchParams.set("style",custom?"default":"custom");if(action)u.searchParams.set("field",action);else u.searchParams.delete("field");location.assign(u.href);
  }
  let poiDataPromise=null,poiKind="parking",poiCenter=null;
  function distance(a,b){const r=Math.PI/180,d=(b[0]-a[0])*r,e=(b[1]-a[1])*r;return 6371000*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(d/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(e/2)**2)));}
  function loadPoi(){if(!poiDataPromise)poiDataPromise=fetch("poi-r9.json").then(r=>{if(!r.ok)throw Error("dataset");return r.json();}).catch(e=>{poiDataPromise=null;throw e;});return poiDataPromise;}
  function publicNearby(){
    if(!map||!firstTile)return;
    if(!$("r8Poi").hidden){clearNearby();return;}
    closeRoad();clearNearby();notice("");kakaoSettings(false);fieldOpen(false);
    const row=byId.get(selected),c=map.getCenter();poiCenter=row?row.coords:[isKakao?c.getLat():c.lat(),isKakao?c.getLng():c.lng()];
    renderPublicPoi();
  }
  async function renderPublicPoi(){
    if(!map||!firstTile||!poiCenter)return;
    const center=poiCenter,kind=poiKind;
    clearNearby();press(isKakao?"r9KakaoPoi":"r8Nearby",true);press(isKakao?"r11KakaoExplore":"r6Default",false);const seq=querySeq;
    $("r8Poi").hidden=false;document.body.dataset.poiOpen="true";press("r9Parking",kind==="parking");press("r9Bus",kind==="bus");
    $("r8PoiTitle").textContent="주변 시설 확인 중";$("r8PoiResults").replaceChildren();$("r9PoiMeta").textContent="";
    $("r9PoiSource").href=kind==="parking"?"https://www.data.go.kr/data/15012896/standard.do":"https://www.data.go.kr/data/15052671/fileData.do";
    let data;try{data=await loadPoi();}catch{if(seq===querySeq)$("r8PoiTitle").textContent="주변 시설을 불러오지 못했어요. 다시 눌러 주세요.";return;}
    if(seq!==querySeq||!open||!map)return;
    const covered=data.anchors.slice(0,kind==="bus"?2:4).some(a=>distance(center,a)<=1000);
    const records=data.records.filter(r=>r.kind===kind).map(r=>({...r,distance:Math.round(distance(center,r.coords))})).filter(r=>r.distance<=1000).sort((a,b)=>a.distance-b.distance);
    const shown=records.slice(0,8);
    $("r8PoiTitle").textContent="반경 1km · "+records.length+"곳"+(records.length>8?" · 가까운 8곳 표시":"")+(covered?"":" · 일부 지역은 정보가 없어요");
    $("r9PoiMeta").textContent=kind==="parking"?"공공데이터포털 · 시설별 기준일 · 실시간 아님":"울산시 · 2026.05.22 · 실시간 아님";
    const result=$("r8PoiResults");
    if(!shown.length){result.textContent=covered?"등록된 시설 정보가 없어요. 실제와 다를 수 있어요.":"이 위치는 아직 시설 정보를 제공하지 않아요.";return;}
    const color=kind==="parking"?"#326778":"#526b40",symbol=kind==="parking"?"P":"B";
    const buttons=new Map(),clusters=[];
    function marker(p,label,onClick,zIndex=5){
      let m;if(isKakao){const canvas=document.createElement("canvas");canvas.width=canvas.height=60;const ctx=canvas.getContext("2d");ctx.fillStyle=color;ctx.beginPath();ctx.arc(30,30,28,0,Math.PI*2);ctx.fill();ctx.strokeStyle="white";ctx.lineWidth=3;ctx.stroke();ctx.fillStyle="white";ctx.font="bold "+(label.length>1?21:28)+"px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(label,30,31);const image=new maps.MarkerImage(canvas.toDataURL(),new maps.Size(30,30),{offset:new maps.Point(15,15)});m=new maps.Marker({map,position:pos(p.coords),image,title:p.name,zIndex});maps.event.addListener(m,"click",onClick);}
      else{m=new maps.Marker({map,position:pos(p.coords),title:p.name,icon:{content:'<span class="r8-poi-marker '+kind+'">'+label+'</span>',anchor:new maps.Point(15,15)},zIndex});maps.Event.addListener(m,"click",onClick);}
      return m;
    }
    let activeMarker=null;
    function choose(p){const b=buttons.get(p);if(!b)return;result.querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));b.scrollIntoView({block:"nearest",inline:"nearest"});if(activeMarker){activeMarker.setMap(null);nearbyMarkers=nearbyMarkers.filter(m=>m!==activeMarker);}activeMarker=marker(p,symbol,()=>{},12);nearbyMarkers.push(activeMarker);if(isKakao)map.setLevel(3);else map.setZoom(16);map.setCenter(pos(p.coords));scheduleRender();}
    for(const p of shown){
      const b=document.createElement("button");b.type="button";b.className="r9-poi-card";b.setAttribute("aria-pressed","false");
      const name=document.createElement("strong");name.textContent=p.name;
      const detail=document.createElement("span");detail.textContent=p.distance+"m"+(kind==="parking"?(p.spaces?" · "+p.spaces+"면":"")+(p.fee?" · "+p.fee:""):" · 버스 정류소");
      b.append(name,detail);b.title=p.date?"데이터 기준일 "+p.date:"";b.onclick=()=>choose(p);result.append(b);buttons.set(p,b);
      const threshold=host.clientWidth<600?140:100;
      const g=clusters.find(g=>distance(g[0].coords,p.coords)<=threshold);if(g)g.push(p);else clusters.push([p]);
    }
    for(const g of clusters){
      const label=g.length>1?symbol+g.length:symbol;
      const m=marker(g[0],label,()=>choose(g[0]));nearbyMarkers.push(m);
    }
    if(clusters.length<shown.length)$("r8PoiTitle").textContent+=" · 가까운 곳은 묶어 표시";
    resize();if(isKakao)map.setLevel(host.clientWidth<600?6:5);else map.setZoom(host.clientWidth<600?13:14);map.setCenter(pos(center));setTimeout(()=>{if(seq===querySeq&&open&&map){map.setCenter(pos(center));scheduleRender();}},300);
  }
  let pendingSearch=null,primaryPlace=false;
  let locateSeq=0,locationMarker=null,placeMarkers=[],placePromise=null,placeSeq=0,placeMarker=null,placeTimer=null,placeComposing=false,placeCat="",placeFocus=null,placeLimit=8;
  function removePlacePins(){placeMarkers.forEach(m=>m.setMap(null));placeMarkers=[];host.dataset.placePins="0";}
  function closePlace(){searchPlace=null;primaryPlace=false;document.body.dataset.primaryPlace="false";removePlacePins();
    clearSearchParcel();
    placeSeq++;clearTimeout(placeTimer);if(placeMarker){placeMarker.setMap(null);placeMarker=null;}
    $("r10PlacePanel").hidden=true;document.body.dataset.placeOpen="false";press("r10Place",false);press("r10KakaoPlace",false);if($("r8Poi").hidden)press(isKakao?"r11KakaoExplore":"r6Default",true);
  }
  function getPlaceIndex(){
    if(!placePromise)placePromise=fetch("places-r10.json").then(r=>{if(!r.ok)throw Error("places");return r.json();}).then(data=>({dataset:data,index:window.YogiPlaceIndex.build(data)})).catch(e=>{placePromise=null;throw e;});
    return placePromise;
  }
  function placeCenter(){const row=byId.get(selected),c=map.getCenter();return row?row.coords:[isKakao?c.getLat():c.lat(),isKakao?c.getLng():c.lng()];}
  function togglePlace(){
    if(!map||!firstTile)return;
    if(!$("r10PlacePanel").hidden){closePlace();return;}
    closeRoad();clearNearby();notice("");fieldOpen(false);kakaoSettings(false);
    $("r10PlacePanel").hidden=false;document.body.dataset.placeOpen="true";press(isKakao?"r10KakaoPlace":"r10Place",true);press(isKakao?"r11KakaoExplore":"r6Default",false);
    $("r10PlaceQuery").value="";$("r10PlaceResults").replaceChildren();$("r10PlaceStatus").textContent="장소를 검색하거나 주변 업종을 골라 보세요.";placeCat="";placeLimit=8;placeFocus=null;
    $("r10PlacePanel").querySelectorAll("[data-place-cat]").forEach(b=>b.setAttribute("aria-pressed","false"));
    $("query").focus({preventScroll:true});
    getPlaceIndex().catch(()=>{});resize();
  }
  function focusPlace(p,b){
    if(!map||!firstTile)return;
    fitAttempts = 0;
    if(placeMarker)placeMarker.setMap(null);
    $("r10PlaceResults").querySelectorAll("button.r10-place-result").forEach(v=>v.setAttribute("aria-pressed",String(v===b)));
    if(isKakao){
      const canvas=document.createElement("canvas");canvas.width=canvas.height=88;const ctx=canvas.getContext("2d");ctx.fillStyle="#FF2D87";ctx.beginPath();ctx.arc(44,44,39,0,Math.PI*2);ctx.fill();ctx.strokeStyle="white";ctx.lineWidth=6;ctx.stroke();ctx.fillStyle="white";ctx.beginPath();ctx.arc(44,44,11,0,Math.PI*2);ctx.fill();
      placeMarker=new maps.Marker({map,position:pos(p.coords),title:p.name,zIndex:15,image:new maps.MarkerImage(canvas.toDataURL(),new maps.Size(44,44),{offset:new maps.Point(22,22)})});map.setLevel(3);
    }else{
      placeMarker=new maps.Marker({map,position:pos(p.coords),title:p.name,zIndex:15,icon:{content:'<svg class="search-pin" width="22" height="30" viewBox="0 0 22 30" aria-hidden="true"><path d="M11 29C11 29 2 18.6 2 11a9 9 0 0 1 18 0c0 7.6-9 18-9 18z" fill="#FF2D87" stroke="#fff" stroke-width="2"/><circle cx="11" cy="11" r="3.4" fill="#fff"/></svg>',anchor:new maps.Point(11,29)}});
      map.setZoom(Math.max(map.getZoom(),/-geocoder$/.test(p.source||"")?17:16));
    }
    map.setCenter(pos(p.coords));
    searchPlace=p;
    showSearchParcel(p);
    scheduleRender();
  }
  async function runPlace(){
    if(!map||!firstTile||$("r10PlacePanel").hidden)return;
    const q=$("r10PlaceQuery").value.trim(),cat=placeCat,seq=++placeSeq;
    const result=$("r10PlaceResults"),status=$("r10PlaceStatus");result.replaceChildren();removePlacePins();if(placeMarker){placeMarker.setMap(null);placeMarker=null;}
    clearSearchParcel();searchPlace=null;
    if(!q&&!cat){status.textContent="장소를 검색하거나 주변 업종을 골라 보세요.";return;}
    if(q&&!cat&&window.YogiPlaceIndex.norm(q).length<2){status.textContent="두 글자 이상 입력해 주세요.";return;}
    status.textContent="주소·장소 확인 중…";$("placeSource").hidden=true;$("placeLiveSource").hidden=true;
    let out=null,covered=true,liveLookup=false;
    // Search is independent of the basemap. On Naver load the shared Kakao lookup SDK.
    if(q&&!cat){
      try{
        if(!window.YogiLocationSearch)throw Error("검색 모듈 없음");
        const matches=await window.YogiLocationSearch.places(q,isKakao?maps:undefined,{center:placeCenter()});
        if(matches.length){out={total:matches.length,results:matches.slice(0,placeLimit),ambiguous:!!matches.ambiguous};liveLookup=true;}
      }catch{
        if(seq===placeSeq&&!$("r10PlacePanel").hidden&&open)
          status.textContent="검색에 연결하지 못했어요. 다시 검색해 주세요.";
        return;
      }
      if(seq!==placeSeq||$("r10PlacePanel").hidden||!open)return;
    }
    const center=placeFocus||placeCenter();placeFocus=center;
    if(!out){
      let data;try{data=await getPlaceIndex();}catch{if(seq===placeSeq)status.textContent="장소 정보를 불러오지 못했어요. ‘찾기’를 다시 눌러 주세요.";return;}
      if(seq!==placeSeq||$("r10PlacePanel").hidden||!open)return;
      covered=data.dataset.anchors.some(a=>window.YogiPlaceIndex.distance(a,center)<=data.dataset.radius-1000);
      out=window.YogiPlaceIndex.search(data.index,{q,category:cat,center,limit:placeLimit});
    }
    $("placeSource").hidden=liveLookup;$("placeLiveSource").hidden=!liveLookup;$("placeLiveSource").textContent=out.results[0]&&out.results[0].source==="yogi-landmark"?"주요 장소 목록 · 대략 위치":"주소 데이터: 네이버";status.textContent=out.ambiguous?"‘"+q+"’ 이름이 여러 지역에 있어요. 어느 곳인가요?":(cat?"반경 1km · ":"검색 결과 ")+out.total+"곳"+(out.total>placeLimit?" · "+placeLimit+"곳 표시":"")+(primaryPlace&&!cat&&out.results.length>1?(/-geocoder$/.test(out.results[0].source||"")?" · 첫 결과를 표시했어요. 다른 곳은 목록에서 고르세요":" · 목록에서 장소를 골라 주세요"):"")+(cat&&!covered?" · 일부 지역은 정보가 없어요":"");
    if(!out.results.length){if(primaryPlace)onLocation(null);result.textContent=cat&&!covered?"이 위치는 업종 정보가 없을 수 있어요. 장소 이름으로 검색해 보세요.":"일치하는 장소가 없어요. 다른 검색어로 찾아보세요.";return;}
    const cards=[];
    for(const p of out.results){
      const b=document.createElement("button");b.type="button";b.className="r10-place-result";b.setAttribute("aria-pressed","false");
      const n=document.createElement("strong");n.textContent=p.name;const d=document.createElement("span");d.textContent=p.category+(cat?" · "+p.distance+"m":p.distanceKm!=null?" · "+(p.distanceKm<1?"1km 안":Math.round(p.distanceKm)+"km"):"");const addr=document.createElement("small");addr.textContent=p.address;
      b.append(n,d);if(p.address!==p.name)b.append(addr);b.onclick=()=>{if(primaryPlace)onLocation(p.coords);focusPlace(p,b)};result.append(b);cards.push({p,b});
    }
    // Group close place results; a marker selects its corresponding visible card.
    const groups=[];
    for(const it of cards){const g=groups.find(g=>distance(g[0].p.coords,it.p.coords)<(cat?75:120));if(g)g.push(it);else groups.push([it]);}
    for(const g of groups){const {p,b}=g[0],label=g.length>1?String(g.length):"•";let m;
      if(isKakao){const c=document.createElement("canvas");c.width=c.height=48;const ctx=c.getContext("2d");ctx.fillStyle="#326778";ctx.beginPath();ctx.arc(24,24,20,0,Math.PI*2);ctx.fill();ctx.strokeStyle="white";ctx.lineWidth=3;ctx.stroke();ctx.fillStyle="white";ctx.font="bold 25px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(label,24,25);m=new maps.Marker({map,position:pos(p.coords),title:p.name,image:new maps.MarkerImage(c.toDataURL(),new maps.Size(24,24),{offset:new maps.Point(12,12)}),zIndex:6});}
      else m=new maps.Marker({map,position:pos(p.coords),title:p.name,icon:{content:'<span class="r11-result-pin">'+label+'</span>',anchor:new maps.Point(12,12)},zIndex:6});
      addListener(m,"click",()=>{if(primaryPlace)onLocation(p.coords);focusPlace(p,b);b.scrollIntoView({block:"nearest",inline:"nearest"});});placeMarkers.push(m);
    }
    host.dataset.placePins=String(placeMarkers.length);
    // Addresses resolve to one spot; show the best match at once. Same-name places stay a choice.
    if(out.ambiguous&&!cat){if(primaryPlace)onLocation(null);result.scrollTop=0;}
    else if(primaryPlace&&!cat&&(cards.length===1||(cards.length>1&&/-geocoder$/.test(cards[0].p.source||"")))){
      const {p,b}=cards[0];
      onLocation(p.coords);
      focusPlace(p,b);
    }
    else if(cat){resize();if(isKakao)map.setLevel(host.clientWidth<600?6:5);else map.setZoom(host.clientWidth<600?13:14);map.setCenter(pos(center));scheduleRender();}
    else if(cards.length){const pts=cards.map(it=>it.p.coords);const first=pos(pts[0]);const bb=isKakao?new maps.LatLngBounds():new maps.LatLngBounds(first,first);pts.forEach(x=>bb.extend(pos(x)));if(pts.every(x=>distance(x,pts[0])<1)){map.setCenter(first);if(isKakao)map.setLevel(4);else map.setZoom(15);}else if(isKakao)map.setBounds(bb,50,50,50,100);else map.fitBounds(bb,{top:50,right:100,bottom:50,left:50});scheduleRender();}
    if(placeKeep){const k=cards.find(it=>it.p.name===placeKeep.name&&String(it.p.coords)===String(placeKeep.coords));placeKeep=null;if(k){if(primaryPlace)onLocation(k.p.coords);focusPlace(k.p,k.b)}}
    if(out.total>placeLimit&&placeLimit<40){const more=document.createElement("button");more.className="r10-place-more";more.type="button";more.textContent="더 보기";more.onclick=()=>{const kept=cards.find(it=>it.b.getAttribute("aria-pressed")==="true");placeKeep=kept?kept.p:null;placeLimit=Math.min(40,placeLimit+8);runPlace();};result.append(more);}
  }
  let placeKeep=null;
  function typedPlace(){
    placeKeep=null;placeCat="";placeLimit=8;placeFocus=null;$("r10PlacePanel").querySelectorAll("[data-place-cat]").forEach(b=>b.setAttribute("aria-pressed","false"));
    clearTimeout(placeTimer);placeSeq++;if(!placeComposing)placeTimer=setTimeout(runPlace,180);
  }
  function fieldOpen(open){$("r7NaverTools").hidden=!open;$("r8Field").setAttribute("aria-expanded",String(open));}
  function applyField(action){
    if(!map||!firstTile)return;if(action!=="roadpick"&&action!=="road")closeRoad();closePlace();clearNearby();
    if(custom){switchNaver(action);return;}
    fieldOpen(action!=="road"&&action!=="roadpick");const row=byId.get(selected);
    if(action==="satellite"){setType(!sky);return;}
    if(action==="parcel"){if(!naverLayers.has("r7Parcel")){if(row)map.setCenter(pos(row.coords));if(map.getZoom()<16)map.setZoom(16);}naverLayer("r7Parcel",maps.CadastralLayer);}
    if(action==="traffic")naverLayer("r7Traffic",maps.TrafficLayer);
    if(action==="roadpick"||action==="road")beginRoadPick();
  }
  function nearby(){if(!map||!firstTile)return;
    if($("r6Nearby").getAttribute("aria-pressed")==="true"){clearNearby();notice("");return;}
    clearNearby();press("r6Nearby",true);const seq=++querySeq;
    if(!maps.services?.Places){press("r6Nearby",false);notice("장소 검색을 연결하지 못했어요. 잠시 후 다시 눌러 주세요.");return;}
    const selectedRow=byId.get(selected); const center=selectedRow?pos(selectedRow.coords):map.getCenter();map.setCenter(center);map.setLevel(6);notice("선택한 위치 1km 안 주차장 확인 중");
    new maps.services.Places().categorySearch("PK6",(data,code)=>{
      if(seq!==querySeq||!open||!map)return;
      if(code!==maps.services.Status.OK){press("r6Nearby",false);notice(code===maps.services.Status.ZERO_RESULT?"1km 안에 주차장이 없어요.":"주차장을 찾지 못했어요. 다시 눌러 주세요.");return;}
      const canvas=document.createElement("canvas");canvas.width=canvas.height=52;const ctx=canvas.getContext("2d");ctx.fillStyle="#326778";ctx.beginPath();ctx.arc(26,26,24,0,Math.PI*2);ctx.fill();ctx.strokeStyle="#fff";ctx.lineWidth=3;ctx.stroke();ctx.fillStyle="#fff";ctx.font="bold 28px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText("P",26,27);
      const image=new maps.MarkerImage(canvas.toDataURL(),new maps.Size(26,26),{offset:new maps.Point(13,13)});
      nearbyMarkers=data.slice(0,15).map(x=>{const m=new maps.Marker({map,position:new maps.LatLng(Number(x.y),Number(x.x)),image,title:x.place_name,zIndex:0});maps.event.addListener(m,"click",()=>notice(x.place_name+" · "+(x.road_address_name||x.address_name||"카카오 장소")));return m;});
      notice("선택 위치 1km · 주차장 "+nearbyMarkers.length+"곳 (카카오 장소)");
    },{location:center,radius:1000,size:15,sort:maps.services.SortBy.DISTANCE});
  }
  function showRoad(chosen){if(!map||!firstTile)return;notice("");
    const selectedRow=byId.get(selected),point=chosen||(selectedRow?pos(selectedRow.coords):map.getCenter());
    const seq=++roadSeq; $("r6RoadPanel").hidden=false;press("r6Roadview",true);press("r11Road",true);$("r6RoadStatus").textContent="주변 100m 로드뷰 확인 중";
    try{new maps.RoadviewClient().getNearestPanoId(point,100,pano=>{if(seq!==roadSeq||!open)return;
      if(!pano){$("r6RoadStatus").textContent="주변 100m 안에 로드뷰가 없어요. 지도를 옮겨 다시 눌러 주세요.";return;}
      try{roadview=new maps.Roadview($("r6RoadCanvas"));roadListener=addListener(roadview,"init",()=>{$("r6RoadStatus").textContent="카카오 로드뷰 · 촬영 시점과 지금 모습은 다를 수 있어요.";});roadview.setPanoId(pano,point);
      setTimeout(()=>{if(seq===roadSeq&&$("r6RoadStatus").textContent.includes("확인 중"))$("r6RoadStatus").textContent="로드뷰가 늦어지고 있어요. 다시 눌러 주세요.";},12000);
      }catch(e){$("r6RoadStatus").textContent="로드뷰를 표시하지 못했어요. 잠시 후 다시 눌러 주세요.";}
    });}catch(e){$("r6RoadStatus").textContent="로드뷰를 불러오지 못했어요. 잠시 후 다시 눌러 주세요.";}
  }
  bindLater();
  function mapMessage(t){const e=$("r11MapMessage");e.textContent=t;e.hidden=!t;}
  function locateUser(){if(!map||!firstTile)return;const seq=++locateSeq;if(!navigator.geolocation){mapMessage("이 브라우저에서는 내 위치를 찾을 수 없어요. 지역을 직접 검색해 주세요.");return;}mapMessage("위치 확인 중");navigator.geolocation.getCurrentPosition(v=>{if(seq!==locateSeq||!open||!map)return;clearNearby();closeRoad();const p=pos([v.coords.latitude,v.coords.longitude]);if(locationMarker)locationMarker.setMap(null);locationMarker=new maps.Marker({map,position:p,title:"내 위치",zIndex:30});if(isKakao)map.setLevel(4);else map.setZoom(15);map.setCenter(p);scheduleRender();mapMessage("내 위치 · 정확도 약 "+Math.round(v.coords.accuracy)+"m");},e=>{if(seq===locateSeq)mapMessage(e.code===1?"위치 권한이 꺼져 있어요. 브라우저 설정에서 위치를 허용해 주세요.":"현재 위치를 찾지 못했어요. 다시 눌러 주세요.");},{enableHighAccuracy:false,timeout:8000,maximumAge:30000});}
  function kakaoSettings(v){$("r11KakaoTools").hidden=!v;$("r11KakaoSettings").setAttribute("aria-expanded",String(v));}
  function bindLater(){queueMicrotask(()=>{bind("r11Road",beginRoadPick);bind("r12RoadAgain",pickAgain);bind("r12RoadHere",()=>chooseRoadPoint(map.getCenter()));bind("r12RoadCancel",closeRoad);document.addEventListener("keydown",e=>{if(e.key==="Escape"&&roadPick){closeRoad();$("r11Road").focus();}});bind("r11Locate",locateUser);bind("r11KakaoExplore",()=>{kakaoSettings(false);clearNearby();closeRoad();});bind("r11KakaoSettings",()=>kakaoSettings($("r11KakaoTools").hidden));bind("r11KakaoSat",()=>{setType(!sky);press("r11KakaoSat",sky);});bind("r6Parcel",()=>layer("r6Parcel",maps.MapTypeId.USE_DISTRICT));bind("r6Traffic",()=>layer("r6Traffic",maps.MapTypeId.TRAFFIC));bind("r6Nearby",nearby);bind("r6Roadview",beginRoadPick);bind("r6RoadClose",closeRoad);bind("r7Parcel",()=>applyField("parcel"));bind("r7Traffic",()=>applyField("traffic"));bind("r7Roadview",beginRoadPick);bind("r8Satellite",()=>applyField("satellite"));bind("r8Field",()=>fieldOpen($("r7NaverTools").hidden));bind("r10Place",togglePlace);bind("r10KakaoPlace",togglePlace);bind("r10PlaceClose",closePlace);bind("placeCloseVisible",closePlace);$("r10PlaceForm").onsubmit=e=>{e.preventDefault();clearTimeout(placeTimer);runPlace();};$("r10PlaceQuery").oncompositionstart=()=>{placeComposing=true;};$("r10PlaceQuery").oncompositionend=()=>{placeComposing=false;typedPlace();};$("r10PlaceQuery").oninput=typedPlace;$("r10PlacePanel").addEventListener("keydown",e=>{if(e.key==="Escape"){closePlace();$(isKakao?"r10KakaoPlace":"r10Place").focus();}});$("r10PlacePanel").querySelectorAll("[data-place-cat]").forEach(b=>{b.onclick=()=>{clearTimeout(placeTimer);placeCat=b.dataset.placeCat;placeFocus=placeCenter();placeLimit=8;$("r10PlaceQuery").value="";$("r10PlacePanel").querySelectorAll("[data-place-cat]").forEach(x=>x.setAttribute("aria-pressed",String(x===b)));runPlace();};});bind("r8Nearby",publicNearby);bind("r9KakaoPoi",publicNearby);bind("r9Parking",()=>{poiKind="parking";renderPublicPoi();});bind("r9Bus",()=>{poiKind="bus";renderPublicPoi();});bind("r6Default",()=>{closeRoad();fieldOpen(false);clearNearby();});bind("r23Style",()=>switchNaver());});}

  const providerName = isKakao ? "카카오 지도" : "네이버 지도";
  let open = false, generation = 0, pending = false, state = "idle";
  let maps = null, map = null, sdkPromise = null, firstTile = false, fitted = false, fittedKey = null;
  let tileTimer = null, renderFrame = null, resizeFrame = null, deferredFocus = null;
  let rows = [], byId = new Map(), groups = [], selected = null, sky = false;
  let cameraDirty = false;
  let lastViewportSignature = null, markerRecords = new Map(), mapListeners = [];
  const icons = new Map();
  const valid = r => r && r.id != null && Array.isArray(r.coords) &&
    r.coords.length === 2 && r.coords.every(Number.isFinite) &&
    Math.abs(r.coords[0]) <= 90 && Math.abs(r.coords[1]) <= 180;
  const bind = (id, fn) => {if ($(id)) $(id).onclick = fn;};
  const setStatus = (str, value) => {
    status.textContent = str;
    status.dataset.state = value;
    const feedback=$("mapConnection");if(feedback){feedback.hidden=value!=="fallback"&&value!=="loading";$("mapConnectionTitle").textContent=value==="loading"?"지도를 불러오는 중":"지도를 연결하지 못했어요";$("mapConnectionText").textContent=value==="loading"?"잠시만 기다려 주세요.":"‘다시 연결’을 누르거나 다른 지도를 써 보세요.";$("mapConnectRetry").hidden=value!=="fallback";$("mapAlternate").hidden=value!=="fallback";}
    state = value;
  };
  const point = (a, b) => new maps.Point(a, b);
  const pos = a => new maps.LatLng(a[0], a[1]);
  const addListener = (obj, event, fn) => {
    if (isKakao) {
      maps.event.addListener(obj, event, fn);
      return () => maps.event.removeListener(obj, event, fn);
    }
    const token = maps.Event.addListener(obj, event, fn);
    return () => maps.Event.removeListener(token);
  };
  function load() {
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise(async (resolve, reject) => {
      let script, done = false, timer;
      const callback = "__yogiNaverMapReady";
      const finish = (err, value) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (!isKakao) delete window[callback];
        if (err) {
          script?.remove();
          reject(err);
        } else resolve(value);
      };
      timer = setTimeout(() => finish(Error("SDK timeout")), 12000);
      try {
        if (isKakao && window.kakao?.maps?.Map) return finish(null, window.kakao.maps);
        const config = await fetch(isKakao ? "map-config.json" : "naver-map-config.json", {cache:"no-store"});
        if (!config.ok) throw Error("config unavailable");
        const json = await config.json();
        const key = isKakao ? json.appKey : json.clientId;
        if (typeof key !== "string" || !(isKakao ? /^[A-Za-z0-9]{32}$/ : /^[A-Za-z0-9_-]{3,128}$/).test(key)) {
          throw Error("invalid public browser key");
        }
        if (done) return;
        script = document.createElement("script");
        script.async = true;
        script.onerror = () => finish(Error("SDK failed"));
        if (isKakao) {
          script.src = "https://dapi.kakao.com/v2/maps/sdk.js?" + new URLSearchParams({appkey:key,autoload:"false",libraries:"services"});
          script.onload = () => {
            try {window.kakao.maps.load(() => {
              const sdk = window.kakao.maps;
              finish(sdk?.Map ? null : Error("SDK incomplete"), sdk);
            });} catch (e) {finish(e);}
          };
        } else {
          // Avoid reusing a half-initialized Naver SDK following authentication failure.
          window.navermap_authFailure = () => {
            if (!done) finish(Error("Naver authorization failed"));
            else if (map && open) {
              sdkPromise = null;
              fallback();
            }
          };
          window[callback] = () => {
            const waitForMap = () => {
              if (done) return;
              const sdk = window.naver?.maps;
              if (typeof sdk?.Map === "function" && (custom||typeof sdk.Panorama==="function")) finish(null, sdk);
              else setTimeout(waitForMap, 50);
            };
            waitForMap();
          };
          script.src = "https://oapi.map.naver.com/openapi/v3/maps.js?" + new URLSearchParams({ncpKeyId:key,callback}) + "&submodules=" + (custom?"gl,geocoder":"panorama,geocoder") /* commas must stay literal: the SDK reads %2C as one module name */;
        }
        document.head.append(script);
      } catch (e) {finish(e);}
    }).catch(e => {sdkPromise = null; throw e;});
    return sdkPromise;
  }
  // Rendering geometry is projected by the chosen provider; no private tile URLs.
  function contains(b,coords) {
    return isKakao ? b.contain(pos(coords)) : b.hasLatLng(pos(coords));
  }
  function project(coords) {
    const p = map.getProjection();
    return isKakao ? p.containerPointFromCoords(pos(coords)) : p.fromCoordToOffset(pos(coords));
  }
  function resize() {
    if (!open || !map || host.hidden || !host.clientWidth || !host.clientHeight) return;
    if (!isKakao && !firstTile) return;
    const center = map.getCenter();
    if (isKakao) map.relayout();
    else {const sz=map.getSize();if(sz.width!==host.clientWidth||sz.height!==host.clientHeight)map.setSize(new maps.Size(host.clientWidth, host.clientHeight));else return;}
    map.setCenter(center);
    cameraDirty = false;
    scheduleRender();
  }
  /* 1220w: 첫 진입은 공간이 가장 많이 모인 곳(반경 25km)으로 — 울산~부산 전체를 펼치면 핀이 흩어져 보임. '전체' 버튼은 모두 보기 */
  let firstFitDone=false;
  function densest(gs){
    const km=(a,b)=>Math.hypot((a[0]-b[0])*111,(a[1]-b[1])*111*Math.cos(a[0]*Math.PI/180));
    let best=null;for(const g of gs){const near=gs.filter(h=>km(g.coords,h.coords)<=25),n=near.reduce((t,h)=>t+h.rows.length,0);if(!best||n>best.n)best={n,near};}
    return best&&best.near.length<gs.length?best.near:gs;
  }
  /* 1220w_C: 휴대폰은 지도 위에 검색줄·오른쪽 버튼·아래 시트가 떠 있음 → 핀이 가리지 않게 보이는 영역 기준으로 맞춤 */
  function insets(){try{return (!isKakao&&window.YJInsets&&window.YJInsets())||null}catch{return null}}
  function centerIn(lat,lng,ins){if(!ins){map.setCenter(new maps.LatLng(lat,lng));return}
    const merc=v=>Math.log(Math.tan(Math.PI/4+v*Math.PI/360))/(2*Math.PI);const W=256*Math.pow(2,map.getZoom());
    const dx=(ins.r-ins.l)/2,dy=(ins.b-ins.t)/2;const my=merc(lat)-dy/W,mx=lng+dx/W*360;
    map.setCenter(new maps.LatLng(180/Math.PI*(2*Math.atan(Math.exp(2*Math.PI*my))-Math.PI/2),mx))}
  function fit(all) {
    if (!map || !groups.length) return;
    if(!firstTile){fitPending=true;return;}
    fitted = true; fitPending=false; fitAttempts=0; fittedKey = groupKey();
    const groupsAll = groups, useGroups = (all===true||firstFitDone) ? groupsAll : densest(groupsAll);
    firstFitDone = true;
    { const groups = useGroups;
    if (groups.length === 1) {
      map.setCenter(pos(groups[0].coords));
      if (isKakao) map.setLevel(3);
      else {map.setZoom(groups[0].rows&&groups[0].rows.every(r=>r.approx===true)?14:16); const ins=insets(); if(ins) centerIn(groups[0].coords[0],groups[0].coords[1],ins);}
    } else {
      const first = pos(groups[0].coords);
      const b = isKakao ? new maps.LatLngBounds() : new maps.LatLngBounds(first,first);
      for (const g of groups) b.extend(pos(g.coords));
      if (isKakao) map.setBounds(b, 68, 68, 74, 68);
      else {
        // Fit after GL tiles and layout are ready. Use explicit Mercator range
        // so GL fractional zoom cannot crop the bounding box on narrow screens.
        const lat=groups.map(g=>g.coords[0]),lng=groups.map(g=>g.coords[1]);
        const merc=v=>Math.log(Math.tan(Math.PI/4+v*Math.PI/360))/(2*Math.PI);
        const y0=merc(Math.min(...lat)),y1=merc(Math.max(...lat));
        const xspan=(Math.max(...lng)-Math.min(...lng))/360;
        const yspan=y1-y0;
        const padX=Math.min(300,Math.max(150,host.clientWidth*.28)),padY=Math.min(260,Math.max(150,host.clientHeight*.3));/* 1220w: 핀 글자(가로 ~120px)가 가장자리·버튼에 걸리지 않게 여백 넉넉히 */
        const ins=insets();
        const z=ins?Math.min(Math.log2(Math.max(32,host.clientWidth-ins.l-ins.r-150)/(256*Math.max(xspan,1e-9))),Math.log2(Math.max(32,host.clientHeight-ins.t-ins.b-80)/(256*Math.max(yspan,1e-9))))
          :Math.min(Math.log2(Math.max(32,host.clientWidth-padX)/(256*Math.max(xspan,1e-9))),Math.log2(Math.max(32,host.clientHeight-padY)/(256*Math.max(yspan,1e-9))));
        const cy=180/Math.PI*(2*Math.atan(Math.exp(2*Math.PI*(y0+y1)/2))-Math.PI/2);
        map.setCenter(new maps.LatLng(cy,(Math.min(...lng)+Math.max(...lng))/2));
        map.setZoom(Math.max(6,Math.min(16,Math.floor(z))));
        if(ins) centerIn(cy,(Math.min(...lng)+Math.max(...lng))/2,ins);
        fitAttempts=useGroups===groupsAll?3:0;
      }
    }
    }
    scheduleRender();
  }
  // R13: the result set the camera was last fitted to; a new search/filter result refits (search should focus, not stay wide).
  function groupKey(){return groups.map(g=>g.rows.map(r=>r.id).join("+")).sort().join(",");}
  function setType(next) {
    if(custom)return;
    sky = next;press("r8Satellite",sky);
    if ($( "roadMap")) $("roadMap").setAttribute("aria-pressed", String(!sky));
    if ($( "skyMap")) $("skyMap").setAttribute("aria-pressed", String(sky));
    if (!map) return;
    map.setMapTypeId(sky ? maps.MapTypeId.HYBRID : isKakao ? maps.MapTypeId.ROADMAP : maps.MapTypeId.NORMAL);
    try { host.classList.toggle("map-calm", !sky && !isKakao); } catch {}
    try { restyleParcels(); } catch {}
    scheduleRender();
  }
  function zoom(inward, anchor) {
    if (!map) return;
    if (isKakao) {
      const min = sky ? 0 : 1;
      const next = Math.max(min, Math.min(14, map.getLevel() + (inward ? -1 : 1)));
      if (anchor) map.setCenter(pos(anchor));
      map.setLevel(next);
    } else {
      const next = Math.max(6, Math.min(21, map.getZoom() + (inward ? 1 : -1)));
      if (anchor) map.setCenter(pos(anchor));
      map.setZoom(next);
    }
    scheduleRender();
  }
  function canZoomIn() {
    return isKakao ? map.getLevel() > (sky ? 0 : 1) : map.getZoom() < 21;
  }
  bind("roadMap", () => setType(false));
  bind("skyMap", () => setType(true));
  bind("zoomIn", () => zoom(true));
  bind("zoomOut", () => zoom(false));
  bind("fitMap", ()=>fit(true));
  if (chooser) {
    chooser.value = provider;
    /* 1220w_C: 지도사가 하나뿐이면 선택 칸 자체를 숨김(빈칸 방지) */
    if (chooser.options.length < 2) { const l = chooser.closest("label"); if (l) l.hidden = true; if ($("mapAlternate")) $("mapAlternate").dataset.single = "1"; }
    chooser.addEventListener("change", () => {
      const next = chooser.value === "naver" ? "naver" : "kakao";
      if (next === provider) return;
      const u = new URL(window.location.href);
      u.searchParams.set("provider", next);
      // This deliberate full navigation prevents a second provider SDK
      // loading or retaining hidden map billable requests in the document.
      u.searchParams.set("view", "map");
      window.location.assign(u.href);
    });
  }
  // R16: far away (zoom < 13) a space is a small dot, its price pill appears when you come closer or select it.
  const farZoom = () => { try { return isKakao ? map.getLevel() > 9 : map.getZoom() < 9; } catch { return false; } };
  function dotIcon() {
    const k = "__dot"; if (icons.has(k)) return icons.get(k);
    const c = document.createElement("canvas"), ctx = c.getContext("2d"), w = 18, h = 18; c.width = w*2; c.height = h*2; ctx.scale(2,2);
    ctx.shadowColor = "rgba(20,20,22,.25)"; ctx.shadowBlur = 3; ctx.shadowOffsetY = 1;
    ctx.beginPath(); ctx.arc(9, 9, 6.5, 0, Math.PI*2); ctx.fillStyle = "#FF2D87"; ctx.fill();
    ctx.shadowColor = "transparent"; ctx.lineWidth = 2; ctx.strokeStyle = "#fff"; ctx.stroke();
    const url = c.toDataURL("image/png"), size = new maps.Size(w,h), anchor = point(9,9);
    const image = isKakao ? new maps.MarkerImage(url,size,{offset:anchor}) : {url,size,scaledSize:size,anchor};
    icons.set(k, image); return image;
  }
  function icon(text, active, cluster) {
    if (!active && !cluster && farZoom()) return dotIcon();
    const key = JSON.stringify([text,active,cluster]);
    if (icons.has(key)) return icons.get(key);
    const c = document.createElement("canvas"), ctx = c.getContext("2d");
    // R16: compact pill with an attached tail (was 34px tall with a detached 5px tail).
    ctx.font = "700 12.5px sans-serif";
    if (active) ctx.font = "800 14px sans-serif";
    const w = Math.max(52, Math.min(176, Math.ceil(ctx.measureText(text).width) + (active ? 28 : 22))), ph = active ? 34 : 27, tail = active ? 7 : 6, h = ph + tail + 6;
    c.width = w*2; c.height = h*2;
    ctx.scale(2,2);
    const fill = active ? "#FF2D87" : cluster ? "#141416" : "#fff", line = active ? "#141416" : cluster ? "#fff" : "#FF2D87";/* 1220w: 선택 = 핑크 채움 + 먹색 테두리, 살짝 크게 *//* 12/20 시안1: 기본=흰 바탕+핑크 테두리, 선택=먹색+핑크 테두리 */
    const x0 = 2, y0 = 2, x1 = w-2, y1 = y0+ph, r = ph/2, cx = w/2;
    ctx.beginPath();
    ctx.moveTo(x0+r, y0); ctx.lineTo(x1-r, y0); ctx.arc(x1-r, y0+r, r, -Math.PI/2, Math.PI/2);
    ctx.lineTo(cx+tail, y1); ctx.lineTo(cx, y1+tail); ctx.lineTo(cx-tail, y1);
    ctx.lineTo(x0+r, y1); ctx.arc(x0+r, y0+r, r, Math.PI/2, Math.PI*1.5); ctx.closePath();
    ctx.shadowColor = "rgba(20,20,22,.18)"; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
    ctx.fillStyle = fill; ctx.fill();
    ctx.shadowColor = "transparent"; ctx.strokeStyle = line; ctx.lineWidth = active ? 3 : cluster ? 1.5 : 2; ctx.stroke();
    ctx.fillStyle = active ? "#141416" : cluster ? "#fff" : "#141416";
    ctx.font = active ? "800 14px sans-serif" : "700 12.5px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, cx, y0 + ph/2 + 0.5, w-14);
    const url = c.toDataURL("image/png"), size = new maps.Size(w,h), anchor = point(w/2,h-4);
    const image = isKakao ? new maps.MarkerImage(url,size,{offset:anchor}) : {url,size,scaledSize:size,anchor};
    if (icons.size >= 256) icons.delete(icons.keys().next().value);
    icons.set(key,image);
    return image;
  }
  function removeRecord(key) {
    const rec = markerRecords.get(key);
    if (!rec) return;
    rec.detach(); rec.marker.setMap(null); markerRecords.delete(key);
  }
  /* R57: 공개 뷰(spaces_public) 공간은 좌표가 소수 2자리(약 1km 단위)라 정확한 자리가 아님 → 핀 밑에 반경을 함께 그려 '이 근처'로 보이게 */
  const approxCircles = new Map();
  function syncApprox(visibleGroups) {
    const want = new Set();
    for (const g of visibleGroups) {
      if (!g.rows.length || !g.rows.every(r => r.approx === true)) continue;
      want.add(g.key);
      if (approxCircles.has(g.key)) continue;
      try {
        const opts = {map, center:pos(g.coords), radius:800, strokeWeight:1, strokeColor:"#FF2D87", strokeOpacity:.55, fillColor:"#FF2D87", fillOpacity:.10};
        approxCircles.set(g.key, new maps.Circle(isKakao ? opts : {...opts, clickable:false}));
      } catch (_) {}
    }
    for (const [k, c] of approxCircles) if (!want.has(k)) { try { c.setMap(null); } catch (_) {} approxCircles.delete(k); }
  }
  function clearApprox() { for (const c of approxCircles.values()) { try { c.setMap(null); } catch (_) {} } approxCircles.clear(); }
  function clearMarkers() {clearApprox(); for (const k of markerRecords.keys()) { try { removeRecord(k); } catch (_) { markerRecords.delete(k); } }}
  function publishViewport(ids, force = false) {
    if ($( "visibleCount")) $("visibleCount").textContent = ids === null ? "이 화면의 공간 수를 확인하지 못했어요" : "이 화면에 " + ids.length + "개 공간";
    const signature = ids === null ? null : JSON.stringify(ids);
    if (!force && signature === lastViewportSignature) return;
    lastViewportSignature = signature;
    onViewport(ids === null ? null : [...ids]);
  }
  function groupRows() {
    const m = new Map();
    for (const r of rows) {
      const key = r.coords.join(",");
      if (!m.has(key)) m.set(key,{key,coords:r.coords,rows:[]});
      m.get(key).rows.push(r);
    }
    return [...m.values()];
  }
  function itemFor(gs) {
    const ids = gs.flatMap(x => x.rows.map(r => r.id));
    const cluster = gs.length > 1;
    const coords = cluster ? [
      gs.reduce((n,g) => n+g.coords[0],0)/gs.length,
      gs.reduce((n,g) => n+g.coords[1],0)/gs.length
    ] : gs[0].coords;
    /* 12/20 같은 건물(같은 좌표) 여러 공간: "2,000원~ · 3곳" 핀 하나. 근처 묶음(cluster)은 그대로 "N개 공간" */
    const title = ids.length > 1 ? (!cluster && formatGroup ? formatGroup(gs[0].rows) : ids.length+"개 공간") : formatPrice(gs[0].rows[0].price);
    const key = gs.map(g=>g.key).sort().join("|");
    return {key, coords, ids, title, cluster, active:ids.includes(selected)};
  }
  function desiredMarkers(visibleGroups) {
    // Only exact-coordinate duplicates are permanently grouped. Nearby
    // locations use a screen-grid cluster; a selected group has its own pin.
    const buckets = new Map(), out = [];
    for (const g of visibleGroups) {
      if (g.rows.some(r => r.id === selected)) {out.push(itemFor([g])); continue;}
      let p;
      try {p = project(g.coords);} catch (_) {p = null;}
      const key = canZoomIn() && p && Number.isFinite(p.x) && Number.isFinite(p.y)
        ? Math.floor(p.x/94)+":"+Math.floor(p.y/54) : g.key;
      if (!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push(g);
    }
    for (const gs of buckets.values()) out.push(itemFor(gs));
    return out;
  }
  function paintMarker(item) {
    let rec = markerRecords.get(item.key);
    item.far = farZoom();
    const imageChanged = !rec || rec.item.title !== item.title || rec.item.active !== item.active || rec.item.cluster !== item.cluster || rec.item.far !== item.far;
    if (!rec) {
      const image = icon(item.title,item.active,item.cluster);
      const opts = {position:pos(item.coords),title:item.title,clickable:true,map};
      const marker = isKakao ? new maps.Marker({...opts,image}) : new maps.Marker({...opts,icon:image});
      rec = {marker,item,detach:null};
      const click = () => {
        if (!open || !map) return;
        const current = rec.item, ids = current.ids.filter(id=>byId.has(id));
        if (!ids.length) return;
        if (current.cluster && canZoomIn()) zoom(true,current.coords);
        else if(roadPick){const row=byId.get(ids[0]);if(row)chooseRoadPoint(pos(row.coords));}
        else if (ids.length === 1) {onSelect(ids[0]); focus(ids[0]);}
        else onGroup(ids);
      };
      rec.detach = addListener(marker,"click",click);
      markerRecords.set(item.key,rec);
    } else {
      if (rec.item.coords.join(",") !== item.coords.join(",")) rec.marker.setPosition(pos(item.coords));
      rec.item = item;
      if (imageChanged) {
        const image = icon(item.title,item.active,item.cluster);
        if (isKakao) rec.marker.setImage(image);
        else rec.marker.setIcon(image);
      }
    }
    if (imageChanged) rec.marker.setZIndex(item.active ? 9 : 1);
  }
  function paint() {
    if (!open || !map || !firstTile || cameraDirty || !host.clientWidth || !host.clientHeight) return;
    let visibleGroups;
    try {const b = map.getBounds(); visibleGroups = groups.filter(g=>contains(b,g.coords));}
    catch (_) {return;}
    if(!isKakao && fitAttempts>0 && visibleGroups.length<groups.length && map.getZoom()>6){fitAttempts--;map.setZoom(map.getZoom()-1);return;}
    fitAttempts=0;
    publishViewport(visibleGroups.flatMap(g=>g.rows.map(r=>r.id)));
    const desired = desiredMarkers(visibleGroups);
    syncApprox(visibleGroups);
    host.dataset.visibleIds=visibleGroups.flatMap(g=>g.rows.map(r=>r.id)).join(",");host.dataset.markerIds=desired.map(x=>x.ids.join("+")).join(",");host.dataset.zoom=String(isKakao?map.getLevel():map.getZoom());
    const keys = new Set(desired.map(g=>g.key));
    for (const key of markerRecords.keys()) if (!keys.has(key)) removeRecord(key);
    for (const item of desired) paintMarker(item);
  }
  function scheduleRender() {
    if (renderFrame != null) return;
    renderFrame = requestAnimationFrame(() => {renderFrame = null; paint();});
  }
  function destroyMap() {
    clearSearchParcel(); try { clearListingParcels(); clearLotLines(); } catch {}
    locateSeq++;if(locationMarker){locationMarker.setMap(null);locationMarker=null;}mapMessage("");clearNearby(); closeRoad(); for(const v of naverLayers.values())v.setMap(null);naverLayers.clear();press("r7Parcel",false);press("r7Traffic",false);overlays.clear(); press("r6Parcel",false);press("r6Traffic",false);$("r6Bar").hidden=true;
    clearTimeout(tileTimer);
    if (renderFrame != null) {cancelAnimationFrame(renderFrame); renderFrame = null;}
    if (resizeFrame != null) {cancelAnimationFrame(resizeFrame); resizeFrame = null;}
    clearMarkers();
    /* 12/20m: 인증 실패 직후엔 지도 SDK가 반쯤 만들어진 상태라 해제가 오류를 낼 수 있음 — 무시하고 목록으로 */
    for (const detach of mapListeners) { try { detach(); } catch {} }
    mapListeners = [];
    if (map && !isKakao) { try { map.destroy(); } catch {} }
    map = null; firstTile = false; fitted = false; cameraDirty = false;fitAttempts=0;
    icons.clear(); host.replaceChildren();
  }
  function fallback() {
    destroyMap();
    host.hidden = true; mock.hidden = true; tools.hidden = true; retry.hidden = false;
    setStatus(providerName+"를 불러오지 못했어요 · 잠시 후 다시 연결해 주세요","fallback");
    publishViewport(null, true);
    try { if ($("mapAlternate") && $("mapAlternate").dataset.single) $("mapAlternate").hidden = true; document.dispatchEvent(new CustomEvent("yj-map-fail")); } catch {}
  }
  function live() {
    if (!open || !map) return;
    try { document.dispatchEvent(new CustomEvent("yj-map-live")); } catch {}
    setStatus(providerName,"live");
    if(custom){
      const vector=!!host.querySelector("canvas");
      $("r6Naver").dataset.vector=String(vector);
    }
    tools.hidden = false;
    $("r6Bar").hidden=false; $("r6Kakao").hidden=!isKakao; $("r6Naver").hidden=isKakao;
    document.body.dataset.mapProvider=provider;
    document.body.dataset.mapMode=custom?"brand":"field";
    press("r6Default",$("r10PlacePanel").hidden&&$("r8Poi").hidden);press("r11KakaoExplore",$("r10PlacePanel").hidden&&$("r8Poi").hidden);$("skyMap").hidden=custom;
    if(!isKakao&&!custom&&nextAction){const action=nextAction;nextAction=null;const u=new URL(location.href);u.searchParams.delete("field");history.replaceState(null,"",u);setTimeout(()=>applyField(action),80);}

    retry.hidden = true;
    if(pendingSearch){const q=pendingSearch;pendingSearch=null;searchLocation(q)}
    scheduleRender();
    if (deferredFocus != null) {
      const id = deferredFocus; deferredFocus = null; focus(id);
    }
  }
  async function start() {
    if (!open || pending) return;
    if (map && firstTile) {resize(); live(); return;}
    const g = ++generation;
    pending = true;
    retry.hidden = true;
    mock.hidden=true;setStatus(providerName+" 불러오는 중","loading");
    publishViewport(null,true);
    try {
      maps = await load();
      if (!open || g !== generation) return;
      if (!map) {
        host.hidden = false; mock.hidden = true;
        const restored=savedCamera;savedCamera=null;
        const center = pos(restored?.coords||[35.539,129.311]);
        try { host.classList.toggle("map-calm", !isKakao && !sky); } catch {}
        map = isKakao ? new maps.Map(host,{center,level:8,keyboardShortcuts:{speed:5}})
          : new maps.Map(host,{center,zoom:restored?.zoom||10,minZoom:6,maxZoom:21,keyboardShortcuts:true,...(custom?{gl:true,customStyleId}:{})});
        const created = map; window.YJMapRef = { map, maps, isKakao, focus: id => focus(id) };
        mapListeners.push(addListener(map,"dragstart",()=>{if($("r6Nearby").getAttribute("aria-pressed")==="true"||$("r8Nearby").getAttribute("aria-pressed")==="true"||$("r9KakaoPoi").getAttribute("aria-pressed")==="true"){clearNearby();notice("지도를 옮겼어요. 주변 시설을 다시 눌러 찾아 주세요.");}}));
        const invalidate = () => {
          if (map !== created || !open) return;
          cameraDirty = true; publishViewport(null);
        };
        for (const event of ["dragstart","zoom_changed","bounds_changed"])
          mapListeners.push(addListener(map,event,invalidate));
        mapListeners.push(addListener(map,"idle",() => {
          if (map !== created) return;
          cameraDirty = false; scheduleRender(); try { refreshListingParcels(); } catch {} try { refreshLotLines(); } catch {}
        }));
        mapListeners.push(addListener(map,"tilesloaded",() => {
          if (map !== created) return;
          const initial=!firstTile;firstTile = true; cameraDirty = false; clearTimeout(tileTimer); if(initial && !restored){resize();if(groups.length)fit();}else if(initial&&restored){fitted=true;fitPending=false;} live();
        }));
      } else {
        host.hidden = false; mock.hidden = true;
      }
      resize();
      if (!fitted && groups.length && !savedCamera && firstTile) fit();
      if (sky) setType(true);
      if (firstTile) live();
      else tileTimer = setTimeout(() => {if (open && g === generation && !firstTile) fallback();},15000);
    } catch (e) {if (open && g === generation) {host.dataset.error=String(e?.message||"map");fallback();}}
    finally {if (g === generation) pending = false;}
  }
  function focus(id) {
    closePlace();
    if($("r6Nearby").getAttribute("aria-pressed")==="true"||$("r8Nearby").getAttribute("aria-pressed")==="true"||$("r9KakaoPoi").getAttribute("aria-pressed")==="true"){clearNearby();notice("");}
    const r = byId.get(id);
    if (!r) return;
    if (!open || !map || !firstTile) {deferredFocus = id; return;}
    // An explicit selection supersedes pending full-extent zoom retries.
    fitAttempts = 0;
    // Map panel and mobile bottom sheet are independent layout siblings.
    // Centering here makes a card-selected pin visible within the actual map.
    if (isKakao && map.getLevel()>5) map.setLevel(5);
    if (!isKakao && map.getZoom()<13) map.setZoom(13);
    const ins=insets(); if(ins) centerIn(r.coords[0],r.coords[1],ins); else map.setCenter(pos(r.coords));
    scheduleRender();
  }
  retry.onclick = start;
  if($("mapConnectRetry"))$("mapConnectRetry").onclick=start;
  if($("mapAlternate"))$("mapAlternate").onclick=()=>{chooser.value=isKakao?"naver":"kakao";chooser.dispatchEvent(new Event("change",{bubbles:true}));};
  if (window.ResizeObserver) new ResizeObserver(() => {
    if (!open || !map || host.hidden || resizeFrame != null) return;
    resizeFrame = requestAnimationFrame(() => {resizeFrame = null; resize();});
  }).observe(host);
  function searchLocation(q){
    q=q.trim();if(!q){pendingSearch=null;closePlace();return}
    if(!map||!firstTile||!open){pendingSearch=q;return}
    pendingSearch=null;
    if($("r10PlacePanel").hidden)togglePlace();
    primaryPlace=true;document.body.dataset.primaryPlace="true";$("r10PlaceQuery").value=q;placeCat="";placeLimit=8;placeFocus=null;runPlace();
  }
  return {
    open() {open = true; start();},
    close() {
      locateSeq++;mapMessage("");clearNearby();closeRoad();notice("");open = false; generation++; pending = false; cameraDirty = false;
      clearTimeout(tileTimer); deferredFocus = null; publishViewport(null,true);
    },
    update(next,id,opts={}) {
      rows = next.filter(valid); byId = new Map(rows.map(r=>[r.id,r]));
      selected = byId.has(id) ? id : null;
      groups = groupRows();
      if (open) publishViewport(null,true);
      if (open && map && groups.length && (!fitted || (opts.refit!==false && fittedKey!==null && groupKey()!==fittedKey))) fit();
      if (open && state === "live") { scheduleRender(); try { refreshListingParcels(); } catch {} }
    },
    select(id) {
      const next = byId.has(id) ? id : null;
      if (selected === next) return;
      const prev = selected; selected = next;
      try { styleListingParcel(prev); styleListingParcel(next); } catch {}
      if (open && state === "live") scheduleRender();
    },
    focus,
    fit,
    searchLocation,
    provider
  };
};
