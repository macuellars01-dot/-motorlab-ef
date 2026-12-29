/* Pruebas genéricas de P3 (relaciones e interacciones universales entre
 * materiales y participantes) y coordinación con P1/P2.
 * Sin navegador, sin Gemini y sin plantillas de juegos concretos.
 * Ejecutar: node tests/engine/p3-materials.cjs */
"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const dir=path.join(__dirname,"../../studio-engine");
require(path.join(dir,"state.js"));
const NAV=require(path.join(dir,"navigation.js"));
const M=require(path.join(dir,"materials.js"));
const S=require(path.join(dir,"state.js"));
const results=[];
const test=(name,fn)=>{try{fn();results.push(["OK",name])}catch(e){results.push(["FALLO",name+" — "+e.message]);process.exitCode=1}};

const base=over=>Object.assign({
 schema:M.SCHEMA,source:"ludomundo.pedagogical.v1",actors:["a","b"],roles:[],
 materials:[],events:[],motions:[],interactions:[],transitions:[],
 timing:"canonico_por_pasos",notes:[]
},over||{});
const mat=(id,kind,role,extra)=>Object.assign({
 id,kind,role,function:null,relations:[],initial:{},inCatalog:true
},extra||{});
const ev=(id,type,actor,material,from,to,extra)=>Object.assign({
 id,type,actor,material,from,to
},extra||{});
const student=(id,role,x,y,path)=>Object.assign({
 kind:"alumno",id,role,x,y,path:path||[],motionCues:[]
});

test("contrato: valida programa de materiales y rechaza referencias o intervalos inválidos",()=>{
 const p=base({
  materials:[
   mat("chino","chino","station",{initial:{status:"placed"}}),
   mat("balon","balon","ball",{relations:[{type:"rests_on",target:"chino"}],
    initial:{status:"supported",restsOn:"chino"}}),
   mat("pica","pica","tool",{initial:{status:"available"}})
  ],
  events:[
   ev("e1","pick","a","balon",0,20),
   ev("e2","conduct","a","balon",20,40,{tool:"pica",style:"racket_strike"}),
   ev("e3","deliver","a","pica",40,60,{toActor:"b"})
  ]
 });
 assert.equal(M.validate(p).ok,true,M.validate(p).errors.join(" "));
 assert.equal(M.SCHEMA,"ludomundo.materials.v1");
 const badSchema=base({schema:"ludomundo.otro"});
 assert.equal(M.validate(badSchema).ok,false);
 const cases=[
  {materials:[mat("x","balon","wrong")]},
  {materials:[mat("x","balon","ball"),mat("x","balon","ball")]},
  {materials:[mat("x","balon","ball",{relations:[{type:"rests_on",target:"no-existe"}]})]},
  {events:[ev("e1","pick","nadie","x",0,10)],materials:[mat("x","balon","ball")]},
  {events:[ev("e1","pick","a","no-existe",0,10)]},
  {events:[ev("e1","pick","a","x",20,20)],materials:[mat("x","balon","ball")]},
  {events:[ev("e1","pick","a","x",-1,10)],materials:[mat("x","balon","ball")]},
  {events:[ev("e1","co_carry","a","x",0,10,{coActor:"a"})],materials:[mat("x","colchoneta","object")]},
  {events:[ev("e1","pick","a","x",0,10)],materials:[mat("x","balon","ball")],
   transitions:[{id:"t1",event:"x",kind:"possession",linkedEvent:"no"}]},
  {events:[ev("e1","conduct","a","x",0,10,{style:"lanzar"})],materials:[mat("x","balon","ball")]},
 ];
 for(const c of cases)assert.equal(M.validate(base(c)).ok,false,JSON.stringify(c));
 // destinos especiales y actores son válidos en impactos/soportes
 const special=base({
  materials:[mat("aro","aro","object")],
  events:[ev("e1","hit","a",null,0,20,{target:"b"}),
          ev("e2","support","a","aro",20,40,{target:null})]
 });
 assert.equal(M.validate(special).ok,true,M.validate(special).errors.join(" "));
});

