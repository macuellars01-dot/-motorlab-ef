const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('studio-editor.js','utf8');
const phase=Function('smooth01','return '+src.slice(src.indexOf('function floorBallPhase('),src.indexOf('function poseRealistic(')))(x=>x*x*(3-2*x));
const c={player:0,from:10,to:65}, b={kind:'balon',carryCues:[c]},p={id:0};
for(const t of [10,65]){
 assert.equal(phase(b,p,t,30),1);
 for(const d of [-1,1]){
  assert.equal(phase(b,p,t+d*2,30),0);
  assert(phase(b,p,t+d,30)>0&&phase(b,p,t+d,30)<1);
 }
 for(const change of [{kind:'aro'},{passSequence:[{}]},{carryCues:[c,c]},{carryCues:[{...c,coPlayer:1}]},{shotLink:{}},{underbote:'roll'}])assert.equal(phase({...b,...change},p,t,30),0);
 assert.equal(phase(b,{id:1},t,30),0);
}
console.log('OK · tiempos de flexión y exclusiones');
const stance=Function('smooth01',src.slice(src.indexOf('function floorBallStance('),src.indexOf('function poseRealistic('))+';return floorBallStance')(x=>x*x*(3-2*x));
for(const t of [10,65]){
 assert.equal(stance(b,p,t,30,0,0,1),.39);
 assert.equal(stance(b,p,t,30,.5,0,1),0);
 assert.equal(stance(b,p,t,30,0,.7,1),0);
 assert.equal(stance({...b,passSequence:[{}]},p,t,30,0,0,1),0);
}
assert.equal(stance(b,p,35,30,0,0,1),0);
console.log('OK · separación en recogida y depósito');
const shift=Function('return '+src.slice(src.indexOf('function floorGripShift('),src.indexOf('function floorBallPhase(')))();
for(const [gap,elapsed] of [[.103,.225],[.129,.225],[.038,.075],[-.008,.15]]){
 const d=.115+gap;
 assert(Math.abs(d*(1-shift(d,.115,elapsed))-.115)<1e-8);
}
assert.equal(shift(.170,.115,0),0);
assert.equal(shift(.170,.115,-.075),0);
assert.equal(shift(0,.115,.15),0);
console.log('OK · corrección radial y reposo en suelo');
const contact=Function('smooth01',src.slice(src.indexOf('function floorContactWeight('),src.indexOf('function poseRealistic('))+';return floorContactWeight')(x=>x*x*(3-2*x));
for(const t of [10,65]){
 assert.equal(contact(b,p,t,30),1);
 for(const d of [-1,1]){
  assert.equal(contact(b,p,t+d*.125,30),.5);
  assert.equal(contact(b,p,t+d*.25,30),0);
 }
 assert.equal(contact({...b,passSequence:[{}]},p,t,30),0);
}
console.log('OK · ajuste limitado a 75 ms alrededor del contacto');
