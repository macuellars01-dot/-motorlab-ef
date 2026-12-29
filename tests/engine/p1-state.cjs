/* Pruebas genéricas e independientes de P1 (estados por participante,
 * eventos, transiciones, eliminación, roles, victoria y finalización).
 * No usan ningún juego concreto, ni Gemini, ni navegador.
 * Ejecutar: node tests/engine/p1-state.cjs */
"use strict";
const assert=require("node:assert/strict");
const path=require("node:path");
const state=require(path.join(__dirname,"../../studio-engine/state.js"));
const actions=require(path.join(__dirname,"../../studio-engine/actions.js"));
const S=state.SCHEMA;
const results=[];
const test=(name,fn)=>{try{fn();results.push(["OK",name])}catch(e){results.push(["FALLO",name+" — "+e.message]);process.exitCode=1}};

const base={
 schema:S,
 rules:[
  {id:"tocar-elimina",on:"tocar",actorRole:"perseguidor",targetRole:"perseguido",
   effects:[{type:"eliminate",target:"target"}]},
 ],
 actionEvents:[{action:"tocar",event:"tocar"}],
 victory:[{id:"ultimo",type:"last_active",roles:["perseguido"]}],
 end:{type:"victory"},
};

test("state: contrato válido y estados distinguidos",()=>{
 assert.equal(state.validateProgram(base).ok,true);
 assert.deepEqual(state.STATES,["active","eliminated","waiting","reinstated"]);
 assert.deepEqual(state.ACTIONABLE,["active","reinstated"]);
 assert.equal(state.transitionAllowed("active","eliminated"),true);
 assert.equal(state.transitionAllowed("eliminated","reinstate"),false);
 assert.equal(state.transitionAllowed("eliminated","reinstated"),true);
 assert.equal(state.transitionAllowed("waiting","reinstated"),true);
 assert.equal(state.transitionAllowed("eliminated","active"),false);
 assert.equal(state.validateProgram({schema:"otro",rules:[]}).ok,false);
});

test("eliminación progresiva: persiste, termina en el último activo y bloquea eventos posteriores",()=>{
 const m=state.create(base,[
  {id:1,role:"perseguidor"},{id:2,role:"perseguido"},
  {id:3,role:"perseguido"},{id:4,role:"perseguido"},
 ]);
 const e1=m.emit({type:"tocar",actor:1,target:2},10);
 assert.equal(m.status(2),"eliminated");
 assert.equal(e1.ended,false);
 // Persistencia tras avanzar el tiempo y emitir otros eventos.
 m.advanceTo(50);
 assert.equal(m.status(2),"eliminated");
 assert.equal(m.canAct(2,"run"),false);
 // Un eliminado no puede ejecutar eventos/acciones.
 const ignored=m.emit({type:"tocar",actor:2,target:3},60);
 assert.equal(ignored.ignored,true);
 assert.equal(ignored.reason,"actor_not_active");
 assert.equal(m.status(3),"active");
 // Eliminar a un ya eliminado no altera ni duplica transiciones.
 const transitionsBefore=m.history().length;
 m.emit({type:"tocar",actor:1,target:2},65);
 assert.equal(m.history().length,transitionsBefore+1);
 // Continúa hasta quedar un único perseguido activo (4).
 m.emit({type:"tocar",actor:1,target:3},70);
 assert.equal(m.isEnded(),true);
 assert.deepEqual(m.winners(),[4]);
 assert.equal(m.endedAt(),70);
 // Nada se ejecuta después de finalizar: ni siquiera eliminar al ganador.
 const late=m.emit({type:"tocar",actor:1,target:4},80);
 assert.equal(late.ignored,true);
 assert.equal(late.reason,"game_ended");
 assert.equal(m.status(4),"active");
 assert.equal(m.isEnded(),true);
 // Las eliminaciones siguen persistiendo después del final.
 assert.equal(m.status(2),"eliminated");
 assert.equal(m.status(3),"eliminated");
 assert.equal(m.status(4),"active");
});

