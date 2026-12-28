/* Pruebas del contrato de datos común (fase 2): los límites, canales y
 * validaciones de studio-engine/contract.js se verifican contra el mismo
 * catalog-studio.json que usa el backend Python. */
"use strict";
const assert=require("node:assert/strict");
const path=require("node:path");
const fs=require("node:fs");
const load=m=>require(path.join(__dirname,"../../studio-engine",m));
load("engine.js");
const contract=load("contract.js");
const actions=load("actions.js");
const catalog=JSON.parse(fs.readFileSync(path.join(__dirname,"../../catalog-studio.json"),"utf8"));
const results=[];
const test=(name,fn)=>{try{fn();results.push(["OK",name])}catch(e){results.push(["FALLO",name+" — "+e.message]);process.exitCode=1}};

test("contract: canales desde catalog-studio.json (fuente única)",()=>{
 const fromCatalog=catalog.actions.map(a=>a.id);
 assert.ok(fromCatalog.length>10);
 for(const id of fromCatalog){
  const ch=contract.channels(id);
  assert.ok(Array.isArray(ch)&&ch.length,"canales ausentes para "+id);
  assert.deepEqual(ch,catalog.actions.find(a=>a.id===id).channels);
 }
 assert.equal(contract.channels("accion_inexistente"),null);
});
test("contract: límites espejo del backend",()=>{
 assert.equal(contract.LIMITS.maxSceneActions,1800);
 assert.equal(contract.LIMITS.maxTransports,200);
 assert.equal(contract.LIMITS.maxPath,12);
 assert.equal(contract.LIMITS.maxItems,100);
 assert.equal(contract.LIMITS.scaleMax,5);
});
test("contract: conflictos por canal del catálogo",()=>{
 const walk=catalog.actions.find(a=>a.id==="walk").channels;
 assert.ok(walk.includes("displacement"));
 assert.ok(contract.conflict({action:"walk",from:0,to:40},{action:"crouch",from:30,to:60}));
 assert.ok(!contract.conflict({action:"walk",from:0,to:20},{action:"crouch",from:30,to:60}));
 assert.ok(contract.conflict({action:"desconocida",from:0,to:10},{action:"walk",from:5,to:15}),"acción desconocida → conflicto conservador");
});
test("contract: validateActions acepta y rechaza",()=>{
 const players=4;
 assert.equal(contract.validateActions([{player:0,action:"walk",from:0,to:40},{player:0,action:"crouch",from:40,to:60}],players).ok,true);
 assert.equal(contract.validateActions([{player:0,action:"walk",from:0,to:40},{player:0,action:"crouch",from:30,to:60}],players).ok,false);
 assert.equal(contract.validateActions([{player:0,action:"volar",from:0,to:40}],players).ok,false,"acción fuera de catálogo");
 assert.equal(contract.validateActions([{player:9,action:"walk",from:0,to:40}],players).ok,false,"jugador inexistente");
 assert.equal(contract.validateActions([{player:0,action:"walk",from:60,to:60}],players).ok,false,"intervalo vacío");
});
test("contract: validateTransports detecta solapes",()=>{
 const items=5,players=3;
 const ok=contract.validateTransports([{item:2,player:0,coPlayer:1,from:2,to:88}],items,players);
 assert.equal(ok.ok,true);
 const solape=contract.validateTransports([{item:2,player:0,from:2,to:50},{item:2,player:1,from:40,to:80}],items,players);
 assert.equal(solape.ok,false,"un material no puede estar en dos transportes a la vez");
 assert.equal(contract.validateTransports([{item:2,player:0,coPlayer:0,from:2,to:88}],items,players).ok,false,"coop con el mismo alumno");
});
test("contract: dependencias desde el catálogo",()=>{
 assert.deepEqual(contract.requiresCarry("hold_hoop_vertical"),["aro"]);
 assert.ok(contract.requiresCoPlayer("group_carry"));
 assert.ok(!contract.requiresCoPlayer("walk"));
});
test("contract: actions.js usa los canales del catálogo",()=>{
 assert.deepEqual(actions.CHANNELS.walk,catalog.actions.find(a=>a.id==="walk").channels);
 assert.ok(Object.keys(actions.CHANNELS).length>=catalog.actions.length-2,"acciones del catálogo disponibles: "+Object.keys(actions.CHANNELS).length);
});
test("contract: capabilityGap informa la capacidad que falta",()=>{
 const gap=contract.capabilityGap({actions:[{player:0,action:"volar_kick",from:0,to:40}],transports:[]});
 assert.equal(gap.ok,false);
 assert.equal(gap.gaps[0].kind,"action");
 assert.match(gap.gaps[0].message,/capacidad universal/);
 assert.equal(gap.gaps[0].action,"volar_kick");
 const good=contract.capabilityGap({actions:[{player:0,action:"walk",from:0,to:40}],transports:[]});
 assert.equal(good.ok,true,JSON.stringify(good.gaps));
});
test("contract: clampInterval repara intervalos",()=>{
 assert.deepEqual(contract.clampInterval(-5,105),[0,100]);
 assert.deepEqual(contract.clampInterval(98,97),[98,99]);
 assert.deepEqual(contract.clampInterval(20,60),[20,60]);
});
test("contract: alias de pizarra y colores por defecto",()=>{
 assert.equal(contract.BOARD_ALIASES.ball,"balon");
 assert.equal(contract.defaultColor("hoop"),"#fbbf24");
 assert.equal(contract.defaultColor("desconocido"),null);
});

const fail=results.filter(r=>r[0]==="FALLO").length;
for(const [st,name] of results)console.log(st+" "+name);
console.log(fail?fail+" FALLOS":(results.length+" pruebas OK — contrato fase 2"));
