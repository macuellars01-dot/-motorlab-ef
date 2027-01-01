const assert=require('node:assert/strict');
const src=require('node:fs').readFileSync('studio-editor.js','utf8');
const models=new Map([[0,{real:true}],[1,{real:true}]]);
const players=new Map([[0,{path:[]}],[1,{path:[]}]]);
const [eligible,timing]=Function('models','smooth01',src.slice(src.indexOf('function chestPass('),src.indexOf('function chestPose('))+';return [chestPass,passTiming]')(models,x=>x*x*(3-2*x));
const ball={kind:'balon',passSequence:[{from:0,to:1,start:20,end:36},{from:1,to:0,start:42,end:58}]};
assert(eligible(ball,players));
for(const spec of [{carryCues:[{}]},{kind:'pelota_gigante'},{shotLink:{}},{passSequence:[]}])assert(!eligible({...ball,...spec},players));
players.get(1).path.push({x:1,y:2});
assert(!eligible(ball,players));
for(const {start,end} of ball.passSequence){
 assert.equal(timing(start,start,end,30).release,1);
 assert.equal(timing(end,start,end,30).receive,1);
 assert.deepEqual(timing((start+end)/2,start,end,30),{release:0,receive:0,look:1});
}
assert(Math.abs(Math.hypot(.092,.069)-.115)<1e-8);
console.log('OK · tiempos de ida y vuelta, radio del balón y exclusiones');
const anchor=Function('toWorld','basePositionAt',src.slice(src.indexOf('function passAnchor('),src.indexOf('function activePassSegment('))+';return passAnchor')(p=>p,p=>p);
for(const [x,z] of [[1,0],[-1,0],[0,1],[3,4]]){
 const args=[{x:0,z:0},{x,z},.2,30,1];
 for(const [enabled,r] of [[true,.39],[false,.45]]){
  const pos=anchor(...args,enabled);
  assert(Math.abs(Math.hypot(pos.x,pos.z)-r)<1e-8);
  assert(pos.x*x+pos.z*z>0);
 }
}
console.log('OK · anclajes de pecho y convencionales en cuatro direcciones');
if(process.argv[2]==='--csv'){
 const rows=require('node:fs').readFileSync(0,'utf8').trim().split(/\r?\n/).slice(1).map(l=>l.split(','));
 assert.equal(rows.length,24);
 const gaps=[];
 for(const [phase,times,col] of [
  ['Salida ida',[19,19.75,20],2],['Recepcion ida',[36,36.25,37],4],
  ['Salida vuelta',[41,41.75,42],4],['Recepcion vuelta',[58,58.25,59],2]
 ]){
  for(const time of times){
   const row=rows.find(r=>r[0]===phase&&Number(r[1])===time);
   assert(row&&row.length===9,phase+' '+time);
   for(const v of row.slice(col,col+2)){
    assert(v.trim()&&Number.isFinite(Number(v)));
    gaps.push(Math.abs(Number(v)));
   }
  }
 }
 console.log('Contacto en posesión · máximo absoluto',Math.max(...gaps),'mm · fuera del objetivo',gaps.filter(v=>v>=10).length,'de',gaps.length);
 if(gaps.some(v=>v>=10))process.exitCode=1;
}
const pull=Function(src.slice(src.indexOf('function chestDraw('),src.indexOf('function chestPose('))+';return chestDraw')();
const seq=ball.passSequence;
for(const t of [20,28,36,42,50,58])assert.equal(pull(seq,t,4),0);
for(const t of [15.5,62])assert(Math.abs(pull(seq,t,4)-.065)<1e-8);
for(let i=1;i<=4000;i++){
 const a=pull(seq,i/40,4);
 assert(a>=0&&a<=.065&&Math.abs(a-pull(seq,(i-1)/40,4))<.00065);
}
console.log('OK · preparación, amortiguación y continuidad en 4000 intervalos');
const load=Function(src.slice(src.indexOf('function passLoad('),src.indexOf('function passFeet('))+';return passLoad')();
assert(load(seq,0,15.5,4).drop>load(seq,0,20,4).drop);
assert(load(seq,0,20,4).shift>0);
assert(load(seq,1,38.25,4).shift<0);
assert.deepEqual(load(seq,1,42,4),load(seq,0,20,4));
console.log('OK · carga, impulso y amortiguación en ambos sentidos');
const ready=Function(src.slice(src.indexOf('function readyOffset('),src.indexOf('function chestPose('))+';return readyOffset')();
for(const reach of [.32,.45,.6]){
 for(let i=0;i<=100;i++){
  const w=i/100,{forward,down}=ready(reach,w);
  assert(forward>=0&&down>=0);
  assert(Math.hypot(forward,down)+w*reach*.995<reach);
  if(!i)assert(forward>reach*.5&&down>0);
  if(i===100)assert.equal(forward+down,0);
 }
}
console.log('OK · espera y anticipación en 303 combinaciones de alcance y fase');
