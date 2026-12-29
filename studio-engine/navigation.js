/* LUDO Engine · navigation — recorridos universales, zonas transitables,
 * conexiones entre calles, intersecciones, límites espaciales, navegación
 * sobre grafo y prevención de colisiones (fase P2).
 *
 * Contrato de entrada ludomundo.space.v1:
 *   bounds {x,y,width,height}         límites espaciales de la pista
 *   nodes [{id,x,y}]                  intersecciones / estaciones / anclas
 *   edges [{id,from,to,points?,width,allowed?,bidirectional?,kind?}]
 *         points: puntos intermedios de la polilínea (arcos, curvas)
 *         width:  anchura total de la calle (por defecto 24)
 *   zones [{id,kind:'passable'|'restricted'|'obstacle',shape, ...}]
 *         shapes: rect{x,y,w,h} · circle{cx,cy,r} · polygon{points}
 *
 * El módulo es puro (Node/ navegador), no contiene plantillas de juegos
 * concretos y se combina con P1 (LudoEngine.state) y con el modelo
 * pedagógico universal (backend/pedagogical_space.py). */
(function(global){
"use strict";
const api={};
const SCHEMA="ludomundo.space.v1";
const DEFAULT_WIDTH=24;
api.SCHEMA=SCHEMA;

/* ── geometría básica ── */
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
api.dist=dist;
function pointSeg(p,a,b){
 const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
 if(len2<1e-9)return{x:a.x,y:a.y,t:0,dist:dist(p,a)};
 let t=((p.x-a.x)*dx+(p.y-a.y)*dy)/len2;
 t=Math.max(0,Math.min(1,t));
 const q={x:a.x+dx*t,y:a.y+dy*t};
 return{x:q.x,y:q.y,t,dist:dist(p,q)};
}
function polyline(edge,nodes){
 const a=nodes.get(String(edge.from)),b=nodes.get(String(edge.to));
 if(!a||!b)return[];
 return [{x:a.x,y:a.y},...(edge.points||[]).map(p=>({x:p.x,y:p.y})),{x:b.x,y:b.y}];
}
api.edgePolyline=function(program,edge){
 const nodes=new Map((program.nodes||[]).map(n=>[String(n.id),n]));
 return polyline(edge,nodes);
};
function segments(points){
 const out=[];
 for(let i=0;i<points.length-1;i++)out.push([points[i],points[i+1]]);
 return out;
}
function distToPolyline(p,points){
 let best={dist:Infinity,x:p.x,y:p.y,t:0};
 for(const [a,b] of segments(points)){
  const q=pointSeg(p,a,b);
  if(q.dist<best.dist)best={dist:q.dist,x:q.x,y:q.y,t:q.t};
 }
 return best;
}
function shapeContains(shape,p,margin){
 margin=margin||0;
 if(!shape)return false;
 if(shape.shape==="rect"){
  const x=Number(shape.x)||0,y=Number(shape.y)||0,w=Number(shape.w)||0,h=Number(shape.h)||0;
  return p.x>=x-margin&&p.x<=x+w+margin&&p.y>=y-margin&&p.y<=y+h+margin;
 }
 if(shape.shape==="circle"){
  const r=(Number(shape.r)||0)+margin;
  return Math.hypot(p.x-(Number(shape.cx)||0),p.y-(Number(shape.cy)||0))<=r;
 }
 if(shape.shape==="polygon"){
  const pts=shape.points||[];
  if(pts.length<3)return false;
  let inside=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
   const xi=pts[i].x,yi=pts[i].y,xj=pts[j].x,yj=pts[j].y;
   if(((yi>p.y)!==(yj>p.y))&&(p.x<(xj-xi)*(p.y-yi)/(yj-yi)+xi))inside=!inside;
  }
  if(inside)return true;
  if(margin>0){
   for(let i=0;i<pts.length;i++)if(pointSeg(p,pts[i],pts[(i+1)%pts.length]).dist<=margin)return true;
  }
  return false;
 }
 return false;
}
api.shapeContains=shapeContains;
function inBounds(program,p,margin){
 margin=margin||0;
 const b=program.bounds||{x:0,y:0,width:800,height:480};
 return p.x>=b.x+margin&&p.x<=b.x+b.width-margin&&p.y>=b.y+margin&&p.y<=b.y+b.height-margin;
}
api.inBounds=inBounds;
function zonesOf(program,kind){
 return (program.zones||[]).filter(z=>z&&z.kind===kind);
}
function blocked(program,p,margin){
 for(const z of (program.zones||[])){
  if(!z||z.kind==="passable")continue;
  if(shapeContains(z,p,margin||0))return z;
 }
 return null;
}
api.blockedBy=blocked;

function edgeAllowed(edge){return edge&&edge.allowed!==false&&edge.width!==0;}
api.edgeAllowed=edgeAllowed;

/** ¿La polilínea de un borde respeta límites y zonas restringidas/obstáculos?
 * Se muestrea cada `step` unidades y se comprueba el margen `radius`. */
api.edgeClear=function(program,edge,opts){
 opts=opts||{};
 const radius=Number(opts.radius)||0,step=Number(opts.step)||2;
 const pts=api.edgePolyline(program,edge);
 for(const [a,b] of segments(pts)){
  const n=Math.max(1,Math.ceil(dist(a,b)/step));
  for(let i=0;i<=n;i++){
   const p={x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n};
   if(!inBounds(program,p,radius))return false;
   if(blocked(program,p,radius))return false;
  }
 }
 return true;
};

/** ¿El punto está dentro de alguna zona transitable o calle permitida?
 * usableEdges: filtro opcional precalculado. */
api.inPassable=function(program,p,opts){
 opts=opts||{};
 const radius=Number(opts.radius)||0;
 for(const z of zonesOf(program,"passable"))if(shapeContains(z,p,radius))return true;
 const edges=opts.usableEdges||api.usableEdges(program,opts);
 for(const edge of edges){
  const half=Math.max(0,(Number(edge.width)||DEFAULT_WIDTH)/2-radius);
  if(distToPolyline(p,api.edgePolyline(program,edge)).dist<=half+1e-6)return true;
 }
 return false;
};

/** Bordes usables: permitidos y con su geometría libre de límites/zona
 * restringida/obstáculo. */
api.usableEdges=function(program,opts){
 return (program.edges||[]).filter(e=>edgeAllowed(e)&&api.edgeClear(program,e,opts));
};

/** Validación estructural del programa espacial. */
api.validate=function(program){
 const errors=[];
 if(!program||typeof program!=="object"||program.schema!==SCHEMA)
  return {ok:false,errors:["Se esperaba el contrato "+SCHEMA+"."]};
 if(!program.bounds||!(program.bounds.width>0)||!(program.bounds.height>0))
  errors.push("Límites espaciales no válidos.");
 if(!Array.isArray(program.nodes))errors.push("Nodos no válidos.");
 if(!Array.isArray(program.edges))errors.push("Calles no válidas.");
 const hasPassable=(program.zones||[]).some(z=>z&&z.kind==="passable");
 if(!(program.edges||[]).length&&!hasPassable)errors.push("Sin calles/conexiones ni zona transitable.");
 const ids=new Set();
 for(const n of program.nodes||[]){
  if(!n||n.id===undefined)errors.push("Nodo sin id.");
  else if(ids.has(String(n.id)))errors.push("Nodo duplicado: "+n.id);
  else ids.add(String(n.id));
  if(!Number.isFinite(Number(n&&n.x))||!Number.isFinite(Number(n&&n.y)))errors.push("Nodo con posición no válida: "+(n&&n.id));
 }
 const edgeIds=new Set();
 for(const e of program.edges||[]){
  if(!e||e.id===undefined)errors.push("Calle sin id.");
  else if(edgeIds.has(String(e.id)))errors.push("Calle duplicada: "+e.id);
  else edgeIds.add(String(e.id));
  if(!ids.has(String(e&&e.from))||!ids.has(String(e&&e.to)))errors.push("Calle con extremo inexistente: "+(e&&e.id));
  if(e&&e.from===e.to)errors.push("Calle consigo misma: "+e.id);
  if(e&&e.width!==undefined&&!(Number(e.width)>0))errors.push("Anchura no válida en "+e.id);
  for(const p of (e&&e.points)||[])if(!Number.isFinite(Number(p.x))||!Number.isFinite(Number(p.y)))
   errors.push("Punto intermedio no válido en "+(e&&e.id));
 }
 for(const z of program.zones||[]){
  if(!z||!["passable","restricted","obstacle"].includes(z.kind))errors.push("Zona con tipo no válido: "+(z&&z.id));
  if(z&&!["rect","circle","polygon"].includes(z.shape))errors.push("Zona con forma no válida: "+(z&&z.id));
  if(z&&z.shape==="circle"&&!(Number(z.r)>0))errors.push("Círculo no válido: "+(z&&z.id));
  if(z&&z.shape==="rect"&&!(Number(z.w)>0&&Number(z.h)>0))errors.push("Rectángulo no válido: "+(z&&z.id));
 }
 return {ok:!errors.length,errors};
};

/* ── constructores universales (componibles) ── */
const builders={};
function node(id,x,y){return{id,x:Math.round(x*100)/100,y:Math.round(y*100)/100};}
builders.nodes=(prefix,points)=>points.map((p,i)=>node(prefix+":"+i,p.x,p.y));

builders.line=function({id,points,width=DEFAULT_WIDTH,allowed=true,bidirectional=true,stations=false,closed=false}){
 const ns=points.map((p,i)=>node(id+":n"+i,p.x,p.y));
 const edges=[];
 const count=closed?ns.length:ns.length-1;
 for(let i=0;i<count;i++){
  const a=ns[i],b=ns[(i+1)%ns.length];
  edges.push({id:id+":e"+i,from:a.id,to:b.id,width,allowed,bidirectional,kind:stations?"station_lane":"line"});
 }
 return {nodes:ns,edges,zones:[]};
};

builders.grid=function({id,x0,y0,cols,rows,cellW,cellH,width=DEFAULT_WIDTH,allowed=true,bidirectional=true,closed=false}){
 const nodes=[],edges=[];
 const at=(c,r)=>id+":n"+c+"_"+r;
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++)nodes.push(node(at(c,r),x0+c*cellW,y0+r*cellH));
 const add=(a,b,k)=>edges.push({id:id+":"+(a[1]===b[1]?"h"+a[1]+"_"+a[0]:"v"+a[1]+"_"+a[0]),from:at(...a),to:at(...b),width,allowed,bidirectional,kind:"grid_lane"});
 const limitC=closed?cols:cols,limitR=closed?rows:rows;
 for(let r=0;r<=rows;r++)for(let c=0;c<limitC;c++)add([c,r],[c+1,r]);
 for(let c=0;c<=cols;c++)for(let r=0;r<limitR;r++)add([c,r],[c,r+1]);
 return {nodes,edges,zones:[]};
};

