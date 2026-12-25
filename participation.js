/* Shared inventory aliases. Keep unknown catalog labels distinct. */
const MATERIAL_ALIASES={
  aro:"aros?",pelota:"(?:pelotas?|balon(?:es)?)",cono:"conos?",chino:"(?:conos? (?:chinos?|bajos?|planos?)|chinos?|setas?)",pica:"picas?",
  cuerda:"(?:cuerdas?|combas?)",colchoneta:"colchonetas?",banco:"bancos?(?: suecos?)?",
  raqueta:"raquetas?",panuelo:"panuelos?",globo:"globos?",peto:"petos?",
  tiza:"tizas?",porteria:"porterias?",valla:"vallas?",red:"red(?:es)?"
};
const materialClean=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
function materialKey(value){
  const key=materialClean(value).replace(/[.]+$/,'').trim();
  const base=Object.keys(MATERIAL_ALIASES).find(k=>new RegExp('^'+MATERIAL_ALIASES[k]+'$').test(key));
  if(base)return base;
  const catalog=typeof window!=="undefined"?window.LudoCatalog:null;
  if(catalog){
    for(const material of catalog.materials()){
      const names=[material.id,material.label,...(material.synonyms||[])].map(materialClean);
      if(names.includes(key)){
        const core=material.id==="balon"?"pelota":material.id;
        return core;
      }
    }
  }
  return key;
}
function canonicalStock(stock){
  const result=Object.create(null);
  for(const [label,n] of Object.entries(stock||{})){
    const kind=materialKey(label);
    if(Object.hasOwn(result,kind)&&result[kind]!==n)return null;
    result[kind]=n;
  }
  return result;
}
/* Heuristic indicators, not a safety certification. */
function planningRisk(game){
  return /\belimin(?:a(?:do[as]?|cion|r|n)?|e[n]?)\b|\bqueda(?:n)? fuera\b|\bse sienta(?:n)?\b|\bcastigos?\b|\b(?:tien(?:e|en|es)|hay) que sentar(?:se|te)\b|\bdeb(?:e|en|es|era|eran|eras) sentar(?:se|te)\b|\b(?:queda(?:n)?|quedara(?:n)?) sentad[oa]s?\b|\b(?:pierde|perdido|perdedores?)\b.{0,60}\b(?:sale[n]? del (?:juego|camino)|se sienta[n]?)\b/.test(
    materialClean([game.description,game.rules,game.organization].join(" ")));
}
function phaseIntensityAllowed(level,phase,effort){
  if(!effort)return true;
  if(phase==="Calentamiento")return ["Baja","Media"].includes(level);
  if(phase==="Parte principal")return level===effort;
  if(phase==="Vuelta a la calma")return level==="Baja";
  return false;
}
/* Explicit ratios in Spanish rules. Unknown requirements remain for teacher review. */
function participationPlan(game, students, stock) {
  const clean=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const text=[game.description,game.rules,game.organization,game.material].map(clean).join('. ');
  const numbers={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10};
  const quantity='(?:[1-9]\\d?|'+Object.keys(numbers).join('|')+')';
  const unit='(?:alumn[oa]|jugador(?:a)?|participante|persona|nin[oa]|pareja|trio|equipo|grupo)';
  const equipment='(?:'+Object.values(MATERIAL_ALIASES).join('|')+')';
  stock=canonicalStock(stock);
  if(!stock)return {feasible:false,reason:'Existencias contradictorias para el mismo material.'};
  const parse=n=>numbers[n]||Number(n);
  const fixed=text.match(new RegExp('\\b('+quantity+') (?:grupos|equipos)\\b'));
  const size=text.match(new RegExp('\\b(?:grupos|equipos) de ('+quantity+')\\b'));
  const groups=fixed?parse(fixed[1]):size?Math.ceil(students/parse(size[1])):null;
  if(groups&&(groups>students||size&&fixed&&groups*parse(size[1])!==students))
    return {feasible:false,reason:'El reparto indicado no encaja con la clase.'};
  const counts={},teamNeeds={};
  let grouping='',review=false;
  const patterns=[
    new RegExp('\\b('+quantity+') ('+equipment+') (?:por|para|a) (?:cada )?('+unit+')\\b','g'),
    new RegExp('\\bcada ('+unit+') (?:[a-z]+ ){0,4}?('+quantity+') ('+equipment+')\\b','g')
  ];
  const shared=new RegExp('('+quantity+' '+equipment+') y ('+quantity+' '+equipment+') (por|para) (cada )?('+unit+')\\b','g');
  const clarified=text.replace(shared,'$1 $3 $4$5. $2 $3 $4$5');
  for(const [i,re] of patterns.entries()){
    for(const match of clarified.matchAll(re)){
      const [amount,material,who]=i?[match[2],match[3],match[1]]:match.slice(1);
      const kind=materialKey(material);
      const n=parse(amount);
      let sets=students;
      if(who==='pareja'||who==='trio'){
        const per=who==='pareja'?2:3;
        if(students<per)return {feasible:false,reason:'Faltan participantes.'};
        sets=Math.ceil(students/per);
        if(students%per===0)grouping=sets+' '+who+'s';
        else review=true;
      }else if(who==='equipo'||who==='grupo'){
        teamNeeds[kind]=Math.max(teamNeeds[kind]||0,n);
        continue;
      }
      counts[kind]=Math.max(counts[kind]||0,sets*n);
    }
  }
  const perTeam=Object.entries(teamNeeds);
  if(perTeam.length){
    const sets=groups||Math.min(Math.ceil(students/5),...perTeam.map(([k,n])=>Math.floor((stock[k]||0)/n)));
    if(!sets||sets>students||(!groups&&sets<2))return {feasible:false,reason:'Material insuficiente para formar grupos.'};
    if(!groups||grouping||size&&students%parse(size[1]))review=true;
    const minimum=Math.floor(students/sets),extra=students%sets;
    grouping=sets+' grupos ('+(extra?extra+' de '+(minimum+1)+' y '+(sets-extra)+' de '+minimum:minimum+' por grupo')+')';
    for(const [kind,n] of perTeam)counts[kind]=Math.max(counts[kind]||0,sets*n);
  }
  const required=Object.entries(counts);
  if(required.some(([kind,n])=>n>(stock[kind]||0)))return {feasible:false,reason:'Cantidad insuficiente para el reparto.'};
  const note=required.map(([kind,n])=>n+' '+kind+(n===1?'':'s')+' para '+students+' participantes').join('. ');
  return {feasible:true,counts,grouping,note:note+(review?' · Revisa el reparto antes de usarlo.':'')};
}
if(typeof module!=='undefined'){
  module.exports=participationPlan;
  module.exports.materialKey=materialKey;
  module.exports.canonicalStock=canonicalStock;
  module.exports.planningRisk=planningRisk;
  module.exports.phaseIntensityAllowed=phaseIntensityAllowed;
}
