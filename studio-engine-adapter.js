/* Adaptador declarativo LUDO Studio -> motor realista v0.8 (ludumundo.motion.v1).
   La reproducción interactiva sigue siendo Three.js en el navegador. Este
   adaptador solo prepara una escena exportable para el módulo experimental
   realistic-engine-v08 y su render Blender opcional. */
(function(){
"use strict";
const SCHEMA="ludumundo.motion.v1";
const ACTION_MAP={
 walk:"move",run:"move",carry_walk:"move",carry_run:"move",stilts_walk:"move",
 turn:"turn",look:"look",idle:"wait",
 jump:"jump",hurdle:"jump",jump_rope:"jump",group_jump_rope:"jump",climb_bench:"jump",
 walk_bench:"pose",balance_left:"pose",balance_right:"pose",crouch:"pose",pick:"pose",
 stretch:"pose",wave:"pose",wear_bib:"pose",grab:"hold_both",grab_both:"hold_both",
 carry_walk_hold:"hold_both",group_carry:"hold_both",throw:"hold_both",catch:"hold_both",
 bounce:"hold_both",dribble:"hold_both",kick:"kick_right",hoop_spin:"hold_both",
 strike:"kick_right",racket_strike:"kick_right",interact_net_goal:"kick_right",
 roll:"pose",roll_mat:"pose",arms:"pose",reach_left:"hold_left",reach_right:"hold_right",
 carry_walk_hold_left:"hold_left"
};
const SECONDS=value=>Math.round(value*1000)/1000;
function channelSet(action,fallback){
 const catalog=window.LudoCatalog;
 const definition=catalog?.action?.(action);
 const channels=definition&&Array.isArray(definition.channels)?definition.channels:[];
 if(channels.length)return channels.slice();
 return Array.isArray(fallback)?fallback.slice():["pose"];
}
function requiredProps(scene){
 const sceneCatalog=Array.isArray(scene.catalog)?scene.catalog:[];
 return {
  schema:SCHEMA,
  name:scene.title||"Escena LUDO Studio",
  game_id:scene.gameId||"",
  duration:SECONDS(Math.max(1,Number(scene.duration)||6)),
  fps:Number.isInteger(scene.fps)?scene.fps:24,
  court:{shape:"studio-board",surface:scene.venue||"gym"},
  source:{
   kind:"ludo-studio",
   adapter:"studio-engine-adapter-v1",
   interactive:"three-js-browser",
   blender_required_for_playback:false
  },
  players:[],
  props:[],
  catalog:sceneCatalog,
  timeline:[],
  studio:scene
 };
}
function toMotion(scene){
 if(!scene||typeof scene!=="object"||!Array.isArray(scene.objects))throw Error("Escena de Studio no válida.");
 const motion=requiredProps(scene),duration=motion.duration;
 const events=[];
 for(const o of scene.objects){
  if(o.kind==="alumno"){
   const id="p"+o.id;
   motion.players.push({
    id,source_id:o.id,shirt:o.color,scale:Number(o.scale)||1,angle:Number(o.angle)||0,
    start:{x:o.x,y:o.y},
    path:(o.path||[]).map(p=>({x:p.x,y:p.y})),
    timing:{start:SECONDS((o.start??0)*duration/100),end:SECONDS((o.end??100)*duration/100)}
   });
   for(const cue of o.motionCues||[]){
    const action=cue.action,start=SECONDS((cue.from/100)*duration),end=SECONDS((cue.to/100)*duration);
    events.push({
     actor:id,kind:"player",action:ACTION_MAP[action]||"pose",source_action:action,
     start,end,channels:channelSet(action),source_channels:channelSet(action)
    });
   }
  }else{
   const id="o"+o.id,material=window.LudoCatalog?.material(o.kind)||null;
   motion.props.push({
    id,kind:o.kind,type:material?.model||"box",color:o.color,
    dimensions:{...(material?.dimensions||{}),...(o.props||{})},
    scale:Number(o.scale)||1,weight_kg:o.props?.weightKg??material?.weightKg??null,
    physics:{...(material?.physics||{}),...(o.props?.friction!==undefined?{friction:o.props.friction}:{}),...(o.props?.restitution!==undefined?{restitution:o.props.restitution}:{})},
    start:{x:o.x,y:o.y},path:(o.path||[]).map(p=>({x:p.x,y:p.y})),
    timing:{start:SECONDS((o.start??0)*duration/100),end:SECONDS((o.end??100)*duration/100)},
    carry:(o.carryCues||[]).map(c=>({
     by:"p"+c.player,...(c.coPlayer!==undefined?{with:"p"+c.coPlayer}:{}),
     start:Math.min(duration,SECONDS((c.from/100)*duration)),
     end:Math.min(duration,SECONDS((c.to/100)*duration))
    })),
    links:o.passLink?{type:"pass",from:"p"+o.passLink.from,to:"p"+o.passLink.to}:o.shotLink?{type:"shot",from:"p"+o.shotLink.from,goal:"o"+o.shotLink.goal,style:o.shotLink.style}:null
   });
   for(const cue of o.motionCues||[]){
    events.push({
     actor:id,kind:"prop",action:cue.action,source_action:cue.action,
     start:SECONDS((cue.from/100)*duration),end:SECONDS((cue.to/100)*duration),
     channels:["prop_transform",...channelSet(cue.action)]
    });
   }
   for(const carry of o.carryCues||[]){
    events.push({
     actor:id,kind:"prop",action:"attach",source_action:"carry",
     start:Math.min(duration,SECONDS((carry.from/100)*duration)),
     end:Math.min(duration,SECONDS((carry.to/100)*duration)),
     channels:["prop_transform","carry_attach"],
     payload:{player:"p"+carry.player,...(carry.coPlayer!==undefined?{co_player:"p"+carry.coPlayer}:{})}
    });
   }
  }
 }
 events.sort((a,b)=>a.start-b.start||String(a.actor).localeCompare(String(b.actor)));
 motion.timeline=events;
 // Comprueba conflictos de canales por actor antes de exportar.
 const byActor=new Map();
 for(const event of events){
  if(!Number.isFinite(event.start)||!Number.isFinite(event.end)||event.start<0||event.end>duration||event.start>=event.end)
   throw Error("Intervalo temporal no válido en "+event.actor+".");
  const list=byActor.get(event.actor)||[];
  for(const other of list){
   if(event.start<other.end&&other.start<event.end&&event.channels.some(c=>other.channels.includes(c)))
    throw Error("Conflicto de canales para "+event.actor+" entre "+other.action+" y "+event.action+".");
  }
  list.push(event);byActor.set(event.actor,list);
 }
 return motion;
}
window.StudioEngineAdapter={schema:SCHEMA,actionMap:{...ACTION_MAP},toMotion};
})();