test("acciones futuras dependen del estado: eliminado no actúa y secuencia no continúa tras el final",()=>{
 const program={
  schema:S,
  rules:[
   {id:"tocar-elimina",on:"tocar",targetRole:"perseguido",
    effects:[{type:"eliminate",target:"target"}]},
  ],
  actionEvents:[{action:"tocar",event:"tocar"}],
  victory:[{id:"ultimo",type:"last_active",roles:["perseguido"]}],
  end:{type:"victory"},
 };
 const m=state.create(program,[
  {id:1,role:"perseguidor"},{id:2,role:"perseguido"},
  {id:3,role:"perseguido"},{id:4,role:"perseguido"},
 ]);
 const cues=[
  {player:2,action:"run",from:0,to:10},
  {player:1,action:"tocar",from:10,to:20,target:2}, // elimina a 2 en t=20
  {player:2,action:"run",from:15,to:30},            // en curso al ser eliminado → se recorta a 20
  {player:2,action:"run",from:25,to:35},            // empieza eliminado → se descarta
  {player:3,action:"run",from:30,to:40},
  {player:1,action:"tocar",from:40,to:45,target:3},
  {player:1,action:"tocar",from:50,to:55,target:4}, // último → fin en 55
  {player:4,action:"run",from:60,to:70},            // después del fin → no se ejecuta
  {player:1,action:"run",from:56,to:65},            // después del fin → no se ejecuta
 ];
 const res=m.filterActions(cues);
 assert.equal(m.isEnded(),true);
 assert.equal(m.endedAt(),45);
 const byStart=Object.fromEntries(res.actions.map(c=>[c.from+":"+c.action+":"+c.player,c]));
 assert.ok(byStart["0:run:2"],"la primera acción de 2 sí se ejecuta");
 assert.equal(byStart["15:run:2"].to,20,"la acción en curso se recorta al instante de eliminación");
 assert.ok(!byStart["25:run:2"],"el eliminado no ejecuta acciones futuras");
 assert.ok(res.skipped.some(s=>s.cue.player===2&&s.cue.from===25&&s.reason==="eliminated"));
 // Al eliminar a 3 en t=45 queda 4 como único perseguido: el juego termina
 // y ni la captura programada de 4 ni las acciones posteriores ocurren.
 assert.ok(!res.actions.some(c=>c.from>=45&&c.to>45),"nada continúa después del final");
 assert.ok(res.skipped.some(s=>s.reason==="game_ended"));
 assert.ok(res.actions.every(c=>c.to<=45));
 // Estados finales persistentes.
 assert.equal(m.status(2),"eliminated");
 assert.equal(m.status(3),"eliminated");
 assert.equal(m.status(4),"active");
 assert.deepEqual(m.winners(),[4]);
});

test("cambio de rol: afecta a las reglas futuras y persiste",()=>{
 const program={
  schema:S,
  rules:[
   {id:"ascenso",on:"ascenso",actorRole:"corredor",
    effects:[{type:"set_role",target:"actor",role:"captor"}]},
   {id:"captura",on:"captura",actorRole:"captor",targetRole:"corredor",
    effects:[{type:"eliminate",target:"target"}]},
  ],
  victory:[{id:"ultimo",type:"last_active"}],
  end:{type:"victory"},
 };
 const m=state.create(program,[
  {id:1,role:"corredor"},{id:2,role:"corredor"},{id:3,role:"corredor"},
 ]);
 // Antes del cambio de rol, 1 no puede capturar (actorRole no coincide).
 m.emit({type:"captura",actor:1,target:2},10);
 assert.equal(m.status(2),"active");
 // Cambio de rol: 1 pasa a captor.
 const asc=m.emit({type:"ascenso",actor:1},15);
 assert.equal(m.role(1),"captor");
 assert.ok(asc.changes.some(c=>c.kind==="role"&&c.from==="corredor"&&c.to==="captor"));
 // Persiste y ahora sí puede capturar.
 m.advanceTo(20);
 assert.equal(m.role(1),"captor");
 m.emit({type:"captura",actor:1,target:2},25);
 assert.equal(m.status(2),"eliminated");
 m.emit({type:"captura",actor:1,target:3},30);
 assert.equal(m.isEnded(),true);
 assert.deepEqual(m.winners(),[1]);
 assert.equal(m.role(1),"captor");
});

