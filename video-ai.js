/* LUDO Vídeo IA: one reviewed import, one atomic server commit. */
(function(){
 const root=document.createElement('section');root.id='videoAiView';root.className='view hidden';
 root.innerHTML='<h2>LUDO Vídeo IA</h2><p>Analiza un vídeo y crea una ficha y una representación editable. Una revisión antes de guardar en el NAS.</p><form id="videoAiForm"><fieldset class="form-grid"><legend>Vídeo de origen</legend><label>Origen<select name="kind"><option value="youtube">YouTube / Shorts (enlace)</option><option value="social">Facebook / Instagram / TikTok</option><option value="file">MP4 propio o autorizado (hasta 8 MiB)</option><option value="commons">MP4 autorizado de Wikimedia Commons</option></select></label><label>Alumnado para la representación<input name="students" type="number" min="1" max="60" value="24" required></label><label class="full" data-url>Enlace del vídeo<input name="url" type="url" maxlength="2000" placeholder="Pega un enlace de YouTube, Facebook, Instagram o TikTok"></label><label data-time>Inicio del fragmento (segundos)<input name="start" type="number" min="0" value="0"></label><label data-time>Fin del fragmento (segundos)<input name="end" type="number" min="1" value="60"></label><label class="full" data-file hidden>Copia MP4 autorizada<input name="file" type="file" accept="video/mp4,.mp4"></label><label class="full" data-source hidden>Página de autoría de Wikimedia Commons<input name="sourcePage" type="url"></label><p class="full" data-metadata role="status" hidden></p><label class="full" data-attribution hidden>Autoría, licencia o permiso <small>Se completa si la fuente facilita los datos. Puedes corregirlos.</small><textarea name="attribution" maxlength="2000" rows="2" placeholder="Opcional para redes sociales si no se facilita la autoría"></textarea></label><label class="full" data-rights hidden><input name="authorized" type="checkbox"> Dispongo de permiso para obtener el vídeo (también automáticamente si pego un enlace), almacenarlo y usarlo en esta biblioteca.</label><label class="full"><input name="consent" type="checkbox" required> Autorizo enviar el vídeo a Gemini para analizarlo. No incluyo material privado de menores sin autorización.</label><p class="full" data-info>Los enlaces de YouTube se conservan y reproducen en la ficha; no se descargan. Analizamos un fragmento de hasta 180 segundos.</p><button class="primary" type="submit">Analizar vídeo y crear juego</button></fieldset></form><p data-video-status role="status" aria-live="polite"></p>';
 document.querySelector('#unitsView').after(root);
 const tab=document.createElement('button');tab.className='tab';tab.dataset.view='video-ai';tab.textContent='LUDO Vídeo IA';document.querySelector('.tabs').append(tab);
 const tile=document.createElement('button');tile.className='studio-tile tile-library';tile.innerHTML='LUDO Vídeo IA<strong>▶</strong>Crear desde vídeo →';document.querySelector('.studio-dashboard').append(tile);
 const original=switchView;
 switchView=function(v){original(v);root.classList.toggle('hidden',v!=='video-ai')};
 tile.onclick=tab.onclick=()=>switchView('video-ai');
 const form=root.querySelector('form'),e=form.elements,out=root.querySelector('[data-video-status]'),button=form.querySelector('button');
 const advanced=document.createElement('details');
 advanced.className='full';advanced.innerHTML='<summary>Origen, alumnado y fragmento</summary>';
 const link=form.querySelector('[data-url]');
 link.after(advanced);
 advanced.append(e.kind.closest('label'),e.students.closest('label'),...form.querySelectorAll('[data-time]'));
 const update=()=>{
   const yt=e.kind.value==='youtube',file=e.kind.value==='file',commons=e.kind.value==='commons',social=e.kind.value==='social';
   advanced.querySelector('summary').textContent='Origen y grupo · '+e.kind.selectedOptions[0].textContent+' · '+e.students.value+' alumnos'+(yt?' · '+e.start.value+'–'+e.end.value+' s':'');
   for(const node of form.querySelectorAll('[data-time]'))node.hidden=!yt;
   form.querySelector('[data-url]').hidden=file;form.querySelector('[data-file]').hidden=!file;
   form.querySelector('[data-source]').hidden=!commons;
   for(const node of form.querySelectorAll('[data-rights]'))node.hidden=yt;
   e.url.required=!file;e.file.required=file;e.sourcePage.required=commons;e.attribution.required=file||commons;e.authorized.required=!yt;
   form.querySelector('[data-attribution]').hidden=false;form.querySelector('[data-metadata]').hidden=file;
   form.querySelector('[data-info]').textContent=social?'El NAS obtendrá el vídeo desde el enlace autorizado. Si Gemini se satura, se reintentará automáticamente dentro de la cuota disponible.':yt?'YouTube: se guarda el enlace y no una copia. Fragmento de hasta 180 segundos.':'MP4 de hasta 8 MiB y 3 minutos. Tras la revisión se archiva una copia compatible y una miniatura en el NAS.';
 };
 advanced.addEventListener('input',update);
 advanced.addEventListener('invalid',()=>{advanced.open=true},true);
 function detect(){
   try{
     const raw=e.url.value.trim();if(!raw)return;
     const u=new URL(raw),h=u.hostname.toLowerCase();
     if(u.username||u.password||u.port)return;
     if(u.protocol==='http:'){metaStatus.hidden=false;metaStatus.textContent='Usa un enlace https:// para mayor seguridad y compatibilidad.';return}
     if(u.protocol!=='https:')return;
     const social=['facebook.com','www.facebook.com','m.facebook.com','mobile.facebook.com','web.facebook.com','fb.watch','fb.me','instagram.com','www.instagram.com','m.instagram.com','tiktok.com','www.tiktok.com','m.tiktok.com','vm.tiktok.com','vt.tiktok.com'];
     if(social.includes(h)){e.kind.value='social';update()}
     else if(['youtube.com','www.youtube.com','m.youtube.com','youtu.be','www.youtube-nocookie.com'].includes(h)){e.kind.value='youtube';update()}
   }catch(_){}
 }
 const metaStatus=form.querySelector('[data-metadata]');
 let lookupVersion=0,lookupTask=Promise.resolve(),manualAttribution=false;
 e.attribution.addEventListener('input',()=>{manualAttribution=true});
 function scheduleMetadata(){
   const generation=++lookupVersion;
   manualAttribution=false;e.attribution.value='';e.authorized.checked=false;
   const kind=e.kind.value,url=e.url.value.trim(),sourcePage=e.sourcePage.value.trim();
   metaStatus.textContent='';
   if(kind==='file'||!(kind==='commons'?sourcePage:url))return;
   metaStatus.textContent='Consultando procedencia de la publicación…';
   lookupTask=lookupTask.then(async()=>{
       await new Promise(resolve=>setTimeout(resolve,300));
       if(generation!==lookupVersion)return;
       try{
         const m=await api('metadata',{kind,url,sourcePage});
         if(generation!==lookupVersion)return;
         metaStatus.textContent=[m.platform,m.author?'Autor/cuenta: '+m.author:'Autoría no facilitada',m.license?'Licencia: '+m.license:'Licencia no facilitada',m.note].filter(Boolean).join(' · ');
         if(!manualAttribution){
           e.attribution.value=[m.author?'Autor/cuenta: '+m.author:'',m.license?'Licencia: '+m.license:''].filter(Boolean).join(' · ');
         }
       }catch(_){
         if(generation===lookupVersion)metaStatus.textContent='No se pudo recuperar la autoría o licencia. No se inventarán datos.';
       }
   });
 }
 e.url.addEventListener('input',()=>{detect();scheduleMetadata()});
 e.sourcePage.addEventListener('input',scheduleMetadata);
 e.kind.onchange=()=>{update();scheduleMetadata()};update();
 async function api(op,body){
   const cfg=getSettings();if(!cfg.token)throw Error('Configura primero la sincronización con el NAS.');
   const response=await fetch(cfg.url.replace(/\/+$/,'')+'/video-ai/'+op,{method:'POST',headers:{'Content-Type':'application/json','X-MotorLab-Token':cfg.token},
     body:JSON.stringify(body),signal:AbortSignal.timeout(360000)});
   const result=await response.json();if(!response.ok)throw Error(result.error||'No se pudo completar la importación.');
   return result;
 }
 function fileBase64(file){
   if(!file||file.size>8*1024*1024)throw Error('Selecciona un MP4 de hasta 8 MiB.');
   return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(Error('No se pudo leer el archivo.'));reader.readAsDataURL(file)});
 }
 async function showExisting(existing){
   if(activeSync)await activeSync;
   const ok=await syncNow();
   out.textContent='Este vídeo ya tiene una ficha: '+existing.title+(ok?' · NAS confirmado.':' · Revisa la sincronización.');
   if(ok&&games.some(g=>g.id===existing.id))openGame(existing.id);
 }
 const refresh=document.createElement('input');refresh.type='checkbox';
 const refreshLabel=document.createElement('label');
 refreshLabel.append(refresh,' Repetir el análisis aunque haya una propuesta reciente (consume cuota de Gemini)');
 advanced.append(refreshLabel);
 form.onsubmit=async ev=>{
   ev.preventDefault();if(button.disabled)return;button.disabled=true;out.textContent='Preparando y analizando el vídeo… Si Gemini está ocupado, se reintentará automáticamente. No se guardará nada hasta revisar.';
   const version=lookupVersion;
   try{
     await lookupTask;
     if(version!==lookupVersion)throw Error('El enlace cambió. Confirma los datos del nuevo vídeo y vuelve a pulsar.');
     const req={kind:e.kind.value,url:e.url.value,students:Number(e.students.value),start:Number(e.start.value),end:Number(e.end.value),
       consent:e.consent.checked,authorized:e.authorized.checked,autoAuthorized:e.kind.value==='social'&&e.authorized.checked,attribution:e.attribution.value,sourcePage:e.sourcePage.value};
     if(req.kind==='file')req.file=await fileBase64(e.file.files[0]);
     req.refreshAnalysis=refresh.checked;refresh.checked=false;
     const result=await api('analyze',req);
     if(version!==lookupVersion)throw Error('El vídeo cambió durante el análisis. Analiza el nuevo enlace.');
     if(result.existing){await showExisting(result.existing);return}
     if(!result.game||!result.plan||!result.ticket)throw Error('No se recibió una ficha válida.');
     out.textContent='Propuesta lista para revisar.';review(result,req);
   }catch(err){
     out.textContent=err.message;
     if(version!==lookupVersion){
       out.textContent='El enlace cambió. Comprueba los datos del nuevo vídeo.';
     }else if(/Gemini.*HTTP 503/i.test(err.message)){
       out.textContent='Gemini está temporalmente saturado (HTTP 503). El vídeo llegó a la fase de análisis. No se guardó ninguna ficha. Se agotaron los intentos disponibles. Conservamos los datos en esta pantalla.';
     }else if(e.kind.value==='social'&&/LUDO_SOCIAL_AUTO/.test(err.message)){
       out.textContent='La obtención automática está desactivada en el NAS. Revisa LUDO_SOCIAL_AUTO.';
     }else if(e.kind.value==='social'&&/MP4/i.test(err.message)){
       out.textContent='No se pudo preparar el vídeo desde el enlace. Comprueba que sea público y que dure como máximo tres minutos.';
     }
   }finally{button.disabled=false}
 };
 function videoEvidence(result){
   const box=document.createElement('section');
   function add(parent,tag,text){
     const n=document.createElement(tag);n.textContent=text;parent.append(n);return n;
   }
   const steps=result.pedagogical?.secuencia||[];
   add(box,'h3','Secuencia del vídeo');
   const list=add(box,'ol','');
   for(const step of steps){
     const label=step.certeza==="docente"?"Confirmado por el docente":step.certeza==='observado'?'Observado':step.certeza==='inferido'?'Inferido':'Sin confirmar';
     add(list,'li',[label,step.nota,step.actor,step.accion,step.material].filter(v=>typeof v==='string'&&v.trim()).join(' · '));
   }
   if(!steps.length)add(box,'p','Sin secuencia verificable. Comprueba el desarrollo antes de guardar.');
   if(result.aclaraciones?.length){
     add(box,'h3','Comprueba estos puntos en la ficha');
     for(const q of result.aclaraciones)add(box,'p',q.pregunta);
   }
   const more=add(box,'details','');add(more,'summary','Análisis completo y procedencia');
   add(more,'p',[result.source?.attribution,result.reply].filter(Boolean).join(' · ')).style.whiteSpace='pre-wrap';
   return box;
 }
 function review(result,req){
   const dialog=document.createElement('dialog');dialog.className='video-ai-review';
   const heading=document.createElement('h2');heading.textContent='Revisar juego y representación';
   const notice=document.createElement('p');notice.textContent='La ficha permanece pendiente de aprobación pedagógica. La animación es ilustrativa, no una reconstrucción exacta. '+(result.warning||'');
   const observed=videoEvidence(result);
   const fields={title:'Nombre',description:'Descripción',objectives:'Objetivos',age:'Edad',course:'Curso',material:'Material',space:'Espacio',intensity:'Intensidad',groupings:'Agrupamientos',type:'Tipo',organization:'Organización',development:'Desarrollo',rules:'Reglas',variants:'Variantes',adaptations:'Adaptaciones',safety:'Seguridad'};
   const grid=document.createElement('div');grid.className='form-grid ai-game-review';
   const game=structuredClone(result.game),plan=structuredClone(result.plan);
   for(const [key,label] of Object.entries(fields)){
     const l=document.createElement('label'),t=document.createElement('textarea');l.textContent=label;t.value=game[key];t.maxLength=key==='title'?180:6000;t.rows=2;
     if(['title','description','organization','development','rules','safety','variants','adaptations','objectives'].includes(key))l.className='full';
     t.oninput=()=>{game[key]=t.value;resize();approval.checked=false};l.append(t);grid.append(l);
     function resize(){t.style.height='auto';t.style.height=Math.max(48,t.scrollHeight+2)+'px'}
     requestAnimationFrame(resize);
   }
   const matches=document.createElement('p');
   const suggestions=games.filter(g=>String(g.title||'').trim().toLowerCase()===game.title.trim().toLowerCase()).slice(0,5);
   matches.textContent=suggestions.length?'Posibles coincidencias por título: '+suggestions.map(g=>g.title).join(', ')+'. Comprueba antes de guardar.':'Sin coincidencias exactas de título en la biblioteca local.';
   const settings=document.createElement('fieldset');settings.className='form-grid';settings.innerHTML='<legend>Representación ilustrativa · '+result.students+' alumnos</legend><label>Distribución<select data-layout><option value="circle">Círculo</option><option value="pairs">Parejas</option><option value="rows">Filas</option><option value="teams">Equipos</option><option value="spread">Dispersos</option></select></label><label>Movimiento<select data-move><option value="none">Sin desplazamiento</option><option value="short">Desplazamientos cortos</option><option value="forward">Ida y vuelta</option><option value="circle">Giro / recorrido circular</option><option value="relay">Relevos por calles · primer turno</option><option value="slalom">Circuito de slalom · primer turno</option><option value="retrieve">Esquiva y regreso con chino en mano</option><option value="dodge">Ida y vuelta con lanzamientos laterales</option><option value="pass">Pases de balón</option></select></label><label>Habilidad o dinámica observada<select data-skill><option value="none">Sin especificar</option><option value="bounce">Bote con la mano</option><option value="dribble">Conducción con el pie</option><option value="air_pass">Pase aéreo entre alumnos</option><option value="hoop_spin">Giro de aro en la cintura (relevos/circuitos)</option><option value="hoop_cave">Aros verticales tipo cueva: agacharse y atravesarlos</option><option value="hoop_cave_relay">Relevo de aro vertical: buscarlo al otro extremo, sostenerlo y atravesarlo</option></select></label><label>Número de calles para circuitos<input data-lanes type="number" min="1" max="6" value="2"></label><p class="full">En slalom y relevos: se muestra el primer turno de cada fila, con el resto esperando. La animación es editable en LUDO Studio.</p><p class="full" data-unavailable-materials role="status"></p>';
   settings.querySelector('[data-layout]').value=plan.layout;settings.querySelector('[data-move]').value=plan.movement;settings.querySelector('[data-skill]').value=plan.skill||'none';settings.querySelector('[data-lanes]').value=plan.lanes||Math.max(2,Math.ceil(result.students/12));
   const names={ball:'Balones',hoop:'Aros',cone:'Conos',disc:'Chinos (conos bajos)',stick:'Picas',rope:'Cuerdas',bench:'Bancos',mat:'Colchonetas',racket:'Raquetas',goal:'Porterías',scarf:'Pañuelos',peto:'Petos'};
   const coreIds={balon:'ball',aro:'hoop',cono:'cone',chino:'disc',pica:'stick',cuerda:'rope',banco:'bench',colchoneta:'mat',raqueta:'racket',porteria:'goal',panuelo:'scarf',peto:'peto'};
   if(window.LudoCatalog)for(const material of window.LudoCatalog.materials()){const key=coreIds[material.id]||material.id;if(!names[key])names[key]=material.label}
   if(result.fidelityWarnings?.length){const warning=document.createElement('p');warning.className='full';warning.dataset.fidelityWarning='';warning.textContent=result.fidelityWarnings.join(' ');settings.append(warning)}
   for(const [kind,name] of Object.entries(names)){const l=document.createElement('label'),n=document.createElement('input');l.textContent=name;n.type='number';n.min=0;n.max=100;n.value=plan.materials[kind]||0;n.dataset.material=kind;l.append(n);settings.append(l)}
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 800 480');svg.setAttribute('aria-label','Vista previa ilustrativa de la representación');svg.style.cssText='width:100%;background:#17684e;border-radius:8px;display:block';
   function draw(objects){
     svg.style.display='';svg.pendingMessage?.remove();svg.replaceChildren();
     const add=(tag,attrs)=>{const node=document.createElementNS(svg.namespaceURI,tag);for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);svg.append(node)};
     add('rect',{x:20,y:20,width:760,height:440,fill:'none',stroke:'#c7f2db'});
     for(const o of objects){
       if(o.path.length)add('polyline',{points:[o,...o.path].map(p=>p.x+','+p.y).join(' '),fill:'none',stroke:o.color,'stroke-dasharray':'5 4'});
       if(o.kind==='chino')add('path',{d:'M-10 2 L-5 -3 H5 L10 2 Q12 6 0 6 Q-12 6 -10 2Z',transform:'translate('+o.x+' '+o.y+')',fill:o.color,stroke:'#fff','stroke-width':1});
       else if(o.kind==='cono')add('path',{d:'M0 -12 L-8 8 H8 Z',transform:'translate('+o.x+' '+o.y+')',fill:o.color,stroke:'#fff','stroke-width':1});
       else if(o.kind==='panuelo')add('path',{d:'M-9 -7 Q-3 -10 0 -5 Q5 -2 9 -7 L7 8 Q0 3 -7 8 Z',transform:'translate('+o.x+' '+o.y+')',fill:o.color,stroke:'#fff','stroke-width':1});
       else if(['aro','alumno','balon','cuerda','raqueta','porteria','peto'].includes(o.kind))add('circle',{cx:o.x,cy:o.y,r:o.kind==='aro'?12:o.kind==='alumno'?7:5,fill:o.kind==='aro'?'none':o.color,stroke:o.color,'stroke-width':2});
       else{
         add('rect',{x:o.x-9,y:o.y-9,width:18,height:18,rx:4,fill:o.color,stroke:'#fff','stroke-width':1});
         const label=document.createElementNS(svg.namespaceURI,'text');label.setAttribute('x',o.x);label.setAttribute('y',o.y+4);label.setAttribute('text-anchor','middle');label.setAttribute('font-size','8');label.setAttribute('font-weight','700');label.setAttribute('fill','#0f172a');
         const material=window.LudoCatalog?.material(o.kind);label.textContent=String(material?.label||o.kind).slice(0,2).toUpperCase();svg.append(label);
       }
     }
     const unavailable=[...new Set(objects.map(o=>o.kind).filter(k=>k!=="alumno"&&window.LudoCatalog&&!window.LudoCatalog.material(k)))];
     const materialStatus=settings.querySelector('[data-unavailable-materials]');if(materialStatus)materialStatus.textContent=unavailable.length?'Material no disponible en el catálogo central: '+unavailable.join(', ')+'. Se conserva la vista previa básica.':'';
   }
   if(result.incomplete){
     svg.style.display='none';
     const missing=document.createElement('p');
     missing.textContent='Vista pendiente. No hay información suficiente para representar el movimiento. Se mantienen los datos disponibles de la ficha.';

     svg.pendingMessage=missing;
   }else draw(result.objects);
   const preview=document.createElement('button');preview.textContent='Actualizar vista previa';preview.type='button';
   const status=document.createElement('p');status.setAttribute('role','status');
   const approval=document.createElement('input');approval.type='checkbox';
   const approveLabel=document.createElement('label');approveLabel.append(approval,' He revisado la propuesta y quiero guardar el juego y la representación en el NAS.');
   const save=document.createElement('button');save.type='button';save.className='primary';save.textContent='Guardar juego, vídeo y representación';
   const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Cerrar';cancel.onclick=()=>dialog.close();
   let previewFresh=!result.incomplete && result.objects.length>0 && (!result.warning||['dodge','retrieve'].includes(plan.movement));
   if(plan.movement==='retrieve')status.textContent='Azul: corredores. Rojo: lanzadores. Amarillo: chinos. La recogida se anima en Studio 3D.';
   if(plan.movement==='dodge')status.textContent='Vista previa del primer turno. Azul para corredores y rojo para lanzadores. Las líneas indican recorridos aproximados.';
   const updatePlan=()=>{plan.layout=settings.querySelector('[data-layout]').value;plan.movement=settings.querySelector('[data-move]').value;plan.skill=settings.querySelector('[data-skill]').value;const lanes=settings.querySelector('[data-lanes]');if(!lanes.checkValidity()||!lanes.value)throw Error('Revisa el número de calles.');plan.lanes=Number(lanes.value);for(const n of settings.querySelectorAll('[data-material]')){if(!n.checkValidity()||n.value==='')throw Error('Revisa las cantidades.');plan.materials[n.dataset.material]=Number(n.value)}};
   settings.oninput=()=>{previewFresh=false;approval.checked=false;status.textContent='Actualiza la vista previa después de cambiar la organización.'};
   preview.onclick=async()=>{
     if(preview.disabled||save.disabled)return;
     preview.disabled=true;
     previewFresh=false;
     approval.checked=false;
     const snapshot=()=>JSON.stringify(['layout','move','skill','lanes'].map(key=>settings.querySelector('[data-'+key+']').value)
       .concat([...settings.querySelectorAll('[data-material]')].map(n=>n.value)));
     try{
       const before=snapshot();
       updatePlan();
       if(result.incomplete&&plan.movement==='none')throw Error('Indica el movimiento antes de generar la escena.');
       const updated=await api('preview',{ticket:result.ticket,plan});
       if(before!==snapshot()){status.textContent='La organización cambió. Actualiza de nuevo.';return}
       if(!Array.isArray(updated?.objects)||!updated.objects.length)throw Error('La vista previa está vacía. Revisa la organización.');
       draw(updated.objects);
       previewFresh=true;
       status.textContent='Vista previa actualizada.';
     }catch(err){status.textContent=err.message}
     finally{approval.checked=false;preview.disabled=false}
   };
   save.onclick=async()=>{
     if(save.disabled||preview.disabled)return;
     if(!approval.checked||!previewFresh){status.textContent='Revisa la ficha y la vista previa antes de guardar.';return}
     save.disabled=cancel.disabled=preview.disabled=true;status.textContent='Guardando en el NAS…';
     let response;
     try{
       updatePlan();
       response=await api('commit',{ticket:result.ticket,game,plan,reviewed:true,authorized:req.authorized,file:req.file});
       if(!response.saved&&!response.existing)throw Error('Guardado no confirmado.');
     }catch(err){
       status.textContent=err.message;
       save.disabled=cancel.disabled=preview.disabled=false;
       return;
     }
     dialog.close();
     const entry=response.existing||response;
     const confirmed=response.existing?'Ficha existente en el NAS: '+entry.title+'.':
       'Guardado confirmado por el NAS: '+entry.title+' · '+response.objects+' elementos · '+
       (response.localVideo?'MP4 y miniatura archivados.':'Enlace de YouTube asociado.');
     const recover=async()=>{
       out.textContent=confirmed+' Sincronizando…';
       let savedGame;
       try{
         if(activeSync)await activeSync;
         if(await syncNow())savedGame=games.find(g=>g.id===entry.id);
       }catch{ /* El NAS ya confirmó la operación. Solo se reintenta la sincronización. */ }
       if(!savedGame){
         out.textContent=confirmed+' Pendiente de sincronizar en este navegador. ';
         const retry=document.createElement('button');
         retry.type='button';retry.textContent='Reintentar sincronización';
         retry.onclick=async()=>{if(retry.disabled)return;retry.disabled=true;await recover()};
         out.append(retry);
         return;
       }
       out.textContent=confirmed;
       try{
         openGame(entry.id);
         if(response.existing)return;
         if(response.narratedTemplate&&!(window.studioIsUnderbote?.(savedGame)&&window.studioAutoEnabled?.())){
           out.textContent+=' · 3D con textos y narración local disponible desde la ficha.';
         }else if(window.studioAutoEnabled?.()){
           const counts=Object.fromEntries(Object.keys(names).map(k=>[k,plan.materials[k]||0]));
           await window.studioAutoAfterSave([savedGame],out,{students:result.students,counts,reviewedVideo:true});
         }
       }catch(err){out.textContent=confirmed+' Revisa la ficha en la biblioteca. '+err.message}
     };
     await recover();
   };
   dialog.addEventListener('cancel',ev=>{if(save.disabled)ev.preventDefault()});
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   dialog.append(heading,notice,observed,matches,grid,settings,svg,preview,approveLabel);
   if(svg.pendingMessage)svg.before(svg.pendingMessage);
   if(result.students>=3 && !result.teacherCorrection){
     const fix=document.createElement('details');
     const summary=document.createElement('summary');summary.textContent='Corregir la dinámica si la IA se ha equivocado';
     const correct=document.createElement('button');correct.type='button';
     correct.textContent='Confirmo que se esquivan pelotas laterales y se vuelve con un chino';
     const explain=document.createElement('p');
     explain.textContent='Sustituye el borrador por una ficha editable basada en esta indicación. No consume otra consulta de IA ni guarda el juego.';
     correct.onclick=async()=>{
       if(save.disabled||preview.disabled)return;
       correct.disabled=save.disabled=preview.disabled=cancel.disabled=true;
       try{
         const balls=Math.min(4,result.students-2);
         const next={layout:'rows',movement:'retrieve',skill:'none',lanes:1,materials:{ball:balls,disc:4}};
         const updated=await api('preview',{ticket:result.ticket,plan:next});
         if(!dialog.open)return;
         const seq=[
           ['Corredor','Sale sin balón hacia los chinos del extremo opuesto.'],
           ['Rivales','Lanzan pelotas desde los laterales mientras el corredor las esquiva.'],
           ['Corredor','Recoge un chino en el extremo opuesto.'],
           ['Corredor','Vuelve con el chino en la mano al punto de partida mientras esquiva las pelotas.']
         ].map(([actor,accion],i)=>({actor,accion,paso:i+1,certeza:'docente'}));
         const corrected={title:'Robo de chinos con esquiva lateral',
           description:'El corredor intenta recuperar un chino y regresar a la salida esquivando pelotas.',
           material:'Chinos (conos bajos) y pelotas.',age:'Por confirmar',course:'Por confirmar',
           space:'Zona de carrera entre la salida y los chinos, con espacio a los lados.',
           intensity:'Por confirmar',objectives:'Practicar la esquiva, la recogida y el transporte.',
           groupings:'Corredores y lanzadores rivales.',type:'Esquiva, lanzamiento y transporte',
           organization:'Los corredores parten de un extremo. Los chinos están en el extremo opuesto. Los rivales tienen las pelotas en los laterales.',
           development:seq.map(s=>s.paso+'. '+s.actor+' · '+s.accion).join('\n'),
           rules:'Se vuelve con un chino en la mano. Sin confirmar la consecuencia de un impacto, la puntuación y el final del juego.',
           variants:'Por confirmar',adaptations:'Por confirmar',safety:'Propuesta docente: usar pelotas de espuma y evitar lanzamientos a la cabeza.'};
         review({...result,incomplete:false,teacherCorrection:true,game:corrected,plan:next,objects:updated.objects,
           pedagogical:{secuencia:seq},aclaraciones:[],fidelityWarnings:[],
           reply:'Dinámica confirmada por el docente. Se conserva el enlace de origen.',
           warning:'Corrección docente. Se proponen '+balls+' lanzadores y 4 chinos. Cantidades y tiempos ilustrativos.'},req);
         dialog.close();
       }catch(err){explain.textContent=err.message}
       finally{correct.disabled=save.disabled=preview.disabled=cancel.disabled=false}
     };
     fix.open=['none','dodge'].includes(plan.movement) &&
       /lateral/i.test([game.organization,game.description,game.groupings].join(' '));
     fix.append(summary,explain,correct);heading.after(fix);
   }
   if(window.studioAutoControls)dialog.append(window.studioAutoControls());
   dialog.append(save,cancel,status);
   document.body.append(dialog);dialog.showModal();
 }
})();
