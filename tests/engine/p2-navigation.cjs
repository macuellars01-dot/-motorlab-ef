/* Pruebas genéricas de P2 (recorridos universales, zonas transitables,
 * conexiones/intersecciones, límites, navegación y prevención de colisiones)
 * e integración con P1. Sin navegador, sin Gemini y sin plantillas de juego.
 * Ejecutar: node tests/engine/p2-navigation.cjs */
"use strict";
const assert=require("node:assert/strict");
const path=require("node:path");
const nav=require(path.join(__dirname,"../../studio-engine/navigation.js"));
const state=require(path.join(__dirname,"../../studio-engine/state.js"));
const S=nav.SCHEMA;
const results=[];
const test=(name,fn)=>{try{fn();results.push(["OK",name])}catch(e){results.push(["FALLO",name+" — "+e.message]);process.exitCode=1}};
const bounds={x:0,y:0,width:800,height:480};
const graph=(part,zones)=>[{schema:S,bounds,...part,zones:zones||[]}][0];

test("contrato: valida programa y rechaza referencias o geometría inválidas",()=>{
 const p=graph(nav.build.line({id:"l",points:[{x:50,y:100},{x:300,y:100}]}));
 assert.equal(nav.validate(p).ok,true);
 assert.equal(nav.SCHEMA,"ludomundo.space.v1");
 assert.equal(nav.validate({schema:"otro"}).ok,false);
 const bad=graph(nav.build.line({id:"l",points:[{x:50,y:100},{x:300,y:100}]}));
 bad.edges[0].to="no-existe";
 assert.equal(nav.validate(bad).ok,false);
 const empty=graph({nodes:[],edges:[]},[{id:"z",kind:"passable",shape:"rect",x:20,y:20,w:760,h:440}]);
 assert.equal(nav.validate(empty).ok,true);
});

test("límites, obstáculos y zonas restringidas: la ruta no atraviesa y el atajo se rechaza",()=>{
 const line=nav.build.line({id:"l",points:[{x:50,y:100},{x:200,y:100},{x:350,y:100}],width:30});
 const p=graph(line,[
  {id:"obst",kind:"obstacle",shape:"rect",x:220,y:40,w:20,h:120},
  {id:"fuera",kind:"restricted",shape:"circle",cx:380,cy:100,r:25},
 ]);
 // La calle l:e1 atraviesa el obstáculo y queda fuera de los bordes usables.
 assert.deepEqual(nav.usableEdges(p).map(e=>e.id),["l:e0"]);
 const direct=[{x:50,y:100},{x:200,y:100},{x:220,y:100},{x:350,y:100}];
 const v=nav.validatePath(p,direct,{radius:4});
 assert.equal(v.ok,false);
 assert.ok(v.violations.some(x=>x.reason==="obstacle"));
 assert.ok(v.violations.some(x=>x.reason==="off_corridor"||x.reason==="restricted"));
 // No hay recorrido permitido al otro lado del obstáculo: no se inventa.
 const r=nav.route(p,{x:50,y:100},{x:350,y:100});
 assert.equal(r.ok,false);
 // Fuera de los límites espaciales no es transitable.
 const out=nav.validatePath(p,[{x:790,y:470}],{radius:20,requireCorridor:false});
 assert.equal(out.ok,false);
 assert.ok(out.violations.some(x=>x.reason==="bounds"));
});

test("rejilla con intersecciones: rodea el obstáculo en lugar de cruzarlo",()=>{
 const grid=nav.build.grid({id:"g",x0:100,y0:100,cols:3,rows:2,cellW:100,cellH:100,width:30});
 const p=graph(grid,[{id:"ob",kind:"obstacle",shape:"circle",cx:200,cy:100,r:35}]);
 const r=nav.route(p,{x:100,y:100},{x:300,y:100});
 assert.equal(r.ok,true);
 assert.ok(r.path.length>=5,"debe rodear el obstáculo por nodos de intersección");
 assert.ok(nav.validatePath(p,r.path,{radius:4}).ok);
 // La arista vertical bloqueada no se usa; el resto de la red sigue disponible.
 assert.ok(!r.edges.includes("g:v0_1"));
});

