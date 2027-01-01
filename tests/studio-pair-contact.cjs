const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('studio-editor.js','utf8');
const [phase,point]=Function('smooth01',src.slice(src.indexOf('function pairPhase('),src.indexOf('function floorReachExtra('))+';return [pairPhase,pairPoint]')(x=>x*x*(3-2*x));
const c={player:0,coPlayer:1,from:10,to:80};
for(const kind of ['banco','colchoneta','pelota_gigante']){
 const obj={kind,carryCues:[c]};
 for(const t of [10,10.25,11,45,60,79,79.75,80]){
  assert.deepEqual(phase(obj,0,t,30),phase(obj,1,t,30));
  assert.equal(phase(obj,0,t,30).weight,1);
 }
 for(const t of [10,80])assert.equal(phase(obj,0,t,30).lift,0);
 assert.equal(phase(obj,0,45,30).lift,1);
 assert.equal(phase(obj,2,45,30),null);
 assert.equal(phase({...obj,carryCues:[{...c,coPlayer:null}]},0,45,30),null);
 for(const side of [-1,1])for(const end of [-1,1]){
  const [x,y,z]=point(kind,side,end);
  if(kind==='pelota_gigante')assert(Math.abs(Math.hypot(x,y-.375,z)-.375)<1e-8);
  else assert.equal(z,end*(kind==='banco'?.175:.325));
 }
}
console.log('OK · tiempos compartidos, cuatro agarres y exclusión individual');
const [stance,lean]=Function(src.slice(src.indexOf('function pairStance('),src.indexOf('function floorReachExtra('))+';return [pairStance,pairLean]')();
for(const [kind,width] of [['banco',.175],['colchoneta',.325],['pelota_gigante',.375]]){
 for(const lift of [0,.5,1]){
  const tx=stance(kind,1,1,lift)-width;
  assert(tx>=.28&&tx<=.37);
  const arms=[0,.06].map(cross=>({x:0,y:.35,tx,ty:-.16,cross,reach:.51}));
  const t=lean(arms);
  assert(t>0&&t<=.96);
  assert.equal(lean(arms.slice().reverse()),t);
  for(const a of arms)assert(Math.hypot(.35*Math.sin(t)-tx,.35*Math.cos(t)-a.ty,a.cross)<a.reach);
 }
}
console.log('OK · postura según anchura y alcance de ambos brazos');
const bend=Function('return '+src.slice(src.indexOf('function pairBend('),src.indexOf('function pairStance(')))();
for(const kind of ['banco','colchoneta','pelota_gigante']){
 const obj={kind,carryCues:[c]};
 let last=1;
 for(let i=0;i<=100;i++){
  const depth=bend(kind,{weight:1,lift:i/100});
  assert(depth>=0&&depth<=last);
  last=depth;
 }
 assert.equal(last,0);
 for(const t of [0,.25,1])assert.equal(bend(kind,phase(obj,0,10+t,30)),bend(kind,phase(obj,1,80-t,30)));
}
console.log('OK · flexión simétrica y transporte sin flexión adicional');
const mat=Function('return '+src.slice(src.indexOf('function pairMatBlend('),src.indexOf('function pairLean(')))();
for(const kind of ['banco','pelota_gigante'])assert.equal(mat(kind,0,1),0);
for(const h of [0,.035])assert.equal(mat('colchoneta',h,1),1);
for(const h of [.22,.414,.87])assert.equal(mat('colchoneta',h,1),0);
const low=[{x:0,y:.35,tx:.36,ty:-.31,cross:.02,reach:.46}];
assert(lean(low,.32)>lean(low));
assert(lean(low,.32)<=1.28);
console.log('OK · ajuste exclusivo de colchoneta cerca del suelo');
const drop=Function('return '+src.slice(src.indexOf('function pairMatDrop('),src.indexOf('function pairMatBlend(')))();
assert.equal(drop(.35,.07,.5),0);
assert.equal(drop(.75,.1,.5),.075);
for(const gap of [.018,.021,.038,.041]){
 const horizontal=.13,reach=.5,vertical=Math.sqrt((reach+gap)**2-horizontal**2);
 const lowered=drop(vertical,horizontal,reach);
 assert(lowered>0&&lowered<=.075);
 assert(Math.hypot(vertical-lowered,horizontal)<reach);
}
console.log('OK · descenso de pelvis limitado según alcance');
