// Desde la raíz del proyecto: node tests/studio-rig-grip.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'studio-rig-'));
const moduleURL=name=>pathToFileURL(path.join(tmp,name)).href;
let T,GLTFLoader;
try{
 fs.writeFileSync(path.join(tmp,'package.json'),'{"type":"module"}');
 for(const name of ['three-r160.module.js','gltf-loader-r160.js','gltf-buffer-utils-r160.js'])
  fs.copyFileSync(name,path.join(tmp,name));
 T=await import(moduleURL('three-r160.module.js'));
 ({GLTFLoader}=await import(moduleURL('gltf-loader-r160.js')));
}finally{fs.rmSync(tmp,{recursive:true,force:true})}
// Omitir imágenes al cargar el esqueleto en Node, sin tocar el GLB en disco.
const buf=fs.readFileSync('realistic-engine-v08/assets/teen-rigged-lod.glb'),end=20+buf.readUInt32LE(12);
const json=JSON.parse(buf.subarray(20,end));delete json.images;delete json.textures;json.materials=json.materials.map(()=>({}));
const raw=Buffer.from(JSON.stringify(json));buf.fill(32,20,end);raw.copy(buf,20);
globalThis.window={};globalThis.self=globalThis;
const gltf=await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length),'');
eval(fs.readFileSync('studio-realistic.js','utf8').replace('const api={load','const api={prepare,load'));
const R=window.StudioRealistic,asset=R.prepare(T,gltf),src=fs.readFileSync('studio-editor.js','utf8'),av=R.create(asset,{color:'#2563eb'});
const o={kind:'alumno',id:1,path:[],x:0,y:0,motionCues:[{action:'hold_hoop_vertical',from:0,to:100}]},m={avatar:av,g:av.g},progress=.5,unit=.025;
const activeCues=o=>o.motionCues,pathState=()=>({x:0,y:0,d:0}),stanceAt=()=>0,smooth01=x=>Math.min(1,Math.max(0,x));
const pose=eval('('+src.slice(src.indexOf('function poseRealistic('),src.indexOf('// Passes reuse')).trim()+')');
const wp=b=>b.getWorldPosition(new T.Vector3());
const grip=eval('(()=>{'+src.slice(src.indexOf('function gripVerticalHoop'),src.indexOf('function poseRealistic'))+';return [gripVerticalHoop,hoopGripDistance]})()');
const ring=new T.Mesh(new T.TorusGeometry(.45,.02));
let worst=0,old=0;
for(const yaw of [0,Math.PI,Math.PI/2,-Math.PI/2])for(const scale of [.65,1,1.2]){
 av.g.rotation.y=yaw;av.g.position.set(1,0,2);av.g.scale.setScalar(scale);
 ring.position.set(1+.4*scale*Math.sin(yaw),.47*scale,2+.4*scale*Math.cos(yaw));
 ring.scale.setScalar(scale);ring.rotation.y=yaw+Math.PI/2;
 pose(m,{...o,scale},false,24);
 const gaps=()=>av.pose.arms.map(a=>grip[1](ring,wp(a.userData.tip)));
 old=Math.max(old,...gaps());grip[0]({avatar:av},ring);worst=Math.max(worst,...gaps());
}
assert.ok(worst<.05, String(worst)); console.log("Distancia máxima al eje del tubo (m)",worst);
av.g.scale.setScalar(1);av.g.position.set(0,0,0);av.g.rotation.y=0;
o.motionCues=[{action:'duck_hoop',from:47,to:53},{action:'pass_through_hoop',from:49,to:51}];
pose(m,o,true,24);
const low=Math.min(...av.pose.legs.map(l=>wp(l.userData.sole).y));
assert.ok(Math.abs(low-.012)<.001);
assert.ok(wp(av.bones.Head).y<.8);
const models=new Map([[1,{g:av.g,avatar:av,pose:av.pose}]]);
const track=eval('('+src.slice(src.indexOf('function trackPasses('),src.indexOf('function passPose(')).trim()+')');
o.motionCues=[];
const seg={from:2,to:3,start:10,end:90};
const near={seg,pos:new T.Vector3(1,1,1)},far={seg,pos:new T.Vector3(-3,1,2)};
for(const flights of [[near,far],[far,near]]){
 av.g.rotation.y=0;
 track(new Map([[1,o]]),flights,20);
 assert.ok(Math.abs(av.g.rotation.y-Math.PI/4*.55)<1e-6);
}