test("compatibilidad material↔acción según el catálogo central",()=>{
 const run=(materials,event)=>{
  const p=base({materials,events:[event]});
  return M.compatibility(p);
 };
 const balon=mat("balon","balon","ball",{initial:{status:"available"}});
 const pica=mat("pica","pica","tool",{initial:{status:"available"}});
 const raqueta=mat("raqueta","raqueta","tool",{initial:{status:"available"}});
 const colch=mat("colchoneta","colchoneta","object",{initial:{status:"placed"}});
 const port=mat("porteria","porteria","goal",{initial:{status:"placed"}});
 const diana=mat("diana","diana","target",{initial:{status:"placed"}});
 const cono=mat("cono","cono","delimiter",{initial:{status:"placed"}});
 let r=run([balon,pica],ev("e1","conduct","a","balon",0,20,{tool:"pica",style:"racket_strike"}));
 assert.equal(r.ok,true,JSON.stringify(r.gaps));
 r=run([balon],ev("e1","conduct","a","balon",0,20,{style:"foot"}));
 assert.equal(r.ok,true,JSON.stringify(r.gaps));
 r=run([balon,cono],ev("e1","conduct","a","balon",0,20,{tool:"cono",style:"racket_strike"}));
 assert.equal(r.ok,false);
 assert.ok(r.gaps.some(g=>g.reason==="herramienta_no_conduce"),JSON.stringify(r.gaps));
 r=run([colch],ev("e1","co_carry","a","colchoneta",0,20,{coActor:"b"}));
 assert.equal(r.ok,true,JSON.stringify(r.gaps));
 r=run([pica],ev("e1","co_carry","a","pica",0,20,{coActor:"b"}));
 assert.equal(r.ok,false);
 assert.ok(r.gaps.some(g=>g.reason==="transporte_cooperativo_no_compatible"),JSON.stringify(r.gaps));
 r=run([balon],ev("e1","receive","a","balon",0,20));
 assert.equal(r.ok,true,JSON.stringify(r.gaps));
 r=run([port],ev("e1","receive","a","porteria",0,20));
 assert.equal(r.ok,false);
 assert.ok(r.gaps.some(g=>g.reason==="recepcion_no_compatible"));
 r=run([balon],ev("e1","deliver","a","balon",0,20,{toActor:"b"}));
 assert.equal(r.ok,true,JSON.stringify(r.gaps));
 r=run([port],ev("e1","deliver","a","porteria",0,20,{toActor:"b"}));
 assert.equal(r.ok,false);
 assert.ok(r.gaps.some(g=>g.reason==="entrega_no_compatible"));
 r=run([balon,port],ev("e1","throw","a","balon",0,20,{target:"porteria",style:"kick"}));
 assert.equal(r.ok,true,JSON.stringify(r.gaps));
 r=run([balon],ev("e1","throw","a","balon",0,20,{target:null,style:"throw"}));
 assert.equal(r.ok,true,JSON.stringify(r.gaps));
 r=run([port],ev("e1","throw","a","porteria",0,20,{target:null,style:"kick"}));
 assert.equal(r.ok,false);
 assert.ok(r.gaps.some(g=>g.reason==="lanzamiento_no_compatible"));
 r=run([balon,raqueta,diana],ev("e1","strike","a","balon",0,20,{tool:"raqueta",target:"diana",style:"racket_strike"}));
 assert.equal(r.ok,true,JSON.stringify(r.gaps));
 r=run([balon,cono,diana],ev("e1","strike","a","balon",0,20,{tool:"cono",target:"diana",style:"racket_strike"}));
 assert.equal(r.ok,false);
 assert.ok(r.gaps.some(g=>g.reason==="herramienta_no_golpea"));
 const bad=M.compatibility({schema:M.SCHEMA});
 assert.equal(bad.ok,false);
 assert.ok(bad.gaps.every(g=>g.reason==="programa_invalido"));
});

