/* LUDO Engine · kinematics — cinemática inversa de brazos y agarre.
 *
 *  twoBoneAim: IK analítica de dos huesos (brazo + antebrazo) que orienta
 *  la mano hacia un objetivo mundo con codo preferente.
 *  grip: restricciones de agarre — material personal (una mano), cooperativo
 *  (pica horizontal entre las manos de la pareja con la carga encima),
 *  balón sujetado por los lados a la altura de las manos.
 * Vectores {x,y,z} en metros; ángulos en radianes (rotación local del hueso). */
(function(global){
"use strict";
const api={};
const v=(x=0,y=0,z=0)=>({x,y,z});
const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
const add=(a,b)=>v(a.x+b.x,a.y+b.y,a.z+b.z);
const len=a=>Math.hypot(a.x,a.y,a.z);
const scale=(a,k)=>v(a.x*k,a.y*k,a.z*k);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/** IK de dos huesos: ángulos locales {upper,fore} para llevar la mano del
 * hombro al objetivo. Parámetros en el plano de flexión del brazo
 * (extensión hacia delante del personaje). bendDir: +1 codo abajo/adelante.
 * Devuelve null si el objetivo es inalcanzable (se acota al alcance). */
api.twoBoneAim=function({shoulder,target,upper=.26,fore=.24,bendDir=1}={}){
 if(!shoulder||!target)return null;
 const to=sub(target,shoulder);
 const dist=clamp(len(to),Math.abs(upper-fore)+.01,upper+fore-.01);
 // Ley de cosenos: ángulo interior del codo.
 const cosE=(upper*upper+fore*fore-dist*dist)/(2*upper*fore);
 const elbow=Math.acos(clamp(cosE,-1,1));
 // Ángulo del brazo respecto a la dirección hombro-objetivo.
 const cosS=(upper*upper+dist*dist-fore*fore)/(2*upper*dist);
 const shift=Math.acos(clamp(cosS,-1,1));
 const reachable=len(to)<=upper+fore-.005;
 // Convención del motor: rotación negativa extiende el brazo hacia delante;
 // el objetivo se proyecta en el plano sagital (delante/arriba) del personaje.
 const dirY=clamp(to.y/ (len(to)||1),-1,1);
 const base=Math.atan2(Math.hypot(to.x,to.z),to.y); // 0 = abajo; π/2 = delante horizontal
 const upperAngle=-(base+shift*bendDir);
 return{upper:upperAngle,fore:-(Math.PI-elbow)*bendDir,reachable,
  elbowBend:Math.PI-elbow};
};

/** Restricciones de agarre (metros, en mundo):
 *  - 'solo': el material cuelga de la mano del portador (balón: top en la
 *    mano; pica: horizontal en la mano con orientación dada).
 *  - 'coop': la pica se tiende horizontal entre las manos de ambos
 *    compañeros (centro en el punto medio) y la carga descansa ENCIMA.
 *  - 'ball_hands': el balón se sujetan por los lados: centro a la altura
 *    de las manos (no restándole el radio). */
api.grip=function(mode,parts){
 if(mode==="coop_pica"){
  const{handA,handB}=parts;
  if(!handA||!handB)return null;
  const mid=scale(add(handA,handB),.5);
  const yaw=Math.atan2(handA.x-handB.x,handA.z-handB.z);
  return{position:mid,yaw,roll:Math.PI/2,kind:"pica"};
 }
 if(mode==="ball_on_picas"){
  const{mid,ballRadius}=parts;
  if(!mid)return null;
  return{position:v(mid.x,mid.y+ballRadius,mid.z),kind:"ball"};
 }
 if(mode==="ball_hands"){
  const{anchor,ballRadius}=parts;
  return{position:v(anchor.x,Math.max(ballRadius*.4,anchor.y+ballRadius*.12),anchor.z)};
 }
 if(mode==="solo_pica"){
  const{hand,yaw=0}=parts;
  return{position:hand,yaw,roll:Math.PI/2,kind:"pica"};
 }
 return null;
};

/** Altura de reposo de materiales apoyados en el suelo (radio exterior). */
api.restHeight={balon:.115,aro:.47,pica:.045,cono:.25,chino:.065,cuerda:.042,
 banco:.35,colchoneta:.05,raqueta:.045,porteria:.85,panuelo:.04,peto:.025,
 frisbee:.015,pelota_gigante:.375,balon_baloncesto:.12,balon_futbol:.11,
 balon_voleibol:.105,balon_balonmano:.095,pelota_foam:.05,pelota_tenis:.034,
 colchoneta_grande:.06,colchoneta_pequena:.025,cuerda_grande:.04,cuerda_pequena:.04,
 raqueta_tenis:.035,raqueta_badminton:.02,pala:.02,aro_grande:.5,aro_pequeno:.26,
 indiaca:.15,zueco:.05};
api.restingY=function(kind,scale=1){
 const r=api.restHeight[kind]||.1;
 return r*scale;
};

/** Objetivo de manos para sostener un aro vertical: el punto del aro más
 * cercano a la mano en el cuadrante superior (agarre natural). */
api.hoopHandTarget=function({hoopCenter,radius=.45,hand,maxReach=.5}={}){
 if(!hoopCenter||!hand)return null;
 const d=sub(hand,hoopCenter);
 const dist=len(d)||.001;
 const on=scale(d,radius/dist);
 return add(hoopCenter,on);
};

/** Distancia desde un punto mundo a la superficie triangular real de un
 * objeto rígido Three.js. No estima cajas ni radios del catálogo. La función
 * no determina si el punto penetra una malla y rechaza mallas deformables o
 * instanciadas; nunca devuelve una distancia parcial al superar el límite. */
api.surfaceContact=function({root,point,THREE,maxTriangles=30000}={}){
 if(!root||!point||!THREE||!Number.isInteger(maxTriangles)||maxTriangles<1||
    ![point.x,point.y,point.z].every(Number.isFinite))return {error:"entrada_invalida"};
 root.updateWorldMatrix(true,true);
 const T=THREE,query=new T.Vector3(point.x,point.y,point.z),tri=new T.Triangle(),closest=new T.Vector3();
 const best=new T.Vector3();let distance=Infinity,count=0,examined=0,error=null;
 root.traverseVisible(mesh=>{
  if(error||!mesh.isMesh)return;
  if(mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.morphTargetInfluences?.length){error="malla_deformable_no_admitida";return;}
  const geo=mesh.geometry,pos=geo?.getAttribute("position"),index=geo?.index;
  if(!pos||pos.itemSize<3){error="geometria_no_admitida";return;}
  const total=index?index.count:pos.count,range=geo.drawRange||{start:0,count:Infinity};
  const start=Math.max(0,range.start||0),end=Math.min(total,start+range.count);
  if(start%3!==0||(end-start)%3!==0){error="geometria_no_triangular";return;}
  if(examined+(end-start)/3>maxTriangles){error="limite_triangulos";return;}
  for(let i=start;i<end;i+=3){
   examined++;
   const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2;
   tri.a.fromBufferAttribute(pos,a).applyMatrix4(mesh.matrixWorld);
   tri.b.fromBufferAttribute(pos,b).applyMatrix4(mesh.matrixWorld);
   tri.c.fromBufferAttribute(pos,c).applyMatrix4(mesh.matrixWorld);
   // Las esferas y otros modelos contienen triángulos degenerados en polos;
   // closestPointToPoint puede devolver el propio punto para área cero.
   if(tri.getArea()<1e-12)continue;
   tri.closestPointToPoint(query,closest);const d=query.distanceTo(closest);
   if(!Number.isFinite(d)){error="geometria_no_finita";return;}
   if(d<distance){distance=d;best.copy(closest)}
   count++;
  }
 });
 if(error)return {error};
 if(!count)return {error:"sin_superficie"};
 return {distance,point:{x:best.x,y:best.y,z:best.z},triangles:count};
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{kinematics:api});
})(typeof window!=="undefined"?window:globalThis);
