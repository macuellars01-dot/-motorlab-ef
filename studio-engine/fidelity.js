/* LUDO Engine · fidelity — validación de fidelidad pedagógica.
 *
 * Compara la ficha del juego (reglas reales) con la representación y
 * devuelve un informe estructurado (no bloqueante):
 *  - materiales: mencionados en la ficha y ausentes de la escena (y al revés);
 *  - dinámica: detectada en la ficha y acciones coherentes en la escena;
 *  - formación: esperada por el texto y geometría real de la escena;
 *  - avisos legibles para el docente. */
(function(global){
"use strict";
const api={};

/** Coherencia de acciones con la dinámica detectada. */
const SKILL_ACTIONS={
 hoop_cave_relay:["hold_hoop_vertical","pass_through_hoop","approach_hoop"],
 hoop_cave:["hold_hoop_vertical","pass_through_hoop"],
 hoop_spin:["hoop_spin"],
 giant_ball_net:["throw","catch"],
 ring_target:["run","pick","throw"],
 bounce:["bounce"],dribble:["dribble"],air_pass:["throw","catch"],
};
/** Palabras de la ficha que exigen gestos concretos. */
const WORD_ACTIONS=[
 {re:/agach|atraves/,action:"duck_hoop|pass_through_hoop|crouch"},
 {re:/lanz|tira|impuls/,action:"throw|kick|strike"},
 {re:/recib|atrapa|coge/,action:"catch|pick|grab"},
 {re:/sostiene|sujeta/,action:"hold_hoop_vertical|group_carry|carryCues"},
 {re:/imita|espejo/,action:"reach_left|reach_right|balance_left|balance_right|arms"},
 {re:/corre|carrera|sal[eí]/,action:"walk|run|path"},
];

/** Informe de fidelidad: game (ficha), scene (board con objects) y
 * rules (LudoEngine.rules con catálogo inyectado). */
api.report=function({game,scene,rules}={}){
 rules=rules||(typeof global!=="undefined"&&global.LudoEngine&&global.LudoEngine.rules)||api.__rules;
 if(rules&&!rules.__catalog&&typeof global!=="undefined"&&global.LudoCatalog&&global.LudoCatalog.materials){
  // Catálogo por defecto del navegador cuando no se inyecta uno.
  try{rules={...rules,__catalog:global.LudoCatalog.materials().map(m=>({id:m.id,label:m.label,synonyms:m.synonyms||[]}))}}catch(e){}
 }
 const warnings=[],details={};
 if(!game||!scene||!Array.isArray(scene.objects))return{warnings,details:{error:"falta ficha o escena"}};
 const objects=scene.objects;
 const text=String(game.description||"")+" "+String(game.material||"");
 // Materiales.
 const mentioned=rules.detectMaterials(game,rules.__catalog||[]);
 const presentKinds=new Set(objects.map(o=>o.kind));
 const kindAlias={balon:"balon",aro:"aro",cono:"cono",chino:"chino",pica:"pica",
  cuerda:"cuerda",banco:"banco",colchoneta:"colchoneta",raqueta:"raqueta",
  porteria:"porteria",panuelo:"panuelo",peto:"peto"};
 const missing=mentioned.filter(id=>!presentKinds.has(kindAlias[id]||id));
 if(missing.length)warnings.push("La ficha menciona material sin representar: "+missing.join(", "));
 details.materials={mentioned,present:[...presentKinds],missing};
 // Dinámica y acciones.
 const skill=(rules.detectSkill(game)||{}).skill||"none";
 const actions=new Set();
 for(const o of objects)for(const c of(o.motionCues||[]))actions.add(c.action);
 const hasPath=objects.some(o=>(o.path||[]).length>0);
 const hasCarry=objects.some(o=>(o.carryCues||[]).length>0);
 const needed=SKILL_ACTIONS[skill]||[];
 const missingActions=needed.filter(need=>{
  if(need==="carryCues")return!hasCarry;
  if(need==="path")return!hasPath;
  return![...actions].some(a=>need.split("|").includes(a));
 });
 if(missingActions.length)warnings.push("Dinámica «"+skill+"» sin acciones esperadas: "+missingActions.join(", "));
 details.skill={detected:skill,actions:[...actions],missingActions};
 // Gestos exigidos por palabras de la ficha.
 for(const {re,action} of WORD_ACTIONS){
  if(re.test(text.toLowerCase())){
   const ok=action.split("|").some(a=>a==="path"?hasPath:a==="carryCues"?hasCarry:actions.has(a));
   if(!ok)warnings.push("La ficha describe «"+action.replace(/\|.*$/,"…")+"» y la escena no lo representa");
  }
 }
 // Formación: círculo → equidistancia del centro.
 const formation=rules.detectFormation(game);
 if(formation==="circle"){
  const pupils=objects.filter(o=>o.kind==="alumno");
  if(pupils.length>=3){
   const cx=pupils.reduce((s,p)=>s+p.x,0)/pupils.length;
   const cy=pupils.reduce((s,p)=>s+p.y,0)/pupils.length;
   const ds=pupils.map(p=>Math.hypot(p.x-cx,p.y-cy));
   const spread=Math.max(...ds)-Math.min(...ds);
   if(spread>40)warnings.push("La ficha pide círculo y la disposición no es equidistante (dispersión "+Math.round(spread)+")");
   details.formation={expected:"circle",spread:Math.round(spread)};
  }
 }else if(formation)details.formation={expected:formation};
 return{warnings,details,ok:warnings.length===0};
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{fidelity:api});
})(typeof window!=="undefined"?window:globalThis);