test("simulación: colocación, posesión, conducción, entregas, transporte cooperativo, lanzamiento, golpeo, depósito y soporte",()=>{
 const p=base({
  materials:[
   mat("chino","chino","station",{initial:{status:"placed"}}),
   mat("balon","balon","ball",{relations:[{type:"rests_on",target:"chino"}],
    initial:{status:"supported",restsOn:"chino"}}),
   mat("pica","pica","tool",{initial:{status:"available"}}),
   mat("raqueta","raqueta","tool",{initial:{status:"available"}}),
   mat("colchoneta","colchoneta","object",{initial:{status:"placed"}}),
   mat("aro","aro","object",{initial:{status:"placed"}}),
   mat("porteria","porteria","goal",{initial:{status:"placed"}}),
   mat("diana","diana","target",{initial:{status:"placed"}})
  ],
  events:[
   ev("e1_place","place","a","colchoneta",0,4),
   ev("e2_pick","pick","a","balon",4,8),
   ev("e3_carry","carry","a","balon",8,12),
   ev("e4_conduct","conduct","a","balon",12,20,{tool:"pica",style:"racket_strike"}),
   ev("e5_deliver","deliver","a","pica",20,25,{toActor:"b"}),
   ev("e6_throw","throw","a","balon",25,32,{target:"b",style:"throw"}),
   ev("e7_receive","receive","b","balon",32,36),
   ev("e8_deliver","deliver","b","balon",36,40,{toActor:"a"}),
   ev("e9_conduct","conduct","a","balon",40,44,{style:"foot"}),
   ev("e10_deposit","deposit","a","balon",44,48,{target:"chino"}),
   ev("e11_pick","pick","a","balon",48,52),
   ev("e12_strike","strike","a","balon",52,60,{tool:"raqueta",target:"diana",style:"racket_strike"}),
   ev("e13_pick","pick","a","balon",60,64),
   ev("e14_throw","throw","a","balon",64,70,{target:"porteria",style:"kick"}),
   ev("e15_co_carry","co_carry","b","colchoneta",70,75,{coActor:"a"}),
   ev("e16_support","support","a","aro",75,80),
   ev("e17_hit","hit","a",null,80,85,{target:"b",stateEvent:"tocar"})
  ],
  transitions:[
   {id:"t1",event:"recoger",kind:"possession",linkedEvent:"e2_pick",destination:"actor"},
   {id:"t2",event:"entregar",kind:"possession",linkedEvent:"e5_deliver",destination:"siguiente"},
   {id:"t3",event:"tocar",kind:"participant_state",linkedEvent:"e17_hit",delegatedToState:true}
  ]
 });
 const sim=M.simulate(p);
 assert.equal(sim.ok,true,JSON.stringify(sim.issues));
 assert.ok(sim.events.every(e=>e.applied));
 const st=sim.states;
 assert.equal(st.chino.status,"placed");
 assert.equal(st.balon.status,"at_target");
 assert.equal(st.balon.restsOn,"porteria");
 assert.equal(st.balon.holder,null);
 assert.equal(st.pica.holder,"b");
 assert.equal(st.raqueta.holder,"a");
 assert.equal(st.colchoneta.status,"carried");
 assert.equal(st.colchoneta.holder,"b");
 assert.deepEqual(st.colchoneta.coHolders,["a"]);
 assert.equal(st.aro.status,"held");
 assert.equal(st.aro.holder,"a");
 // cambios persistentes en el historial
 assert.ok(sim.history.some(h=>h.material==="balon"&&h.change==="holder"&&h.to==="b"));
 assert.ok(sim.history.some(h=>h.material==="balon"&&h.change==="restsOn"&&h.to==="porteria"));
 applyCueInvariants(sim.segments);
 // transición de estado delegada a P1
 assert.equal(sim.delegated.length,1);
 assert.equal(sim.delegated[0].stateEvent,"tocar");
 assert.equal(sim.delegated[0].target,"b");
 assert.equal(sim.delegated[0].at,85);
 // horizonte: los eventos que empiezan después no se aplican
 const horizon=M.simulate(p,{until:30});
 assert.equal(horizon.ok,false);
 assert.ok(horizon.events.find(e=>e.id==="e6_throw").applied);
 assert.equal(horizon.events.find(e=>e.id==="e7_receive").applied,false);
 assert.equal(horizon.events.find(e=>e.id==="e7_receive").reason,"after_horizon");
 // canAct bloquea eventos concretos
 const blocked=M.simulate(p,{canAct:e=>e.id!=="e9_conduct"&&e.id!=="e10_deposit"&&e.id!=="e11_pick"&&e.id!=="e12_strike"&&e.id!=="e13_pick"});
 assert.equal(blocked.events.find(e=>e.id==="e9_conduct").reason,"actor_no_disponible");
 assert.ok(blocked.issues.length>=1);
});

function applyCueInvariants(segments){
 for(const [id,segs] of Object.entries(segments)){
  let last=0;
  for(const s of segs){
   assert.ok(s.from>=0&&s.to<=100&&s.from<s.to,id+" segmento inválido");
   assert.ok(s.from>=last,id+" segmentos solapados");
   last=s.to;
  }
 }
}

