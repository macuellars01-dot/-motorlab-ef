/* LUDO Engine · materials — relaciones e interacciones universales entre
 * materiales y participantes (P3).
 *
 * Módulo puro y reutilizable, independiente de cualquier juego concreto y
 * compatible con los contratos existentes del motor:
 *   - consume el programa ludomundo.materials.v1 producido desde
 *     ludomundo.pedagogical.v1 por backend/pedagogical_materials.py;
 *   - reutiliza el catálogo central (catalog-studio.json) para comprobar la
 *     compatibilidad real material ↔ acción (coger, portar, conducir con
 *     implemento o pie, entregar, transportar entre varios, lanzar, golpear,
 *     recibir...) y las capacidades del motor realista;
 *   - simula posesión, posición, soporte y estado de cada material a lo
 *     largo de la línea temporal canónica 0–100 (sin inventar segundos):
 *       estados: placed, available, supported, held, carried, in_flight,
 *                 at_target, moved;
 *       relaciones: supports, rests_on, delimits, deliverable, conducted_with,
 *                 throws_to, strikes, obstacle;
 *   - deriva carryCues compatibles con el formato 3D existente
 *     ({player, from, to, coPlayer?}) a partir de la posesión simulada;
 *   - coordina con P1 (state.js): los eventos con `stateEvent` (impactos,
 *     goles, toques...) se inyectan como acontecimientos de estado y los
 *     eventos de actores eliminados/en espera o tras el fin no se aplican;
 *   - coordina con P2 (navigation.js): enruta las trayectorias de los
 *     participantes por la red espacial permitida si se aporta `space`.
 *
 * No usa red ni Gemini. No muta la escena de entrada. */
