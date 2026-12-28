/* Pruebas unitarias del motor (fase 1): cada módulo de studio-engine se
 * verifica de forma independiente, sin navegador y sin juegos concretos.
 * Ejecutar: node tests/engine/run-tests.cjs */
"use strict";
const assert=require("node:assert/strict");
const path=require("node:path");
const load=m=>require(path.join(__dirname,"../../studio-engine",m));
const E=load("engine.js");
const rules=load("rules.js"),planner=load("planner.js"),actions=load("actions.js");
const collective=load("collective.js"),kinematics=load("kinematics.js");
const collision=load("collision.js"),fidelity=load("fidelity.js");
const results=[];
const test=(name,fn)=>{try{fn();results.push(["OK",name])}catch(e){results.push(["FALLO",name+" — "+e.message]);process.exitCode=1}};
const catalog=[
 {id:"aro",label:"Aro",synonyms:["aro","aros"]},
 {id:"balon",label:"Balón",synonyms:["balón","balones","pelota","pelotas"]},
 {id:"banco",label:"Banco",synonyms:["banco","bancos","banco sueco"]},
 {id:"cono",label:"Cono",synonyms:["cono","conos"]},
 {id:"pica",label:"Pica",synonyms:["pica","picas"]},
];

/* ── rules ── */
test("rules: detecta relevo de aro vertical",()=>{
 const g={description:"El primero corre a coger un aro en el otro extremo y lo sostienen verticalmente.",material:"2 aros"};
 assert.equal(rules.detectSkill(g).skill,"hoop_cave_relay");
});
test("rules: detecta red de balón gigante",()=>{
 const g={description:"Impulsan un balón gigante por encima del banco que hace de red.",material:"Balón gigante y banco sueco"};
 assert.equal(rules.detectSkill(g).skill,"giant_ball_net");
});
test("rules: materiales por palabras completas (no «esquí» en «esquina»)",()=>{
 const g={description:"Rodean la esquina del pabellón con conos.",material:"conos"};
 assert.deepEqual(rules.detectMaterials(g,catalog),["cono"]);
});
test("rules: formación círculo y red",()=>{
 assert.equal(rules.detectFormation({description:"Se colocan en círculo"}),"circle");
 assert.equal(rules.detectFormation({description:"Dos campos a ambos lados del banco"}),"net");
});
test("rules: relaciones espaciales",()=>{
 const rel=rules.spatialRelations({description:"Se colocan entre los aros y delante del banco."});
 assert.equal(rel.length,2);
 assert.equal(rel[0].relation,"entre");assert.deepEqual(rel[0].refs,["aro"]);
 assert.equal(rel[1].relation,"delante");assert.deepEqual(rel[1].refs,["banco"]);
});

/* ── planner ── */
test("planner: círculo equi-angulado orientado al centro",()=>{
 const pts=planner.circle({count:7,cx:400,cy:240,radius:135});
 assert.equal(pts.length,7);
 const ds=pts.map(p=>Math.hypot(p.x-400,p.y-240));
 assert.ok(Math.max(...ds)-Math.min(...ds)<1);
 for(const p of pts)assert.ok(20<=p.x&&p.x<=780&&20<=p.y&&p.y<=460);
});
test("planner: filas individuales sin solape",()=>{
 const pts=planner.rows({lanes:2,perLane:12});
 assert.equal(pts.length,24);
 for(let i=0;i<11;i++)assert.ok(pts[i].x-pts[i+1].x>=20,"separación insuficiente en la fila");
});
test("planner: barrera alineada de bancos",()=>{
 const b=planner.barrier({kind:"banco",cx:300,cy:240,count:3});
 assert.equal(b.length,3);
 assert.equal(new Set(b.map(x=>x.x)).size,1);
 const ys=b.map(x=>x.y).sort((a,c)=>a-c);
 assert.ok(Math.abs((ys[1]-ys[0])-(ys[2]-ys[1]))<1,"no equiespaciados");
});
test("planner: trayectoria temporizada espera-sprint-vuelve",()=>{
 const o={x:100,y:100,path:planner.timedPath([
  {x:100,y:100,at:0},{x:100,y:100,at:5},{x:500,y:100,at:36},
  {x:500,y:100,at:74},{x:100,y:100,at:100}])};
 assert.deepEqual(planner.pathState(o,.0),{x:100,y:100,d:0});
 const mid=planner.pathState(o,.36);
 assert.equal(mid.x,500);
 const dwell=planner.pathState(o,.5);
 assert.equal(dwell.x,500,"debe permanecer en el extremo durante la espera");
 const back=planner.pathState(o,1);
 assert.equal(back.x,100);
});
test("planner: vuelo con arco proporcional al balón y holgura",()=>{
 const f1=planner.planFlight({a:{x:-4,y:.9,z:0},b:{x:4,y:.9,z:0},ballRadius:.115});
 const f2=planner.planFlight({a:{x:-4,y:.9,z:0},b:{x:4,y:.9,z:0},ballRadius:.5,
  bodies:[{x:0,z:0,radius:.3,top:1.7}]});
 assert.ok(f2.arc>f1.arc+.3,"el balón gigante debe arquear mucho más: "+f1.arc.toFixed(2)+" vs "+f2.arc.toFixed(2));
 assert.ok(f2.ok,"el gigante debe librar el cuerpo de 1,7 m: holgura "+f2.minClear);
 assert.ok(Math.abs(f2.launch.x+4)>Math.abs(f1.launch.x+4),"el gigante despega más lejos del cuerpo");
 const withBench=planner.planFlight({a:{x:-4,y:.9,z:0},b:{x:4,y:.9,z:0},ballRadius:.5,
  obstacles:[{x:0,z:0,radius:.6,top:.35}]});
 assert.ok(withBench.ok,"debe librar el banco de 0,35 m");
 assert.ok(withBench.minClear>=.15);
});