test("espera y reintegro: solo cuando las reglas lo permiten; activo/eliminado/espera/reintegrado distintos",()=>{
 const program={
  schema:S,
  rules:[
   {id:"descanso",on:"descanso",effects:[{type:"wait",target:"target"}]},
   {id:"vuelta",on:"vuelta",effects:[{type:"activate",target:"target"}]},
   {id:"golpe",on:"golpe",effects:[{type:"eliminate",target:"target"}]},
   {id:"reintegro",on:"reintegro",effects:[{type:"reinstate",target:"target"}]},
  ],
  waitingActions:["esperar"],
  end:{type:"manual"},
 };
 const m=state.create(program,[{id:1},{id:2}]);
 m.emit({type:"descanso",actor:1,target:2},5);
 assert.equal(m.status(2),"waiting");
 assert.equal(m.canAct(2,"correr"),false);
 assert.equal(m.canAct(2,"esperar"),true);
 assert.equal(m.canAct(2,"carrera"),false);
 m.emit({type:"vuelta",actor:1,target:2},10);
 assert.equal(m.status(2),"active");
 assert.equal(m.canAct(2,"correr"),true);
 m.emit({type:"golpe",actor:1,target:2},15);
 assert.equal(m.status(2),"eliminated");
 assert.equal(m.canAct(2,"esperar"),false);
 // Reintegro explícito: estado reintegrado, distinto de activo y accionable.
 m.emit({type:"reintegro",actor:1,target:2},20);
 assert.equal(m.status(2),"reinstated");
 assert.notEqual(m.status(2),"active");
 assert.equal(m.canAct(2,"correr"),true);
 // Sin regla que lo permita, no se puede reintegrar.
 const strict=state.create({
  schema:S,
  rules:[{id:"golpe",on:"golpe",effects:[{type:"eliminate",target:"target"}]}],
  allowReinstatement:false,end:{type:"manual"},
 },[{id:1},{id:2}]);
 strict.emit({type:"golpe",actor:1,target:2},5);
 assert.equal(strict.status(2),"eliminated");
 // Aunque se emita un evento de reintegro, no hay regla que lo produzca:
 // el estado permanece eliminado.
 strict.emit({type:"reintegro",actor:1,target:2},10);
 assert.equal(strict.status(2),"eliminated");
});

test("objetivo y finalización condicionada: acción que logra objetivo termina el juego y corta lo posterior",()=>{
 const program={
  schema:S,
  rules:[
   {id:"anotar",on:"anotar",effects:[{type:"achieve",objective:"meta"}]},
  ],
  actionEvents:[{action:"lanzar",event:"anotar"}],
  victory:[{id:"meta",type:"objective",objective:"meta"}],
  end:{type:"victory"},
 };
 const m=state.create(program,[{id:1},{id:2}]);
 const res=m.filterActions([
  {player:1,action:"run",from:0,to:10},
  {player:1,action:"lanzar",from:10,to:20},
  {player:2,action:"run",from:15,to:30},
  {player:2,action:"lanzar",from:35,to:45},
 ]);
 assert.equal(m.isEnded(),true);
 assert.equal(m.endedAt(),20);
 assert.deepEqual(m.achieved(),["meta"]);
 assert.deepEqual(m.winners(),[1]);
 assert.equal(m.endReason(),"objective");
 assert.ok(res.actions.some(c=>c.action==="lanzar"&&c.to===20));
 assert.ok(!res.actions.some(c=>c.from>=20&&c.to>20),"no hay acciones después de la finalización");
 assert.ok(res.skipped.some(s=>s.cue.from===35&&s.reason==="game_ended"));
 assert.equal(m.status(1),"active");
});