test("simulación: precondiciones de posesión y liberación se validan",()=>{
 const mk=events=>base({
  materials:[
   mat("balon","balon","ball",{initial:{status:"available"}}),
   mat("porteria","porteria","goal",{initial:{status:"placed"}})
  ],events});
 let sim=M.simulate(mk([
  ev("e1","pick","a","balon",0,10),ev("e2","pick","b","balon",10,20)
 ]));
 assert.equal(sim.events[1].applied,false);
 assert.equal(sim.events[1].reason,"material_en_poder_de_otro");
 sim=M.simulate(mk([ev("e1","deliver","a","balon",0,10,{toActor:"b"})]));
 assert.equal(sim.events[0].reason,"material_no_sujeto");
 sim=M.simulate(mk([ev("e1","deposit","a","balon",0,10,{target:"porteria"})]));
 assert.equal(sim.events[0].reason,"material_no_sujeto");
 sim=M.simulate(mk([ev("e1","throw","a","balon",0,10,{target:"porteria",style:"throw"})]));
 assert.equal(sim.events[0].reason,"material_no_sujeto");
 sim=M.simulate(mk([ev("e1","pick","a","balon",0,10),
  ev("e2","receive","b","balon",10,20)]));
 assert.equal(sim.events[1].reason,"material_en_poder_de_otro");
 // Un chute con el pie puede golpear un móvil libre (p. ej. en el suelo).
 sim=M.simulate(mk([ev("e1","throw","a","balon",0,10,{target:"porteria",style:"kick"})]));
 assert.equal(sim.ok,true,JSON.stringify(sim.issues));
 assert.equal(sim.states.balon.status,"at_target");
 assert.equal(sim.states.balon.restsOn,"porteria");
 // Golpeo con herramienta libre: se adquiere implícitamente y golpea.
 const withTool=base({
  materials:[
   mat("balon","balon","ball",{initial:{status:"supported",restsOn:"chino"}}),
   mat("raqueta","raqueta","tool",{initial:{status:"available"}}),
   mat("diana","diana","target",{initial:{status:"placed"}})
  ],
  events:[ev("e1","strike","a","balon",0,20,{tool:"raqueta",target:"diana",style:"racket_strike"})]});
 sim=M.simulate(withTool);
 assert.equal(sim.ok,true,JSON.stringify(sim.issues));
 assert.equal(sim.states.raqueta.holder,"a");
 assert.equal(sim.states.balon.holder,null);
 assert.equal(sim.states.balon.status,"at_target");
 assert.equal(sim.states.balon.restsOn,"diana");
});

