/* LUDO Engine · collective — comportamiento colectivo.
 *
 * Anticipación de trayectorias (el receptor se acerca al punto de caída),
 * recolocación colectiva (los compañeros se abren hacia la trayectoria sin
 * acumularse), orientación hacia el material en juego y emparejamiento en
 * espejo. Geometría pura: recibe y devuelve posiciones {x,y,z} en metros. */
(function(global){
"use strict";
const api={};

/** Anticipación: desplazamiento del receptor hacia el punto de caída.
 * k ∈ [0,1] es el avance del vuelo; máximo ~0,5 m, proporcional a la
 * distancia restante. Devuelve {x,z} (offset en metros). */
api.anticipate=function({receiver,landing,k=1,maxStep=.5}={}){
 if(!receiver||!landing)return{x:0,z:0};
 const dx=landing.x-receiver.x,dz=landing.z-receiver.z,d=Math.hypot(dx,dz);
 if(d<.05)return{x:0,z:0};
 const step=Math.min(maxStep,d*.55)*Math.max(0,Math.min(1,k));
 return{x:dx/d*step,z:dz/d*step};
};

/** Recolocación colectiva: los compañeros próximos al punto de caída se
 * abren en dirección radial (cubren espacio, no se apilan). */
api.reposition=function({teammates=[],landing,k=1,radius=2.6,step=.25}={}){
 const out=new Map();
 for(const p of teammates){
  const dx=p.x-landing.x,dz=p.z-landing.z,d=Math.hypot(dx,dz);
  if(d>radius||d<.01)continue;
  const w=step*Math.max(0,Math.min(1,k));
  out.set(p.id||out.size,{x:dx/d*w,z:dz/d*w});
 }
 return out;
};

/** Orientación (yaw) para mirar un objetivo. */
api.faceYaw=function({from,to}={}){
 if(!from||!to)return null;
 const dx=to.x-from.x,dz=to.z-from.z;
 if(Math.hypot(dx,dz)<.001)return null;
 return Math.atan2(dx,dz);
};

/** Emparejamiento en espejo: alumnos estáticos apareados por cercanía
 * (para imitación, diálogos y pases cortos). */
api.mirrorPairs=function(positions=[]){
 const pairs=[];
 const rest=[...positions];
 while(rest.length>=2){
  let best=null;
  for(let i=0;i<rest.length;i++)for(let j=i+1;j<rest.length;j++){
   const d=Math.hypot(rest[i].x-rest[j].x,rest[i].z-rest[j].z);
   if(!best||d<best.d)best={a:rest[i],b:rest[j],d};
  }
  if(!best)break;
  pairs.push([best.a,best.b]);
  rest.splice(rest.indexOf(best.a),1);
  rest.splice(rest.indexOf(best.b),1);
 }
 return pairs;
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{collective:api});
})(typeof window!=="undefined"?window:globalThis);
