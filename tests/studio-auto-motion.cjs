const assert=require("node:assert/strict");
const fs=require("node:fs"),vm=require("node:vm");
const {execFileSync}=require("node:child_process");
process.chdir(require("node:path").resolve(__dirname,".."));
for(const name of ["engine","contract","actions","state","navigation","materials","sequence"])
 require("../studio-engine/"+name+".js");
const src=fs.readFileSync("studio-editor.js","utf8");
const part=(a,b)=>{const i=src.indexOf(a),j=src.indexOf(b,i);assert(i>=0&&j>i);return src.slice(i,j)};
const python=(code,input)=>execFileSync("python3",["-c",'import sys,json;sys.path.insert(0,"backend");'+code],{input,encoding:"utf8"});
const board=[0,1].map(id=>({kind:"alumno",id,x:120+140*id,y:240,color:"#38bdf8",path:[],
 motionCues:[{action:id?"reach_right":"reach_left",from:10,to:30}]}));
const game={id:"120j-001",title:"Juego",updatedAt:new Date().toISOString()};
let saved,requests=0,offline=false;
const ctx={console,window:{},LudoEngine,structuredClone,AbortSignal,URL,location:{origin:"http://localhost"},
 PEDAGOGY_SCHEMA:"ludomundo.studio-pedagogy.v1",autoPending:new Map(),autoQueue:Promise.resolve(),
 catalog:()=>[game],readyAutoRecord:()=>saved,records:[],tombs:{},activeSync:null,
 getSettings:()=>({token:"test",url:"http://localhost/api"}),syncNow:async()=>true,
 cardDiagramDefaults:()=>({students:2,counts:{}}),standingHoopRelay:()=>false,isTunnelRelay:()=>false,
 decodeDiagram:()=>structuredClone(board),checkDiagramCounts:()=>{},decodeAutoPresentation:()=>({duration:30}),
 modeFromRules:()=>"",swapRule:()=>false,planFreeChase:()=>false,motorFor:()=>"test",
 validCues:()=>true,validRecord:()=>true,listRecords:()=>{},document:{querySelectorAll:()=>[]},
 persist:rows=>{saved=rows.at(-1);return true},
 fetch:async(url,opts)=>{
  if(url.endsWith("/ai/chat"))return {ok:true,json:()=>({proposal:{actions:[],transports:[]}})};
  assert(url.endsWith("/studio/compile-pedagogical"));requests++;
  if(offline)return {ok:false};
  const data=python("from pedagogical_sequence import compilar_solicitud;print(json.dumps(compilar_solicitud(json.load(sys.stdin))))",opts.body);
  return {ok:true,json:()=>JSON.parse(data)};
 }};
ctx.LudoCatalog={material:id=>require("../catalog-studio.json").materials.find(m=>m.id===id)};
ctx.points=o=>[o,...o.path];ctx.carryKinds=new Set(["balon"]);
ctx.flyableKind=k=>k==="balon";
vm.runInNewContext(part("function validPassSequenceBoard(","function sync2DPositions(")+
 part("function validPossessionChain(","function validHoopCaveBoard(")+
 part("function pathState(","function basePositionAt(")+src.split("\n").find(x=>x.startsWith("function basePositionAt("))+"\n"+
 part("function validPedagogy(","function setPedagogy(")+
 part("function hasRealAnimation(","function choreographySummary(")+
 part("async function requestAutoPlan(","window.studioAutoNeedsUpdate="),ctx);