test("aplicar a escena: sin mutar, empareja materiales, deriva transportes y avisa de no representables",()=>{
 const p=base({
  materials:[
   mat("chino","chino","station",{initial:{status:"placed"}}),
   mat("balon","balon","ball",{initial:{status:"supported",restsOn:"chino"}}),
   mat("pica","pica","tool",{initial:{status:"available"}}),
   mat("colchoneta","colchoneta","object",{initial:{status:"placed"}}),
   mat("porteria","porteria","goal",{initial:{status:"placed"}}),
   mat("diana","diana","target",{initial:{status:"placed"}}),
   mat("aro","aro","object",{initial:{status:"placed"}})
  ],
  events:[
   ev("e1","pick","a","balon",0,10),
   ev("e2","conduct","a","balon",10,30,{tool:"pica",style:"racket_strike"}),
   ev("e3","deliver","a","pica",30,40,{toActor:"b"}),
   ev("e4","co_carry","a","colchoneta",40,60,{coActor:"b"}),
   ev("e5","throw","a","balon",60,70,{target:"porteria",style:"throw"})
  ]
 });
 const scene=[
  student(10,"a",100,100,[{x:500,y:100}]),
  student(11,"b",100,200,[{x:500,y:200}]),
  {kind:"chino",x:150,y:100},{kind:"balon",x:150,y:90},
  {kind:"pica",x:180,y:100},{kind:"colchoneta",x:70,y:70},
  {kind:"porteria",x:500,y:100},{kind:"aro",x:80,y:80}
 ];
 scene[0].motionCues=[{action:"run",from:0,to:100}];
 scene[1].motionCues=[{action:"run",from:0,to:100}];
 const before=JSON.stringify(scene);
 const res=M.applyToScene(scene,p);
 assert.equal(JSON.stringify(scene),before,"la escena de entrada no debe mutarse");
 assert.deepEqual(res.unmatched,["diana"]);
 assert.equal(res.matched.chino,2);
 assert.equal(res.matched.balon,3);
 assert.equal(res.matched.aro,7);
 assert.equal(res.state,null);
 assert.deepEqual(res.objects[0].motionCues,[{action:"run",from:0,to:100}]);
 assert.deepEqual(res.objects[0].path,[{x:500,y:100}]);
 const byKind=Object.fromEntries(res.objects.filter(o=>o.kind!=="alumno").map(o=>[o.kind,o]));
 assert.equal(byKind.aro.carryCues,undefined);
 assert.ok(byKind.balon.carryCues&&byKind.balon.carryCues.length>=1);
 assert.ok(byKind.balon.carryCues.every(c=>c.player===10&&c.from>=10&&c.to<=65));
 assert.ok(byKind.colchoneta.carryCues.some(c=>c.player===10&&c.coPlayer===11));
 assert.ok(byKind.pica.carryCues&&byKind.pica.carryCues.every(c=>c.to<=100));
 for(const cues of Object.values(res.cues))for(const c of cues){
  assert.ok(Number.isInteger(c.player)&&Number.isInteger(c.from)&&Number.isInteger(c.to));
  assert.ok(0<=c.from&&c.from<c.to&&c.to<=100);
  if(c.coPlayer!==undefined){assert.ok(Number.isInteger(c.coPlayer));assert.notEqual(c.coPlayer,c.player);}
 }
 assert.ok(res.notices.some(n=>n.includes("recortado")),"debe avisar del recorte por solape");
 // aviso de material con recorrido propio
 const scene2=[
  student(10,"a",100,100,[]),
  {kind:"balon",x:100,y:100,path:[{x:120,y:100}]}
 ];
 const p2=base({materials:[mat("balon","balon","ball")],
  events:[ev("e1","pick","a","balon",0,20)]});
 const r2=M.applyToScene(scene2,p2);
 assert.equal(r2.objects[1].carryCues,undefined);
 assert.ok(r2.objects[1].path.length===1);
 assert.ok(r2.notices.some(n=>n.includes("recorrido propio")));
 // sin segundo participante no se inventa transporte cooperativo
 const scene3=[student(10,"a",100,100,[]),{kind:"colchoneta",x:70,y:70}];
 const p3=base({materials:[mat("colchoneta","colchoneta","object")],
  events:[ev("e1","co_carry","a","colchoneta",0,20,{coActor:"b"})]});
 const r3=M.applyToScene(scene3,p3);
 assert.equal(r3.objects[1].carryCues,undefined);
 assert.ok(r3.notices.some(n=>n.includes("cooperativo")||n.includes("segundo participante")));
 assert.throws(()=>M.applyToScene(scene,{schema:M.SCHEMA}));
 assert.throws(()=>M.applyToScene(null,p));
});

test("coordinación P1+P3: el impacto elimina, recorta la trayectoria y bloquea acciones posteriores",()=>{
 const hit=base({
  materials:[mat("balon","balon","ball",{initial:{status:"available"}})],
  events:[
   ev("e1_pick","pick","b","balon",0,10),
   ev("e2_hit","hit","a",null,30,40,{target:"b",stateEvent:"tocar"}),
   ev("e3_carry","carry","b","balon",50,60)
  ],
  transitions:[{id:"t1",event:"tocar",kind:"participant_state",linkedEvent:"e2_hit",
   destination:null,targetMaterial:"diana",delegatedToState:true}]
 });
 // corrige targetMaterial inexistente en la transición para que el contrato valide
 hit.transitions[0].targetMaterial=null;
 const stateProgram={
  schema:"ludomundo.state.v1",source:"ludomundo.pedagogical.v1",roles:["a","b"],
  rules:[{id:"r1",on:"tocar",effects:[{type:"eliminate",target:"target"}]}],
  actionEvents:[],victory:[],end:{type:"victory"},allowReinstatement:false,notas:[]
 };
 const scene=[
  Object.assign(student(10,"a",100,100,[{x:400,y:100}]),{motionCues:[{action:"run",from:0,to:100}]}),
  Object.assign(student(11,"b",100,200,[{x:400,y:200}]),{motionCues:[{action:"run",from:0,to:20},{action:"run",from:20,to:100}]}),
  {kind:"balon",x:150,y:100}
 ];
 const before=JSON.stringify(scene);
 const res=M.applyToScene(scene,hit,{stateProgram});
 assert.equal(JSON.stringify(scene),before);
 const recHit=res.events.find(e=>e.id==="e2_hit");
 const recLater=res.events.find(e=>e.id==="e3_carry");
 assert.equal(recHit.applied,true);
 assert.equal(recLater.applied,false);
 assert.equal(recLater.reason,"actor_no_disponible");
 const st=res.state;
 assert.equal(st.participants.find(p=>p.id===11).status,"eliminated");
 assert.equal(st.participants.find(p=>p.id===10).status,"active");
 const bObj=res.objects.find(o=>o.id===11);
 assert.deepEqual(bObj.motionCues,[{action:"run",from:0,to:20},{action:"run",from:20,to:40}]);
 assert.equal(res.objects.find(o=>o.id===10).motionCues.length,1);
 assert.equal(res.objects.find(o=>o.id===10).motionCues[0].to,100);
 assert.equal(res.delegated.length,1);
 assert.equal(res.delegated[0].target,"b");
 assert.equal(res.delegated[0].at,40);
 assert.ok(res.materialStateEvents.some(e=>e.type==="tocar"&&e.at===40&&e.target===11));
 // sin P1 el mismo programa no elimina a nadie
 const plain=M.applyToScene(scene,hit);
 assert.equal(plain.state,null);
 assert.equal(plain.events.find(e=>e.id==="e3_carry").applied,true);
});