builders.circle=function({id,cx,cy,lanes,segments=24,width=DEFAULT_WIDTH,allowedLanes,connectorAngles=[],connectorWidth=width,allowed=true}){
 const nodes=[],edges=[];
 const laneList=lanes&&lanes.length?lanes:[100];
 laneList.forEach((radius,li)=>{
  const allow=allowedLanes?allowedLanes.includes(li):allowed;
  for(let s=0;s<segments;s++){
   const a=s*2*Math.PI/segments-Math.PI/2;
   nodes.push(node(id+":l"+li+":s"+s,cx+radius*Math.cos(a),cy+radius*Math.sin(a)));
  }
  for(let s=0;s<segments;s++){
   const s2=(s+1)%segments;
   const a=s*2*Math.PI/segments-Math.PI/2,b=s2*2*Math.PI/segments-Math.PI/2;
   const pts=[];
   for(let k=1;k<3;k++){
    const t=a+(b-a)*k/3;
    pts.push({x:cx+radius*Math.cos(t),y:cy+radius*Math.sin(t)});
   }
   edges.push({id:id+":l"+li+":e"+s,from:id+":l"+li+":s"+s,to:id+":l"+li+":s"+s2,points:pts,width,allowed:allow,bidirectional:true,kind:"circle_lane"});
  }
 });
 // Conexiones radiales (intersecciones entre calles) en ángulos compartidos.
 const laneAngles=connectorAngles&&connectorAngles.length?connectorAngles:[0,90,180,270];
 for(let i=0;i<laneList.length;i++)for(let j=i+1;j<laneList.length;j++){
  for(const deg of laneAngles){
   const a=(deg*Math.PI/180)-Math.PI/2;
   const s=Math.round(((deg*Math.PI/180)/(2*Math.PI))*segments);
   const idx=((s%segments)+segments)%segments;
   const from=id+":l"+i+":s"+idx,to=id+":l"+j+":s"+idx;
   if(edges.some(e=>e.from===from&&e.to===to))continue;
   edges.push({id:id+":c"+i+"_"+j+"_"+deg,from,to,width:connectorWidth,allowed:true,bidirectional:true,kind:"connector"});
  }
 }
 return {nodes,edges,zones:[]};
};

