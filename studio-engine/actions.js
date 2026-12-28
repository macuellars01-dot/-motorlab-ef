/* LUDO Engine · actions — acciones motrices reutilizables.
 *
 * Registro de acciones con sus canales (qué articulaciones ocupa cada una),
 * dependencias de material y de compañero; líneas de tiempo válidas
 * (una acción por canal y por alumno) y composición de marcha con acciones
 * de cuerpo completo (la marcha se divide alrededor de la acción). */
(function(global){
"use strict";
const api={};
/* Canales por acción: fuente única catalog-studio.json vía LudoEngine.contract
 * (carga los del catálogo; el literal siguiente queda como respaldo para
 * entornos sin catálogo). */
(function(){
 const contract=(global.LudoEngine&&global.LudoEngine.contract)||null;
 if(contract&&typeof contract.reloadCatalog==="function"){
  try{contract.reloadCatalog()}catch(e){}
 }
})();
/* Canales por acción (respaldo si el catálogo no está disponible). */
const contract=(global.LudoEngine&&global.LudoEngine.contract)||null;
const CAT_CHANNELS=contract&&typeof contract.channels==="function"
 ?(()=>{const out={};for(const a of(contract.reloadCatalog?contract.reloadCatalog():[])){const ch=contract.channels(a.id);if(ch)out[a.id]=ch}return out})()
 :null;
api.CHANNELS=CAT_CHANNELS||{
 idle:["displacement","orientation","legs","arms","trunk","interaction"],
 walk:["displacement","legs"],run:["displacement","legs"],
 jump:["displacement","legs","arms","trunk"],crouch:["legs","trunk","arms"],
 pick:["displacement","legs","arms","trunk"],throw:["arms","trunk","displacement"],
 catch:["arms","trunk","interaction"],arms:["arms"],turn:["displacement","trunk"],
 bounce:["displacement","arms","interaction"],dribble:["displacement","legs","interaction"],
 kick:["displacement","legs"],hurdle:["displacement","legs","arms","trunk"],
 reach_left:["arms","trunk"],reach_right:["arms","trunk"],
 balance_left:["legs","trunk"],balance_right:["legs","trunk"],
 hoop_spin:["displacement","arms","trunk","interaction"],
 hold_hoop_vertical:["arms","trunk","interaction"],
 approach_hoop:["displacement","legs","arms","trunk"],duck_hoop:["legs","trunk","arms"],
 pass_through_hoop:["displacement","interaction"],continue_after_hoop:["displacement","legs","arms","trunk"],
 carry_run:["displacement","legs","arms"],jump_rope:["displacement","legs","arms","interaction"],
 group_carry:["arms","trunk","interaction"],grab:["arms","trunk"],grab_both:["arms","trunk"],
 strike:["arms","trunk"],racket_strike:["arms","trunk","interaction"],
 interact_net_goal:["displacement","arms","interaction"],wear_bib:["arms","trunk","interaction"],
};
/* Material exigido por acción (id de material del catálogo). */
api.REQUIRES_CARRY={bounce:["balon"],dribble:["balon"],hoop_spin:["aro"],
 jump_rope:["cuerda"],group_jump_rope:["cuerda","goma","paracaidas"],roll_mat:["colchoneta"],
 racket_strike:["raqueta","pica"],hold_hoop_vertical:["aro"]};
/* Acciones que exigen un compañero (transporte cooperativo). */
api.REQUIRES_COPLAYER=["group_carry"];
/* Acciones de cuerpo completo que interrumpen la marcha. */
api.FULL_BODY=["pick","crouch","jump","hurdle","kick","balance_left","balance_right","duck_hoop","group_carry","strike","racket_strike"];

/** ¿Dos acciones chocan (comparten canal y se solapan en el tiempo)? */
api.conflict=function(a,b){
 const overlap=a.from<b.to&&b.from<a.to;
 const ca=api.CHANNELS[a.action]||[],cb=api.CHANNELS[b.action]||[];
 return overlap&&ca.some(c=>cb.includes(c));
};

/** Línea de tiempo válida para un alumno: sin solapes por canal. */
api.validTimeline=function(cues){
 if(!Array.isArray(cues))return{ok:false,error:"sin acciones"};
 const sorted=[...cues].sort((x,y)=>x.from-y.from);
 for(const c of sorted){
  if(!(Number.isInteger(c.from)&&Number.isInteger(c.to)&&0<=c.from&&c.from<c.to&&c.to<=100))
   return{ok:false,error:"intervalo no válido"};
  if(!(c.action in api.CHANNELS))return{ok:false,error:"acción desconocida: "+c.action};
 }
 for(let i=0;i<sorted.length;i++)for(let j=i+1;j<sorted.length;j++){
  if(api.conflict(sorted[i],sorted[j])){
   const shared=(api.CHANNELS[sorted[i].action]||[]).filter(c=>(api.CHANNELS[sorted[j].action]||[]).includes(c));
   return{ok:false,error:sorted[i].action+" y "+sorted[j].action+" comparten "+shared.join("/")};
  }
 }
 return{ok:true,cues:sorted};
};

/** Compone la marcha con acciones de cuerpo completo: divide los tramos de
 * walk/run alrededor de cada acción (la acción manda). Devuelve avisos. */
api.composeGait=function(cues){
 const notices=[];
 const gait=cues.filter(c=>c.action==="walk"||c.action==="run").sort((a,b)=>a.from-b.from);
 const full=cues.filter(c=>api.FULL_BODY.includes(c.action)).sort((a,b)=>a.from-b.from);
 if(!gait.length||!full.length)return{cues,notices};
 const pieces=[];
 for(const g of gait){
  let segments=[{...g}];
  for(const f of full){
   const next=[];
   for(const seg of segments){
    if(f.from>=seg.to||f.to<=seg.from){next.push(seg);continue}
    if(seg.from<f.from)next.push({...seg,to:f.from});
    if(f.to<seg.to)next.push({...seg,from:f.to});
    notices.push("marcha dividida alrededor de "+f.action);
   }
   segments=next;
  }
  pieces.push(...segments);
 }
 const others=cues.filter(c=>c.action!=="walk"&&c.action!=="run");
 return{cues:[...others,...pieces].filter(c=>c.to>c.from).sort((a,b)=>a.from-b.from),notices};
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{actions:api});
})(typeof window!=="undefined"?window:globalThis);
