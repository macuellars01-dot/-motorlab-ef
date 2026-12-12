/* LUDO IA: shared conversation, no API key in browser. */
(()=>{
const getAiSettings=()=>{try{return JSON.parse(sessionStorage.getItem('ludomundo_ai_beta_connection')||'{}')}catch{return {}}};
const panel=document.createElement('section');panel.id='ludoAiView';panel.className='view hidden';
panel.innerHTML='<h2>LUDO IA</h2><p>Asistente de Educación Física</p><fieldset><legend>Descubrir juegos</legend><label>Temática, edad o material <input id="ludoDiscoverQuery" maxlength="200"></label><button type="button" id="ludoDiscoverSearch">Buscar en Internet</button> <button type="button" id="ludoAutoSearch">Buscar referencias automáticamente</button><div id="ludoReferences" aria-live="polite"></div> <button type="button" id="ludoDiscoverCreate">Crear juego original</button><p>La búsqueda abre resultados externos gratuitos. Copia las reglas y la URL de la fuente para preparar una ficha revisable.</p><label>URL de la fuente <input id="ludoSourceUrl" type="url" maxlength="2000"></label><label>Reglas encontradas <textarea id="ludoSourceRules" maxlength="3500" rows="4"></textarea></label><button type="button" id="ludoDiscoverPrepare">Preparar ficha de la fuente</button></fieldset><div id="ludoAiLog" role="log" aria-live="polite"></div><form id="ludoAiForm"><label for="ludoAiInput">¿Qué necesitas?</label><textarea id="ludoAiInput" required maxlength="6000" rows="4" style="width:100%;box-sizing:border-box"></textarea><label><input type="checkbox" id="ludoAiContext"> Incluir sesión actual</label><button class="primary" type="submit">Enviar</button></form><button id="ludoAiImport" hidden>Revisar e importar propuesta</button><button id="ludoAiBack">Volver</button>';
document.querySelector('#unitsView').after(panel);
const connection=document.createElement('fieldset');connection.innerHTML='<legend>Conexión IA Beta independiente</legend><label>URL HTTPS del servidor beta <input type="url" id="aiBetaUrl"></label><label>Token beta <input type="password" id="aiBetaToken" autocomplete="off"></label><button type="button" id="aiBetaSave">Usar conexión durante esta pestaña</button><p role="status"></p>';panel.prepend(connection);
const cfg=getAiSettings();connection.querySelector('#aiBetaUrl').value=cfg.url||'';connection.querySelector('#aiBetaToken').value=cfg.token||'';
connection.querySelector('#aiBetaSave').onclick=()=>{const out=connection.querySelector('[role=status]');try{const u=new URL(connection.querySelector('#aiBetaUrl').value.trim()),token=connection.querySelector('#aiBetaToken').value.trim();if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/'||!token)throw Error('Introduce la URL HTTPS base y el token beta.');sessionStorage.setItem('ludomundo_ai_beta_connection',JSON.stringify({url:u.origin,token}));out.textContent='Conexión configurada para esta pestaña; aún no comprobada.'}catch(e){out.textContent=e.message}};

const tab=document.createElement('button');tab.className='tab';tab.textContent='✦ LUDO IA';tab.dataset.view='ai';document.querySelector('.tabs').append(tab);
const floating=document.createElement('button');floating.textContent='✦ IA';floating.className='primary';floating.setAttribute('aria-label','Abrir LUDO IA');floating.style.cssText='position:fixed;bottom:20px;right:20px;z-index:30;border-radius:24px;padding:12px 18px';document.body.append(floating);
let previous='library', history=[], proposal=null;
const original=switchView;
switchView=function(v){if(v==='ai'){previous=document.querySelector('.tab.active')?.dataset.view||'library';if(previous==='ai')previous='library'}original(v);panel.classList.toggle('hidden',v!=='ai');floating.hidden=v==='ai'};
tab.onclick=floating.onclick=()=>switchView('ai');panel.querySelector('#ludoAiBack').onclick=()=>switchView(previous);
const log=panel.querySelector('#ludoAiLog'),form=panel.querySelector('form'),input=panel.querySelector('#ludoAiInput'),importBtn=panel.querySelector('#ludoAiImport');
const discover=panel.querySelector('#ludoDiscoverQuery');
panel.querySelector('#ludoAutoSearch').onclick=async()=>{
 const query=discover.value.trim(),settings=getAiSettings(),button=panel.querySelector('#ludoAutoSearch'),out=panel.querySelector('#ludoReferences');
 if(!query||!settings.url||!settings.token){out.textContent='Introduce una consulta y configura la conexión NAS.';return}
 button.disabled=true;out.textContent='Buscando referencias…';
 try{
 const response=await fetch(settings.url.replace(/\/$/,'')+'/ai/chat',{method:'POST',headers:{'Content-Type':'application/json','X-MotorLab-Token':settings.token},body:JSON.stringify({operation:'search_games',query})});
 const data=await response.json();if(!response.ok||!Array.isArray(data.references))throw Error(data.error||'Respuesta no válida');
 out.textContent=data.references.length?'Referencias pendientes de revisión:':'No se encontraron referencias disponibles.';
 for(const ref of data.references){const u=new URL(ref.url);if(u.protocol!=='https:'||!['es.wikipedia.org','es.wikibooks.org'].includes(u.hostname))continue;const p=document.createElement('p'),a=document.createElement('a'),b=document.createElement('button');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=ref.title;b.type='button';b.textContent='Usar fuente';b.onclick=async()=>{const source=panel.querySelector('#ludoSourceUrl'),rules=panel.querySelector('#ludoSourceRules');if(rules.value.trim()&&!confirm('¿Sustituir las reglas actuales por el extracto de esta fuente?'))return;const before=rules.value;source.value=u.href;b.disabled=true;b.textContent='Extrayendo…';try{const cfg=getAiSettings();const res=await fetch(cfg.url.replace(/\/$/,'')+'/ai/chat',{method:'POST',headers:{'Content-Type':'application/json','X-MotorLab-Token':cfg.token},body:JSON.stringify({operation:'read_reference',url:u.href})});const result=await res.json();if(!res.ok||typeof result.reference?.text!=='string')throw Error(result.error||'No se pudo extraer el contenido');if(source.value!==u.href||rules.value!==before)return;rules.value=result.reference.text.slice(0,3500);rules.focus();line('Sistema','Extracto recuperado. Comprueba que contiene reglas de un juego antes de preparar la ficha.')}catch(e){line('Sistema',e.message+' Puedes pegar las reglas manualmente.')}finally{b.disabled=false;b.textContent='Usar fuente'}};p.append(a,' ',b);out.append(p)}
 }catch(e){out.textContent=e.message}finally{button.disabled=false}
};

panel.querySelector('#ludoDiscoverSearch').onclick=()=>{const q=discover.value.trim();if(!q){discover.focus();return}window.open('https://www.google.com/search?q='+encodeURIComponent('juegos educación física '+q),'_blank','noopener,noreferrer')};
panel.querySelector('#ludoDiscoverCreate').onclick=()=>{input.value='Crea un juego original de Educación Física, con ficha completa y revisión obligatoria. Requisitos: '+discover.value.trim();input.focus()};
panel.querySelector('#ludoDiscoverPrepare').onclick=()=>{const url=panel.querySelector('#ludoSourceUrl').value.trim(),rules=panel.querySelector('#ludoSourceRules').value.trim();try{const u=new URL(url);if(!['http:','https:'].includes(u.protocol)||!rules)throw Error();input.value='Prepara una ficha a partir de estas reglas aportadas por el usuario. No afirmes haber verificado la fuente. URL aportada: '+url+'\nReglas: '+rules;input.focus()}catch{line('Sistema','Introduce una URL web válida y las reglas de la fuente.')}};
function line(who,message){const p=document.createElement('p');p.style.whiteSpace='pre-wrap';p.textContent=who+': '+message;log.append(p)}
function similarGames(candidate){
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9 ]/g,' ');
const stop=new Set('el la los las un una unos unas de del en con por para que se y o al a su sus es son como cada juego jugadores alumnos participantes'.split(' '));
const tokens=s=>new Set(normalize(s).split(/\s+/).filter(w=>w.length>2&&!stop.has(w)));
const similarity=(a,b)=>{if(!a.size||!b.size)return 0;let n=0;for(const w of a)if(b.has(w))n++;return n/(a.size+b.size-n)};
const title=tokens(candidate.title),desc=tokens(candidate.description);
const stems=s=>new Set([...tokens(s)].map(w=>w.replace(/(?:ando|iendo|ados|adas|idos|idas|es|s)$/,'')).filter(w=>w.length>2));
const mechanics=s=>{const n=normalize(s);return new Set(Object.entries({persecucion:/persegu|pillar|atrap|captur/,lanzamiento:/lanz|arroja|tiro/,relevo:/relevo|turnos|testigo/,esquiva:/esquiv|evitar|eludir/,transporte:/transport|traslad|llevar/,equilibrio:/equilibr|mantener la postura/,cooperacion:/cooper|colabor|ayud/,oposicion:/advers|oponent|contrario/,rescate:/rescat|salvar|liber/}).filter(([k,re])=>re.test(n)).map(([k])=>k))};
const cd=stems(candidate.description),cm=mechanics(candidate.description);

return games.map(g=>{const t=similarity(title,tokens(g.title)),d=similarity(desc,tokens(g.description));const lexical=similarity(cd,stems(g.description)),dynamic=similarity(cm,mechanics(g.description));return {game:g,score:Math.max(d,0.55*t+0.45*d,0.75*lexical+0.25*dynamic)}}).filter(x=>x.score>=0.28).sort((a,b)=>b.score-a.score).slice(0,5);
}

// Structured session generation uses the NAS catalog, never the browser catalog.
const sessionForm=document.createElement('form');
sessionForm.id='ludoStructuredSession';
sessionForm.innerHTML=`<fieldset><legend>Generador de sesiones</legend>
<label>Curso <select name="grade">${[1,2,3,4,5,6].map(n=>'<option value="'+n+'"'+(n===5?' selected':'')+'>'+n+'.º Primaria</option>').join('')}</select></label>
<label>Duración (min) <input name="duration" type="number" min="5" max="180" value="45" required></label>
<label>Número de juegos <input name="count" type="number" min="3" max="12" value="3" required></label>
<label>Objetivos <textarea name="prompt" required maxlength="3000" rows="3"></textarea></label>
<p>Material disponible (Beta)</p>
<label><input type="checkbox" name="materials" value="aro" checked> Aros</label>
<label><input type="checkbox" name="materials" value="pelota" checked> Pelotas</label>
<p>Material obligatorio</p>
<label><input type="checkbox" name="required" value="aro"> Aros</label>
<label><input type="checkbox" name="required" value="pelota"> Pelotas</label>
<p>También pueden seleccionarse juegos sin material.</p>
<label>Calentamiento <input name="warm" type="number" min="1" value="10" required></label>
<label>Parte principal <input name="main" type="number" min="1" value="30" required></label>
<label>Vuelta a la calma <input name="cool" type="number" min="1" value="5" required></label>
<button class="primary" type="submit">Generar sesión con IA</button>
<p role="status" aria-live="polite"></p></fieldset>`;
panel.querySelector('fieldset').before(sessionForm);
const sessionButton=sessionForm.querySelector('button'),chatButton=form.querySelector('button'),sessionStatus=sessionForm.querySelector('[role=status]');
sessionForm.onsubmit=async e=>{
 e.preventDefault();
 if(sessionButton.disabled||chatButton.disabled)return;
 const fd=new FormData(sessionForm),duration=Number(fd.get('duration')),count=Number(fd.get('count')),materials=fd.getAll('materials'),required=fd.getAll('required');
 const phases={'Calentamiento':Number(fd.get('warm')),'Parte principal':Number(fd.get('main')),'Vuelta a la calma':Number(fd.get('cool'))};
 if(Object.values(phases).reduce((a,b)=>a+b,0)!==duration){sessionStatus.textContent='Los tiempos de las fases deben sumar la duración total.';return}
 if(count>duration||required.some(m=>!materials.includes(m))){sessionStatus.textContent='Revisa el número de juegos y los materiales obligatorios.';return}
 const cfg=getAiSettings();if(!cfg.url||!cfg.token){sessionStatus.textContent='Configura la conexión con el NAS Beta.';return}
 if(!confirm('¿Generar en el NAS configurado? Esta operación puede consumir hasta dos peticiones a Gemini. Usa únicamente la conexión Beta.'))return;
 sessionButton.disabled=chatButton.disabled=true;proposal=null;importBtn.hidden=true;sessionStatus.textContent='Generando y validando…';
 try{
 const res=await fetch(cfg.url.replace(/\/$/,'')+'/ai/chat',{method:'POST',headers:{'Content-Type':'application/json','X-MotorLab-Token':cfg.token},body:JSON.stringify({operation:'generate_session',grade:Number(fd.get('grade')),duration,count,materials,required_materials:required,phases,prompt:String(fd.get('prompt')).trim()+'\nCompleta agrupamientos y notas pedagógicas fieles al catálogo.'})});
 const data=await res.json();if(!res.ok)throw Error(data.error||'Error del servidor');
 if(data.validation?.valid!==true||!data.proposal)throw Error(data.validation?.errors?.join('; ')||data.reply||'Propuesta no validada');
 const valid=validateChatImport(data.proposal);
 if(valid.sessions.length!==1||valid.sessions[0].games.length!==count||valid.sessions[0].games.reduce((a,g)=>a+Number(g.minutes),0)!==duration)throw Error('La propuesta no coincide con los requisitos.');
 proposal=data.proposal;line('LUDO IA',data.reply||'Sesión generada');line('Propuesta',valid.sessions.map(s=>s.name+' — '+s.games.map(g=>(games.find(x=>String(x.id)===String(g.id))?.title||g.id)+' ('+g.minutes+' min)').join(', ')).join('\n'));
 importBtn.hidden=false;sessionStatus.textContent='Validación correcta. Revisa la propuesta antes de importar.';
 }catch(err){sessionStatus.textContent=String(err.message||err)}finally{sessionButton.disabled=chatButton.disabled=false}
};
form.onsubmit=async e=>{e.preventDefault();const prompt=input.value.trim();if(!prompt)return;const settings=getAiSettings();if(!settings.url||!settings.token){line('Sistema','Configura primero la sincronización con el NAS.');return}const button=form.querySelector('button');if(button.disabled||sessionButton.disabled)return;button.disabled=true;proposal=null;importBtn.hidden=true;line('Tú',prompt);
try{const catalog=games.filter(g=>!['page-review','fragment-review'].includes(g.kind)&&!['review','reference'].includes(g.visibility)).map(g=>({id:g.id,title:g.title,age:g.age,material:g.material,space:g.space,intensity:g.intensity,type:g.type,description:String(g.description||'').slice(0,900)}));const response=await fetch(settings.url.replace(/\/$/,'')+'/ai/chat',{method:'POST',headers:{'Content-Type':'application/json','X-MotorLab-Token':settings.token},body:JSON.stringify({prompt,history:history.slice(-6),catalog,sourceUrl:prompt.startsWith('Prepara una ficha a partir de estas reglas aportadas por el usuario.')?panel.querySelector('#ludoSourceUrl').value.trim():null,context:panel.querySelector('#ludoAiContext').checked?{games:session,name:document.querySelector('#sessionName').value}:null})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Error del servidor');line('LUDO IA',data.reply);history.push({role:'user',content:prompt},{role:'assistant',content:data.reply});if(data.proposal){if(data.proposal.format==="ludomundo-games-import-v1"){const result=validateGamesImport(data.proposal);proposal=data.proposal;line("Juegos propuestos",result.games.map(g=>g.title+" — "+g.description+"\nFuente: "+g.source).join("\n\n"));for(const g of result.games){const matches=similarGames(g);if(matches.length)line("Posibles coincidencias de "+g.title,matches.map(m=>m.game.title+" — similitud orientativa "+Math.round(m.score*100)+"%").join("\n"))}line("Revisión",result.skipped+" duplicados exactos omitidos. Comprueba las reglas y fuentes antes de importar.");importBtn.hidden=false;return}const valid=validateChatImport(data.proposal);proposal=data.proposal;line('Propuesta',valid.sessions.map(s=>s.name+' — '+s.games.map(g=>games.find(x=>String(x.id)===String(g.id))?.title+' ('+g.minutes+' min)').join(', ')).join('\n'));importBtn.hidden=false}input.value=''}catch(err){line('Sistema',String(err.message||err))}finally{button.disabled=false}};
importBtn.onclick=()=>{if(!proposal)return;if(proposal.format==='ludomundo-games-import-v1'){importGamesPayload(proposal);return}document.querySelector('#dataToolsJson').value=JSON.stringify(proposal,null,2);document.querySelector('#dataToolsDialog').showModal()};
})();