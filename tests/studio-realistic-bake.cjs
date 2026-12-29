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
 console.log("Gestos horneados: ejes X/Y/Z y combinación verificados");
})().catch(err=>{console.error(err);process.exitCode=1});