builders.zone=(shape)=>({...shape});
/** Combina partes {nodes,edges,zones} y opcionalmente enlaza nodos cercanos
 * con conexiones explícitas {id,fromX,fromY,toX,toY,width,allowed}. */
builders.combine=function(parts,{links=[],zones=[]}={}){
 const out={schema:SCHEMA,bounds:null,nodes:[],edges:[],zones:[]};
 for(const part of parts){
  out.nodes.push(...(part.nodes||[]));
  out.edges.push(...(part.edges||[]));
  out.zones.push(...(part.zones||[]));
  if(part.bounds&&!out.bounds)out.bounds=part.bounds;
 }
 out.zones.push(...zones);
 for(const link of links){
  const near=(x,y,prefix)=>{
   let best=null,bd=Infinity;
   for(const n of out.nodes){
    if(prefix&&!String(n.id).startsWith(prefix))continue;
    const d=Math.hypot(n.x-x,n.y-y);
    if(d<bd){bd=d;best=n;}
   }
   return best;
  };
  const a=near(link.fromX,link.fromY,link.fromPrefix),b=near(link.toX,link.toY,link.toPrefix);
  if(!a||!b||a.id===b.id)continue;
  out.edges.push({id:link.id||("link:"+a.id+"->"+b.id),from:a.id,to:b.id,
   width:link.width||DEFAULT_WIDTH,allowed:link.allowed!==false,
   bidirectional:link.bidirectional!==false,kind:"link"});
 }
 return out;
};
api.build=builders;

