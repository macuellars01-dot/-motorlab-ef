/* Validación VISUAL de la secuencia completa del flujo corregido (juego real
 * del docente): carrera circular real a radio constante, parada en la estación
 * propia, recogida del balón del aro, orientación y lanzamiento, material en
 * reposo hasta su recogida, impacto con reacción del objetivo, persistencia
 * de las pelotas y encadenamiento de la carrera. Sin Gemini. */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
const GAME="video-1cf33ee9ab8010704d1715325d0ebfbaea735173594e20cfd1276b2a1e421d86";
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}
  try{localStorage.setItem("ludomundo_final_studio_auto",JSON.stringify({enabled:true,students:10}))}catch(e){}
  const native=window.fetch;window.__gemini=0;
  window.fetch=(url,options)=>{if(String(url).endsWith("/ai/chat")&&String(options?.body||"").includes('"provider":"gemini"'))window.__gemini++;return native(url,options)};
 },TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});

 /* Regenerar la representación: la generación anterior del motor queda
  * obsoleta (motorStamp) y se regenera sin tocar la ficha. */
 {
  const regen=await page.evaluate(async id=>{try{const r=await window.studioAutoGenerate(id);return {ok:true,msg:r.message}}catch(e){return {ok:false,err:e.message}}},GAME);
  assert.ok(regen.ok,"regeneración fallida: "+regen.err);
  console.log("regenerada:",regen.msg);
  await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
 }
 // Abrir la representación nueva y reproducir.
 await page.locator("[data-view=studio]").click();
 const studio=page.locator("#studioView");
 await studio.waitFor({state:"visible"});
 await studio.locator("[data-find]").fill("3D automática");
 await page.waitForTimeout(400);
 const row=studio.locator("[data-list] .studio-recent-item",{hasText:"Circuito de relevos"}).first();
 await row.locator("button",{hasText:"Abrir"}).click();
 await page.waitForTimeout(800);
 await studio.locator("[data-play]").click();
 const panel=studio.locator(".studio-3d-panel");
 await panel.locator("canvas").waitFor({state:"visible",timeout:60000});
 await panel.evaluate(p=>{p.dataset.inspectPositions="1";p.dataset.inspectCarry="1"});
 const seek=async t=>{
  await studio.locator("[data-time]").evaluate((el,v)=>{el.value=String(v);el.dispatchEvent(new Event("input",{bubbles:true}))},t);
  await page.waitForTimeout(350);
  return panel.evaluate(p=>JSON.parse(p.dataset.positions));
 };
 const pupilsAt=snap=>snap.filter(o=>o.kind==="alumno");
 const ballsAt=snap=>snap.filter(o=>o.kind==="balon");
 const conoAt=snap=>snap.find(o=>o.kind==="cono");

 /* V1 · Trayectoria circular real: radio constante, sin cortar el centro. */
 {
  const radii=[];
  for(const t of [100,250,400]){
   const s=await seek(t);
   for(const p of pupilsAt(s)){
    const r=Math.hypot(p.position[0],p.position[2]);
    radii.push(r);
   }
  }
  const min=Math.min(...radii),max=Math.max(...radii);
  // Radio de carrera en mundo ≈ 5,1 m; el aro está a ≈ 4,2 m: la carrera
  // NUNCA debe acercarse al centro (todos los radios > radio de aros).
  assert.ok(min>4.0,"V1: alguien corta hacia el centro (radio mínimo "+min.toFixed(2)+" m)");
  assert.ok(max-min<1.2,"V1: radio de carrera no constante (dispersión "+(max-min).toFixed(2)+" m)");
  console.log("V1 carrera circular: radio entre "+min.toFixed(2)+" y "+max.toFixed(2)+" m, nunca hacia el centro ✓");
 }

 /* V2 · El material permanece en su aro hasta que lo recogen. */
 {
  const s=await seek(300); // durante la carrera, antes de la recogida (53%)
  const aros=pageRecords=>pageRecords; // no usado
  // Los balones deben seguir EN su aro (posición del registro) mientras
  // corren: distancia balón→centro ≈ radio de los aros (~4,2 m).
  const balls=ballsAt(s);
  const rest=balls.map(b=>Math.hypot(b.position[0],b.position[2]));
  assert.ok(rest.every(r=>r>3.5&&r<5.0),"V2: algún balón no está en su aro durante la carrera: "+rest.map(r=>r.toFixed(2)).join(","));
  // Y NO siguen al corredor: comparar con la posición de los aros del registro.
  const rec=await page.evaluate(g=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.id==="auto3d-"+g),GAME);
  // Conversión pizarra→mundo del motor: x_w=(x-400)*f, z_w=-(y-240)*f, f=0,0246.
  const toW=board=>({x:(board.x-400)*.0246,z:-(board.y-240)*.0246});
  const aroPos=rec.objects.filter(o=>o.kind==="aro").map(toW);
  let moved=0;
  for(const b of balls){
   const near=aroPos.some(a=>Math.hypot(b.position[0]-a.x,b.position[2]-a.z)<1.2);
   if(!near)moved++;
  }
  assert.equal(moved,0,"V2: "+moved+" balones se movieron de su aro antes de la recogida");
  console.log("V2 material en reposo: los "+balls.length+" balones en sus aros durante la carrera ✓");
 }

 /* V3 · Secuencia: parada en la propia estación, recogida y lanzamiento. */
 {
  const s=await seek(570); // durante la recogida (53–61%)
  const rec=await page.evaluate(g=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").find(r=>r.id==="auto3d-"+g),GAME);
  const toW=board=>({x:(board.x-400)*.0246,z:-(board.y-240)*.0246});
  // Cada alumno debe estar junto a UN aro (el suyo) en la recogida.
  let near=0;
  for(const p of pupilsAt(s)){
   const d=rec.objects.filter(o=>o.kind==="aro").map(a=>{const w=toW(a);return Math.hypot(p.position[0]-w.x,p.position[2]-w.z);});
   if(Math.min(...d)<1.6)near++;
  }
  assert.ok(near>=8,"V3: solo "+near+"/10 alumnos junto a un aro en la recogida");
  console.log("V3 secuencia: "+near+"/10 alumnos junto a su aro en la recogida ✓");
  // Lanzamiento: balones en vuelo hacia el centro (68%).
  const fly=await seek(700);
  const inFlight=ballsAt(fly).filter(b=>Math.hypot(b.position[0],b.position[2])<3.5);
  assert.ok(inFlight.length>=5,"V3: pocos balones en vuelo hacia el centro: "+inFlight.length);
  console.log("V3 lanzamiento: "+inFlight.length+" balones volando hacia el objetivo ✓");
  await panel.screenshot({path:"/private/tmp/h2-vuelo.png"});
 }

 /* V4 · Impacto: el objetivo derribable cae; persistencia de las pelotas. */
 {
  const before=await seek(810); // justo antes del final del vuelo (82%)
  const conoBefore=conoAt(before);
  assert.ok(Math.abs(conoBefore.rot[0])<.2,"V4: el cono ya estaba caído antes del impacto");
  const after=await seek(900);
  const conoAfter=conoAt(after);
  assert.ok(conoAfter.rot[0]>.9,"V4: el cono NO ha caído tras el impacto (rot.x="+conoAfter.rot[0]+")");
  console.log("V4 impacto: cono derribado (rot.x="+conoAfter.rot[0].toFixed(2)+" rad) en la dirección del vuelo ✓");
  // Las pelotas persisten cerca del objetivo, en el suelo, sin apilarse.
  const balls=ballsAt(after);
  assert.equal(balls.length,10,"V4: pelotas desaparecidas ("+balls.length+"/10)");
  const d=balls.map(b=>Math.hypot(b.position[0]-conoAfter.position[0],b.position[2]-conoAfter.position[2]));
  assert.ok(d.every(x=>x<2.5),"V4: alguna pelota lejos del objetivo: "+d.map(x=>x.toFixed(1)).join(","));
  assert.ok(d.some(x=>x>.3),"V4: pelotas apiladas en el punto exacto (sin dispersión)");
  const ys=balls.map(b=>b.position[1]);
  assert.ok(ys.every(y=>y<.25),"V4: pelotas no descansan en el suelo: "+ys.join(","));
  // Persistencia real: siguen ahí al final.
  const end=await seek(980);
  assert.equal(ballsAt(end).length,10,"V4: pelotas desaparecidas al final");
  const moved=ballsAt(end).filter((b,i)=>Math.hypot(b.position[0]-balls[i].position[0],b.position[2]-balls[i].position[2])>.05);
  assert.equal(moved.length,0,"V4: las pelotas se mueven tras el impacto");
  console.log("V4 persistencia: 10 pelotas dispersas alrededor del cono, en el suelo y sin moverse ✓");
  await panel.screenshot({path:"/private/tmp/h2-impacto.png"});
 }

 /* V5 · Encadenamiento: tras lanzar, la carrera continúa. */
 {
  const a=await seek(850),b=await seek(970);
  let moved=0;
  for(let i=0;i<10;i++){
   const pa=a.find(o=>o.kind==="alumno"&&o.id===i+21)||a.find(o=>o.kind==="alumno");
  }
  const pa=pupilsAt(a),pb=pupilsAt(b);
  for(let i=0;i<Math.min(pa.length,pb.length);i++){
   if(Math.hypot(pa[i].position[0]-pb[i].position[0],pa[i].position[2]-pb[i].position[2])>.15)moved++;
  }
  assert.ok(moved>=5,"V5: la carrera no continúa tras el lanzamiento ("+moved+" alumnos en movimiento)");
  console.log("V5 encadenamiento: "+moved+" alumnos siguen corriendo tras lanzar ✓");
  await panel.screenshot({path:"/private/tmp/h2-continua.png"});
 }
 // Carrera inicial y parada para la comparación visual del docente.
 await seek(250);await panel.screenshot({path:"/private/tmp/h2-carrera.png"});
 await seek(570);await panel.screenshot({path:"/private/tmp/h2-recogida.png"});

 const gemini=await page.evaluate(()=>window.__gemini);
 assert.equal(gemini,0,"Gemini consumido");
 assert.deepEqual(errors,[],"errores de página: "+JSON.stringify(errors));
 console.log("OK validación visual completa de la secuencia, sin Gemini");
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
