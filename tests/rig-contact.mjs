import fs from 'node:fs';
import * as T from './three-r160.mjs';
import assert from 'node:assert/strict';
const j=JSON.parse(fs.readFileSync(new URL('./rig.json',import.meta.url))),source=new T.Group();
const nodes=j.nodes.map(n=>{
 const x=new T.Bone();x.name=n.name;
 if(n.translation)x.position.fromArray(n.translation);
 if(n.scale)x.scale.fromArray(n.scale);
 if(n.rotation)x.quaternion.fromArray(n.rotation);
 return x;
});
j.nodes.forEach((n,i)=>n.children?.forEach(k=>nodes[i].add(nodes[k])));
j.scenes[j.scene??0].nodes.forEach(i=>source.add(nodes[i]));
function values(i){
 const data=Buffer.from(j.samples[i],'base64');
 return new Float32Array(data.buffer,data.byteOffset,data.length/4);

}
const asset={T,source,teamMats:{}};
for(const a of j.animations)asset[a.name]=new T.AnimationClip(a.name,-1,a.channels.map(c=>{
 const s=a.samplers[c.sampler],k=c.target.path;
 const Track=k==='rotation'?T.QuaternionKeyframeTrack:T.VectorKeyframeTrack;
 return new Track(nodes[c.target.node].name+'.'+({rotation:'quaternion',translation:'position',scale:'scale'}[k]),values(s.input),values(s.output));
}));
globalThis.window={};
window.low=Infinity;window.high=-Infinity;window.bad=0;window.hand=JSON.parse(fs.readFileSync('tests/hand.json'));
await import('../studio-realistic.js');
const editor=fs.readFileSync('studio-editor.js','utf8');
function part(a,b){const i=editor.indexOf(a),k=editor.indexOf(b,i);assert(i>=0&&k>i);return editor.slice(i,k)}
import {execFileSync} from 'node:child_process';
const measure=new Function('T','avatar','progress','seconds','yaw','scene',`
const unit=.025,stanceAt=()=>0,activeCues=()=>[],freeRole=()=>null,pairPhase=()=>null;
const [player,tool]=scene??[{x:0,y:0,path:[],id:1,kind:'alumno',start:5,end:95},{x:0,y:0,id:2,kind:'chino',carryCues:[{player:1,from:50,to:100}]}];
const objects=[player,tool],players=new Map([[1,player]]),item={g:new T.Group()},carrier={avatar,real:true,g:avatar.g,pose:avatar.pose},models=new Map([[1,carrier],[2,item]]);
const toWorld=p=>({x:p.x*unit,z:p.y*unit}),carryCenter=basePositionAt;
${editor.match(/function points\(o\)[^\n]+/)[0]}
${part('function pathState(o,t)','// Underbote:')}
${part('const smooth01=x','function posePupil')}
${part('function floorReachExtra',' if((spread||o.underbote)&&!moving)')}
}
const q=toWorld(pathState(player,progress)),anchor=toWorld(progress<.75?tool:basePositionAt(player,1));
yaw??=pathFacing(player,progress,seconds);
const fx=Math.sin(yaw),fz=Math.cos(yaw),dx=anchor.x-q.x,dz=anchor.z-q.z;
const back=floorBallStance(tool,player,progress*100,seconds,dx*fx+dz*fz,dx*fz-dz*fx,1);
carrier.g.rotation.y=yaw;
carrier.g.position.set(q.x-fx*back,0,q.z-fz*back);
item.g.position.set(anchor.x,0,anchor.z);
poseRealistic(carrier,player,progress<.95,seconds);
for(const tool of [objects[1]]){
${part('const shape=floorTool(tool);','// Una misma transformación')}
const hand=avatar.bones.RightHand;
const origin=item.g.position;
let min=Infinity,inside=0;
const p=new T.Vector3(),elbow=new T.Vector3();
for(const pt of window.hand){
 p.fromArray(pt).applyMatrix4(hand.matrixWorld).lerp(elbow.fromArray(pt,3).applyMatrix4(avatar.bones.RightForeArm.matrixWorld),pt[6]).sub(origin);
 const r=Math.hypot(p.x,p.z);
 const gap=Math.min(Math.hypot(r-.12,p.y-.13)-.02,Math.max(.01-p.y,p.y-.12,(r-.32+(p.y-.01)*.19/.11)/2));
 if(gap<0)inside++;
 min=Math.min(min,gap);
}
window.low=Math.min(window.low,min); window.high=Math.max(window.high,min);window.bad=Math.max(window.bad,inside);
return avatar.bones.RightHand.getWorldPosition(new T.Vector3()).distanceTo(item.g.position.clone().add(new T.Vector3(0,.192,0)));
`);
let worst=0;
for(const t of [.5,.501,.504,.507,.52,.75,.98,.993,.996,.999,1])for(const yaw of [0,Math.PI,Math.PI/2,-Math.PI/2]){
 const d=measure(T,window.StudioRealistic.create(asset,{}),t,12,yaw);
 assert(d<.01,'Distancia de agarre fuera de tolerancia: '+d);
 worst=Math.max(worst,d);
}

console.log('Contacto 3D aislado · máximo en mm',worst*1000);

const scenes=JSON.parse(execFileSync('python3',['-B','-c',`
import sys,json
sys.path.insert(0,'backend')
import video_ai as v
print(json.dumps([v.scene(v.retrieval_plan(n),n)[:2] for n in (6,20,24,60)]))
`]));
for(const scene of scenes)for(const seconds of [6,12,16,20]){
 const avatar=window.StudioRealistic.create(asset,{});
 let max=0,when;
 for(let i=0;i<=500;i++){
  const t=.5+i/1000,d=measure(T,avatar,t,seconds,null,scene);
  assert(d<.01,"Contacto en movimiento fuera de tolerancia: "+d);
  if(d>max){max=d;when=t}
 }
 console.log("Salida",scene[0].x,"duración",seconds,"máximo mm",max*1000,"instante",when);
}
assert.equal(window.bad,0);assert(window.high<.005);console.log("Separación mínima y máxima de la mano en mm",window.low*1000,window.high*1000)
