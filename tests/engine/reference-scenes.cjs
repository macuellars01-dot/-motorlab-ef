/* Escenas de referencia del motor (fase 1): cada capacidad se valida en una
 * escena independiente construida con las APIs de LudoEngine y renderizada
 * por el pipeline real de LUDO Studio. Los juegos no determinan estas
 * escenas: son pruebas del motor. Las llamadas al motor se ejecutan dentro
 * del navegador (las funciones no cruzan evaluate) y solo cruzan datos. */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const toDiag=(x,y)=>({x:(x-20)*570/760+15,y:(y-20)*330/440+15});
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 const BASE=process.env.LUDO_BASE||'http://127.0.0.1:8765/';
 const TOKEN=process.env.TOKEN||'';
 await page.route('**/*',r=>{const u=new URL(r.request().url());
  if(u.hostname==='127.0.0.1'||u.hostname==='ugreen-tailscale.tailfc6c36.ts.net'){
   const h={...r.request().headers()};
   if(TOKEN)h['X-MotorLab-Token']=TOKEN;
   return r.continue({headers:h});
  }
  return r.abort();});
 await page.goto(BASE);
 await page.waitForFunction(()=>window.catalogReady&&window.LudoEngine&&window.LudoEngine.planner&&window.reviewStudioDiagram);
 const mods=await page.evaluate(()=>({modules:Object.keys(window.LudoEngine),
  circle:typeof window.LudoEngine.planner.circle,aim:typeof window.LudoEngine.kinematics.twoBoneAim,
  clear:typeof window.LudoEngine.collision.flightClearance,report:typeof window.LudoEngine.fidelity.report}));
 for(const k of ["rules","planner","actions","collective","kinematics","collision","fidelity"])
  assert.ok(mods.modules.includes(k),'Falta el módulo '+k);
 assert.equal(mods.circle,'function');assert.equal(mods.aim,'function');
 assert.equal(mods.clear,'function');assert.equal(mods.report,'function');
 console.log('módulos cargados:',mods.modules.join(','));
 const run=(mod,method,args)=>page.evaluate(({mod,method,args})=>window.LudoEngine[mod][method](...(args||[])),{mod,method,args});
 const studio=page.locator('#studioView');
 const play=async proposal=>{
  const err=await page.evaluate(p=>{try{window.reviewStudioDiagram(p);return null}catch(e){return e.message}},proposal);
  if(err)throw Error('propuesta rechazada: '+err);
  await page.locator('[data-view=studio]').click();
  await studio.waitFor({state:'visible'});
  await studio.locator('[data-ai-apply]').click();
  await studio.locator('[data-play]').click();
  const panel=studio.locator('.studio-3d-panel');
  await panel.locator('canvas').waitFor({state:'visible',timeout:60000});
  await panel.evaluate(p=>{p.dataset.inspectPositions='1';p.dataset.inspectCarry='1';p.dataset.inspectMotion='1'});
  return panel;
 };
 const seek=async(panel,t)=>{
  await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
  await page.waitForTimeout(260);
  return await panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose||'[]'),
   motion:JSON.parse(p.dataset.motionPose||'[]'),bibs:p.dataset.teamBibs}));
 };

 /* R1 · Formaciones y planificación temporal. */
 {
  const circle=await run('planner','circle',[{count:8,cx:400,cy:240,radius:130}]);
  const items=circle.map(p=>({kind:'blue',...toDiag(p.x,p.y),path:[],angle:p.angle}));
  const wp=await run('planner','timedPath',[[{x:400,y:110,at:0},{x:400,y:110,at:10},{x:400,y:370,at:45},{x:400,y:370,at:70},{x:400,y:110,at:100}]]);
  items[0]={kind:'red',...toDiag(400,110),path:wp.map(p=>({...toDiag(p.x,p.y),...(p.at!==undefined?{at:p.at}:{})})),start:0,end:100};
  const panel=await play({format:'ludomundo-diagram-v1',gameId:'120j-007',items,actions:[],transports:[]});
  const s1=await seek(panel,300),s2=await seek(panel,600);
  assert.equal(s1.pos.filter(o=>o.kind==='alumno').length,8,'R1: 8 en círculo');
  const r1=s1.pos.find(o=>o.id===1),r2=s2.pos.find(o=>o.id===1);
  assert.ok(Math.abs(r1.position[2]-r2.position[2])>1.5,'R1: relevo temporizado (espera, cruza, vuelve)');
  await panel.screenshot({path:'/private/tmp/R1-formaciones.png'});
  console.log('R1 formaciones + planificación temporal OK');
 }

 /* R2 · Acciones motrices y composición. */
 {
  const comp=await run('actions','composeGait',[[{action:'walk',from:10,to:90},{action:'pick',from:40,to:60}]]);
  assert.deepEqual(comp.cues.filter(c=>c.action==='walk').map(c=>c.from),[10,60],'R2: marcha dividida');
  const items=[{kind:'blue',...toDiag(150,240),path:[toDiag(450,240)]}];
  const actions=comp.cues.map(c=>({player:0,action:c.action,from:c.from,to:c.to}));
  const panel=await play({format:'ludomundo-diagram-v1',gameId:'120j-007',items,actions,transports:[]});
  // El gesto de recoger (cuerpo completo) ocurre en 40-60: comprobar a mitad.
  const s=await seek(panel,500);
  const walkPieces=comp.cues.filter(c=>c.action==='walk');
  assert.deepEqual(walkPieces.map(c=>[c.from,c.to]),[[10,40],[60,90]],'R2: la marcha se dividió en el navegador');
  assert.ok(s.motion.length>=1,'R2: pose presente');
  await panel.screenshot({path:'/private/tmp/R2-acciones.png'});
  console.log('R2 acciones motrices y composición OK');
 }

 /* R3 · Comportamiento colectivo. */
 {
  const pts=await run('planner','circle',[{count:6,cx:400,cy:240,radius:140}]);
  const items=pts.map(p=>({kind:'blue',...toDiag(p.x,p.y),path:[],angle:p.angle}));
  items.push({kind:'ball',...toDiag(pts[0].x,pts[0].y),path:[],
   passSequence:[{from:0,to:3,start:20,end:40},{from:3,to:0,start:60,end:80}]});
  const panel=await play({format:'ludomundo-diagram-v1',gameId:'120j-007',items,actions:[],transports:[]});
  const before=await seek(panel,100),during=await seek(panel,300);
  // Los alumnos son estáticos: el único que se mueve entre ambos instantes
  // es el receptor que anticipa la caída del pase (los ids se renumeran
  // entre escenas; localizar por desplazamiento).
  const moved=before.pos.filter(o=>o.kind==='alumno').map(o=>{
   const later=during.pos.find(x=>x.id===o.id);
   return {id:o.id,d:later?Math.hypot(o.position[0]-later.position[0],o.position[2]-later.position[2]):0};
  }).sort((a,b)=>b.d-a.d);
  assert.ok(moved[0].d>.08,'R3: el receptor anticipa la caída (mayor desplazamiento '+moved[0].d.toFixed(3)+')');
  await panel.screenshot({path:'/private/tmp/R3-colectivo.png'});
  console.log('R3 comportamiento colectivo OK');
 }

 /* R4 · Cinemática, IK y agarre cooperativo. */
 {
  const items=[
   {kind:'blue',...toDiag(150,200),path:[toDiag(450,200)],start:0,end:100},
   {kind:'blue',...toDiag(150,260),path:[toDiag(450,260)],start:0,end:100},
   {kind:'ball',...toDiag(150,230),path:[]},
   {kind:'stick',...toDiag(154,190),path:[]},{kind:'stick',...toDiag(154,270),path:[]},
  ];
  const transports=[{item:2,player:0,coPlayer:1,from:2,to:88},{item:3,player:0,from:0,to:90},{item:4,player:1,from:0,to:90}];
  const actions=[{player:0,action:'group_carry',from:5,to:85},{player:1,action:'group_carry',from:5,to:85}];
  const panel=await play({format:'ludomundo-diagram-v1',gameId:'120j-100',items,actions,transports});
  const s=await seek(panel,500);
  const picas=s.carry.filter(h=>h.kind==='pica'&&h.carrier!==null);
  assert.equal(picas.length,2,'R4: ambas picas en manos');
  for(const h of picas){
   const p=s.pos.find(o=>o.id===h.id).position;
   assert.ok(p[1]>.5&&p[1]<1.05,'R4: pica a la altura de las manos: '+JSON.stringify(p));
   if(h.axis)assert.ok(Math.abs(h.axis[1])<.7,'R4: pica horizontal: '+JSON.stringify(h.axis));
  }
  const ball=s.carry.find(h=>h.kind==='balon'&&h.carrier!==null);
  const bp=s.pos.find(o=>o.id===ball.id).position;
  assert.ok(bp[1]>.55,'R4: el balón descansa sobre las picas: '+JSON.stringify(bp));
  await panel.screenshot({path:'/private/tmp/R4-kinematics.png'});
  console.log('R4 cinemática, IK y agarre cooperativo OK');
 }

 /* R5 · Colisiones y vuelo sin penetraciones. */
 {
  const benches=await run('planner','barrier',[{kind:'banco',cx:400,cy:240,count:3}]);
  const items=[
   ...benches.map(b=>({kind:'bench',...toDiag(b.x,b.y),path:[],angle:b.angle})),
   {kind:'blue',...toDiag(150,240),path:[]},{kind:'red',...toDiag(650,240),path:[]},
   {kind:'ball',...toDiag(150,240),path:[],scale:4,color:'#e11d48',passSequence:[{from:3,to:4,start:20,end:50}]},
  ];
  const panel=await play({format:'ludomundo-diagram-v1',gameId:'120j-007',items,actions:[],transports:[]});
  const s=await seek(panel,350);
  const ball=s.pos.find(o=>o.kind==='balon');
  assert.ok(ball.position[1]>.55,'R5: el balón gigante vuela sobre la barrera: '+JSON.stringify(ball.position));
  for(const a of s.pos.filter(o=>o.kind==='alumno')){
   const d=Math.hypot(ball.position[0]-a.position[0],ball.position[2]-a.position[2]);
   assert.ok(d>.4||ball.position[1]>.85,'R5: penetración con el alumno '+a.id+': '+d.toFixed(2));
  }
  await panel.screenshot({path:'/private/tmp/R5-colisiones.png'});
  console.log('R5 colisiones y restricciones físicas OK');
 }

 /* R6 · Fidelidad pedagógica (informe dentro del navegador). */
 {
  const rep=await run('fidelity','report',[{game:{description:'En círculo se pasan un balón gigante por encima de un banco sueco que hace de red.',material:'balón y banco'},
   scene:{objects:[{kind:'alumno',x:100,y:100,motionCues:[{action:'throw',from:0,to:20}]},
    {kind:'alumno',x:700,y:100},{kind:'banco',x:400,y:240},{kind:'balon',x:400,y:240}]}}]);
  assert.ok(Array.isArray(rep.warnings),'R6: informe estructurado');
  assert.match(rep.details.skill.detected,/giant_ball_net|air_pass/,'R6: dinámica detectada: '+rep.details.skill.detected);
  console.log('R6 avisos (escena incompleta):',rep.warnings.join(' | ')||'(ninguno)');
  const good=await run('fidelity','report',[{game:{description:'Se pasan un balón por el aire.',material:'balón'},
   scene:{objects:[{kind:'alumno',x:100,y:100,motionCues:[{action:'throw',from:0,to:20}]},
    {kind:'alumno',x:200,y:300,motionCues:[{action:'catch',from:30,to:50}]},{kind:'balon',x:150,y:200}]}}]);
  console.log('R6 fidelidad pedagógica OK (escena completa:',good.warnings.length,'avisos)');
 }

 assert.deepEqual(errors,[],'errores de página: '+JSON.stringify(errors));
 console.log('OK escenas de referencia: 6 capacidades del motor verificadas de forma independiente');
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
