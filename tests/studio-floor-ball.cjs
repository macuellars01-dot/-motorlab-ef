const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('studio-editor.js','utf8');
const floorTool=Function('return '+src.slice(src.indexOf('function floorTool('),src.indexOf('function floorBallStance(')))();
const phase=Function('floorTool','smooth01','return '+src.slice(src.indexOf('function floorBallPhase('),src.indexOf('function poseRealistic(')))(floorTool,x=>x*x*(3-2*x));
const c={player:0,from:10,to:65}, b={kind:'balon',carryCues:[c]},p={id:0};
for(const t of [10,65]){
 assert.equal(phase(b,p,t,30),1);
 for(const d of [-1,1]){
  assert.equal(phase(b,p,t+d*2,30),0);
  assert(phase(b,p,t+d,30)>0&&phase(b,p,t+d,30)<1);
 }
 for(const change of [{kind:'cono'},{passSequence:[{}]},{carryCues:[c,c]},{carryCues:[{...c,coPlayer:1}]},{shotLink:{}},{underbote:'roll'}])assert.equal(phase({...b,...change},p,t,30),0);
 assert.equal(phase(b,{id:1},t,30),0);
}
console.log('OK · tiempos de flexión y exclusiones');
const stance=Function('floorTool','smooth01',src.slice(src.indexOf('function floorBallStance('),src.indexOf('function poseRealistic('))+';return floorBallStance')(floorTool,x=>x*x*(3-2*x));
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
const contact=Function('floorTool','smooth01',src.slice(src.indexOf('function floorContactWeight('),src.indexOf('function poseRealistic('))+';return floorContactWeight')(floorTool,x=>x*x*(3-2*x));
for(const t of [10,65]){
 assert.equal(contact(b,p,t,30),1);
 for(const d of [-1,1]){
  assert.equal(contact(b,p,t+d*.125,30),.5);
  assert.equal(contact(b,p,t+d*.25,30),0);
 }
 assert.equal(contact({...b,passSequence:[{}]},p,t,30),0);
}
console.log('OK · ajuste limitado a 75 ms alrededor del contacto');
for(const [kind,r] of [['pica',0],['aro',.45],['aro_grande',.475],['aro_pequeno',.25]]){
 const tool={...b,kind};
 assert.equal(floorTool(tool).radius,r);
 assert.equal(phase(tool,p,10,30),1);
 assert.equal(phase(tool,p,65,30),1);
 assert.equal(phase({...tool,carryCues:[c,c]},p,10,30),0);
 assert.equal(phase({...tool,carryCues:[{...c,coPlayer:1}]},p,10,30),0);
}
console.log('OK · pica y tres tamaños de aro');
const flex=Function('return '+src.slice(src.indexOf('function floorReachAngle('),src.indexOf('function floorTool(')))();
assert.equal(flex(.5,.3,.9,1),0);
assert.equal(flex(1,.2,.3,1),.62);
for(const angle of [1.1,1.3,1.5]){
 const correction=flex(.6,.4,.45,angle);
 const distance=Math.sqrt(.52-.48*Math.cos(angle-correction));
 if(angle===1.5){assert.equal(correction,.62);assert(distance>.45)}else assert(distance<=.450001);
}
console.log('OK · alcance y límite de inclinación');
const extra=Function(src.slice(src.indexOf('function floorReachExtra('),src.indexOf('function floorTool('))+';return floorReachExtra')();
assert.equal(extra(.6,.3,.45,1.4,0),0);
assert.equal(extra(.6,.3,.45,1.4,-.01),0);
assert.equal(extra(1,.2,.3,1,.1),.34);
for(const gap of [.013,.041,.036,.058]){
 const angle=Math.acos((.6**2+.3**2-(.45+gap)**2)/.36);
 const turn=extra(.6,.3,.45,angle,gap);
 assert(turn>0&&turn<=.34);
 assert(Math.sqrt(.45-.36*Math.cos(angle-turn))<=.45);
}
console.log('OK · alcance adicional en cuatro casos geométricos');
