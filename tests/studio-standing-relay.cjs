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
 section('function validCarryBoard','function validPassSequenceBoard'),
 'return {standingHoopScene,standingHoopRelay,validCarryBoard,validHoopCaveBoard,basePositionAt};'
].join('\n').replace('function validCarryBoard','const carryKinds=new Set(["aro"]);function validCarryBoard'))({});
assert.ok(api.standingHoopRelay({description:'Un alumno sostiene el aro vertical, otro lo atraviesa y vuelve para dar el relevo.'}));
assert.ok(!api.standingHoopRelay({description:'Corre a buscar el aro vertical, lo sostiene, otro lo atraviesa y vuelve para dar el relevo.'}));
for(let n=6;n<=60;n++){
 const scene=api.standingHoopScene(n,'Relevo'),board=scene.objects;
 assert.equal(board.length,n+2);
 assert.ok(api.validCarryBoard(board)&&api.validHoopCaveBoard(board));
 for(const hoop of board.filter(o=>o.kind==='aro')){
  const [a,b,c]=hoop.carryCues.map(c=>board.find(o=>o.id===c.player));
  const pos=(p,t)=>api.basePositionAt(p,t/100);
  assert.equal(pos(a,0).x,hoop.x);
  assert.equal(pos(b,17).x,hoop.x);
  assert.equal(pos(c,53).x,hoop.x);
  assert.equal(pos(board.find(o=>o.id===hoop.carryCues[3].player),89).x,hoop.x);
  assert.equal(pos(c,39).x,390);
  assert.equal(pos(a,39).x,390);
  assert.equal(pos(b,86).y,hoop.y);
  assert.ok(pos(b,86).x<pos(a,86).x);
 }
 if(process.argv.includes('--json'))console.log(JSON.stringify(scene));
}
