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
const fitSole=Function(src.slice(src.indexOf('function soleFit('),src.indexOf('function shoeProfile('))+';return soleFit')();
assert.equal(fitSole([]),null);
for(let n=-20;n<=20;n++){
 const a=n*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
 const pts=Array.from({length:21},(_,i)=>{
  const z=i*.01-.06;
  return {z:z*c-.08*s,y:-.08*c-z*s};
 });
 const fit=fitSole(pts);
 assert(fit&&Math.abs(fit.angle+a)<.0001&&Math.abs(fit.height-.08)<.0001);
}
console.log('OK · nivelación de suela en 41 inclinaciones simuladas');
const clearance=Function(src.slice(src.indexOf('function legClearance('),src.indexOf('function passFeet('))+';return legClearance')();
for(const y of [.65,.70,.74,.77]){
 for(const x of [.05,.10,.15]){
  const drop=clearance(y,x,.75);
  assert(drop>=0&&Math.hypot(y-drop,x)<=.75*.985+1e-9);
 }
}
for(const angle of [-.68,.68]){
 const pts=Array.from({length:21},(_,i)=>{
  const z=i*.01-.06;
  return {z:z*Math.cos(angle)-.08*Math.sin(angle),y:-.08*Math.cos(angle)-z*Math.sin(angle)};
 });
 assert(Math.abs(fitSole(pts).angle+angle)<.0002);
}
console.log('OK · margen de flexión y suelas con inclinación elevada');
const pair=[330,470].map(x=>({x,y:80,path:[{x,y:400}],start:0,end:100}));
pair.forEach((p,i)=>players.set(i,p));
assert(eligible(ball,players));
assert(!eligible({...ball,carryCues:[{}]},players));
pair[1].path[0].x++;
assert(eligible(ball,players));
pair[1].path[0].x--;
const snippet=name=>src.slice(src.indexOf('function '+name+'(')).split('\n')[0];
const [position,heading]=Function('freeRole',[
 snippet('points'),src.slice(src.indexOf('function pathState('),src.indexOf('function basePositionAt(')),
 snippet('basePositionAt'),src.slice(src.indexOf('function pathFacing('),src.indexOf('function posePupil(')),
 'return [basePositionAt,pathFacing]'
].join('\n'))(()=>false);
const runningAnchor=Function('toWorld','basePositionAt','pathFacing',src.slice(src.indexOf('function passAnchor('),src.indexOf('function activePassSegment('))+';return passAnchor')(p=>({x:p.x/40,z:p.y/40}),position,heading);
for(const {from,to,start,end} of seq){
 const at=(i,t)=>runningAnchor(pair[i],pair[1-i],t/100,4,1,true);
 const a=at(from,start),b=at(to,end);
 assert(Math.abs(b.z-a.z-1.28)<1e-8);
 assert(Math.abs(at(to,end+1).z-b.z-.08)<1e-8);
 assert(Math.abs(b.x-a.x)<3.5);
}
console.log('OK · carrera paralela, anticipación de 1,28 m y continuidad de recepción');
const step=Function(src.slice(src.indexOf('function passStride('),src.indexOf('function passFeet('))+';return passStride')();
let airborne=0;
for(let i=0;i<1480;i++){
 const d=i/1000,l=step(d,false),r=step(d,true);
 assert(!(l.planted&&r.planted));
 if(!l.planted&&!r.planted)airborne++;
 for(const right of [false,true]){
  const f=step(d,right),next=step(d+.001,right);
  assert(f.lift>=0&&f.lift<.29);
  assert(Math.abs(f.forward-next.forward)<.002);
  if(f.planted&&next.planted)assert(Math.abs(f.forward-next.forward-.001)<1e-8);
 }
}
assert(airborne>465&&airborne<485);
console.log('OK · 1480 muestras de zancada, apoyo alterno y fase aérea');
let worstLanding=0;
for(let mm=0;mm<=60;mm++){
 const d=1.48-mm/1000;
 const landing=step(d,false);
 const drift=Math.abs(d+landing.forward-1.48-step(1.48,false).forward);
 worstLanding=Math.max(worstLanding,drift);
}
assert(worstLanding<.003);
console.log('OK · deriva horizontal teórica en los últimos 60 mm de avance:',(1000*worstLanding).toFixed(2),'mm');
const paths=[[300,60,340,380],[400,110,425,390],[500,70,540,370]];
const trio=new Map(paths.map(([x,y,u,v],id)=>[id,{id,x,y,path:[{x:u,y:v}]}]));
models.set(2,{real:true});
const chain=[{from:0,to:1,start:20,end:36},{from:1,to:2,start:48,end:64}];
assert(eligible({kind:'balon',passSequence:chain},trio));
const turn=Function('basePositionAt',src.slice(src.indexOf('function runChestYaw('),src.indexOf('function activePassSegment('))+src.slice(src.indexOf('function relayYaw('),src.indexOf('function passTiming('))+';return relayYaw')(position);
const angles=Array.from({length:121},(_,i)=>turn(chain,1,36+i/10,0,trio,4));
assert(angles[0]<0&&angles.at(-1)>0);
assert(angles.every((a,i)=>!i||Math.abs(a-angles[i-1])<.02));
for(const bad of [{from:0,to:2,start:48,end:64},{from:1,to:2,start:34,end:50}]){
 assert(!eligible({kind:'balon',passSequence:[chain[0],bad]},trio));
}
trio.get(2).path[0]={x:300,y:380};
assert(!eligible({kind:'balon',passSequence:chain},trio));
console.log('OK · tres corredores, cambio de lado, separación y posesión continua');
const plan=Function('basePositionAt','flyableKind',src.slice(src.indexOf('function planRondo('),src.indexOf('function sync2DPositions('))+';return planRondo')(position,k=>k==='balon');
const four=[[300,80,320],[400,160,400],[500,80,320],[400,40,340]].map(([x,y,end],id)=>({id,kind:'alumno',x,y,path:[{x,y:end}]}));
const planned={kind:'balon',passSequence:[[0,1,10,24],[1,2,34,48],[2,0,60,80]].map(([from,to,start,end])=>({from,to,start,end}))};
const board=[...four,planned];
const cut=plan(board,3);
assert.deepEqual(cut,[...planned.passSequence.slice(0,2),{from:2,to:3,start:60,end:70}]);
models.set(3,{real:true});
assert(eligible({...planned,passSequence:cut},new Map(four.map(p=>[p.id,p]))));
four[3].x=four[3].path[0].x=600;
assert.deepEqual(plan(board,3),planned.passSequence);
console.log('OK · rondo 3 contra 1, dos pases limpios, corte y control sin oposición');