(function(global){
"use strict";
const api={};
const SCHEMA="ludomundo.materials.v1";
const ROLES=["station","obstacle","delimiter","goal","target","tool","ball","object","marker"];
const EVENT_TYPES=["place","pick","carry","deposit","conduct","deliver","co_carry",
 "throw","strike","receive","hit","support","release","move"];
const RELATION_TYPES=["supports","rests_on","delimits","deliverable","conducted_with",
 "throws_to","strikes","obstacle","other"];
const TRANSITION_KINDS=["possession","position","support","participant_state","impact","other"];
const STATUSES=["placed","available","supported","held","carried","in_flight","at_target","moved"];
const FREE_STATUSES=["placed","available","supported","at_target","moved"];
const SPECIAL_TARGETS=["circuito","zona","pista","equipo","jugadores","companero",
 "companera","siguiente","suelo","ground","meta","porteria","diana","actor"];
api.SCHEMA=SCHEMA;
api.ROLES=ROLES.slice();
api.EVENT_TYPES=EVENT_TYPES.slice();
api.RELATION_TYPES=RELATION_TYPES.slice();
api.TRANSITION_KINDS=TRANSITION_KINDS.slice();
api.STATUSES=STATUSES.slice();

function norm(s){return String(s===undefined||s===null?"":s).normalize("NFD")
 .replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();}
function isNum(v){return typeof v==="number"&&Number.isFinite(v);}
function isFree(st){return !!st&&FREE_STATUSES.indexOf(st.status)>=0;}

/* ── catálogo: LudoCatalog en navegador; catalog-studio.json en Node ── */
let _cat=null;
function loadCatalog(){
 if(_cat)return _cat;
 const g=global.LudoCatalog;
 if(g&&typeof g.material==="function"){
  _cat={material:id=>g.material(id)||null};
  return _cat;
 }
 let byId={};
 try{
  const fs=require("node:fs"),path=require("node:path");
  const here=path.dirname(typeof __filename!=="undefined"?__filename:".");
  const raw=JSON.parse(fs.readFileSync(path.join(here,"..","catalog-studio.json"),"utf8"));
  for(const m of raw.materials||[])byId[m.id]=m;
 }catch(e){byId={};}
 _cat={material:id=>byId[id]||null};
 return _cat;
}
api.reloadCatalog=function(){_cat=null;return loadCatalog();};
function matDef(kind){return kind?loadCatalog().material(kind):null;}
function actSet(def){return new Set((def&&def.compatibleActions)||[]);}
function gripSet(def){return new Set((def&&def.grips)||[]);}
function hasAny(set,arr){return arr.some(x=>set.has(x));}

/* ── validación estructural del programa ludomundo.materials.v1 ── */
api.validate=function(program){
 const errors=[];
 if(!program||typeof program!=="object"||program.schema!==SCHEMA)
  return {ok:false,errors:["Se esperaba el contrato "+SCHEMA+"."]};
 const actors=Array.isArray(program.actors)?program.actors:[];
 if(!Array.isArray(program.actors)||!actors.length||actors.some(a=>typeof a!=="string"||!a))
  errors.push("actors debe ser una lista no vacía de identificadores.");
 const actorSet=new Set(actors);
 const mats=Array.isArray(program.materials)?program.materials:[];
 if(!Array.isArray(program.materials))errors.push("materials debe ser una lista.");
 const matIds=new Set();
 for(const m of mats){
  if(!m||typeof m!=="object"||typeof m.id!=="string"||!m.id){errors.push("Material sin id válido.");continue;}
  if(matIds.has(m.id))errors.push("Material duplicado: "+m.id+".");
  matIds.add(m.id);
  if(ROLES.indexOf(m.role)<0)errors.push("Material "+m.id+": rol no válido ("+m.role+").");
  if(m.kind!==null&&m.kind!==undefined&&typeof m.kind!=="string")
   errors.push("Material "+m.id+": kind no válido.");
  if(m.relations!==undefined&&!Array.isArray(m.relations))
   errors.push("Material "+m.id+": relations debe ser una lista.");
  for(const r of m.relations||[]){
   if(!r||typeof r!=="object"||RELATION_TYPES.indexOf(r.type)<0||typeof r.target!=="string"||!r.target)
    errors.push("Material "+m.id+": relación no válida.");
  }
  if(m.initial!==undefined&&(typeof m.initial!=="object"||m.initial===null))
   errors.push("Material "+m.id+": initial no válido.");
 }
 for(const m of mats){
  if(!m||typeof m!=="object")continue;
  for(const r of m.relations||[]){
   if(r&&(r.type==="supports"||r.type==="rests_on")&&!matIds.has(r.target))
    errors.push("Material "+m.id+": la relación "+r.type+" apunta a un material inexistente ("+r.target+").");
  }
 }
 const events=Array.isArray(program.events)?program.events:[];
 if(!Array.isArray(program.events))errors.push("events debe ser una lista.");
 const evIds=new Set();
 for(const ev of events){
  if(!ev||typeof ev!=="object"||typeof ev.id!=="string"||!ev.id){errors.push("Evento sin id válido.");continue;}
  if(evIds.has(ev.id))errors.push("Evento duplicado: "+ev.id+".");
  evIds.add(ev.id);
  if(EVENT_TYPES.indexOf(ev.type)<0)errors.push("Evento "+ev.id+": tipo no válido ("+ev.type+").");
  if(typeof ev.actor!=="string"||!actorSet.has(ev.actor))
   errors.push("Evento "+ev.id+": actor desconocido ("+ev.actor+").");
  if(ev.material!==null&&ev.material!==undefined&&!matIds.has(ev.material))
   errors.push("Evento "+ev.id+": material desconocido ("+ev.material+").");
  if(ev.tool!==undefined&&ev.tool!==null&&!matIds.has(ev.tool))
   errors.push("Evento "+ev.id+": herramienta desconocida ("+ev.tool+").");
  if(ev.target!==undefined&&ev.target!==null){
   if(typeof ev.target!=="string"||!ev.target)errors.push("Evento "+ev.id+": destino no válido.");
   else if(["throw","strike","hit","place","deposit","support"].indexOf(ev.type)>=0){
    const ok=matIds.has(ev.target)||actorSet.has(ev.target)||SPECIAL_TARGETS.indexOf(ev.target)>=0;
    if(!ok)errors.push("Evento "+ev.id+": destino desconocido ("+ev.target+").");
   }
  }
  if(ev.targetMaterial!==undefined&&ev.targetMaterial!==null&&!matIds.has(ev.targetMaterial))
   errors.push("Evento "+ev.id+": targetMaterial desconocido.");
  if(ev.coActor!==undefined&&ev.coActor!==null&&(typeof ev.coActor!=="string"||!ev.coActor||ev.coActor===ev.actor))
   errors.push("Evento "+ev.id+": coActor no válido.");
  if(ev.toActor!==undefined&&ev.toActor!==null&&typeof ev.toActor!=="string")
   errors.push("Evento "+ev.id+": toActor no válido.");
  if(!isNum(ev.from)||!isNum(ev.to)||ev.from<0||ev.to>100||ev.from>=ev.to)
   errors.push("Evento "+ev.id+": intervalo no válido.");
  if(ev.type==="conduct"&&ev.style!==undefined&&["foot","racket_strike","strike"].indexOf(ev.style)<0)
   errors.push("Evento "+ev.id+": estilo de conducción no válido.");
  if(ev.contactMode!==undefined&&(ev.type!=="conduct"||ev.contactMode!=="control"||
     !["foot","racket_strike","strike"].includes(ev.style)||
     (ev.style==="foot"?!!ev.tool:!ev.tool)||ev.tool===ev.material))
   errors.push("Evento "+ev.id+": control explícito requiere estilo y herramienta compatibles.");
  if(ev.type==="throw"&&ev.style!==undefined&&["throw","kick"].indexOf(ev.style)<0)
   errors.push("Evento "+ev.id+": estilo de lanzamiento no válido.");
 }
 const motions=Array.isArray(program.motions)?program.motions:[];
 if(!Array.isArray(program.motions))errors.push("motions debe ser una lista.");
 for(const mo of motions){
  if(!mo||typeof mo!=="object"||typeof mo.id!=="string"||!mo.id){errors.push("Movimiento sin id válido.");continue;}
  if(typeof mo.actor!=="string"||!actorSet.has(mo.actor))
   errors.push("Movimiento "+mo.id+": actor desconocido.");
  if(!isNum(mo.from)||!isNum(mo.to)||mo.from<0||mo.to>100||mo.from>=mo.to)
   errors.push("Movimiento "+mo.id+": intervalo no válido.");
 }
 const linkIds=new Set([...evIds,...motions.map(m=>m&&m.id).filter(Boolean)]);
 const interactions=Array.isArray(program.interactions)?program.interactions:[];
 if(!Array.isArray(program.interactions))errors.push("interactions debe ser una lista.");
 for(const it of interactions){
  if(!it||typeof it!=="object"||typeof it.id!=="string"||!it.id){errors.push("Interacción sin id válido.");continue;}
  if(it.linkedEvent!==null&&it.linkedEvent!==undefined&&!linkIds.has(it.linkedEvent))
   errors.push("Interacción "+it.id+": linkedEvent inexistente ("+it.linkedEvent+").");
 }
 const transitions=Array.isArray(program.transitions)?program.transitions:[];
 if(!Array.isArray(program.transitions))errors.push("transitions debe ser una lista.");
 for(const tr of transitions){
  if(!tr||typeof tr!=="object"||typeof tr.id!=="string"||!tr.id){errors.push("Transición sin id válido.");continue;}
  if(TRANSITION_KINDS.indexOf(tr.kind)<0)errors.push("Transición "+tr.id+": kind no válido.");
  if(tr.linkedEvent!==null&&tr.linkedEvent!==undefined&&!linkIds.has(tr.linkedEvent))
   errors.push("Transición "+tr.id+": linkedEvent inexistente ("+tr.linkedEvent+").");
 }
 if(program.timing!==undefined&&["canonico_por_pasos","sin_secuencia"].indexOf(program.timing)<0)
  errors.push("timing no válido.");
 return {ok:errors.length===0,errors};
};

/* ── compatibilidad material ↔ acción según el catálogo central ── */
api.compatibility=function(program){
 const v=api.validate(program);
 if(!v.ok)return {ok:false,gaps:v.errors.map(e=>({event:null,material:null,reason:"programa_invalido",message:e})),checked:0};
 const matById=new Map((program.materials||[]).map(m=>[m.id,m]));
 const gaps=[];let checked=0;
 const gap=(ev,reason,message)=>gaps.push({event:ev.id,material:ev.material||null,reason,message});
 const defOf=id=>{const m=matById.get(id);return m?matDef(m.kind):null;};
 for(const ev of program.events||[]){
  checked++;
  if(ev.type==="hit"){
   if(ev.targetMaterial&&!defOf(ev.targetMaterial))
    gap(ev,"material_no_catalogo","El material «"+ev.targetMaterial+"» no está en el catálogo.");
   continue;
  }
  if(ev.type==="move"){
   if(ev.material&&!defOf(ev.material))
    gap(ev,"material_no_catalogo","El material «"+ev.material+"» no está en el catálogo.");
   continue;
  }
  if(ev.type==="place"||ev.type==="support"){
   if(ev.material&&!defOf(ev.material))
    gap(ev,"material_no_catalogo","El material «"+ev.material+"» no está en el catálogo.");
   continue;
  }
  if(!ev.material){
   gap(ev,"material_requerido","El evento «"+ev.id+"» necesita un material.");
   continue;
  }
  const def=defOf(ev.material);
  if(!def){gap(ev,"material_no_catalogo","El material «"+ev.material+"» no está en el catálogo.");continue;}
  const A=actSet(def),G=gripSet(def);
  if(["pick","deposit","release","carry"].indexOf(ev.type)>=0){
   if(ev.type==="release"&&def.carryable&&A.has("group_carry")&&
      program.events.some(e=>e.type==="co_carry"&&e.material===ev.material&&e.actor===ev.actor&&e.to===ev.from))continue;
   if(!hasAny(A,["pick","grab","grab_both","carry_walk","carry_run","throw","catch","bounce","dribble","roll","wear_bib"]))
    gap(ev,"accion_no_compatible","El material «"+ev.material+"» no permite «"+ev.type+"» según el catálogo.");
  }else if(ev.type==="deliver"){
   if(!hasAny(A,["grab","grab_both","carry_walk","carry_run","pick","throw","catch"]))
    gap(ev,"entrega_no_compatible","El material «"+ev.material+"» no se puede entregar según el catálogo.");
  }else if(ev.type==="co_carry"){
   if(!A.has("group_carry"))
    gap(ev,"transporte_cooperativo_no_compatible","El material «"+ev.material+"» no admite transporte cooperativo (group_carry).");
  }else if(ev.type==="conduct"){
   const style=ev.style||(ev.tool?"racket_strike":"foot");
   if(ev.tool){
    const tdef=defOf(ev.tool);
    if(!tdef)gap(ev,"herramienta_no_catalogo","La herramienta «"+ev.tool+"» no está en el catálogo.");
    else{
     const TA=actSet(tdef);
     const ok=style==="racket_strike"?(TA.has("racket_strike")||TA.has("strike")):(TA.has("strike")||TA.has("racket_strike"));
     if(!ok)gap(ev,"herramienta_no_conduce","El material «"+ev.tool+"» no permite conducir/golpear («"+style+"»).");
    }
    if(!(hasAny(A,["kick","dribble","bounce","roll","racket_strike","strike"])||G.has("raqueta")||G.has("pie")))
     gap(ev,"conduccion_no_compatible","El material «"+ev.material+"» no se puede conducir con herramienta.");
   }else{
    if(!(hasAny(A,["kick","dribble","bounce","roll"])||G.has("pie")))
     gap(ev,"conduccion_pie_no_compatible","El material «"+ev.material+"» no se puede conducir con el pie.");
   }
  }else if(ev.type==="throw"){
   const style=ev.style||"throw";
   const ok=style==="kick"?(A.has("kick")||hasAny(G,["pie"])):A.has("throw");
   if(!ok)gap(ev,"lanzamiento_no_compatible","El material «"+ev.material+"» no permite «"+style+"» según el catálogo.");
   if(ev.tool){
    const tdef=defOf(ev.tool);
    if(!tdef)gap(ev,"herramienta_no_catalogo","La herramienta «"+ev.tool+"» no está en el catálogo.");
    else if(!(actSet(tdef).has("throw")||actSet(tdef).has("racket_strike")))
     gap(ev,"herramienta_no_lanza","La herramienta «"+ev.tool+"» no permite lanzar.");
   }
  }else if(ev.type==="strike"){
   const style=ev.style||"strike";
   if(ev.tool){
    const tdef=defOf(ev.tool);
    if(!tdef)gap(ev,"herramienta_no_catalogo","La herramienta «"+ev.tool+"» no está en el catálogo.");
    else{
     const TA=actSet(tdef);
     const ok=style==="racket_strike"?(TA.has("racket_strike")||TA.has("strike")):
      style==="hand"?(TA.has("strike")||TA.has("grab")||TA.has("grab_both")):(TA.has("strike")||TA.has("racket_strike")||TA.has("kick"));
     if(!ok)gap(ev,"herramienta_no_golpea","El material «"+ev.tool+"» no permite golpear («"+style+"»).");
    }
   }else if(!hasAny(A,["strike","racket_strike","kick","throw"])){
    gap(ev,"golpeo_no_compatible","El material «"+ev.material+"» no permite golpear según el catálogo.");
   }
  }else if(ev.type==="receive"){
   if(!hasAny(A,["catch","grab","pick","grab_both"]))
    gap(ev,"recepcion_no_compatible","El material «"+ev.material+"» no se puede recibir/atrapar.");
  }
 }
 return {ok:gaps.length===0,gaps,checked};
};

function initialState(program){
 const states={};
 for(const m of program.materials||[]){
  const base=(m.initial&&m.initial.status)||((m.role==="ball"||m.role==="tool")?"available":"placed");
  states[m.id]={id:m.id,kind:m.kind||null,role:m.role,status:base,
   holder:null,coHolders:[],restsOn:(m.initial&&m.initial.restsOn)||null,
   site:(m.initial&&m.initial.site)||null,history:[]};
 }
 return states;
}
api.initialState=initialState;

/* ── simulación temporal de posesión/posición/estado ── */
api.simulate=function(program,opts){
 opts=opts||{};
 const v=api.validate(program);
 if(!v.ok)throw Error("Programa de materiales no válido: "+v.errors.join(" "));
 const actorSet=new Set(program.actors||[]);
 const matIds=new Set((program.materials||[]).map(m=>m.id));
 const states=initialState(program);
 const history=[];
 const controls=[];
 const issues=[];
 const records=[];
 function same(a,b){
  if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((x,i)=>x===b[i]);
  return a===b;
 }
 function change(rec,matId,at,kind,from,to){
  const st=states[matId];if(!st)return;
  if(same(from,to))return;
  const value=Array.isArray(to)?to.slice():to;
  st[kind]=value;
  const before=Array.isArray(from)?from.slice():from;
  const entry={at,event:rec.id,material:matId,change:kind,from:before,to:Array.isArray(value)?value.slice():value};
  st.history.push(entry);
  history.push(entry);
  (rec.changes=rec.changes||[]).push(entry);
 }
 function resolveActor(actor,ref){
  if(!ref)return null;
  if(actorSet.has(ref)&&ref!==actor)return ref;
  const n=norm(ref);
  if(n==="companero"||n==="companera"||n==="siguiente"||n==="relevo"||n==="compañero"){
   if(typeof opts.nextOf==="function"){
    const r=opts.nextOf(actor,ref);
    if(r&&r!==actor)return r;
   }
   const others=(program.actors||[]).filter(a=>a!==actor);
   if(others.length)return others[0];
   if(actorSet.has("companero")&&actor!=="companero")return "companero";
   return null;
  }
  for(const a of program.actors||[]){
   if(a!==actor&&(norm(a)===n||n.indexOf(norm(a))>=0))return a;
  }
  return null;
 }
 function release(rec,st,at,status){
  change(rec,st.id,at,"holder",st.holder,null);
  change(rec,st.id,at,"coHolders",st.coHolders.slice(),[]);
  change(rec,st.id,at,"status",st.status,status);
 }
 function landAt(spec,rec,at){
  const mat=spec.material;if(!mat||!states[mat])return;
  const st=states[mat],target=spec.target;
  if(target&&matIds.has(target)&&target!==mat){
   const tst=states[target];
   change(rec,mat,at,"holder",st.holder,null);
   change(rec,mat,at,"coHolders",st.coHolders.slice(),[]);
   change(rec,mat,at,"restsOn",st.restsOn,target);
   change(rec,mat,at,"status",st.status,(tst.role==="goal"||tst.role==="target")?"at_target":"supported");
   rec.landedOn=target;
  }else if(target&&actorSet.has(target)&&target!==spec.actor){
   change(rec,mat,at,"holder",st.holder,target);
   change(rec,mat,at,"coHolders",st.coHolders.slice(),[]);
   change(rec,mat,at,"restsOn",st.restsOn,null);
   change(rec,mat,at,"status",st.status,"held");
   rec.recipient=target;
  }else{
   change(rec,mat,at,"holder",st.holder,null);
   change(rec,mat,at,"coHolders",st.coHolders.slice(),[]);
   change(rec,mat,at,"restsOn",st.restsOn,null);
   change(rec,mat,at,"status",st.status,"placed");
   change(rec,mat,at,"site",st.site,(typeof target==="string"&&target)?target:"ground");
   rec.landedOn=(typeof target==="string"&&target)?target:"ground";
  }
 }
 const sorted=(program.events||[]).map((ev,i)=>({ev,i}))
  .sort((a,b)=>(a.ev.from-b.ev.from)||(a.i-b.i)||String(a.ev.id).localeCompare(String(b.ev.id)));
 const until=Number.isFinite(opts.until)?Number(opts.until):Infinity;
 for(const {ev} of sorted){
  const rec={id:ev.id,type:ev.type,actor:ev.actor,material:ev.material===undefined?null:ev.material,
   from:ev.from,to:ev.to,action:ev.action||null,stateEvent:ev.stateEvent||null,
   applied:true,reason:null,changes:[]};
  records.push(rec);
  if(ev.from>=until){rec.applied=false;rec.reason="after_horizon";issues.push({event:ev.id,at:ev.from,reason:"after_horizon"});continue;}
  if(typeof opts.canAct==="function"&&opts.canAct(ev,ev.from)===false){
   rec.applied=false;rec.reason="actor_no_disponible";
   issues.push({event:ev.id,at:ev.from,reason:"actor_no_disponible"});continue;
  }
  const fail=reason=>{rec.applied=false;rec.reason=reason;issues.push({event:ev.id,at:ev.from,reason});};
  // Un material controlado o su herramienta no se pueden tomar, entregar ni
  // usar para otra interacción mientras dure el contacto declarado.
  const refs=[ev.material,ev.tool,ev.targetMaterial,ev.target].filter(Boolean);
  if(controls.some(c=>ev.from<c.to&&c.from<ev.to&&
     ((ev.contactMode==="control"&&ev.actor===c.actor)||refs.includes(c.material)||(c.tool&&refs.includes(c.tool)&&
      !(ev.type==="carry"&&ev.actor===c.actor&&ev.material===c.tool))))) {
   fail("material_bajo_control");continue;
  }
  const st=ev.material?states[ev.material]:null;
  switch(ev.type){
   case "pick":{
    if(!st)break;
    if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
    change(rec,st.id,ev.to,"holder",st.holder,ev.actor);
    change(rec,st.id,ev.to,"coHolders",st.coHolders.slice(),[]);
    change(rec,st.id,ev.to,"restsOn",st.restsOn,null);
    change(rec,st.id,ev.to,"status",st.status,"held");
    break;
   }
   case "carry":{
    if(!st){fail("material_requerido");break;}
    if(st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail(st.holder?"material_en_poder_de_otro":"material_no_sujeto");break;}
    change(rec,st.id,ev.to,"status",st.status,"carried");
    break;
   }
   case "conduct":{
    if(!st){fail("material_requerido");break;}
    if(ev.contactMode==="control"){
     if(st.holder||st.coHolders.length){fail("material_sujeto_no_controlable");break;}
     if(ev.tool&&states[ev.tool].holder!==ev.actor&&states[ev.tool].coHolders.indexOf(ev.actor)<0){fail("herramienta_no_sujeta");break;}
     const conflicting=(program.events||[]).some(other=>other!==ev&&other.from<ev.to&&ev.from<other.to&&
      records.some(r=>r.id===other.id&&r.applied)&&
      ([other.material,other.tool,other.targetMaterial,other.target].includes(ev.material)||
       (ev.tool&&[other.material,other.tool,other.targetMaterial,other.target].includes(ev.tool)&&
        !(other.type==="carry"&&other.actor===ev.actor&&other.material===ev.tool))));
     if(conflicting){fail("material_bajo_control");break;}
     change(rec,st.id,ev.from,"restsOn",st.restsOn,null);
     change(rec,st.id,ev.from,"status",st.status,"moved");
     change(rec,st.id,ev.from,"site",st.site,null);
     controls.push({event:ev.id,actor:ev.actor,material:ev.material,tool:ev.tool||null,
      style:ev.style,from:ev.from,to:Math.min(ev.to,until)});
     break;
    }
    if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
    if(ev.tool&&states[ev.tool]){
     const tst=states[ev.tool];
     if(tst.holder&&tst.holder!==ev.actor&&tst.coHolders.indexOf(ev.actor)<0){fail("herramienta_en_poder_de_otro");break;}
     if(tst.holder!==ev.actor){
      change(rec,tst.id,ev.from,"holder",tst.holder,ev.actor);
      change(rec,tst.id,ev.from,"coHolders",tst.coHolders.slice(),[]);
      change(rec,tst.id,ev.from,"restsOn",tst.restsOn,null);
      change(rec,tst.id,ev.from,"status",tst.status,"held");
      rec.implicitTool=true;
     }
    }
    if(st.holder!==ev.actor||st.coHolders.length){
     change(rec,st.id,ev.from,"holder",st.holder,ev.actor);
     change(rec,st.id,ev.from,"coHolders",st.coHolders.slice(),[]);
     change(rec,st.id,ev.from,"restsOn",st.restsOn,null);
     change(rec,st.id,ev.from,"status",st.status,"carried");
    }else{
     change(rec,st.id,ev.from,"status",st.status,"carried");
    }
    break;
   }
   case "deliver":{
    if(!st){fail("material_requerido");break;}
    if(st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_no_sujeto");break;}
    const ref=ev.toActor||ev.target||"siguiente";
    const recipient=resolveActor(ev.actor,ref);
    if(!recipient||recipient===ev.actor){fail("destinatario_no_resuelto");break;}
    change(rec,st.id,ev.to,"holder",st.holder,recipient);
    change(rec,st.id,ev.to,"coHolders",st.coHolders.slice(),[]);
    change(rec,st.id,ev.to,"restsOn",st.restsOn,null);
    change(rec,st.id,ev.to,"status",st.status,"held");
    rec.recipient=recipient;rec.transferRef=ref;
    break;
   }
   case "co_carry":{
    if(!st){fail("material_requerido");break;}
    const co=resolveActor(ev.actor,ev.coActor||ev.target||"companero");
    if(!co||co===ev.actor){fail("companero_no_resuelto");break;}
    if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
    change(rec,st.id,ev.from,"holder",st.holder,ev.actor);
    change(rec,st.id,ev.from,"coHolders",st.coHolders.slice(),[co]);
    change(rec,st.id,ev.from,"restsOn",st.restsOn,null);
    change(rec,st.id,ev.from,"status",st.status,"carried");
    rec.coActor=co;
    break;
   }
   case "throw":{
    if(!st){fail("material_requerido");break;}
    // Un chute puede golpear un móvil libre (p. ej. apoyado en una estación)
    // sin recogerlo antes; un lanzamiento con la mano exige tenerlo.
    if(ev.style==="kick"){
     if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
    }else if(st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_no_sujeto");break;}
    // La posesión se mantiene durante la preparación del gesto y el móvil
    // sale a mitad de la ventana del lanzamiento; aterriza al completarse.
    const at=ev.from+(ev.to-ev.from)/2;
    release(rec,st,at,"in_flight");
    landAt({material:ev.material,target:ev.target,actor:ev.actor},rec,ev.to);
    break;
   }
   case "strike":{
    if(ev.tool&&states[ev.tool]){
     const tst=states[ev.tool];
     if(tst.holder&&tst.holder!==ev.actor&&tst.coHolders.indexOf(ev.actor)<0){fail("herramienta_en_poder_de_otro");break;}
    }
    if(st){
     if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
     const at=ev.from+(ev.to-ev.from)/2;
     release(rec,st,at,"in_flight");
    }
    if(ev.tool&&states[ev.tool]){
     const tst=states[ev.tool];
     if(tst.holder!==ev.actor){
      change(rec,tst.id,ev.from,"holder",tst.holder,ev.actor);
      change(rec,tst.id,ev.from,"coHolders",tst.coHolders.slice(),[]);
      change(rec,tst.id,ev.from,"restsOn",tst.restsOn,null);
      change(rec,tst.id,ev.from,"status",tst.status,"held");
     }
    }
    landAt({material:ev.material,target:ev.target,actor:ev.actor},rec,ev.to);
    break;
   }
   case "receive":{
    if(!st){fail("material_requerido");break;}
    if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
    rec.fromHolder=st.holder;
    change(rec,st.id,ev.to,"holder",st.holder,ev.actor);
    change(rec,st.id,ev.to,"coHolders",st.coHolders.slice(),[]);
    change(rec,st.id,ev.to,"restsOn",st.restsOn,null);
    change(rec,st.id,ev.to,"status",st.status,"held");
    break;
   }
   case "hit":{
    if(st){
     if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
     release(rec,st,ev.from,"in_flight");
     landAt({material:ev.material,target:ev.targetMaterial||ev.target,actor:ev.actor},rec,ev.to);
    }else if(ev.targetMaterial){
     const tst=states[ev.targetMaterial];
     if(!tst){fail("material_requerido");break;}
     rec.hitMaterial=ev.targetMaterial;
    }
    if(ev.target&&actorSet.has(ev.target))rec.hitTarget=ev.target;
    break;
   }
   case "support":{
    if(st){
     if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
     if(st.holder!==ev.actor){
      change(rec,st.id,ev.from,"holder",st.holder,ev.actor);
      change(rec,st.id,ev.from,"coHolders",st.coHolders.slice(),[]);
      change(rec,st.id,ev.from,"restsOn",st.restsOn,null);
      change(rec,st.id,ev.from,"status",st.status,"held");
     }
    }
    if(ev.target&&matIds.has(ev.target)&&ev.target!==ev.material){
     const tst=states[ev.target];
     if(tst){
      change(rec,tst.id,ev.to,"holder",tst.holder,null);
      change(rec,tst.id,ev.to,"coHolders",tst.coHolders.slice(),[]);
      change(rec,tst.id,ev.to,"restsOn",tst.restsOn,ev.material);
      change(rec,tst.id,ev.to,"status",tst.status,"supported");
      rec.supports=ev.target;
     }
    }
    break;
   }
   case "place":{
    if(!st){fail("material_requerido");break;}
    if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
    const target=ev.target&&matIds.has(ev.target)?ev.target:null;
    change(rec,st.id,ev.to,"holder",st.holder,null);
    change(rec,st.id,ev.to,"coHolders",st.coHolders.slice(),[]);
    if(target){
     const tst=states[target];
     change(rec,st.id,ev.to,"restsOn",st.restsOn,target);
     change(rec,st.id,ev.to,"status",st.status,tst&&tst.role==="station"?"supported":"placed");
    }else{
     change(rec,st.id,ev.to,"restsOn",st.restsOn,null);
     change(rec,st.id,ev.to,"status",st.status,"placed");
     if(ev.target)change(rec,st.id,ev.to,"site",st.site,ev.target);
    }
    rec.placedAt=target||ev.target||null;
    break;
   }
   case "deposit":{
    if(!st){fail("material_requerido");break;}
    if(st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_no_sujeto");break;}
    const target=ev.target&&matIds.has(ev.target)?ev.target:null;
    change(rec,st.id,ev.to,"holder",st.holder,null);
    change(rec,st.id,ev.to,"coHolders",st.coHolders.slice(),[]);
    if(target){
     const tst=states[target];
     change(rec,st.id,ev.to,"restsOn",st.restsOn,target);
     change(rec,st.id,ev.to,"status",st.status,tst&&tst.role==="station"?"supported":"placed");
     rec.depositedAt=target;
    }else{
     change(rec,st.id,ev.to,"restsOn",st.restsOn,null);
     change(rec,st.id,ev.to,"status",st.status,"placed");
     if(ev.target)change(rec,st.id,ev.to,"site",st.site,ev.target);
     rec.depositedAt=ev.target||"ground";
    }
    break;
   }
   case "release":{
    if(!st){fail("material_requerido");break;}
    if(st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_no_sujeto");break;}
    change(rec,st.id,ev.to,"holder",st.holder,null);
    change(rec,st.id,ev.to,"coHolders",st.coHolders.slice(),[]);
    change(rec,st.id,ev.to,"restsOn",st.restsOn,null);
    change(rec,st.id,ev.to,"status",st.status,"placed");
    break;
   }
   case "move":{
    if(st){
     if(st.holder&&st.holder!==ev.actor&&st.coHolders.indexOf(ev.actor)<0){fail("material_en_poder_de_otro");break;}
     change(rec,st.id,ev.to,"site",st.site,ev.target||st.site);
     if(!st.holder)change(rec,st.id,ev.to,"status",st.status,st.status==="supported"?"supported":"placed");
     rec.movedTo=ev.target||null;
    }
    break;
   }
   default:fail("tipo_no_soportado");
  }
  if(rec.applied&&ev.type!=="hit"&&ev.type!=="support"&&!ev.material)rec.note="sin_material";
 }

 // Segmentos de posesión para carryCues: [from,to) con holder (y coHolder).
 const segments={};
 for(const m of program.materials||[]){
  const st=states[m.id];
  const times=[...new Set(st.history.map(h=>h.at).filter(t=>isNum(t)&&t>=0))].sort((a,b)=>a-b);
  const cur={holder:null,coHolder:null,status:states[m.id].status};
  const apply=t=>{
   for(const h of st.history){
    if(h.at!==t)continue;
    if(h.change==="holder")cur.holder=h.to;
    if(h.change==="coHolders")cur.coHolder=(h.to&&h.to.length)?h.to[0]:null;
    if(h.change==="status")cur.status=h.to;
   }
  };
  const segs=[];let cursor=0;
  apply(0);
  for(const t of times){
   if(t<=0)continue;
   if(cur.holder&&t>cursor)segs.push({from:cursor,to:t,holder:cur.holder,coHolder:cur.coHolder});
   apply(t);cursor=t;
  }
  if(cur.holder&&100>cursor)segs.push({from:cursor,to:100,holder:cur.holder,coHolder:cur.coHolder});
  segments[m.id]=segs;
 }

 // Transiciones que delegan en el estado del participante (P1) o lo afectan.
 const delegated=[];
 for(const tr of program.transitions||[]){
  if(!tr||!tr.linkedEvent)continue;
  const rec=records.find(r=>r.id===tr.linkedEvent);
  if(!rec||!rec.applied)continue;
  if(tr.kind==="participant_state"||tr.delegatedToState){
   delegated.push({transitionId:tr.id,event:tr.event,kind:tr.kind,action:rec.action,
    actor:rec.actor,target:rec.target||rec.hitTarget||null,
    targetMaterial:tr.targetMaterial||rec.targetMaterial||null,
    at:rec.to,stateEvent:rec.stateEvent||tr.event,sourceEvent:rec.id});
  }
 }

 return {ok:issues.length===0,issues,events:records,states,history,segments,controls,delegated};
};

/* ── utilidades de integración con la escena ── */
function polySlice(pts,f){
 if(f<=0)return [{x:pts[0].x,y:pts[0].y}];
 if(f>=1)return pts.map(p=>({x:p.x,y:p.y}));
 let total=0;const lens=[];
 for(let i=0;i<pts.length-1;i++){const l=Math.hypot(pts[i+1].x-pts[i].x,pts[i+1].y-pts[i].y);lens.push(l);total+=l;}
 let target=total*f,acc=0;const out=[{x:pts[0].x,y:pts[0].y}];
 for(let i=0;i<lens.length;i++){
  const l=lens[i];
  if(acc+l>=target&&l>0){
   const k=(target-acc)/l;
   out.push({x:pts[i].x+(pts[i+1].x-pts[i].x)*k,y:pts[i].y+(pts[i+1].y-pts[i].y)*k});
   return out;
  }
  acc+=l;out.push({x:pts[i+1].x,y:pts[i+1].y});
 }
 return out;
}
function trimStudentTo(o,stopAt,startDefault,endDefault){
 const start=Number.isFinite(Number(o.start))?Number(o.start):(Number.isFinite(Number(startDefault))?Number(startDefault):0);
 const end=Number.isFinite(Number(o.end))?Number(o.end):(Number.isFinite(Number(endDefault))?Number(endDefault):100);
 if(stopAt>=end)return;
 if(stopAt<=start){o.path=[];return;}
 const f=(stopAt-start)/(end-start);
 const pts=[{x:o.x,y:o.y}].concat(o.path||[]);
 o.path=polySlice(pts,f).slice(1);
 o.end=stopAt;
}

/** Aplica el programa de materiales a una escena real del motor.
 * opts: {stateProgram?, stateEvents?, until?, roles?, roleOf?, defaultRole?,
 *        space?, radius?, maxSnap?, start?, participants?, actorToParticipant?,
 *        nextParticipant?, materialStateEvents?}.
 * Sin `stateProgram`/`space` aplica solo P3; con ellos coordina P1+P2+P3.
 * Devuelve una escena nueva (la entrada no se muta) y la traza completa. */
api.applyToScene=function(scene,program,opts){
 opts=opts||{};
 const source=Array.isArray(scene)?scene:(scene&&Array.isArray(scene.objects)?scene.objects:null);
 if(!source)throw Error("Escena no válida para aplicar materiales.");
 const v=api.validate(program);
 if(!v.ok)throw Error("Programa de materiales no válido: "+v.errors.join(" "));
 let objects=source.map(o=>{
  if(!o)return o;
  const clone={...o};
  if(o.kind==="alumno"){
   clone.path=(o.path||[]).map(p=>({...p}));
   clone.motionCues=(o.motionCues||[]).map(c=>({...c}));
  }else if(Array.isArray(o.carryCues))clone.carryCues=o.carryCues.map(c=>({...c}));
  return clone;
 });
 const students=objects.filter(o=>o&&o.kind==="alumno");
 const notices=[];
 const participants=Array.isArray(opts.participants)?
  opts.participants.map(p=>({id:p.id,role:p.role})):
  students.map(o=>({id:o.id,role:opts.roles&&opts.roles[o.id]!==undefined?opts.roles[o.id]:
   (o.role!==undefined?o.role:(opts.defaultRole!==undefined?opts.defaultRole:undefined))}));
 const programActors=program.actors||[];
 const byRole=new Map();
 for(const p of participants){
  if(p.role===undefined||p.role===null)continue;
  const k=norm(p.role);
  if(!byRole.has(k))byRole.set(k,[]);
  byRole.get(k).push(p.id);
 }
 const roleDeclared=participants.some(p=>p.role!==undefined&&p.role!==null);
 if(!roleDeclared){
  programActors.forEach((a,i)=>{if(i<participants.length)byRole.set(norm(a),[participants[i].id]);});
 }
 const actorPid={};
 for(const a of programActors){
  // El compilador puede vincular instancias que comparten un rol P1.
  if(opts.actorMap&&Object.hasOwn(opts.actorMap,a)){
   const pid=opts.actorMap[a];
   if(!participants.some(p=>String(p.id)===String(pid)))throw Error("Participante no encontrado para actor "+a);
   actorPid[a]=pid;
   continue;
  }
  const list=byRole.get(norm(a));
  if(list&&list.length)actorPid[a]=list[0];
 }
 function nextPid(actorRole,ref,fromPid){
  if(typeof opts.nextParticipant==="function"){
   const r=opts.nextParticipant(actorRole,ref,participants,fromPid);
   if(r!==undefined&&r!==null)return r;
  }
  if(typeof opts.actorToParticipant==="function"){
   const r=opts.actorToParticipant(actorRole,ref,participants);
   if(r!==undefined&&r!==null)return r;
  }
  const idx=participants.findIndex(p=>String(p.id)===String(fromPid));
  if(idx>=0&&participants.length>1)return participants[(idx+1)%participants.length].id;
  return participants.length?participants[0].id:null;
 }

 // ── P1: estados por participante (opcional) ──
 const S=global.LudoEngine&&global.LudoEngine.state;
 const stateProgram=opts.stateProgram||null;
 if(stateProgram&&!S)throw Error("Se necesita LudoEngine.state para integrar estados.");
 const baseEvents=Array.isArray(opts.stateEvents)?opts.stateEvents.map(e=>({...e})):[];
 const rolesForP1={};for(const p of participants)if(p.role!==undefined&&p.role!==null)rolesForP1[p.id]=p.role;
 function p1Filter(events,untilT){
  if(!stateProgram||!students.length)return null;
  const m=S.create(stateProgram,participants.map(p=>({id:p.id,role:p.role!==undefined?p.role:(opts.defaultRole||stateProgram.defaultRole||"participante")})));
  m.filterActions([],{events,until:untilT});
  return m;
 }
 function deriveStateEvents(recs){
  const out=[];
  if(!stateProgram)return out;
  const mappedActors=programActors.filter(a=>actorPid[a]!==undefined);
  for(const rec of recs){
   if(!rec.applied||!rec.stateEvent)continue;
   const actorId=actorPid[rec.actor];
   if(actorId===undefined)continue;
   // Si la escena ya dispara ese gesto con una acción del alumno, no se duplica.
   if(opts.materialStateEvents!==true){
    const st=students.find(o=>String(o.id)===String(actorId));
    const dup=st&&(st.motionCues||[]).some(c=>c.action===rec.action&&c.to>rec.from&&c.from<rec.to);
    if(dup&&rec.type!=="hit")continue;
   }
   const ev={at:rec.to,type:rec.stateEvent,actor:actorId};
   if(rec.target&&actorPid[rec.target]!==undefined)ev.target=actorPid[rec.target];
   else if(rec.hitTarget&&actorPid[rec.hitTarget]!==undefined)ev.target=actorPid[rec.hitTarget];
   ev.source="materials:"+rec.id;
   out.push(ev);
  }
  return out;
 }
 let combinedEvents=baseEvents.slice();
 let sim=null;
 for(let pass=0;pass<4;pass++){
  const canAct=stateProgram?((ev)=>{
   if(!students.length)return true;
   const machine=p1Filter(combinedEvents,ev.from);
   if(!machine)return true;
   if(machine.isEnded()&&machine.endedAt()<=ev.from)return false;
   const pid=actorPid[ev.actor];
   if(pid===undefined)return true;
   const act=ev.action||ev.type;
   if(!machine.canAct(pid,act))return false;
   // Quien recibe, es lanzado o impactado también debe poder participar.
   for(const ref of [ev.target,ev.coActor,ev.toActor]){
    if(ref===undefined||ref===null)continue;
    const tp=actorPid[ref];
    if(tp!==undefined&&tp!==null&&tp!==pid&&!machine.canAct(tp,act))return false;
   }
   return true;
  }):null;
  sim=api.simulate(program,{until:opts.until,canAct:canAct||undefined,
   nextOf:opts.nextOf?opts.nextOf:undefined});
  if(!stateProgram)break;
  const derived=deriveStateEvents(sim.events);
  const next=baseEvents.concat(derived);
  const sig=x=>x.map(e=>[e.at,e.type,e.actor,e.target===undefined?"":e.target].join("|")).join(";");
  if(sig(next)===sig(combinedEvents))break;
  combinedEvents=next;
  if(pass===3)break;
 }

 // ── Integración con P1 sobre la escena ──
 let stateRes=null;
 if(stateProgram){
  stateRes=S.applyToScene(objects,stateProgram,{events:combinedEvents,until:opts.until,
   roles:rolesForP1,roleOf:opts.roleOf,defaultRole:opts.defaultRole});
  objects=stateRes.objects;
 }
 const stopTimes=new Map();
 let endAt=stateRes&&stateRes.state&&stateRes.state.ended?stateRes.state.endedAt:null;
 if(stateRes){
  for(const ev of stateRes.events||[]){
   for(const ch of ev.changes||[]){
    if(ch.kind==="status"&&(ch.to==="eliminated"||ch.to==="waiting")&&!stopTimes.has(String(ch.participant)))
     stopTimes.set(String(ch.participant),ev.at);
   }
  }
 }
 function horizonFor(pid,baseTo){
  let to=baseTo;
  if(endAt!==null&&endAt!==undefined)to=Math.min(to,endAt);
  if(pid!==undefined&&pid!==null&&stopTimes.has(String(pid)))to=Math.min(to,stopTimes.get(String(pid)));
  return to;
 }

 // ── Recortes y navegación P2 (si se aporta space) ──
 const NAV=global.LudoEngine&&global.LudoEngine.navigation;
 const routes=[];
 if(stateProgram||opts.space){
  let spaceOk=false;
  if(opts.space){
   if(!NAV)throw Error("Se necesita LudoEngine.navigation para integrar recorridos.");
   const sv=NAV.validate(opts.space);
   if(!sv.ok)throw Error("Programa espacial no válido: "+sv.errors.join(" "));
   spaceOk=true;
  }
  const radius=Number(opts.radius)||4;
  for(const o of objects){
   if(!o||o.kind!=="alumno")continue;
   if(stopTimes.has(String(o.id)))trimStudentTo(o,stopTimes.get(String(o.id)),opts.start,100);
   else if(endAt!==null&&endAt!==undefined)trimStudentTo(o,endAt,opts.start,100);
   if(!spaceOk)continue;
   const points=o.path||[];
   if(!points.length)continue;
   let cur={x:o.x,y:o.y};
   const routed=[];
   let ok=true;
   for(const point of points){
    const r=NAV.route(opts.space,cur,point,{radius,maxSnap:opts.maxSnap});
    if(!r.ok){
     ok=false;
     notices.push("Sin recorrido permitido para alumno "+o.id+" hacia ("+point.x+","+point.y+"): "+r.error);
     break;
    }
    for(const p of r.path.slice(1))routed.push({...p,...(point.at!==undefined?{at:point.at}:{})});
    cur=point;
   }
   if(ok){o.path=routed;routes.push({id:o.id,path:routed});}
   else notices.push("Se conserva la trayectoria original del alumno "+o.id+" para revisión.");
  }
 }else if(endAt!==null&&endAt!==undefined){
  for(const o of objects)if(o&&o.kind==="alumno")trimStudentTo(o,endAt,opts.start,100);
 }

 // ── Asignar participantes a roles sintéticos sin alumnado ──
 for(const rec of sim.events){
  if(!rec.applied)continue;
  if(rec.recipient&&actorPid[rec.recipient]===undefined){
   const base=actorPid[rec.actor]!==undefined?actorPid[rec.actor]:null;
   actorPid[rec.recipient]=nextPid(rec.actor,rec.transferRef||"siguiente",base);
   if(actorPid[rec.recipient]!==null&&actorPid[rec.recipient]!==undefined)
    notices.push("rol «"+rec.recipient+"» sin alumnado propio: se asigna al participante "+actorPid[rec.recipient]);
  }
  if(rec.coActor&&actorPid[rec.coActor]===undefined){
   const base=actorPid[rec.actor]!==undefined?actorPid[rec.actor]:null;
   actorPid[rec.coActor]=nextPid(rec.actor,"companero",base);
   if(actorPid[rec.coActor]!==null&&actorPid[rec.coActor]!==undefined)
    notices.push("rol «"+rec.coActor+"» sin alumnado propio: se asigna al participante "+actorPid[rec.coActor]);
  }
 }
 for(const a of programActors){
  if(actorPid[a]===undefined||actorPid[a]===null){
   actorPid[a]=students.length?students[0].id:null;
   notices.push("actor «"+a+"» sin participante en la escena: se asigna a "+(actorPid[a]===null?"ninguno":actorPid[a]));
  }
 }

 // ── carryCues derivados de la posesión simulada ──
 // Solo se emiten para materiales transportables según el catálogo real y
 // compatibles con el formato 3D existente {player,from,to,coPlayer?}.
 // Si un mismo participante acumula dos transportes individuales solapados
 // (p. ej. sostiene una herramienta mientras conduce un móvil), el formato
 // 3D solo admite uno a la vez: se conserva la traza completa en
 // states/segments y se recorta el segundo con un aviso explícito.
 const carrierOrder=new Map();
 (program.materials||[]).forEach((m,i)=>carrierOrder.set(m.id,i));
 const rawCues=[];
 let cueSeq=0;
 for(const m of program.materials||[]){
  const segs=sim.segments[m.id]||[];
  const def=matDef(m.kind);
  if(segs.length&&(!def||def.carryable===false)){
   notices.push("material «"+m.id+"» no es transportable en el catálogo; no se generan transportes 3D");
   continue;
  }
  for(const seg of segs){
   const player=actorPid[seg.holder];
   if(player===undefined||player===null)continue;
   let from=Math.round(seg.from),to=Math.round(horizonFor(player,seg.to));
   if(from<0)from=0;if(to>100)to=100;
   if(!(from<to))continue;
   const cue={player,from,to};
   if(seg.coHolder){
    const co=actorPid[seg.coHolder];
    if(co===undefined||co===null||co===player){
     notices.push("transporte cooperativo de «"+m.id+"» sin segundo participante distinto; no se representa");
     continue;
    }
    const coTo=Math.round(horizonFor(co,seg.to));
    if(coTo<to)to=coTo;
    if(!(from<to))continue;
    cue.to=to;cue.coPlayer=co;
   }
   rawCues.push({materialId:m.id,order:carrierOrder.get(m.id)||0,seq:cueSeq++,...cue});
  }
 }
 const solo=rawCues.filter(c=>c.coPlayer===undefined).sort((a,b)=>
  (a.from-b.from)||(a.order-b.order)||(a.seq-b.seq)||(a.to-b.to));
 const coop=rawCues.filter(c=>c.coPlayer!==undefined);
 const busy=new Map();
 const resolved=[];
 function freePieces(player,from,to){
  const used=busy.get(player)||[];
  let pieces=[[from,to]];
  for(const [a,b] of used){
   const next=[];
   for(const [x,y] of pieces){
    if(b<=x||a>=y){next.push([x,y]);continue;}
    if(x<a)next.push([x,a]);
    if(b<y)next.push([b,y]);
   }
   pieces=next;
  }
  return pieces.filter(([x,y])=>x<y);
 }
 for(const cue of solo){
  const pieces=freePieces(cue.player,cue.from,cue.to);
  if(!busy.has(cue.player))busy.set(cue.player,[]);
  if(!pieces.length||pieces.some(([x,y])=>x!==cue.from||y!==cue.to)){
   notices.push("transporte de «"+cue.materialId+"» recortado en t="+cue.from+"–"+cue.to+
    " para no solapar dos materiales del mismo participante en el formato 3D");
  }
  busy.get(cue.player).push([cue.from,cue.to]);
  for(const [x,y] of pieces)resolved.push({...cue,from:x,to:y});
 }
 for(const cue of coop)resolved.push(cue);
 resolved.sort((a,b)=>(a.order-b.order)||(a.from-b.from)||(a.seq-b.seq));
 const cuesByMaterialRaw={};
 for(const cue of resolved){
  const list=cuesByMaterialRaw[cue.materialId]||[];
  if(list.some(c=>c.from===cue.from&&c.to===cue.to&&c.player===cue.player))continue;
  list.push({player:cue.player,from:cue.from,to:cue.to,...(cue.coPlayer!==undefined?{coPlayer:cue.coPlayer}:{})});
  cuesByMaterialRaw[cue.materialId]=list;
 }
 for(const id of Object.keys(cuesByMaterialRaw)){
  const list=cuesByMaterialRaw[id].sort((a,b)=>(a.from-b.from)||(a.to-b.to));
  // El formato 3D exige que los transportes de un mismo material sean
  // secuenciales (cue.from >= transporte anterior.to). Si dos personas
  // distintas transportan el mismo material a la vez, se recorta el
  // segundo en la escena y se conserva la traza completa en segments.
  const kept=[];
  for(const cue of list){
   const prev=kept[kept.length-1];
   let from=cue.from;
   if(prev&&from<prev.to){
    const before=from;
    from=prev.to;
    notices.push("transporte de «"+id+"» recortado en t="+before+"–"+cue.to+
     " para no solaparse con otro transporte del mismo material en el formato 3D");
   }
   if(!(from<cue.to))continue;
   kept.push({...cue,from});
  }
  if(kept.length>20){
   notices.push("material «"+id+"» supera 20 transportes; se conservan los 20 primeros en la escena");
   cuesByMaterialRaw[id]=kept.slice(0,20);
  }else cuesByMaterialRaw[id]=kept;
 }
 // Agrupar por material y aplicar sobre los objetos de la escena.
 for(const c of sim.controls||[])
  notices.push("Control de «"+c.material+"» sin trayectoria ni contacto 3D verificado; no se representa.");
 const matObjects=objects.filter(o=>o&&o.kind!=="alumno");
 const used=new Set(),matched={},unmatched=[];
 const cuesByMaterial={};
 for(const m of program.materials||[]){
  let obj=matObjects.find(o=>!used.has(o)&&o.materialId===m.id);
  if(!obj&&m.kind)obj=matObjects.find(o=>!used.has(o)&&o.kind===m.kind&&o.materialId===undefined);
  if(!obj&&m.kind)obj=matObjects.find(o=>!used.has(o)&&o.kind===m.kind);
  const cues=(cuesByMaterialRaw[m.id]||[]).map(c=>({...c}));
  if(!obj){
   unmatched.push(m.id);
   if((m.kind||m.role==="station"||m.role==="goal"||m.role==="target")&&cues.length)
    notices.push("material «"+m.id+"» del programa sin objeto en la escena; se conserva su estado simulado");
   continue;
  }
  used.add(obj);matched[m.id]=obj.id!==undefined?obj.id:objects.indexOf(obj);
  if(!cues.length)continue;
  if(obj.path&&obj.path.length){
   notices.push("material «"+m.id+"» tiene recorrido propio; no se le asignan transportes");
   continue;
  }
  if(obj.passLink||obj.shotLink){
   notices.push("material «"+m.id+"» tiene pase/tiro propio; no se le asignan transportes derivados");
   continue;
  }
  const odef=matDef(obj.kind)||matDef(m.kind);
  if(!odef||odef.carryable===false){
   notices.push("el objeto «"+obj.kind+"» de la escena no es transportable en el catálogo; no se le asignan transportes");
   continue;
  }
  obj.carryCues=cues;
  cuesByMaterial[m.id]=cues;
 }

 const result={
  objects,
  state:stateRes?stateRes.state:null,
  events:sim.events,
  states:sim.states,controls:sim.controls,
  history:sim.history,
  segments:sim.segments,
  cues:cuesByMaterial,
  derivedCues:cuesByMaterialRaw,
  delegated:sim.delegated,
  issues:sim.issues,
  transitions:program.transitions||[],
  matched,unmatched,notices,
  materialStateEvents:deriveStateEvents(sim.events),
  skipped:stateRes?stateRes.skipped:[],
  routes,
 };
 try{
  Object.defineProperty(objects,"materialsSnapshot",{value:{
   states:sim.states,issues:sim.issues,delegated:sim.delegated,
   cues:cuesByMaterial,derivedCues:cuesByMaterialRaw,unmatched,notices,state:result.state,
   events:sim.events,transitions:result.transitions},enumerable:false});
 }catch(e){}
 return result;
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};
Object.assign(global.LudoEngine,{materials:api});
})(typeof window!=="undefined"?window:globalThis);
