/* LUDO Engine · state — estados por participante, eventos, transiciones,
 * eliminación, cambios de rol, condiciones de victoria y finalización (P1).
 *
 * Módulo puro y reutilizable, independiente de cualquier juego concreto y
 * compatible con el contrato existente del motor:
 *   - consume el programa ludomundo.state.v1 producido desde
 *     ludomundo.pedagogical.v1 por backend/pedagogical_state.py;
 *   - trabaja con las acciones/cues existentes {player, action, from, to}
 *     sin modificar su forma (solo filtra/recorta las que no son válidas
 *     según el estado real de la escena);
 *   - estados: active, eliminated, waiting, reinstated;
 *   - las acciones futuras dependen del estado y de los eventos ya
 *     ocurridos; tras finalizar el juego no se ejecuta nada más.
 *
 * No resuelve topología/corredores (P2) ni reconstruye el motor. */
(function(global){
"use strict";
const api={};
const SCHEMA="ludomundo.state.v1";
const STATES=["active","eliminated","waiting","reinstated"];
const ACTIONABLE=["active","reinstated"];
const EFFECTS=["eliminate","wait","reinstate","activate","set_role","achieve","end","noop"];
api.SCHEMA=SCHEMA;
api.STATES=STATES;
api.ACTIONABLE=ACTIONABLE;

const norm=s=>String(s===undefined||s===null?"":s).normalize("NFD")
 .replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();

/** Validación estructural básica del programa ludomundo.state.v1. */
api.validateProgram=function(program){
 if(!program||typeof program!=="object"||program.schema!==SCHEMA)
  return {ok:false,error:"Programa de estados no válido (se esperaba "+SCHEMA+")."};
 if(!Array.isArray(program.rules))
  return {ok:false,error:"El programa de estados necesita una lista de reglas."};
 for(const rule of program.rules){
  if(!rule||typeof rule!=="object"||typeof rule.on!=="string"||!Array.isArray(rule.effects))
   return {ok:false,error:"Regla de estado no válida."};
  for(const eff of rule.effects){
   if(!eff||typeof eff!=="object"||!EFFECTS.includes(eff.type))
    return {ok:false,error:"Efecto de estado no válido: "+(eff&&eff.type)};
  }
 }
 if(program.victory!==undefined&&!Array.isArray(program.victory))
  return {ok:false,error:"Condiciones de victoria no válidas."};
 if(program.actionEvents!==undefined&&!Array.isArray(program.actionEvents))
  return {ok:false,error:"actionEvents no válido."};
 return {ok:true};
};

function transitionAllowed(from,to){
 if(from===to)return false;
 if(to==="eliminated")return from==="active"||from==="waiting"||from==="reinstated";
 if(to==="waiting")return from==="active"||from==="reinstated";
 if(to==="reinstated")return from==="eliminated"||from==="waiting";
 if(to==="active")return from==="waiting";
 return false;
}
api.transitionAllowed=transitionAllowed;

/** Crea una máquina de estados de escena.
 * participant: [{id, role?, status?}] o ids sueltos. Si se omite, se usa
 * program.participants. options: {t?, until?} */
api.create=function(program, participants, options){
 const check=api.validateProgram(program);
 if(!check.ok)throw Error(check.error);
 options=options||{};
 const list=participants!==undefined?participants:(program.participants||[]);
 if(!Array.isArray(list)||!list.length)
  throw Error("Se necesita al menos un participante para la escena.");
 const parts=new Map(), order=[];
 for(const item of list){
  const p=typeof item==="object"&&item!==null?{...item}:{id:item};
  if(p.id===undefined||p.id===null)throw Error("Participante sin id.");
  const key=String(p.id);
  if(parts.has(key))throw Error("Participante duplicado: "+key);
  const status=STATES.includes(p.status)?p.status:"active";
  const role=p.role||program.defaultRole||"participante";
  parts.set(key,{id:p.id,role,status,initialRole:role,initialStatus:status});
  order.push(key);
 }
 let now=Number.isFinite(options.t)?Number(options.t):0;
 let ended=false,endedAt=null,endReason=null,winners=[];
 const achieved=new Map(); // objective -> actor id | null
 const eventsSeen=new Set();
 const history=[];
 const allowReinstatement=program.allowReinstatement!==false;

 const get=id=>{
  if(id===undefined||id===null)return null;
  return parts.get(String(id))||null;
 };
 const roleOf=id=>{const p=get(id);return p?p.role:null;};
 const statusOf=id=>{const p=get(id);return p?p.status:null;};
 const isActionable=id=>{const p=get(id);return !!p&&ACTIONABLE.includes(p.status);};

 function resolveTargets(spec,ev){
  const s=spec===undefined?"target":spec;
  if(s==="target")return ev.target===undefined||ev.target===null?[]:[String(ev.target)];
  if(s==="actor")return ev.actor===undefined||ev.actor===null?[]:[String(ev.actor)];
  if(s==="all")return order.slice();
  if(s==="all_except_actor")
   return order.filter(k=>ev.actor===undefined||ev.actor===null||k!==String(ev.actor));
  if(parts.has(String(s)))return [String(s)];
  return order.filter(k=>parts.get(k).role===s);
 }

 function matchesRule(rule,ev){
  if(rule.on!=="*"&&norm(rule.on)!==norm(ev.type))return false;
  if(rule.actorRole&&roleOf(ev.actor)!==rule.actorRole)return false;
  if(rule.targetRole&&roleOf(ev.target)!==rule.targetRole)return false;
  if(rule.actorStatus&&!rule.actorStatus.includes(statusOf(ev.actor)))return false;
  if(rule.targetStatus&&!rule.targetStatus.includes(statusOf(ev.target)))return false;
  if(rule.requiresTarget&&(ev.target===undefined||ev.target===null))return false;
  return true;
 }

 function setStatus(id,to,at,reason,changes){
  const p=get(id);
  if(!p)return;
  if(p.status===to)return;
  if(to==="reinstated"&&!allowReinstatement){
   changes.push({kind:"status",participant:p.id,from:p.status,to,ignored:true,reason:"reinstatement_not_allowed"});
   return;
  }
  if(!transitionAllowed(p.status,to)){
   changes.push({kind:"status",participant:p.id,from:p.status,to,ignored:true,reason:"transition_not_allowed"});
   return;
  }
  const from=p.status;
  p.status=to;
  changes.push({kind:"status",participant:p.id,from,to,at,reason:reason||null});
 }

 function applyEffect(eff,ev,at,changes){
  if(!eff||eff.type==="noop")return;
  if(eff.type==="achieve"){
   const objective=String(eff.objective||"").trim();
   if(!objective)return;
   if(!achieved.has(objective))achieved.set(objective,ev.actor!==undefined?ev.actor:null);
   changes.push({kind:"objective",objective,at});
   return;
  }
  if(eff.type==="end"){
   finish(eff.reason||"effect",at);
   return;
  }
  const ids=resolveTargets(eff.target,ev);
  for(const key of ids){
   const p=parts.get(key);
   if(!p)continue;
   if(eff.type==="eliminate")setStatus(p.id,"eliminated",at,"eliminate",changes);
   else if(eff.type==="wait")setStatus(p.id,"waiting",at,"wait",changes);
   else if(eff.type==="reinstate")setStatus(p.id,"reinstated",at,"reinstate",changes);
   else if(eff.type==="activate")setStatus(p.id,"active",at,"activate",changes);
   else if(eff.type==="set_role"){
    const role=String(eff.role||eff.value||"").trim();
    if(!role)continue;
    if(p.role!==role){
     const from=p.role;p.role=role;
     changes.push({kind:"role",participant:p.id,from,to:role,at});
    }
   }
  }
 }

 function checkVictory(){
  if(!Array.isArray(program.victory))return null;
  for(const condition of program.victory){
   if(!condition||typeof condition!=="object")continue;
   const id=condition.id||"victory";
   if(condition.type==="objective"){
    const obj=String(condition.objective||"");
    if(obj&&achieved.has(obj)){
     const actor=achieved.get(obj);
     return {id,type:"objective",objective:obj,winners:actor!==null&&actor!==undefined?[actor]:[]};
    }
   }else if(condition.type==="last_active"){
    const eligible=order.filter(k=>!Array.isArray(condition.roles)||
     !condition.roles.length||condition.roles.includes(parts.get(k).role));
    if(!eligible.length)continue;
    const actionable=eligible.filter(k=>ACTIONABLE.includes(parts.get(k).status));
    const waiting=eligible.filter(k=>parts.get(k).status==="waiting");
    if(actionable.length===1&&waiting.length===0){
     const others=eligible.filter(k=>k!==actionable[0]);
     if(others.every(k=>parts.get(k).status==="eliminated")||others.length===0)
      return {id,type:"last_active",winners:[parts.get(actionable[0]).id]};
    }
   }else if(condition.type==="all_eliminated"){
    const eligible=order.filter(k=>!Array.isArray(condition.roles)||
     !condition.roles.length||condition.roles.includes(parts.get(k).role));
    if(eligible.length&&eligible.every(k=>parts.get(k).status==="eliminated"))
     return {id,type:"all_eliminated",winners:[]};
   }else if(condition.type==="event"){
    if(condition.event&&eventsSeen.has(norm(condition.event)))
     return {id,type:"event",winners:[]};
   }else if(condition.type==="status"){
    const eligible=order.filter(k=>!Array.isArray(condition.roles)||
     !condition.roles.length||condition.roles.includes(parts.get(k).role));
    if(eligible.length&&eligible.every(k=>parts.get(k).status===condition.status))
     return {id,type:"status",winners:[]};
   }
  }
  return null;
 }

 function finish(reason,at,victory){
  if(ended)return;
  ended=true;
  endedAt=at;
  endReason=reason||(victory&&victory.type)||"end";
  winners=victory&&Array.isArray(victory.winners)?victory.winners.slice():[];
 }

 function evaluateEnd(at){
  if(ended)return;
  const victory=checkVictory();
  const end=program.end;
  if(end&&(end.type==="manual"||end.type==="none"))return;
  if(end&&end.type==="time"){
   if(victory)return finish(victory.type,at,victory);
   if(Number.isFinite(end.at)&&at>=end.at)finish("time",at);
   return;
  }
  if(victory)finish(victory.type,at,victory);
 }

 function applyRules(ev,at){
  const changes=[];
  if(ended)return changes;
  eventsSeen.add(norm(ev.type));
  for(const rule of program.rules||[]){
   if(!matchesRule(rule,ev))continue;
   for(const eff of rule.effects){
    applyEffect(eff,ev,at,changes);
    if(ended)break;
   }
   if(ended)break;
  }
  evaluateEnd(at);
  return changes;
 }

 /** Emite un acontecimiento de escena. `at` es el instante en la línea
  * temporal (0-100 como los cues del motor). Los eventos posteriores al
  * final se registran como ignorados y no alteran el estado. */
 function emit(event,at){
  if(!event||typeof event!=="object"||typeof event.type!=="string")
   throw Error("Evento de escena no válido.");
  const t=at===undefined?now:Number(at);
  if(!Number.isFinite(t))throw Error("Instante de evento no válido.");
  if(t>now)now=t;
  const record={at:t,type:event.type,actor:event.actor,target:event.target,
   ignored:false,changes:[]};
  if(ended){
   record.ignored=true;record.reason="game_ended";
   history.push(record);
   return record;
  }
  // El actor de un evento activo debe poder actuar; los eventos pasivos
  // (p. ej. un reintegro por regla) pueden no tener actor activo.
  if(event.actor!==undefined&&event.actor!==null&&!event.passive&&!isActionable(event.actor)){
   record.ignored=true;record.reason="actor_not_active";
   record.actorStatus=statusOf(event.actor);
   history.push(record);
   return record;
  }
  record.changes=applyRules(event,t);
  record.ended=ended;
  if(ended){record.endReason=endReason;record.winners=winners.slice();}
  history.push(record);
  return record;
 }

 /** Avanza el reloj de la escena y evalúa terminación por tiempo. */
 function advanceTo(t){
  const at=Number(t);
  if(!Number.isFinite(at))throw Error("Instante no válido.");
  if(at>now)now=at;
  evaluateEnd(now);
  return {t:now,ended,endedAt,endReason,winners:winners.slice()};
 }

 function canAct(id,action){
  const p=get(id);
  if(!p||ended)return false;
  if(p.status==="active"||p.status==="reinstated")return true;
  if(p.status==="waiting"){
   return Array.isArray(program.waitingActions)&&
    action!==undefined&&program.waitingActions.includes(action);
  }
  return false; // eliminated nunca actúa
 }

 function actionEventsFor(action){
  return (program.actionEvents||[]).filter(m=>m&&norm(m.action)===norm(action));
 }

 /** Filtra una línea de tiempo existente según el estado real de la escena.
  * opts.events: [{at, type, actor?, target?, ...}] acontecimientos con
  * instante; las acciones que empiezan o continúan cuando su participante
  * ya no puede actuar (o tras finalizar el juego) se eliminan/recortan.
  * Los eventos de acción declarados en program.actionEvents se disparan al
  * completarse la acción. Devuelve {actions, skipped, events, state}. */
 function filterActions(cues,opts){
  opts=opts||{};
  const events=[],allowed=[],skipped=[];
  const limit=Number.isFinite(opts.until)?Number(opts.until):Infinity;
  const priority={external:0,action:1,timeEnd:2};
  let seq=0;
  const queue=[];
  function push(item){
   item.seq=seq++;
   queue.push(item);
   queue.sort((a,b)=>(a.at-b.at)||(priority[a.kind]-priority[b.kind])||(a.seq-b.seq));
  }
  // Eventos externos aportados por la escena.
  for(const e of (Array.isArray(opts.events)?opts.events:[])){
   const at=Number(e.at);
   if(Number.isFinite(at))push({kind:"external",at,event:e});
  }
  // Fin por tiempo: se procesa como un punto más de la línea temporal.
  const timeEnd=(program.end&&program.end.type==="time"&&Number.isFinite(program.end.at))
   ?program.end.at:Infinity;
  if(Number.isFinite(timeEnd))push({kind:"timeEnd",at:timeEnd});
  // Tokens de recorte para saber si una acción llegó a completarse.
  const records=[];
  function clipActive(at){
   for(const rec of records){
    const cue=rec.cue;
    if(cue.from<at&&cue.to>at&&(ended||!canAct(cue.player,cue.action))){
     cue.to=at;
     rec.token.clipped=true;
    }
   }
  }
  function consumeQueueUntil(untilAt){
   const cap=Math.min(untilAt,limit);
   while(queue.length&&queue[0].at<=cap){
    const item=queue.shift();
    if(item.kind==="external"){
     events.push(emit(item.event,item.at));
     clipActive(item.at);
    }else if(item.kind==="timeEnd"){
     if(!ended)advanceTo(item.at);
     clipActive(item.at);
    }else if(item.kind==="action"){
     const token=item.token;
     if(token.clipped||ended)continue;
     const cue=token.cue;
     if(!canAct(cue.player,cue.action)){token.clipped=true;continue;}
     for(const mapping of actionEventsFor(cue.action)){
      if(ended)break;
      const spec=typeof mapping.event==="string"?{type:mapping.event}:{...(mapping.event||{})};
      if(!spec.type)continue;
      const ev={...spec};
      if(ev.actor===undefined&&cue.player!==undefined)ev.actor=cue.player;
      if(ev.target===undefined&&cue.target!==undefined)ev.target=cue.target;
      events.push(emit(ev,item.at));
      clipActive(item.at);
     }
    }
   }
  }
  const sorted=(Array.isArray(cues)?cues:[]).map((c,i)=>({cue:{...c},i}))
   .sort((a,b)=>(Number(a.cue.from)-Number(b.cue.from))||(a.i-b.i));
  for(const entry of sorted){
   const cue=entry.cue;
   const from=Number(cue.from),to=Number(cue.to);
   if(from>=limit){skipped.push({cue,reason:"after_horizon"});continue;}
   consumeQueueUntil(from);
   if(!ended&&now<from)advanceTo(from);
   if(ended){skipped.push({cue,reason:"game_ended"});continue;}
   if(!canAct(cue.player,cue.action)){
    const status=statusOf(cue.player);
    skipped.push({cue,reason:status==="eliminated"?"eliminated":status==="waiting"?"waiting":"unknown_participant"});
    continue;
   }
   if(!(to>from)){skipped.push({cue,reason:"empty_interval"});continue;}
   const out={...cue,from,to};
   const token={cue:out,clipped:false};
   allowed.push(out);
   records.push({cue:out,token});
   // Los eventos de acción se disparan al completarse la acción; si un
   // evento externo o la finalización la recorta antes, no se disparan.
   if(actionEventsFor(out.action).length)
    push({kind:"action",at:to,token});
  }
  consumeQueueUntil(limit);
  const maxCue=sorted.reduce((n,e)=>Math.max(n,Number(e.cue.to)||0),0);
  const horizon=Number.isFinite(limit)?limit:Math.max(now,maxCue,
   Number.isFinite(timeEnd)?timeEnd:0);
  if(!ended&&horizon>now)advanceTo(horizon);
  // Si el horizonte es finito, los eventos posteriores no se procesan.
  for(const item of queue.filter(q=>q.at<=limit)){
   if(item.kind==="external")events.push(emit(item.event,item.at));
   else if(item.kind==="timeEnd"&&!ended)advanceTo(item.at);
  }
  return {actions:allowed,skipped,events,state:snapshot()};
 }

 function snapshot(){
  return {schema:SCHEMA,t:now,ended,endedAt,endReason,winners:winners.slice(),
   participants:order.map(k=>{
    const p=parts.get(k);
    return {id:p.id,role:p.role,status:p.status,canAct:!ended&&ACTIONABLE.includes(p.status)};
   }),
   achieved:[...achieved.keys()],eventsSeen:[...eventsSeen]};
 }

 return {emit,advanceTo,filterActions,canAct,snapshot,
  status:id=>statusOf(id),role:id=>roleOf(id),
  participants:()=>order.map(k=>({...parts.get(k)})),
  history:()=>history.map(h=>({...h})),
  achieved:()=>[...achieved.keys()],
  isEnded:()=>ended,
  endedAt:()=>endedAt,
  endReason:()=>endReason,
  winners:()=>winners.slice(),
  now:()=>now,
  program};
};

api.fromJSON=function(program,participants,options){
 const parsed=typeof program==="string"?JSON.parse(program):program;
 return api.create(parsed,participants,options);
};

/** Aplica el programa de estados a una escena del motor (lista de objetos o
 * {objects:[...]}) sin mutar la entrada. Los alumnos son los objetos
 * kind==="alumno" (su id es el índice del tablero, como en el contrato 3D).
 * Sus motionCues se filtran/recortan según el estado real; el resto de
 * objetos se conservan intactos. Una escena SIN programa no se ve afectada.
 * opts: {events?, until?, roles? (id→rol), roleOf? (objeto→rol),
 *        defaultRole?}. Devuelve {objects, skipped, events, state}. */
api.applyToScene=function(scene,program,opts){
 opts=opts||{};
 const source=Array.isArray(scene)?scene:(scene&&Array.isArray(scene.objects)?scene.objects:null);
 if(!source)throw Error("Escena no válida para aplicar estados.");
 const students=source.filter(o=>o&&o.kind==="alumno");
 const roleOf=o=>{
  if(typeof opts.roleOf==="function")return opts.roleOf(o);
  if(opts.roles&&opts.roles[o.id]!==undefined)return opts.roles[o.id];
  if(o.role!==undefined)return o.role;
  return opts.defaultRole||program.defaultRole||"participante";
 };
 const participants=students.map(o=>({id:o.id,role:roleOf(o)}));
 if(!participants.length)throw Error("La escena no tiene alumnos a los que aplicar estados.");
 const machine=api.create(program,participants);
 const cues=[];
 for(const student of students){
  for(const cue of student.motionCues||[]){
   const c={...cue,player:student.id};
   cues.push(c);
  }
 }
 const filtered=machine.filterActions(cues,{events:opts.events,until:opts.until});
 const byPlayer=new Map();
 for(const cue of filtered.actions){
  const list=byPlayer.get(cue.player)||[];
  list.push({...cue});
  byPlayer.set(cue.player,list);
 }
 const objects=source.map(o=>{
  if(!o||o.kind!=="alumno")return o;
  const clone={...o};
  if(o.motionCues!==undefined){
   clone.motionCues=(byPlayer.get(o.id)||[]).map(c=>{
    const out={action:c.action,from:c.from,to:c.to};
    if(c.target!==undefined)out.target=c.target;
    return out;
   });
  }
  return clone;
 });
 return {objects,skipped:filtered.skipped,events:filtered.events,state:filtered.state};
};

if(typeof module!=="undefined")module.exports=api;
global.LudoEngine=global.LudoEngine||{};Object.assign(global.LudoEngine,{state:api});
})(typeof window!=="undefined"?window:globalThis);