test("finalización condicionada por tiempo y finalización manual explícita",()=>{
 const timeProgram={
  schema:S,rules:[],
  victory:[{id:"fin",type:"all_eliminated"}],
  end:{type:"time",at:70},
 };
 const m=state.create(timeProgram,[{id:1},{id:2}]);
 assert.equal(m.advanceTo(69).ended,false);
 const r=m.advanceTo(70);
 assert.equal(r.ended,true);
 assert.equal(m.endReason(),"time");
 assert.equal(m.endedAt(),70);
 // La misma finalización por tiempo se aplica al filtrar una línea temporal
 // nueva: la acción en curso se corta en 70 y las posteriores no ocurren.
 const m2=state.create(timeProgram,[{id:1},{id:2}]);
 const res=m2.filterActions([{player:1,action:"run",from:60,to:80},{player:2,action:"run",from:71,to:80}]);
 assert.equal(res.actions.length,1);
 assert.equal(res.actions[0].to,70,"la acción en curso se corta en el instante de finalización");
 assert.ok(res.skipped.some(s=>s.reason==="game_ended"));
 assert.equal(m2.isEnded(),true);
 assert.equal(m2.endedAt(),70);
 // Finalización manual solo por efecto end / evento manual.
 const manual=state.create({
  schema:S,
  rules:[
   {id:"victoria",on:"victoria",effects:[{type:"achieve",objective:"fin"}]},
   {id:"cerrar",on:"cerrar",effects:[{type:"end",reason:"manual"}]},
  ],
  victory:[{id:"fin",type:"objective",objective:"fin"}],
  end:{type:"manual"},
 },[{id:1},{id:2}]);
 manual.emit({type:"victoria",actor:1},10);
 assert.equal(manual.isEnded(),false,"con fin manual el objetivo no cierra la escena");
 manual.emit({type:"cerrar"},20);
 assert.equal(manual.isEnded(),true);
 assert.equal(manual.endReason(),"manual");
});

test("compatibilidad: cues del motor existente pasan intactos sin reglas y el estado no altera el contrato",()=>{
 const cues=[
  {player:0,action:"walk",from:0,to:40},
  {player:1,action:"arms",from:0,to:10},
  {player:0,action:"crouch",from:40,to:60},
 ];
 assert.equal(actions.validTimeline(cues).ok,true);
 const program={schema:S,rules:[],victory:[],end:{type:"manual"}};
 const m=state.create(program,[{id:0},{id:1}]);
 const res=m.filterActions(cues);
 assert.deepEqual(res.actions,cues);
 assert.equal(res.skipped.length,0);
 assert.equal(res.state.ended,false);
 assert.equal(m.canAct(0,"walk"),true);
 assert.equal(m.canAct(1,"throw"),true);
 // Emitir sin actor (evento pasivo) no altera estados.
 const passive=m.emit({type:"senal",passive:true},10);
 assert.equal(passive.ignored,false);
 assert.equal(m.status(0),"active");
});

test("horizonte temporal: con until no se procesan acciones ni eventos posteriores",()=>{
 const program={schema:S,rules:[{id:"r",on:"ascenso",effects:[{type:"set_role",target:"actor",role:"guia"}]}],
  actionEvents:[{action:"ascender",event:"ascenso"}],victory:[],end:{type:"manual"}};
 const m=state.create(program,[{id:1,role:"aprendiz"},{id:2,role:"aprendiz"}]);
 const res=m.filterActions([
  {player:1,action:"correr",from:0,to:100},
  {player:1,action:"ascender",from:15,to:20},
  {player:2,action:"marcar",from:45,to:50},
 ],{until:10,events:[{at:30,type:"ascenso",actor:1}]});
 assert.equal(m.role(1),"aprendiz","el rol no cambia antes de t=10");
 assert.ok(!res.actions.some(c=>c.from>=10),"no se incluyen acciones que empiezan tras el horizonte");
 assert.equal(m.role(2),"aprendiz");
});