/* ── acceso y navegación ── */
function nearestOnEdges(program,point,edges,opts){
 opts=opts||{};
 const radius=Number(opts.radius)||0,maxSnap=Number.isFinite(opts.maxSnap)?opts.maxSnap:30;
 let best=null;
 for(const edge of edges){
  const pts=api.edgePolyline(program,edge);
  const q=distToPolyline(point,pts);
  if(q.dist>maxSnap)continue;
  const half=(Number(edge.width)||DEFAULT_WIDTH)/2;
  // Proyección dentro de la calle (si está fuera, se recorta al borde).
  const d=Math.min(q.dist,half-Math.min(radius,half));
  if(!best||q.dist<best.rawDist||(!best&&true)){ // mantiene el más cercano
   let closest=null;
   for(const [a,b] of segments(pts)){
    const pq=pointSeg(point,a,b);
    if(!closest||pq.dist<closest.dist)closest={...pq,a,b};
   }
   if(!closest)continue;
   best={edge,rawDist:closest.dist,dist:Math.max(0,closest.dist-half+radius),
    x:closest.x,y:closest.y,from:edge.from,to:edge.to,
    snapX:closest.x,snapY:closest.y};
  }
 }
 return best;
}
api.nearestAccessible=function(program,point,opts){
 const edges=(opts&&opts.usableEdges)||api.usableEdges(program,opts);
 const hit=nearestOnEdges(program,point,edges,opts);
 if(hit)return hit;
 // Zonas transitables: si el punto está dentro y libre, se acepta tal cual.
 if(!blocked(program,point,Number(opts&&opts.radius)||0)&&inBounds(program,point,Number(opts&&opts.radius)||0)){
  for(const z of zonesOf(program,"passable"))if(shapeContains(z,point,0))
   return {x:point.x,y:point.y,dist:0,passableZone:z.id||true};
 }
 return null;
};

