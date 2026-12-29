/* Coordinación explícita de instancias. Ejecuta P1/P2/P3 sin interpretar
 * texto libre ni convertir una traza semántica en gestos 3D inexistentes. */
(function(global){
"use strict";
const api={SCHEMA:"ludomundo.sequence.v1"};
const clone=x=>JSON.parse(JSON.stringify(x));

api.execute=function(plan,scene,options){
 options=options||{};
 if(!plan||plan.schema!==api.SCHEMA||!plan.ready)throw Error("Plan de coordinación incompleto o desconocido.");
 if(!Array.isArray(plan.participants)||!Array.isArray(plan.materials)||!Array.isArray(plan.steps)||
    plan.steps.length>256||!Array.isArray(plan.unresolved)||plan.unresolved.length)
  throw Error("Plan de coordinación no válido o con reglas desconocidas.");
 const M=global.LudoEngine&&global.LudoEngine.materials;
 const S=global.LudoEngine&&global.LudoEngine.state;
 const C=global.LudoEngine&&global.LudoEngine.contract;
 if(!M||!S||!C)throw Error("Se necesitan los motores P1 y P3 y el contrato de acciones.");
 if(plan.state&&((plan.state.actionEvents||[]).length))
  throw Error("Use eventos de estado explícitos; actionEvents automáticos no están coordinados en este contrato.");
 const source=Array.isArray(scene)?scene:scene&&scene.objects;
 if(!Array.isArray(source))throw Error("Escena no válida.");
 const objects=clone(source),actorMap=Object.create(null),ids=new Set(),people=[];
 if(objects.length>500||objects.some(o=>!o||!Number.isSafeInteger(o.id))||
    new Set(objects.map(o=>o.id)).size!==objects.length)
  throw Error("La escena requiere identificadores enteros únicos.");
 for(const p of plan.participants||[]){
  if(!p||typeof p.id!=="string"||!p.id||Object.hasOwn(actorMap,p.id)||typeof p.role!=="string"||!p.role)
   throw Error("Participante no válido.");
  const sceneId=p.sceneId===undefined?p.id:p.sceneId;
  const student=objects.find(o=>o.kind==="alumno"&&String(o.id)===String(sceneId));
  if(!student||ids.has(String(sceneId)))throw Error("Participante no asignado o repetido: "+p.id);
  ids.add(String(sceneId));actorMap[p.id]=student.id;
  people.push({id:student.id,role:p.role});
 }
 if(!people.length)throw Error("No hay participantes.");
 if(objects.filter(o=>o&&o.kind==="alumno").length!==people.length)
  throw Error("Todos los alumnos de la escena necesitan una asignación explícita.");
 const base={schema:M.SCHEMA,actors:(plan.participants||[]).map(p=>p.id),materials:clone(plan.materials||[]),
  events:[],motions:[],interactions:[],transitions:[]};
 const materialIds=new Set(base.materials.map(m=>m.id)),stepIds=new Set();
 for(const s of plan.steps){
  if(!s||typeof s.id!=="string"||stepIds.has(s.id)||!Object.hasOwn(actorMap,s.actor)||
     !["material","state","motion"].includes(s.kind)||
     !["confirmado","observado","inferido","no_determinable"].includes(s.certainty)||
     !Number.isInteger(s.from)||!Number.isInteger(s.to)||s.from<0||s.to>100||s.from>=s.to||
     !Array.isArray(s.after)||!Array.isArray(s.conditions||[]))throw Error("Paso de coordinación no válido.");
  stepIds.add(s.id);
 }
 const valid=M.validate(base);
 if(!valid.ok)throw Error("Materiales inválidos: "+valid.errors.join(" "));
 if(plan.state&&!S.validateProgram(plan.state).ok)throw Error("Programa P1 inválido.");
 const accepted=[],stateEvents=[],trace=[];
 const signals=Array.isArray(options.signals)?options.signals:[];
 const completed=at=>accepted.filter(x=>x.kind==="material"&&x.to<=at).map(x=>x.event);
 function snapshot(at){
  if(!plan.state)return null;
  const machine=S.create(plan.state,people);
  const events=stateEvents.filter(e=>e.at<=at).map(e=>({...e}));
  const previous=M.simulate({...base,events:completed(at)});
  for(const rec of previous.events){
   if(!rec.applied||!rec.stateEvent)continue;
   const target=rec.target||rec.hitTarget;
   events.push({at:rec.to,type:rec.stateEvent,actor:actorMap[rec.actor],
    ...(target&&Object.hasOwn(actorMap,target)?{target:actorMap[target]}:{})});
  }
  machine.filterActions([],{events,until:at});
  return machine.snapshot();
 }
 function canAct(state,actor){
  if(!state)return true;
  const p=state.participants.find(x=>String(x.id)===String(actorMap[actor]));
  return !!p&&!state.ended&&["active","reinstated"].includes(p.status);
 }
 function condition(c,step,state,materialState){
  switch(c.type){
   case "step_applied":return trace.some(r=>r.id===c.step&&r.applied&&r.to<=step.from);
   case "active":return !!state&&canAct(state,c.participant);
   case "role":{
    if(!state)return false;
    const p=state.participants.find(x=>String(x.id)===String(actorMap[c.participant]));
    return !!p&&p.role===c.role;
   }
   case "possession":return !!materialState[c.material]&&materialState[c.material].holder===c.participant;
   case "signal":return signals.some(s=>s&&s.id===c.signal&&Number.isFinite(s.at)&&s.at>=0&&s.at<=step.from);
   case "not_ended":return !!state&&!state.ended;
   case "unknown":return false;
   default:throw Error("Condición no reconocida: "+c.type);
  }
 }
 function resources(s){
  return new Set([...[s.actor,s.coActor,s.toActor,
   ...(Object.hasOwn(actorMap,s.target)?[s.target]:[])].filter(x=>x!=null).map(x=>"p:"+x),
   ...[s.material,s.tool,s.targetMaterial,...(materialIds.has(s.target)?[s.target]:[])].filter(x=>x!=null).map(x=>"m:"+x)]);
 }
 for(const step of plan.steps||[]){
  let reason=null;
  if(step.certainty==="no_determinable")reason="regla_no_determinable";
  const state=snapshot(step.from);
  if(state&&!canAct(state,step.actor))reason=reason||"actor_no_disponible";
  for(const id of step.after||[]){
   if(!trace.some(r=>r.id===id&&r.applied&&r.to<=step.from))reason=reason||"dependencia_no_aplicada";
  }
  const mats=M.simulate({...base,events:completed(step.from)}).states;
  if(!reason&&(step.conditions||[]).some(c=>!condition(c,step,state,mats)))reason="condicion_no_cumplida_o_desconocida";
  for(const ref of step.kind==="material"?[step.coActor,step.toActor,step.target]:[]){
   if(!reason&&ref&&Object.hasOwn(actorMap,ref)&&state&&!canAct(state,ref))reason="destinatario_no_disponible";
  }
  let event=null;
  if(!reason&&step.kind==="material"){
   const used=resources(step);
   const end=plan.state&&plan.state.end;
   if(end&&end.type==="time"&&Number.isFinite(end.at)&&step.from<end.at&&end.at<step.to)
    reason="final_temporal_durante_interaccion";
   else if(plan.state&&(plan.steps||[]).some(other=>other!==step&&other.from<step.to&&step.from<other.to&&
      (other.kind==="state"||(other.kind==="material"&&other.stateEvent))))
    reason="transicion_de_estado_simultanea_no_verificada";
   else if(accepted.some(a=>a.kind==="material"&&a.from<step.to&&step.from<a.to&&[...resources(a.step)].some(x=>used.has(x))))
    reason="conflicto_de_recursos";
   else{
    event={id:step.id,type:step.type,actor:step.actor,material:step.material??null,from:step.from,to:step.to};
     for(const k of ["target","targetMaterial","tool","coActor","toActor","style","action","stateEvent","contactMode"])
     if(step[k]!==undefined)event[k]=step[k];
    const trial={...base,events:completed(step.from).concat(event)};
    const check=M.validate(trial);
    const compatibility=check.ok?M.compatibility(trial):null;
    if(!check.ok)reason="evento_invalido";
    else if(!compatibility.ok)reason="catalogo_incompatible";
    else{
     const rec=M.simulate(trial).events.find(e=>e.id===event.id);
     if(!rec||!rec.applied)reason=rec?rec.reason:"evento_no_aplicado";
    }
   }
  }else if(!reason&&step.kind==="state"){
   if(!plan.state)reason="estado_no_declarado";
   else if((plan.steps||[]).some(other=>other!==step&&other.kind==="state"&&other.from<step.to&&step.from<other.to))
    reason="transiciones_simultaneas_no_verificadas";
   else stateEvents.push({at:step.to,type:step.event,actor:actorMap[step.actor],
    ...(step.target&&Object.hasOwn(actorMap,step.target)?{target:actorMap[step.target]}:{})});
  }else if(!reason&&step.kind==="motion"){
   const student=objects.find(o=>o.kind==="alumno"&&String(o.id)===String(actorMap[step.actor]));
   const cue={action:step.action,from:step.from,to:step.to};
   if(!C.hasAction(step.action))reason="accion_fuera_de_catalogo";
   else if(C.requiresCarry(step.action)||C.requiresCoPlayer(step.action))reason="dependencia_motriz_no_verificada";
   else if((student.motionCues||[]).some(c=>C.conflict(c,cue)))reason="canales_motrices_en_conflicto";
   else (student.motionCues||(student.motionCues=[])).push(cue);
  }else if(!reason)reason="tipo_no_reconocido";
  if(!reason)accepted.push({kind:step.kind,from:step.from,to:step.to,step,event});
  trace.push({id:step.id,source:step.source,from:step.from,to:step.to,applied:!reason,reason});
 }
 const program={...base,events:accepted.filter(x=>x.kind==="material").map(x=>x.event)};
 const applied=M.applyToScene(objects,program,{participants:people,actorMap,stateProgram:plan.state||undefined,
  stateEvents,space:plan.space||undefined,materialStateEvents:true});
 if(applied.events.some(e=>!e.applied))
  throw Error("P1/P3 rechazó un evento aceptado durante la planificación; no se entrega la escena.");
 if(plan.space){
  const NAV=global.LudoEngine.navigation;
  if(!NAV)throw Error("Se necesita el motor P2.");
  for(const o of applied.objects){
   if(o.kind!=="alumno"||!o.path||!o.path.length)continue;
   if(!NAV.validatePath(plan.space,[{x:o.x,y:o.y},...o.path],{radius:4}).ok)
    throw Error("P2 no pudo validar la ruta del participante "+o.id+".");
  }
 }
 return {schema:api.SCHEMA,trace,program,objects:applied.objects,state:applied.state,
   materials:applied.states,controls:applied.controls,events:applied.events,routes:applied.routes,notices:applied.notices,
  unmatched:applied.unmatched,issues:applied.issues,unresolved:plan.unresolved||[]};
};
global.LudoEngine=global.LudoEngine||{};
global.LudoEngine.sequence=api;
if(typeof module!=="undefined"&&module.exports)module.exports=api;
})(typeof globalThis!=="undefined"?globalThis:this);
