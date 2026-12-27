/* Versatilidad del motor con cinco juegos reales de la biblioteca, sin
 * Gemini: El espejo (parejas que se imitan), El pañuelo (coger y volver),
 * Ruleta con balón gigante y aros (lanzamiento y vuelo), La Mudanza
 * (transporte cooperativo con picas) y Diez pases (secuencia de pases).
 * Cada dinámica pasa por la validación y decodificación reales del motor
 * (reviewStudioDiagram) y se reproduce en 3D con los personajes v0.8. */
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.route('**/*',r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
 await page.goto('http://127.0.0.1:8765/');
 await page.waitForFunction(()=>window.catalogReady&&window.reviewStudioDiagram);
 await page.locator('[data-view=studio]').click();
 const studio=page.locator('#studioView');
 await studio.waitFor({state:'visible'});
 // Fichas reales de la biblioteca del docente (la ruleta está en el NAS).
 await page.evaluate(()=>{
  games.push({id:'manual-ruleta-gigante',title:'Ruleta con balón gigante y aros',needsReview:false,updatedAt:'2026-12-27T00:00:00Z',
   description:'Aros grandes en el suelo y conos marcan el espacio; participantes junto a ellos lanzan o impulsan una pelota gigante rosa que se desplaza por el aire y rebota o rueda cerca de los aros.',
   material:'Pelota gigante ligera rosa, aros y conos',organization:'Participantes junto a aros repartidos'});
 });
 const play=async(proposal,gameId)=>{
  page.evaluate(()=>{window.__board=null});
  await page.evaluate(p=>{try{window.__board=window.reviewStudioDiagram(p)}catch(e){window.__err=e.message}},proposal);
  const err=await page.evaluate(()=>window.__err||null);
  assert.ok(!err,'La propuesta de '+gameId+' no superó la validación: '+err);
  const board=await page.evaluate(()=>window.__board);
  await studio.locator('[data-ai-apply]').click();
  await studio.locator('[data-play]').click();
  const panel=studio.locator('.studio-3d-panel');
  await panel.locator('canvas').waitFor({state:'visible',timeout:60000});
  await page.waitForFunction(()=>['v08-rigged','estilizado'].includes(document.querySelector('.studio-3d-panel')?.dataset.realisticEngine),null,{timeout:90000});
  assert.equal(await panel.getAttribute('data-realistic-engine'),'v08-rigged','Motor realista no disponible en '+gameId);
  await panel.evaluate(p=>{p.dataset.inspectPositions='1';p.dataset.inspectCarry='1';p.dataset.inspectMotion='1'});
  const seek=async t=>{
   await studio.locator('[data-time]').evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event('input',{bubbles:true}))},t);
   await page.waitForTimeout(260);
   return await panel.evaluate(p=>({pos:JSON.parse(p.dataset.positions),carry:JSON.parse(p.dataset.carryPose||'[]'),motion:JSON.parse(p.dataset.motionPose||'[]'),bibs:p.dataset.teamBibs}));
  };
  return {board,panel,seek};
 };
 // ── 1) El espejo: parejas enfrentadas, gestos espejados ──────────────────
 {
  const items=[{kind:'blue',x:200,y:80,path:[],angle:90},{kind:'red',x:260,y:80,path:[],angle:270},
               {kind:'blue',x:200,y:250,path:[],angle:90},{kind:'red',x:260,y:250,path:[],angle:270}];
  const a=(p,act,f,t)=>({player:p,action:act,from:f,to:t});
  const actions=[a(0,'reach_left',0,30),a(1,'reach_right',0,30),a(2,'arms',0,30),a(3,'arms',0,30),
                 a(0,'balance_right',31,60),a(1,'balance_left',31,60),a(2,'crouch',31,60),a(3,'crouch',31,60),
                 a(0,'jump',61,90),a(1,'jump',61,90),a(2,'reach_right',61,90),a(3,'reach_left',61,90)];
  const {seek,panel}=await play({format:'ludomundo-diagram-v1',gameId:'120j-007',items,actions,transports:[]},'El espejo');
  const snap=await seek(450);
  assert.equal(snap.pos.filter(o=>o.kind==='alumno').length,4);
  assert.equal(snap.bibs,'4','Los petos de equipo no se dibujan');
  const arms=snap.motion.map(m=>m.arms);
  assert.ok(arms.some(x=>Math.abs(x[0][0]-x[1][0])>.3)||arms.some(x=>Math.min(x[0][0],x[1][0])<-.4),'Sin gestos de brazos espejados: '+JSON.stringify(arms));
  await panel.screenshot({path:'/private/tmp/v5-espejo.png'});
  console.log('El espejo OK: 2 parejas, gestos espejados, petos');
 }
 // ── 2) El pañuelo: dos equipos numerados, correr, coger y volver ─────────
 {
  const blue=[{kind:'blue',x:150,y:100,path:[{x:300,y:172},{x:150,y:100}],start:15,end:85},
              {kind:'blue',x:150,y:140,path:[]},{kind:'blue',x:150,y:60,path:[]}];
  const red=[{kind:'red',x:450,y:244,path:[{x:300,y:172},{x:450,y:244}],start:15,end:85},
             {kind:'red',x:450,y:204,path:[]},{kind:'red',x:450,y:284,path:[]}];
  const scarf={kind:'scarf',x:300,y:172,path:[]};
  const a=(p,act,f,t)=>({player:p,action:act,from:f,to:t});
  const actions=[a(0,'run',16,44),a(0,'pick',46,56),a(0,'carry_run',57,85),
                 a(3,'run',18,46),a(3,'idle',50,85)];
  const transports=[{item:6,player:0,from:50,to:85}];
  const {seek,panel}=await play({format:'ludomundo-diagram-v1',gameId:'120j-028',items:[...blue,...red,scarf],actions,transports},'El pañuelo');
  const mid=await seek(700);
  const scarfCarried=mid.carry.find(h=>h.kind==='panuelo');
  assert.ok(scarfCarried&&scarfCarried.carrier!==null,'El pañuelo no viaja con quien lo coge: '+JSON.stringify(mid.carry));
  const back=mid.pos.find(o=>o.kind==='alumno'&&o.position[2]<0&&Math.abs(o.position[0])<4);
  assert.ok(back,'Quien coge el pañuelo no vuelve hacia su equipo');
  assert.equal(mid.bibs,'6','Petos');
  await panel.screenshot({path:'/private/tmp/v5-panuelo.png'});
  console.log('El pañuelo OK: carrera, recogida y vuelta con el pañuelo');
 }
 // ── 3) Ruleta con balón gigante: aros en el suelo y lanzamiento ──────────
 {
  const pupils=[{kind:'blue',x:150,y:100,path:[]},{kind:'blue',x:150,y:250,path:[]},
                {kind:'red',x:430,y:100,path:[]},{kind:'red',x:430,y:250,path:[]},
                {kind:'blue',x:290,y:60,path:[]},{kind:'red',x:310,y:290,path:[]}];
  const hoops=[{kind:'hoop',x:250,y:170,path:[]},{kind:'hoop',x:350,y:170,path:[]},{kind:'hoop',x:300,y:230,path:[]}];
  const cones=[{kind:'cone',x:200,y:130,path:[]},{kind:'cone',x:400,y:220,path:[]}];
  const giant={kind:'ball',x:150,y:100,path:[{x:350,y:180}],start:30,end:60,passLink:{from:0,to:3},scale:2.6,color:'#f472b6'};
  const a=(p,act,f,t)=>({player:p,action:act,from:f,to:t});
  const actions=[a(0,'throw',28,42),a(3,'catch',48,62)];
  const {seek,panel}=await play({format:'ludomundo-diagram-v1',gameId:'manual-ruleta-gigante',items:[...pupils,...hoops,...cones,giant],actions,transports:[]},'Ruleta con balón gigante');
  const flight=await seek(450);
  const ball=flight.pos.find(o=>o.kind==='balon');
  assert.ok(ball,'El balón gigante no está en la escena');
  assert.ok(ball.position[1]>.4,'El balón gigante no vuela: '+JSON.stringify(ball.position));
  const floorHoop=flight.pos.find(o=>o.kind==='aro');
  assert.ok(Math.abs(floorHoop.position[1]-.07)<.08,'Los aros del suelo no están tumbados');
  await panel.screenshot({path:'/private/tmp/v5-ruleta.png'});
  console.log('Ruleta con balón gigante OK: vuelo, aros tumbados y balón gigante');
 }
 // ── 4) La Mudanza: pareja transporta el balón con dos picas ──────────────
 {
  const pairB=[{kind:'blue',x:150,y:100,path:[{x:430,y:100}],start:15,end:80},
               {kind:'blue',x:150,y:130,path:[{x:430,y:130}],start:15,end:80}];
  const pairR=[{kind:'red',x:150,y:230,path:[{x:430,y:230}],start:15,end:80},
               {kind:'red',x:150,y:260,path:[{x:430,y:260}],start:15,end:80}];
  const aros=[{kind:'hoop',x:120,y:115,path:[]},{kind:'hoop',x:470,y:115,path:[]},{kind:'hoop',x:120,y:245,path:[]},{kind:'hoop',x:470,y:245,path:[]}];
  const balones=[{kind:'ball',x:150,y:115,path:[]},{kind:'ball',x:150,y:245,path:[]}];
  const picas=[{kind:'stick',x:154,y:104,path:[]},{kind:'stick',x:154,y:126,path:[]},
               {kind:'stick',x:154,y:234,path:[]},{kind:'stick',x:154,y:256,path:[]}];
  const a=(p,act,f,t)=>({player:p,action:act,from:f,to:t});
  const actions=[a(0,'group_carry',20,75),a(1,'group_carry',20,75),a(2,'group_carry',20,75),a(3,'group_carry',20,75)];
  // items: 0-3 alumnos, 4-7 aros, 8-9 balones, 10-13 picas.
  const transports=[{item:8,player:0,coPlayer:1,from:2,to:78},{item:9,player:2,coPlayer:3,from:2,to:78},
                    {item:10,player:0,from:0,to:80},{item:11,player:1,from:0,to:80},
                    {item:12,player:2,from:0,to:80},{item:13,player:3,from:0,to:80}];
  const {seek,panel}=await play({format:'ludomundo-diagram-v1',gameId:'120j-100',items:[...pairB,...pairR,...aros,...balones,...picas],actions,transports},'La Mudanza');
  const mid=await seek(500);
  const ballsCarried=mid.carry.filter(h=>h.kind==='balon'&&h.carrier!==null);
  assert.equal(ballsCarried.length,2,'Los balones no viajan entre las parejas');
  assert.equal(mid.carry.filter(h=>h.kind==='pica'&&h.carrier!==null).length,4,'Las picas no viajan con la pareja');
  assert.equal(mid.bibs,'4','Petos');
  await panel.screenshot({path:'/private/tmp/v5-mudanza.png'});
  console.log('La Mudanza OK: transporte cooperativo de balones con picas');
 }
 // ── 5) Diez pases: secuencia encadenada de pases a la altura del pecho ───
 {
  const team=[{kind:'blue',x:200,y:80,path:[]},{kind:'blue',x:330,y:60,path:[]},{kind:'blue',x:450,y:90,path:[]},
              {kind:'blue',x:520,y:170,path:[]},{kind:'blue',x:430,y:250,path:[]},{kind:'blue',x:280,y:270,path:[]}];
  const rivals=[{kind:'red',x:360,y:170,path:[]},{kind:'red',x:200,y:170,path:[]},{kind:'red',x:490,y:255,path:[]}];
  const ball={kind:'ball',x:200,y:80,path:[],passSequence:[
    {from:0,to:2,start:10,end:20},{from:2,to:4,start:25,end:35},{from:4,to:1,start:40,end:50},{from:1,to:5,start:55,end:65}]};
  const {seek,panel}=await play({format:'ludomundo-diagram-v1',gameId:'120j-025',items:[...team,...rivals,ball],actions:[],transports:[]},'Diez pases');
  const chest=await seek(300);
  const flying=chest.pos.find(o=>o.kind==='balon');
  assert.ok(flying&&flying.position[1]>.3&&flying.position[1]<1.4,'El balón no pasa a la altura del pecho: '+JSON.stringify(flying&&flying.position));
  const later=await seek(600);
  const again=later.pos.find(o=>o.kind==='balon');
  assert.ok(Math.abs(again.position[0]-flying.position[0])>1,'La secuencia de pases no avanza');
  await panel.screenshot({path:'/private/tmp/v5-diezpases.png'});
  console.log('Diez pases OK: secuencia encadenada de pases a la altura del pecho');
 }
 assert.deepEqual(errors,[]);
 console.log('OK versatilidad: cinco juegos reales reproducidos con el motor v0.8 sin Gemini');
})().catch(e=>{console.error(e);process.exit(1)});