function polySlice(pts,f){
 if(f<=0)return[{x:pts[0].x,y:pts[0].y}];
 if(f>=1)return pts.map(p=>({x:p.x,y:p.y}));
 let total=0;const lens=[];
 for(let i=0;i<pts.length-1;i++){const l=dist(pts[i],pts[i+1]);lens.push(l);total+=l;}
 let target=total*f,acc=0,out=[{x:pts[0].x,y:pts[0].y}];
 for(let i=0;i<lens.length;i++){
  const l=lens[i];
  if(acc+l>=target&&l>0){
   const k=(target-acc)/l;
   out.push({x:pts[i].x+(pts[i+1].x-pts[i].x)*k,y:pts[i].y+(pts[i+1].y-pts[i].y)*k});
   return out;
  }
  acc+=l;out.push({x:pts[i+1].x,y:pts[i+1].y});
 }
 return out;
}
api.slicePolyline=polySlice;

/* Ruta óptima en el grafo de calles usables. */
function oriented(program,edge){
 const pts=api.edgePolyline(program,edge);
 return pts;
}
function paramOnPolyline(pts,p){
 let total=0,best=null;
 for(let i=0;i<pts.length-1;i++){
  const q=pointSeg(p,pts[i],pts[i+1]);
  if(!best||q.dist<best.dist)best={...q,s:total+q.t*dist(pts[i],pts[i+1]),seg:i};
  total+=dist(pts[i],pts[i+1]);
 }
 if(!best)return{s:0,point:{x:p.x,y:p.y},total:0};
 return {s:best.s,point:{x:best.x,y:best.y},total};
}
function subAlong(pts,s1,p1,s2,p2){
 if(s2<=s1+1e-9)return [{x:p1.x,y:p1.y},{x:p2.x,y:p2.y}];
 let acc=0,out=[{x:p1.x,y:p1.y}];
 for(let i=0;i<pts.length-1;i++){
  const segLen=dist(pts[i],pts[i+1]);const a=acc,b=acc+segLen;
  if(i>0&&a>s1+1e-6&&a<s2-1e-6)out.push({x:pts[i].x,y:pts[i].y});
  acc=b;
 }
 out.push({x:p2.x,y:p2.y});
 return simplify(out);
}
function routeGraph(program,start,goal,usable,radius){
 const adj=new Map();
 const add=(a,b,geom,edgeId)=>{(adj.get(a)||adj.set(a,[]).get(a)).push({to:b,geom,len:pathLength(geom),edgeId});};
 for(const e of usable){
  const pts=oriented(program,e);
  add(String(e.from),String(e.to),pts,e.id);
  if(e.bidirectional!==false)add(String(e.to),String(e.from),pts.slice().reverse(),e.id);
 }
 const START="@@start",GOAL="@@goal";
 // Entrada desde el punto de origen hasta los extremos de su calle.
 if(start.edge){
  const e=start.edge,pts=oriented(program,e),sp={x:start.x,y:start.y};
  const ps=paramOnPolyline(pts,sp);
  add(START,String(e.to),subAlong(pts,ps.s,sp,pathLength(pts),{x:pts[pts.length-1].x,y:pts[pts.length-1].y}),e.id);
  if(e.bidirectional!==false)
   add(START,String(e.from),subAlong(pts.slice().reverse(),pathLength(pts)-ps.s,sp,pathLength(pts),{x:pts[0].x,y:pts[0].y}),e.id);
 }
 // Salida desde los extremos de la calle destino hasta el punto de destino.
 if(goal.edge){
  const e=goal.edge,pts=oriented(program,e),gp={x:goal.x,y:goal.y};
  const ps=paramOnPolyline(pts,gp);
  add(String(e.from),GOAL,subAlong(pts,0,{x:pts[0].x,y:pts[0].y},ps.s,gp),e.id);
  if(e.bidirectional!==false)
   add(String(e.to),GOAL,subAlong(pts.slice().reverse(),0,{x:pts[pts.length-1].x,y:pts[pts.length-1].y},pathLength(pts)-ps.s,gp),e.id);
 }
 // Dijkstra
 const distMap=new Map([[START,0]]),prev=new Map(),visited=new Set();
 while(true){
  let cur=null,best=Infinity;
  for(const [k,v] of distMap)if(!visited.has(k)&&v<best){best=v;cur=k;}
  if(cur===null||cur===GOAL)break;
  visited.add(cur);
  for(const step of adj.get(cur)||[]){
   const nd=best+step.len;
   if(nd<(distMap.get(step.to)??Infinity)){
    distMap.set(step.to,nd);prev.set(step.to,{from:cur,...step});
   }
  }
 }
 if(!distMap.has(GOAL))return null;
 const chain=[];let k=GOAL;
 while(prev.has(k)){const st=prev.get(k);chain.unshift(st);k=st.from;}
 const path=[{x:start.x,y:start.y}],edges=new Set();
 for(const step of chain){
  if(step.edgeId)edges.add(step.edgeId);
  for(const p of step.geom.slice(1))path.push({x:p.x,y:p.y});
 }
 return {path:simplify(path),edges:[...edges]};
}

