/* LUDO Engine · rules — interpretación de las reglas de la ficha.
 *
 * Extrae de la descripción, el material y la organización de un juego:
 *  - la dinámica observada (skill) con confianza,
 *  - los materiales mencionados (por palabras completas),
 *  - la formación esperada (círculo, filas, parejas, equipos, red…),
 *  - las relaciones espaciales explícitas (delante, detrás, entre, encima,
 *    debajo, paralelo, perpendicular) con sus referencias.
 * Puro: no toca el DOM ni el catálogo global (el catálogo se inyecta). */
(function(global){
"use strict";
const api={};
const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
const word=w=>new RegExp("(?:^|[^a-zà-ÿ])"+w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?:[^a-zà-ÿ]|$)");

/** Dinámicas reconocibles y sus señales léxicas (por palabras completas). */
const SKILLS=[
 {id:"hoop_cave_relay",signals:[/sostiene[nr]?\s+(el\s+)?(aro|vertical)/,/coger\s+(un\s+|el\s+)?aro\s+.{0,30}(otro extremo|extremo)/,/aro.{0,30}otro extremo/]},
 {id:"hoop_cave",signals:[/cueva/,/sostiene[nr]?.{0,30}vertical/,/aro.{0,20}vertical/]},
 {id:"hoop_spin",signals:[/gir(?:ar|ando|a).{0,30}aro/,/aro.{0,30}(cintura|cuerpo)/]},
 {id:"giant_ball_net",signals:[/balon gigante|pelota gigante/,/banco.{0,40}(red|separacion|transversal)/,/(red|por encima).{0,20}banco/]},
 {id:"bounce",signals:[/\bbota(?:ndo|r|n)?\b/,/bote con la mano/]},
 {id:"dribble",signals:[/(conduc|dribl|regate).{0,20}(balon|pelota|conduccion)/]},
 {id:"ring_target",signals:[/derrib\w*/,/(cono|diana|canasta|balon|bolo)\w*\s+(situad\w*|colocad\w*|en)\w*\s*(en\s+)?el\s+centro/,/centro\s+del\s+circulo\s+.{0,40}(cono|diana|canasta|balon|bolo)/,/circulo\s+.{0,80}(cono|diana|canasta)/]},
 {id:"air_pass",signals:[/pase.{0,10}(aereo|por el aire)/,/pasarse.{0,20}(balon|pelota)/]},
];

/** Detecta la dinámica de la ficha: la primera cuyas señales casan. */
api.detectSkill=function(game){
 const text=norm((game&&(game.description||"")+" "+(game.material||"")+" "+(game.organization||"")));
 for(const skill of SKILLS){
  for(const re of skill.signals){
   try{if(re.test(text))return{skill:skill.id,signal:re.source}}catch(e){}
  }
 }
 return{skill:"none",signal:null};
};

/** Materiales mencionados en la ficha (por palabras completas).
 * catalog: [{id,label,synonyms:[…]}] (se inyecta, p. ej. LudoCatalog). */
api.detectMaterials=function(game,catalog){
 const text=norm((game&&(game.description||"")+" "+(game.material||"")));
 const found=[];
 for(const m of (catalog||[])){
  const words=[m.label,...(m.synonyms||[])].map(norm).filter(w=>w.length>3);
  if(words.some(w=>word(w).test(text)))found.push(m.id);
 }
 return found;
};

/** Formación esperada según el texto de la ficha. */
const FORMATIONS=[
 {id:"circle",signals:[/en circulo|formando un circulo|circulo/]},
 {id:"pairs",signals:[/por parejas|en parejas|parejas enfrentadas/]},
 {id:"teams",signals:[/dos equipos|grupos|equipos/]},
 {id:"rows",signals:[/en fila|filas|dos filas/]},
 {id:"net",signals:[/ambos lados|a ambos lados|dos campos|separacion.{0,20}banco/]},
];
api.detectFormation=function(game){
 const text=norm((game&&(game.description||"")+" "+(game.organization||"")));
 for(const f of FORMATIONS){
  for(const re of f.signals){if(re.test(text))return f.id}
 }
 return null;
};

/** Relaciones espaciales explícitas con sus referencias.
 * Devuelve [{relation:'entre'|'delante'|'detras'|'encima'|'debajo'|
 * 'paralelo'|'perpendicular', refs:[materiales]}]. */
const RELS=[
 {relation:"entre",re:/entre (?:los|las|el|la) ([a-zà-ÿ ]{3,30}?)(?:\.|,|;| y |$)/},
 {relation:"delante",re:/delante (?:del|de la|de) ([a-zà-ÿ ]{3,30}?)(?:\.|,|;| y |$)/},
 {relation:"detras",re:/detras (?:del|de la|de) ([a-zà-ÿ ]{3,30}?)(?:\.|,|;| y |$)/},
 {relation:"encima",re:/encima (?:del|de la|de) ([a-zà-ÿ ]{3,30}?)(?:\.|,|;| y |$)/},
 {relation:"debajo",re:/debajo (?:del|de la|de) ([a-zà-ÿ ]{3,30}?)(?:\.|,|;| y |$)/},
 {relation:"paralelo",re:/paralel[oa] (?:al|a la|a) ([a-zà-ÿ ]{3,30}?)(?:\.|,|;| y |$)/},
 {relation:"perpendicular",re:/perpendicular (?:al|a la|a) ([a-zà-ÿ ]{3,30}?)(?:\.|,|;| y |$)/},
];
const REF_WORDS={aro:"aro",aros:"aro",balon:"balon",balones:"balon",pelota:"balon",pelotas:"balon",
 cono:"cono",conos:"cono",banco:"banco",bancos:"banco",colchoneta:"colchoneta",colchonetas:"colchoneta",
 pica:"pica",picas:"pica",cuerda:"cuerda",cuerdas:"cuerda",panuelo:"panuelo",panuelos:"panuelo",
 red:"red",redes:"red",porteria:"porteria",porterias:"porteria",chino:"chino",chinos:"chino",
 linea:"linea",lineas:"linea",pared:"pared",suelo:"suelo"};
api.spatialRelations=function(game){
 const text=norm(game&&(game.description||""));
 const out=[];
 for(const {relation,re} of RELS){
  const m=text.match(re);
  if(!m)continue;
  const refs=String(m[1]).split(/\s+y\s+|\s*,\s*/).map(norm).map(w=>REF_WORDS[w]).filter(Boolean);
  out.push({relation,refs:refs.length?refs:[norm(m[1]).trim()]});
 }
 return out;
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{rules:api});
})(typeof window!=="undefined"?window:globalThis);
