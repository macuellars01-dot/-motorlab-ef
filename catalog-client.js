/* Cliente del catálogo central de materiales y acciones de LUDOMUNDO.
   Fuente única de datos: catalog-studio.json (servido por la app y por la API).
   Las extensiones del docente pueden añadirse sin tocar el núcleo mediante
   LudoCatalog.extend({materials:[...],actions:[...]}) o localStorage. */
(function(){
"use strict";
const STORAGE_KEY="ludomundo_catalog_extensions_v1";
const CORE_MATERIALS=[
 ["balon","Balón","sphere"],["aro","Aro","torus"],["cono","Cono","cone"],["chino","Chino","disc"],
 ["pica","Pica","stick"],["cuerda","Cuerda","rope"],["banco","Banco","bench"],["colchoneta","Colchoneta","mat"],
 ["raqueta","Raqueta","racket"],["porteria","Portería","goal"],["panuelo","Pañuelo","cloth"],["peto","Peto","bib"]
];
const CORE_ACTIONS=["walk","run","jump","crouch","pick","throw","catch","arms","turn","idle","bounce","dribble","kick","hurdle","reach_left","reach_right","balance_left","balance_right","hoop_spin","grab","grab_both","carry_walk","carry_run","strike","roll","jump_rope","group_jump_rope","climb_bench","walk_bench","roll_mat","racket_strike","interact_net_goal","wear_bib","stilts_walk","group_carry","stretch","wave","hold_hoop_vertical","approach_hoop","duck_hoop","pass_through_hoop","continue_after_hoop"];
function fallback(){
 const colors={balon:"#ffffff",aro:"#fbbf24",cono:"#fb923c",chino:"#facc15",pica:"#fef08a",cuerda:"#fda4af",banco:"#fed7aa",colchoneta:"#93c5fd",raqueta:"#86efac",porteria:"#ffffff",panuelo:"#f43f5e",peto:"#22c55e"};
 const carry=new Set(["balon","aro","cono","chino","pica","cuerda","raqueta","panuelo","peto","banco","colchoneta","porteria","trampolin","valla","red","diana","escalera","churro","goma","zanco","esqui","base","ladrillo","poste","paracaidas","saco","globo","saquito","plataforma","disco_equilibrio"]);
 const actions=Object.fromEntries(CORE_ACTIONS.map(id=>[id,["displacement","legs","arms","trunk"]]));
 return {version:"fallback",license:{catalog:"CC0-1.0"},materials:CORE_MATERIALS.map(([id,label,model])=>({id,label,synonyms:[label.toLowerCase()],model,dimensions:{width:.3,height:.3,depth:.3,unit:"m"},scale:1,weightKg:.5,physics:{friction:.7,restitution:.3,rigid:true,soft:false,rollResistance:0},colors:[colors[id]||"#38bdf8"],grips:["mano"],contacts:["mano"],compatibleActions:id==="balon"?["throw","catch"]:[],compatibility:{board2d:true,threeD:true,realisticEngine:true},editable:["dimensions","scale","weightKg","physics","colors"],license:{name:"LUDOMUNDO",spdx:"CC0-1.0",source:"Repositorio"},optimized:{mac:true,ios:true,maxTriangles:600},carryable:carry.has(id)})),actions:CORE_ACTIONS.map(id=>({id,label:id,channels:actions[id],description:"",compatibleMaterials:["*"],requiresCarry:null,requiresCoPlayer:id==="group_carry",reusable:true})),compatibilityTargets:["board2d","threeD","realisticEngine"],extensions:{versioned:true}};
}
function loadBase(){
 try{
  const xhr=new XMLHttpRequest();
  xhr.open("GET","catalog-studio.json",false);
  xhr.send(null);
  if(xhr.status>=200&&xhr.status<300){const data=JSON.parse(xhr.responseText);if(data&&Array.isArray(data.materials)&&Array.isArray(data.actions))return data}
 }catch(e){}
 return fallback();
}
function readExtensions(){
 try{const raw=JSON.parse(localStorage.getItem(STORAGE_KEY)||"{}");return raw&&typeof raw==="object"?raw:{}}catch(e){return {}}
}
function mergeExtensions(data,extra){
 if(!extra||typeof extra!=="object")return data;
 const ids=new Set(data.materials.map(m=>m.id));
 for(const m of Array.isArray(extra.materials)?extra.materials:[]){
  if(!m||typeof m.id!=="string"||!m.id||ids.has(m.id))continue;
  const colors=Array.isArray(m.colors)&&m.colors.length?m.colors:["#38bdf8"];
  const dims=m.dimensions&&typeof m.dimensions==="object"?m.dimensions:{width:.3,height:.3,depth:.3,unit:"m"};
  data.materials.push({
   id:m.id,label:m.label||m.id,synonyms:Array.isArray(m.synonyms)&&m.synonyms.length?m.synonyms:[m.id],
   model:m.model||"box",dimensions:{width:Number(dims.width)||.3,height:Number(dims.height)||.3,depth:Number(dims.depth)||.3,unit:dims.unit||"m"},
   scale:1,weightKg:Number(m.weightKg)||.5,
   physics:{friction:.7,restitution:.3,rigid:true,soft:false,rollResistance:0,...(m.physics||{})},
   colors,grips:Array.isArray(m.grips)&&m.grips.length?m.grips:["mano"],contacts:Array.isArray(m.contacts)&&m.contacts.length?m.contacts:["mano"],
   compatibleActions:Array.isArray(m.compatibleActions)?m.compatibleActions:[],
   compatibility:{board2d:true,threeD:true,realisticEngine:true,...(m.compatibility||{})},
   editable:["dimensions","scale","weightKg","physics","colors"],
   license:m.license||{name:"Extensión local del docente",spdx:"CC0-1.0",source:"Extensión local"},
   optimized:{mac:true,ios:true,maxTriangles:600,...(m.optimized||{})},carryable:m.carryable!==false
  });
  ids.add(m.id);
 }
 const actionIds=new Set(data.actions.map(a=>a.id));
 for(const a of Array.isArray(extra.actions)?extra.actions:[]){
  if(!a||typeof a.id!=="string"||!a.id||actionIds.has(a.id))continue;
  data.actions.push({id:a.id,label:a.label||a.id,channels:Array.isArray(a.channels)&&a.channels.length?a.channels:["interaction"],description:a.description||"Acción extensible.",compatibleMaterials:Array.isArray(a.compatibleMaterials)?a.compatibleMaterials:["*"],requiresCarry:a.requiresCarry??null,requiresCoPlayer:a.requiresCoPlayer===true,reusable:true});
  actionIds.add(a.id);
 }
 data.extensions=data.extensions||{versioned:true};
 data.extensions.local=true;
 return data;
}
let data=mergeExtensions(loadBase(),readExtensions());
const listeners=new Set();
const api={
 get data(){return data},
 read(){return data},
 material(id){return data.materials.find(m=>m.id===id)||null},
 materials(){return data.materials.slice()},
 actions(){return data.actions.slice()},
 actionIds(){return data.actions.map(a=>a.id)},
 kinds(){return data.materials.map(m=>m.id)},
 studioKinds(){return ["alumno",...data.materials.map(m=>m.id)]},
 kindSet(){return new Set(api.studioKinds())},
 carryableIds(){return data.materials.filter(m=>m.carryable!==false).map(m=>m.id)},
 carrySet(){return new Set(api.carryableIds())},
 actions(){return data.actions.slice()},
 action(id){return data.actions.find(a=>a.id===id)||null},
 actionIds(){return data.actions.map(a=>a.id)},
 motionChannels(){return Object.fromEntries(data.actions.map(a=>[a.id,Array.isArray(a.channels)?a.channels.slice():["interaction"]]))},
 motionNames(){return Object.fromEntries(data.actions.map(a=>[a.id,a.label||a.id]))},
 defaultColor(id){const m=api.material(id);return m&&Array.isArray(m.colors)&&m.colors[0]||"#cbd5e1"},
 diagnose(kind){
  const m=api.material(kind);
  if(!m)return {available:false,reason:"Material no disponible en el catálogo central."};
  return {available:true,compatibility:m.compatibility,notes:m.compatibility?.realisticEngine===false?"Solo representación 2D/3D estilizada.":""};
 },
 extend(extra,options={}){
  const persist=options.persist!==false;
  if(persist){
   try{
    const stored=readExtensions();
    stored.materials=[...(stored.materials||[]),...(Array.isArray(extra?.materials)?extra.materials:[])];
    stored.actions=[...(stored.actions||[]),...(Array.isArray(extra?.actions)?extra.actions:[])];
    localStorage.setItem(STORAGE_KEY,JSON.stringify(stored));
   }catch(e){}
  }
  data=mergeExtensions(data,extra);
  for(const fn of [...listeners])try{fn(data)}catch(e){}
  if(typeof window!=="undefined"&&window.dispatchEvent)window.dispatchEvent(new Event("ludomundo:catalog-updated"));
  return data;
 },
 onUpdate(fn){if(typeof fn==="function"){listeners.add(fn);return ()=>listeners.delete(fn)}return ()=>{}},
 resetExtensions(){try{localStorage.removeItem(STORAGE_KEY)}catch(e){}}
};
window.LudoCatalog=api;
})();