api.route=function(program,from,to,opts){
 opts=opts||{};
 const v=api.validate(program);
 if(!v.ok)return {ok:false,error:"Programa espacial no válido: "+v.errors.join(" "),path:[]};
 const radius=Number(opts.radius)||0;
 const usable=opts.usableEdges||api.usableEdges(program,{radius});
 const start=api.nearestAccessible(program,from,{radius,usableEdges:usable,maxSnap:opts.maxSnap});
 const goal=api.nearestAccessible(program,to,{radius,usableEdges:usable,maxSnap:opts.maxSnap});
 if(!start||!goal)return {ok:false,error:"Origen o destino fuera de las zonas transitables.",path:[]};
 // Misma calle: camino directo si el sentido lo permite y respeta límites.
 if(start.edge&&goal.edge&&start.edge.id===goal.edge.id){
  const e=start.edge,pts=oriented(program,e);
  const sp={x:start.x,y:start.y},gp={x:goal.x,y:goal.y};
  const psS=paramOnPolyline(pts,sp),psG=paramOnPolyline(pts,gp);
  const candidates=[];
  if(psG.s>=psS.s-1e-6)
   candidates.push(subAlong(pts,psS.s,sp,psG.s,gp));
  if(e.bidirectional!==false&&psS.s>=psG.s-1e-6)
   candidates.push(subAlong(pts.slice().reverse(),psS.total-psS.s,sp,psS.total-psG.s,gp));
  for(const c of candidates){
   if(api.validatePath(program,c,{radius,requireCorridor:true}).ok)
    return {ok:true,path:simplify(c),edges:[e.id],length:pathLength(c),snapped:true,start:sp,end:gp};
  }
 }
 // Zonas transitables sin calles: segmento directo validado.
 if(!start.edge&&!goal.edge){
  const direct=[{x:start.x,y:start.y},{x:goal.x,y:goal.y}];
  if(api.validatePath(program,direct,{radius,requireCorridor:true}).ok)
   return {ok:true,path:simplify(direct),edges:[],length:pathLength(direct),snapped:true,start:{x:start.x,y:start.y},end:{x:goal.x,y:goal.y}};
 }
 const graph=routeGraph(program,start,goal,usable,radius);
 if(!graph)return {ok:false,error:"No existe un recorrido permitido entre origen y destino.",path:[]};
 return {ok:true,path:graph.path,edges:graph.edges,length:pathLength(graph.path),snapped:true,
  start:{x:start.x,y:start.y},end:{x:goal.x,y:goal.y}};
};
function findNode(program,id){return (program.nodes||[]).find(n=>String(n.id)===String(id));}
function edgeCost(program,edge){const pts=api.edgePolyline(program,edge);return pathLength(pts);}
function pathLength(pts){let L=0;for(let i=0;i<pts.length-1;i++)L+=dist(pts[i],pts[i+1]);return L;}
function simplify(pts){
 const out=[];
 for(const p of pts){
  if(!out.length||dist(out[out.length-1],p)>1e-6)out.push({x:p.x,y:p.y});
 }
 return out;
}
function nearestIndexOnPolyline(pts,p){
 let bi=0,bd=Infinity;
 for(let i=0;i<pts.length;i++){const d=dist(pts[i],p);if(d<bd){bd=d;bi=i;}}
 return bi;
}
function polyBetween(pts,a,b){
 const ia=nearestIndexOnPolyline(pts,a),ib=nearestIndexOnPolyline(pts,b);
 const lo=Math.min(ia,ib),hi=Math.max(ia,ib);
 const seg=pts.slice(lo,hi+1).map(p=>({x:p.x,y:p.y}));
 if(ia<=ib){if(seg.length)seg[0]={x:a.x,y:a.y};seg.push({x:b.x,y:b.y});}
 else{seg.reverse();if(seg.length)seg[0]={x:a.x,y:a.y};seg.push({x:b.x,y:b.y});}
 return simplify(seg);
}
api.pathLength=pathLength;

