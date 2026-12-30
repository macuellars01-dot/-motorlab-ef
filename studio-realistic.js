/* LUDOMUNDO · motor realista v0.9 directamente en LUDO Studio.
   Carga una sola vez el GLB esquelético histórico (teen-rigged.glb, CC0),
   clona el esqueleto por alumno y combina los clips run/walk con GESTOS
   REALES HORNEADOS (v0.9: agarre, transporte, golpeo, lanzamiento y
   recepción como AnimationClips con mezcla sobre la locomoción). Los gestos
   se hornean una vez por activo a partir de las curvas procedurales v0.8,
   reutilizando el mismo esqueleto; si el horneado falla, se conserva el
   camino v0.8 (deltas por fotograma) como respaldo. No depende de Blender,
   del Mac ni de peticiones externas. */
(function(){
"use strict";
// LOD fiel derivado del GLB original v0.8 (300k → 36k triángulos) para
// reproducir una clase completa con fluidez en iPhone/iPad sin perder el rig.
const ASSET_URL='./realistic-engine-v08/assets/teen-rigged-lod.glb';
const BONE_NAMES=['Hips','Spine02','Spine01','Spine','neck','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','RightUpLeg','RightLeg','RightFoot','RightToeBase'];
let cached=null;
function prepare(T,gltf){
 const source=gltf.scene;source.updateMatrixWorld(true);
 const clips=gltf.animations||[];
 const run=clips.find(c=>/run/i.test(c.name))||clips[0];
 const walk=clips.find(c=>/walk/i.test(c.name))||clips[1]||run;
 if(!run||!walk)throw Error('El GLB realista no contiene animaciones run/walk.');
 const asset={T,source,run,walk,clips,teamMats:{},baked:null};
 // v0.9: hornear los gestos una sola vez por activo. Si falla, el avatar
 // cae al camino v0.8 (deltas por fotograma) sin interrumpir la escena.
 try{asset.baked=bake(T,asset)}catch(e){console.warn('Gestos v0.9 no horneados; se usa el respaldo v0.8.',e)}
 return asset;
}
function load(T,GLTFLoader,url=ASSET_URL,timeout=25000){
 if(cached)return Promise.resolve(cached);
 return new Promise((resolve,reject)=>{
  let done=false;
  const timer=setTimeout(()=>{if(!done){done=true;reject(Error('Tiempo de carga agotado para el motor realista v0.8.'))}},timeout);
  try{
   new GLTFLoader().load(url,gltf=>{
    if(done)return;done=true;clearTimeout(timer);
    try{cached=prepare(T,gltf);resolve(cached)}catch(e){reject(e)}
   },undefined,e=>{if(done)return;done=true;clearTimeout(timer);reject(e||Error('No se pudo cargar el GLB realista v0.8.'))});
  }catch(e){done=true;clearTimeout(timer);reject(e)}
 });
}
function findBone(clone,name){let hit=null;clone.traverse(n=>{if(!hit&&n.isBone&&n.name===name)hit=n});return hit}
/* ── v0.9 · gestos horneados ────────────────────────────────────────────
 * Curvas de gestos (mismos ángulos que las deltas v0.8) muestreadas en
 * fotogramas clave y convertidas en AnimationClips reales. Se reproducen
 * como acciones del mixer mezcladas con run/walk (compatible con
 * desplazamientos). fn(k) → {hueso: {x?,y?,z?}} con k∈[0,1]. */
const GESTURES={
 throw:{duration:.8,fn:k=>{const g=Math.sin(Math.PI*k);return{
  RightArm:{x:-2.10*g},RightForeArm:{x:-.55*g},Spine01:{x:.10*g},LeftArm:{x:.35*g}}}},
 catch:{duration:.6,fn:k=>{const e=Math.sin(Math.PI*k);return{
  LeftArm:{x:-1.15*e},RightArm:{x:-1.15*e},LeftForeArm:{x:-.55*e},RightForeArm:{x:-.55*e}}}},
 strike:{duration:.7,fn:k=>{const e=Math.sin(Math.PI*k),w=k<.5?k/.5:1;return{
  RightArm:{x:.75*w-2.05*e,z:.26*w-.10*e},RightForeArm:{x:-1.2*w-.15*e},
  LeftArm:{x:-.35*e},Spine:{x:-.10*w+.16*e,z:-.10*e},Head:{x:.06}}}},
 kick:{duration:.7,fn:k=>{const e=Math.sin(Math.PI*k);return{
  RightUpLeg:{x:-1.15*e},RightLeg:{x:.32*e},RightFoot:{x:-.18*e},LeftUpLeg:{x:.16*e},
  Spine01:{x:.12*e},Spine:{y:.22*e},LeftArm:{z:.55*e,x:.30*e},RightArm:{z:-.42*e,x:.24*e}}}},
 grab:{duration:1.2,loop:true,fn:k=>{const e=.75+.04*Math.sin(Math.PI*2*k);return{
  LeftArm:{x:-1.05*e},RightArm:{x:-1.05*e},LeftForeArm:{x:-.48*e},RightForeArm:{x:-.48*e}}}},
 carry:{duration:1.4,loop:true,fn:k=>{const w=.04*Math.sin(Math.PI*2*k);return{
  LeftArm:{x:-.45+w},RightArm:{x:-.45-w},LeftForeArm:{x:-.55},RightForeArm:{x:-.55}}}},
 hold_hoop:{duration:1,fn:()=>({
  Spine:{x:.2},Spine01:{x:.1},LeftArm:{x:-1.15,z:-.85},RightArm:{x:-1.15,z:.85},
  LeftForeArm:{x:-.3},RightForeArm:{x:-.3},neck:{x:-.05},Head:{x:-.04}})},
};
function bake(T,asset){
 // Pose de reposo y orientación de los padres por hueso (misma composición
 // que las deltas v0.8) para convertir ángulos en cuaterniones locales.
 const src=asset.source;src.updateMatrixWorld(true);
 const rest=new Map(),parentQ=new Map();
 src.traverse(n=>{
  if(!n.isBone)return;
  rest.set(n.name,n.quaternion.clone());
  const chain=[];let p=n.parent;
  while(p&&p!==src){chain.unshift(p);p=p.parent}
  const pq=new T.Quaternion();
  for(const a of chain)pq.multiply(a.quaternion);
  parentQ.set(n.name,pq);
 });
 const axis=(bone,axis)=>new T.Vector3(axis==='x'?1:0,axis==='y'?1:0,axis==='z'?1:0)
  .applyQuaternion(parentQ.get(bone).clone().invert()).normalize();
 const baked={};
 const SAMPLES=13;
 for(const [name,def] of Object.entries(GESTURES)){
  const tracks={};
  for(let i=0;i<SAMPLES;i++){
   const k=i/(SAMPLES-1),angles=def.fn(k);
   for(const [bone,rot] of Object.entries(angles)){
    const q=rest.get(bone).clone();
    for(const ax of ['x','y','z']){
     const angle=rot[ax];if(!angle)continue;
     q.premultiply(new T.Quaternion().setFromAxisAngle(axis(bone,ax),angle));
    }
    (tracks[bone]??={times:[],values:[]});
    tracks[bone].times.push(+(k*def.duration).toFixed(4));
    tracks[bone].values.push(q.x,q.y,q.z,q.w);
   }
  }
  const clipTracks=[];
  for(const [bone,tv] of Object.entries(tracks)){
   // QuaternionKeyframeTrack usa interpolación esférica lineal; Three.js no
   // admite InterpolateSmooth para cuaterniones.
   const track=new T.QuaternionKeyframeTrack(bone+'.quaternion',tv.times,new Float32Array(tv.values));
   clipTracks.push(track);
  }
  const clip=new T.AnimationClip('gesture_'+name,def.duration,clipTracks);
  clip.userData={loop:!!def.loop};
  baked[name]=clip;
 }
 return baked;
}
function create(asset,o){
 const T=asset.T;
 const g=asset.source.clone(true);
 const bones={},allBones=[];
 g.traverse(n=>{if(n.isBone){bones[n.name]=n;allBones.push(n)}});
 // Anillo de equipo en el suelo para distinguir calles/equipos sin alterar
 // las texturas originales del modelo realista.
 const teamGeo=asset.teamGeo||(asset.teamGeo=new T.RingGeometry(.21,.28,28));
 const teamMat=asset.teamMats[o.color]||(asset.teamMats[o.color]=new T.MeshBasicMaterial({color:new T.Color(o.color||'#38bdf8'),transparent:true,opacity:.85,side:T.DoubleSide,depthWrite:false,toneMapped:false}));
 const teamRing=new T.Mesh(teamGeo,teamMat);teamRing.rotation.x=-Math.PI/2;teamRing.position.y=.012;teamRing.renderOrder=2;
 g.add(teamRing);
 const sourceMeshes=[];asset.source.traverse(n=>{if(n.isSkinnedMesh)sourceMeshes.push(n)});
 g.traverse(n=>{
  if(!n.isSkinnedMesh)return;
  const source=sourceMeshes.find(s=>s.name===n.name)||sourceMeshes[0];
  const joints=source.skeleton.bones.map(b=>bones[b.name]||findBone(g,b.name));
  if(joints.some(b=>!b))throw Error('Esqueleto realista incompleto.');
  n.bind(new T.Skeleton(joints,source.skeleton.boneInverses),source.bindMatrix.clone());
  n.frustumCulled=false;n.castShadow=false;n.receiveShadow=false;
  // Un único material texturizado compartido ahorra memoria en 24-30 alumnos.
  if(n.material){n.material.side=T.FrontSide;n.material.needsUpdate=true}
 });
 g.position.set(0,0,0);g.rotation.set(0,0,0);g.scale.set(1,1,1);
 g.updateMatrixWorld(true);
 // Cadena de huesos hasta el nodo raíz del clon (incluye Armature y hombros).
 for(const n of allBones){
  const chain=[];let p=n.parent;
  while(p&&p!==g){chain.unshift(p);p=p.parent}
  n.userData.ancestors=chain;
 }
 // Peto de equipo sobre el pecho: un chaleco de color ligero, ligeramente
 // holgado, anclado a la caja torácica para seguir las flexiones.
 const chest=findBone(g,"Spine01")||findBone(g,"Spine02")||findBone(g,"Spine");
 if(chest){
  // Peto de equipo con color saturado (los tonos pastel de las fichas no se
  // distinguen a distancia): azul intenso o rojo intenso según el equipo.
  const light=new T.Color(o.color||"#38bdf8");
  const bibColor=light.b>.5&&light.r<.6?new T.Color("#0284c7"):new T.Color("#dc2626");
  const bib=new T.Mesh(new T.CylinderGeometry(.27,.32,.42,18,1,true),
   new T.MeshStandardMaterial({color:bibColor,roughness:.6,metalness:0,side:T.DoubleSide}));
  bib.position.y=.06;bib.scale.set(1.18,1,.95);
  bib.castShadow=true;bib.renderOrder=1;chest.add(bib);g.userData.bib=bib;
  // Franja blanca central para reforzar el contraste visual.
  const band=new T.Mesh(new T.CylinderGeometry(.272,.272,.09,18,1,true),
   new T.MeshStandardMaterial({color:new T.Color("#f8fafc"),roughness:.4,side:T.DoubleSide}));
  band.position.y=.05;band.scale.set(1.18,1,.95);band.renderOrder=1;chest.add(band);
 }
 const mixer=new T.AnimationMixer(g);
 const actions={run:mixer.clipAction(asset.run),walk:mixer.clipAction(asset.walk)};
 for(const a of Object.values(actions)){a.stop();a.paused=true;}
 // v0.9: acciones de gesto horneadas (mezcladas con la locomoción).
 const gestures={};
 if(asset.baked)for(const [name,clip] of Object.entries(asset.baked)){
  const a=mixer.clipAction(clip);a.stop();a.paused=true;a.enabled=false;
  a.setEffectiveWeight(0);gestures[name]=a;
 }
 // Postura base de reposo (clip walk en t=0) para colocar las plantas a nivel
 // del suelo antes de crear los marcadores de apoyo.
 actions.walk.reset();actions.walk.play();actions.walk.paused=true;actions.walk.time=0;mixer.update(0);g.updateMatrixWorld(true);

 const armL=bones.LeftArm,armR=bones.RightArm,legL=bones.LeftUpLeg,legR=bones.RightUpLeg;
 armL.userData.joint=bones.LeftForeArm;armL.userData.tip=bones.LeftHand;armL.userData.length=.26;armL.userData.radius=.045;
 armR.userData.joint=bones.RightForeArm;armR.userData.tip=bones.RightHand;armR.userData.length=.26;armR.userData.radius=.045;
 for(const [leg,knee,foot,side] of [[legL,bones.LeftLeg,bones.LeftFoot,'L'],[legR,bones.RightLeg,bones.RightFoot,'R']]){
  leg.userData.joint=knee;leg.userData.tip=foot;leg.userData.length=.80;leg.userData.radius=.06;leg.userData.side=side;
  // Punto de apoyo de la planta (hueso del pie) para instrumentación de suelo.
  const ankle=new T.Vector3().setFromMatrixPosition(foot.matrixWorld),sole=new T.Object3D();
  sole.position.copy(foot.worldToLocal(new T.Vector3(ankle.x,.012,ankle.z)));foot.add(sole);leg.userData.sole=sole;
 }
 for(const a of Object.values(actions))a.stop();
 const face={eyeGroups:[{scale:{y:1}},{scale:{y:1}}],gazeGroups:[{position:{x:0,y:0}},{position:{x:0,y:0}}],brows:[{position:{y:0},rotation:{z:0}},{position:{y:0},rotation:{z:0}}],smile:{scale:{y:1},visible:true},breathingMouth:{visible:false,scale:{y:.35}}};
 const pose={body:bones.Hips,legs:[legL,legR],arms:[armL,armR],head:bones.Head,...face,bones};
 return {g,pose,mixer,actions,gestures,current:null,bones,allBones,face,_T:T};
}
function play(m,name,k,weight=.92){
 // Reproduce un gesto horneado en el instante k∈[0,1] con el peso dado,
 // mezclado con la locomoción activa. Devuelve false si no hay clip (el
 // llamador usa el respaldo v0.8 con deltas).
 const a=m.gestures&&m.gestures[name];
 if(!a)return false;
 a.enabled=true;if(!a.isRunning())a.play();
 a.paused=true;
 const d=a.getClip().duration;
 a.time=((a.getClip().userData.loop?(Math.max(0,k)*d%d):Math.max(0,Math.min(1,k))*d)+d)%d;
 a.setEffectiveWeight(weight);
 return true;
}
function clearGestures(m){
 if(!m.gestures)return;
 for(const a of Object.values(m.gestures)){a.setEffectiveWeight(0)}
}
function hasGesture(m,name){return !!(m.gestures&&m.gestures[name])}
function actionDuration(m,clip){return m.actions[clip].getClip().duration||1}
const CROSSFADE=.16;
function begin(m,clip,time,clock=0){
 // Transición suave entre locomociones (correr → caminar → pararse →
 // manipular): la pose anterior se mezcla con la nueva durante un intervalo
 // fijo. El peso se deriva del reloj de la escena, nunca del tiempo real,
 // para que la búsqueda en la línea de tiempo sea siempre determinista.
 // El mixer puede omitir la escritura de un canal si el tiempo no cambia.
 // Retira primero nuestra modificación procedural del fotograma anterior.
 if(m.hipsDrop){const hip=m.bones.Hips;if(hip)hip.position.y+=m.hipsDrop;m.hipsDrop=0}
 if(m.deltaBases){for(const [bone,q] of m.deltaBases)bone.quaternion.copy(q);m.deltaBases.clear()}
 // Un salto de tiempo (pausa, búsqueda o edición en la línea de tiempo) no
 // debe arrastrar la mezcla del fotograma anterior: la pose depende solo
 // del instante consultado, nunca de por dónde se venía reproduciendo.
 const jumped=m.clock!==undefined&&Math.abs(clock-m.clock)>.25;
 if(jumped)m.fade=null;
 const next=m.actions[clip];
 if(m.current!==next){
  m.fade=(jumped||!m.current)?null:{from:m.current,time:m.current.time,at:clock};
  m.current=next;
 }
 for(const a of Object.values(m.actions))if(a!==next&&a!==(m.fade&&m.fade.from))a.stop();
 next.enabled=true;next.reset();next.play();next.paused=true;
 const d=actionDuration(m,clip);
 next.time=((time%d)+d)%d;
 if(m.fade&&m.fade.from&&m.fade.from!==next){
  const w=Math.max(0,Math.min(1,(clock-m.fade.at)/CROSSFADE));
  if(w<1){
   const from=m.fade.from;
   from.enabled=true;from.paused=true;from.time=m.fade.time;
   from.play();
   next.setEffectiveWeight(w);from.setEffectiveWeight(1-w);
  }else{
   m.fade.from.stop();
   next.setEffectiveWeight(1);
   m.fade=null;
  }
 }else next.setEffectiveWeight(1);
 m.clock=clock;
 m.mixer.update(0);
}

function delta(m,name,axis,angle){
 if(!angle)return;
 const b=m.bones[name],t=m._T;if(!b||!t)return;
 if(!m.deltaBases)m.deltaBases=new Map();
 if(!m.deltaBases.has(b))m.deltaBases.set(b,b.quaternion.clone());
 const parentQ=new t.Quaternion();
 for(const a of (b.userData.ancestors||[]))parentQ.multiply(a.quaternion);
 const inv=parentQ.invert();
 const v=new t.Vector3(axis==='x'?1:0,axis==='y'?1:0,axis==='z'?1:0).applyQuaternion(inv).normalize();
 b.quaternion.premultiply(new t.Quaternion().setFromAxisAngle(v,angle));
}
function dropHips(m,meters){const h=m.bones.Hips;if(h){const delta=meters*100;h.position.y-=delta;m.hipsDrop=(m.hipsDrop||0)+delta}}
/* IK experimental sobre las articulaciones reales, con objetivo en mundo.
 * No aplica límites anatómicos: el llamador debe verificar el resultado. */
function aimArm(m,side,target,weight=1){
 const T=m._T,arm=m.pose?.arms?.[side],elbow=arm?.userData.joint,hand=arm?.userData.tip;
 if(!T||!arm||!elbow||!hand||!target||![target.x,target.y,target.z,weight].every(Number.isFinite))return {ok:false,reason:'entrada_invalida'};
 const w=Math.max(0,Math.min(1,weight)),goal=new T.Vector3(target.x,target.y,target.z);
 m.g.updateMatrixWorld(true);
 const shoulder=arm.getWorldPosition(new T.Vector3()),elbowPos=elbow.getWorldPosition(new T.Vector3()),handPos=hand.getWorldPosition(new T.Vector3());
 const reach=shoulder.distanceTo(elbowPos)+elbowPos.distanceTo(handPos);
 if(goal.distanceTo(shoulder)>reach+1e-4)return {ok:false,reason:'fuera_de_alcance',reach,distance:goal.distanceTo(shoulder)};
 if(!m.deltaBases)m.deltaBases=new Map();
 for(const b of [arm,elbow])if(!m.deltaBases.has(b))m.deltaBases.set(b,b.quaternion.clone());
 const initial=[arm.quaternion.clone(),elbow.quaternion.clone()];
 const from=new T.Vector3(),to=new T.Vector3(),p=new T.Vector3(),end=new T.Vector3();
 const turn=new T.Quaternion(),world=new T.Quaternion(),parent=new T.Quaternion();
 for(let iter=0;iter<12;iter++){
  for(const joint of [elbow,arm]){
   m.g.updateMatrixWorld(true);joint.getWorldPosition(p);hand.getWorldPosition(end);
   from.copy(end).sub(p);to.copy(goal).sub(p);
   if(from.lengthSq()<1e-12||to.lengthSq()<1e-12)continue;
   turn.setFromUnitVectors(from.normalize(),to.normalize());
   joint.getWorldQuaternion(world);joint.parent.getWorldQuaternion(parent);
   joint.quaternion.copy(parent.invert().multiply(turn).multiply(world)).normalize();
  }
  m.g.updateMatrixWorld(true);if(hand.getWorldPosition(end).distanceTo(goal)<.005)break;
 }
 const solved=[arm.quaternion.clone(),elbow.quaternion.clone()];
 for(const [i,b] of [arm,elbow].entries())b.quaternion.copy(initial[i]).slerp(solved[i],w);
 m.g.updateMatrixWorld(true);
 return {ok:true,reach,distance:hand.getWorldPosition(end).distanceTo(goal)};
}
const api={load,create,begin,delta,dropHips,aimArm,play,clearGestures,hasGesture,gestures:GESTURES,version:'0.9',fallback:'0.8',ASSET_URL};
window.StudioRealistic=api;
})();