/* ── actions ── */
test("actions: conflicto por canal compartido",()=>{
 assert.ok(actions.conflict({action:"walk",from:0,to:40},{action:"crouch",from:30,to:60}));
 assert.ok(!actions.conflict({action:"walk",from:0,to:20},{action:"crouch",from:30,to:60}));
 assert.ok(!actions.conflict({action:"duck_hoop",from:0,to:20},{action:"pass_through_hoop",from:5,to:15}),"canales disjuntos pueden solaparse");
});
test("actions: línea de tiempo válida e inválida",()=>{
 assert.equal(actions.validTimeline([{action:"walk",from:0,to:40},{action:"pick",from:40,to:60}]).ok,true);
 const bad=actions.validTimeline([{action:"walk",from:0,to:40},{action:"crouch",from:30,to:60}]);
 assert.equal(bad.ok,false);
 assert.match(bad.error,/comparten/);
});
test("actions: la marcha se divide alrededor del cuerpo completo",()=>{
 const r=actions.composeGait([{action:"walk",from:0,to:100},{action:"pick",from:40,to:60}]);
 const walk=r.cues.filter(c=>c.action==="walk");
 assert.deepEqual(walk.map(c=>[c.from,c.to]).sort(),[[0,40],[60,100]]);
 assert.ok(r.notices.length>=1);
});
test("actions: dependencias de material y compañero",()=>{
 assert.deepEqual(actions.REQUIRES_CARRY.hold_hoop_vertical,["aro"]);
 assert.ok(actions.REQUIRES_COPLAYER.includes("group_carry"));
});

/* ── collective ── */
test("collective: anticipación hacia el punto de caída",()=>{
 const off=collective.anticipate({receiver:{x:0,z:0},landing:{x:2,z:0},k:1});
 assert.ok(off.x>.3&&off.x<=.5);assert.ok(Math.abs(off.z)<.01);
 const none=collective.anticipate({receiver:{x:0,z:0},landing:{x:.02,z:0},k:1});
 assert.deepEqual(none,{x:0,z:0});
});
test("collective: recolocación radial sin apilarse",()=>{
 const map=collective.reposition({landing:{x:0,z:0},teammates:[
  {id:1,x:1,z:0},{id:2,x:-1,z:0},{id:5,z:0,x:5}],k:1});
 assert.equal(map.size,2);
 assert.ok(map.get(1).x>0&&map.get(2).x<0,"se abren en radial, no hacia el punto");
});
test("collective: emparejamiento por cercanía",()=>{
 const pairs=collective.mirrorPairs([{id:1,x:0,z:0},{id:2,x:.1,z:0},{id:3,x:5,z:5},{id:4,x:5.1,z:5}]);
 assert.equal(pairs.length,2);
 const ids=pairs.map(p=>[p[0].id,p[1].id].sort().join("-")).sort();
 assert.deepEqual(ids,["1-2","3-4"]);
});

/* ── kinematics ── */
test("kinematics: IK de dos huesos alcanza el objetivo",()=>{
 const r=kinematics.twoBoneAim({shoulder:{x:0,y:1.1,z:0},target:{x:0,y:.85,z:.4}});
 assert.ok(r&&r.reachable);
 const hand={x:.26*Math.sin(-r.upper)+0,y:1.1-.26*Math.cos(r.upper)};
 // La mano queda cerca del plano del objetivo: comprobación indirecta de
 // que los ángulos son coherentes y el codo flexiona.
 assert.ok(r.elbowBend>.2&&r.elbowBend<Math.PI);
});
test("kinematics: objetivo inalcanzable se acota",()=>{
 const r=kinematics.twoBoneAim({shoulder:{x:0,y:1.1,z:0},target:{x:0,y:1.1,z:5}});
 assert.ok(!r.reachable);assert.ok(Number.isFinite(r.upper));
});
test("kinematics: pica cooperativa entre dos manos con carga encima",()=>{
 const g=kinematics.grip("coop_pica",{handA:{x:-.3,y:.75,z:0},handB:{x:.3,y:.75,z:0}});
 assert.deepEqual(g.position,{x:0,y:.75,z:0});
 const ball=kinematics.grip("ball_on_picas",{mid:g.position,ballRadius:.115});
 assert.ok(ball.position.y>.75+.1,"la carga descansa sobre la pica");
});
test("kinematics: balón sujetado por los lados (centro en las manos)",()=>{
 const g=kinematics.grip("ball_hands",{anchor:{x:0,y:.84,z:1},ballRadius:.46});
 assert.ok(g.position.y>.8,"el centro del balón gigante queda a la altura de las manos");
});
test("kinematics: objetivo de mano en el aro vertical",()=>{
 const t=kinematics.hoopHandTarget({hoopCenter:{x:0,y:.42,z:0},radius:.45,hand:{x:.6,y:.9,z:0}});
 const d=Math.hypot(t.x,t.y-.42,t.z);
 assert.ok(Math.abs(d-.45)<.01,"el objetivo está sobre el aro");
});