test("circuito multicalle: calles interior/exterior, conexiones radiales y centro restringido",()=>{
 const circ=nav.build.circle({id:"c",cx:400,cy:240,lanes:[90,150],segments:16,width:26,connectorAngles:[0,90,180,270]});
 const p=graph(circ,[{id:"centro",kind:"restricted",shape:"circle",cx:400,cy:240,r:50}]);
 assert.equal(nav.validate(p).ok,true);
 const outer={x:550,y:240};
 const inner={x:400,y:330};
 const r=nav.route(p,outer,inner,{radius:4});
 assert.equal(r.ok,true);
 assert.ok(nav.validatePath(p,r.path,{radius:4}).ok);
 assert.ok(r.edges.some(id=>id.includes(":c")),"debe usar una conexión entre calles");
 // Un participante no puede atravesar el centro restringido ni salir del anillo.
 const shortcut=[outer,{x:400,y:240},inner];
 const v=nav.validatePath(p,shortcut,{radius:4});
 assert.equal(v.ok,false);
 assert.ok(v.violations.some(x=>x.reason==="restricted"));
 // Sin conector en ese tramo no se salta de calle: solo se atraviesa por el conector.
 const r2=nav.route(p,{x:550,y:240},{x:400,y:330},{radius:4});
 assert.ok(r2.path.every(pt=>!(Math.hypot(pt.x-400,pt.y-240)<50)));
});

test("calles restringidas: una calle no permitida no es transitable ni usada por la ruta",()=>{
 const grid=nav.build.grid({id:"g",x0:100,y0:100,cols:2,rows:1,cellW:150,cellH:100,width:30});
 grid.edges.find(e=>e.id==="g:v0_1").allowed=false;
 const p=graph(grid);
 const r=nav.route(p,{x:250,y:100},{x:250,y:200});
 assert.equal(r.ok,true,"hay camino alternativo permitido");
 assert.ok(nav.validatePath(p,r.path).ok);
 const blocked=nav.validatePath(p,[{x:250,y:100},{x:250,y:200}],{radius:0});
 assert.equal(blocked.ok,false);
});

test("composición universal: línea de estaciones + rejilla + circuito con conectores",()=>{
 const line=nav.build.line({id:"est",points:[{x:100,y:80},{x:90,y:150},{x:100,y:220}],width:26,stations:true});
 const grid=nav.build.grid({id:"grid",x0:100,y0:220,cols:2,rows:1,cellW:120,cellH:80,width:26});
 const circ=nav.build.circle({id:"circ",cx:600,cy:240,lanes:[60,100],segments:16,width:24,connectorAngles:[0,90,180,270]});
 const p=nav.build.combine([{bounds,...line},{bounds,...grid},{bounds,...circ}],{
  links:[
   {id:"link_lg",fromX:100,fromY:220,toX:100,toY:220,fromPrefix:"est",toPrefix:"grid",width:24},
   {id:"link_gc",fromX:340,fromY:220,toX:500,toY:240,fromPrefix:"grid",toPrefix:"circ",width:24},
  ],
  zones:[{id:"zona_central",kind:"restricted",shape:"circle",cx:600,cy:240,r:35},
         {id:"obstaculo",kind:"obstacle",shape:"rect",x:380,y:260,w:30,h:80}],
 });
 assert.equal(nav.validate(p).ok,true);
 const r=nav.route(p,{x:100,y:80},{x:660,y:240},{radius:4,maxSnap:12});
 assert.equal(r.ok,true);
 assert.ok(r.edges.includes("link_lg")&&r.edges.includes("link_gc"));
 assert.ok(nav.validatePath(p,r.path,{radius:4}).ok);
 assert.ok(r.path.every(pt=>Math.hypot(pt.x-600,pt.y-240)>=35));
 // Una ruta directa que cruza el obstáculo o zona restringida se rechaza.
 assert.equal(nav.validatePath(p,[{x:350,y:300},{x:500,y:300},{x:600,y:240}],{radius:4}).ok,false);
});

