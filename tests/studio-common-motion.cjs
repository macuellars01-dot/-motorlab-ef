const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('studio-editor.js','utf8');
function part(a,b){
 const i=src.indexOf(a),j=src.indexOf(b,i);
 assert.ok(i>=0&&j>i,a);
 return src.slice(i,j);
}
const api=new Function('window',[
 part('const norm=', '\n'),part('function points(o)','\n'),
 part('function pathState(o,t)','// Cadena de posesión'),
 part('const smooth01=', '\n'),part('function pathFacing','function posePupil'),
 part('function planShots','function directorShot'),
 'return {stanceAt,pathFacing,isUnderbote,shots(board){objects=board;return planShots(20)}};var objects;'
].join('\n'))({});
const description='Dos equipos en filas. El último pasa el balón entre las piernas. El primero sale botando, rodea un cono y vuelve al final de su fila.';
assert.ok(api.isUnderbote({title:'Otro título',description}));
for(const term of ['Dos equipos','entre las piernas','botando','rodea un cono','final de su fila']){
 assert.ok(!api.isUnderbote({description:description.replace(term,'')}));
}
const player={kind:'alumno',id:1,x:0,y:0,path:[{x:100,y:0,at:80},{x:100,y:100,at:100}]};
assert.equal(api.pathFacing(player,.6,20),Math.PI/2);
assert.equal(api.pathFacing(player,.95,20),0);
for(const action of ['catch','crouch']){
 const p={...player,motionCues:[{action,from:20,to:40}]};
 assert.ok(api.stanceAt(p,30,false)>0);
 assert.equal(api.stanceAt(p,30,true),0);
 assert.equal(api.stanceAt(p,40,false),0);
}
const team=Array.from({length:12},(_,i)=>({...player,id:i+1}));
const prop={id:13,kind:'aro',path:[],carryCues:[{from:0,to:100,player:3}]};
const shots=api.shots([...team,prop]);
assert.equal(shots[0].mode,'wide');
assert.equal(shots.at(-1).mode,'wide');
assert.deepEqual(shots[1].ids,[13,3]);
assert.equal(shots[1].mode,'follow');
assert.equal(api.shots([...team,prop,{...prop,id:14,carryCues:[{from:0,to:100,player:4}]}])[1].mode,'group');
console.log('OK: reglas, orientación, apoyos y cámara colectiva');