/** Comprueba que una polilínea permanezca dentro de límites, no atraviese
 * zonas restringidas/obstáculos y se mantenga en calles/zonas transitables. */
api.validatePath=function(program,path,opts){
 opts=opts||{};
 const radius=Number(opts.radius)||0,step=Number(opts.step)||2;
 const violations=[],samples=[];
 if(!Array.isArray(path))return {ok:false,violations:[{reason:"path"}],samples};
 if(!path.length)return {ok:true,violations,samples};
 const usable=opts.usableEdges||api.usableEdges(program,{radius});
 for(let i=0;i<path.length;i++){
  const p=path[i];
  if(!inBounds(program,p,radius))violations.push({x:p.x,y:p.y,reason:"bounds",index:i});
  const z=blocked(program,p,radius);
  if(z)violations.push({x:p.x,y:p.y,reason:z.kind,zone:z.id,index:i});
  if(opts.requireCorridor!==false&&!api.inPassable(program,p,{radius,usableEdges:usable}))
   violations.push({x:p.x,y:p.y,reason:"off_corridor",index:i});
  if(i<path.length-1){
   const a=p,b=path[i+1],n=Math.max(1,Math.ceil(dist(a,b)/step));
   for(let k=0;k<=n;k++){
    const q={x:a.x+(b.x-a.x)*k/n,y:a.y+(b.y-a.y)*k/n};
    samples.push(q);
    if(violations.length>80)break;
    if(!inBounds(program,q,radius)){violations.push({x:q.x,y:q.y,reason:"bounds"});continue;}
    const hit=blocked(program,q,radius);
    if(hit){violations.push({x:q.x,y:q.y,reason:hit.kind,zone:hit.id});continue;}
    if(opts.requireCorridor!==false&&!api.inPassable(program,q,{radius,usableEdges:usable}))
     violations.push({x:q.x,y:q.y,reason:"off_corridor"});
   }
  }
 }
 return {ok:!violations.length,violations,samples};
};

/** Previene colisiones entre participantes: separa los que se acercan menos
 * de `minDist` y devuelve cada uno a la zona transitable más cercana sin
 * atravesar obstáculos. */
api.resolveCrowd=function(program,agents,opts){
 opts=opts||{};
 const minDist=Number(opts.minDist)||16,radius=Number(opts.radius)||4;
 const out=agents.map(a=>({...a}));
 const usable=api.usableEdges(program,{radius});
 let collisions=0;
 for(let iter=0;iter<3;iter++){
  for(let i=0;i<out.length;i++)for(let j=i+1;j<out.length;j++){
   const a=out[i],b=out[j];
   let dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
   if(d>=minDist)continue;
   collisions++;
   if(d<1e-6){dx=1;dy=0;d=1;}
   const push=(minDist-d)/2;
   a.x-=dx/d*push;a.y-=dy/d*push;
   b.x+=dx/d*push;b.y+=dy/d*push;
  }
  for(const a of out){
   const near=api.nearestAccessible(program,a,{radius,usableEdges:usable,maxSnap:Infinity});
   if(near){a.x=near.x;a.y=near.y;}
   else{
    const b=program.bounds||{x:0,y:0,width:800,height:480};
    a.x=Math.max(b.x+radius,Math.min(b.x+b.width-radius,a.x));
    a.y=Math.max(b.y+radius,Math.min(b.y+b.height-radius,a.y));
   }
  }
 }
 return {agents:out,collisions,minDist};
};