test("applyToScene: filtra motionCues por estado sin mutar la escena ni tocar escenas sin estado",()=>{
 const scene=[
  {kind:"alumno",id:0,role:"perseguidor",x:10,y:10,motionCues:[
   {action:"run",from:10,to:20},{action:"run",from:30,to:40}]},
  {kind:"alumno",id:1,role:"perseguido",x:20,y:10,motionCues:[
   {action:"run",from:0,to:10},{action:"run",from:15,to:25},{action:"run",from:26,to:35}]},
  {kind:"alumno",id:2,role:"perseguido",x:30,y:10,motionCues:[
   {action:"run",from:0,to:10},{action:"run",from:12,to:22}]},
  {kind:"alumno",id:3,role:"perseguido",x:40,y:10,motionCues:[
   {action:"run",from:0,to:10}]},
  {kind:"balon",x:50,y:10,path:[]},
 ];
 const before=JSON.stringify(scene);
 const program={
  schema:S,
  rules:[{id:"tocar-elimina",on:"tocar",targetRole:"perseguido",
   effects:[{type:"eliminate",target:"target"}]}],
  actionEvents:[{action:"tocar",event:"tocar"}],
  victory:[{id:"ultimo",type:"last_active",roles:["perseguido"]}],
  end:{type:"victory"},
 };
 // 0 toca a 1 en t=10 y a 2 en t=20; los eventos externos los aporta la escena.
 const res=state.applyToScene(scene,program,{events:[
  {at:10,type:"tocar",actor:0,target:1},
  {at:20,type:"tocar",actor:0,target:2},
 ]});
 assert.equal(JSON.stringify(scene),before,"applyToScene no debe mutar la entrada");
 // El alumno 1 es eliminado en t=10: solo conserva su cue previo 0-10 y
 // sus acciones futuras (15-25 y 26-35) quedan bloqueadas.
 assert.deepEqual(res.objects[1].motionCues,[{action:"run",from:0,to:10}]);
 // El alumno 0 tampoco actúa después del final (t=20): su cue 30-40 se descarta.
 assert.deepEqual(res.objects[0].motionCues,[{action:"run",from:10,to:20}]);
 // El alumno 2 es eliminado en t=20: su cue 12-22 se recorta a 20.
 assert.deepEqual(res.objects[2].motionCues,[{action:"run",from:0,to:10},{action:"run",from:12,to:20}]);
 // El 3 queda como único perseguido: el juego termina en t=20 y nada posterior.
 assert.equal(res.state.ended,true);
 assert.equal(res.state.endedAt,20);
 assert.deepEqual(res.state.winners,[3]);
 assert.equal(res.objects[3].motionCues.length,1);
 // La escena sin programa no se ve afectada por el módulo.
 const plain=JSON.parse(JSON.stringify(scene));
 const untouched=state.applyToScene(plain,{schema:S,rules:[],victory:[],end:{type:"manual"}});
 assert.deepEqual(untouched.objects.map(o=>o.motionCues),scene.map(o=>o.motionCues));
 assert.equal(untouched.state.ended,false);
});

test("sin lógica específica de juego: el módulo es puro y no contiene ids de las referencias",()=>{
 const fs=require("node:fs");
 const fuente=fs.readFileSync(path.join(__dirname,"../../studio-engine/state.js"),"utf8").toLowerCase();
 for(const prohibido of ["82d0379e","aae70fa3","pac-man","pacman","pica","perseguidor","perseguido"]){
  assert.ok(!fuente.includes(prohibido),"state.js no debe contener «"+prohibido+"»");
 }
});

const fail=results.filter(r=>r[0]==="FALLO").length;
for(const [st,name] of results)console.log(st+" "+name);
console.log(fail?fail+" FALLOS":(results.length+" pruebas OK — P1 estados de escena"));