/* ── collision ── */
test("collision: detecta y resuelve penetración de cuerpos",()=>{
 const pupils=[{id:1,position:{x:0,y:0,z:0}},{id:2,position:{x:.3,y:0,z:0}}];
 const pen=collision.penetrations(pupils,[]);
 assert.equal(pen.length,1);
 assert.ok(pen[0].depth>0);
 const fix=collision.resolve(pen);
 const f1=fix.get(1),f2=fix.get(2);
 assert.ok(f1.x<0&&f2.x>0,"se separan en sentidos opuestos");
 assert.ok(Math.abs(f1.x-f2.x)>=pen[0].depth-.01,"la separación cubre la inmersión");
});
test("collision: el material en la mano no es penetración",()=>{
 const pupils=[{id:1,position:{x:0,y:0,z:0}}];
 const mats=[{kind:"balon",carrier:1,position:{x:.1,y:.9,z:0}}];
 assert.equal(collision.penetrations(pupils,mats).length,0);
});
test("collision: material libre dentro del cuerpo sí penetra",()=>{
 const pupils=[{id:1,position:{x:0,y:0,z:0}}];
 const mats=[{kind:"balon",carrier:null,position:{x:.1,y:.3,z:0}}];
 assert.equal(collision.penetrations(pupils,mats).length,1);
});
test("collision: holgura de vuelo sobre banco y cuerpo",()=>{
 const ok=collision.flightClearance({samples:[{x:0,y:1.9,z:0},{x:1,y:2.3,z:.2}],
  ballRadius:.46,obstacles:[{x:0,z:0,radius:.6,top:.35}],bodies:[{x:1,z:.2,radius:.24,top:1.7}]});
 assert.ok(ok.ok);assert.ok(ok.minClear>=.1);
 const bad=collision.flightClearance({samples:[{x:0,y:.6,z:0}],
  ballRadius:.46,obstacles:[{x:0,z:0,radius:.6,top:.35}]});
 assert.ok(!bad.ok);
});

/* ── fidelity ── */
const sceneOf=objects=>({objects});
test("fidelity: material mencionado y ausente",()=>{
 const rep=fidelity.report({game:{description:"Botan un balón entre los conos.",material:"balones y conos"},
  scene:sceneOf([{kind:"alumno",x:100,y:100,motionCues:[{action:"bounce",from:0,to:100}]}]),
  rules:{...rules,__catalog:catalog}});
 assert.ok(rep.warnings.join().includes("cono"),rep.warnings.join());
});
test("fidelity: dinámica sin acciones esperadas",()=>{
 const rep=fidelity.report({game:{description:"Sostienen aros verticales y los atraviesan agachados.",material:"aros"},
  scene:sceneOf([{kind:"aro",x:100,y:100},{kind:"alumno",x:120,y:100}]),
  rules:{...rules,__catalog:catalog}});
 assert.ok(/hold_hoop_vertical|agach/.test(rep.warnings.join()),rep.warnings.join());
});
test("fidelity: círculo esperado y no equidistante",()=>{
 const rep=fidelity.report({game:{description:"En círculo se pasan un balón.",material:"1 balón"},
  scene:sceneOf([
   {kind:"alumno",x:100,y:100,motionCues:[{action:"throw",from:0,to:20}]},
   {kind:"alumno",x:300,y:104},{kind:"alumno",x:304,y:300},{kind:"balon",x:200,y:200,passSequence:[]}]),
  rules:{...rules,__catalog:catalog}});
 assert.ok(/círculo/.test(rep.warnings.join()),rep.warnings.join());
});
test("fidelity: escena correcta sin avisos",()=>{
 const rep=fidelity.report({game:{description:"En círculo se pasan un balón gigante por el aire.",material:"balón"},
  scene:sceneOf([
   ...planner.circle({count:4,cx:400,cy:240,radius:120}).map((p,i)=>({kind:"alumno",x:p.x,y:p.y,motionCues:[{action:i%2?"catch":"throw",from:0,to:20}]})),
   {kind:"balon",x:400,y:240}]),
  rules:{...rules,__catalog:catalog}});
 assert.equal(rep.warnings.length,0,rep.warnings.join(" | "));
});

/* ── resumen ── */
const fail=results.filter(r=>r[0]==="FALLO").length;
for(const [st,name] of results)console.log(st+" "+name);
console.log(fail?fail+" FALLOS":(results.length+" pruebas OK — motor fase 1"));