/** Integración P1+P2+escena del motor: aplica el programa de estados (si se
 * da) para filtrar acciones por estado real y, además, enruta cada
 * trayectoria de alumno por la red espacial permitida (sin atravesar
 * obstáculos ni zonas restringidas). Recorta la trayectoria en el instante
 * de eliminación o finalización. Devuelve una escena nueva sin mutar la
 * entrada. */
api.applyToScene=function(scene,space,opts){
 opts=opts||{};
 const source=Array.isArray(scene)?scene:(scene&&Array.isArray(scene.objects)?scene.objects:null);
 if(!source)throw Error("Escena no válida para navegación.");
 const v=api.validate(space);
 if(!v.ok)throw Error("Programa espacial no válido: "+v.errors.join(" "));
 let objects=source.map(o=>o&&o.kind==="alumno"?{...o,path:(o.path||[]).map(p=>({...p})),motionCues:(o.motionCues||[]).map(c=>({...c}))}:o);
 let state=null,stateRes=null;
 if(opts.stateProgram){
  const S=global.LudoEngine&&global.LudoEngine.state;
  if(!S)throw Error("Se necesita LudoEngine.state para integrar estados.");
  stateRes=S.applyToScene(objects,opts.stateProgram,{events:opts.stateEvents,until:opts.until,
   roles:opts.roles,roleOf:opts.roleOf,defaultRole:opts.defaultRole});
  objects=stateRes.objects;
  state=stateRes.state;
 }
 // Instantes de eliminación/espera y fin para recortar trayectorias.
 const stopTimes=new Map();
 let endAt=state&&state.ended?state.endedAt:null;
 if(stateRes)for(const ev of stateRes.events||[]){
  for(const ch of ev.changes||[]){
   if(ch.kind==="status"&&(ch.to==="eliminated"||ch.to==="waiting")&&!stopTimes.has(String(ch.participant)))
    stopTimes.set(String(ch.participant),ev.at);
  }
 }
 const notices=[],routes=[];
 const radius=Number(opts.radius)||4;
 for(const o of objects){
  if(!o||o.kind!=="alumno")continue;
  if(stopTimes.has(String(o.id))){
   const cut=stopTimes.get(String(o.id));
   trimStudentTo(o,cut,opts.start,endAt);
  }else if(endAt!==null&&endAt!==undefined)trimStudentTo(o,endAt,opts.start,endAt);
  const points=o.path||[];
  if(!points.length)continue;
  let cur={x:o.x,y:o.y};
  const routed=[];
  let ok=true;
  for(const point of points){
   const r=api.route(space,cur,point,{radius,maxSnap:opts.maxSnap});
   if(!r.ok){ok=false;notices.push("Sin recorrido permitido para alumno "+o.id+" hacia ("+point.x+","+point.y+"): "+r.error);break;}
   for(const p of r.path.slice(1))routed.push({...p,...(point.at!==undefined?{at:point.at}:{})});
   cur=point;
  }
  if(ok){o.path=routed;routes.push({id:o.id,path:routed});}
  else notices.push("Se conserva la trayectoria original del alumno "+o.id+" para revisión.");
 }
 return {objects,state,notices,routes,skipped:stateRes?stateRes.skipped:[]};
};

function trimStudentTo(o,stopAt,startDefault,endDefault){
 const start=Number.isFinite(Number(o.start))?Number(o.start):(Number.isFinite(Number(startDefault))?Number(startDefault):0);
 const end=Number.isFinite(Number(o.end))?Number(o.end):(Number.isFinite(Number(endDefault))?Number(endDefault):100);
 if(stopAt>=end)return;
 if(stopAt<=start){o.path=[];return;}
 const f=(stopAt-start)/(end-start);
 const pts=[{x:o.x,y:o.y},...(o.path||[])];
 o.path=trimPolyline(pts,f).slice(1);
 o.end=stopAt;
}
function trimPolyline(pts,f){
 if(f<=0)return [{x:pts[0].x,y:pts[0].y}];
 if(f>=1)return pts.map(p=>({...p}));
 const cut=polySlice(pts,f);
 return cut;
}


if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{navigation:api});
})(typeof window!=="undefined"?window:globalThis);