test("prevención de colisiones entre participantes manteniéndolos en zona transitable",()=>{
 const line=nav.build.line({id:"l",points:[{x:100,y:100},{x:500,y:100}],width:40});
 const p=graph(line);
 const res=nav.resolveCrowd(p,[{id:1,x:300,y:100},{id:2,x:306,y:100},{id:3,x:500,y:102}],{minDist:24,radius:5});
 assert.ok(res.collisions>0);
 const a=res.agents[0],b=res.agents[1];
 assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=23.9,"se separan los cuerpos");
 for(const ag of res.agents){
  const v=nav.validatePath(p,[ag],{radius:5,requireCorridor:true});
  assert.equal(v.ok,true);
 }
});

test("integración P1+P2: eliminación persiste, activos siguen por calles permitidas y el fin corta todo",()=>{
 const grid=nav.build.grid({id:"g",x0:100,y0:100,cols:3,rows:1,cellW:150,cellH:100,width:40});
 const space=graph(grid,[{id:"ob",kind:"obstacle",shape:"circle",cx:250,cy:100,r:30}]);
 const program={
  schema:state.SCHEMA,
  rules:[{id:"tocar",on:"tocar",targetRole:"runner",effects:[{type:"eliminate",target:"target"}]}],
  actionEvents:[{action:"tocar",event:"tocar"}],
  victory:[{id:"victima",type:"last_active",roles:["runner"]}],
  end:{type:"victory"},
 };
 const scene=[
  {kind:"alumno",id:0,role:"captor",x:100,y:100,start:0,end:100,motionCues:[{action:"tocar",from:8,to:10,target:1}],path:[{x:200,y:100},{x:300,y:100}]},
  {kind:"alumno",id:1,role:"runner",x:100,y:200,start:0,end:100,motionCues:[{action:"correr",from:0,to:100}],path:[{x:550,y:200}]},
  {kind:"alumno",id:2,role:"runner",x:100,y:205,start:0,end:100,motionCues:[{action:"correr",from:0,to:100}],path:[{x:550,y:205}]},
 ];
 const res=nav.applyToScene(scene,space,{stateProgram:program,radius:3});
 assert.equal(res.state.ended,true);
 assert.equal(res.state.endedAt,10);
 assert.equal(res.state.winners[0],2);
 // El eliminado conserva estado persistente y no tiene acciones futuras.
 assert.equal(res.state.participants.find(p=>p.id===1).status,"eliminated");
 assert.ok(res.objects[1].motionCues.every(c=>c.to<=10));
 // La trayectoria del eliminado se recorta en el instante de eliminación y
 // todas las trayectorias resultantes respetan la red y el obstáculo.
 assert.ok(res.objects[1].end<=10);
 assert.ok(res.objects[0].end<=10&&res.objects[2].end<=10);
 for(const o of res.objects){
  if(o.kind!=="alumno")continue;
  const path=[{x:o.x,y:o.y},...(o.path||[])];
  assert.equal(nav.validatePath(space,path,{radius:0,requireCorridor:true}).ok,true,JSON.stringify({id:o.id,path}));
  assert.ok(path.every(pt=>Math.hypot(pt.x-250,pt.y-100)>=30),"nadie atraviesa el obstáculo");
 }
 // La escena original no se muta.
 assert.deepEqual(scene[0].motionCues,[{action:"tocar",from:8,to:10,target:1}]);
 assert.deepEqual(scene[1].path,[{x:550,y:200}]);
});

test("sin lógica de juegos concretos: módulo y compilador genéricos",()=>{
 const fs=require("node:fs");
 const fuentes=[
  fs.readFileSync(path.join(__dirname,"../../studio-engine/navigation.js"),"utf8"),
  fs.readFileSync(path.join(__dirname,"../../backend/pedagogical_space.py"),"utf8"),
 ].join("\n").toLowerCase();
 for(const prohibido of ["82d0379e","aae70fa3","pac-man","pacman","perseguidor","perseguido","relevos de conducción","pica"]) {
  assert.ok(!fuentes.includes(prohibido),"no debe contener «"+prohibido+"»");
 }
});

const fail=results.filter(r=>r[0]==="FALLO").length;
for(const [st,name] of results)console.log(st+" "+name);
console.log(fail?fail+" FALLOS":(results.length+" pruebas OK — P2 navegación universal"));
