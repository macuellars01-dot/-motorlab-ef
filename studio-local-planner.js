(()=>{"use strict";
const panel=document.createElement("section");panel.className="studio-recent";panel.innerHTML='<h3>Generador local · sin Gemini</h3><form class="form-grid"><label>Curso<select name="grade">'+[1,2,3,4,5,6].map(n=>'<option>'+n+'</option>').join("")+'</select></label><label>Alumnos<input name="students" type="number" min="1" max="100" value="25" required></label><label>Espacio<select name="space"><option>Exterior</option><option>Interior</option></select></label><label>Juegos<input name="count" type="number" min="3" max="8" value="4" required></label><label>Calentamiento (min)<input name="warm" type="number" min="1" max="90" value="10" required></label><label>Parte principal (min)<input name="main" type="number" min="1" max="120" value="30" required></label><label>Vuelta a la calma (min)<input name="cool" type="number" min="1" max="60" value="5" required></label><label>Aros disponibles<input name="hoops" type="number" min="0" max="100" value="12" required></label><label>Pelotas disponibles<input name="balls" type="number" min="0" max="100" value="6" required></label><label><input type="checkbox" name="requireHoops"> Aros obligatorios</label><label><input type="checkbox" name="requireBalls"> Pelotas obligatorias</label><label><input type="checkbox" name="avoid" checked> Evitar juegos de las últimas 3 sesiones guardadas</label><label class="full">Objetivos<textarea name="objectives" required></textarea></label><label class="full">Adaptaciones<textarea name="adapt"></textarea></label><label>Tipo de planificación<select name="planType"><option value="session">Sesión individual</option><option value="unit">Unidad didáctica</option></select></label><fieldset data-unit-fields hidden><legend>Unidad didáctica</legend><label>Nombre<input name="unitName" maxlength="120"></label><label>Número de sesiones<input name="unitCount" type="number" min="2" max="30" value="12"></label><label><input type="checkbox" name="unique" checked> No repetir juegos en toda la unidad</label><label>Progresión<select name="progression"><option value="guided">Iniciación, desarrollo, aplicación y consolidación</option><option value="manual">Solo objetivos indicados por el docente</option></select></label><label><input type="checkbox" name="repeatCool"> Permitir repetir únicamente juegos de vuelta a la calma si faltan alternativas</label><label>Objetivos por sesión (opcional, uno por línea)<textarea name="sequence" rows="5"></textarea></label></fieldset><button class="primary">Generar propuesta local</button></form><p role="status"></p><div data-result></div><button class="primary" data-review hidden>Revisar e importar</button>';
(document.querySelector("#ludoAdvanced")||document.querySelector("#ludoAiView")).append(panel);
const form=panel.querySelector("form"),status=panel.querySelector("[role=status]"),result=panel.querySelector("[data-result]"),review=panel.querySelector("[data-review]");let proposal=null;
const unitFields=form.querySelector("[data-unit-fields]"),planType=form.elements.planType;
function toggleUnit(){const on=planType.value==="unit";unitFields.hidden=!on;unitFields.disabled=!on;form.elements.unitName.required=on}
planType.onchange=toggleUnit;toggleUnit();
const inventory=document.createElement("fieldset");inventory.innerHTML='<legend>Otros materiales del catálogo</legend><label>Buscar material <input type="search" data-material-search></label><div data-material-list></div><p>Las cantidades sin especificar requieren revisión docente.</p>';form.querySelector('[name="avoid"]').closest("label").before(inventory);
const stock=new Map();
function studioMaterialPlan(game,entry,context){
 const m=materials(game);if(!m||!context)return {items:[],pending:true};
 const note=normalize(entry.note),items=[],stock=canonicalStock(context.stock);let pending=false;
 if(!stock)return {items:[],pending:true};
 for(const {kind} of m){const aliases={aro:"aros?",pelota:"(?:pelotas?|balon(?:es)?)",cono:"conos?(?! (?:chinos?|bajos?|planos?))",chino:"(?:conos? (?:chinos?|bajos?|planos?)|chinos?|setas?)",pica:"picas?",cuerda:"(?:cuerdas?|combas?)",banco:"bancos?(?: suecos?)?",colchoneta:"colchonetas?",raqueta:"raquetas?",porteria:"porterias?"};if(!Object.hasOwn(aliases,kind)){pending=true;continue}if(kind==="banco"&&/\bvallas?\b/.test(normalize(game.material))){pending=true;continue}const matches=[...note.matchAll(new RegExp("(?:^|[^\\w])(\\d+)\\s+"+aliases[kind]+"\\b","g"))].map(x=>Number(x[1]));const counts=[...new Set(matches)];if(counts.length!==1||counts[0]<1||counts[0]>Math.min(100,stock[kind]||0)){pending=true;continue}items.push({kind:kind==="pelota"?"balon":kind,n:counts[0]});}
 return {items,pending};
}
function materials(g){
 const raw=Array.isArray(g.material)?g.material.join(";"):String(g.material||"");
 const s=normalize(raw).replace(/[.]+$/,'').trim();
 if(/^(sin material|ninguno|ninguna)$/.test(s))return [];
 if(!s||/no especific|desconoc|opcional|materiales variados|\bo\b/.test(s))return null;
 const out=new Map(),numbers={un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
 // A slash between two equivalent names means a single family; explicit separate quantities remain additive.
 const text=s.replace(/\b(?:balon(?:es)?\s*\/\s*pelotas?|pelotas?\s*\/\s*balon(?:es)?)\b/g,"pelota")
             .replace(/\b(?:cuerdas?\s*\/\s*combas?|combas?\s*\/\s*cuerdas?)\b/g,"cuerda");
 for(const p of text.split(/[,;+/]|\s+y\s+/).map(x=>x.trim())){
   const m=p.match(/^(?:(\d+|un[ao]?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|varios|varias)\s+)?(.+)$/);
   if(!m||m[2].length>70||!/^[a-z0-9 -]+$/.test(m[2]))return null;
   const kind=materialKey(m[2]),n=m[1]&&/^\d+$/.test(m[1])?Number(m[1]):numbers[m[1]]||1;
   if(!kind||!Number.isSafeInteger(n)||n<1||n>100)return null;
   out.set(kind,(out.get(kind)||0)+n);
 }
 return [...out].map(([kind,n])=>({kind,n}));
}
function refreshMaterials(){const list=inventory.querySelector("[data-material-list]"),query=normalize(inventory.querySelector("[data-material-search]").value);const fromGames=games.flatMap(g=>(materials(g)||[]).map(x=>x.kind));const catalog=window.LudoCatalog?window.LudoCatalog.materials().map(m=>m.id==="balon"?"pelota":m.id):[];const names=[...new Set([...fromGames,...catalog])].filter(x=>!["aro","pelota"].includes(x)&&x.includes(query)).sort();list.replaceChildren();const labels=window.LudoCatalog?Object.fromEntries(window.LudoCatalog.materials().map(m=>[m.id==="balon"?"pelota":m.id,m.label])):{};for(const name of names.slice(0,140)){const row=document.createElement("label"),num=document.createElement("input"),req=document.createElement("input");num.type="number";num.min=0;num.max=100;num.value=stock.get(name)?.n||0;req.type="checkbox";req.checked=stock.get(name)?.required||false;const change=()=>stock.set(name,{n:Number(num.value)||0,required:req.checked});num.oninput=req.onchange=change;row.append((labels[name]||name)+" ("+name+") ",num," Obligatorio ",req);list.append(row)}if(names.length>140)list.append("Acota la búsqueda para ver más materiales.")}
inventory.querySelector("[data-material-search]").oninput=refreshMaterials;
new MutationObserver(()=>{if(!panel.closest("#ludoAiView").classList.contains("hidden"))refreshMaterials()}).observe(panel.closest("#ludoAiView"),{attributes:true,attributeFilter:["class"]});
function compatibleSpace(g,wanted){const x=normalize(g.space);if(!x||/acuatic|piscina|agua/.test(x))return false;const indoor=/aula|clase|interior|cerrado|gimnasio/.test(x),outdoor=/patio|pista|cancha|exterior|aire libre/.test(x);return wanted==="Exterior"?outdoor:wanted==="Interior"?indoor:false}
window.sessionEquipment=(game,students,stock,space)=>{
 stock=canonicalStock(stock);
 const parts=materials(game);
 if(!stock||!parts||!compatibleSpace(game,space)||parts.some(p=>!Object.hasOwn(stock,p.kind)||p.n>stock[p.kind]))return null;
 const plan=participationPlan(game,students,stock);
 if(!plan.feasible)return null;
 const counts={...plan.counts};
 for(const p of parts)counts[p.kind]=Math.max(counts[p.kind]||0,p.n);
 if(Object.entries(counts).some(([kind,n])=>!Number.isInteger(stock[kind])||n>stock[kind]))return null;
 return counts;
};
function organize(x,c){if(x.plan.grouping)return {grouping:x.plan.grouping,note:x.plan.note};const d=normalize(x.g.description),tags=normalize((x.g.groupings||[]).join(" "));const text=tags+" "+d;const n=c.students;const perGroup=/cada (?:grupo|equipo).{0,45}(?:un |una |1 )(?:aro|pelota|balon)|(?:un |una |1 )(?:aro|pelota|balon).{0,30}por (?:grupo|equipo)/.test(d);const groupRule=/grupos|equipos/.test(text)&&!/dos equipos|2 equipos|dos grupos|2 grupos/.test(d);if(perGroup&&groupRule&&x.m.length===1&&x.m[0].n===1){const kind=x.m[0].kind,k=Math.min(Math.ceil(n/5),c.stock[kind]||0,n);if(k>=2){const small=Math.floor(n/k),extra=n%k;return {grouping:k+" grupos: "+(extra?extra+" de "+(small+1)+" y "+(k-extra)+" de "+small:k+" de "+small),note:"Propuesta de adaptación: un "+kind+" por grupo ("+k+" en total). Confirmar que las reglas admiten grupos independientes."}}}if(n>=2&&/por parejas|en parejas/.test(d)&&!/equipos|grupos/.test(d)&&x.m.length===0){return {grouping:Math.max(0,Math.floor(n/2)-(n%2))+" parejas"+(n%2?" y un trío":""),note:"Si hay un trío, alternar roles sin excluir participantes."}}return {grouping:"Revisar organización original para "+n+" alumnos",note:"No se ha inferido un reparto fiable de alumnos y materiales; consultar las reglas originales."}}
const constraints=document.createElement("fieldset");
constraints.innerHTML=`<legend>Preferencias de la actividad</legend>
<label>Contenidos <input name="contents"></label>
<label>Edad orientativa <input type="number" min="5" max="14" name="age"></label>
<label>Intensidad principal <select name="effort"><option value="">Media o alta</option><option>Media</option><option>Alta</option></select></label>
<label>Agrupamiento preferido <input name="groups"></label>
<label>Incluir en la primera sesión (nombres exactos o ID separados por punto y coma)<input name="include"></label>
<label>Excluir (nombres exactos o ID separados por punto y coma)<input name="exclude"></label>`;
form.querySelector('button.primary').before(constraints);
function identifiers(raw){
 return String(raw).split(';').map(x=>x.trim()).filter(Boolean).map(term=>{
   const hits=games.filter(g=>String(g.id)===term||normalize(g.title)===normalize(term));
   if(hits.length!==1)throw Error('Usa un identificador de juego inequívoco para '+term);
   return hits[0].id;
 });
}
window.sessionGameSelection=(include,exclude,avoid)=>{
 const requiredIds=[...new Set(identifiers(include).map(String))];
 const excluded=new Set(identifiers(exclude).map(String));
 if(avoid){
   const recent=savedSessions.slice().sort((a,b)=>String(b.updatedAt||'').localeCompare(String(a.updatedAt||''))).slice(0,3);
   for(const s of recent)for(const g of s.games||[])excluded.add(String(typeof g==='string'?g:g.id));
 }
 if(requiredIds.some(id=>excluded.has(id)))throw Error('Un juego obligatorio está excluido o aparece entre los recientes.');
 return {requiredIds,excluded};
};
function editProposal(p,c,unique){
 const action=(title,fn)=>{
   const b=document.createElement('button');b.type='button';b.textContent=title;b.onclick=fn;return b;
 };
 const redraw=()=>{
   result.replaceChildren();
   for(const [index,s] of p.sessions.entries()){
     const block=document.createElement('details'),heading=document.createElement('summary');
     heading.textContent=s.name+' · '+s.duration+' min';
     block.open=p.sessions.length===1;
     block.append(heading);
     if(index>0)block.append(action('Subir sesión',()=>{
       p.sessions.splice(index,1);p.sessions.splice(index-1,0,s);p.units[0].sessionOrder=p.sessions.map(row=>row.id);redraw();
     }));
     for(const [slot,g] of s.games.entries()){
       const row=document.createElement('fieldset');
       const label=document.createElement('legend'),info=document.createElement('p');
       const describe=()=>{
         const game=games.find(x=>x.id===g.id);
         label.textContent=g.phase+' · '+game.title;
         info.textContent='Material original · '+game.material+' · Adaptación propuesta · '+g.note;
       };
       describe();
       const minutes=document.createElement('input'),grouping=document.createElement('input');
       minutes.type='number';minutes.min='1';minutes.max=s.duration;minutes.value=g.minutes;
       minutes.setAttribute('aria-label','Minutos');minutes.oninput=()=>g.minutes=minutes.valueAsNumber;
       grouping.value=g.grouping;grouping.setAttribute('aria-label','Agrupamiento');
       grouping.oninput=()=>g.grouping=grouping.value.trim();
       const change=action('Sustituir',()=>{
         try{
           const initialRecent=new Set([...c.recent,String(g.id)]);
           const excluded=new Set(initialRecent),coolUsed=new Set();
           if(unique)for(const other of p.sessions)if(other!==s)for(const x of other.games){
             const id=String(x.id);
             excluded.add(id);
             if(x.phase==='Vuelta a la calma')coolUsed.add(id);
             else initialRecent.add(id);
           }
           const next=choose(games,{...c,recent:excluded,initialRecent,coolUsed,
             mandatory:s.requiredGameIds,fixed:s.games.map((x,j)=>j===slot?null:x.id),
             repeatCool:unique&&c.repeatCool});
           Object.assign(g,{id:next[slot].id,note:next[slot].note,grouping:next[slot].grouping});
           grouping.value=g.grouping;describe();status.textContent='Sustitución pendiente de revisión.';
         }catch(err){status.textContent=err.message}
       });
       const lock=action('Bloquear',()=>{
         g.locked=!g.locked;change.disabled=g.locked;lock.textContent=change.disabled?'Desbloquear':'Bloquear';
       });
       if(g.locked){change.disabled=true;lock.textContent='Desbloquear'}
       if(s.requiredGameIds.includes(String(g.id))){g.locked=true;change.disabled=true;lock.disabled=true;lock.textContent='Obligatorio'}
       row.append(label,info,'Minutos ',minutes,' Agrupamiento ',grouping,change,lock);
       row.append(action('Abrir distribución en Studio',()=>{
         const game=games.find(x=>x.id===g.id);
         if(game)window.dispatchEvent(new CustomEvent('ludomundo:studio-layout',{detail:{
           gameId:String(g.id),students:s.students,grouping:g.grouping,materialPlan:studioMaterialPlan(game,g,s)
         }}));
       }));
       block.append(row);
     }
     result.append(block);
   }
 };
 redraw();
 const save=action('Guardar planificación',async()=>{
   if(proposal!==p||!checkPlan(p))return;
   document.querySelector('#dataToolsJson').value=JSON.stringify(p);
   if(await importChatImportData()){
     save.disabled=true;
     status.textContent=getSettings().token&&await syncNow()?'Confirmado por el NAS':'Copia local. Pendiente de confirmación del NAS.';
   }
 });
 review.after(save);save.dataset.planSave='';
}
function checkPlan(p){
 if(p.sessions.some(s=>s.games.some(g=>!Number.isInteger(g.minutes)||g.minutes<1||!g.grouping)||s.games.reduce((a,g)=>a+g.minutes,0)!==s.duration)){
   status.textContent='Revisa los agrupamientos y la suma de minutos de cada sesión.';return false;
 }
 try{
   for(const s of p.sessions)checkSavedPlan(s,p.sessions,p.units);
 }catch(error){status.textContent=error.message;return false}
 return true;
}
function choose(catalog,c){const roots=[...new Set(normalize(c.objectives).match(/\b(?:coordin\w*|cooper\w*|equilibr\w*|salt\w*|lanz\w*|recep\w*|desplaz\w*|agil\w*|ritm\w*|orient\w*|relaj\w*)/g)?.map(x=>x.slice(0,5))||[])];const gradeLabel=c.grade<=2?"1.º-2.º Primaria":c.grade<=4?"3.º-4.º Primaria":"5.º-6.º Primaria";const candidates=catalog.flatMap(g=>{const m=materials(g),d=normalize(g.description),age=ageBucket(g),int=intensityBucket(g);if(!m||!d||g.needsReview||["review","reference"].includes(g.visibility)||["page-review","fragment-review"].includes(g.kind)||!ageCompatible(g,gradeLabel)||!compatibleSpace(g,c.space)||m.some(x=>x.n>(c.stock[x.kind]||0)))return [];if(planningRisk(g))return [];const plan=participationPlan(g,c.students,c.stock);if(!plan.feasible)return [];const text=normalize(g.title+" "+g.description+" "+(g.objectives||""));return [{g,m,int,plan,score:(c.groups&&normalize(g.groupings).includes(normalize(c.groups))?8:0)+roots.reduce((n,t)=>n+(text.includes(t)?5:0),0)+(/parejas|simultane|todos a la vez/.test(d)?4:0)-(/fila|hilera|relevo|turno/.test(d)?8:0),motion:/corr|trote|desplaz|salt|caminar|pillar/.test(d),complexity:/estrateg|tactic|oposicion|adversari|decisi/.test(d)?2:/parejas|equipos|grupos/.test(d)?1:0}]});const slots=[{phase:"Calentamiento",minutes:c.warm},...Array.from({length:c.count-2},(_,i)=>({phase:"Parte principal",minutes:Math.floor(c.main/(c.count-2))+(i<c.main%(c.count-2)?1:0)})),{phase:"Vuelta a la calma",minutes:c.cool}];const pools=slots.map((s,slot)=>candidates.filter(x=>(!c.fixed?.[slot]||x.g.id===c.fixed[slot])&&(!c.effort||s.phase!=="Parte principal"||x.int===c.effort)&&(!c.recent.has(String(x.g.id))||(s.phase==="Vuelta a la calma"&&c.repeatCool&&c.coolUsed.has(String(x.g.id))&&!c.initialRecent.has(String(x.g.id))))&&(s.phase==="Calentamiento"?x.motion&&["Media","Baja"].includes(x.int):s.phase==="Parte principal"?["Media","Alta"].includes(x.int):x.int==="Baja")).sort((a,b)=>{const weight=x=>x.score+(s.phase==="Parte principal"?(c.stage==="Iniciación"?-3*x.complexity:c.stage==="Aplicación"?3*x.complexity:0):0);return weight(b)-weight(a)}));let best=null,visits=0;function walk(i,chosen,used,covered){if(++visits>60000)return false;if(i===slots.length){if(c.mandatory.every(id=>used.has(id))&&c.required.every(m=>covered.has(m))){best=chosen;return true}return false}const pool=pools[i].filter(x=>!used.has(x.g.id));const short=[...new Map([...pool.filter(x=>c.mandatory.includes(x.g.id)),...pool.slice(0,24),...c.required.flatMap(m=>pool.filter(x=>x.m.some(y=>y.kind===m)).slice(0,12))].map(x=>[x.g.id,x])).values()];for(const x of short)if(walk(i+1,[...chosen,x],new Set([...used,x.g.id]),new Set([...covered,...x.m.map(y=>y.kind)])))return true;return false}walk(0,[],new Set(),new Set());if(!best)throw Error("No se encontró una combinación con los criterios indicados. Candidatos por fase: "+pools.map(x=>x.length).join(", "));return best.map((x,i)=>({id:x.g.id,...slots[i],...organize(x,c),note:[organize(x,c).note,x.plan.grouping?"":x.plan.note,c.adapt].filter(Boolean).join(" ")}))}
form.onsubmit=e=>{e.preventDefault();proposal=null;panel.querySelector("[data-plan-save]")?.remove();review.hidden=true;result.replaceChildren();try{const f=new FormData(form),n=k=>Number(f.get(k)),c={mandatory:identifiers(f.get("include")),groups:f.get("groups"),effort:f.get("effort"),repeatCool:f.has("repeatCool"),grade:n("grade"),students:n("students"),count:n("count"),space:f.get("space"),warm:n("warm"),main:n("main"),cool:n("cool"),aro:n("hoops"),pelota:n("balls"),objectives:[f.get("objectives"),f.get("contents")].filter(Boolean).join(". "),adapt:String(f.get("adapt")),required:[...(f.has("requireHoops")?["aro"]:[]),...(f.has("requireBalls")?["pelota"]:[])],recent:new Set(f.has("avoid")?savedSessions.slice().sort((a,b)=>String(b.updatedAt||"").localeCompare(String(a.updatedAt||""))).slice(0,3).flatMap(s=>(s.games||[]).map(g=>String(typeof g==="string"?g:g.id))):[])};for(const id of identifiers(f.get("exclude")))c.recent.add(String(id));c.stock=Object.assign(Object.create(null),Object.fromEntries([...stock].map(([k,v])=>[k,v.n])),{aro:c.aro,pelota:c.pelota});c.required.push(...[...stock].filter(([k,v])=>v.required).map(([k])=>k));if(c.main<c.count-2||c.required.some(m=>!c.stock[m]))throw Error("Revisa tiempos y material obligatorio.");const isUnit=f.get("planType")==="unit",amount=isUnit?n("unitCount"):1,name=isUnit?String(f.get("unitName")).trim():"",unique=isUnit&&f.has("unique"),sequence=String(f.get("sequence")||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean);if(!Number.isInteger(amount)||amount<1||amount>30||(isUnit&&(!name||amount<2))||sequence.length>amount)throw Error("Revisa el nombre, número de sesiones y objetivos por sesión.");const unitId=isUnit?uid("unit"):"",sessions=[],used=new Set(c.recent),coolUsed=new Set();for(let i=0;i<amount;i++){const stage=!isUnit||f.get("progression")==="manual"?"":i===0?"Iniciación":i===amount-1?"Consolidación":i/amount<0.6?"Desarrollo":"Aplicación";const objective=[c.objectives,sequence[i]].filter(Boolean).join(". ");let entries;try{entries=choose(games,{...c,mandatory:i===0?c.mandatory:[],stage,objectives:objective,recent:unique?used:c.recent,repeatCool:unique&&f.has("repeatCool"),coolUsed,initialRecent:c.recent})}catch(err){throw Error("Sesión "+(i+1)+": "+err.message+". No se ha generado una unidad parcial.")}if(unique)entries.forEach(g=>{used.add(String(g.id));if(g.phase==="Vuelta a la calma")coolUsed.add(String(g.id))});sessions.push({
  planningVersion:1,planner:"local",grade:c.grade,space:c.space,stock:{...c.stock},
  requiredMaterials:[...c.required],requiredGameIds:i===0?c.mandatory.map(String):[],
  excludedGameIds:[...c.recent],id:uid("session"),unitId,name:isUnit?name+" · Sesión "+(i+1)+(stage?" · "+stage:""):"Sesión local · "+c.grade+".º Primaria",group:c.grade+".º Primaria",students:c.students,age:f.get("age"),contents:f.get("contents"),duration:c.warm+c.main+c.cool,objectives:objective,observations:[stage?"Etapa de la unidad: "+stage+". Revisar la adecuación de las tareas a esta etapa.":"",c.adapt].filter(Boolean).join(" "),games:entries})}const p={format:"ludomundo-chat-import-v1",units:isUnit?[{id:unitId,allowRepeat:!unique,repeatCool:unique&&c.repeatCool,name,objectives:f.get("objectives"),contents:f.get("contents"),grade:c.grade,space:c.space,adaptations:c.adapt,progression:f.get("progression")==="manual"?f.get("sequence"):"Iniciación, desarrollo, aplicación y consolidación",sessionOrder:sessions.map(row=>row.id)}]:[],sessions};validateChatImport(p);proposal=p;editProposal(p,c,unique);status.textContent=amount+" sesiones · "+sessions.reduce((sum,s)=>sum+s.duration,0)+" minutos · "+new Set(sessions.flatMap(s=>s.games.map(g=>String(g.id)))).size+" juegos distintos. Revisión pedagógica necesaria; no se ha guardado.";review.hidden=false}catch(e){status.textContent=e.message}};
review.onclick=()=>{if(proposal&&checkPlan(proposal)){document.querySelector("#dataToolsJson").value=JSON.stringify(proposal,null,2);document.querySelector("#dataToolsDialog").showModal()}};
})();