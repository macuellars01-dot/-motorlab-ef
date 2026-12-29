/* Prueba los fotogramas horneados, no la descripción declarativa del gesto. */
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const root=path.resolve(__dirname,"..");

(async()=>{
 const source=fs.readFileSync(path.join(root,"three-r160.module.js"));
 const T=await import("data:text/javascript;base64,"+source.toString("base64"));
 const script=fs.readFileSync(path.join(root,"studio-realistic.js"),"utf8")
  .replace("window.StudioRealistic=api;","window.StudioRealistic=api;window.testBake=bake;");
 const window={};vm.runInNewContext(script,{window,console});
 const scene=new T.Group();
 const names=["RightArm","RightForeArm","Spine01","LeftArm","LeftForeArm","Spine","Head",
  "RightUpLeg","RightLeg","RightFoot","LeftUpLeg","LeftLeg","LeftFoot","neck"];
 for(const name of names){const b=new T.Bone();b.name=name;scene.add(b)}
 const clips=window.testBake(T,{source:scene});
 function sample(clip,bone,index){
  const track=clips[clip].tracks.find(t=>t.name===bone+".quaternion");
  assert.ok(track,`${clip}: falta ${bone}`);
  return new T.Quaternion().fromArray(track.values,index*4);
 }
 const identity=new T.Quaternion();
 assert.ok(sample("throw","RightArm",6).angleTo(identity)>1,"throw debe girar el brazo en X");
 assert.ok(sample("catch","LeftArm",6).angleTo(identity)>.7,"catch debe girar el brazo en X");
 assert.ok(sample("kick","Spine",6).angleTo(identity)>.15,"kick debe girar el tronco en Y");
  const hold=sample("hold_hoop","LeftArm",6);
  assert.ok(Math.abs(hold.x)>.1&&Math.abs(hold.z)>.1,"el agarre combina X y Z");
  // El mismo rig se conserva entre renders. Una pose agachada no puede bajar
  // la cadera repetidamente cuando se evalúa el mismo instante detenido.
  const hip=new T.Bone();hip.name="Hips";hip.position.y=100;
  const rig=new T.Group();rig.add(hip);
  const mixer=new T.AnimationMixer(rig);
  const clip=new T.AnimationClip("walk",1,[new T.VectorKeyframeTrack("Hips.position",[0,1],[0,100,0,0,100,0])]);
  const action=mixer.clipAction(clip);
  const avatar={bones:{Hips:hip},mixer,actions:{walk:action},current:null};
  const R=window.StudioRealistic;
  for(let i=0;i<20;i++){R.begin(avatar,"walk",.1,.1);R.dropHips(avatar,.5)}
  assert.ok(Math.abs(hip.position.y-50)<1e-5,"la flexión acumuló desplazamiento de cadera: "+hip.position.y);
  R.begin(avatar,"walk",.1,.2);
  assert.ok(Math.abs(hip.position.y-100)<1e-5,"la cadera debe recuperarse al incorporarse");
  const arm=new T.Bone();arm.name="RightArm";arm.userData.ancestors=[];rig.add(arm);
  avatar.bones.RightArm=arm;avatar._T=T;
  for(let i=0;i<20;i++){R.begin(avatar,"walk",.1,.1);R.delta(avatar,"RightArm","x",.4)}
  assert.ok(Math.abs(arm.quaternion.angleTo(identity)-.4)<1e-5,"la rotación procedural no debe acumularse");
  R.begin(avatar,"walk",.1,.2);
  assert.ok(arm.quaternion.angleTo(identity)<1e-5,"la rotación procedural debe retirarse al finalizar");
  const chain=new T.Group(),upper=new T.Bone(),elbow=new T.Bone(),hand=new T.Bone();
  elbow.position.y=-1;hand.position.y=-1;chain.add(upper);upper.add(elbow);elbow.add(hand);
  upper.userData.joint=elbow;upper.userData.tip=hand;
  const ik={g:chain,_T:T,pose:{arms:[upper]}};
  const reach=R.aimArm(ik,0,{x:1,y:-1,z:0});
  assert.ok(reach.ok&&reach.distance<.01,"IK no llega al objetivo alcanzable: "+JSON.stringify(reach));
  assert.equal(R.aimArm(ik,0,{x:8,y:0,z:0}).reason,"fuera_de_alcance");
 console.log("Gestos horneados: ejes X/Y/Z y combinación verificados");
})().catch(err=>{console.error(err);process.exitCode=1});
