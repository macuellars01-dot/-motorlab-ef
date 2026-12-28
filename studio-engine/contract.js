/* LUDO Engine · contract — contrato de datos común backend Python ⇄ motor JS.
 *
 * Fuente única de verdad: catalog-studio.json (materiales, acciones,
 * canales, dependencias). En el navegador se lee de window.LudoCatalog; en
 * Node, del propio catalog-studio.json del repositorio. Define:
 *  - LIMITS: constantes compartidas del formato ludomundo-diagram-v1;
 *  - KINDS/aliases de la pizarra y colores por defecto;
 *  - canales por acción y conflictos (una acción por canal y alumno);
 *  - validateActions/validateTransports: validación de la secuencia 3D;
 *  - capabilityGap: acciones o dinámicas no soportadas → capacidad
 *    universal que falta (nunca una representación inventada).
 * El backend Python (backend/diagram_contract.py) implementa el mismo
 * contrato sobre el mismo catálogo: un cambio ahí y aquí debe ser
 * equivalente. */
(function(global){
"use strict";
const api={};
const CONTRACT_VERSION="ludomundo-diagram-v1";

/** Catálogo: en el navegador LudoCatalog; en Node, catalog-studio.json. */
function loadCatalog(){
 if(typeof global!=="undefined"&&global.LudoCatalog&&global.LudoCatalog.materials)
  return{actions:global.LudoCatalog.actions?global.LudoCatalog.actions():null,catalog:global.LudoCatalog};
 return null;
}
let _actions=null;
function actionList(){
 if(_actions)return _actions;
 const c=loadCatalog();
 if(c&&c.actions){_actions=c.actions;return _actions}
 try{
  const fs=require("node:fs"),path=require("node:path");
  const here=path.dirname(typeof __filename!=="undefined"?__filename:".");
  const raw=JSON.parse(fs.readFileSync(path.join(here,"..","catalog-studio.json"),"utf8"));
  _actions=raw.actions||[];
 }catch(e){_actions=[]}
 return _actions;
}
api.reloadCatalog=()=>{_actions=null;return actionList()};

/** Límites compartidos (espejo de backend/diagram_contract.py). */
api.LIMITS={
 maxItems:100,maxPath:12,maxPlayerActions:60,maxSceneActions:1800,
 maxTransports:200,maxMaterialTransports:20,maxPassSequence:20,
 xMin:15,xMax:585,yMin:15,yMax:345,scaleMin:.4,scaleMax:5,
 intervalMin:0,intervalMax:100,
};

/** Alias de la pizarra 2D → material del catálogo (espejo de BOARD_ALIASES). */
api.BOARD_ALIASES={
 blue:"alumno",red:"alumno",ball:"balon",hoop:"aro",cone:"cono",disc:"chino",
 stick:"pica",rope:"cuerda",bench:"banco",mat:"colchoneta",racket:"raqueta",
 goal:"porteria",scarf:"panuelo",peto:"peto"};
/** Material del catálogo → color por defecto en la pizarra. */
const BOARD_DEFAULT_COLORS={blue:"#38bdf8",red:"#fb7185",cone:"#fb923c",disc:"#facc15",
 hoop:"#fbbf24",ball:"#ffffff",stick:"#fef08a",rope:"#fda4af",bench:"#fed7aa",
 mat:"#93c5fd",racket:"#86efac",goal:"#ffffff",scarf:"#f43f5e",peto:"#22c55e"};
api.defaultColor=function(boardKind){
 return BOARD_DEFAULT_COLORS[boardKind]||null;
};

/** Canales de una acción (del catálogo). */
api.channels=function(action){
 const def=actionList().find(a=>a.id===action);
 return def&&Array.isArray(def.channels)?def.channels.slice():null;
};
api.hasAction=action=>actionList().some(a=>a.id===action);
/** Dependencia de material por acción (requiresCarry del catálogo). */
api.requiresCarry=function(action){
 const def=actionList().find(a=>a.id===action);
 return def&&def.requiresCarry?(Array.isArray(def.requiresCarry)?def.requiresCarry.slice():[def.requiresCarry]):null;
};
/** Dependencia de compañero (requiresCoPlayer del catálogo). */
api.requiresCoPlayer=function(action){
 const def=actionList().find(a=>a.id===action);
 return Boolean(def&&def.requiresCoPlayer);
};

/** ¿Dos acciones chocan (comparten canal y se solapan)? */
api.conflict=function(a,b){
 if(!(a.from<b.to&&b.from<a.to))return false;
 const ca=api.channels(a.action),cb=api.channels(b.action);
 if(!ca||!cb)return true; // acción desconocida: conflicto conservador
 return ca.some(c=>cb.includes(c));
};

/** Validación de acciones {player,action,from,to} (espejo de
 * validate_action_timeline del backend, mismos criterios). */
api.validateActions=function(actions,players){
 if(!Array.isArray(actions)||actions.length>api.LIMITS.maxSceneActions)
  return{ok:false,error:"Secuencia 3D no válida."};
 const per=new Map();
 for(const cue of actions){
  const bad=(typeof cue!=="object"||cue===null||
   !Number.isInteger(cue.player)||cue.player<0||cue.player>=players||
   !api.hasAction(cue.action)||
   !Number.isInteger(cue.from)||!Number.isInteger(cue.to)||
   !(cue.from>=0&&cue.from<cue.to&&cue.to<=100));
  if(bad)return{ok:false,error:"Acciones o transportes 3D no válidos."};
  const list=per.get(cue.player)||[];
  for(const prev of list)if(api.conflict(prev,cue))
   return{ok:false,error:prev.action+" ["+prev.from+"–"+cue.to+"] y "+cue.action+" comparten canales (máximo una acción por canal)."};
  list.push(cue);per.set(cue.player,list);
 }
 return{ok:true};
};

/** Validación de transportes {item,player,coPlayer?,from,to}. */
api.validateTransports=function(transports,items,players){
 if(!Array.isArray(transports)||transports.length>api.LIMITS.maxTransports)
  return{ok:false,error:"Secuencia 3D no válida."};
 const perItem=new Map();
 for(const cue of transports){
  const hasCo=cue&&cue.coPlayer!==undefined;
  const bad=(typeof cue!=="object"||cue===null||
   !Number.isInteger(cue.item)||cue.item<0||cue.item>=items||
   !Number.isInteger(cue.player)||cue.player<0||cue.player>=players||
   (hasCo&&(!Number.isInteger(cue.coPlayer)||cue.coPlayer<0||cue.coPlayer>=players||cue.coPlayer===cue.player))||
   !Number.isInteger(cue.from)||!Number.isInteger(cue.to)||
   !(cue.from>=0&&cue.from<cue.to&&cue.to<=100));
  if(bad)return{ok:false,error:"Transporte 3D no válido."};
  const list=perItem.get(cue.item)||[];
  for(const prev of list)if(prev.from<cue.to&&cue.from<prev.to)
   return{ok:false,error:"Un material no puede estar en dos transportes a la vez."};
  list.push(cue);perItem.set(cue.item,list);
  if(list.length>api.LIMITS.maxMaterialTransports)
   return{ok:false,error:"Demasiados transportes para un mismo material."};
 }
 return{ok:true};
};

/** Huecos de capacidad: acciones no soportadas por el catálogo → la
 * capacidad universal que falta, sin inventar representaciones. */
api.capabilityGap=function(proposal){
 const gaps=[];
 if(!proposal||typeof proposal!=="object")return{ok:false,gaps:[{kind:"proposal",message:"Propuesta no válida"}]};
 const actions=Array.isArray(proposal.actions)?proposal.actions:[];
 for(const cue of actions){
  if(!cue||typeof cue!=="object")continue;
  if(!api.hasAction(cue.action))
   gaps.push({kind:"action",action:cue.action,
    message:"La acción «"+cue.action+"» no existe en el catálogo: falta definirla (canales y dependencias) como capacidad universal antes de representarla."});
 }
 const transports=Array.isArray(proposal.transports)?proposal.transports:[];
 for(const cue of transports){
  if(cue&&cue.coPlayer!==undefined&&cue.player===cue.coPlayer)
   gaps.push({kind:"transport",message:"Transporte cooperativo con el mismo alumno en ambos roles."});
 }
 // Dinámica declarada sin acciones coherentes: la detecta rules si está.
 const rules=(global.LudoEngine&&global.LudoEngine.rules)||null;
 if(rules&&proposal.game){
  const skill=rules.detectSkill(proposal.game);
  if(skill&&skill.skill!=="none"&&!actions.some(c=>api.hasAction(c.action)))
   gaps.push({kind:"skill",skill:skill.skill,
    message:"Dinámica «"+skill.skill+"» sin acciones: falta la acción motriz universal correspondiente."});
 }
 return{ok:gaps.length===0,gaps};
};

/** Normaliza un intervalo al rango 0-100 (reparación temporal compartida). */
api.clampInterval=function(from,to){
 const f=Math.max(0,Math.min(100,Math.round(from)));
 const t=Math.max(0,Math.min(100,Math.round(to)));
 return[Math.min(f,99),Math.max(t,f+1)];
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{contract:api});
})(typeof window!=="undefined"?window:globalThis);