test("coordinación P1+P3: objetivo de estado por evento de material finaliza y recorta el horizonte",()=>{
 const p=base({
  actors:["a"],
  materials:[
   mat("balon","balon","ball",{initial:{status:"available"}}),
   mat("porteria","porteria","goal",{initial:{status:"placed"}})
  ],
  events:[
   ev("e1_pick","pick","a","balon",0,10),
   ev("e2_throw","throw","a","balon",10,20,{target:"porteria",style:"throw",stateEvent:"gol"}),
   ev("e3_pick","pick","a","balon",30,40)
  ],
  transitions:[{id:"t1",event:"gol",kind:"position",linkedEvent:"e2_throw",
   destination:"material",targetMaterial:"porteria"}]
 });
 const stateProgram={
  schema:"ludomundo.state.v1",source:"ludomundo.pedagogical.v1",roles:["a"],
  rules:[{id:"r1",on:"gol",effects:[{type:"achieve",objective:"gol"}]}],
  actionEvents:[],victory:[{id:"victoria",type:"objective",objective:"gol"}],
  end:{type:"victory"},allowReinstatement:false,notas:[]
 };
 const scene=[
  Object.assign(student(20,"a",100,100,[{x:250,y:100},{x:500,y:100}]),
   {motionCues:[{action:"run",from:0,to:100}]}),
  {kind:"balon",x:100,y:100},{kind:"porteria",x:500,y:100}
 ];
 const res=M.applyToScene(scene,p,{stateProgram});
 assert.equal(res.state.ended,true);
 assert.equal(res.state.endedAt,20);
 assert.deepEqual(res.state.winners,[20]);
 assert.equal(res.events.find(e=>e.id==="e3_pick").applied,false);
 const stu=res.objects.find(o=>o.kind==="alumno");
 assert.equal(stu.end,20);
 assert.ok(stu.path.length>=1&&stu.path.length<2);
 assert.deepEqual(stu.motionCues,[{action:"run",from:0,to:20}]);
 const ball=res.objects.find(o=>o.kind==="balon");
 assert.equal(res.states.balon.status,"at_target");
 assert.equal(ball.carryCues[0].from,10);
 assert.ok(ball.carryCues[0].to<=20);
});

