/* LUDO Engine · planner — planificación espacial y temporal.
 *
 * Formaciones reutilizables (círculo, filas, parejas, equipos, rejilla,
 * barrera alineada), trayectorias con puntos temporizados («at»: ir,
 * esperar, volver) y planificación de vuelos consciente del tamaño del
 * balón y de los obstáculos (árcoles proporcionales, despegue/aterrizaje
 * por delante de los cuerpos, verificación de holgura).
 * Coordenadas de pizarra 800×480; 1 ud-y ≈ 0,025 m, 1 ud-x ≈ 0,015 m. */
(function(global){
"use strict";
const api={};
const r2=v=>Math.round(v*100)/100;

/** Círculo: n posiciones equi-angulares orientadas al centro (o hacia fuera). */
api.circle=function({cx=400,cy=240,radius=140,count=8,facing="center"}={}){
 const pts=[];
 for(let k=0;k<count;k++){
  const t=k*2*Math.PI/count-Math.PI/2;
  const x=cx+radius*Math.cos(t),y=cy+radius*Math.sin(t);
  pts.push({x:r2(x),y:r2(y),angle:facing==="center"?r2(Math.atan2(cx-x,cy-y)*180/Math.PI+360)%360:r2(Math.atan2(x-cx,y-cy)*180/Math.PI+360)%360});
 }
 return pts;
};

/** Filas individuales: n filas de alumnos en columna, el corredor en cabeza. */
api.rows=function({lanes=2,perLane=12,front=290,spacing=24,laneHeight=200,top=40}={}){
 const out=[];
 for(let i=0;i<lanes;i++){
  const y=top+(i+.5)*laneHeight;
  for(let j=0;j<perLane;j++)out.push({x:r2(front-spacing*j),y:r2(y),angle:j===0?null:270});
 }
 return out;
};

/** Parejas enfrentadas (imitación, diálogos, pases cortos). */
api.pairs=function({count=4,x0=200,y0=60,gapX=60,dx=90,dy=110}={}){
 const out=[];
 for(let k=0;k<count;k++){
  const x=x0+(k%2)*dx,y=y0+Math.floor(k/2)*dy;
  out.push({x:r2(x),y:r2(y),angle:90},{x:r2(x+gapX),y:r2(y),angle:270});
 }
 return out;
};

/** Equipos en dos campos enfrentados (red, relevos cruzados). */
api.sides=function({count=6,xLeft=130,xRight=470,y0=140,spread=100,back=55,depth=2}={}){
 const out=[],half=Math.ceil(count/2);
 const place=(x0,side)=>{
  const perRow=Math.ceil(half/depth);
  for(let d=0;d<depth;d++)for(let c=0;c<perRow;c++){
   if(out.filter(o=>o.side===side).length>=half)break;
   out.push({x:r2(x0+side*back*d),y:r2(y0-spread/2+c*(spread/Math.max(1,perRow-1)||0)),side});
  }
 };
 place(xLeft,-1);place(xRight,1);
 return out;
};

/** Barrera alineada: n piezas longitudinales formando una línea continua. */
api.barrier=function({kind,cx,cy,count=3,axis="y",pieceLength=118,gap=0}={}){
 const total=count*pieceLength+(count-1)*gap,step=total/count,out=[];
 for(let i=0;i<count;i++){
  const along=cy-total/2+step*(i+.5);
  out.push(axis==="y"
   ?{kind,x:r2(cx),y:r2(along),angle:90}
   :{kind,x:r2(cx-total/2+step*(i+.5)),y:r2(cy),angle:0});
 }
 return out;
};

/** Trayectoria temporizada: anclas con instante («at», % 0-100) para
 * esperar, sprint y regresar. Sin «at», reparto uniforme (histórico). */
api.timedPath=function(anchors){
 if(!anchors||!anchors.length)return[];
 return anchors.map(a=>({x:r2(a.x),y:r2(a.y),...(a.at!==undefined?{at:a.at}:{})}));
};

/** Posición y distancia recorrida en una trayectoria temporizada. */
api.pathState=function(o,t){
 const pts=[{x:o.x,y:o.y},...(o.path||[])];
 const start=o.start||0,end=o.end||100;
 const f=Math.max(0,Math.min(1,(t*100-start)/Math.max(.0001,end-start)));
 if(pts.length<2)return{x:o.x,y:o.y,d:0};
 const seg=(i,j)=>{let L=0;for(let k=i;k<j;k++)L+=Math.hypot(pts[k+1].x-pts[k].x,pts[k+1].y-pts[k].y);return L};
 const walk=(i,j,d)=>{let acc=0;for(let k=i;k<j;k++){const l=Math.hypot(pts[k+1].x-pts[k].x,pts[k+1].y-pts[k].y);
  if(acc+l>=d&&l>0){const k2=(d-acc)/l;return{x:pts[k].x+(pts[k+1].x-pts[k].x)*k2,y:pts[k].y+(pts[k+1].y-pts[k].y)*k2}}
  acc+=l}return{x:pts[j].x,y:pts[j].y}};
 const anchors=[{f:0,i:0}];
 for(let i=1;i<pts.length;i++){
  const at=pts[i].at;
  if(Number.isInteger(at)&&start<=at&&at<=end){
   const af=(at-start)/(end-start);
   if(af>anchors[anchors.length-1].f+1e-9)anchors.push({f:af,i});
  }
 }
 if(anchors.length<2){const L=seg(0,pts.length-1);return{...walk(0,pts.length-1,L*f),d:L*f}}
 const cum=[0];for(let k=1;k<anchors.length;k++)cum.push(cum[k-1]+seg(anchors[k-1].i,anchors[k].i));
 let a=0;for(let k=0;k<anchors.length-1;k++){if(f<=anchors[k+1].f){a=k;break}else a=k}
 const b=Math.min(a+1,anchors.length-1);
 const local=Math.max(0,Math.min(1,(f-anchors[a].f)/Math.max(1e-9,anchors[b].f-anchors[a].f)));
 const L=seg(anchors[a].i,anchors[b].i);
 return{...walk(anchors[a].i,anchors[b].i,L*local),d:cum[a]+L*local};
};

/** Vuelo entre dos puntos: ángulo de salida/llegada por delante de los
 * cuerpos, arco proporcional al radio del balón y a la distancia, y
 * verificación de holgura sobre obstáculos y cuerpos.
 *  a,b: {x,y,z} en mundo (metros); ballRadius en metros. */
api.planFlight=function({a,b,ballRadius=.115,obstacles=[],bodies=[],margin=.15}={}){
 const dx=b.x-a.x,dz=b.z-a.z,dist=Math.hypot(dx,dz);
 const reach=.27+ .30*((ballRadius/.115)-1)+.18;
 const dir=dist>.001?{x:dx/dist,z:dz/dist}:{x:1,z:0};
 const launch={x:a.x+dir.x*reach,y:a.y,z:a.z+dir.z*reach};
 const land={x:b.x-dir.x*reach,y:b.y,z:b.z-dir.z*reach};
 // Arco base proporcional al tamaño y a la distancia; si la holgura no se
 // alcanza, el arco crece automáticamente hasta el tope (capacidad general:
 // cualquier balón cruza por encima de obstáculos y cuerpos).
 const base=Math.max(.35+ballRadius*1.1,dist*.11);
 const at=(k,arc)=>({x:launch.x*(1-k)+land.x*k,y:launch.y*(1-k)+land.y*k+4*arc*k*(1-k),z:launch.z*(1-k)+land.z*k});
 const clearOf=arc=>{
  let min=Infinity;
  for(let k=.05;k<=.95;k+=.05){
   const p=at(k,arc),bottom=p.y-ballRadius;
   for(const o of obstacles){
    if(Math.hypot(p.x-o.x,p.z-o.z)<(o.radius||.5)+ballRadius)
     min=Math.min(min,bottom-(o.top||0));
   }
   for(const b2 of bodies){
    if(Math.hypot(p.x-b2.x,p.z-b2.z)<(b2.radius||.25)+ballRadius)
     min=Math.min(min,bottom-(b2.height||b2.top||1.6));
   }
  }
  return min;
 };
 let arc=base,minClear=clearOf(arc);
 while(minClear!==Infinity&&minClear<margin&&arc<1.6-.001){
  arc=Math.min(1.6,arc+.15);minClear=clearOf(arc);
 }
 return{launch,land,arc,apex:(launch.y+land.y)/2+arc,minClear,
  ok:minClear===Infinity||minClear>=margin,at:k=>at(k,arc)};
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{planner:api});
})(typeof window!=="undefined"?window:globalThis);
