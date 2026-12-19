/* Provider-neutral offline public-data search. No credentials or remote service calls. */
(function(root){
  function norm(s){return String(s||"").normalize("NFKC").toLowerCase().replace(/\s+/g,"");}
  function distance(a,b){const r=Math.PI/180,d=(b[0]-a[0])*r,e=(b[1]-a[1])*r;return 6371000*2*Math.asin(Math.min(1,Math.sqrt(Math.sin(d/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*Math.sin(e/2)**2)));}
  function build(data){return data.records.filter(r=>Array.isArray(r)&&r.length===5&&r[0]&&Number.isFinite(r[3])&&Number.isFinite(r[4])).map((r,i)=>({id:i,name:r[0],category:r[1],address:r[2],coords:[r[3],r[4]],n:norm(r[0]),c:norm(r[1]),a:norm(r[2])}));}
  function search(index,{q="",category="",center=null,limit=8,radius=1000}={}){
    const tokens=String(q).normalize("NFKC").toLowerCase().trim().split(/\s+/).filter(Boolean).map(norm),joined=tokens.join(""),cat=norm(category);
    if(!tokens.length&&!cat)return {total:0,results:[]};
    const matched=[];
    for(const p of index){
      if(cat&&!p.c.includes(cat))continue;
      if(tokens.length&&!tokens.every(t=>p.n.includes(t)||p.c.includes(t)||p.a.includes(t)))continue;
      const metres=center?distance(center,p.coords):0;
      if(cat&&center&&metres>radius)continue;
      const score=joined?(p.n===joined?0:p.n.startsWith(joined)?1:p.n.includes(joined)?2:p.c.includes(joined)?3:4):0;
      matched.push({...p,distance:Math.round(metres),score});
    }
    matched.sort((a,b)=>a.score-b.score||a.distance-b.distance||a.name.localeCompare(b.name,"ko"));
    return {total:matched.length,results:matched.slice(0,limit)};
  }
  const api={norm,distance,build,search};if(typeof module==="object"&&module.exports)module.exports=api;else root.YogiPlaceIndex=api;
})(typeof globalThis!=="undefined"?globalThis:this);