test("coordinación P2+P3: enruta las trayectorias por la red permitida sin mutar la escena",()=>{
 const grid=NAV.build.grid({id:"g",x0:100,y0:100,cols:2,rows:2,cellW:150,cellH:100,width:30});
 const space={schema:NAV.SCHEMA,bounds:{x:0,y:0,width:800,height:480},...grid,zones:[]};
 const direct=[{x:100,y:100},{x:250,y:200}];
 assert.equal(NAV.validatePath(space,direct,{radius:0,requireCorridor:true}).ok,false,
  "el atajo diagonal no pertenece a la red");
 const p=base({actors:["a"],materials:[],events:[],timing:"sin_secuencia"});
 const scene=[student(1,"a",100,100,[{x:250,y:200}])];
 const before=JSON.stringify(scene);
 const res=M.applyToScene(scene,p,{space,radius:4});
 assert.equal(JSON.stringify(scene),before);
 assert.equal(res.routes.length,1);
 assert.ok(res.routes[0].path.length>=2,"debe rodear por nodos de la red");
 const routed=res.objects[0].path;
 assert.equal(NAV.validatePath(space,[{x:100,y:100},...routed],{radius:4,requireCorridor:true}).ok,true);
 assert.ok(res.notices.length===0,res.notices.join(" | "));
 // ruta imposible: conserva la original y lo declara
 const impossible=[student(1,"a",100,100,[{x:700,y:400}])];
 const r2=M.applyToScene(impossible,p,{space,radius:4});
 assert.ok(r2.notices.some(n=>n.includes("Sin recorrido permitido")));
 assert.deepEqual(r2.objects[0].path,[{x:700,y:400}]);
});

test("integración P1+P2+P3: eliminación por material, recorte temporal y recorrido válido",()=>{
 const grid=NAV.build.grid({id:"g",x0:100,y0:100,cols:2,rows:2,cellW:150,cellH:100,width:30});
 const space={schema:NAV.SCHEMA,bounds:{x:0,y:0,width:800,height:480},...grid,zones:[]};
 const p=base({
  materials:[mat("balon","balon","ball",{initial:{status:"available"}})],
  events:[
   ev("e1_pick","pick","a","balon",0,10),
   ev("e2_hit","hit","a",null,30,40,{target:"b",stateEvent:"tocar"}),
   ev("e3_throw","throw","a","balon",40,50,{target:"b",style:"throw"})
  ],
  transitions:[{id:"t1",event:"tocar",kind:"participant_state",linkedEvent:"e2_hit",
   destination:null,targetMaterial:null,delegatedToState:true}]
 });
 const stateProgram={
  schema:"ludomundo.state.v1",source:"ludomundo.pedagogical.v1",roles:["a","b"],
  rules:[{id:"r1",on:"tocar",effects:[{type:"eliminate",target:"target"}]}],
  actionEvents:[],victory:[],end:{type:"victory"},allowReinstatement:false,notas:[]
 };
 const scene=[
  Object.assign(student(10,"a",100,100,[{x:250,y:200}]),{motionCues:[{action:"run",from:0,to:100}]}),
  Object.assign(student(11,"b",100,200,[{x:250,y:200}]),{motionCues:[{action:"run",from:0,to:100}]}),
  {kind:"balon",x:100,y:100}
 ];
 const before=JSON.stringify(scene);
 const res=M.applyToScene(scene,p,{stateProgram,space,radius:4});
 assert.equal(JSON.stringify(scene),before);
 assert.equal(res.state.participants.find(x=>x.id===11).status,"eliminated");
 // el lanzamiento a un participante eliminado no se aplica
 assert.equal(res.events.find(e=>e.id==="e3_throw").applied,false);
 const routes=Object.fromEntries(res.routes.map(r=>[String(r.id),r.path]));
 assert.ok(routes["10"]&&routes["11"]);
 assert.equal(NAV.validatePath(space,[{x:100,y:100},...routes["10"]],{radius:4,requireCorridor:true}).ok,true);
 assert.equal(NAV.validatePath(space,[{x:100,y:200},...routes["11"]],{radius:4,requireCorridor:true}).ok,true);
 const bObj=res.objects.find(o=>o.id===11);
 assert.equal(bObj.end,40);
 assert.deepEqual(bObj.motionCues,[{action:"run",from:0,to:40}]);
 assert.equal(res.objects.find(o=>o.id===10).end,undefined);
});

test("pureza: el módulo no contiene lógica ni identificadores de juegos concretos",()=>{
 const src=fs.readFileSync(path.join(dir,"materials.js"),"utf8").toLowerCase();
 for(const forbidden of ["82d0379e","aae70fa3","pac-man","pacman","perseguidor",
  "perseguido","relevos de conducción","último jugador","ultimo jugador"]){
  assert.ok(!src.includes(forbidden),"aparece «"+forbidden+"» en materials.js");
 }
 assert.equal(typeof S.create,"function");
});

const fail=results.filter(r=>r[0]==="FALLO").length;
for(const [st,name] of results)console.log(st+" "+name);
console.log(fail?fail+" FALLOS":(results.length+" pruebas OK — P3 materiales e interacciones"));
