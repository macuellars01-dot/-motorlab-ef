// Run from the repository root with node tests/studio-underbote.cjs
const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('studio-editor.js','utf8');
function section(a,b){
 const start=src.indexOf(a),end=src.indexOf(b,start);
 assert.ok(start>=0&&end>start,a);return src.slice(start,end);
}
const api=new Function('window',[
 section('const norm=', '\n'),
 section('function points(o)', '\n'),
 section('function pathState(o,t)', '// Cadena de posesión'),
 section('function validCarryBoard','function validHoopCaveBoard'),
 'return {underboteScene,isUnderbote,underboteStance,carryState,basePositionAt,validCarryBoard};'
].join('\n').replace('function validCarryBoard','const carryKinds=new Set(["balon"]);function validCarryBoard'))({});
assert.ok(api.isUnderbote({title:'El Underbote'}));
assert.ok(!api.isUnderbote({title:'Relevo con aros'}));
assert.throws(()=>api.underboteScene(5,'Underbote'));
for(let n=6;n<=60;n++){
 const board=JSON.parse(JSON.stringify(api.underboteScene(n,'Underbote').objects));
 assert.equal(board.length,n+4);
 assert.ok(api.validCarryBoard(board));
 for(const y of [150,330]){
  const row=board.filter(o=>o.y===y&&o.kind==='alumno');
  const ball=board.find(o=>o.kind==='balon'&&o.y===y);
  const cone=board.find(o=>o.kind==='cono'&&o.y===y);
  assert.ok(row.every(o=>o.angle===270&&api.underboteStance(o,11)===1));
  assert.ok(row[0].path.some(p=>p.x>cone.x));
  assert.equal(row[0].path.at(-1).x,row.at(-1).x);
  for(const [a,b,receiver] of [[6,18,row[0]],[77,89,row[1]]]){
   let x=0;
   for(let t=a;t<=b;t++){
    const state=api.carryState(ball,t/100,board);
    assert.ok(!state.held&&state.rest.x>=x&&state.rest.y===y);
    x=state.rest.x;
    assert.ok(row.every(p=>api.underboteStance(p,t)===1));
   }
   assert.equal(x,row[0].x);
   assert.equal(api.carryState(ball,(b+6)/100,board).held.player.id,receiver.id);
  }
  for(let i=0;i<=200;i++){
   const xy=row.map(p=>api.basePositionAt(p,i/200));
   for(let j=1;j<xy.length;j++)assert.ok(Math.hypot(xy[0].x-xy[j].x,xy[0].y-xy[j].y)>=row[0].scale*24);
  }
 }
}
console.log("Underbote OK: 55 tamaños de grupo, dos filas y dos pases por fila");
