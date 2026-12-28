/* Genera fixtures dorados del planner JS (studio-engine/planner.js) para
 * verificar la equivalencia con backend/engine_primitives.py. Salida:
 * tests/engine/primitive-fixtures.json */
"use strict";
const fs=require("node:fs"),path=require("node:path");
const planner=require(path.join(__dirname,"../../studio-engine","planner.js"));
const cases={
 circle_8:{fn:"circle",args:[{count:8,cx:400,cy:240,radius:130}]},
 circle_7_out:{fn:"circle",args:[{count:7,cx:300,cy:220,radius:95,facing:"out"}]},
 rows_2x12:{fn:"rows",args:[{lanes:2,perLane:12}]},
 rows_3x8:{fn:"rows",args:[{lanes:3,perLane:8,front:280,spacing:30}]},
 pairs_4:{fn:"pairs",args:[{count:4}]},
 sides_12:{fn:"sides",args:[{count:12}]},
 sides_6:{fn:"sides",args:[{count:6}]},
 barrier_3:{fn:"barrier",args:[{kind:"banco",cx:400,cy:240,count:3}]},
 barrier_x:{fn:"barrier",args:[{kind:"pica",cx:300,cy:200,count:4,pieceLength:90,gap:10,axis:"x"}]},
 timedPath:{fn:"timedPath",args:[[{x:100,y:100,at:0},{x:100,y:100,at:10},{x:500,y:100,at:45},{x:500,y:100,at:70},{x:100,y:100,at:100}]]},
};
const out={};
for(const [name,{fn,args}] of Object.entries(cases))
 out[name]=planner[fn](...args);
// pathState sobre la trayectoria temporizada anterior y una uniforme.
const path2=out.timedPath.map(p=>({...p}));
out.pathState_timed=[0,.05,.1,.25,.36,.5,.7,.85,1].map(t=>planner.pathState({x:100,y:100,path:path2,start:0,end:100},t));
out.pathState_uniform=[0,.25,.5,.75,1].map(t=>planner.pathState({x:20,y:30,path:[{x:300,y:60},{x:700,y:400}]},t));
out.pathState_static=[planner.pathState({x:50,y:50,path:[]},.5)];
fs.writeFileSync(path.join(__dirname,"primitive-fixtures.json"),JSON.stringify(out,null,1));
console.log("fixtures:",Object.keys(out).length,"casos");
