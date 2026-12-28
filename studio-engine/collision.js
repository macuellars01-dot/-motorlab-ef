/* LUDO Engine · collision — colisiones y restricciones físicas.
 *
 * Modelo de envolventes: cada alumno es una cápsula (cilindro vertical con
 * radios de hombros) y cada material una esfera (o caja en casos altos).
 * Detecta penetraciones, las resuelve con empujes mínimos (separando los
 * cuerpos a lo largo del eje de menor inmersión) y verifica la holgura de
 * vuelos sobre obstáculos y cuerpos. Posiciones {x,y,z} en metros. */
(function(global){
"use strict";
const api={};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/** Envoltura de un alumno (en movimiento o parado): cápsula de altura 1,7 m
 * y radio ~0,24 (hombros); si va agachado, altura reducida. */
api.pupilBody=function({position,crouched=false,scale=1}={}){
 return{x:position.x,z:position.z,radius:.24*scale,
  top:crouched?.85*scale:1.7*scale,y:0};
};

/** Envoltura de un material: esfera con radio exterior por tipo y escala. */
const RADII={balon:.115,aro:.47,pica:.475,cono:.28,chino:.12,cuerda:.15,
 banco:1.5,colchoneta:.55,raqueta:.28,porteria:.8,panuelo:.15,peto:.17,
 frisbee:.14,pelota_gigante:.38,balon_baloncesto:.12,balon_futbol:.11,
 balon_voleibol:.105,balon_balonmano:.095,pelota_foam:.05,pelota_tenis:.034,
 colchoneta_grande:1.0,colchoneta_pequena:.5,cuerda_grande:.2,cuerda_pequena:.1,
 raqueta_tenis:.2,raqueta_badminton:.17,pala:.14,aro_grande:.5,aro_pequeno:.26,
 indiaca:.12,zueco:.18};
api.materialSphere=function({position,kind,scale=1}={}){
 const r=(RADII[kind]||.2)*scale;
 return{x:position.x,y:position.y,z:position.z,radius:r,top:position.y+r};
};

/** Penetraciones entre cuerpos y materiales (y entre cuerpos).
 * Devuelve [{a,b,depth,axis}] con depth>0 = inmersión en metros. */
api.penetrations=function(pupils=[],materials=[]){
 const list=[];
 const bodies=pupils.map(p=>({body:api.pupilBody(p),ref:p,type:"pupil"}));
 const spheres=materials.map(m=>({body:api.materialSphere(m),ref:m,type:"material"}));
 for(let i=0;i<bodies.length;i++)for(let j=i+1;j<bodies.length;j++){
  const A=bodies[i].body,B=bodies[j].body;
  const d=Math.hypot(A.x-B.x,A.z-B.z),minD=A.radius+B.radius;
  if(d<minD)list.push({a:bodies[i].ref,b:bodies[j].ref,depth:minD-d,
   axis:{x:(B.x-A.x)/(d||1),z:(B.z-A.z)/(d||1)}});
 }
 for(const P of bodies)for(const M of spheres){
  // El material en la mano del portador no cuenta como penetración.
  if(P.ref.id!==undefined&&M.ref.carrier===P.ref.id)continue;
  const B=M.body;
  const dx=B.x-P.body.x,dz=B.z-P.body.z,d=Math.hypot(dx,dz);
  const vertical=B.y<=P.body.top;
  if(vertical&&d<P.body.radius+B.radius)
   list.push({a:P.ref,b:M.ref,depth:P.body.radius+B.radius-d,
    axis:{x:dx/(d||1),z:dz/(d||1)}});
 }
 return list;
};

/** Resolución: empuje mínimo por penetración (cada cuerpo se separa la mitad
 * de la inmersión a lo largo del eje). Devuelve un mapa id → {x,z}. */
api.resolve=function(penetrations=[],pushCap=.35){
 const out=new Map();
 for(const p of penetrations){
  for(const ref of[p.a,p.b]){
   if(ref.id===undefined)continue;
   const cur=out.get(ref.id)||{x:0,z:0};
   // axis apunta de A hacia B: A retrocede contra axis y B avanza con ella.
   const sign=ref===p.a?-1:1;
   cur.x+=clamp(p.axis.x*p.depth/2,-pushCap,pushCap)*sign;
   cur.z+=clamp(p.axis.z*p.depth/2,-pushCap,pushCap)*sign;
   out.set(ref.id,cur);
  }
 }
 return out;
};

/** Holgura de un vuelo (polilínea de centros del balón) sobre obstáculos
 * (top en metros) y cuerpos (altura). Devuelve {ok,minClear}. */
api.flightClearance=function({samples=[],ballRadius=.115,obstacles=[],bodies=[],margin=.1}={}){
 let min=Infinity;
 for(const s of samples){
  const bottom=s.y-ballRadius;
  for(const o of obstacles){
   if(Math.hypot(s.x-o.x,s.z-o.z)<(o.radius||.5)+ballRadius)
    min=Math.min(min,bottom-(o.top||0));
  }
  for(const b of bodies){
   if(Math.hypot(s.x-b.x,s.z-b.z)<(b.radius||.24)+ballRadius)
    min=Math.min(min,bottom-(b.top||1.7));
  }
 }
 return{ok:min===Infinity||min>=margin,minClear:min===Infinity?null:min};
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{collision:api});
})(typeof window!=="undefined"?window:globalThis);
