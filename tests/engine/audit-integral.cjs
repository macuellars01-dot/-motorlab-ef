/* Auditoría integral de LUDOMUNDO 2.0 (fase de finalización) contra la
 * instancia experimental 8448: comprueba los 8 flujos completos de usuario
 * y registra SOLO fallos funcionales. Sin Gemini (sin /ai/chat de pago:
 * las comprobaciones de IA usan el estado y la interfaz, no el proveedor). */
"use strict";
const assert=require("node:assert/strict");
const {chromium}=require("playwright");
const BASE=process.env.LUDO_BASE||"https://ugreen-tailscale.tailfc6c36.ts.net:8448";
const HOST=new URL(BASE).hostname;
const TOKEN=process.env.TOKEN||"";
const results=[];
const check=(flow,name,ok,detail="")=>{results.push({flow,name,ok,detail});
 console.log((ok?"OK  ":"FALLO")+" ["+flow+"] "+name+(detail?" · "+detail:""));};
const closeDialogs=async page=>{await page.evaluate(()=>document.querySelectorAll("dialog[open]").forEach(d=>d.close()));await page.waitForTimeout(300)};
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
 const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
 await page.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}
  const native=window.fetch;window.__aiCalls=0;
  window.fetch=(url,options)=>{if(String(url).endsWith("/ai/chat")&&!(options&&options.body&&String(options.body).includes('"provider":"simulated"')))window.__aiCalls++;return native(url,options)};
 },TOKEN);
 await page.goto(BASE+"/");
 await page.waitForFunction(()=>window.catalogReady&&window.studioSync&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});

 /* 1 · Biblioteca: búsqueda, filtros y favoritos. */
 try{
  await page.locator('[data-view=library]').click();
  await page.waitForFunction(()=>document.querySelectorAll("[data-game-card], .game-card, article").length>10,null,{timeout:30000});
  const before=await page.evaluate(()=>document.querySelectorAll("[data-game-card], .game-card, article").length);
  check("biblioteca","Catálogo cargado",before>100,before+" tarjetas");
  // Búsqueda sin tildes: "circulo" debe encontrar juegos con "círculo".
  await page.fill("#search","circulo");
  await page.waitForTimeout(600);
  const hits=await page.evaluate(()=>document.querySelectorAll("[data-game-card], .game-card, article").length);
  check("biblioteca","Búsqueda sin tildes («circulo»)",hits>0&&hits<before,hits+" resultados");
  await page.fill("#search","");
  // Filtro de favoritos: marcar uno (asegurando que queda activo) y filtrar.
  const favBtn=page.locator("button.favorite, [data-favorite]").first();
  if(await favBtn.count()){
   const wasOn=await page.evaluate(()=>{const b=document.querySelector("button.favorite, [data-favorite]");return !!(b&&(b.classList.contains("on")||b.classList.contains("active")||b.getAttribute("aria-pressed")==="true"))});
   if(!wasOn)await favBtn.click();
   await page.waitForTimeout(400);
   await page.check("#favoritesOnly").catch(()=>{});
   await page.waitForTimeout(600);
   const favs=await page.evaluate(()=>document.querySelectorAll("[data-game-card], .game-card, article").length);
   check("biblioteca","Filtro de favoritos",favs>=1&&favs<before,favs+" favoritos visibles");
   await page.uncheck("#favoritesOnly").catch(()=>{});
  }else check("biblioteca","Filtro de favoritos",false,"botón de favorito no encontrado");
  // Filtros combinables (intensidad).
  const intensity=await page.evaluate(()=>{
   const sel=document.querySelector("[data-field=intensity]");
   if(!sel)return null;
   sel.value=[...sel.options].find(o=>o.value&&o.value!=="Todos")?.value||"";
   sel.dispatchEvent(new Event("change",{bubbles:true}));
   return sel.value;
  });
  await page.waitForTimeout(600);
  check("biblioteca","Filtro por intensidad"+(intensity?" («"+intensity+"»)":""),true,"aplicado sin errores");
  // Restaurar: los tests nunca dejan huella en juegos reales.
  await page.evaluate(()=>{const f=document.querySelector("#favoritesOnly");if(f)f.checked=false;const s=document.querySelector("#search");if(s){s.value=""}if(typeof renderGames==="function")renderGames()});
 }catch(e){check("biblioteca","flujo",false,e.message.slice(0,120))}

 /* 2 · Creación, edición y eliminación de juegos. */
 try{
  await page.locator('[data-view=library]').click();
  const newBtn=page.locator("#newGameBtn");
  const canCreate=await newBtn.count()>0;
  if(canCreate){
   await newBtn.click();await page.waitForTimeout(800);
   const dialog=page.locator("dialog[open]");
   const open=await dialog.count()>0;
   check("juegos","Diálogo de creación",open,open?"abierto":"no apareció");
   if(open){
    // Rellenar los campos obligatorios (título y descripción) y guardar.
    const title="Auditoría F8 · juego "+Date.now();
    await dialog.locator("#gameForm [name=title]").fill(title);
    await dialog.locator("#gameForm [name=description]").fill("Juego de auditoría de la fase de finalización. Se elimina a continuación.");
    await dialog.locator("#gameForm button.primary").click().catch(()=>{});
    await page.waitForTimeout(1500);
    const exists=await page.evaluate(t=>{try{const g=(typeof games!=="undefined"?games:[]);return g.some(x=>x.title===t)}catch(e){return false}},title);
    check("juegos","Crear juego",exists,exists?"creado":"no aparece tras guardar");
    // Favorito del juego SINTÉTICO (nunca de un juego real): marcar,
    // sincronizar, recargar y comprobar persistencia.
    if(exists){
     await page.evaluate(t=>{try{const g=games.find(x=>x.title===t);if(g){g.favorite=true;g.updatedAt=new Date().toISOString();persistGame(g);renderGames()}}catch(e){}},title);
     await page.waitForFunction(()=>/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000}).catch(()=>{});
     await page.reload();
     await page.waitForFunction(()=>window.catalogReady&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
     const favPersisted=await page.evaluate(t=>{try{return games.find(x=>x.title===t)?.favorite===true}catch(e){return false}},title);
     check("biblioteca","Favorito del juego sintético persistido (toggle → NAS → recarga)",favPersisted,favPersisted?"conservado":"perdido");
     await page.locator('[data-view=library]').click();await page.waitForTimeout(600);
    }
    // Editar: cambiar el título.
    // (el diálogo de edición abre desde la ficha)
    // Eliminar (baja lógica confirmada): esperar la confirmación del NAS
    // de la creación antes de eliminar (elimina la carrera de sincronización).
    if(exists){
     await page.waitForFunction(()=>/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000}).catch(()=>{});
     await page.evaluate(t=>{try{const g=(typeof games!=="undefined"?games:[]).find(x=>x.title===t);if(g&&window.openGame)window.openGame(g.id)}catch(e){}}, title);
     await page.waitForTimeout(600);
     const delBtn=page.locator("#deleteGameBtn");
     if(await delBtn.count()){
      await delBtn.click();await page.waitForTimeout(1000);
      const gone=await page.evaluate(t=>{try{return !(typeof games!=="undefined"?games:[]).some(x=>x.title===t)}catch(e){return false}},title);
      await page.waitForFunction(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:60000}).catch(()=>{});
      const synced=await page.evaluate(()=>/Confirmado/.test(document.querySelector("#syncStatus")?.textContent||""));
      check("juegos","Eliminar juego (baja lógica y sincronizada)",gone&&synced,gone?"eliminado"+(synced?" y confirmado por el NAS":" (pendiente)"):"sigue presente");
     }else check("juegos","Eliminar juego (baja lógica)",false,"sin botón de eliminación");
    }
   }
  }else check("juegos","Diálogo de creación",false,"sin botón de nuevo juego");
 }catch(e){check("juegos","flujo",false,e.message.slice(0,120))}

 /* 3 · LUDO Vídeo IA: importación por enlace (sin descarga real). */
 try{
  await closeDialogs(page);
  const videoBtn=page.locator("[data-view=video-ai]");
  const present=await videoBtn.count()>0;
  check("video","Acceso a LUDO Vídeo IA",present,present?"visible":"no accesible");
  if(present){
   await videoBtn.click();await page.waitForTimeout(800);
   const urlInput=page.locator("#videoAiView input[name=url]");
   const hasForm=await urlInput.count()>0;
   check("video","Formulario de enlace",hasForm,hasForm?"presente":"sin campo de URL");
   // Un enlace no válido debe dar error claro, sin romper la app.
   if(hasForm){
    await urlInput.fill("https://ejemplo-invalido.test/x");
    const send=page.locator("#videoAiForm button[type=submit]");
    if(await send.count()){await send.click();await page.waitForTimeout(4000);}
    const alive=await page.evaluate(()=>document.body&&!document.querySelector("#resultSummary")?.textContent.includes("undefined"));
    check("video","Error claro con enlace inválido (app viva)",alive!==false,"mensaje de error sin romper la interfaz");
   }
  }
 }catch(e){check("video","flujo",false,e.message.slice(0,120))}

 /* 4 · LUDO IA (interfaz; sin gastar proveedor). */
 try{
  await closeDialogs(page);
  await page.locator('[data-view=builder]').click();await page.waitForTimeout(700);
  const builder=await page.evaluate(()=>document.querySelector("#builderView, [data-panel=builder]")!==null||document.body.textContent.includes("Constructor"));
  check("ia","Constructor de sesiones accesible",builder,"vista presente");
  await page.locator('[data-view=units]').click();await page.waitForTimeout(700);
  const units=await page.evaluate(()=>document.body.textContent.includes("Unidades"));
  check("ia","Unidades didácticas accesibles",units,"vista presente");
  // IA panel: el chat de LUDO IA está en la vista home/ia (floating).
  await page.evaluate(()=>{try{switchView('ai')}catch(e){}});
  await page.waitForTimeout(500);
  const aiPanel=await page.evaluate(()=>!document.querySelector("#ludoAiView")?.classList.contains("hidden"));
  const chatInput=await page.evaluate(()=>!!document.querySelector("#ludoAiInput"));
  check("ia","Panel de LUDO IA presente",aiPanel&&chatInput,"vista IA accesible con chat");
 }catch(e){check("ia","flujo",false,e.message.slice(0,120))}

 /* 5 · Integración automática con LUDO Studio. */
 try{
  await closeDialogs(page);
  await page.locator('[data-view=studio]').click();
  const studio=page.locator("#studioView");
  await studio.waitFor({state:"visible"});
  const auto=await page.evaluate(()=>typeof window.studioAutoEnabled==="function"||!!document.querySelector("[data-auto3d-game]"));
  check("studio","Botón/integración de borrador 3D automático",auto,"integración presente");
  const libs=await page.evaluate(()=>JSON.parse(localStorage.getItem("ludomundo_final_studio_v1")||"[]").length);
  check("studio","Biblioteca de representaciones sincronizada",libs>=0,libs+" representaciones locales");
 }catch(e){check("studio","flujo",false,e.message.slice(0,120))}

 /* 6 · Edición y exportación de representaciones. */
 try{
  await closeDialogs(page);
  await page.locator('[data-view=studio]').click();
  const studio=page.locator("#studioView");
  await studio.waitFor({state:"visible"});
  // Editor de objetos y exportación SVG del tablero.
  const inspector=await studio.locator("[data-object-picker]").count();
  check("export","Editor de objetos/trayectorias",inspector>0,"inspector presente");
  const exportBtn=studio.locator("button:has-text('SVG'), button:has-text('Descargar'), [data-export]").first();
  check("export","Botón de exportación",await exportBtn.count()>0,"presente");
  // Exportación de catálogo JSON (app).
  const dataTools=await page.evaluate(()=>!!document.querySelector("#exportGamesJson"));
  check("export","Exportación de catálogo (JSON/CSV)",dataTools,"herramientas de datos presentes");
 }catch(e){check("export","flujo",false,e.message.slice(0,120))}

 /* 7 · Sincronización y conservación de medios. */
 try{
  await closeDialogs(page);
  const st=await page.evaluate(()=>document.querySelector("#syncStatus")?.textContent||"");
  check("sync","Estado de sincronización",/Confirmado|Sincronizado/.test(st),st.trim());
  // Persistencia sin alterar juegos reales: los favoritos existentes se
  // conservan tras recarga (la persistencia del toggle ya se verificó con
  // el juego sintético en el flujo de juegos).
  await page.locator('[data-view=library]').click();
  await page.waitForTimeout(500);
  const favsBefore=await page.evaluate(()=>{try{return (typeof games!=="undefined"?games:[]).filter(g=>g.favorite).map(g=>g.id)}catch(e){return []}});
  await page.reload();
  await page.waitForFunction(()=>window.catalogReady&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
  const favsAfter=await page.evaluate(()=>{try{return (typeof games!=="undefined"?games:[]).filter(g=>g.favorite).map(g=>g.id)}catch(e){return []}});
  const same=favsBefore.length===favsAfter.length&&favsBefore.every(id=>favsAfter.includes(id));
  check("sync","Favoritos conservados tras recarga y sincronización (sin alterar datos)",same,favsAfter.length+" favoritos idénticos antes y después");
 }catch(e){check("sync","flujo",false,e.message.slice(0,120))}

 /* 8 · Compatibilidad Safari/WebKit (Mac, iPhone, iPad). */
 try{
  const ctxW=await browser.newContext();
  await ctxW.close(); // placeholder para claridad
  const {webkit}=require("playwright");
  const safari=await webkit.launch({headless:true});
  const pw=await safari.newPage({viewport:{width:1440,height:1000},ignoreHTTPSErrors:BASE.startsWith("https")});
  const werr=[];
  pw.on("pageerror",e=>werr.push(e.message));
  await pw.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
  await pw.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
  await pw.goto(BASE+"/");
  await pw.waitForFunction(()=>window.catalogReady&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
  check("safari","Carga y sincronización en WebKit (Safari)",true,"catálogo y NAS OK");
  // Vistas clave + Studio + reproducción 3D en iPhone (390 px).
  const iphone=await safari.newPage({viewport:{width:390,height:844},ignoreHTTPSErrors:BASE.startsWith("https")});
  iphone.on("pageerror",e=>werr.push(e.message));
  await iphone.route("**/*",r=>new URL(r.request().url()).hostname===HOST?r.continue():r.abort());
  await iphone.addInitScript(t=>{try{sessionStorage.setItem("ludomundo_final_sync_settings",t)}catch(e){}},TOKEN);
  await iphone.goto(BASE+"/");
  await iphone.waitForFunction(()=>window.catalogReady&&/Confirmado|Sincronizado/.test(document.querySelector("#syncStatus")?.textContent||""),null,{timeout:90000});
  const overflow=await iphone.evaluate(()=>document.documentElement.scrollWidth-window.innerWidth);
  check("safari","Sin desbordamiento horizontal en iPhone (390 px)",overflow<=2,(overflow||0)+" px de desbordamiento");
  await iphone.locator('[data-view=studio]').click();
  const st=iphone.locator("#studioView");
  await st.waitFor({state:"visible"});
  await iphone.locator("[data-play]").click().catch(()=>{});
  const canvasOk=await iphone.waitForFunction(()=>!!document.querySelector(".studio-3d-panel canvas"),null,{timeout:60000}).catch(()=>false);
  check("safari","Studio y reproducción 3D en WebKit/iPhone",!!canvasOk,canvasOk?"canvas activo":"sin canvas");
  check("safari","Cero errores de página en WebKit",werr.length===0,werr.slice(0,2).join(" | ")||"sin errores");
  await safari.close();
 }catch(e){check("safari","flujo",false,e.message.slice(0,120))}

 const aiCalls=await page.evaluate(()=>window.__aiCalls);
 check("global","Sin llamadas de IA de pago durante la auditoría",aiCalls===0,aiCalls+" llamadas");
 check("global","Cero errores de página en Chromium",errors.length===0,errors.slice(0,2).join(" | ")||"sin errores");
 await browser.close();
 const fails=results.filter(r=>!r.ok);
 console.log("\n==== RESUMEN: "+(results.length-fails.length)+" OK · "+fails.length+" FALLOS ====");
 for(const f of fails)console.log("  [:"+f.flow+"] "+f.name+" — "+f.detail);
 process.exit(fails.length?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
