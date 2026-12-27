/* LUDOMUNDO · reproducción realista v0.8 directamente en LUDO Studio.
   Carga una sola vez el GLB esquelético histórico (teen-rigged.glb, CC0),
   clona el esqueleto por alumno y combina los clips run/walk con gestos
   procedurales deterministas sobre los huesos. No depende de Blender, del Mac
   ni de peticiones externas: el GLB y este guion se sirven con la aplicación. */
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
 return {T,source,run,walk,clips,teamMats:{}};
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
 return {g,pose,mixer,actions,current:null,bones,allBones,face,_T:T};
}
function actionDuration(m,clip){return m.actions[clip].getClip().duration||1}
const CROSSFADE=.16;
function begin(m,clip,time,clock=0){
 // Transición suave entre locomociones (correr → caminar → pararse →
 // manipular): la pose anterior se mezcla con la nueva durante un intervalo
 // fijo. El peso se deriva del reloj de la escena, nunca del tiempo real,
 // para que la búsqueda en la línea de tiempo sea siempre determinista.
 const next=m.actions[clip];
 if(m.current!==next){
  m.fade={from:m.current,time:m.current?m.current.time:0,at:clock};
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
 const parentQ=new t.Quaternion();
 for(const a of (b.userData.ancestors||[]))parentQ.multiply(a.quaternion);
 const inv=parentQ.invert();
 const v=new t.Vector3(axis==='x'?1:0,axis==='y'?1:0,axis==='z'?1:0).applyQuaternion(inv).normalize();
 b.quaternion.premultiply(new t.Quaternion().setFromAxisAngle(v,angle));
}
function dropHips(m,meters){const h=m.bones.Hips;if(h)h.position.y-=meters*100}
const api={load,create,begin,delta,dropHips,ASSET_URL};
window.StudioRealistic=api;
})();