(async()=>{
 const run=()=>ctx.window.studioAutoGenerate(game.id);
 await run();
 assert.equal(requests,1);
 assert.equal(saved.pedagogy.plan.ready,true);
 assert.deepEqual(JSON.parse(JSON.stringify(saved.objects.map(o=>o.motionCues))),board.map(o=>o.motionCues));
 python("from tests.test_pedagogical_persistence import server;server.validate_scene(json.load(sys.stdin))",JSON.stringify(saved));
 await run();assert.equal(requests,1);
 game.pedagogy=structuredClone(saved.pedagogy);saved=null;
 game.pedagogy.model.coordinacion.steps[0].to=45;
 await run();assert.equal(saved.objects[0].motionCues[0].to,45);
 saved=null;game.pedagogy.model.coordinacion.participants[0].sceneId=90;
 await run();assert(!saved.pedagogy);assert.deepEqual(saved.objects,board);
 saved=null;offline=true;delete game.pedagogy;
 assert.match((await run()).message,/sin plan/);assert.deepEqual(saved.objects,board);
 for(const obj of [{kind:"balon"},{kind:"alumno",motionCues:[{action:"chase"}]}])
  assert.equal(await ctx.compileAutoMotion([obj],null,{}),null);
 offline=false;saved=null;
 board[0].path=[{x:120,y:240,at:10},{x:220,y:240,at:65}];
 const ball={id:2,kind:"balon",color:"#e11d48",x:120,y:240,path:[],carryCues:[{player:0,from:10,to:65}]};
 board.push(ball);
 const original=structuredClone(board);
 const answer=await run();
 assert(saved.pedagogy,answer.message);
 assert.deepEqual(Array.from(saved.pedagogy.plan.steps.filter(s=>s.kind==="material"),s=>s.type),["pick","carry","release"]);
 assert.deepEqual(JSON.parse(JSON.stringify(saved.objects[2].carryCues)),ball.carryCues);
 assert.deepEqual(board,original);
 python("from tests.test_pedagogical_persistence import server;server.validate_scene(json.load(sys.stdin))",JSON.stringify(saved));
 game.pedagogy=saved.pedagogy;saved=null;delete ball.carryCues;
 await run();assert.equal(saved.objects[2].carryCues[0].to,65);
 saved=null;ball.x=500;
 assert.match((await run()).message,/fuera de alcance/);assert(!saved.pedagogy);
 delete game.pedagogy;
 for(const extra of [{passSequence:[]},{shotLink:{}},{carryCues:[{player:0,coPlayer:1,from:10,to:65}]}])
  assert.equal(await ctx.compileAutoMotion([...board.slice(0,2),{...ball,...extra}],null,{}),null);
 ball.x=120;
 ball.passSequence=[{from:0,to:1,start:20,end:36},{from:1,to:0,start:42,end:58}];
 board[0].path=[];
 board[0].motionCues=[{action:"throw",from:15,to:20},{action:"catch",from:53,to:56}];
 board[1].motionCues=[{action:"catch",from:31,to:34},{action:"throw",from:37,to:42}];
 saved=null;
 const passes=await run();
 assert(saved.pedagogy,passes.message);
 const output=JSON.parse(JSON.stringify(saved.objects[2]));
 assert.deepEqual(output.passSequence,ball.passSequence);
 assert(!output.carryCues);
 vm.runInNewContext(part("function activePassSegment(","function posePassParticipants("),ctx);
 for(const [t,state,from,to] of [[10,"before",0,1],[25,"flight",0,1],[39,"after",0,1],
    [50,"flight",1,0],[70,"after",1,0]]){
  ctx.progress=t/100;
  const seg=ctx.activePassSegment(output);
  assert.deepEqual([seg.state,seg.from,seg.to],[state,from,to]);
 }
 assert.equal(saved.pedagogy.plan.steps.filter(s=>s.type==="receive").length,2);
 python("from tests.test_pedagogical_persistence import server;server.validate_scene(json.load(sys.stdin))",JSON.stringify(saved));
 ball.passSequence[1]={from:0,to:1,start:42,end:58};
 saved=null;await run();assert(!saved.pedagogy);assert.deepEqual(saved.objects,board);
 console.log("OK · Pases encadenados, posesión, tiempos, receptor y rechazo de cadena discontinua");
 vm.runInNewContext(part("function carryCenter(","function positionAt("),ctx);
 delete ball.passSequence;
 board[0].motionCues=[];board[1].motionCues=[];
 board[0].path=[{x:120,y:240,at:10},{x:225,y:240,at:40},{x:225,y:240,at:70}];
 board[1].path=[{x:260,y:240,at:40},{x:350,y:240,at:55},{x:260,y:240,at:70}];
 ball.carryCues=[{player:0,from:10,to:40},{player:1,from:40,to:70},{player:0,from:70,to:90}];
 for(const kind of ["balon","pica","aro"]){
  ctx.carryKinds.add(kind);ball.kind=kind;saved=null;
  for(const [idx,t] of [[0,40],[1,70]]){
   const cues=ball.carryCues;
   for(const dt of [-1,0,1]){
    const grip=ctx.directGrip(ball,cues[idx+Number(dt>=0)],t+dt,30);
    assert.equal(grip.from,cues[idx].player);
    assert.equal(grip.to,cues[idx+1].player);
    assert.equal(Math.sign(grip.mix-.5),dt);
   }
   assert.equal(ctx.directGrip({...ball,passSequence:[{}]},cues[idx],t,30),null);
   const gap=[cues[idx],{...cues[idx+1],from:t+1}];
   assert.equal(ctx.directGrip({kind,carryCues:gap},gap[0],t,30),null);
  }
  assert.equal(ctx.directGrip(ball,ball.carryCues[0],10,30),null);
  assert.equal(ctx.directGrip(ball,ball.carryCues[2],90,30),null);
  const reply=await run();
  assert(saved.pedagogy,kind+" "+reply.message);
  assert.equal(saved.pedagogy.plan.steps.filter(s=>s.type==="deliver").length,2);
  assert.deepEqual(JSON.parse(JSON.stringify(saved.objects[2].carryCues)),ball.carryCues);
  for(const [t,pid] of [[.39,0],[.40,1],[.69,1],[.70,0],[.90,undefined]])
   assert.equal(ctx.carryState(saved.objects[2],t,saved.objects).held?.player.id,pid);
  python("from tests.test_pedagogical_persistence import server;server.validate_scene(json.load(sys.stdin))",JSON.stringify(saved));
 }
 game.pedagogy=saved.pedagogy;saved=null;delete ball.carryCues;
 await run();assert.equal(saved.objects[2].carryCues.length,3);
 board[1].path[0].x=500;saved=null;
 assert.match((await run()).message,/Entrega fuera de alcance/);assert(!saved.pedagogy);
 delete game.pedagogy;
 ball.carryCues=[{player:0,from:10,to:40},{player:1,from:42,to:70}];
 assert.equal(await ctx.compileAutoMotion(board,null,{}),null);
 console.log("OK · Relevos con balón, pica y aro, doble entrega, distancia y discontinuidades");
 board[0].path=[{x:120,y:240,at:10},{x:280,y:240,at:80}];
 board[1].x=120;board[1].y=300;
 board[1].path=[{x:120,y:300,at:10},{x:280,y:300,at:80}];
 ball.x=120;ball.y=270;
 ball.carryCues=[{player:0,coPlayer:1,from:10,to:80}];
 for(const kind of ["banco","colchoneta","pelota_gigante"]){
  ctx.carryKinds.add(kind);ball.kind=kind;saved=null;
  const ans=await run();
  assert(saved.pedagogy,kind+" "+ans.message);
  assert.equal(saved.pedagogy.plan.steps[0].type,"co_carry");
  assert.deepEqual(JSON.parse(JSON.stringify(saved.objects[2].carryCues)),ball.carryCues);
  const mid=ctx.carryCenter(board[0],ball.carryCues[0],.45,board);
  assert.equal(mid.x,200);assert.equal(mid.y,270);
  const end=ctx.carryState(saved.objects[2],.81,saved.objects);
  assert.equal(end.held,null);assert.equal(end.rest.x,280);assert.equal(end.rest.y,270);
  python("from tests.test_pedagogical_persistence import server;server.validate_scene(json.load(sys.stdin))",JSON.stringify(saved));
 }
 saved=null;board[1].path.splice(1,0,{x:200,y:420,at:45});
 assert.match((await run()).message,/pierde la separación/);assert(!saved.pedagogy);
 console.log("OK · Parejas, centro de carga, depósito y separación durante la ruta");
 console.log("OK · Recogida, transporte, fin de posesión, distancia y protección de pases y cooperativos");
 console.log("OK · Generación, compilación, ejecución, validación del servidor, reutilización y alternativas locales");
})().catch(e=>{console.error(e);process.exitCode=1});
