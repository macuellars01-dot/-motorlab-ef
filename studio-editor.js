(()=>{"use strict";
const root=document.getElementById("studioView"),svg=root.querySelector("svg"),ns="http://www.w3.org/2000/svg";
const LudoCatalog=window.LudoCatalog;
const motionNames=LudoCatalog.motionNames();
const carryKinds=LudoCatalog.carrySet();
const MAX_PLAYER_ACTIONS=60, MAX_SCENE_ACTIONS=1800;
const motionChannels=LudoCatalog.motionChannels();
const cueConflict=(a,b)=>a.from<b.to&&b.from<a.to&&motionChannels[a.action].some(c=>motionChannels[b.action].includes(c));
const activeCues=(o,t)=>(o.motionCues||[]).filter(c=>t>=c.from&&t<c.to);
const activeSkill=(o,t)=>activeCues(o,t).find(c=>["bounce","dribble","hoop_spin","hold_hoop_vertical"].includes(c.action));
let objects=[],selected=null,mode="move",history=[],drag=null,serial=0,studio3D=null,presentation={title:"",cues:[]},pedagogy=null;
const PEDAGOGY_SCHEMA="ludomundo.studio-pedagogy.v1";
const handles=elPlaceholder();
function elPlaceholder(){const g=document.createElementNS(ns,"g");g.setAttribute("class","studio-waypoint-handles");svg.append(g);return g}
const el=(tag,attrs={})=>{const n=document.createElementNS(ns,tag);Object.entries(attrs).forEach(([k,v])=>n.setAttribute(k,v));return n};
const layer=svg.querySelector(".objects"),paths=svg.querySelector(".paths"),status=root.querySelector(".studio-status");
const current=()=>objects.find(o=>o.id===selected);
let redo=[];
function validPresentation(p){return p===undefined||(p&&Object.keys(p).length===2&&typeof p.title==="string"&&p.title.length<=100&&Array.isArray(p.cues)&&p.cues.length<=30&&p.cues.every((c,i,a)=>c&&Object.keys(c).length===4&&Number.isInteger(c.at)&&c.at>=0&&c.at<=100&&(!i||a[i-1].at<c.at)&&typeof c.text==="string"&&c.text.length<=150&&[c.blue,c.red].every(n=>n===null||Number.isInteger(n)&&n>=0&&n<=999)&&(c.blue===null)===(c.red===null)))}
function boardUndoState(){return {items:JSON.stringify(objects),association:pedagogy}}
function restoreUndoState(state){
 objects=JSON.parse(state.items);
 if(state.association===pedagogy)return;
 const field=q("[data-pedagogical-model]"),draft=pendingModel()?field?.value:null;
 setPedagogy(state.association,"Asociación pedagógica restaurada.");
 if(field&&draft!=null){field.value=draft;field.dispatchEvent(new Event("input"))}
}
function snapshot(){redo=[];history.push(boardUndoState());if(history.length>60)history.shift()}
function point(e){const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;const q=p.matrixTransform(svg.getScreenCTM().inverse());return {x:Math.max(20,Math.min(780,q.x)),y:Math.max(20,Math.min(460,q.y))}}
const symbols={
 panuelo:"M-13 -10 Q-5 -14 0 -7 Q7 -3 13 -10 L10 12 Q0 5 -10 12 Z",
 peto:"M-11 -12 H-5 Q0 -6 5 -12 H11 L14 -3 L9 -1 V12 H-9 V-1 L-14 -3 Z",
 chino:"M-13 3 Q-12 0 -7 -1 L-4 -5 H4 L7 -1 Q12 0 13 3 Q13 7 0 7 Q-13 7 -13 3Z M-4 -5 Q0 -7 4 -5",
 pica:"M-16 -14L16 14", cuerda:"M-18 6 Q-9 -16 0 0 T18 -6",
 banco:"M-19 -5H19V5H-19Z M-14 5V10 M14 5V10",
 colchoneta:"M-17 -11H17V11H-17Z M-11 -7V7 M-5 -7V7 M1 -7V7 M7 -7V7",
 raqueta:"M-16 16L-4 4 M-4 4A10 12 45 1 1 11 -10A10 12 45 1 1 -4 4",
 porteria:"M-19 10V-10H19V10 M-12 8V-10 M-6 8V-10 M0 8V-10 M6 8V-10 M12 8V-10"
};
for(const kind of Object.keys(symbols)){
 const b=document.createElement("button");b.type="button";b.dataset.add=kind;b.textContent="＋ "+(kind==="chino"?"Chino":kind==="panuelo"?"Pañuelo":kind==="peto"?"Peto":kind);
 root.querySelector("[data-add=cono]").parentNode.append(b);
}
const group=new Set();
const selection=()=>objects.filter(o=>o.id===selected||group.has(o.id));
const transform=(o,p=o)=>"translate("+p.x+" "+p.y+") rotate("+(o.angle||0)+") scale("+(o.scale||1)+")";
const options=document.createElement("div");
options.className="studio-tools";
options.innerHTML=`
<label><input type="checkbox" data-multiple> Selección múltiple</label>
<button data-team>Equipo del mismo color</button>
<button data-turn>Girar 15°</button><button data-grow>Aumentar</button><button data-shrink>Reducir</button>
<button data-close>Cerrar o abrir recorrido</button>
<label>Inicio (%) <input data-start type="number" value="0" min="0" max="99"></label>
<label>Fin (%) <input data-end type="number" value="100" min="1" max="100"></label>
<button data-interval>Asignar turno</button>
<button type="button" data-relay>Repartir relevos</button>
<button type="button" data-pass>Crear pase</button>
<button type="button" data-unlink hidden>Desvincular balón</button>
<button data-full>Pantalla completa</button><button data-svg>Exportar SVG</button><button data-animated-svg>Exportar animación SVG</button>`;
svg.before(options);
const option=k=>options.querySelector('[data-'+k+']');
const materialBar=document.createElement("div");materialBar.className="studio-tools";
materialBar.innerHTML='<label>Material del catálogo <select data-add-catalog></select></label><button type="button" data-add-catalog-button>＋ Añadir material</button>';
options.before(materialBar);
function refreshAddCatalogOptions(){
 const select=materialBar.querySelector("[data-add-catalog]"),previous=select.value;
 select.replaceChildren();
 for(const material of LudoCatalog.materials())select.add(new Option(material.label+" · "+material.id,material.id));
 if([...select.options].some(o=>o.value===previous))select.value=previous;
}
refreshAddCatalogOptions();
function addMaterialObject(kind,color){
 if(objects.length>=500){status.textContent="La escena ha alcanzado el límite de objetos.";return}
 const material=LudoCatalog.material(kind);
 reset();snapshot();
 const o={id:++serial,kind,x:100+(objects.length%8)*75,y:90+(Math.floor(objects.length/8)%5)*70,color:color||LudoCatalog.defaultColor(kind),path:[]};
 const dims=material?.dimensions;
 if(!material&&kind!=="alumno"){status.textContent="Material no disponible en el catálogo.";return}
 objects.push(o);group.clear();selected=o.id;mode="move";render();
}
materialBar.querySelector("[data-add-catalog-button]").onclick=()=>addMaterialObject(materialBar.querySelector("[data-add-catalog]").value);
option('multiple').onchange=()=>{if(option('multiple').checked)group.clear();render()};
option('team').onclick=()=>{
 if(!current())return;
 group.clear();
 for(const o of objects)if(o.kind===current().kind&&o.color===current().color)group.add(o.id);
 render();
};
function editGroup(fn){
 if(!selection().length)return;
 reset();snapshot();selection().forEach(fn);render();
}
option('turn').onclick=()=>editGroup(o=>o.angle=((o.angle||0)+15)%360);
option('grow').onclick=()=>editGroup(o=>o.scale=Math.min(5,(o.scale||1)*1.2));
option('shrink').onclick=()=>editGroup(o=>o.scale=Math.max(.4,(o.scale||1)/1.2));
option('close').onclick=()=>editGroup(o=>{if(o.path.length)o.closed=!o.closed});
option('interval').onclick=()=>{
 const a=option('start').valueAsNumber,b=option('end').valueAsNumber;
 if(!(a>=0&&a<=99&&b>=1&&a<b&&b<=100)){status.textContent="Revisa el intervalo del turno.";return}
 editGroup(o=>{o.start=a;o.end=b});
};
function selectedRunners(){
 const ids=new Set(group);
 if(selected!==null)ids.add(selected);
 const members=Array.from(ids,id=>objects.find(o=>o.id===id));
 return members.every(o=>o?.kind==='alumno')?members:[];
}
option('relay').onclick=()=>{
 const runners=selectedRunners();
 if(runners.length<2||runners.length>100){
   status.textContent='Selecciona entre 2 y 100 participantes en orden de salida.';return;
 }
 if(runners.some(o=>!o.path.some(p=>p.x!==o.x||p.y!==o.y))){
   status.textContent='Dibuja un recorrido para cada participante antes del relevo.';return;
 }
 reset();snapshot();
 runners.forEach((runner,i)=>{
   runner.start=Math.round(i*100/runners.length);
   runner.end=Math.round((i+1)*100/runners.length);
 });
 render();
 status.textContent='Relevo · '+runners.map(o=>o.id+' ('+o.start+'–'+o.end+' %)').join(' → ');
};
option('pass').onclick=()=>{
 const pair=selectedRunners();
 if(pair.length!==2){
   status.textContent='Selecciona primero a quien pasa y después a quien recibe.';return;
 }
 const start=option('start').valueAsNumber,end=option('end').valueAsNumber;
 if(!(start>=0&&start<=99&&end>=1&&start<end&&end<=100)){
   status.textContent='Revisa el inicio y el fin del pase.';return;
 }
 if(objects.length>=500){status.textContent='La escena ha alcanzado el límite de objetos.';return}
 const a=positionAt(pair[0],start/100),b=positionAt(pair[1],end/100);
 if(Math.hypot(a.x-b.x,a.y-b.y)<1){
   status.textContent='El origen y el destino del pase coinciden. Ajusta el turno.';return;
 }
 reset();snapshot();
 const ball={id:++serial,kind:'balon',color:'#ffffff',x:a.x,y:a.y,
   start,end,passLink:{from:pair[0].id,to:pair[1].id},path:[{x:b.x,y:b.y}]};
 objects.push(ball);group.clear();selected=ball.id;mode='move';
 option('multiple').checked=false;
 render();status.textContent='Pase creado · '+pair[0].id+' → '+pair[1].id+'. Puedes editar la trayectoria del balón.';
};
option('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await root.requestFullscreen()}
 catch{root.classList.toggle('studio-expanded')}
};
function exportSvg(animated){
 if(animated&&objects.some(o=>o.carryCues?.length)){status.textContent="Los transportes de material necesitan la grabación de vídeo 3D; el SVG animado no los admite.";return}
 const copy=svg.cloneNode(true);
 copy.querySelector('.studio-waypoint-handles')?.remove();
 copy.querySelectorAll('[data-object] > circle[r="22"]').forEach(n=>n.remove());
 copy.setAttribute('xmlns',ns);
 if(animated){
   if(!objects.some(o=>o.path.some(p=>p.x!==o.x||p.y!==o.y))){
     status.textContent='Dibuja al menos una trayectoria con movimiento para exportar una animación.';return;
   }
   const seconds=Math.max(1,Math.min(180,Number(controls.querySelector("[data-duration]").value)||6));
   const speed=Number(controls.querySelector("[data-speed]").value);
   const duration=seconds/speed,repeat=controls.querySelector("[data-loop]").checked;
   const byId=new Map(objects.map(o=>[String(o.id),o]));
   for(const g of copy.querySelectorAll('[data-object]')){
     const o=byId.get(g.dataset.object);
     if(!o)continue;
     // Keep the object's appearance and initial position inside a motion-only wrapper.
     g.setAttribute('transform',transform(o));
     g.removeAttribute('tabindex');g.removeAttribute('role');
     if(!o.path.some(p=>p.x!==o.x||p.y!==o.y))continue;
     const pts=points(o);
     const d=pts.map((p,i)=>(i?'L':'M')+(p.x-o.x)+' '+(p.y-o.y)).join(' ');
     const start=(o.start??0)/100,end=(o.end??100)/100;
     const times=[0],distances=[0];
     if(start>0){times.push(start);distances.push(0)}
     times.push(end);distances.push(1);
     if(end<1){times.push(1);distances.push(1)}
     const wrapper=el('g');
     const motion=el('animateMotion',{path:d,calcMode:'linear',keyTimes:times.join(';'),
       keyPoints:distances.join(';'),dur:duration+'s',repeatCount:repeat?'indefinite':'1',fill:'freeze'});
     g.before(wrapper);wrapper.append(g,motion);
   }
 }
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml'}));
 a.download=animated?'ludomundo-animacion.svg':'ludomundo.svg';
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
}
option('svg').onclick=()=>exportSvg(false);
option('animated-svg').onclick=()=>exportSvg(true);
function points(o){return o.closed?[o,...o.path,o]:[o,...o.path]}
function refreshPassLinks(){
 const playerIds=new Set(objects.filter(o=>o.kind==="alumno").map(o=>o.id));
 for(const o of objects)if(o.carryCues){if(!carryKinds.has(o.kind)||o.path.length||o.passLink||o.shotLink||(o.passSequence&&!validPossessionChain(o))){delete o.carryCues;continue}o.carryCues=o.carryCues.filter(c=>playerIds.has(c.player)).map(c=>c.coPlayer!==undefined&&!playerIds.has(c.coPlayer)?{player:c.player,from:c.from,to:c.to}:c);if(!o.carryCues.length)delete o.carryCues;}
 for(const ball of objects)if(ball.passSequence){if(!flyableKind(ball.kind)||ball.passLink||ball.shotLink){delete ball.passSequence;continue}ball.passSequence=ball.passSequence.filter(s=>playerIds.has(s.from)&&playerIds.has(s.to)&&s.from!==s.to);if(!ball.passSequence.length)delete ball.passSequence;}
 const players=new Map(objects.filter(o=>o.kind==='alumno').map(o=>[o.id,o]));
 for(const ball of objects){
   if(ball.shotSequence){
    if(!validShotSequenceBoard(objects))delete ball.shotSequence;
    continue;
   }
   if(ball.shotLink){
     const link=ball.shotLink,source=players.get(link.from),goal=objects.find(o=>o.id===link.goal&&TARGET_KINDS().has(o.kind)&&!o.path.length);
     if(!source||!goal||!flyableKind(ball.kind)||!ball.path.length||ball.closed||ball.passLink){delete ball.shotLink;continue}
     const a=basePositionAt(source,(ball.start??0)/100),b=basePositionAt(goal,(ball.end??100)/100);
     if(Math.hypot(a.x-ball.x,a.y-ball.y)>45){ball.x=a.x;ball.y=a.y;}
     Object.assign(ball.path.at(-1),{x:b.x,y:b.y});
     continue;
   }
   if(!ball.passLink)continue;
   const source=players.get(ball.passLink.from),target=players.get(ball.passLink.to);
   if(!source||!target||source===target||!flyableKind(ball.kind)||ball.closed||!ball.path.length){
     delete ball.passLink;
     continue;
   }
   const a=positionAt(source,(ball.start||0)/100),b=positionAt(target,(ball.end||100)/100);
   ball.x=a.x;ball.y=a.y;
   Object.assign(ball.path.at(-1),{x:b.x,y:b.y});
 }
 option('unlink').hidden=!(current()?.passLink||current()?.shotLink);
}
option('unlink').onclick=()=>{
 if(!(current()?.passLink||current()?.shotLink))return;
 reset();snapshot();delete current().passLink;delete current().shotLink;render();
 status.textContent='Balón independiente. Se conserva el recorrido.';
};
function addPoint(o,p){
 if(o.passLink||o.shotLink)o.path.splice(-1,0,p);
 else o.path.push(p);
}
function render(){refreshPassLinks();layer.replaceChildren();paths.replaceChildren();for(const o of objects){if(o.path.length){const line=el("polyline",{points:points(o).map(p=>p.x+","+p.y).join(" "),fill:"none",stroke:o.color,"stroke-width":3,"stroke-dasharray":"7 5","marker-end":"url(#studioArrow)"});paths.append(line)}const g=el("g",{transform:transform(o),"data-object":o.id,tabindex:0,role:"button","aria-label":o.kind+" "+o.id});g.append(el("circle",{r:22,fill:"transparent",stroke:o.id===selected||group.has(o.id)?"#fde047":"transparent","stroke-width":3}));if(o.kind==="alumno"){g.append(el("circle",{cy:-10,r:6,fill:o.color,stroke:"#fff"}));g.append(el("path",{d:"M0 -3 V9 M-10 2 L0 -1 L10 2 M-7 19 L0 9 L7 19",fill:"none",stroke:o.color,"stroke-width":5,"stroke-linecap":"round"}))}else if(o.kind==="chino")g.append(el("path",{d:symbols.chino,fill:o.color,stroke:"#fff","stroke-width":1.4}));else if(Object.hasOwn(symbols,o.kind))g.append(el("path",{d:symbols[o.kind],stroke:o.color,"stroke-width":3,fill:"none","stroke-linecap":"round"}));else if(o.kind==="aro")g.append(el("circle",{r:15,fill:"none",stroke:o.color,"stroke-width":5}));else if(o.kind==="cono")g.append(el("path",{d:"M0 -15 L-12 12 H12 Z",fill:o.color,stroke:"#fff"}));else if(o.kind==="balon")g.append(el("circle",{r:9,fill:o.color,stroke:"#fff","stroke-width":2}));else{const material=LudoCatalog.material(o.kind);g.append(el("rect",{x:-11,y:-11,width:22,height:22,rx:5,fill:o.color,stroke:"#fff","stroke-width":1.5}));const text=el("text",{x:0,y:4,"text-anchor":"middle","font-size":"11","font-weight":"700",fill:"#0f172a"});text.textContent=String((material?.label||o.kind||"?").replace(/[^\wÁÉÍÓÚÜÑáéíóúüñ]/g,"").slice(0,2).toUpperCase()||"?");g.append(text)}layer.append(g)}status.textContent=current()?current().kind+" seleccionado · "+mode:"Selecciona o añade un objeto";root.querySelector("[data-act=color]").value=current()?.color||"#38bdf8";refreshInspector();renderHandles();studio3D?.refreshPlayers();studio3D?.draw()}
root.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>{const kind=b.dataset.add;if(kind==="alumno"){if(objects.length>=500){status.textContent="La escena ha alcanzado el límite de objetos.";return}reset();snapshot();const o={id:++serial,kind,x:100+(objects.length%8)*75,y:90+(Math.floor(objects.length/8)%5)*70,color:"#38bdf8",path:[]};objects.push(o);group.clear();selected=o.id;mode="move";render();return}const colors={panuelo:"#f43f5e",peto:"#22c55e",balon:"#ffffff",aro:"#fbbf24",cono:"#fb923c",chino:"#facc15"};addMaterialObject(kind,colors[kind])});
function deleteSelected(){
 const ids=new Set(selection().map(o=>o.id));
 if(!ids.size){status.textContent="Selecciona el objeto que quieras eliminar.";return}
 pause();snapshot();
 if(drag){const pointer=drag.id;drag=null;if(svg.hasPointerCapture(pointer))svg.releasePointerCapture(pointer)}
 objects=objects.filter(o=>!ids.has(o.id));group.clear();selected=null;
 render();preview();
 status.textContent=ids.size===1?"Objeto eliminado. Puedes deshacer y continuar la reproducción.":ids.size+" objetos eliminados. Puedes deshacer y continuar la reproducción.";
}
root.querySelectorAll("[data-act]").forEach(b=>{if(b.dataset.act==="color"){b.onchange=()=>{if(current()){reset();snapshot();selection().forEach(o=>o.color=b.value);render()}};return}b.onclick=()=>{const act=b.dataset.act;if(act==="delete"){deleteSelected();return}const historyAction=act==="undo"||act==="redo";if(historyAction)pause();else reset();const o=current();switch(act){case "move":mode="move";break;case "path":mode="path";break;case "duplicate":if(o){
 const copies=structuredClone(selection());if(copies.length+objects.length>500)return;
 snapshot();group.clear();
 for(const n of copies){
  delete n.passLink;delete n.shotLink;delete n.carryCues;n.id=++serial;
  for(const p of [n,...n.path]){p.x=Math.min(780,p.x+30);p.y=Math.min(460,p.y+30)}
  objects.push(n);selected=n.id;if(copies.length>1)group.add(n.id);
 }
}break;case "redo":if(redo.length){history.push(boardUndoState());restoreUndoState(redo.pop());group.clear();selected=null}break;case "undo":if(history.length){redo.push(boardUndoState());restoreUndoState(history.pop());group.clear();selected=null}break;case "clearpath":if(o){snapshot();o.path=[];delete o.passLink;delete o.shotLink;o.closed=false}break}render();if(historyAction)preview()}});
svg.addEventListener("pointerdown",e=>{if(e.button!==0)return;const handle=e.target.closest("[data-waypoint]");if(handle&&current()){snapshot();drag={id:e.pointerId,waypoint:Number(handle.dataset.waypoint)};svg.setPointerCapture(e.pointerId);return}const hit=e.target.closest("[data-object]");if(hit){
 const id=Number(hit.dataset.object);
 if(option('multiple').checked||e.shiftKey){
   if(selected!==null)group.add(selected);
   if(group.has(id)){group.delete(id);selected=[...group].at(-1)??null}
   else{group.add(id);selected=id}
   render();if(progress>0)preview();svg.focus({preventScroll:true});return;
 }
 if(!option("multiple").checked&&!e.shiftKey)group.clear();
 selected=id;if(progress>0){render();preview();svg.focus({preventScroll:true});return}if(mode==="move"){snapshot();const p=point(e),o=current();drag={id:e.pointerId,dx:o.x-p.x,dy:o.y-p.y};svg.setPointerCapture(e.pointerId)}render();svg.focus({preventScroll:true})}else if(mode==="path"&&current()&&current().path.length<500){snapshot();addPoint(current(),point(e));render()}});
svg.addEventListener("pointermove",e=>{if(!drag||drag.id!==e.pointerId||!current())return;const p=point(e),o=current();if(drag.waypoint!==undefined){if(drag.waypoint===o.path.length-1){delete o.passLink;delete o.shotLink;}o.path[drag.waypoint]=p;render();return}const members=selection(),all=members.flatMap(v=>[v,...(members.length>1?v.path:[])]);
 let dx=p.x+drag.dx-o.x,dy=p.y+drag.dy-o.y;
 for(const v of all){
  dx=Math.max(20-v.x,Math.min(780-v.x,dx));dy=Math.max(20-v.y,Math.min(460-v.y,dy));
 }
 if(members.length===1&&(dx||dy)){delete o.passLink;delete o.shotLink;}
 for(const v of all){v.x+=dx;v.y+=dy}render()});
for(const event of ["pointerup","pointercancel","lostpointercapture"])svg.addEventListener(event,()=>drag=null);
svg.setAttribute("tabindex","0");
svg.addEventListener("keydown",e=>{const hit=e.target.closest("[data-object]");if(hit&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pause();group.clear();selected=Number(hit.dataset.object);render();preview();svg.focus({preventScroll:true})}});
root.addEventListener("keydown",e=>{if(root.classList.contains("hidden")||e.defaultPrevented||!["Delete","Backspace"].includes(e.key)||e.target.closest("input,textarea,select,[contenteditable=true]")||e.ctrlKey||e.metaKey||e.altKey||!selection().length)return;e.preventDefault();deleteSelected();svg.focus({preventScroll:true})});
let progress=0,playing=false,frame=0,last=null;
const controls=document.createElement("div");controls.className="studio-tools";controls.innerHTML='<button type="button" data-play>▶ Reproducir</button><button type="button" data-reset>Reiniciar</button><label>Tiempo <input type="range" min="0" max="1000" value="0" data-time></label><label>Segundos <input type="number" min="1" max="180" value="6" data-duration></label><label>Velocidad <select data-speed><option value="0.5">0,5×</option><option value="1" selected>1×</option><option value="2">2×</option></select></label><label><input type="checkbox" data-loop> Repetir</label>';svg.after(controls);
const time=controls.querySelector("[data-time]"),play=controls.querySelector("[data-play]");
// Persecución libre: conservar formaciones, materiales y secuencias ajenas.
const chaseModes={
 out:["Eliminación","El tocado sale a la banda y espera hasta el final."],
 grow:["Acumulativo","Cada tocado se suma a los perseguidores."],
 ice:["Estatuas","Los tocados se quedan quietos hasta el final."],
 save:["Salvamento","Un compañero libre puede tocar y liberar a una estatua."],
 team:["Dos equipos","Rojo persigue a azul. Los tocados se quedan quietos."],
 home:["Refugio","Corre a la zona verde para ponerte a salvo. Tras unos 2 segundos, vuelve a salir. Los rojos se quedan fuera."]
};
function modeFromRules(g){
 const s=norm([g.rules,g.description,g.development].flat().join(" ")).replace(/\s+/g," ");
 if(/\b(no se (?:elimina|queda|une|suma|salva)|sin (?:eliminacion|refugio|salvamento)|carcel|cadena)\b/.test(s))return "";
 const still=/\b(estatuas?|congelad[oa]s?|inmovil(?:es)?|quiet[oa]s?)\b/.test(s);
 const choices=[];
 if(/\b(eliminad[oa]s?|se eliminan?|abandona la pista)\b/.test(s))choices.push("out");
 if(/\b(se (?:unen?|suman?) a (?:los |las |la |el )?(?:perseguidores|cazadores|grupo que pilla)|cada vez hay mas perseguidores)\b/.test(s))choices.push("grow");
 if(still)choices.push(/(?:salv|liber)\w*.{0,55}(?:toc|compan)|compan\w*.{0,55}(?:salv|liber)/.test(s)?"save":/(dos|2) equipos/.test(s)?"team":"ice");
 if(/(?:refugio|zona segura).{0,30}central|circulo central.{0,30}(?:refugio|zona segura)/.test(s)&&/intercambian (?:los )?roles/.test(s))choices.push("home");
 return choices.length===1?choices[0]:"";
}
const chasePalette={out:"#0475ec",grow:"#0475ed",ice:"#0475ee",save:"#0475ef",team:"#0475fa",home:"#0475fb"};
function savedMode(o){return o.path?.length===100&&o.path[99].at===100?Object.keys(chasePalette).find((k,i)=>chasePalette[k]===o.color||o.color==="#ed20"+(10+i)):undefined}
function exampleBoard(mode){
 const board=Array.from({length:25},(_,i)=>({kind:"alumno",motionCues:[{action:i===0||i===12?"chase":"evade"}]}));
 planFreeChase(board,true,mode);
 return board;
}
function planFreeChase(list,swap=false,mode=""){
 if(mode)swap=true;
 const n=list.length;
 if(n<2||n>60||!list.every(o=>o.kind==="alumno"&&o.motionCues?.length===1&&
   ["evade","chase"].includes(o.motionCues[0].action)&&!o.closed&&!o.carryCues?.length))return false;
 const ids=list.map((_,i)=>i),H=ids.filter(i=>list[i].motionCues[0].action==="chase"),E=ids.filter(i=>!H.includes(i));
 if(!H.length||!E.length)return false;
 if(mode==="team"){H.splice(0,H.length,...ids.filter(i=>i%2===0&&i<n-1));E.splice(0,E.length,...ids.filter(i=>!H.includes(i)))}
 const frozen=new Map(),exit=new Map();
 const safe=q=>mode==="home"&&Math.hypot(...q)<=2.45;
 const shelter=ids.map(()=>({until:0,next:0,run:false}));
 function change(i,action,at){
  const cues=list[i].motionCues,last=cues[cues.length-1];
  last.to=at;cues.push({action,from:at,to:100});
 }
 const unit=(x,y)=>{const l=Math.max(.0001,Math.hypot(x,y));return [x/l,y/l]};
 const limit=(v,b)=>Math.max(-b,Math.min(b,v));
 const angles=ids.map(i=>i*2*Math.PI/n);
 let p=angles.map(a=>[8*Math.cos(a),4.6*Math.sin(a)]),v=angles.map(a=>[-2*Math.sin(a),2*Math.cos(a)]);
 const shield=ids.map(()=>0);
 const targets=[],bound=[8.9,4.95];
 const wire=([x,y])=>({x:+(400+x*40).toFixed(2),y:+(240+y*40).toFixed(2)});
 for(const i of ids){
  const o=list[i];
  Object.assign(o,wire(p[i]),{color:mode?(H.includes(i)?"#ed20"+(10+Object.keys(chasePalette).indexOf(mode)):chasePalette[mode]):H.includes(i)?"#ff210d":"#007aff",start:0,end:100,path:[]});
  Object.assign(o.motionCues[0],{action:H.includes(i)?"chase":"evade",from:0,to:100});
 }
 for(let k=0;k<300;k++){
  if(!E.length){
   for(const i of ids)if(!frozen.has(i)&&!exit.has(i)&&list[i].motionCues.at(-1).action!=="idle")change(i,"idle",k/3+(mode==="grow"?1:0));
   if(mode!=="out"){
    for(let at=k/3+1;at<=100;at++)for(const i of ids)list[i].path.push({...wire(p[i]),at});
    break;
   }
  }
  const rescue=new Map();
  if(mode==="save")for(const [j,since] of frozen){
   if(k-since<14)continue;
   const d=i=>Math.hypot(p[i][0]-p[j][0],p[i][1]-p[j][1]);
   const pool=E.filter(i=>!rescue.has(i));
   if(pool.length)rescue.set(pool.reduce((a,b)=>d(a)<d(b)?a:b),j);
  }
  if(swap&&E.length){
   const taken=new Set();
   for(const i of H){
    const dist=j=>Math.hypot(p[i][0]-p[j][0],p[i][1]-p[j][1]);
    let pool=E.filter(j=>shield[j]<=k&&!safe(p[j])&&!taken.has(j));
    if(!pool.length)pool=E.filter(j=>!taken.has(j));
    if(!pool.length)pool=E;
    if(!pool.includes(targets[i])||k%35===0)
     targets[i]=pool.reduce((a,b)=>dist(a)<=dist(b)?a:b);
    taken.add(targets[i]);
   }
  }
  const next=p.map(([x,y],i)=>{
   if(exit.has(i)){
    const [a,b]=exit.get(i),f=Math.min(1,.32/Math.max(.001,Math.hypot(a-x,b-y)));
    return [x+f*(a-x),y+f*(b-y)]
   }
   if(!E.length||frozen.has(i))return [x,y];
   const dist=j=>Math.hypot(x-p[j][0],y-p[j][1]);
   const nearest=a=>a.reduce((b,j)=>dist(j)<dist(b)?j:b);
   let [u,w]=unit(...v[i]),speed=2.35+.46*Math.sin(k*.1+i);
   if(H.includes(i)){
    if(!swap&&(k%35===0||dist(targets[i])<1.12)){
     const choices=E.filter(j=>dist(j)>2&&j!==targets[i]);
     targets[i]=nearest(choices.length?choices:E);
    }
    const j=targets[i];
    [u,w]=unit(p[j][0]+.32*v[j][0]-x,p[j][1]+.32*v[j][1]-y);
    u*=4;w*=4;speed=3.15;
   }else{
    const j=nearest(H),[a,b]=unit(x-p[j][0],y-p[j][1]),f=2.5*Math.max(0,1-dist(j)/6),side=i%2?-1:1;
    u=1.6*u+f*(a-side*b)+.65*Math.sin(k*.14+i);
    w=1.6*w+f*(b+side*a)+.65*Math.cos(k*.11+i);
   }
   if(rescue.has(i)){
    const q=p[rescue.get(i)];[u,w]=unit(q[0]-x,q[1]-y);u*=4;w*=4;
   }else if(mode==="home"){
    const state=shelter[i],r=Math.hypot(x,y),[nx,ny]=unit(x,y);
    if(E.includes(i)){
     if(k>=state.next&&!state.run&&(dist(nearest(H))<3.65||safe(p[i]))){state.run=true;state.until=0}
     if(state.run){
      if(r<1.78&&!state.until)state.until=k+20;
      if(state.until&&k>=state.until){state.run=false;state.next=k+58}
      else if(state.until&&safe(p[i]))return [x,y];
      else{u=-nx*7;w=-ny*7;speed=3.45}
     }
     if(!state.run&&r<3.4){u=nx*7;w=ny*7;speed=3.2}
    }else{
     state.run=false;
     if(r<3.35&&u*nx+w*ny<0){
      const sign=u*(-ny)+w*nx>=0?1:-1;u=-ny*5*sign;w=nx*5*sign;
     }
    }
   }
   for(const j of ids){
    const d=dist(j);
    if(i===j||exit.has(j)||d>=1.55)continue;
    const f=3*(1.55-d)/Math.max(.0001,d);
    u+=(x-p[j][0])*f;w+=(y-p[j][1])*f;
   }
   const edge=(a,b)=>Math.sign(a)*3*Math.max(0,Math.abs(a)-b+1.6)**2;
   const dir=unit(u-edge(x,8.9),w-edge(y,4.95));
   return dir.map((a,l)=>p[i][l]+.1*(.69*v[i][l]+.31*speed*a));
  });
  for(let r=0;r<8;r++){
   const shift=ids.map(()=>[0,0]);
   for(let i=0;i<n;i++)for(let j=0;j<i;j++){
    if(exit.has(i)||exit.has(j))continue;
    const dx=next[i][0]-next[j][0],dy=next[i][1]-next[j][1],dd=dx*dx+dy*dy;
    if(dd>=.94*.94)continue;
    const d=Math.sqrt(dd),f=.5*(.94-d)/Math.max(d,.0001);
    shift[i][0]+=f*dx;shift[j][0]-=f*dx;shift[i][1]+=f*dy;shift[j][1]-=f*dy;
   }
   for(const i of ids)for(let l=0;l<2;l++)if(!exit.has(i)&&!frozen.has(i))next[i][l]=limit(next[i][l]+shift[i][l],bound[l]);
  }
  if(mode==="home")for(const i of H){
   const r=Math.hypot(...next[i]);if(r<2.8)next[i]=unit(...next[i]).map(x=>2.8*x);
  }
  v=next.map((a,i)=>a.map((b,l)=>(b-p[i][l])*10));p=next;
  if(swap&&(k+1)%3===0&&k<296){
   const at=(k+1)/3;
   if(mode==="save")for(const [i,j] of rescue){
    if(!frozen.has(j)||Math.hypot(p[i][0]-p[j][0],p[i][1]-p[j][1])>1.05)continue;
    frozen.delete(j);E.push(j);shield[j]=k+31;change(j,"evade",at);
   }
   for(const i of H.slice()){
    const j=targets[i];
    if(!E.includes(j)||shield[i]>k||shield[j]>k)continue;
    if(Math.hypot(p[i][0]-p[j][0],p[i][1]-p[j][1])>1.01)continue;
    if(safe(p[j])||(mode==="home"&&Math.hypot(...p[j])<2.8))continue;
    if(mode&&mode!=="home"){
     E.splice(E.indexOf(j),1);shield[i]=shield[j]=k+31;
     if(mode==="grow"){H.push(j);change(j,"chase",at)}
     else if(mode==="out"){
      const slot=exit.size;
      exit.set(j,[-8.75+17.5*(slot%30)/29,slot<30?5.4:-5.4]);
      change(j,"walk",at);
     }else{frozen.set(j,k);change(j,"idle",at)}
     continue;
    }
    H[H.indexOf(i)]=j;E[E.indexOf(j)]=i;
    shield[i]=shield[j]=k+31;
    for(const id of [i,j]){
     const cues=list[id].motionCues;
     cues[cues.length-1].to=at;
     cues.push({action:id===i?"evade":"chase",from:at,to:100});
     targets[id]=undefined;
    }
   }
  }
  if(mode==="out"&&(k+1)%3===0&&k<296)for(const [i,q] of exit){
   if(list[i].motionCues.at(-1).action==="walk"&&Math.hypot(q[0]-p[i][0],q[1]-p[i][1])<.001)change(i,"idle",(k+1)/3);
  }
  if((k+1)%3===0)for(const i of ids)list[i].path.push({...wire(p[i]),at:(k+1)/3});
 }
 return true;
}
function swapRule(g){
 const t=norm([g.rules,g.description,g.development].flat().join(" "));
 return !/\b(no|sin|nunca|eliminad\w*|congelad\w*|carcel|salvar|se suma|se une)\b/.test(t)&&
 /(?:al (?:pillar|tocar|atrapar)|cuando .{0,30}(?:pilla|toca|atrapa))[^.;]{0,80}(?:intercambian (?:los )?(?:roles|papeles)|cambian (?:los |de )?(?:roles|papeles))|(?:pillado|atrapado|tocado) (?:pasa a ser|se convierte en) (?:el |la )?perseguidor/.test(t);
}
function freeRole(o,t=progress){
 if(o.kind!=="alumno"||o.path?.length!==100||o.path[99].at!==100||(!savedMode(o)&&!["#ff210d","#007aff"].includes(o.color)))return "";
 const c=o.motionCues?.find(c=>c.from<=t*100+1e-8&&t*100+1e-8<c.to+(c.to===100?1:0));
 if(savedMode(o)&&c?.action==="walk")return "X";
 if(savedMode(o)&&c?.action==="idle")return o.motionCues.some(m=>m.action==="chase")?"P":savedMode(o)==="out"?"X":"F";
 return c?.action==="chase"?"P":c?.action==="evade"?"E":"";
}
function chaseNumbers(board,t){
 const map=new Map(),events=new Map();
 for(const o of board){
  if(!freeRole(o,0))continue;
  if(savedMode(o)&&savedMode(o)!=="home"){if(freeRole(o,t)==="P")map.set(o.id,map.size+1);continue}
  if(freeRole(o,0)==="P")map.set(o.id,map.size+1);
  for(const c of o.motionCues.slice(1)){
   if(c.from>100*t+1e-8)break;
   if(!events.has(c.from))events.set(c.from,{out:[],into:[]});
   events.get(c.from)[c.action==="chase"?"into":"out"].push(o);
  }
 }
 for(const [at,e] of [...events].sort((a,b)=>a[0]-b[0])){
  for(const o of e.out){
   if(!e.into.length)break;
   const p=o.path[at-1];if(!p)continue;
   const dist=b=>Math.hypot(b.path[at-1].x-p.x,b.path[at-1].y-p.y);
   e.into.sort((a,b)=>dist(a)-dist(b));
   const b=e.into.shift();map.set(b.id,map.get(o.id));map.delete(o.id);
  }
 }
 return map;
}
function pathState(o,t){
 // Posición y distancia recorrida en la trayectoria. Admite puntos
 // temporizados («at», porcentaje 0–100) para esperas y tramos con ritmo
 // propio: ir, detenerse a sostener y volver con un solo objeto. Sin «at»
 // el reparto es uniforme por longitud, idéntico al histórico.
 const pts=points(o);
 const start=o.start||0,end=o.end||100;
 const f=Math.max(0,Math.min(1,(t*100-start)/Math.max(.0001,end-start)));
 if(pts.length<2)return {x:o.x,y:o.y,d:0};
 const seg=(i,j)=>{let L=0;for(let k=i;k<j;k++)L+=Math.hypot(pts[k+1].x-pts[k].x,pts[k+1].y-pts[k].y);return L};
 const anchors=[{f:0,i:0}];
 for(let i=1;i<pts.length;i++){
  const at=pts[i].at;
  if(Number.isInteger(at)&&start<=at&&at<=end){
   const af=(at-start)/(end-start);
   if(af>anchors[anchors.length-1].f+1e-9)anchors.push({f:af,i});
  }
 }
 const walk=(i,j,d)=>{let acc=0;for(let k=i;k<j;k++){const l=Math.hypot(pts[k+1].x-pts[k].x,pts[k+1].y-pts[k].y);if(acc+l>=d&&l>0){const k2=(d-acc)/l;return {x:pts[k].x+(pts[k+1].x-pts[k].x)*k2,y:pts[k].y+(pts[k+1].y-pts[k].y)*k2}}acc+=l}return {x:pts[j].x,y:pts[j].y}};
 if(anchors.length<2){
  const L=seg(0,pts.length-1);
  return {...walk(0,pts.length-1,L*f),d:L*f};
 }
 const cum=[0];
 for(let k=1;k<anchors.length;k++)cum.push(cum[k-1]+seg(anchors[k-1].i,anchors[k].i));
 let a=0;
 for(let k=0;k<anchors.length-1;k++)if(f<=anchors[k+1].f){a=k;break}else a=k;
 const b=Math.min(a+1,anchors.length-1);
 const local=Math.max(0,Math.min(1,(f-anchors[a].f)/Math.max(1e-9,anchors[b].f-anchors[a].f)));
 const L=seg(anchors[a].i,anchors[b].i);
 return {...walk(anchors[a].i,anchors[b].i,L*local),d:cum[a]+L*local};
}
function basePositionAt(o,t){const s=pathState(o,t);return {x:s.x,y:s.y}}
// Underbote: dos calles, pase raso, una vuelta completa y salida del relevo.
function standingHoopRelay(g){
 const s=norm([g?.description,g?.organization,g?.development,g?.rules].flat().join(' '));
 return /\baros?\b/.test(s)&&/vertical|de pie|apoyado en el suelo/.test(s)
  &&/atrav|pas[a-z]* (?:por |dentro)|cruz/.test(s)&&/relev|sustitu|intercambi/.test(s)
  &&/sujet|sosten|sostie|agarr|coge/.test(s)&&/vuelv|regres|volv/.test(s)
  &&!/buscar el aro|a (?:recoger|coger) el aro|dos aros por/.test(s);
}
function standingHoopScene(n,title,lanes=2){
 if(!Number.isInteger(n)||n<3*lanes||n>60)throw Error('Se necesitan al menos tres participantes por fila.');
 const objects=[],cue=(action,from,to)=>({action,from,to});
 for(let lane=0;lane<lanes;lane++){
  const size=Math.floor(n/lanes)+(lane<n%lanes?1:0),y=40+(lane+.5)*400/lanes;
  const front=390,far=650,step=Math.min(32,344/(size-2)),tail=front-step*(size-2);
  const slot=j=>front-step*j,point=(x,at,offset=0)=>({x,y:y+offset,at});
  const player=(x,offset=0)=>{
   const p={id:objects.length+1,kind:'alumno',color:['#2563eb','#ef4444','#16a34a'][lane],
    x,y:y+offset,relayFacing:true,angle:270,start:0,end:100,path:[],motionCues:[]};
   objects.push(p);return p;
  };
  // El relevo se hace desde lados opuestos para dejar libre el paso.
  const holder=player(far,16),queue=Array.from({length:size-1},(_,j)=>player(slot(j)));
  const hoop={kind:'aro',id:objects.length+1,color:'#fbbf24',x:far,y,path:[],carryCues:[]};
  objects.push(hoop);
  function hold(p,from,to,side){
   p.motionCues.push(cue('hold_hoop_vertical',from,to));
   hoop.carryCues.push({player:p.id,from,to});
   p.path.push(point(far,to,16*side));
  }
  function returnToLine(p,t,side){
   p.path.push(point(far-28,t+2,36*side),point(front,t+13,20*side),
    point(front,t+15,20*side),point(tail,t+24,32*side),point(tail,t+26));
  }
  hold(holder,0,24,1);returnToLine(holder,24,1);
  // Tras el segundo arranque también avanza quien regresó primero.
  holder.path.push(point(tail,52),point(slot(size-3),57));
  queue.forEach((p,j)=>{
   if(j>0)p.path.push(point(slot(j),8),point(slot(j-1),13));
   if(j>1){p.path.push(point(slot(j-1),52),point(slot(j-2),57));return}
   const start=j?40:4,side=j?1:-1;
   p.path.push(point(front,start),point(far,start+13),point(far+26,start+16),
    point(far+26,start+18,16*side),point(far,start+20,16*side));
   p.motionCues.push(cue('approach_hoop',start,start+10),cue('duck_hoop',start+10,start+16),
    cue('pass_through_hoop',start+12,start+14));
   hold(p,start+20,j?96:60,side);
   if(!j)returnToLine(p,60,side);
  });
  const third=queue[2]||holder;
  third.path.push(point(front,76),point(far,89),point(far+26,92),point(far+26,94,-16),point(far,96,-16));
  third.motionCues.push(cue('approach_hoop',76,86),cue('duck_hoop',86,92),cue('pass_through_hoop',88,90));
  hold(third,96,100,-1);
 }
 const captions=[[0,'Un compañero sostiene el aro vertical, apoyado en el suelo.'],
 [5,'El primero corre y atraviesa el aro agachado.'],[24,'Quien ha pasado sostiene el aro. Su compañero vuelve a la fila.'],
 [39,'Al recibir el relevo sale el siguiente. Quien vuelve se coloca al final.'],
 [60,'Se intercambian los papeles y el aro sigue en su sitio.'],[75,'El siguiente sale cuando su compañero llega a la fila.']];
 return {objects,duration:24,presentation:{title:title.slice(0,100),cues:captions.map(([at,text])=>({at,text,blue:null,red:null}))}};
}
function isTunnelRelay(g){
 const rules=norm(g?.description).replace(/\s+/g,' ');
 if(/\bunder[ -]?bote\b/.test(norm(g?.title)))return true;
 // Solo seleccionar la plantilla si la ficha especifica el ciclo completo.
 return /\b(dos|2) (equipos|filas)\b/.test(rules)&&/\bfilas?\b/.test(rules)
  &&/\b(balon|pelota)\b/.test(rules)&&/entre (las |sus )?piernas/.test(rules)
  &&/\b(ultimo|ultima)\b/.test(rules)&&/\b(primer[oa]?)\b/.test(rules)
  &&/\b(botando|bota|botar)\b/.test(rules)&&/rodea\w* (?:el |un |su )?cono\b/.test(rules)
  &&/\b(final|cola) de (?:la |su )?fila/.test(rules)
  &&!/(sin botar|sin bote|no (?:se )?bota|tres (equipos|filas)|cuatro (equipos|filas))/.test(rules);
}
const isUnderbote=isTunnelRelay; // Compatibilidad con el importador anterior.
window.studioIsUnderbote=isTunnelRelay;
function tunnelRelayScene(n,title){
 if(!Number.isInteger(n)||n<6||n>60)throw Error("El relevo necesita de 6 a 60 alumnos.");
 const items=[],step=Math.min(36,Math.floor(435/(Math.ceil(n/2)-1)));
 const scale=Math.min(1,step/30);
 const add=(kind,x,y,color,extra={})=>{
  const item={id:items.length+1,kind,x,y,color,path:[],...extra};
  items.push(item);return item;
 };
 const cue=(action,from,to)=>({action,from,to});
 for(let lane=0;lane<2;lane++){
  const y=lane?330:150,side=lane?1:-1,color=lane?'#ef4444':'#2563eb';
  const size=Math.floor((n+1-lane)/2),front=90+step*(size-1);
  const line=Array.from({length:size},(_,i)=>add('alumno',front-step*i,y,color,{
   angle:270,scale,underbote:'line',start:31,end:37,path:[{x:front-step*i+step,y}]
  }));
  const [runner,next]=line;
  line.at(-1).motionCues=[cue('crouch',0,10)];
  const route=[{x:590,y},{x:636,y:y-32*side}];
  for(let k=0;k<=8;k++){
   const a=Math.PI*k/8;
   route.push({x:666+37*Math.sin(a),y:y-37*side*Math.cos(a)});
  }
  route.push({x:610,y:y+64*side},{x:90,y:y+64*side},{x:54,y:y+36*side},{x:54,y},{x:90,y});
  Object.assign(runner,{underbote:'runner',start:23,end:72,path:route,
   motionCues:[cue('crouch',14,23),cue('bounce',23,72),cue('crouch',72,82)]});
  Object.assign(next,{underbote:'next',end:100,path:[{x:front,y,at:37},{x:front,y,at:94},{x:front+90,y,at:100}],
   motionCues:[cue('crouch',86,94),cue('bounce',94,100)]});
  add('cono',666,y,'#fb923c');
  add('balon',90,y,'#ffffff',{scale,underbote:'roll',carryCues:[
   {player:runner.id,from:23,to:72},{player:next.id,from:94,to:100}
  ]});
 }
 const cues=[[0,'Dos filas, piernas abiertas y mirada al cono.'],[6,'El último rueda el balón entre las piernas.'],
  [18,'El primero recoge y sale botando.'],[39,'Rodea el cono y vuelve por fuera.'],
  [68,'Se coloca al final y lanza por el túnel.'],[86,'El siguiente recoge el balón y sale botando.']];
 return {objects:items,duration:20,presentation:{title:title.slice(0,100),cues:cues.map(([at,text])=>({at,text,blue:null,red:null}))}};
}
// Apoyo bilateral durante una flexión o recepción estática.
// La postura explícita de túnel tiene prioridad sobre la base común.
const underboteScene=tunnelRelayScene;
function stanceAt(o,t,moving){
 if(moving)return 0;
 let spread=underboteStance(o,t);
 for(const c of o.motionCues||[]){
  if(t<c.from||t>c.to)continue;
  const width=c.action==='crouch'?.48:c.action==='catch'?.32:0;
  const fade=Math.min(3,(c.to-c.from)/3);
  if(width&&fade>0)spread=Math.max(spread,width*Math.min(1,(t-c.from)/fade,(c.to-t)/fade));
 }
 return spread;
}
function underboteStance(o,t){
 if(!o.underbote)return 0;
 const ramp=x=>Math.min(1,Math.max(0,x/3));
 if(o.underbote==='runner')return ramp(23-t)+ramp(t-72);
 if(o.underbote==='next')return Math.min(ramp(94-t),Math.max(ramp(31-t),ramp(t-37)));
 return o.underbote==='line'?Math.max(ramp(31-t),ramp(t-37)):0;
}
function carryCenter(player,cue,t,board){
 const a=basePositionAt(player,t);
 if(cue.coPlayer===undefined)return a;
 const partner=board.find(o=>o.kind==="alumno"&&o.id===cue.coPlayer);
 if(!partner)return a;
 const b=basePositionAt(partner,t);
 return {x:(a.x+b.x)/2,y:(a.y+b.y)/2};
}
// En un relevo continuo no hay depósito ni nueva recogida.
function directGrip(o,cue,time,seconds){
 if(o.passSequence?.length||o.underbote||!["balon","aro","pica"].includes(o.kind))return null;
 const cues=o.carryCues,i=cues.indexOf(cue);
 for(const j of [i-1,i]){
  const a=cues[j],b=cues[j+1];
  if(!a||!b||a.to!==b.from||a.player===b.player||a.coPlayer!=null||b.coPlayer!=null)continue;
  const span=Math.min(40/seconds,(a.to-a.from)/2,(b.to-b.from)/2);
  if(!(span>0)||Math.abs(time-a.to)>span)continue;
  const u=.5+(time-a.to)/(2*span);
  return {from:a.player,to:b.player,mix:u*u*(3-2*u)};
 }
 return null;
}
function carryState(o,t,board=objects){
 const time=Math.max(0,Math.min(1,t))*100;
 let rest={x:o.x,y:o.y},held=null;
 for(const cue of o.carryCues||[]){
  const player=board.find(p=>p.id===cue.player&&p.kind==='alumno');
  if(!player)continue;
  if(o.underbote==='roll'&&time<cue.to){
   // La pelota llega al receptor antes de la primera posesión.
   const release=cue.from===23?6:77,arrival=cue.from-5;
   const k=Math.max(0,Math.min(1,(time-release)/(arrival-release)));
   const target=basePositionAt(player,cue.from/100);
   rest={x:rest.x+(target.x-rest.x)*k,y:rest.y+(target.y-rest.y)*k};
  }
  if(time<cue.from)break;
  if(time<cue.to){held={player,cue,rest};break}
  const end=carryCenter(player,cue,cue.to/100,board);rest={x:end.x,y:end.y};
 }
 return {rest,held};
}
function positionAt(o,t){
 if(!o.carryCues?.length)return basePositionAt(o,t);
 const {rest,held}=carryState(o,t);
 if(!held)return rest;
 return carryCenter(held.player,held.cue,t,objects);
}
// Cadena de posesión: un balón puede combinar passSequence (pases aéreos
// entre jugadores) y carryCues (posesión en las manos) SI se intercalan sin
// solapes y cada pase sale del portador anterior y llega al receptor que
// toma la posesión. Distingue pase entre jugadores de recogida del suelo.
function validPossessionChain(o){
 if(!o.carryCues?.length||!o.passSequence?.length)return true;
 const carries=[...o.carryCues].sort((a,b)=>a.from-b.from);
 const passes=[...o.passSequence].sort((a,b)=>a.start-b.start);
 for(const c of carries)for(const s of passes)
  if(c.from<s.end&&s.start<c.to)return false; // solape temporal
 for(const s of passes){
  const prev=carries.filter(c=>c.to<=s.start).pop();
  if(prev&&prev.player!==s.from)return false;   // el pase sale del portador
  const next=carries.find(c=>c.from>=s.end);
  if(next&&next.player!==s.to)return false;     // y lo recibe el siguiente
 }
 return true;
}
function validCarryBoard(board){
 const players=new Set(board.filter(o=>o?.kind==='alumno').map(o=>o.id)),busy=new Map();
 for(const o of board){
  if(o?.carryCues===undefined)continue;
  if(!carryKinds.has(o.kind)||!Array.isArray(o.path)||o.path.length||o.passLink||o.shotLink||(o.passSequence&&!validPossessionChain(o))||!Array.isArray(o.carryCues)||o.carryCues.length>20)return false;
  let previous=0;
  for(const cue of o.carryCues){
   if(!cue||typeof cue!=='object')return false;
   const keys=Object.keys(cue),hasCo=keys.includes('coPlayer');
   if(keys.length!==(hasCo?4:3)||!players.has(cue.player)||(hasCo&&(!players.has(cue.coPlayer)||cue.coPlayer===cue.player))||!Number.isInteger(cue.from)||!Number.isInteger(cue.to)||cue.from<previous||cue.from>=cue.to||cue.to>100)return false;
   previous=cue.to;
   for(const pid of hasCo?[cue.player,cue.coPlayer]:[cue.player]){
    const uses=busy.get(pid)||[];
    if(uses.some(x=>x.from<cue.to&&cue.from<x.to&&x.coPlayer===undefined&&cue.coPlayer===undefined))return false;
    uses.push(cue);busy.set(pid,uses);
   }
  }
 }
 return true;
}
function validHoopCaveBoard(board){
 const byId=new Map(board.map(o=>[o.id,o]));
 const distanceToPath=(x,y,poly)=>{let best=Infinity;for(let i=1;i<poly.length;i++){const a=poly[i-1],b=poly[i],dx=b.x-a.x,dy=b.y-a.y,l=dx*dx+dy*dy;const k=l?Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/l)):0;best=Math.min(best,Math.hypot(x-(a.x+dx*k),y-(a.y+dy*k)))}return best};
 for(const o of board){
  if(o.kind!=='alumno')continue;
  for(const cue of (o.motionCues||[]).filter(c=>c.action==='pass_through_hoop')){
   const poly=[{x:o.x,y:o.y},...(o.path||[])];
   // Posición real en el instante del paso: el sostenedor puede desplazarse a
   // buscar el aro antes de sostenerlo, y el aro va con él mientras lo lleva.
   const mid=(cue.from+cue.to)/2;
   const linked=board.some(h=>h.kind==='aro'&&!h.path.length&&(h.carryCues||[]).some(cc=>{
    const holder=byId.get(cc.player);
    if(!holder||holder.kind!=='alumno'||cc.player===o.id)return false;
    if(cc.from>cue.from||cc.to<cue.to)return false;
    if(!(holder.motionCues||[]).some(hc=>hc.action==='hold_hoop_vertical'&&hc.from<=cue.from&&hc.to>=cue.to))return false;
    const at=basePositionAt(holder,mid/100);
    if(Math.hypot(at.x-h.x,at.y-h.y)>90)return false;
    return distanceToPath(h.x,h.y,poly)<=42;
   }));
   if(!linked)return false;
  }
 }
 return true;
}
// Ensayo 3 contra 1. Resolver antes de reproducir conserva la misma
// posesión al pausar, retroceder o guardar una secuencia de cuatro campos.
function planRondo(board,defenderId){
 const ball=board.find(o=>o.kind==='balon');
 const people=new Map(board.filter(o=>o.kind==='alumno').map(p=>[p.id,p]));
 const defender=people.get(defenderId);
 if(!defender||people.size!==4||!ball?.passSequence?.length||!validPassSequenceBoard(board))
  throw Error('Rondo incompatible');
 const sequence=[];
 for(const s of ball.passSequence){
  if(s.from===defenderId||s.to===defenderId||(sequence.length&&sequence.at(-1).to!==s.from))
   throw Error('Cadena de posesión no válida');
  const a=basePositionAt(people.get(s.from),s.start/100);
  const b=basePositionAt(people.get(s.to),s.end/100);
  let best=null;
  for(let t=s.start+1;t<s.end;t++){
   const k=(t-s.start)/(s.end-s.start);
   if(k<.2||k>.8)continue;
   const d=basePositionAt(defender,t/100);
   const gap=Math.hypot(a.x+(b.x-a.x)*k-d.x,a.y+(b.y-a.y)*k-d.y);
   if(gap<=16&&(!best||gap<best.gap))best={gap,t};
  }
  if(best){
   sequence.push({...s,to:defenderId,end:best.t});
   break;
  }
  sequence.push({...s});
 }
 return sequence;
}
function validPassSequenceBoard(board){
 const players=new Set(board.filter(o=>o?.kind==='alumno').map(o=>o.id));
 for(const o of board){
  if(o?.passSequence===undefined)continue;
  if(!flyableKind(o.kind)||o.passLink||o.shotLink||o.closed||!Array.isArray(o.passSequence)||!o.passSequence.length||o.passSequence.length>20)return false;
  let prev=0;
  for(const s of o.passSequence){
   if(!s||Object.keys(s).length!==4||!players.has(s.from)||!players.has(s.to)||s.from===s.to||!Number.isInteger(s.start)||!Number.isInteger(s.end)||s.start<prev||s.start>=s.end||s.end>100)return false;
   prev=s.end;
  }
 }
 return true;
}
function sync2DPositions(){const byId=new Map(objects.map(o=>[o.id,o]));for(const g of layer.children){const o=byId.get(Number(g.dataset.object));if(o){const p=positionAt(o,progress);g.setAttribute("transform",transform(o,p))}}}
function preview(){sync2DPositions();time.value=Math.round(progress*1000);studio3D?.draw()}
function pause(){if(playing)studio3D?.stopAudioRecording();playing=false;cancelAnimationFrame(frame);last=null;play.textContent="▶ Reproducir";studio3D?.stopNarration()}
function reset(){pause();progress=0;preview()}
function tick(t){if(!playing)return;const audioProgress=studio3D?.recordProgress();if(audioProgress!==null&&audioProgress!==undefined)progress=audioProgress;else if(last!==null)progress+=Math.max(0,t-last)*Number(controls.querySelector("[data-speed]").value)/(1000*Math.max(1,Math.min(180,Number(controls.querySelector("[data-duration]").value)||6)));last=t;if(progress>=1){if(controls.querySelector("[data-loop]").checked){progress%=1;studio3D?.stopNarration()}else{progress=1;preview();pause();return}}preview();frame=requestAnimationFrame(tick)}
play.onclick=()=>{if(playing){pause();return}if(progress>=1)progress=0;playing=true;last=null;play.textContent="Ⅱ Pausar";frame=requestAnimationFrame(tick)};
controls.querySelector("[data-reset]").onclick=reset;time.oninput=()=>{pause();progress=Number(time.value)/1000;preview()};
root.querySelector(".studio-tools").addEventListener("pointerdown",e=>{const act=e.target.closest("[data-act]")?.dataset.act;if(["delete","undo","redo"].includes(act))pause();else reset()},true);
svg.addEventListener("pointerdown",e=>{if(e.target.closest("[data-object]")&&!e.target.closest("[data-waypoint]"))pause();else reset()},true);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pause()});
new MutationObserver(()=>{if(root.classList.contains("hidden"))reset()}).observe(root,{attributes:true,attributeFilter:["class"]});

const library=document.createElement("section");library.className="studio-recent";library.innerHTML='<h3>Mis representaciones</h3><label>Buscar juego <input type="search" data-game-search placeholder="Nombre del juego"></label><label>Juego <select data-game></select></label><label>Nombre de la representación <input data-name maxlength="120" placeholder="Ej.: 25 alumnos"></label><button class="primary" data-save>Guardar nueva</button><button class="ghost" data-update disabled>Actualizar abierta</button><button class="ghost" data-new>Nueva pizarra</button><hr><label>Buscar representaciones <input type="search" data-find></label><div data-list></div><p role="status" data-message></p>';root.append(library);
const q=s=>library.querySelector(s),key="ludomundo_final_studio_v1";let records=[],opened=null,openedStamp=null,storageOK=true,boardGameId="";
const msg=s=>q("[data-message]").textContent=s;
try{const raw=JSON.parse(localStorage.getItem(key)||"[]");if(!Array.isArray(raw))throw Error("Formato incorrecto");records=raw}catch(e){storageOK=false;msg("No se pudo leer la biblioteca. No se sobrescribirán los datos.")}
const norm=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
function catalog(){return typeof games!=="undefined"?games.filter(g=>!["page-review","fragment-review"].includes(g.kind)&&!["review","reference"].includes(g.visibility)):[]}
function gameOptions(keep=q("[data-game]").value){const select=q("[data-game]"),terms=norm(q("[data-game-search]").value).trim().split(/\s+/).filter(Boolean);select.replaceChildren(new Option("Selecciona un juego",""));const all=catalog();for(const g of all.filter(g=>String(g.id)===keep||terms.every(t=>norm(g.title+" "+g.id).includes(t))).sort((a,b)=>String(a.title).localeCompare(String(b.title),"es")))select.add(new Option(g.title+" · "+g.id,String(g.id)));select.value=keep}
function persist(next){if(!storageOK){msg("Almacenamiento no disponible.");return false}try{localStorage.setItem(key,JSON.stringify(next));records=next;if(typeof markPending==="function"&&syncState!=="syncing")markPending();return true}catch(e){msg("No se pudo guardar: "+e.message);return false}}
function validPedagogy(p){
 return !!p&&typeof p==="object"&&!Array.isArray(p)&&Object.keys(p).sort().join(",")==="model,plan,schema,version"&&
  p.schema===PEDAGOGY_SCHEMA&&p.version===1&&
  !!p.model&&typeof p.model==="object"&&!Array.isArray(p.model)&&p.model.schema==="ludomundo.pedagogical.v1"&&
  !!p.plan&&typeof p.plan==="object"&&!Array.isArray(p.plan)&&p.plan.schema==="ludomundo.sequence.v1"&&p.plan.ready===true&&Array.isArray(p.plan.steps)&&
  (()=>{try{return JSON.stringify(p).length<=750000}catch(e){return false}})();
}
function setPedagogy(value,statusText){
 pedagogy=value||null;
 const ta=library.querySelector("[data-pedagogical-model]"),planBox=library.querySelector("[data-pedagogical-plan]"),st=library.querySelector("[data-pedagogical-status]");
 if(ta)ta.value=pedagogy?JSON.stringify(pedagogy.model,null,2):"";
 if(planBox)planBox.textContent=pedagogy?JSON.stringify(pedagogy.plan,null,2):"";
 if(st&&statusText!==undefined)st.textContent=statusText;
}
function openRecord(r,play3D=false){
 setTimeout(updateFidelity,0);
 if(!validRecord(r)){msg("Representación no válida.");return}
 if((!play3D||objects.length)&&!confirm("¿Abrir esta representación? Los cambios sin guardar se perderán."))return;changedDiagramRequest();reset();setSimpleStudio(play3D);controls.querySelector("[data-duration]").value=r.duration||6;controls.querySelector("[data-speed]").value=String(r.speed||1);controls.querySelector("[data-loop]").checked=r.loop===true;objects=JSON.parse(JSON.stringify(r.objects));presentation=structuredClone(r.presentation||{title:"",cues:[]});studio3D?.refreshPresentation();serial=Math.max(serial,...objects.map(o=>o.id),0);selected=null;group.clear();history=[];redo=[];opened=r.id;openedStamp=r.updated;q("[data-name]").value=r.name;q("[data-game-search]").value="";gameOptions(r.gameId);boardGameId=r.gameId;q("[data-update]").disabled=false;setPedagogy(r.pedagogy||null,r.pedagogy?"Ficha pedagógica y plan recuperados de la representación guardada.":"Esta representación no tiene ficha pedagógica asociada.");render();msg("Representación abierta.")
 switchView("studio");stage.scrollIntoView({block:"start"});
 if(play3D){const mode=root.querySelector("[data-render-mode]");if(mode)mode.value="3d";const camera=root.querySelector("[data-camera-3d]");if(camera&&(r.id.startsWith("auto3d-")||(r.id===r.gameId+"-studio"&&r.presentation?.cues?.length))){camera.value="auto";camera.dispatchEvent(new Event("change"))}play.click()}
}
function openCircuitDialog(id){
 const g=catalog().find(game=>String(game.id)===String(id));
 if(!g)return;
 const recent=records.filter(r=>r.gameId===String(id)).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)))[0];
 const counts={};
 for(const o of recent?.objects||[])counts[o.kind]=(counts[o.kind]||0)+1;
 const dialog=document.createElement("dialog");dialog.className="video-ai-review";
 const form=document.createElement("form");form.className="form-grid";
 form.innerHTML='<h2 class="full">Circuito editable sin IA</h2><p class="full">Conserva las representaciones anteriores. Ajusta la primera ronda del circuito antes de abrir una pizarra nueva. No consume Gemini ni descarga el vídeo.</p><label>Movimiento<select name="movement"><option value="slalom">Slalom</option><option value="relay">Relevos por calles</option></select></label><label>Dinámica<select name="skill"><option value="none">Sin habilidad específica</option><option value="hoop_cave_relay">Relevo de aro vertical (buscarlo, sostenerlo y atravesarlo)</option><option value="hoop_cave">Aros verticales tipo cueva</option><option value="hoop_spin">Aro girando en la cintura</option><option value="bounce">Bote con la mano</option><option value="dribble">Conducción con el pie</option></select></label><label>Alumnos<input name="students" type="number" min="1" max="60" required></label><label>Calles<input name="lanes" type="number" min="1" max="6" required></label>';
 const students=Math.max(1,Math.min(60,counts.alumno||24));
 form.elements.students.value=students;form.elements.lanes.value=Math.max(2,Math.ceil(students/12));
 if(!/slalom|zig.?zag|eslalon/i.test(g.title+" "+g.description))form.elements.movement.value="relay";
 // Dinámica detectada en la ficha: el circuito local representa lo observado
 // sin consumir cuota de IA.
 const ficha=norm(g.title+" "+g.description+" "+g.material);
 const fetchHoop=/(coger|buscar|recoger|ir a por)\s+(un\s+|el\s+)?aro|aro.{0,30}otro extremo/.test(ficha);
 const verticalHoop=/vertical|sostiene[nr]?\s+(el\s+)?aro|sostiene[nr]?\s+de\s+pie/.test(ficha);
 const detectedSkill=
   verticalHoop&&fetchHoop?"hoop_cave_relay":
   /cueva|sostiene[nr]?.{0,30}vertical|aro.{0,20}vertical/.test(ficha)?"hoop_cave":
   /(girar|gira|girando|rota).{0,30}aro|aro.{0,30}(cintura|cuerpo)/.test(ficha)?"hoop_spin":
   /\bbota(?:r|n)?\b|bote con la mano/.test(ficha)?"bounce":
   /(conduc|dribl|regate).{0,20}(balon|pelota|conduccion)/.test(ficha)?"dribble":"none";
 form.elements.skill.value=detectedSkill;
 const types={ball:["Balones","balon"],hoop:["Aros","aro"],cone:["Conos","cono"],disc:["Chinos (conos bajos)","chino"],stick:["Picas / bastones","pica"],rope:["Cuerdas","cuerda"],bench:["Bancos","banco"],mat:["Colchonetas","colchoneta"],racket:["Raquetas","raqueta"],goal:["Porterías","porteria"]};
 for(const material of LudoCatalog.materials())if(!Object.values(types).some(([,symbol])=>symbol===material.id))types[material.id]=[material.label,material.id];
 for(const [kind,[label,symbol]] of Object.entries(types)){
   const l=document.createElement("label"),n=document.createElement("input");l.textContent=label;n.type="number";n.name=kind;n.min=0;n.max=100;n.required=true;n.value=counts[symbol]||0;l.append(n);form.append(l);
 }
 // La dinámica de aros necesita al menos un aro por calle (dos en la cueva
 // estática); se ajusta al elegir la habilidad o cambiar las calles.
 const syncHoops=()=>{
   const skill=form.elements.skill.value,lanesNow=Number(form.elements.lanes.value)||2;
   if(skill==="hoop_cave_relay"||skill==="hoop_cave")
     form.elements.hoop.value=Math.max(Number(form.elements.hoop.value)||0,skill==="hoop_cave"?2*lanesNow:lanesNow);
 };
 syncHoops();
 form.elements.skill.onchange=syncHoops;form.elements.lanes.oninput=syncHoops;
 const message=document.createElement("p");message.className="full";message.setAttribute("role","status");
 const create=document.createElement("button");create.type="submit";create.className="primary";create.textContent="Abrir circuito en LUDO Studio";
 const cancel=document.createElement("button");cancel.type="button";cancel.textContent="Cancelar";cancel.onclick=()=>dialog.close();
 form.append(message,create,cancel);dialog.append(form);document.body.append(dialog);
 dialog.addEventListener("close",()=>dialog.remove(),{once:true});
 dialog.addEventListener("cancel",e=>{if(create.disabled)e.preventDefault()});
 form.onsubmit=async e=>{
   e.preventDefault();if(create.disabled)return;
   if(objects.length&&!confirm("¿Abrir una pizarra nueva? Guarda antes los cambios que quieras conservar."))return;
   create.disabled=cancel.disabled=true;
   try{
     const cfg=getSettings();if(!cfg.token)throw Error("Conecta primero con el NAS.");
     const plan={layout:"rows",movement:form.elements.movement.value,lanes:Number(form.elements.lanes.value),skill:form.elements.skill.value,materials:Object.fromEntries(Object.keys(types).map(k=>[k,Number(form.elements[k].value)]))};
     const r=await fetch(cfg.url+"/video-ai/circuit",{method:"POST",headers:{"X-MotorLab-Token":cfg.token,"Content-Type":"application/json"},body:JSON.stringify({plan,students:Number(form.elements.students.value)}),signal:AbortSignal.timeout(15000)});
     const data=await r.json();if(!r.ok||!Array.isArray(data.objects))throw Error(data.error||"Circuito no disponible.");
     dialog.close();if(gameDialog.open)gameDialog.close();
     loadDraft(String(id),data.objects,("Circuito · "+g.title).slice(0,120));
     controls.querySelector("[data-duration]").value=data.duration;
     controls.querySelector("[data-speed]").value="1";controls.querySelector("[data-loop]").checked=false;
     switchView("studio");stage.scrollIntoView({block:"start"});msg("Circuito preparado. Reproduce y pulsa Guarda nueva para conservarlo sin sustituir el original.");
   }catch(err){message.textContent=err.message;create.disabled=cancel.disabled=false}
 };
 dialog.showModal();
}
function readyAutoRecord(id){
 // Convención unificada auto3d- y convención histórica <id>-studio del
 // commit de Vídeo IA (con o sin textos explicativos): ambas son la
 // representación automática del juego a efectos de regeneración.
 return records.find(r=>r.id==="auto3d-"+id)||
        records.find(r=>r.id===id+"-studio"&&r.gameId===String(id)&&String(id).startsWith("video-"));
}
window.studioForGame=(id,container)=>{
 const matches=records.filter(r=>r.gameId===String(id));
 const section=document.createElement("section"),title=document.createElement("h3");
 title.textContent="LUDO Studio · "+matches.length+" representaciones";section.append(title);
 for(const r of matches){
   const b=document.createElement("button");b.className="ghost";
   b.textContent=r.name+(r.objects.some(o=>o.path.length)?" · Animación":" · Esquema");
   b.onclick=()=>{gameDialog.close();openRecord(r)};section.append(b);
 }
 const previous=read('ludomundo_final_diagrams',{})[id];
 if(previous){
   const b=document.createElement("button");b.className="ghost";
   b.textContent="Abrir esquema anterior";
   b.onclick=()=>{
     try{
       const converted=decodeDiagram({...previous,format:'ludomundo-diagram-v1'},String(id));
       if(objects.length&&!confirm("¿Abrir el esquema anterior? Se perderán los cambios de pizarra sin guardar."))return;
       gameDialog.close();switchView("studio");
       loadDraft(String(id),converted,"Esquema recuperado");
       stage.scrollIntoView({block:"start"});
     }catch{b.textContent="Esquema incompatible. Se conserva el original."}
   };
   section.append(b);
 }
 const add=document.createElement("button");
 add.textContent="Nueva representación";add.className="primary";
 add.onclick=()=>{
   if(objects.length&&!confirm("¿Abrir una pizarra nueva? Guarda antes los cambios que quieras conservar."))return;
   setSimpleStudio(false);reset();setPedagogy(null,"");objects=[];presentation={title:"",cues:[]};studio3D?.refreshPresentation();group.clear();selected=null;opened=null;history=[];redo=[];
   q("[data-game-search]").value="";q("[data-name]").value="";q("[data-update]").disabled=true;
   gameOptions(String(id));boardGameId=String(id);changedDiagramRequest();gameDialog.close();switchView("studio");render();stage.scrollIntoView({block:"start"});
 };
 const animate=document.createElement('button');
 animate.textContent='Crear animación';animate.className='ghost';
 animate.onclick=()=>window.prepareGameAnimation(id,gameDialog);
 const quick=document.createElement("button"),quickStatus=document.createElement("p");
 quick.type="button";quick.className="primary";quick.textContent=readyAutoRecord(id)?"Ver 3D automático":"Generar 3D automáticamente";quick.dataset.auto3dGame=String(id);quickStatus.setAttribute("role","status");
 quick.onclick=async()=>{
  const ready=readyAutoRecord(id);
  if(ready&&(!(isTunnelRelay(card)||standingHoopRelay(card))||!window.studioAutoNeedsUpdate(id))){gameDialog.close();openRecord(ready,true);return}
  if(ready&&!confirm("¿Regenerar el 3D automático del relevo con dos filas? Se sustituirá la versión automática anterior."))return;
  quick.disabled=true;quickStatus.textContent="Preparando la representación…";
  try{const result=await window.studioAutoGenerate(id);quickStatus.textContent=result.message;if(result.record){quick.textContent="Ver 3D automático";if(gameDialog.open&&quick.isConnected){gameDialog.close();openRecord(result.record,true)}}}
  catch(e){quickStatus.textContent=e.message}finally{quick.disabled=false}
 };
 section.append(quick,quickStatus,add,animate);
 const card=catalog().find(game=>String(game.id)===String(id));
 if(/\baros?\b/.test(norm([card?.material,card?.description,card?.development].join(" ")))||matches.some(r=>r.objects.some(o=>o.kind==="aro"))){
  const relay=document.createElement("button");
  relay.type="button";relay.className="ghost";relay.textContent="Relevo con aro ya sujeto";
  relay.onclick=async()=>{
   if(!confirm("¿Generar dos filas con un aro vertical ya sujeto por equipo? Se sustituirá la versión automática anterior y se conservarán las manuales."))return;
   relay.disabled=quick.disabled=true;
   try{
    const result=await window.studioAutoGenerate(id,{standingRelay:true});
    quickStatus.textContent=result.message;
    if(result.record&&gameDialog.open){gameDialog.close();openRecord(result.record,true)}
   }catch(e){quickStatus.textContent=e.message}
   finally{relay.disabled=quick.disabled=false}
  };
  section.append(relay);
 }
 if(String(id)==="120j-007"){
   const demo=document.createElement("button");demo.type="button";demo.className="ghost";demo.textContent="Demostración local de parejas (sin IA)";
   demo.onclick=()=>openMirrorDemo(gameDialog);section.append(demo);
 }
 if(String(id).startsWith("video-")){
   const circuit=document.createElement("button");circuit.type="button";circuit.className="ghost";circuit.textContent="Crear circuito sin IA";
   circuit.onclick=()=>openCircuitDialog(id);section.append(circuit);
 }
 container.append(section);
};
function listRecords(){const list=q("[data-list]");list.replaceChildren();const terms=norm(q("[data-find]").value).trim().split(/\s+/).filter(Boolean);const filtered=records.filter(r=>terms.every(t=>norm(r.name+" "+r.title+" "+r.gameId).includes(t))).sort((a,b)=>String(b.updated).localeCompare(String(a.updated)));if(!filtered.length)list.textContent="No hay representaciones que coincidan.";for(const r of filtered){const row=document.createElement("div");row.className="studio-recent-item";const label=document.createElement("strong");label.textContent=r.name+" · "+r.title+(r.pedagogy?" · ficha pedagógica":"");row.append(label);for(const [title,action] of [["Abrir",()=>openRecord(r)],["Renombrar",()=>{
 const name=prompt("Nombre de la representación",r.name)?.trim();
 if(!name||name===r.name)return;
 if(persist(records.map(x=>x.id===r.id?{...x,name,updated:new Date().toISOString()}:x))){
   if(opened===r.id){q("[data-name]").value=name;openedStamp=records.find(x=>x.id===opened).updated}
   listRecords();msg("Cambio local pendiente de confirmación.");
 }
}],["Eliminar",()=>{if(confirm("¿Eliminar "+r.name+"?")&&writeTombs({...tombs,[r.id]:new Date().toISOString()})&&persist(records.filter(x=>x.id!==r.id))){if(opened===r.id){opened=null;q("[data-update]").disabled=true}listRecords();msg("Eliminada en este dispositivo. Sincroniza para confirmar la baja en el NAS.")}}]]){const button=document.createElement("button");button.type="button";button.className="ghost";button.textContent=title;button.onclick=action;row.append(button)}list.append(row)}}
// Fidelidad de la representación respecto a la ficha del juego: los
// materiales que la ficha menciona deberían estar en la escena (aviso).
function fidelityHints(game){
 if(!game)return "";
 const text=norm((game.description||"")+" "+(game.material||""));
 const missing=[];
 for(const m of (window.LudoCatalog?LudoCatalog.materials():[])){
  const words=[m.label,...(m.synonyms||[])].map(norm);
  if(words.some(w=>w.length>3&&new RegExp("(?:^|[^a-zà-ÿ])"+w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&")+"(?:[^a-zà-ÿ]|$)").test(text))){
   const kind=m.id==="balon"?"balon":m.id;
   if(!objects.some(o=>o.kind===kind))missing.push(m.label.toLowerCase());
  }
 }
 return missing.length?" · Ficha menciona material sin representar: "+missing.join(", "):"";
}
function pendingModel(){
 const text=q("[data-pedagogical-model]")?.value.trim()||"";
 if(!text)return !!pedagogy;
 try{return !pedagogy||JSON.stringify(JSON.parse(text))!==JSON.stringify(pedagogy.model)}
 catch{return true}
}
function save(update,compiled=null){
 const items=compiled?.objects??objects,association=compiled?.pedagogy??pedagogy;
 function reject(reason){if(compiled)throw Error(reason);msg(reason);return false}
 if(!compiled&&pendingModel())return reject("Hay cambios en la ficha sin compilar. Compila o recupera la ficha anterior antes de guardar.");
 if(!validPresentation(presentation))return reject("Revisa los textos y marcadores antes de guardar.");
 if(!validCarryBoard(items))return reject("Revisa los transportes del material antes de guardar.");
 const g=catalog().find(g=>String(g.id)===q("[data-game]").value);
 const name=q("[data-name]").value.trim()||(compiled?"Secuencia pedagógica":"");
 if(!g||!name||!items.length)return reject("Selecciona un juego, escribe un nombre y añade objetos.");
 if(boardGameId&&boardGameId!==String(g.id))return reject("La pizarra pertenece a otro juego. Abre una pizarra nueva antes de guardar.");
 const original=records.find(r=>r.id===opened);
 if(update&&(original?.gameId!==String(g.id)||original?.updated!==openedStamp))
  return reject("El original cambió. Guarda una representación nueva o vuelve a abrirlo.");
 if(compiled){
  if(typeof syncState!=="undefined"&&syncState==="syncing")return reject("Espera a que termine la sincronización y vuelve a intentarlo.");
  const stored=JSON.parse(localStorage.getItem(key)||"[]");
  if(JSON.stringify(stored)!==JSON.stringify(records))return reject("La biblioteca cambió en otra ventana. Revisa los cambios antes de guardar.");
 }
 const record={id:update?opened:(globalThis.crypto?.randomUUID?.()||Date.now()+"-"+Math.random()),gameId:String(g.id),title:g.title,name,loop:controls.querySelector("[data-loop]").checked,speed:Number(controls.querySelector("[data-speed]").value),duration:Math.min(180,Math.max(1,Number(controls.querySelector("[data-duration]").value)||6)),objects:JSON.parse(JSON.stringify(items)),...(presentation.title||presentation.cues.length?{presentation:structuredClone(presentation)}:{}),...(association?{pedagogy:structuredClone(association)}:{}),updated:new Date().toISOString()};
 if(!validRecord(record))return reject("Revisa los objetos, acciones y referencias antes de guardar.");
 if(!persist([...records.filter(r=>r.id!==record.id),record]))return reject("No se pudo guardar en este navegador. Comprueba el espacio disponible.");
 opened=record.id;openedStamp=record.updated;boardGameId=record.gameId;
 q("[data-update]").disabled=false;listRecords();msg("Guardada en este navegador."+fidelityHints(g));
 return true
}
q("[data-save]").onclick=()=>save(false);q("[data-update]").onclick=()=>save(true);q("[data-new]").onclick=()=>{if(!confirm("¿Vaciar la pizarra? Los cambios sin guardar se perderán."))return;reset();setPedagogy(null,"");objects=[];presentation={title:"",cues:[]};studio3D?.refreshPresentation();selected=null;group.clear();history=[];redo=[];opened=null;boardGameId=q("[data-game]").value;changedDiagramRequest();q("[data-name]").value="";q("[data-update]").disabled=true;render()};q("[data-game-search]").oninput=()=>gameOptions("");q("[data-game]").onfocus=()=>gameOptions();q("[data-find]").oninput=listRecords;
new MutationObserver(()=>{if(!root.classList.contains("hidden")){gameOptions();listRecords()}}).observe(root,{attributes:true,attributeFilter:["class"]});listRecords();

const aiBox=document.createElement("fieldset");aiBox.innerHTML='<legend>Generar representación con IA</legend><label><input type="checkbox" data-animated> Pedir animación con desplazamientos</label><label><input type="checkbox" data-choreography checked> Generar acciones y transportes 3D según las reglas (requiere animación)</label><label>Alumnos <input type="number" min="1" max="60" value="25" data-ai-students></label><label>Material y organización <textarea maxlength="1000" data-ai-notes placeholder="Ej.: 5 grupos, 5 aros"></textarea></label><button type="button" class="primary" data-ai-generate>Generar propuesta</button><button type="button" data-ai-apply disabled>Aplicar a una nueva pizarra</button><p role="status" data-ai-status></p>';library.insertBefore(aiBox,q("[data-save]"));
 const aq=s=>aiBox.querySelector(s),aiStatus=s=>{aq("[data-ai-status]").textContent=s;studioGenerationStatus.textContent=s};let draft=null;
 // Compilación explícita: trabaja sobre la pizarra actual y nunca llama a IA.
 // Se rechazan interacciones cuya traducción visual todavía no es fiel.
 const pedagogyBox=document.createElement("fieldset");
 pedagogyBox.innerHTML='<legend>Compilar ficha pedagógica · sin IA (experimental)</legend><p>Prepara primero la pizarra y asigna los identificadores de sus alumnos y materiales en la ficha estructurada. Solo se trasladan acciones motrices y posesiones simples sobre rutas existentes. La recogida no tiene gesto 3D: el material aparece sujeto al terminar el paso. No se representan entrega, eliminación ni otras interacciones; se bloquean sin cambiar la pizarra. La ficha y el plan compilados se guardan con la representación y se recuperan al abrirla.</p><label>Ficha ludomundo.pedagogical.v1 <textarea data-pedagogical-model maxlength="250000" rows="6"></textarea></label><button type="button" data-pedagogical-compile>Compilar sobre esta pizarra</button><p role="status" data-pedagogical-status></p><details><summary>Plan compilado asociado</summary><pre data-pedagogical-plan></pre></details>';
 library.insertBefore(pedagogyBox,aiBox);
 const pedagogyStatus=pedagogyBox.querySelector("[data-pedagogical-status]");
 const modelField=pedagogyBox.querySelector("[data-pedagogical-model]");
 const restoreModel=document.createElement("button");
 restoreModel.type="button";restoreModel.textContent="Descartar cambios de la ficha";
 restoreModel.onclick=()=>{
  if(pendingModel()&&confirm("¿Descartar los cambios sin compilar de la ficha?"))
   setPedagogy(pedagogy,pedagogy?"Ficha compilada recuperada.":"Borrador descartado.");
 };
 modelField.addEventListener("input",()=>{
  const edited=pendingModel();
  pedagogyStatus.textContent=edited?"Ficha sin compilar. Guardado pendiente.":"";
  q("[data-pedagogical-plan]").textContent=edited||!pedagogy?"":JSON.stringify(pedagogy.plan,null,2);
 });
 pedagogyBox.append(restoreModel);
 const pedagogyButton=pedagogyBox.querySelector("[data-pedagogical-compile]");
 const compileSave=document.createElement("button");
 compileSave.type="button";compileSave.dataset.pedagogicalSave="";
 compileSave.textContent="Compilar y guardar";
 pedagogyButton.after(compileSave);
 const note=document.createElement("p");
 note.textContent="Guarda en este navegador. Si has abierto una representación, se actualizará esa misma. La sincronización con el NAS se realiza por separado.";
 compileSave.after(note);
 compileSave.onclick=()=>compileBoard(true);
 pedagogyButton.onclick=()=>compileBoard(false);
 async function compileBoard(autoSave){
  if(pedagogyButton.disabled)return;
  const before=boardSignature(),gameId=q("[data-game]").value;
  const target=opened,stamp=openedStamp;
  try{
   if(!objects.length||!gameId||!catalog().some(g=>String(g.id)===gameId))throw Error("Selecciona un juego y prepara una pizarra antes de compilar.");
   if(boardGameId&&boardGameId!==gameId)throw Error("La pizarra pertenece a otro juego; no se ha modificado.");
   const text=pedagogyBox.querySelector("[data-pedagogical-model]").value;
   if(text.length>250000)throw Error("La ficha es demasiado grande.");
   let model;try{model=JSON.parse(text)}catch(e){throw Error("La ficha no es un JSON válido.")}
   const cfg=getSettings();if(!cfg.token)throw Error("La compilación necesita el servicio local configurado; no utiliza Gemini.");
   compileSave.disabled=pedagogyButton.disabled=true;pedagogyStatus.textContent="Compilando sin IA…";
   const response=await fetch(cfg.url+"/studio/compile-pedagogical",{method:"POST",headers:{"X-MotorLab-Token":cfg.token,"Content-Type":"application/json"},body:JSON.stringify({model}),signal:AbortSignal.timeout(15000)});
   const data=await response.json();if(!response.ok)throw Error(data.error||"No se pudo compilar la ficha.");
   if(opened!==target||openedStamp!==stamp||modelField.value!==text||boardSignature()!==before||q("[data-game]").value!==gameId)throw Error("La ficha o la pizarra cambió durante la compilación; no se ha aplicado.");
   const plan=data.plan;
   if(!plan?.ready)throw Error((plan?.unresolved||["Falta coordinación explícita."]).join(" "));
   if(plan.state)throw Error("Las reglas de estado aún no se representan fielmente en 3D; no se ha modificado la pizarra.");
   const unsupported=[...new Set((plan.steps||[]).filter(s=>s.kind==="state"||s.stateEvent||(s.kind==="material"&&!['pick','carry'].includes(s.type))).map(s=>s.kind==="state"?"cambio de estado":s.stateEvent?"acontecimiento de estado":s.type))];
   if(unsupported.length)throw Error("Sin traducción 3D verificada: "+unsupported.join(", ")+". No se ha modificado la pizarra.");
   if((plan.materials||[]).some(m=>m.initial?.status==="supported"))throw Error("El apoyo inicial material-sobre-material aún no se traduce a 3D; no se ha modificado la pizarra.");
   const envelope={schema:PEDAGOGY_SCHEMA,version:1,model:structuredClone(model),plan:structuredClone(plan)};
   if(!validPedagogy(envelope))throw Error("La ficha o el plan compilado no cumplen el formato de persistencia; no se ha modificado la pizarra.");
   // Un cambio de notas puede producir el mismo plan. No repetir acciones ni transportes.
   if(autoSave&&pedagogy&&JSON.stringify(plan)===JSON.stringify(pedagogy.plan)){
    save(!!target,{objects,pedagogy:envelope});
    setPedagogy(envelope,"Ficha guardada en este navegador. Se conserva la secuencia ya aplicada.");
    return
   }
   const board=structuredClone(objects),used=new Set();
   for(const material of plan.materials||[]){
    let candidates=board.filter(o=>o.kind===material.kind&&!used.has(o.id));
    if(material.sceneId!==undefined)candidates=candidates.filter(o=>o.id===material.sceneId);
    else if(candidates.some(o=>o.materialId===material.id))candidates=candidates.filter(o=>o.materialId===material.id);
    if(candidates.length!==1)throw Error("Identifica un único objeto de escena para «"+material.id+"» mediante sceneId.");
    if(candidates[0].materialId&&candidates[0].materialId!==material.id)throw Error("El material ya está vinculado a otra instancia.");
    if(candidates[0].carryCues?.length)throw Error("El material «"+material.id+"» ya tiene transportes; no se han sobrescrito.");
    candidates[0].materialId=material.id;used.add(candidates[0].id);
   }
   const applied=LudoEngine.sequence.execute(plan,board);
   const rejected=applied.trace.filter(s=>!s.applied);
   if(rejected.length)throw Error("Pasos no ejecutados: "+rejected.map(s=>s.id+" ("+s.reason+")").join(", "));
   if(applied.unmatched.length||applied.notices.length)throw Error("La escena requiere revisión: "+[...applied.unmatched,...applied.notices].join("; "));
   for(const o of applied.objects)for(const cue of o.carryCues||[]){
    const player=applied.objects.find(p=>p.kind==="alumno"&&p.id===cue.player);
    const rest=carryState(o,cue.from/100,applied.objects).rest;
    const pos=player&&basePositionAt(player,cue.from/100);
    if(!pos||Math.hypot(rest.x-pos.x,rest.y-pos.y)>45)throw Error("El alumno está demasiado lejos del material al recogerlo o recibirlo.");
   }
   const candidate={id:"revision-pedagogica",gameId,title:"Revisión",name:"Revisión",updated:new Date().toISOString(),objects:applied.objects,pedagogy:envelope};
   if(!validRecord(candidate))throw Error("La secuencia resultante no cumple el formato de Studio; no se ha modificado la pizarra.");
   if(autoSave)save(!!target,candidate);
   reset();snapshot();objects=applied.objects;selected=null;group.clear();boardGameId=gameId;
   if(!q("[data-name]").value.trim())q("[data-name]").value="Secuencia pedagógica";
   render();
   setPedagogy(envelope,autoSave?"Ficha y plan guardados en este navegador. La sincronización con el NAS queda pendiente.":"Secuencia aplicada y editable; guarda la representación. La ficha y el plan quedan asociados y se guardarán con ella. La recogida no tiene gesto: el material aparece sujeto al terminar el paso. Las rutas existentes no se generan a partir de la ficha.");
  }catch(e){pedagogyStatus.textContent=String(e.message||e)}finally{compileSave.disabled=pedagogyButton.disabled=false}
 };
// Contador de solicitudes de Gemini disponibles y hora de restablecimiento
// (la cuota se renueva a medianoche de America/Los_Angeles).
const quotaLine=document.createElement("p");
quotaLine.className="studio-quota";quotaLine.setAttribute("role","status");
aiBox.insertBefore(quotaLine,aq("[data-ai-generate]"));
function geminiResetLabel(){
 const now=new Date();
 const laParts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).format(now).split("-");
 const next=new Date(Date.UTC(Number(laParts[0]),Number(laParts[1])-1,Number(laParts[2])+1,8,0,0));
 return new Intl.DateTimeFormat(undefined,{hour:"2-digit",minute:"2-digit"}).format(next);
}
async function refreshQuota(){
 try{
  const cfg=getSettings();if(!cfg.token){quotaLine.textContent="";return}
  const r=await fetch(cfg.url+"/usage",{headers:{"X-MotorLab-Token":cfg.token},signal:AbortSignal.timeout(8000)});
  if(!r.ok)return;
  const u=await r.json();
  const left=Math.max(0,(u.geminiLimit??0)-(u.geminiAttempts??0));
  quotaLine.textContent=typeof u.geminiLimit==="number"
    ?"Gemini: "+left+" de "+u.geminiLimit+" solicitudes disponibles · se restablece a las "+geminiResetLabel()
    :"";
 }catch(e){quotaLine.textContent=""}
}
new MutationObserver(()=>{if(!root.classList.contains("hidden"))refreshQuota()}).observe(root,{attributes:true,attributeFilter:["class"]});
refreshQuota();
// The scene source remains visible even in simple playback mode.
const studioGenerationStatus=document.createElement("p");studioGenerationStatus.className="studio-generation-status";studioGenerationStatus.setAttribute("role","status");
const mirrorDemoButton=document.createElement("button");mirrorDemoButton.type="button";mirrorDemoButton.className="ghost";mirrorDemoButton.textContent="Demostración local de El espejo · sin IA";
mirrorDemoButton.onclick=()=>openMirrorDemo();aiBox.append(mirrorDemoButton);
const chaseDemoButton=document.createElement("button");
chaseDemoButton.type="button";chaseDemoButton.className="ghost";
chaseDemoButton.textContent="Persecución 3D · 25 alumnos · 30 s";
aiBox.append(chaseDemoButton);
const swapDemo=chaseDemoButton.cloneNode(false);
swapDemo.textContent="Pilla-pilla · cambio de roles · 30 s";
aiBox.append(swapDemo);
swapDemo.onclick=()=>showChase(true);
chaseDemoButton.onclick=()=>showChase(false);
for(const [key,[title]] of Object.entries(chaseModes)){
 const btn=chaseDemoButton.cloneNode(false);btn.textContent=title;
 btn.onclick=()=>showChase(true,key);aiBox.append(btn);
}
function showChase(swap,mode=""){
 if(objects.length&&!confirm("Se abrirá una demostración temporal. Si tienes cambios sin guardar, cancela y guárdalos primero."))return;
 const board=Array.from({length:25},(_,i)=>({kind:"alumno",motionCues:[{action:i===0||i===12?"chase":"evade"}]}));
 if(!planFreeChase(board,swap,mode))return;
 loadDraft("",board,mode?chaseModes[mode][0]:swap?"Pilla-pilla · cambio de roles":"Persecución libre · prueba");
 controls.querySelector("[data-duration]").value=30;
 controls.querySelector("[data-speed]").value="1";
 controls.querySelector("[data-loop]").checked=false;
 const cam=root.querySelector("[data-camera-3d]");
 cam.value="group";cam.dispatchEvent(new Event("change"));
 root.querySelector("[data-render-mode]").value="3d";
 aiStatus(mode?chaseModes[mode][1]:"P1 y P2 persiguen. Los 23 alumnos azules escapan. Prueba sin guardar.");
 stage.scrollIntoView({block:"start"});play.click();
};
function mirrorDemo(){
 const g=catalog().find(game=>String(game.id)==="120j-007");
 if(!g||norm(g.title)!=="el espejo"||!norm(g.description).includes("imitar"))throw Error("La ficha de El espejo no está disponible o ha cambiado.");
 const items=[];const schedule=[["arms",0,15],["reach_left",16,32],["crouch",33,49],["balance_right",50,66],["reach_right",67,83],["jump",84,100]];
 const mirrored={reach_left:"reach_right",reach_right:"reach_left",balance_left:"balance_right",balance_right:"balance_left"};
 const actions=[];
 for(const [x,y] of [[150,100],[450,100],[150,260],[450,260]]){
  const i=items.length;items.push({kind:"blue",x:x-32,y,angle:270,path:[]},{kind:"red",x:x+32,y,angle:90,path:[]});
  for(const [action,from,to] of schedule){actions.push({player:i,action,from,to},{player:i+1,action:mirrored[action]||action,from,to})}
 }
 return decodeDiagram({format:"ludomundo-diagram-v1",gameId:"120j-007",items,actions,transports:[]},"120j-007");
}
function openMirrorDemo(dialog){
 try{
  const board=mirrorDemo();
  if(objects.length&&!confirm("¿Abrir la demostración local? Guarda antes los cambios que quieras conservar."))return;
  if(dialog?.open)dialog.close();
  loadDraft("120j-007",board,"El espejo · demostración local (sin IA)");
  controls.querySelector("[data-duration]").value=16;controls.querySelector("[data-speed]").value="1";controls.querySelector("[data-loop]").checked=true;
  presentation={title:"El espejo · demostración local",cues:[{at:0,text:"Por parejas, uno realiza gestos y el compañero los imita.",blue:null,red:null},{at:33,text:"Imita también las flexiones y los equilibrios.",blue:null,red:null},{at:67,text:"Copia los movimientos de brazos y los saltos.",blue:null,red:null}]};
  studio3D?.refreshPresentation();switchView("studio");setSimpleStudio(true);
  const camera=root.querySelector("[data-camera-3d]");camera.value="auto";camera.dispatchEvent(new Event("change"));
  root.querySelector("[data-render-mode]").value="3d";
  aiStatus("Demostración local de El espejo · 8 alumnos, 4 parejas, 48 acciones coordinadas. Sin Gemini. No guardada.");
  stage.scrollIntoView({block:"start"});play.click();
 }catch(e){aiStatus(e.message)}
}
const diagramLabels={blue:'Equipo azul',red:'Equipo rojo',moving:'Alumnado en movimiento',
 ball:'Balones',hoop:'Aros',cone:'Conos',disc:'Chinos (conos bajos)',stick:'Picas',rope:'Cuerdas',bench:'Bancos',
 mat:'Colchonetas',racket:'Raquetas',goal:'Porterías',scarf:'Pañuelos',peto:'Petos'};
const quantities=document.createElement('details');
quantities.innerHTML='<summary>Equipos, movimientos y material</summary><p>Deja en blanco las cantidades libres. Escribe 0 para excluir un elemento. Máximo de 100 elementos en total.</p><div class="studio-counts"></div>';
for(const [kind,label] of Object.entries(diagramLabels)){
 const field=document.createElement('label');
 field.textContent=label;
 const input=document.createElement('input');
 input.type='number';input.min=0;input.max=100;input.placeholder='Libre';input.dataset.quantity=kind;
 field.append(input);quantities.lastElementChild.append(field);
}
aq('[data-ai-generate]').before(quantities);
function requestedCounts(students){
 const counts={};
 for(const input of quantities.querySelectorAll('input')){
   if(!input.checkValidity())throw Error('Revisa las cantidades de la representación.');
   if(input.value!=='')counts[input.dataset.quantity]=input.valueAsNumber;
 }
 if(['blue','red','moving'].some(k=>counts[k]>students)||
    (counts.blue!==undefined&&counts.red!==undefined&&counts.blue+counts.red!==students))
   throw Error('Revisa los equipos y los participantes en movimiento.');
 if(students+Object.entries(counts).reduce((n,[k,v])=>n+(['blue','red','moving'].includes(k)?0:v),0)>100)
   throw Error('La representación supera los 100 elementos.');
 return counts;
}
function checkDiagramCounts(items,counts){
 for(const [kind,expected] of Object.entries(counts)){
   const actual=items.filter(o=>{
     if(kind!=='moving')return o.kind===kind;
     const path=o.path||('tx' in o?[{x:o.tx,y:o.ty}]:[]);
     return ['blue','red'].includes(o.kind)&&path.some(p=>p.x!==o.x||p.y!==o.y);
   }).length;
   if(actual!==expected)throw Error(diagramLabels[kind]+' · se pidieron '+expected+' y se recibieron '+actual+'.');
 }
}
function decodeDiagram(p,id){if(!p||p.format!=="ludomundo-diagram-v1"||String(p.gameId)!==id||!Array.isArray(p.items)||p.items.length<1||p.items.length>100)throw Error("Propuesta gráfica no válida.");const valid=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&x>=15&&x<=585&&y>=15&&y<=345;const map=(x,y)=>({x:20+(x-15)*760/570,y:20+(y-15)*440/330});const kinds={blue:["alumno","#38bdf8"],red:["alumno","#fb7185"],cone:["cono","#fb923c"],disc:["chino","#facc15"],hoop:["aro","#fbbf24"],ball:["balon","#ffffff"],stick:["pica","#fef08a"],rope:["cuerda","#fda4af"],bench:["banco","#fed7aa"],mat:["colchoneta","#93c5fd"],racket:["raqueta","#86efac"],goal:["porteria","#ffffff"],scarf:["panuelo","#f43f5e"],peto:["peto","#22c55e"]};for(const id of LudoCatalog.kinds())if(!Object.hasOwn(kinds,id))kinds[id]=[id,LudoCatalog.defaultColor(id)];const decoded=p.items.map(item=>{if(!item||!Object.hasOwn(kinds,item.kind)||!valid(item.x,item.y))throw Error("Objeto o posición no válida.");const has=item.tx!==undefined||item.ty!==undefined;if(item.path!==undefined&&(has||!Array.isArray(item.path)||item.path.length>24||item.path.some(p=>!p||!valid(p.x,p.y))))throw Error("Trayectoria inválida");if(has&&!valid(item.tx,item.ty))throw Error("Destino no válido.");if((item.start===undefined)!==(item.end===undefined)||(item.start!==undefined&&(!Number.isInteger(item.start)||!Number.isInteger(item.end)||item.start<0||item.end>100||item.start>=item.end)))throw Error("Intervalo de desplazamiento no válido.");if(item.angle!==undefined&&(!Number.isFinite(item.angle)||item.angle<0||item.angle>360))throw Error("Orientación no válida.");const [kind,color]=kinds[item.kind];return {kind,color:(/^#[0-9a-fA-F]{6}$/.test(String(item.color||""))?item.color:color),...(item.scale!==undefined&&Number.isFinite(item.scale)&&item.scale>=.4&&item.scale<=5?{scale:item.scale}:{}),...map(item.x,item.y),...(item.angle!==undefined?{angle:item.angle}:{}),...(item.start!==undefined?{start:item.start,end:item.end}:{}),path:has?[map(item.tx,item.ty)]:(item.path||[]).map(p=>({...map(p.x,p.y),...(p.at!==undefined&&Number.isInteger(p.at)&&p.at>=0&&p.at<=100?{at:p.at}:{})}))}});return decodeChoreography(p,decoded)}
function decodeChoreography(p,decoded){
 const actions=p.actions===undefined?[]:p.actions,transports=p.transports===undefined?[]:p.transports;
 if(!Array.isArray(actions)||!Array.isArray(transports)||actions.length>MAX_SCENE_ACTIONS||transports.length>200)throw Error('Secuencia 3D no válida.');
 const board=decoded.map((o,i)=>({...o,id:i}));
 const integerIndex=i=>Number.isInteger(i)&&i>=0&&i<board.length;
 for(let i=0;i<board.length;i++){
  const link=p.items[i].passLink;
  if(link===undefined)continue;
  const ball=board[i];
  if(!flyableKind(ball.kind)||!ball.path.length||ball.start===undefined||!link||Object.keys(link).length!==2||
     !integerIndex(link.from)||!integerIndex(link.to)||link.from===link.to||
     board[link.from].kind!=="alumno"||board[link.to].kind!=="alumno")throw Error("Pase de balón no válido.");
  ball.passLink={from:link.from,to:link.to};
  const a=basePositionAt(board[link.from],ball.start/100),b=basePositionAt(board[link.to],ball.end/100);
  if(Math.hypot(a.x-b.x,a.y-b.y)<1)throw Error("Origen y destino del pase coinciden.");
  ball.x=a.x;ball.y=a.y;ball.path[ball.path.length-1]={x:b.x,y:b.y};
 }
 for(let i=0;i<board.length;i++){
  const seq=p.items[i].passSequence;
  if(seq===undefined)continue;
  const ball=board[i];
  if(!flyableKind(ball.kind)||ball.passLink||ball.shotLink||!Array.isArray(seq)||!seq.length||seq.length>20)throw Error("Secuencia de pases no válida.");
  ball.passSequence=seq.map(s=>{if(!s||Object.keys(s).length!==4||!integerIndex(s.from)||!integerIndex(s.to))throw Error("Paso de pase no válido.");return {from:s.from,to:s.to,start:s.start,end:s.end}});
 }
 for(let i=0;i<board.length;i++){
  const link=p.items[i].shotLink;
  if(link===undefined)continue;
  const ball=board[i];
  if(!flyableKind(ball.kind)||ball.passLink||!ball.path.length||ball.start===undefined||!link||Object.keys(link).length!==3||
     !integerIndex(link.from)||!integerIndex(link.goal)||board[link.from].kind!=="alumno"||
     !TARGET_KINDS().has(board[link.goal].kind)||board[link.goal].path.length||!["kick","throw"].includes(link.style))
    throw Error("Tiro a objetivo no válido.");
  ball.shotLink={from:link.from,goal:link.goal,style:link.style};
  const a=basePositionAt(board[link.from],ball.start/100),b=basePositionAt(board[link.goal],ball.end/100);
  if(Math.hypot(a.x-b.x,a.y-b.y)<26)throw Error("El origen del tiro está demasiado cerca del objetivo.");
  // El material permanece en SU posición de reposo (p. ej. dentro de un
  // aro) mientras el lanzador pueda recogerlo desde ahí a la hora del tiro;
  // solo se reubica junto al lanzador si su posición original es
  // inalcanzable (suposición histórica de saque desde el punto).
  if(Math.hypot(a.x-ball.x,a.y-ball.y)>45){ball.x=a.x;ball.y=a.y;}
  ball.path[ball.path.length-1]={x:b.x,y:b.y};
 }
 // Lanzamientos encadenados (shotSequence): el mismo material vuela varias
 // veces (rondas), con ventana de agarre (held) entre recogida y vuelo y
 // punto de caída explícito (landing) por segmento.
 for(let i=0;i<board.length;i++){
  const shots=p.items[i].shotSequence;
  if(shots===undefined)continue;
  const ball=board[i];
  if(!flyableKind(ball.kind)||ball.passLink||ball.shotLink||ball.passSequence||ball.carryCues||ball.closed||!Array.isArray(shots)||!shots.length||shots.length>6)
   throw Error("Secuencia de lanzamientos no válida.");
  let prev=0;
  ball.shotSequence=shots.map((seg,si)=>{
   if(!seg||!["from","goal","style","start","end","heldFrom","heldTo","landing"].every(k=>Object.hasOwn(seg,k)))
    throw Error("Segmento de lanzamiento no válido.");
   if(!integerIndex(seg.from)||!integerIndex(seg.goal)||board[seg.from].kind!=="alumno"
    ||!TARGET_KINDS().has(board[seg.goal].kind)||board[seg.goal].path.length
    ||!["kick","throw"].includes(seg.style)
    ||!Number.isInteger(seg.heldFrom)||!Number.isInteger(seg.heldTo)||!Number.isInteger(seg.start)||!Number.isInteger(seg.end)
    ||!(prev<=seg.heldFrom&&seg.heldFrom<=seg.heldTo&&seg.heldTo<=seg.start&&seg.start<seg.end&&seg.end<=100))
    throw Error("Segmento de lanzamiento no válido.");
   if(!board[seg.from].motionCues?.some(c=>c.action===seg.style&&c.from<seg.start&&seg.start<c.to)&&!actions.some(c=>c&&c.player===seg.from&&c.action===seg.style&&c.from<seg.start&&seg.start<c.to))
    throw Error("Cada lanzamiento necesita un gesto sincronizado del alumno.");
   const landing=seg.landing;
   if(!Array.isArray(landing)||landing.length!==2||!landing.every(v=>Number.isFinite(v)&&Math.abs(v)<=3))
    throw Error("Punto de caída no válido.");
   prev=seg.end;
   return {from:seg.from,goal:seg.goal,style:seg.style,heldFrom:seg.heldFrom,heldTo:seg.heldTo,start:seg.start,end:seg.end,landing};
  });
 }
 for(const cue of actions){
  if(!cue||Object.keys(cue).length!==4||!integerIndex(cue.player)||board[cue.player].kind!=='alumno')throw Error('Acción 3D sin alumno válido.');
  (board[cue.player].motionCues??=[]).push({action:cue.action,from:cue.from,to:cue.to});
 }
 for(const cue of transports){
  const hasCo=cue&&Object.hasOwn(cue,'coPlayer');
  if(!cue||Object.keys(cue).length!==(hasCo?5:4)||!integerIndex(cue.item)||!integerIndex(cue.player)||(hasCo&&(!integerIndex(cue.coPlayer)||cue.coPlayer===cue.player)))throw Error('Transporte 3D sin referencia válida.');
  (board[cue.item].carryCues??=[]).push({player:cue.player,from:cue.from,to:cue.to,...(hasCo?{coPlayer:cue.coPlayer}:{})});
 }
 for(const o of board){o.motionCues?.sort((a,b)=>a.from-b.from);o.carryCues?.sort((a,b)=>a.from-b.from)}
 // Fase P3 (opcional y retrocompatible): solo si la escena declara un
 // programa de materiales (ludomundo.materials.v1). Deriva transportes y
 // coordina P1 (estado) y P2 (recorridos) si se aportan. Las escenas sin
 // «materials» conservan exactamente su comportamiento anterior.
 let materialsApplied=false;
 if(p.materials!==undefined&&window.LudoEngine?.materials?.applyToScene){
  const applied=LudoEngine.materials.applyToScene(board,p.materials,{
   stateProgram:p.state,stateEvents:p.stateEvents,until:p.stateUntil,space:p.space,
  });
  board.forEach((o,i)=>{if(applied.objects[i])board[i]=applied.objects[i]});
  if(applied.state)Object.defineProperty(board,"stateSnapshot",{value:applied.state,enumerable:false});
  Object.defineProperty(board,"materialsSnapshot",{value:{
   states:applied.states,issues:applied.issues,delegated:applied.delegated,
   cues:applied.cues,derivedCues:applied.derivedCues,unmatched:applied.unmatched,
   notices:applied.notices,matched:applied.matched,
  },enumerable:false});
  materialsApplied=true;
 }
 if(board.some(o=>!validCues(o))||!validCarryBoard(board)||!validPassSequenceBoard(board)||!validShotBoard(board))throw Error('Acciones o transportes 3D no válidos.');
 if(!validHoopCaveBoard(board))throw Error('El paso por el aro necesita un compañero que lo sostenga vertical durante toda la acción y cerca del recorrido.');
 for(const ball of board)if(ball.shotLink&&!board[ball.shotLink.from].motionCues?.some(c=>c.action===ball.shotLink.style&&c.from<ball.start&&ball.start<c.to))throw Error("El tiro necesita un gesto sincronizado.");
 // Fase P1: solo si la escena declara un programa de estados
 // (ludomundo.state.v1) se filtra/recorta la línea temporal según el estado
 // real de cada participante. Las escenas sin «state» no cambian.
 if(!materialsApplied&&p.state!==undefined&&window.LudoEngine?.state?.applyToScene){
  const applied=LudoEngine.state.applyToScene(board,p.state,{events:p.stateEvents,until:p.stateUntil});
  board.forEach((o,i)=>{if(o.kind==="alumno")o.motionCues=applied.objects[i].motionCues});
  Object.defineProperty(board,"stateSnapshot",{value:applied.state,enumerable:false});
 }
 for(const player of board)for(const cue of player.motionCues||[])if(cue.action==="hurdle"){
  const a=basePositionAt(player,cue.from/100),b=basePositionAt(player,cue.to/100),mid=basePositionAt(player,(cue.from+cue.to)/200);
  if(Math.hypot(a.x-b.x,a.y-b.y)<10||!board.some(o=>["cono","chino","banco","pica","valla","ladrillo","churro","base","escalera"].includes(o.kind)&&!o.path.length&&Math.hypot(o.x-mid.x,o.y-mid.y)<=16))throw Error("El salto de obstáculo necesita un recorrido sobre un obstáculo bajo.");
 }
 for(const player of board)for(const cue of player.motionCues||[]){
  if(['bounce','dribble'].includes(cue.action)){
   if(!board.some(o=>bounceableKind(o.kind)&&o.carryCues?.some(c=>c.player===player.id&&c.from<=cue.from&&c.to>=cue.to)))
    throw Error('El bote o la conducción necesita un balón vinculado durante toda la acción.');
   if(cue.action==='dribble'&&(cue.from<(player.start??0)||cue.to>(player.end??100)||
       !player.path.some(p=>Math.hypot(p.x-player.x,p.y-player.y)>.1)))throw Error('La conducción necesita un recorrido del alumno.');
  }else if(cue.action==='hoop_spin'){
   if(!board.some(o=>o.kind==='aro'&&o.carryCues?.some(c=>c.player===player.id&&c.from<=cue.from&&c.to>=cue.to)))
    throw Error('El giro de aro necesita un aro vinculado durante toda la acción.');
  }else{
   const definition=LudoCatalog.action(cue.action),required=definition?.requiresCarry;
   if(required){
    const wanted=[].concat(required);
    if(!board.some(o=>wanted.includes(o.kind)&&o.carryCues?.some(c=>c.player===player.id&&c.from<=cue.from&&c.to>=cue.to)))
     throw Error('La acción «'+definition.label+'» necesita un material compatible vinculado durante toda la acción.');
   }
   if(definition?.requiresCoPlayer&&!board.some(o=>o.carryCues?.some(c=>(c.player===player.id||c.coPlayer===player.id)&&c.coPlayer!==undefined&&c.from<=cue.from&&c.to>=cue.to)))
    throw Error('La acción «'+definition.label+'» necesita transporte entre dos alumnos.');
  }
 }
 for(const o of board)for(const cue of o.carryCues||[]){
  // Posesión aérea: si el último pase de este material aterrizó en este
  // alumno antes de su recogida, el balón llega a sus manos por el aire
  // (no es una recogida del suelo y no exige proximidad).
  const arrivals=(o.passSequence||[]).map(x=>({end:x.end,to:x.to})).filter(x=>x.end<=cue.from);
  const lastArrival=arrivals.length?Math.max(...arrivals.map(x=>x.end)):null;
  const airPossession=lastArrival!==null&&arrivals.some(x=>x.end===lastArrival&&x.to===cue.player);
  if(airPossession)continue;
  const before=carryState(o,cue.from/100,board).rest,at=carryCenter(board[cue.player],cue,cue.from/100,board);
  if(Math.hypot(before.x-at.x,before.y-at.y)>45)throw Error('El alumno está demasiado lejos del material al recogerlo.');
 }
 return board;
}
function hasRealAnimation(items){return items.some(o=>o.path.some(p=>p.x!==o.x||p.y!==o.y)||o.motionCues?.some(c=>!["idle","walk","run"].includes(c.action))||o.carryCues?.length)}
function choreographySummary(items){
 const a=items.reduce((n,o)=>n+(o.motionCues?.length||0),0),b=items.reduce((n,o)=>n+(o.carryCues?.length||0),0);
 return a+' acciones 3D · '+b+' transportes';
}
window.reviewStudioDiagram=p=>{
 changedDiagramRequest();
 const id=String(p.gameId);
 if(!catalog().some(g=>String(g.id)===id))throw Error("Juego no encontrado");
 draft={id,objects:decodeDiagram(p,id)};
 aq("[data-ai-apply]").disabled=false;
 aiStatus("Propuesta del chat. Revisa los "+draft.objects.length+" elementos antes de guardar.");
 document.querySelector("[data-view=studio]").click();
 aiBox.scrollIntoView();
};
// Infer only explicit whole-class counts and unambiguous material quantities.
function cardDiagramDefaults(g){
 const text=norm([g.organization,g.description].flat().filter(Boolean).join(" "));
 const pupils=[...text.matchAll(/\b(\d{1,2})\s+(?:alumnos?|alumnas?|participantes|escolares)\b/g)].map(m=>Number(m[1]));
 const unique=[...new Set(pupils)];
 const students=unique.length===1&&unique[0]>=1&&unique[0]<=60?unique[0]:null;
 const material=norm([g.material].flat().filter(Boolean).join(" ")).trim();
 const aliases={ball:"pelotas?|balon(?:es)?",hoop:"aros?",cone:"conos?(?! (?:chinos?|bajos?|planos?))",disc:"(?:conos? (?:chinos?|bajos?|planos?)|chinos?|setas?)",stick:"picas?",rope:"cuerdas?|combas?",bench:"bancos?",mat:"colchonetas?",racket:"raquetas?",goal:"porterias?",scarf:"panuelos?",peto:"petos?"};
 const usedCore=new Set(["balon","aro","cono","chino","pica","cuerda","banco","colchoneta","raqueta","porteria","panuelo","peto"]);
 const escapeRe=w=>w.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
 for(const material of LudoCatalog.materials()){
  if(usedCore.has(material.id))continue;
  const words=[material.label,...(material.synonyms||[])].map(w=>escapeRe(String(w).toLowerCase())).filter(Boolean).sort((a,b)=>b.length-a.length);
  if(words.length)aliases[material.id]="(?:"+[...new Set(words)].join("|")+")";
 }
 const counts={};
 if(/^(?:sin material(?:es)?|ninguno|ninguna)[. ]*$/.test(material)){
   for(const kind of Object.keys(aliases))counts[kind]=0;
 }else if(!/\b(?:o|opcional(?:es)?|aproximad\w*|entre|hasta|por|cada|minimo|maximo)\b|\d\s*[-–/]\s*\d/.test(material)){
   for(const [kind,words] of Object.entries(aliases)){
     const matches=[...material.matchAll(new RegExp("\\b(\\d{1,3})\\s+(?:"+words+")\\b","g"))].map(m=>Number(m[1]));
     if(matches.length===1&&matches[0]<=100)counts[kind]=matches[0];
   }
 }
 return {students,counts};
}
// Automatic generation is separate from the current editor and never overwrites a scene.
const autoPreferenceKey="ludomundo_studio_auto_3d_v1";
let autoQueue=Promise.resolve();
const autoPending=new Map();
function autoPreference(){
 try{const p=JSON.parse(localStorage.getItem(autoPreferenceKey)||"{}");return {enabled:p.enabled!==false,students:Number.isInteger(p.students)&&p.students>=1&&p.students<=60?p.students:25}}catch{return {enabled:false,students:25}}
}
function saveAutoPreference(p){localStorage.setItem(autoPreferenceKey,JSON.stringify(p))}
window.studioAutoControls=()=>{
 const panel=document.createElement("fieldset");panel.className="full";
 panel.innerHTML='<legend>Representación 3D automática</legend><label><input type="checkbox" data-auto3d-enabled> Generar o actualizar la propuesta 3D al guardar una ficha revisada</label><label>Alumnos habituales <input type="number" min="1" max="60" data-auto3d-students></label><p>Se usa el número explícito de la ficha si existe; en caso contrario, el número habitual. La representación automática utiliza el motor local de LUDOMUNDO, sin consumir créditos de IA. Si el motor no admite alguna acción, se informará de la limitación. La escena se guarda como propuesta para revisar, sin sustituir el editor ni las representaciones previas. Mantén abierta la aplicación mientras se genera.</p>';
 const enabled=panel.querySelector("[data-auto3d-enabled]"),students=panel.querySelector("[data-auto3d-students]"),pref=autoPreference();
 enabled.checked=pref.enabled;students.value=String(pref.students);
 const update=()=>{if(!students.checkValidity()||!students.value)return;try{saveAutoPreference({enabled:enabled.checked,students:students.valueAsNumber})}catch{enabled.checked=false;alert("No se pudo guardar la preferencia en este navegador.")}};
 enabled.onchange=students.onchange=update;
 return panel;
};
aiBox.before(window.studioAutoControls());
window.studioAutoEnabled=()=>autoPreference().enabled;
function decodeAutoPresentation(p,title){
 if(!p||Object.keys(p).length!==2||!Number.isInteger(p.duration)||p.duration<20||p.duration>60||!Array.isArray(p.captions)||p.captions.length<1||p.captions.length>6)throw Error("Falta la explicación automática de la escena.");
 const cues=p.captions.map((c,i)=>{
  if(!c||Object.keys(c).length!==2||!Number.isInteger(c.at)||c.at<0||c.at>=100||(!i&&c.at!==0)||(i&&p.captions[i-1].at>=c.at)||typeof c.text!=="string"||!c.text.trim()||c.text.length>110)throw Error("Texto explicativo no válido.");
  const words=c.text.trim().split(/\s+/).length,seconds=((p.captions[i+1]?.at??100)-c.at)*p.duration/100;
  if(seconds<3||words>16||words>seconds*2)throw Error("Explicación demasiado rápida.");
  return {at:c.at,text:c.text.trim(),blue:null,red:null};
 });
 const result={title:String(title).slice(0,100),cues};
 if(!validPresentation(result))throw Error("Presentación no válida.");
 return {duration:p.duration,presentation:result};
}
// La propuesta local aporta posiciones y rutas. Compilar una sola vez antes de guardar.
async function requestAutoPlan(model,cfg){
 const response=await fetch(cfg.url.replace(/\/$/,"")+"/studio/compile-pedagogical",{
  method:"POST",headers:{"X-MotorLab-Token":cfg.token,"Content-Type":"application/json"},
  body:JSON.stringify({model}),signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error("El servicio local no pudo compilar el plan.");
 const {plan}=await response.json();
 const pedagogy={schema:PEDAGOGY_SCHEMA,version:1,model,plan};
 if(!validPedagogy(pedagogy))throw Error("Plan pedagógico incompleto.");
 return pedagogy;
}
// Un solo balón, sin transportes adicionales. El vuelo sigue a cargo de passSequence.
async function compileAutoPasses(board,cfg){
 const balls=board.filter(o=>o.kind!=="alumno");
 const ball=balls[0];
 if(balls.length!==1||ball.kind!=="balon"||!ball.passSequence?.length||
    !validPassSequenceBoard(board)||ball.materialId||ball.path?.length||
    board.some(o=>o.carryCues?.length||o.shotSequence||o.shotLink||o.passLink||
     o.motionCues?.some(c=>["chase","evade","kick"].includes(c.action))))return null;
 const people=board.filter(o=>o.kind==="alumno");
 const participants=people.map(o=>({id:"p"+o.id,sceneId:o.id,role:"alumno"}));
 const steps=people.flatMap(o=>(o.motionCues||[]).map((c,j)=>({
  id:"m"+o.id+"_"+j,actor:"p"+o.id,kind:"motion",certainty:"inferido",
  action:c.action,from:c.from,to:c.to
 })));
 const material="obj"+ball.id;
 const event={kind:"material",material,certainty:"inferido"};
 const first=ball.passSequence[0];
 const origin=basePositionAt(people.find(p=>p.id===first.from),.01);
 if(!(Math.hypot(origin.x-ball.x,origin.y-ball.y)<=45))return null;
 steps.push({...event,id:"inicio",actor:"p"+first.from,type:"pick",from:0,to:1});
 let owner=first.from,since=1,previous="inicio";
 const holds=[];
 for(const [i,s] of ball.passSequence.entries()){
  if(s.from!==owner||s.start<=since)return null;
  holds.push({player:owner,from:since,to:s.start});
  steps.push({...event,id:"salida"+i,actor:"p"+owner,type:"release",
   from:s.start-1,to:s.start,after:[previous]});
  previous="llegada"+i;
  steps.push({...event,id:previous,actor:"p"+s.to,type:"receive",
   from:s.end-1,to:s.end,after:["salida"+i]});
  owner=s.to;since=s.end;
 }
 if(since<100)holds.push({player:owner,from:since,to:100});
 if(steps.length>256)return null;
 steps.sort((a,b)=>a.from-b.from);
 const model={schema:"ludomundo.pedagogical.v1",
  participantes:{numero:{valor:people.length,certeza:"confirmado"}},
  coordinacion:{schema:"ludomundo.coordination.v1",participants,steps,
   materials:[{id:material,sceneId:ball.id,kind:"balon",role:"ball",initial:{status:"placed"}}]}};
 const pedagogy=await requestAutoPlan(model,cfg);
 const clean=structuredClone(board);
 for(const o of clean){
  delete o.motionCues;
  if(o.id===ball.id)o.materialId=material;
 }
 const result=LudoEngine.sequence.execute(pedagogy.plan,clean);
 const target=result.objects.find(o=>o.id===ball.id);
 const actual=target?.carryCues||[];
 if(result.trace.length!==steps.length||result.trace.some(t=>!t.applied)||
    result.unmatched.length||result.notices.length||result.issues?.length||
    actual.length!==holds.length||holds.some((h,i)=>h.player!==actual[i].player||
     h.from!==actual[i].from||h.to!==actual[i].to||actual[i].coPlayer!==undefined)||
    result.materials[material]?.holder!=="p"+owner||
    !validCarryBoard(result.objects)||!result.objects.every(validCues))
  throw Error("No se pudo confirmar la posesión entre pases.");
 // El reproductor ya sitúa el balón en las manos entre vuelos.
 delete target.carryCues;
 target.passSequence=pedagogy.plan.steps.filter(s=>s.type==="release").map((s,i)=>{
  const receiver=pedagogy.plan.steps.find(t=>t.id==="llegada"+i);
  const sceneId=id=>participants.find(p=>p.id===id).sceneId;
  return {from:sceneId(s.actor),to:sceneId(receiver.actor),start:s.to,end:receiver.to};
 });
 if(!validPassSequenceBoard(result.objects)||target.passSequence.length!==ball.passSequence.length||
    target.passSequence.some((s,i)=>Object.keys(s).some(k=>s[k]!==ball.passSequence[i][k])))
  throw Error("La secuencia de pases cambió al compilar.");
 return {objects:result.objects,pedagogy};
}
async function compileAutoMotion(board,model,cfg){
 if(!model&&board.some(o=>o.passSequence))return compileAutoPasses(board,cfg);
 const people=board.filter(o=>o.kind==="alumno"),props=board.filter(o=>o.kind!=="alumno");
 if(!people.length||board.some(o=>o.passLink||o.shotLink||o.passSequence||o.shotSequence||
    o.motionCues?.some(c=>["chase","evade"].includes(c.action))))return null;
 if(props.some(o=>o.path?.length||o.underbote||o.carryCues?.some(c=>c.coPlayer!==undefined)&&(o.carryCues.length!==1||!LudoCatalog.material(o.kind)?.compatibleActions.includes("group_carry"))))return null;
 if(model?.participantes?.numero?.valor!=null&&Number(model.participantes.numero.valor)!==people.length)
  throw Error("El número de participantes ha cambiado.");
 if(!model){
  const participants=people.map(o=>({id:"p"+o.id,sceneId:o.id,role:"alumno"}));
  const steps=people.flatMap((o,i)=>(o.motionCues||[]).map((c,j)=>({
   id:"m"+i+"_"+j,actor:participants[i].id,kind:"motion",certainty:"inferido",
   action:c.action,from:c.from,to:c.to
  })));
  const materials=[];
  for(const o of props){
   const cue=o.carryCues?.[0];
   if(!cue)continue;
   const {player,from,to}=cue;
   // Reservar un intervalo para cada transición sin prolongar la posesión.
   if((from<1&&cue.coPlayer===undefined)||to-from<2||o.materialId)return null;
   const id="obj"+o.id;
   materials.push({id,sceneId:o.id,kind:o.kind,role:o.kind==="balon"?"ball":"object",initial:{status:"placed"}});
   const event={actor:"p"+player,material:id,kind:"material",certainty:"inferido"};
   if(cue.coPlayer!==undefined){
    steps.push({...event,id:id+"pair",type:"co_carry",coActor:"p"+cue.coPlayer,from,to:to-1},
     {...event,id:id+"end",type:"release",from:to-1,to,after:[id+"pair"]});
    continue;
   }
   let previous=id+"p";
   steps.push({...event,id:previous,type:"pick",from:from-1,to:from});
   for(const [i,c] of o.carryCues.entries()){
    const next=o.carryCues[i+1],actor="p"+c.player;
    if(c.to-c.from<2||next&&(next.from!==c.to||next.player===c.player))return null;
    const run=id+"c"+i,end=id+"e"+i;
    steps.push({...event,actor,id:run,type:"carry",from:c.from,to:c.to-1,after:[previous]},
     {...event,actor,id:end,from:c.to-1,to:c.to,after:[run],
      ...(next?{type:"deliver",toActor:"p"+next.player}:{type:"release"})});
    previous=end;
   }
  }
  if((props.length&&!materials.length)||!steps.length||steps.length>256)return null;
  steps.sort((a,b)=>a.from-b.from);
  model={schema:"ludomundo.pedagogical.v1",
   participantes:{numero:{valor:people.length,certeza:"confirmado"}},
   coordinacion:{schema:"ludomundo.coordination.v1",participants,materials,steps}};
 }
 const pedagogy=await requestAutoPlan(model,cfg),plan=pedagogy.plan;
 if(!validPedagogy(pedagogy)||plan.state||!plan.steps.length||
    plan.steps.some(s=>s.stateEvent||(s.coActor&&s.type!=="co_carry")||(s.toActor&&s.type!=="deliver")||s.target||s.tool||s.targetMaterial||
     !(s.kind==="motion"?!["chase","evade"].includes(s.action):
       s.kind==="material"&&["pick","carry","deliver","release","co_carry"].includes(s.type))))
  throw Error("Plan incompatible con la generación motriz.");
 const clean=structuredClone(board),used=new Set();
 for(const mat of plan.materials){
  if(mat.initial?.status==="supported")return null;
  const matches=clean.filter(o=>o.kind!=="alumno"&&o.kind===mat.kind&&
   (mat.sceneId===undefined||mat.sceneId===o.id)&&(!o.materialId||o.materialId===mat.id));
  if(matches.length!==1||used.has(matches[0].id))throw Error("Material ambiguo o ausente.");
  matches[0].materialId=mat.id;
  used.add(matches[0].id);
 }
 for(const o of clean){
  if(o.carryCues?.length&&!used.has(o.id))return null;
  delete o.motionCues;
  delete o.carryCues;
 }
 const result=LudoEngine.sequence.execute(plan,clean);
 if(result.trace.length!==plan.steps.length||result.trace.some(t=>!t.applied)||
    result.unmatched.length||result.notices.length||result.issues?.length||
    !hasRealAnimation(result.objects)||!result.objects.every(validCues))
  throw Error("La secuencia requiere revisión.");
 if(used.size){
  if(!validCarryBoard(result.objects))throw Error("Transporte incompatible.");
  for(const id of used){
   const o=result.objects.find(x=>x.id===id),prior=board.find(x=>x.id===id).carryCues;
   const pair=o.carryCues?.[0];
   if(pair?.coPlayer!==undefined){
    if(o.carryCues.length!==1||prior?.length&&(prior.length!==1||
       ["player","coPlayer","from","to"].some(k=>pair[k]!==prior[0][k])))return null;
    const a=result.objects.find(x=>x.id===pair.player),b=result.objects.find(x=>x.id===pair.coPlayer);
    const start=carryCenter(a,pair,pair.from/100,result.objects);
    if(!(Math.hypot(start.x-o.x,start.y-o.y)<=45))throw Error("Carga alejada de la pareja.");
    const dims=LudoCatalog.material(o.kind).dimensions;
    const limit=40*Math.max(dims.width,dims.depth)*(o.scale||1)+36;
    let initial;
    for(let i=pair.from;i<=pair.to;i++){
     const u=basePositionAt(a,i/100),v=basePositionAt(b,i/100);
     const gap=Math.hypot(u.x-v.x,u.y-v.y);
     initial??=gap;
     if(!(gap>=24&&gap<=limit&&Math.abs(gap-initial)<=12))
      throw Error("La pareja pierde la separación de transporte.");
    }
    for(const other of result.objects)if(other!==o&&other.carryCues?.some(c=>
     c.from<pair.to&&pair.from<c.to&&[c.player,c.coPlayer].some(pid=>pid===a.id||pid===b.id)))
      throw Error("Portador ocupado en otro transporte.");
    continue;
   }
   const chain=[];
   for(const c of o.carryCues||[]){
    const last=chain.at(-1);
    if(c.coPlayer!==undefined||last&&last.to!==c.from)return null;
    if(last?.player===c.player)last.to=c.to;
    else chain.push({...c});
   }
   if(!chain.length||prior?.length&&(chain.length!==prior.length||
      chain.some((c,i)=>["player","from","to"].some(k=>c[k]!==prior[i][k]))))return null;
   const deliveries=plan.steps.filter(s=>s.kind==="material"&&s.type==="deliver"&&s.material===o.materialId);
   if(deliveries.length!==chain.length-1)return null;
   for(let i=1;i<chain.length;i++){
    const a=chain[i-1],b=chain[i],step=deliveries[i-1];
    const actor=id=>plan.participants.find(p=>p.id===id)?.sceneId;
    if(step.to!==b.from||actor(step.actor)!==a.player||actor(step.toActor)!==b.player)return null;
    const position=c=>basePositionAt(result.objects.find(p=>p.id===c.player),b.from/100);
    const u=position(a),v=position(b);
    if(!(Math.hypot(u.x-v.x,u.y-v.y)<=45))throw Error("Entrega fuera de alcance.");
   }
   o.carryCues=chain;
   const cue=chain[0];
   const player=result.objects.find(x=>x.id===cue.player);
   const pos=basePositionAt(player,cue.from/100);
   if(!(Math.hypot(pos.x-o.x,pos.y-o.y)<=45))throw Error("Recogida fuera de alcance.");
  }
 }
 return {objects:result.objects,pedagogy};
}
window.studioAutoGenerate=(gameId,options={})=>{
 const id=String(gameId);
 if(autoPending.has(id))return autoPending.get(id);
 const task=autoQueue.catch(()=>{}).then(async()=>{
  const existingId="auto3d-"+id;
  if(existingId.length>150)throw Error("Identificador de juego demasiado largo.");
  let old=readyAutoRecord(id);
  let regenerating=false;
  if(old){
   // La representación automática debe reflejar la ÚLTIMA versión de la
   // ficha. Cada generación sella la versión de ficha usada (gameStamp);
   // una representación sin sello (histórica, generada desde la
   // interpretación inicial sin revisar) se regenera con la versión
   // corregida actual. El historial del NAS conserva las versiones.
   const g0=catalog().find(game=>String(game.id)===id);
   const stale=(!!g0&&(!old.gameStamp||Date.parse(g0.updatedAt||"")>Date.parse(old.gameStamp)))||old.motorStamp!==motorFor(g0);
   if(!stale&&!options.standingRelay)return {record:old,message:"Ya existe una representación automática. Se conserva sin modificar."};
   regenerating=true;
  }
  if(tombs[existingId])throw Error("La representación automática fue eliminada. Usa Crear animación para generar otra.");
  const cfg=getSettings();
  if(!cfg.token||new URL(cfg.url).origin!==location.origin)throw Error("Configura la sincronización con el NAS.");
  if(activeSync)await activeSync;
  if(!await syncNow())throw Error("La ficha debe estar sincronizada antes de generar la representación.");
  const remote=readyAutoRecord(id);
  if(options.standingRelay){
   if(remote?.id!==old?.id||remote?.updated!==old?.updated)throw Error("La representación cambió al sincronizar. Vuelve a abrir la ficha.");
   old=remote;
  }
  if(remote){
   // Mismo criterio de sello: solo se conserva si no está desfasada
   // respecto a la versión de la ficha.
   const rg=catalog().find(game=>String(game.id)===id);
   const remoteStale=(!!rg&&(!remote.gameStamp||Date.parse(rg.updatedAt||"")>Date.parse(remote.gameStamp)))||remote.motorStamp!==motorFor(rg);
   if(!remoteStale&&!options.standingRelay)return {record:remote,message:"Representación automática existente en el NAS."};
   regenerating=true;
  }
  if(tombs[existingId])throw Error("La representación automática fue eliminada.");
  const g=catalog().find(game=>String(game.id)===id);
  if(!g)throw Error("La ficha no está disponible.");
  const reviewedVideo=options.reviewedVideo===true&&id.startsWith("video-");
  if(g.needsReview&&!reviewedVideo&&!regenerating)throw Error("Revisa las reglas y la seguridad de la ficha antes de generar el 3D.");
  const before=JSON.stringify([g.title,g.description,g.rules,g.organization,g.development,g.material,g.updatedAt,g.pedagogy?.model]),defaults=cardDiagramDefaults(g);
  // Al regenerar se conserva el alumnado de la representación anterior (el
  // docente lo fijó al importar o generar): la corrección de reglas no debe
  // cambiar la clase.
  const previousStudents=old?old.objects.filter(o=>o.kind==="alumno").length:null;
  const students=options.students??(regenerating&&previousStudents>=1&&previousStudents<=60?previousStudents:null)??defaults.students??autoPreference().students;
  const counts=options.counts??defaults.counts;
  if(!Number.isInteger(students)||students<1||students>60)throw Error("Número de alumnos no válido.");
  if(students+Object.values(counts).reduce((a,b)=>a+b,0)>100)throw Error("Demasiados elementos para una representación automática. Usa el editor.");
  // El 3D automático usa el MOTOR LOCAL (determinista y sin coste) con la
  // última versión de la ficha; las capacidades no soportadas se informan
  // en lugar de inventar una representación incorrecta. Gemini sigue
  // disponible con «Generar propuesta» desde el editor.
  let decoded,explanation,autoPlan=null,planWarning="";
  if(options.standingRelay||standingHoopRelay(g)){
   const local=standingHoopScene(students,g.title);
   decoded=local.objects;explanation={duration:local.duration,presentation:local.presentation};
  }else if(isTunnelRelay(g)){
   const local=tunnelRelayScene(students,g.title);
   decoded=local.objects;explanation={duration:local.duration,presentation:local.presentation};
  }else{
  const response=await fetch(cfg.url.replace(/\/$/,"")+"/ai/chat",{method:"POST",headers:{"Content-Type":"application/json","X-MotorLab-Token":cfg.token},body:JSON.stringify({operation:"generate_diagram",students,counts,animated:true,choreography:true,presentation:true,provider:"simulated",prompt:"Crea una representación 3D ilustrativa y editable de una ronda del juego con la última versión de las reglas de la ficha.",catalog:[{id:g.id}] }),signal:AbortSignal.timeout(90000)});
  const data=await response.json();
  if(!response.ok)throw Error(data.error||"El motor local no disponible.");
  if(data.capabilityGaps?.length)throw Error("Capacidad del motor no soportada todavía: "+data.capabilityGaps.map(x=>x.message).join(" ")+" Puedes generarla con Gemini desde «Generar propuesta».");
  if(!Array.isArray(data.proposal?.actions)||!Array.isArray(data.proposal?.transports))throw Error("Falta la secuencia 3D.");
  decoded=decodeDiagram(data.proposal,id);checkDiagramCounts(data.proposal.items,counts);
  explanation=decodeAutoPresentation(data.proposal.presentation,g.title);
  const mode=modeFromRules(g);
  const sourceModel=structuredClone(g.pedagogy?.model);
  if(planFreeChase(decoded,swapRule(g),mode)){
   explanation.duration=30;
   if(mode)explanation.presentation.cues=[{at:0,text:chaseModes[mode][1],blue:null,red:null}];
  }else if(!data.proposal.state&&!data.proposal.materials){
   try{
    const compiled=await compileAutoMotion(decoded,sourceModel,cfg);
    if(compiled){
     decoded=compiled.objects;
     autoPlan=compiled.pedagogy;
    }
   }catch(error){
    planWarning=" Se conserva la propuesta local sin plan pedagógico. "+error.message;
   }
  }
  }
  if(decoded.filter(o=>o.kind==="alumno").length!==students||!hasRealAnimation(decoded))throw Error("La propuesta no contiene el alumnado o movimiento solicitado.");
  if(activeSync)await activeSync;
  const fresh=catalog().find(game=>String(game.id)===id);
  if(!fresh||JSON.stringify([fresh.title,fresh.description,fresh.rules,fresh.organization,fresh.development,fresh.material,fresh.updatedAt,fresh.pedagogy?.model])!==before)throw Error("La ficha cambió durante la generación. No se guardó la escena.");
  // Carrera real: otra pestaña pudo completar la misma regeneración; se
  // conserva la suya. El registro OBSOLETO que estamos sustituyendo no
  // cuenta como concurrente (se reemplaza a continuación).
  const concurrent=records.find(r=>r.id===existingId&&r!==(regenerating?old:null));
  if(concurrent)return {record:concurrent,message:"Se conserva la representación automática existente."};
  if(tombs[existingId])throw Error("La representación fue eliminada durante la generación.");
  const record={id:existingId,gameId:id,title:g.title,name:("3D automática · revisar · "+g.title).slice(0,120),loop:false,speed:1,objects:decoded,...explanation,...(autoPlan?{pedagogy:autoPlan}:{}),updated:new Date().toISOString(),gameStamp:g.updatedAt,motorStamp:motorFor(g)};
  if(!validRecord(record))throw Error("No se pudo guardar la representación.");
  // Regeneración de la convención histórica (<id>-studio): el registro
  // antiguo se da de baja (tombstone; el historial del NAS conserva su
  // versión) y el nuevo se guarda como auto3d-. Nunca se duplica.
  if(old&&old.id!==existingId){
   if(!writeTombs({...tombs,[old.id]:new Date().toISOString()}))throw Error("No se pudo sustituir la representación anterior.");
  }
  // El registro anterior (cualquiera que sea su convención) se sustituye:
  // nunca quedan dos registros del mismo juego.
  const replacing=old?records.filter(r=>r!==old):records;
  if(!persist([...replacing,record]))throw Error("No se pudo guardar la representación.");
  listRecords();
  for(const button of document.querySelectorAll("[data-auto3d-game]"))if(button.dataset.auto3dGame===id)button.textContent="Ver 3D automático";
  if(activeSync)await activeSync;
  const synced=await syncNow();
  return {record:records.find(r=>r.id===existingId)||record,message:(synced?"Representación 3D automática guardada en el NAS · revisar.":"Representación 3D guardada localmente · pendiente de confirmar en el NAS.")+(autoPlan?" Plan pedagógico aplicado.":planWarning)};
 });
 autoPending.set(id,task);autoQueue=task;
 task.then(()=>autoPending.delete(id),()=>autoPending.delete(id));
 return task;
};
// ¿La representación automática de este juego está desfasada respecto a la
// ficha? Lo usa el editor de fichas para regenerarla tras cada corrección.
window.studioAutoNeedsUpdate=gameId=>{
 const id=String(gameId);
 const rec=readyAutoRecord(id);
 if(!rec)return false;
 const g=catalog().find(game=>String(game.id)===id);
 // Sin sello (histórica), con ficha corregida después del sello o con una
 // generación anterior del motor.
 return (!!g&&(!rec.gameStamp||Date.parse(g.updatedAt||"")>Date.parse(rec.gameStamp)))||rec.motorStamp!==motorFor(g);
};
function keepReviewedVideo(game,previous,options){
 if(!previous?.needsReview||game.needsReview||previous.id!==game.id||
    !String(game.id).startsWith("video-")||options.standingRelay||options.reviewedVideo)return false;
 const record=readyAutoRecord(String(game.id));
 if(!record?.presentation||record.gameId!==game.id||isTunnelRelay(game)||standingHoopRelay(game))return false;
 const normalize=value=>String(value??"").replace(/\s+/g," ").trim();
 return ["title","description","material","space","type","organization","development","rules",
         "groupings","students","videoUrl","variants","adaptations"].every(
          key=>normalize(previous[key])===normalize(game[key]));
}
window.studioAutoAfterSave=async(games,output,options={})=>{
 if(!window.studioAutoEnabled())return;
 const reports=[];
 for(const g of games){
  if(g.needsReview&&!(options.reviewedVideo===true&&String(g.id).startsWith("video-"))){reports.push(g.title+": pendiente de revisar ficha");continue}
  if(keepReviewedVideo(g,options.previousGame,options)){
   reports.push(g.title+": se conserva la escena revisada en Vídeo.");
   continue;
  }
  output.textContent="Ficha guardada. Generando 3D · "+g.title+"…";
  try{const result=await window.studioAutoGenerate(g.id,options);reports.push(g.title+": "+result.message)}catch(e){reports.push(g.title+": "+e.message+" Puedes usar Generar 3D automáticamente desde la ficha.")}
 }
 output.textContent=reports.join(" · ");
};
window.prepareGameAnimation=(gameId,dialog)=>{
 const id=String(gameId),g=catalog().find(game=>String(game.id)===id);
 if(!g){alert('No se encuentra la ficha actual. Vuelve a abrir la biblioteca.');return}
 if(objects.length&&!confirm('¿Preparar una pizarra nueva? Guarda antes los cambios que quieras conservar.'))return;
 dialog.close();
 changedDiagramRequest();loadDraft(id,[],('Animación · '+g.title).slice(0,120));
 const defaults=cardDiagramDefaults(g);
 aq('[data-ai-students]').value=defaults.students===null?'':String(defaults.students);
 for(const input of quantities.querySelectorAll('input')){
   const n=defaults.counts[input.dataset.quantity];
   input.value=n===undefined?'':String(n);
 }
 quantities.open=Object.keys(defaults.counts).length>0;
 aq('[data-animated]').checked=true;
 aq('[data-ai-notes]').value=[g.material,...[g.groupings].flat(),g.organization].filter(Boolean).join(' · ').slice(0,1000);
 aiStatus(defaults.students===null?'Indica el número total de alumnos y revisa el material.':'Participantes detectados: '+defaults.students+'. Revisa el número y las cantidades detectadas antes de generar.');
 switchView('studio');aiBox.scrollIntoView({block:'center'});
};
let diagramRevision=0;
function changedDiagramRequest(){
 diagramRevision++;
 if(draft){
   draft=null;
   aq("[data-ai-apply]").disabled=true;
   aiStatus("Ha cambiado la solicitud. Genera otra propuesta para revisarla.");
 }
}
aiBox.addEventListener("input",changedDiagramRequest);
q("[data-game]").addEventListener("change",()=>{
 const id=q("[data-game]").value;
 if(boardGameId&&id&&id!==boardGameId&&objects.length){
   if(!confirm("¿Abrir una pizarra vacía para este juego? Las representaciones guardadas se conservan.")){
     gameOptions(boardGameId);return;
   }
   loadDraft(id,[],"");
 }
 if(id)boardGameId=id;
 changedDiagramRequest();
});
q("[data-game-search]").addEventListener("input",changedDiagramRequest);
aq("[data-ai-generate]").onclick=async()=>{const revision=diagramRevision;const id=q("[data-game]").value,g=catalog().find(g=>String(g.id)===id),students=Number(aq("[data-ai-students]").value);if(!g||!Number.isInteger(students)||students<1||students>60){aiStatus("Selecciona un juego y un número válido de alumnos.");return}
 // Reutilizar sin gastar cuota: si ya hay representaciones guardadas de este
 // juego, se ofrece abrirlas antes de pedir otra a la IA.
 const saved=records.filter(r=>r.gameId===String(id));
 if(saved.length&&confirm("Ya hay "+saved.length+" representación"+(saved.length>1?"es":"")+" guardada"+(saved.length>1?"s":"")+" de «"+g.title+"».\n\nAceptar: abrirla y no gastar cuota de Gemini.\nCancelar: generar otra propuesta.")){openRecord(saved.sort((a,b)=>String(b.updated).localeCompare(String(a.updated)))[0]);aiStatus("Representación guardada abierta (sin llamar a Gemini).");return}let counts;try{counts=requestedCounts(students)}catch(err){aiStatus(err.message);return}let cfg;try{cfg=getSettings();const u=new URL(cfg.url);if(u.origin!==location.origin||!cfg.token)throw Error()}catch{aiStatus("Configura primero el acceso al NAS en LUDO IA.");return}const previousBoard=boardSignature();if(!confirm("¿Generar y abrir una propuesta en la pizarra? Se aplican los límites del NAS."+(objects.length?" Los cambios actuales sin guardar se sustituirán si la pizarra no cambia durante la solicitud.":"")))return;const button=aq("[data-ai-generate]");button.disabled=true;aq("[data-ai-apply]").disabled=true;draft=null;aiStatus("Generando propuesta…");try{const response=await fetch(cfg.url.replace(/\/$/,"")+"/ai/chat",{method:"POST",headers:{"Content-Type":"application/json","X-MotorLab-Token":cfg.token},body:JSON.stringify({operation:"generate_diagram",students,counts,animated:aq("[data-animated]").checked,choreography:aq("[data-animated]").checked&&aq("[data-choreography]").checked,provider:["gpt","simulated"].includes(document.querySelector("#aiProvider")?.value)?document.querySelector("#aiProvider").value:"gemini",prompt:"Genera exclusivamente una propuesta ludomundo-diagram-v1 para el juego "+id+". Representa "+students+" alumnos, respetando las reglas. Material y organización: "+aq("[data-ai-notes]").value.trim(),catalog:[{id:g.id,title:g.title,description:g.description,rules:g.rules,organization:g.organization,development:g.development,material:g.material,space:g.space,age:g.age}]})});const data=await response.json();if(!response.ok)throw Error(data.error||"Error del servidor");if(data.capabilityGaps?.length){lastCapabilityGaps=data.capabilityGaps;aiStatus("Capacidades del motor no soportadas todavía (no se genera una representación incorrecta): "+data.capabilityGaps.map(g=>g.message).join(" "));return}if(revision!==diagramRevision||q("[data-game]").value!==id)throw Error("La solicitud cambió durante la generación.");if(aq("[data-animated]").checked&&aq("[data-choreography]").checked&&(!Array.isArray(data.proposal?.actions)||!Array.isArray(data.proposal?.transports)))throw Error("El servidor no ha devuelto la secuencia 3D solicitada.");const decoded=decodeDiagram(data.proposal,id);checkDiagramCounts(data.proposal.items,counts);
if(aq('[data-animated]').checked&&!hasRealAnimation(decoded))throw Error('La propuesta es estática. Pide una trayectoria o acción motriz real.');
const summary=choreographySummary(decoded);const count=decoded.filter(o=>o.kind==="alumno").length;if(count!==students)throw Error("El número de participantes no coincide. Revisa la solicitud.");draft={id,objects:decoded,generated:true};aq("[data-ai-apply]").disabled=false;aiStatus(aiProviderLabel(data)+" · "+(data.fallbackReason?data.fallbackReason+" ":"")+"Propuesta: "+count+" alumnos de "+students+" solicitados, "+decoded.length+" objetos. "+(count!==students?"Revisa la diferencia de alumnado. ":"")+"Comprueba materiales y trayectorias antes de guardar.");
if(previousBoard===boardSignature()&&!root.classList.contains("hidden")){
 applyDiagramDraft();if(aq("[data-animated]").checked)controls.querySelector("[data-duration]").value=16;aiStatus(aiProviderLabel(data)+" · "+count+" alumnos, "+decoded.length+" objetos · "+summary+". "+(data.choreographyRepairs?.length?"Ajustes automáticos de coherencia: "+data.choreographyRepairs.length+". ":"")+"Propuesta abierta; aún no guardada. Revisa las acciones.");
}else aiStatus("Propuesta lista. La pizarra o la vista ha cambiado; pulsa Aplicar a una nueva pizarra cuando quieras abrirla.");
}catch(e){aiStatus(e.message+" No se ha creado una propuesta nueva; la pizarra anterior se conserva.")}finally{button.disabled=false}};
const extraMaterials={panuelo:{label:"Pañuelo",color:"#f43f5e",shape:symbols.panuelo},peto:{label:"Peto",color:"#22c55e",shape:symbols.peto},chino:{label:"Chino",color:"#facc15",shape:symbols.chino},pica:{label:"Pica",color:"#fde047",shape:"M-17 0H17"},cuerda:{label:"Cuerda",color:"#f472b6",shape:"M-16 0Q-8 -15 0 0T16 0"},banco:{label:"Banco",color:"#d97706",shape:"M-18 -6H18V6H-18Z"},colchoneta:{label:"Colchoneta",color:"#60a5fa",shape:"M-18 -12H18V12H-18Z"},raqueta:{label:"Raqueta",color:"#c084fc",shape:"M0 4V18M0 4C-15 4 -15 -17 0 -17S15 4 0 4Z"}};
for(const material of LudoCatalog.materials())if(!extraMaterials[material.id])extraMaterials[material.id]={label:material.label,color:LudoCatalog.defaultColor(material.id)};
// Distribución orientativa: solo agrupaciones explícitas y verificables.
function layoutGroups(n, grouping){
 const t=norm(grouping);let sizes=[];
 if(/parejas/.test(t)&&! /grupos|equipos/.test(t)){if(n===1)return [1];sizes=Array(Math.floor(n/2)-(n%2)).fill(2);if(n%2)sizes.push(3);return sizes}
 if(/gran grupo|en circulo/.test(t))return [n];
 const m=t.match(/^(\d+) grupos?:? (?:de )?(\d+)(?: y (\d+) (?:grupos? )?de (\d+))?$/);
 if(m){const a=Number(m[1]),b=Number(m[2]),c=Number(m[3]||0),d=Number(m[4]||0);if(a+c<=n&&a*b+c*d===n&&b>0&&(!c||d>0))return [...Array(a).fill(b),...Array(c).fill(d)]}
 return null;
}
function buildLayout(n,grouping){const sizes=layoutGroups(n,grouping),groups=sizes||[n],out=[],palette=["#38bdf8","#f87171","#facc15","#a78bfa","#34d399","#fb923c"];const cols=Math.ceil(Math.sqrt(groups.length*1.6)),rows=Math.ceil(groups.length/cols),w=720/cols,h=400/rows;
 groups.forEach((size,i)=>{const cx=40+(i%cols+.5)*w,cy=40+(Math.floor(i/cols)+.5)*h;const c=Math.ceil(Math.sqrt(size*w/h)),r=Math.ceil(size/c);for(let j=0;j<size;j++){const x=cx+((j%c+.5)/c-.5)*w*.78,y=cy+((Math.floor(j/c)+.5)/r-.5)*h*.78;out.push({kind:"alumno",x,y,color:palette[i%palette.length],path:[]})}});return {objects:out,recognized:!!sizes,groups};}
// Place confirmed quantities in free positions; never silently overlap objects.
function placeLayoutMaterials(layout,plan){
 const out=layout.objects.slice(),items=Array.isArray(plan?.items)?plan.items:[];let pending=plan?.pending!==false,placed=0;
 for(const item of items){const knownKind=item.kind!=="alumno"&&(LudoCatalog.kindSet().has(item.kind)||["aro","balon","cono"].includes(item.kind)||Object.hasOwn(extraMaterials,item.kind));if(!knownKind||!Number.isInteger(item.n)||item.n<1||item.n>100){pending=true;continue}for(let i=0;i<item.n;i++){let point=null;for(let y=30;y<=450&&!point;y+=30)for(let x=30;x<=770;x+=30){if(out.every(o=>Math.hypot(o.x-x,o.y-y)>=(Object.hasOwn(extraMaterials,item.kind)||Object.hasOwn(extraMaterials,o.kind)?46:36))){point={x,y};break}}if(!point){pending=true;break}out.push({...point,kind:item.kind,color:item.kind==="aro"?"#facc15":item.kind==="balon"?"#ffffff":item.kind==="cono"?"#fb923c":(extraMaterials[item.kind]?.color||LudoCatalog.defaultColor(item.kind)),path:[]});placed++}}
 return {objects:out,placed,pending};
}
function ruleHints(description){
 const text=String(description||'').split(/\b(?:variantes?|adaptaciones?)\s*:/i)[0].normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const hints=[];
 if(/\bida y vuelta\b|\bregres(?:a|an|ar) (?:al|a su) (?:punto de partida|posicion inicial|origen)\b/.test(text))hints.push('Ida y vuelta');
 if(/\b(?:pases? de balon|pasar(?:se)? el balon|se pasan el balon)\b/.test(text))hints.push('Pases de balón');
 if(/\b(?:relevos?|por turnos)\b/.test(text))hints.push('Revisar secuencia de turnos');
 if(/\b(?:perseguidor(?:es)?|perseguir|persecucion)\b/.test(text))hints.push('Revisar roles de persecución');
 if(/\b(?:imitar (?:los )?movimientos|imita (?:los )?movimientos|reproducir (?:los )?movimientos)\b/.test(text))hints.push('Revisar movimientos de imitación');
 if(/\b(?:cambio de roles|cambian de rol(?:es)?|intercambian (?:los )?papeles|intercambiar (?:los )?roles)\b/.test(text))hints.push('Revisar cambios de rol');
 return hints;
}
function collectiveMovement(list,kind,distance){
 if(!Array.isArray(list)||!list.length||!Number.isFinite(distance)||distance<20||distance>150||!list.every(validPoint))return null;
 const dx=list.every(o=>o.x+distance<=780)?distance:list.every(o=>o.x-distance>=20)?-distance:0;
 const dy=list.every(o=>o.y+distance<=460)?distance:list.every(o=>o.y-distance>=20)?-distance:0;
 if(!dx||(kind==='cuadrado'&&!dy)||!['ida-vuelta','cuadrado'].includes(kind))return null;
 return list.map(o=>kind==='ida-vuelta'?[{x:o.x+dx,y:o.y},{x:o.x,y:o.y}]:[{x:o.x+dx,y:o.y},{x:o.x+dx,y:o.y+dy},{x:o.x,y:o.y+dy},{x:o.x,y:o.y}]);
}
function passPath(ball,players){
 if(ball?.kind!=="balon"||!validPoint(ball)||!Array.isArray(players)||players.length<2||players.length>60)return null;
 if(players.some(p=>p.kind!=="alumno"||!validPoint(p)||!Array.isArray(p.path)||p.path.length)||new Set(players.map(p=>p.id)).size!==players.length)return null;
 return [...players.map(p=>({x:p.x,y:p.y})),{x:ball.x,y:ball.y}];
}
function relayPlan(players,distance){
 if(!Array.isArray(players)||players.length<2||players.length>60||![60,100,150].includes(distance)||new Set(players.map(p=>p?.id)).size!==players.length)return null;
 if(players.some(p=>p?.kind!=="alumno"||!validPoint(p)))return null;
 const direction=players.every(p=>p.x+distance<=780)?1:players.every(p=>p.x-distance>=20)?-1:0;
 if(!direction)return null;
 return players.map((p,i)=>({path:[{x:p.x+direction*distance,y:p.y},{x:p.x,y:p.y}],timing:{start:i/players.length,end:(i+1)/players.length}}));
}
function chasePlan(a,b){
 if(!a||!b||a.id===b.id||a.kind!=="alumno"||b.kind!=="alumno"||!validPoint(a)||!validPoint(b))return null;
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
 if(d<40)return null;
 const mid={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
 const offset=Math.min(25,d/4),ux=dx/d,uy=dy/d;
 const pa={x:mid.x-ux*offset,y:mid.y-uy*offset},pb={x:mid.x+ux*offset,y:mid.y+uy*offset};
 return [{path:[pa,{x:a.x,y:a.y}]},{path:[pb,{x:b.x,y:b.y}]}];
}
const templates=document.createElement('details');
templates.className='studio-recent';
templates.innerHTML=`<summary>Distribución y movimientos</summary>
<div class="studio-tools">
<label>Participantes <input data-layout-count type="number" min="1" max="60" value="24"></label>
<label>Agrupación <input data-layout-group value="Parejas" placeholder="4 grupos de 6"></label>
<button type="button" data-layout>Distribuir</button>
<button type="button" data-hints>Consultar reglas</button>
</div>
<div class="studio-tools">
<label>Giro en grados <input type="number" min="-180" max="180" value="0" data-angle-exact></label>
<label>Escala <input type="number" min="0.4" max="3" step="0.1" value="1" data-scale-exact></label>
<button type="button" data-set-appearance>Aplicar giro y escala</button>
<button type="button" data-all-players>Seleccionar alumnado</button>
<button type="button" data-clear-selection>Quitar selección</button></div>
<div class="studio-tools">
<label>Recorrido <select data-motion>
<option value="ida-vuelta">Ida y vuelta</option><option value="cuadrado">Circuito cuadrado</option>
<option value="relay">Relevo automático</option><option value="chase">Persecución por parejas</option>
<option value="pass">Pases en secuencia</option><option value="return">Volver al inicio</option>
</select></label>
<label>Distancia gráfica <select data-length><option>60</option><option selected>100</option><option>150</option></select></label>
<button type="button" data-template>Aplicar a la selección</button></div>
<p>Selecciona en orden de turno. Para pases incluye un balón y al menos dos alumnos quietos. Comprueba los obstáculos antes de guardar.</p>
<p role="status" data-feedback></p>`;
options.after(templates);
const tool=name=>templates.querySelector('[data-'+name+']');
const notice=text=>{tool('feedback').textContent=text};
function distribute(id,n,grouping,plan){
 const game=catalog().find(g=>String(g.id)===id);
 if(!game||!Number.isInteger(n)||n<1||n>60)return notice('Elige un juego y entre 1 y 60 participantes.');
 if(objects.length&&!confirm('¿Abrir una distribución nueva? Guarda antes los cambios que quieras conservar.'))return;
 const layout=buildLayout(n,grouping),placed=placeLayoutMaterials(layout,plan);
 if(placed.objects.length>500)return notice('Hay demasiados objetos. Reduce la cantidad.');
 loadDraft(id,placed.objects,'Distribución inicial · '+game.title);
 tool('layout-count').value=n;tool('layout-group').value=grouping;
 aq('[data-ai-students]').value=String(n);
 aq('[data-ai-notes]').value=[game.material,grouping,...(plan?.items||[]).map(item=>item.n+' '+item.kind)].filter(Boolean).join(' · ').slice(0,1000);
 const map={balon:'ball',aro:'hoop',cono:'cone',chino:'disc',pica:'stick',cuerda:'rope',banco:'bench',colchoneta:'mat',raqueta:'racket',porteria:'goal'};
 for(const input of quantities.querySelectorAll('input')){
   const kind=input.dataset.quantity;
   input.value='';
   if(plan?.pending===false&&placed.pending===false&&Object.values(map).includes(kind)){
     input.value=String((plan.items||[]).filter(item=>map[item.kind]===kind).reduce((sum,item)=>sum+item.n,0));
   }
 }
 templates.open=true;
 notice((layout.recognized?'Grupos · '+layout.groups.join(' + '):'Revisa la agrupación propuesta.')+
   ' · Material colocado · '+placed.placed+(placed.pending?' · Revisa cantidades.':''));
 switchView('studio');
}
tool('set-appearance').onclick=()=>{
 const angle=tool('angle-exact').valueAsNumber,scale=tool('scale-exact').valueAsNumber;
 if(!(angle>=-180&&angle<=180&&scale>=0.4&&scale<=5))return notice('Revisa el giro y la escala.');
 if(!selection().length)return notice('Selecciona uno o varios objetos.');
 editGroup(o=>{o.angle=(angle+360)%360;o.scale=scale});
 notice('Aspecto actualizado · '+selection().length);
};
tool('clear-selection').onclick=()=>{group.clear();selected=null;render()};
tool('all-players').onclick=()=>{
 group.clear();selected=null;
 for(const o of objects)if(o.kind==='alumno'){group.add(o.id);selected=o.id}
 render();notice('Participantes seleccionados · '+group.size);
};
tool('layout').onclick=()=>distribute(q('[data-game]').value,tool('layout-count').valueAsNumber,tool('layout-group').value);
window.addEventListener('ludomundo:studio-layout',({detail:d})=>distribute(d.gameId,d.students,d.grouping,d.materialPlan));
tool('hints').onclick=()=>{
 const g=catalog().find(x=>String(x.id)===q('[data-game]').value);
 notice(g?ruleHints(g.description).join(' · ')||'Sin pistas claras. Revisa las reglas.':'Elige un juego.');
};
q('[data-game]').addEventListener('change',()=>notice(''));
tool('template').onclick=()=>{
 const motion=tool('motion').value,distance=Number(tool('length').value);
 const ids=new Set(group);if(selected!==null)ids.add(selected);
 let list=Array.from(ids,id=>objects.find(o=>o.id===id)).filter(Boolean);
 if(!list.length||list.some(o=>o.passLink||o.shotLink))return notice('Selecciona objetos sin pases vinculados.');
 let plan;
 if(motion==='pass'){
   const balls=list.filter(o=>flyableKind(o.kind));
   if(balls.length!==1)return notice('Incluye un solo material lanzable.');
   const path=passPath(balls[0],list.filter(o=>o!==balls[0]));
   if(path)plan=[{path}];
   list=balls;
 }else if(motion==='relay')plan=relayPlan(list,distance);
 else if(motion==='chase'&&list.length===2)plan=chasePlan(...list);
 else if(motion==='return'){
   if(list.every(o=>o.path.length&&o.path.length<500))plan=list.map(o=>({path:[...o.path,{x:o.x,y:o.y}]}));
 }else plan=collectiveMovement(list,motion,distance)?.map(path=>({path}));
 if(!plan)return notice('Revisa la selección, los recorridos y el espacio disponible.');
 if(motion!=='return'&&list.some(o=>o.path.length)&&!confirm('¿Sustituir los recorridos seleccionados? Puedes deshacerlo.'))return;
 reset();snapshot();
 list.forEach((o,i)=>{
   o.path=plan[i].path;o.closed=false;
   if(motion!=='return'){
     o.start=(plan[i].timing?.start??0)*100;
     o.end=(plan[i].timing?.end??1)*100;
   }
 });
 render();notice('Trayectorias editables · '+list.length);
};

function loadDraft(id,items,name){
 setSimpleStudio(false);reset();setPedagogy(null,"");presentation={title:"",cues:[]};studio3D?.refreshPresentation();const ids=new Map(items.map((o,i)=>[o.id??i,++serial]));objects=items.map((o,i)=>({...structuredClone(o),id:ids.get(o.id??i),...(o.carryCues?{carryCues:o.carryCues.map(c=>({...c,player:ids.get(c.player),...(c.coPlayer!==undefined?{coPlayer:ids.get(c.coPlayer)}:{})}))}:{}),...(o.passLink?{passLink:{from:ids.get(o.passLink.from),to:ids.get(o.passLink.to)}}:{}),...(o.passSequence?{passSequence:o.passSequence.map(s=>({from:ids.get(s.from),to:ids.get(s.to),start:s.start,end:s.end}))}:{}),...(o.shotLink?{shotLink:{from:ids.get(o.shotLink.from),goal:ids.get(o.shotLink.goal),style:o.shotLink.style}}:{}),...(o.shotSequence?{shotSequence:o.shotSequence.map(s=>({...s,from:ids.get(s.from),goal:ids.get(s.goal)}))}:{})}));selected=null;group.clear();
 history=[];redo=[];opened=null;openedStamp=null;q("[data-update]").disabled=true;
 q("[data-name]").value=name;q("[data-game-search]").value="";gameOptions(id);boardGameId=String(id);
 mode="move";render();draft=null;aq("[data-ai-apply]").disabled=true;
 aiStatus("Propuesta cargada, editable y aún no guardada.");
}
function boardSignature(){
 return JSON.stringify([objects,presentation,opened,q("[data-game]").value,q("[data-name]").value,
   controls.querySelector("[data-duration]").value,controls.querySelector("[data-speed]").value,
   controls.querySelector("[data-loop]").checked]);
}
function applyDiagramDraft(){
 if(!draft)return false;
 const game=catalog().find(g=>String(g.id)===draft.id);
 if(!game)return false;
 lastCapabilityGaps=[];
 const name=draft.objects.some(o=>o.path.length||o.motionCues?.length||o.carryCues?.length)?'Animación · '+game.title:'Propuesta IA · '+game.title;
 loadDraft(draft.id,draft.objects,name.slice(0,120));
 switchView("studio");
 updateFidelity();
 stage.style.scrollMarginTop=((document.querySelector(".topbar")?.offsetHeight||0)+12)+"px";
 stage.scrollIntoView({block:'start'});
 notice("Propuesta IA abierta · pulsa Reproducir para verla y Guarda nueva para conservarla.");
 return true;
}
aq("[data-ai-apply]").onclick=()=>{
 if(!draft)return;
 if(objects.length&&!confirm("¿Cargar la propuesta en una nueva pizarra? Los cambios actuales sin guardar se perderán."))return;
 applyDiagramDraft();
 updateFidelity();
};

// ── Avisos visibles de fidelidad pedagógica y capacidades no soportadas ──
// El informe del motor (LudoEngine.fidelity) y los huecos de capacidad del
// servidor se muestran ANTES de guardar, para que el docente revise y
// corrija la propuesta. No bloquean: son avisos.
const fidelityBox=document.createElement("section");fidelityBox.className="studio-recent";
fidelityBox.innerHTML='<h3>Fidelidad pedagógica</h3><ul data-fidelity-list></ul>';
library.insertBefore(fidelityBox,q("[data-find]").parentNode);
let lastCapabilityGaps=[];
function updateFidelity(){
 const list=fidelityBox.querySelector("[data-fidelity-list]");
 const items=[];
 const game=catalog().find(g=>String(g.id)===(boardGameId||q("[data-game]").value));
 if(game&&window.LudoEngine?.fidelity&&objects.length){
  try{
   const report=LudoEngine.fidelity.report({game,scene:{objects},rules:LudoEngine.rules});
   for(const w of report.warnings)items.push({kind:"fidelidad",text:w});
  }catch(e){/* informe disponible como aviso, nunca como bloqueo */}
 }
 for(const gap of lastCapabilityGaps)items.push({kind:"capacidad",text:gap.text||gap.message||String(gap)});
 list.replaceChildren(...items.map(it=>{
  const li=document.createElement("li");li.textContent=(it.kind==="fidelidad"?"⚠ ":"◦ ")+it.text;return li;
 }));
 if(!items.length){const li=document.createElement("li");li.textContent="Sin avisos: la escena es coherente con la ficha.";list.append(li)}
}
q("[data-save]").addEventListener("click",()=>{
 // Avisos visibles antes de guardar (no bloquean la decisión docente).
 const game=catalog().find(g=>String(g.id)===q("[data-game]").value);
 if(game&&objects.length&&window.LudoEngine?.fidelity){
  let warnings=[];
  try{warnings=LudoEngine.fidelity.report({game,scene:{objects},rules:LudoEngine.rules}).warnings}catch(e){}
  if(warnings.length&&!confirm("Avisos de fidelidad antes de guardar:\n\n"+warnings.slice(0,4).map(w=>"• "+w).join("\n")+(warnings.length>4?"\n…":"")+"\n\n¿Guardar de todos modos?"))return;
 }
});
// aiStatus es const; los puntos de aplicación y apertura ya recalculan la
// fidelidad (applyDiagramDraft/openRecord/updateFidelity).
const syncBox=document.createElement("section");syncBox.innerHTML='<button type="button" class="primary" data-studio-sync>Sincronizar representaciones con el NAS</button><p role="status"></p>';library.append(syncBox);
const syncButton=syncBox.querySelector("button"),syncStatus=syncBox.querySelector("p"),tombKey=key+"_deleted";let tombs={};try{tombs=JSON.parse(localStorage.getItem(tombKey)||"{}");if(!tombs||Array.isArray(tombs)||typeof tombs!=="object")throw Error()}catch{storageOK=false}
function validShotSequenceBoard(board){
 const byId=new Map(board.map(o=>[o.id,o]));
 return board.every(o=>{
  if(o.shotSequence===undefined)return true;
  if(!Array.isArray(o.shotSequence)||!o.shotSequence.length||o.shotSequence.length>6)return false;
  if(!flyableKind(o.kind)||o.passLink||o.shotLink||o.passSequence||o.carryCues||o.closed)return false;
  let prev=0;
  return o.shotSequence.every(seg=>{
   if(!seg||!["from","goal","style","start","end","heldFrom","heldTo","landing"].every(k=>Object.hasOwn(seg,k)))return false;
   if(!(byId.get(seg.from)?.kind==="alumno"&&TARGET_KINDS().has(byId.get(seg.goal)?.kind)&&!byId.get(seg.goal).path.length&&["kick","throw"].includes(seg.style)))return false;
   if(!(prev<=seg.heldFrom&&seg.heldFrom<=seg.heldTo&&seg.heldTo<=seg.start&&seg.start<seg.end&&seg.end<=100))return false;
   if(!Array.isArray(seg.landing)||seg.landing.length!==2||!seg.landing.every(v=>Number.isFinite(v)&&Math.abs(v)<=3))return false;
   // El gesto sincronizado está en el ALUMNO que lanza (from).
   const thrower=byId.get(seg.from);
   if(!thrower||!thrower.motionCues?.some(c=>c.action===seg.style&&c.from<seg.start&&seg.start<c.to))return false;
   prev=seg.end;
   return true;
  });
 });
}
function validShotBoard(board){
 const byId=new Map(board.map(o=>[o.id,o]));
 return board.every(o=>{
  if(o.shotLink===undefined)return true;
  const l=o.shotLink;
  return !!(l&&Object.keys(l).length===3&&flyableKind(o.kind)&&!o.passLink&&!o.carryCues&&!o.closed&&o.path.length&&
   byId.get(l.from)?.kind==="alumno"&&TARGET_KINDS().has(byId.get(l.goal)?.kind)&&!byId.get(l.goal).path.length&&["kick","throw"].includes(l.style));
 });
}
function validRecord(r){return r&&typeof r.id==="string"&&r.id.length<=150&&typeof r.gameId==="string"&&typeof r.name==="string"&&typeof r.title==="string"&&Number.isFinite(Date.parse(r.updated))&&Array.isArray(r.objects)&&r.objects.length<=500&&new Set(r.objects.map(o=>o?.id)).size===r.objects.length&&r.objects.every(o=>o&&Number.isSafeInteger(o.id)&&LudoCatalog.kindSet().has(o.kind)&&validProps(o.props)&&/^#[0-9a-f]{6}$/i.test(o.color)&&validPoint(o)&&(o.scale??1)>=0.4&&(o.scale??1)<=5&&[o.scale??1,o.angle??0,o.start??0,o.end??100].every(Number.isFinite)&&Array.isArray(o.path)&&o.path.length<=500&&o.path.every(validPoint)&&validCues(o))&&validCarryBoard(r.objects)&&validHoopCaveBoard(r.objects)&&validPassSequenceBoard(r.objects)&&validShotBoard(r.objects)&&validShotSequenceBoard(r.objects)&&validPresentation(r.presentation)&&(r.pedagogy===undefined||validPedagogy(r.pedagogy))}
function validPoint(p){return p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=20&&p.x<=780&&p.y>=20&&p.y<=460&&(!("at"in p)||Number.isInteger(p.at)&&p.at>=0&&p.at<=100)}
function validProps(p){if(p===undefined)return true;if(!p||typeof p!=="object"||Array.isArray(p)||!Object.keys(p).length)return false;const limits={width:[.05,5],height:[.05,5],depth:[.05,5],weightKg:[0,100],friction:[0,1],restitution:[0,1]};for(const [k,v] of Object.entries(p)){if(k==="soft"){if(typeof v!=="boolean")return false;continue}if(!Object.hasOwn(limits,k)||typeof v!=="number"||!Number.isFinite(v)||v<limits[k][0]||v>limits[k][1])return false}return true}
function writeTombs(next){try{localStorage.setItem(tombKey,JSON.stringify(next));tombs=next;return true}catch(e){msg("No se pudo registrar la eliminación.");return false}}
function mergeStudio(items){
 const batch=items.filter(r=>r.type==="studio-representation");
 if(!batch.length)return;
 if(!storageOK)throw Error("La biblioteca local de Studio no se pudo leer.");
 const map=new Map(records.map(r=>[r.id,r])),deleted={...tombs},seen=new Set();
 for(const item of batch){
  if(typeof item.id!=="string"||!item.id.startsWith("studio:")||!Number.isFinite(Date.parse(item.updatedAt)))
   throw Error("Referencia de Studio no válida. No se aplicó el lote.");
  const id=item.id.slice(7);
  if(!id||seen.has(id))throw Error("Identificador de Studio vacío o duplicado. No se aplicó el lote.");
  seen.add(id);
  if(item.deleted===true){
   map.delete(id);deleted[id]=item.updatedAt;
  }else{
   if(!validRecord(item.data)||item.data.id!==id)
    throw Error("Representación de Studio incompatible ("+id+"). No se aplicó el lote.");
   map.set(id,{...item.data,updated:item.updatedAt});delete deleted[id];
  }
 }
 const previous=tombs;
 if(!writeTombs(deleted))throw Error("No se pudieron guardar las bajas de Studio.");
 if(!persist([...map.values()])){
  if(!writeTombs(previous)){
   storageOK=false;
   throw Error("No se pudieron restaurar las bajas. Sincronización de Studio detenida.");
  }
  throw Error("No se pudo guardar la sincronización local de Studio.");
 }
 if(opened&&!records.some(r=>r.id===opened)){opened=null;q("[data-update]").disabled=true}
 listRecords();
}
window.studioSync={
 collect(){
   if(!storageOK||!records.every(validRecord))throw Error('Revisa la biblioteca Studio');
   return [...records.filter(validRecord).filter(r=>!(Date.parse(tombs[r.id])>=Date.parse(r.updated))).map(r=>({id:"studio:"+r.id,type:"studio-representation",data:r,updatedAt:r.updated,deleted:false})),...Object.entries(tombs).map(([id,updatedAt])=>({id:"studio:"+id,type:"studio-representation",data:null,updatedAt,deleted:true}))];
 },
 apply:mergeStudio
};
syncButton.onclick=async()=>{syncStatus.textContent=await syncNow()?'Confirmado por el NAS':'Consulta el estado de sincronización'};

const bounceableKind=kind=>{try{const m=LudoCatalog.material(kind);return !!m&&m.compatibleActions?.includes('bounce')}catch(e){return kind==='balon'}};
// Materiales lanzables y recepcionables (pases y vuelos con passSequence /
// passLink): la familia se deriva del catalogo comun (throw+catch), no del
// balon generico. El radio de vuelo sale de las dimensiones del material.
const flyableKind=kind=>{try{const a=LudoCatalog.material(kind)?.compatibleActions||[];return a.includes('throw')&&a.includes('catch')}catch(e){return kind==='balon'}};
const flyableRadius=ball=>{try{const w=LudoCatalog.material(ball.kind)?.dimensions?.width;return (typeof w==='number'?w/2:.115)*(ball.scale||1)}catch(e){return .115*(ball.scale||1)}};
// Objetivos de lanzamiento: porterías y materiales que reciben (throw sin
// recepción según el catálogo: red, canasta, diana) con sus alturas de
// llegada reales (aro de canasta a 1,30 m, diana a 0,32...).
const TARGET_KINDS=()=>{try{
  const set=new Set(['porteria']);
  for(const m of LudoCatalog.materials()){const a=m.compatibleActions||[];
   if(a.includes('throw')&&!a.includes('catch'))set.add(m.id)}
  return set}catch(e){return new Set(['porteria'])}};
const TARGET_ARRIVAL={porteria:0,canasta:1.30,diana:.32,red:.85,cono:.30};
// Derribe por proximidad real: un impacto a menos de HIT_RADIUS metros del
// objetivo lo derriba; los impactos lejanos son fallos (rebote y rodadura).
const SHOT_HIT_RADIUS=.35;
// Generación del motor de representaciones: una representación sellada con
// una generación anterior se regenera al abrirse, porque las capacidades
// universales (composiciones, secuencia, impactos, persistencia) cambiaron.
function motorFor(game){return standingHoopRelay(game)?"standing-relay-v1":isTunnelRelay(game)?'underbote-v2':MOTOR_GENERATION}
const MOTOR_GENERATION="10-derribe-rapido";
function validCues(o){
 if(o.motionCues===undefined)return true;
 const cues=o.motionCues;
 return o.kind==='alumno'&&Array.isArray(cues)&&cues.length<=MAX_PLAYER_ACTIONS&&
 cues.every(cue=>cue&&Object.keys(cue).length===3&&Object.hasOwn(motionChannels,cue.action)&&Number.isInteger(cue.from)&&Number.isInteger(cue.to)&&cue.from>=0&&cue.to<=100&&cue.from<cue.to)&&
 cues.every((cue,i)=>!cues.slice(0,i).some(prev=>cueConflict(prev,cue)));
}
const inspector=document.createElement("section");inspector.className="studio-recent";inspector.innerHTML='<h3>Editar objeto y trayectoria</h3><label>Objeto <select data-object-picker></select></label><div data-object-fields hidden><label>Posición X <input type="number" min="20" max="780" data-pos-x></label><label>Posición Y <input type="number" min="20" max="460" data-pos-y></label><button type="button" data-pos-apply>Aplicar posición</button><button type="button" data-object-delete>Eliminar objeto seleccionado</button><div data-waypoints></div><button type="button" data-waypoint-add>Añadir punto</button><fieldset data-motion-editor hidden><legend>Acciones del personaje (3D)</legend><p>Elige una acción y el intervalo de la representación. Para transportar un objeto, selecciónalo y configura su transporte por un alumno.</p><label>Acción <select data-cue-action></select></label><label>Desde (%) <input type="number" min="0" max="99" value="0" data-cue-from></label><label>Hasta (%) <input type="number" min="1" max="100" value="100" data-cue-to></label><button type="button" data-cue-add>Añadir acción</button><div data-cue-list></div><p data-cue-status role="status"></p></fieldset><fieldset data-carry-editor hidden><legend>Recoger y transportar material</legend><p>El material seguirá al alumno durante el intervalo y quedará en el suelo donde termine. Solo materiales sin recorrido propio.</p><label>Alumno <select data-carry-player></select></label><label>Recoger (%) <input type="number" min="0" max="99" value="0" data-carry-from></label><label>Soltar (%) <input type="number" min="1" max="100" value="100" data-carry-to></label><button type="button" data-carry-add>Añadir transporte</button><div data-carry-list></div><p data-carry-status role="status"></p></fieldset></div>';svg.before(inspector);
const iq=s=>inspector.querySelector(s);
for(const [value,name] of Object.entries(motionNames))iq('[data-cue-action]').add(new Option(name,value));
const coLabel=document.createElement("label");coLabel.innerHTML='Segundo alumno para transporte en grupo <select data-carry-coplayer><option value="">Sin segundo alumno</option></select>';
iq('[data-carry-list]').before(coLabel);
const materialEditor=document.createElement("fieldset");materialEditor.innerHTML='<legend>Material del catálogo y propiedades</legend><p data-material-info></p><label>Ancho (m) <input type="number" min="0.05" max="5" step="0.01" data-mat-width></label><label>Alto (m) <input type="number" min="0.05" max="5" step="0.01" data-mat-height></label><label>Fondo (m) <input type="number" min="0.05" max="5" step="0.01" data-mat-depth></label><label>Escala visual <input type="number" min="0.4" max="3" step="0.05" data-mat-scale></label><label>Peso (kg) <input type="number" min="0" max="100" step="0.01" data-mat-weight></label><label>Fricción (0–1) <input type="number" min="0" max="1" step="0.01" data-mat-friction></label><label>Rebote (0–1) <input type="number" min="0" max="1" step="0.01" data-mat-restitution></label><label><input type="checkbox" data-mat-soft> Material blando</label><button type="button" data-mat-reset>Restablecer medidas del catálogo</button><p data-material-status role="status"></p>';
iq('[data-object-fields]').append(materialEditor);
function refreshMaterialEditor(o){
 const field=materialEditor,isMaterial=!!o&&o.kind!=="alumno",material=o?LudoCatalog.material(o.kind):null;
 field.hidden=!isMaterial;
 if(!isMaterial)return;
 const dims={...material?.dimensions,...(o.props||{})},status=field.querySelector("[data-material-status]");
 field.querySelector("[data-mat-width]").value=dims.width??material?.dimensions?.width??"";
 field.querySelector("[data-mat-height]").value=dims.height??material?.dimensions?.height??"";
 field.querySelector("[data-mat-depth]").value=dims.depth??material?.dimensions?.depth??"";
 field.querySelector("[data-mat-scale]").value=o.scale??1;
 field.querySelector("[data-mat-weight]").value=o.props?.weightKg??material?.weightKg??"";
 field.querySelector("[data-mat-friction]").value=o.props?.friction??material?.physics?.friction??"";
 field.querySelector("[data-mat-restitution]").value=o.props?.restitution??material?.physics?.restitution??"";
 field.querySelector("[data-mat-soft]").checked=!!(o.props?.soft??material?.physics?.soft);
 const diagnosis=LudoCatalog.diagnose(o.kind);
 field.querySelector("[data-material-info]").textContent=material?material.label+" · "+material.model+" · "+material.synonyms.join(", ")+" · "+material.license?.name+" ("+material.license?.spdx+") · Compatible: "+Object.entries(material.compatibility||{}).filter(([,v])=>v).map(([k])=>k).join(", ")+".":(diagnosis.available?"":"No disponible: "+diagnosis.reason);
 if(!status.dataset.touched)status.textContent=diagnosis.available?(diagnosis.notes||"Edita dimensiones, escala, peso, física y color; se guardan con la representación."):diagnosis.reason;
}
function applyMaterialProp(){
 const o=current();if(!o||o.kind==="alumno")return;
 const props={...(o.props||{})},read=k=>materialEditor.querySelector("[data-mat-"+(k==="weightKg"?"weight":k)+"]").valueAsNumber;
 for(const k of ["width","height","depth","weightKg","friction","restitution"]){const v=read(k);if(Number.isFinite(v))props[k]=v}
 props.soft=materialEditor.querySelector("[data-mat-soft]").checked;
 const scale=read("scale");const proposed={...o,props};
 if(!validProps(props)||(Number.isFinite(scale)&&(scale<.4||scale>3))){materialEditor.querySelector("[data-material-status]").dataset.touched="1";materialEditor.querySelector("[data-material-status]").textContent="Valores fuera de rango: dimensiones 0,05–5 m, escala 0,4–3, peso 0–100 kg, fricción y rebote 0–1.";return}
 reset();snapshot();o.props=props;if(Number.isFinite(scale))o.scale=scale;
 materialEditor.querySelector("[data-material-status]").dataset.touched="";
 render();
}
for(const selector of ["width","height","depth","weight","friction","restitution","scale"])materialEditor.querySelector("[data-mat-"+selector+"]").onchange=applyMaterialProp;
materialEditor.querySelector("[data-mat-soft]").onchange=applyMaterialProp;
materialEditor.querySelector("[data-mat-reset]").onclick=()=>{const o=current();if(!o||o.kind==="alumno")return;reset();snapshot();delete o.props;delete o.scale;materialEditor.querySelector("[data-material-status]").dataset.touched="";render()};
const engineBox=document.createElement("details");engineBox.className="studio-recent";
engineBox.innerHTML='<summary>Motor realista (opcional) y catálogo extensible</summary><p>La reproducción 3D interactiva funciona en el navegador sin Mac ni Blender. Exporta la escena para el módulo realista v0.8; el render con Blender es opcional y nunca bloquea el uso normal.</p><button type="button" data-export-engine>Exportar escena para motor realista (JSON)</button><p data-engine-status role="status"></p><hr><label>Consultar material del catálogo <select data-catalog-inspect></select></label><p data-catalog-info></p><label>Añadir extensión de catálogo (JSON con materials/actions)<textarea data-catalog-extension rows="4" placeholder="Ej.: materials y actions en JSON"></textarea></label><button type="button" data-catalog-extend>Añadir extensión sin tocar el núcleo</button><button type="button" data-catalog-reset>Quitar extensiones locales</button><p data-catalog-status role="status"></p>';
inspector.after(engineBox);
const inspectSelect=engineBox.querySelector("[data-catalog-inspect]");
function refreshCatalogPanel(){
 const previous=inspectSelect.value;inspectSelect.replaceChildren();
 for(const material of LudoCatalog.materials())inspectSelect.add(new Option(material.label+" · "+material.id,material.id));
 if([...inspectSelect.options].some(o=>o.value===previous))inspectSelect.value=previous;
 showCatalogInfo();
}
function showCatalogInfo(){
 const material=LudoCatalog.material(inspectSelect.value),out=engineBox.querySelector("[data-catalog-info]");
 if(!material){out.textContent="Selecciona un material.";return}
 const diagnosis=LudoCatalog.diagnose(material.id);
 out.textContent=material.label+" ("+material.synonyms.join(", ")+") · Modelo: "+material.model+" · Dimensiones: "+[material.dimensions.width,material.dimensions.height,material.dimensions.depth].join("×")+" "+material.dimensions.unit+" · Peso: "+material.weightKg+" kg · Agarre/contacto: "+material.grips.join(", ")+" · Acciones: "+material.compatibleActions.join(", ")+" · Licencia: "+material.license?.name+" ("+material.license?.spdx+") · Optimizado Mac/iPhone/iPad: "+[material.optimized?.mac?"Mac":"",material.optimized?.ios?"iOS/iPadOS":""].filter(Boolean).join(", ")+" · "+(diagnosis.available?"Disponible":"No disponible: "+diagnosis.reason);
}
inspectSelect.onchange=showCatalogInfo;
engineBox.querySelector("[data-catalog-extend]").onclick=()=>{
 const statusEl=engineBox.querySelector("[data-catalog-status]");
 try{
  const parsed=JSON.parse(engineBox.querySelector("[data-catalog-extension]").value);
  if(!parsed||typeof parsed!=="object"||!(Array.isArray(parsed.materials)||Array.isArray(parsed.actions)))throw Error("Incluye materials o actions.");
  LudoCatalog.extend(parsed);
  refreshAddCatalogOptions();refreshCatalogPanel();
  statusEl.textContent="Extensión añadida al catálogo local. Ya disponible para añadir, editar y animar sin modificar el núcleo.";
 }catch(e){statusEl.textContent="Extensión no válida: "+e.message}
};
engineBox.querySelector("[data-catalog-reset]").onclick=()=>{
 LudoCatalog.resetExtensions();refreshAddCatalogOptions();refreshCatalogPanel();
 engineBox.querySelector("[data-catalog-status]").textContent="Extensiones locales eliminadas. Recarga para restaurar el catálogo central.";
};
refreshCatalogPanel();
engineBox.querySelector("[data-export-engine]").onclick=()=>{
 const statusEl=engineBox.querySelector("[data-engine-status]");
 try{
  const scene=window.studioEngineScene();
  const motion=window.StudioEngineAdapter?window.StudioEngineAdapter.toMotion(scene):scene;
  const blob=new Blob([JSON.stringify(motion,null,2)],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="ludomundo-motor-realista.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  statusEl.textContent="Escena exportada como "+motion.schema+" con "+motion.players.length+" alumnos, "+motion.props.length+" materiales y "+motion.timeline.length+" eventos. La reproducción interactiva no necesita Mac ni Blender; el render Blender es opcional.";
 }catch(e){statusEl.textContent="No se pudo exportar: "+e.message}
};
window.studioEngineMotion=()=>window.StudioEngineAdapter.toMotion(window.studioEngineScene());
window.studioEngineScene=()=>({
 schema:"ludomundo.realistic-engine-scene.v1",
 source:"ludo-studio",
 gameId:boardGameId||"",
 title:presentation.title||q("[data-name]")?.value||"Representación LUDO Studio",
 duration:Math.max(1,Math.min(180,Number(controls?.querySelector("[data-duration]")?.value)||6)),
 fps:24,
 venue:"gym",
 interactive:true,
 requiresLocalBlender:false,
 catalog:[...new Set(objects.filter(o=>o.kind!=="alumno").map(o=>o.kind))].map(id=>LudoCatalog.material(id)).filter(Boolean),
 objects:JSON.parse(JSON.stringify(objects)),
 engine:{module:"realistic-engine-v08",blenderOptional:true,note:"Escena declarativa exportada desde LUDO Studio; la reproducción interactiva es Three.js y el render Blender opcional."}
});
window.LudoCatalog.onUpdate(()=>{if(typeof refreshAddCatalogOptions==="function"){refreshAddCatalogOptions();refreshCatalogPanel()}});
function refreshCarryInspector(o){
 const field=iq('[data-carry-editor]');field.hidden=!o||!carryKinds.has(o.kind);
 const list=iq('[data-carry-list]');list.replaceChildren();
 if(field.hidden)return;
 const picker=iq('[data-carry-player]'),previous=picker.value;
 picker.replaceChildren(new Option('Selecciona un alumno',''));
 for(const p of objects.filter(p=>p.kind==='alumno'))picker.add(new Option('Alumno '+p.id,String(p.id)));
 if([...picker.options].some(x=>x.value===previous))picker.value=previous;
 const coPicker=iq('[data-carry-coplayer]'),coPrevious=coPicker.value;
 coPicker.replaceChildren(new Option('Sin segundo alumno',''));
 for(const p of objects.filter(p=>p.kind==='alumno'))coPicker.add(new Option('Alumno '+p.id,String(p.id)));
 if([...coPicker.options].some(x=>x.value===coPrevious))coPicker.value=coPrevious;
 iq('[data-carry-add]').disabled=!!o.path.length||!!o.passLink||!!o.shotLink;
 (o.carryCues||[]).forEach((cue,i)=>{
  const row=document.createElement('div');row.className='studio-recent-item';
  const label=document.createElement('span');label.textContent='Alumno '+cue.player+(cue.coPlayer!==undefined?' + '+cue.coPlayer:'')+' · '+cue.from+'–'+cue.to+' %';
  const b=document.createElement('button');b.type='button';b.dataset.carryRemove=String(i);b.textContent='Eliminar transporte';
  b.onclick=()=>{reset();snapshot();o.carryCues.splice(i,1);if(!o.carryCues.length)delete o.carryCues;render()};
  row.append(label,b);list.append(row);
 });
}
iq('[data-carry-add]').onclick=()=>{
 const o=current(),player=objects.find(p=>String(p.id)===iq('[data-carry-player]').value&&p.kind==='alumno');
 const from=iq('[data-carry-from]').valueAsNumber,to=iq('[data-carry-to]').valueAsNumber,notice=iq('[data-carry-status]');
 if(!o||!player||!carryKinds.has(o.kind)||o.path.length||o.passLink||o.shotLink){notice.textContent='Selecciona un material sin trayectoria y un alumno.';return}
 const coValue=iq('[data-carry-coplayer]').value,coPlayer=coValue?Number(coValue):undefined;
 if(coPlayer!==undefined&&(coPlayer===player.id||!objects.some(p=>p.id===coPlayer&&p.kind==='alumno'))){notice.textContent='Elige otro alumno distinto para el transporte en grupo.';return}
 const draft={...o,carryCues:[...(o.carryCues||[]),{player:player.id,from,to,...(coPlayer!==undefined?{coPlayer}:{})}].sort((a,b)=>a.from-b.from)};
 const board=objects.map(p=>p===o?draft:p);
 if(!validCarryBoard(board)){notice.textContent='Intervalo incorrecto o solapado: cada alumno transporta un objeto a la vez.';return}
 const before=carryState(draft,from/100,board).rest,at=basePositionAt(player,from/100);
 if(Math.hypot(before.x-at.x,before.y-at.y)>45){notice.textContent='El alumno está demasiado lejos del material al recogerlo. Acerca las posiciones o ajusta el intervalo.';return}
 reset();snapshot();o.carryCues=draft.carryCues;render();notice.textContent='Transporte añadido. Revisa la recogida y la suelta en 3D.';
};
function refreshMotionInspector(o){
 const field=iq('[data-motion-editor]');field.hidden=o?.kind!=='alumno';
 const list=iq('[data-cue-list]');list.replaceChildren();
 if(field.hidden)return;
 (o.motionCues||[]).forEach((cue,index)=>{
  const row=document.createElement('div');row.className='studio-recent-item';
  const label=document.createElement('span');label.textContent=motionNames[cue.action]+' · '+cue.from+'–'+cue.to+' %';
  const remove=document.createElement('button');remove.type='button';remove.textContent='Eliminar acción';remove.dataset.cueRemove=String(index);
  remove.onclick=()=>{reset();snapshot();o.motionCues.splice(index,1);if(!o.motionCues.length)delete o.motionCues;render();};
  row.append(label,remove);list.append(row);
 });
}
iq('[data-cue-add]').onclick=()=>{
 const pupils=selection().filter(o=>o.kind==='alumno');
 if(!pupils.length)return;
 const from=iq('[data-cue-from]').valueAsNumber,to=iq('[data-cue-to]').valueAsNumber,action=iq('[data-cue-action]').value;
 const proposed=pupils.map(o=>({...o,motionCues:[...(o.motionCues||[]),{from,to,action}].sort((a,b)=>a.from-b.from)}));
 if(proposed.some(o=>!validCues(o))){iq('[data-cue-status]').textContent='Intervalo incorrecto, acciones incompatibles en un canal o más de 60 acciones por alumno.';return}
 reset();snapshot();pupils.forEach((o,i)=>o.motionCues=proposed[i].motionCues);render();
 iq('[data-cue-status]').textContent='Acción aplicada a '+pupils.length+' participante(s).';
};
function refreshInspector(){const picker=iq("[data-object-picker]");picker.replaceChildren(new Option("Selecciona un objeto",""));for(const o of objects)picker.add(new Option(o.kind+" "+o.id,String(o.id)));picker.value=selected===null?"":String(selected);const o=current();refreshMotionInspector(o);refreshCarryInspector(o);refreshMaterialEditor(o);iq("[data-object-fields]").hidden=!o;const list=iq("[data-waypoints]");list.replaceChildren();if(!o)return;iq("[data-pos-x]").value=Math.round(o.x);iq("[data-pos-y]").value=Math.round(o.y);o.path.forEach((p,i)=>{const row=document.createElement("div");row.className="studio-recent-item";const label=document.createElement("span");label.textContent="Punto "+(i+1);row.append(label);for(const axis of ["x","y"]){const input=document.createElement("input");input.type="number";input.min=20;input.max=axis==="x"?780:460;input.value=Math.round(p[axis]);input.setAttribute("aria-label","Punto "+(i+1)+" "+axis);input.onchange=()=>{if(input.value===""||!input.checkValidity())return;reset();snapshot();if(i===o.path.length-1){delete o.passLink;delete o.shotLink;}p[axis]=Number(input.value);render()};row.append(input)}const remove=document.createElement("button");remove.type="button";remove.textContent="Eliminar punto";remove.onclick=()=>{reset();snapshot();if(i===o.path.length-1){delete o.passLink;delete o.shotLink;}o.path.splice(i,1);render()};row.append(remove);list.append(row)})}
iq("[data-object-picker]").onchange=()=>{pause();group.clear();selected=iq("[data-object-picker]").value?Number(iq("[data-object-picker]").value):null;render();preview()};
iq("[data-object-delete]").onclick=()=>deleteSelected();
iq("[data-pos-apply]").onclick=()=>{const o=current(),x=iq("[data-pos-x]"),y=iq("[data-pos-y]");if(!o||!x.value||!y.value||!x.checkValidity()||!y.checkValidity())return;reset();snapshot();delete o.passLink;delete o.shotLink;o.x=Number(x.value);o.y=Number(y.value);render()};
iq("[data-waypoint-add]").onclick=()=>{const o=current();if(!o||o.path.length>=500)return;reset();snapshot();const p=o.path.at(-1)||o;addPoint(o,{x:p.x>730?p.x-50:p.x+50,y:p.y});render()};

function renderHandles(){handles.replaceChildren();const o=current();if(!o||mode!=="path")return;o.path.forEach((p,i)=>{const g=el("g",{"data-waypoint":i,transform:"translate("+p.x+" "+p.y+")",style:"cursor:grab;touch-action:none"});g.append(el("circle",{r:15,fill:"#fde047",stroke:"#172554","stroke-width":2}));const t=el("text",{"text-anchor":"middle",y:4,fill:"#172554","font-size":12,"pointer-events":"none"});t.textContent=String(i+1);g.append(t);handles.append(g)})}

const workspace=document.createElement("div");workspace.className="studio-workspace";
const toolbar=root.querySelector(".studio-tools");toolbar.classList.add("studio-creation");
const stage=document.createElement("div");stage.className="studio-stage";
toolbar.before(workspace);workspace.append(toolbar,stage,inspector);stage.append(svg,controls,status,options);
inspector.classList.add("studio-inspector");library.classList.add("studio-library");
options.classList.add("studio-advanced-only");
const simpleBar=document.createElement("div");simpleBar.className="studio-simple-bar";
const simpleButton=document.createElement("button"),simpleHint=document.createElement("span");simpleButton.type="button";simpleButton.className="primary";simpleButton.dataset.studioSimple="";simpleBar.append(simpleButton,simpleHint);workspace.before(simpleBar);
function setSimpleStudio(enabled){
 root.classList.toggle("studio-simple",enabled);
 simpleButton.textContent=enabled?"Mostrar editor avanzado":"Vista sencilla · solo reproducción";
 simpleButton.setAttribute("aria-pressed",String(enabled));
 simpleHint.textContent=enabled?"Reproduce, elige cámara y descarga. Abre el editor avanzado solo si quieres modificar la escena.":"Añade o modifica objetos y trayectorias; puedes volver a una vista centrada en el vídeo.";
}
simpleButton.onclick=()=>setSimpleStudio(!root.classList.contains("studio-simple"));
simpleBar.after(studioGenerationStatus);
const generationJump=document.createElement("button");generationJump.type="button";generationJump.className="ghost";generationJump.textContent="Ir a generación con IA";generationJump.onclick=()=>{setSimpleStudio(false);aiBox.scrollIntoView({block:"center"})};simpleBar.append(generationJump);
setSimpleStudio(false);
const help=Array.from(root.children).find(n=>n.tagName==="P"&&n.textContent.startsWith("Modo trayectoria:"));if(help)help.textContent="Selecciona Trayectoria para dibujar y arrastrar puntos. Para borrar, selecciona un objeto y pulsa Eliminar o Supr; puedes deshacer y continuar desde el mismo momento. Pulsa Reiniciar para editar posiciones iniciales. Guarda la representación para conservar los cambios.";


/* LUDO Studio 3D: a read-only renderer driven by the existing timeline.
   No changes to scene serialization, trajectories, or catalogue. */
function setupStudio3D(){
 const panel=document.createElement('section');
 panel.className='studio-3d-panel';
 panel.hidden=true;
 panel.style.cssText='position:relative;width:100%;aspect-ratio:5/3;background:#132d36;border-radius:12px;overflow:hidden';
 panel.setAttribute('aria-label','Reproducción tridimensional de la pista');
 const message=document.createElement('p');
 message.style.cssText='position:absolute;inset:auto 10px 8px;color:white;background:#152b36;padding:6px;border-radius:6px;margin:0;z-index:2;pointer-events:none';
 message.setAttribute('role','status');
 panel.append(message);svg.before(panel);
 const settings=document.createElement('div');settings.className='studio-tools';
 settings.innerHTML='<label>Reproducción <select data-render-mode><option value="3d" selected>3D animado</option><option value="2d">Pizarra 2D</option></select></label><button type="button" data-edit-2d>Volver a editar en 2D</button><label>Cámara <select data-camera-3d><option value="wide">Perspectiva general</option><option value="auto">Realización automática</option><option value="vertical">Desde el fondo</option><option value="top">Vista aérea</option><option value="orbit">Giro cinematográfico</option><option value="group">Encuadre de la actividad</option><option value="follow">Seguir a un alumno</option><option value="close">Plano cercano del alumno</option><option value="pair">Plano de pareja / interacción</option></select></label><label>Escenario <select data-venue-3d><option value="gym">Pabellón deportivo</option><option value="outdoor">Pista exterior</option><option value="simple">Pista sencilla</option></select></label><label data-follow-label hidden>Alumno <select data-follow-player></select></label><label>Calidad <select data-quality-3d><option value="auto" selected>Automática</option><option value="high">Alta</option><option value="smooth">Fluida</option></select></label><label>Formato <select data-format-3d><option value="wide">Horizontal</option><option value="portrait">Vertical 9:16</option></select></label><label><input type="checkbox" data-export-voice> Incluir voz local del NAS en el vídeo</label><button type="button" data-record-3d disabled>Grabar vídeo 3D</button><button type="button" data-subtitles-3d>Exportar subtítulos SRT</button><label><input type="checkbox" data-narrate-3d> Narración durante la reproducción</label><label>Voz <select data-voice-3d><option value="">Español automático</option></select></label><p data-narration-status role="status">Para grabar con voz, activa la voz local del NAS (sintética).</p>';
 controls.before(settings);
 const presentationEditor=document.createElement("details");presentationEditor.className="studio-recent studio-advanced-only";presentationEditor.innerHTML='<summary>Textos y marcador del vídeo</summary><p>Los textos y las puntuaciones son programados por el docente; no se calculan automáticamente.</p><label>Título del vídeo <input data-presentation-title maxlength="100" placeholder="Nombre del juego"></label><label>Momento (%) <input data-presentation-at type="number" min="0" max="100" value="0"></label><label>Texto explicativo <input data-presentation-text maxlength="150" placeholder="Ej.: empieza el relevo"></label><label>Azul <input data-presentation-blue type="number" min="0" max="999" placeholder="Sin cambio"></label><label>Rojo <input data-presentation-red type="number" min="0" max="999" placeholder="Sin cambio"></label><button type="button" data-presentation-add>Añadir momento</button><div data-presentation-list></div><p data-presentation-status role="status"></p>';settings.after(presentationEditor);
 const pq=k=>presentationEditor.querySelector("[data-presentation-"+k+"]");
 const followPlayer=settings.querySelector("[data-follow-player]"),followLabel=settings.querySelector("[data-follow-label]");
 const mode3d=settings.querySelector('[data-render-mode]'),cameraChoice=settings.querySelector('[data-camera-3d]'),formatChoice=settings.querySelector('[data-format-3d]'),recordButton=settings.querySelector('[data-record-3d]');
 let T,renderer,scene,camera,loadPromise,venue,contactShadows,shadowDummy,courtFloor,courtApron,worldGround,keyLight,fillLight,skyLight,active=false,requested=false,recorder=null,chunks=[],failed=false,generation=0,playPending=false,playToken=0,realistic=null;
 let contactProbeKey="",contactProbeSamples=[];
 let overlayScene,overlayCamera,overlayTexture,overlayCanvas,overlayKey="";
 const models=new Map();
 const qualityChoice=settings.querySelector("[data-quality-3d]"),venueChoice=settings.querySelector("[data-venue-3d]");let qualityKey="";
 const usesPlayerCamera=()=>["follow","close","pair"].includes(cameraChoice.value);
 function applyQuality(){if(!renderer)return;const pupils=objects.filter(o=>o.kind==="alumno").length;const smooth=qualityChoice.value==="smooth"||(qualityChoice.value==="auto"&&pupils>=18);const key=smooth?"smooth":"high";if(key===qualityKey)return;qualityKey=key;renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,smooth?1:1.5));renderer.shadowMap.enabled=!smooth;for(const m of models.values())m.g.traverse(n=>{if(n.isMesh)n.material.needsUpdate=true});renderer.setSize(Math.max(1,panel.clientWidth),Math.max(1,panel.clientHeight),false)}
 let audioClock=null,preparingAudio=false;
 function recordProgress(){return audioClock?Math.min(1,Math.max(0,(audioClock.context.currentTime-audioClock.start)/audioClock.duration)):null}
 function stopAudioRecording(){if(audioClock&&recorder?.state==="recording")recorder.stop()}
 function releaseAudio(){if(audioClock){const a=audioClock;audioClock=null;try{a.source.stop()}catch{}a.context.close().catch(()=>{})}}

 const narration=settings.querySelector("[data-narrate-3d]"),voiceChoice=settings.querySelector("[data-voice-3d]"),narrationStatus=settings.querySelector("[data-narration-status]");
 const synthesis=window.speechSynthesis;
 let lastSpoken=null,utterance=null;
 function stopNarration(){
  lastSpoken=null;
  if(utterance){utterance=null;try{synthesis?.cancel()}catch{}}
 }
 function refreshVoices(){
  const previous=voiceChoice.value;
  voiceChoice.replaceChildren(new Option("Español automático",""));
  for(const v of (synthesis?.getVoices()||[]).filter(v=>/^es(?:-|_)/i.test(v.lang)||v.lang==="es"))voiceChoice.add(new Option(v.name+" ("+v.lang+")"+(v.localService?" · local":""),v.voiceURI));
  if([...voiceChoice.options].some(o=>o.value===previous))voiceChoice.value=previous;
 }
 if(!synthesis||!window.SpeechSynthesisUtterance){narration.disabled=true;voiceChoice.disabled=true;narrationStatus.textContent="Este navegador no dispone de narración por voz."}
 else{refreshVoices();synthesis.addEventListener?.("voiceschanged",refreshVoices)}
 narration.onchange=()=>{stopNarration();if(narration.checked)narrate()};
 voiceChoice.onchange=()=>{stopNarration();narrate()};
 function narrate(){
  if(!active||!playing||!narration.checked||!synthesis||recorder?.state==="recording")return;
  const cue=presentation.cues.filter(c=>c.at<=progress*100+1e-7).at(-1);
  const words=cue?.text||(!cue?presentation.title:"");
  const key=cue?"cue:"+cue.at+":"+words:"title:"+words;
  if(key===lastSpoken)return;
  stopNarration();lastSpoken=key;
  if(!words)return;
  try{
   const u=new SpeechSynthesisUtterance(words);u.lang="es-ES";u.rate=1;
   const voices=synthesis.getVoices(),voice=voices.find(v=>v.voiceURI===voiceChoice.value)||voices.find(v=>v.lang==="es-ES"&&v.localService)||voices.find(v=>/^es/i.test(v.lang));
   if(voice){u.voice=voice;u.lang=voice.lang}
   utterance=u;
   u.onend=()=>{if(utterance===u)utterance=null};
   u.onerror=e=>{if(utterance===u){utterance=null;narrationStatus.textContent="La voz no está disponible en este dispositivo. Los subtítulos siguen activos."}};
   synthesis.speak(u);
  }catch{narrationStatus.textContent="No se pudo iniciar la voz del dispositivo."}
 }
 settings.querySelector("[data-subtitles-3d]").onclick=()=>{
  const length=Math.max(1,Math.min(180,Number(controls.querySelector("[data-duration]").value)||6))/Number(controls.querySelector("[data-speed]").value);
  const timecode=s=>{let ms=Math.max(0,Math.round(s*1000));const h=Math.floor(ms/3600000);ms%=3600000;const m=Math.floor(ms/60000);ms%=60000;const sec=Math.floor(ms/1000);return [h,m,sec].map(v=>String(v).padStart(2,"0")).join(":")+","+String(ms%1000).padStart(3,"0")};
  const cues=presentation.cues.map(c=>({at:c.at,text:c.text}));
  if(presentation.title&&(!cues.length||cues[0].at>0))cues.unshift({at:0,text:presentation.title});
  const entries=cues.flatMap((c,i)=>{const end=cues[i+1]?.at??100;return c.text&&end>c.at?[{start:timecode(c.at*length/100),end:timecode(end*length/100),text:c.text.replace(/[\r\n]+/g," ")}]:[]});
  if(!entries.length){narrationStatus.textContent="Añade un título o textos con duración para exportar subtítulos.";return}
  const srt=entries.map((e,i)=>(i+1)+"\n"+e.start+" --> "+e.end+"\n"+e.text+"\n").join("\n");
  const url=URL.createObjectURL(new Blob([srt],{type:"text/plain;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="ludomundo-subtitulos.srt";a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 };

 function refreshPresentation(){
  pq("title").value=presentation.title;
  const list=pq("list");list.replaceChildren();
  for(const cue of presentation.cues){
   const row=document.createElement("div");row.className="studio-recent-item";
   const label=document.createElement("span");label.textContent=cue.at+" % · "+(cue.text||"(sin texto)")+(cue.blue===null?"":" · "+cue.blue+" – "+cue.red);
   const button=document.createElement("button");button.type="button";button.textContent="Eliminar momento";button.dataset.presentationRemove=String(cue.at);
   button.onclick=()=>{presentation.cues=presentation.cues.filter(c=>c!==cue);refreshPresentation();draw()};
   row.append(label,button);list.append(row);
  }
  overlayKey="";
 }
 pq("title").oninput=()=>{presentation.title=pq("title").value;draw()};
 pq("add").onclick=()=>{
  const at=pq("at").valueAsNumber,text=pq("text").value.trim(),blue=pq("blue").value===""?null:pq("blue").valueAsNumber,red=pq("red").value===""?null:pq("red").valueAsNumber;
  const draft={...presentation,cues:[...presentation.cues.filter(c=>c.at!==at),{at,text,blue,red}].sort((a,b)=>a.at-b.at)};
  if(!validPresentation(draft)){pq("status").textContent="Revisa el momento, las dos puntuaciones y el límite de 30 entradas.";return}
  presentation=draft;refreshPresentation();draw();pq("status").textContent="Momento guardado en la pizarra. Guarda la representación para conservarlo.";
 };
 function overlayState(){
  let text="",blue=null,red=null;
  for(const cue of presentation.cues){if(cue.at>progress*100+1e-7)break;text=cue.text;if(cue.blue!==null){blue=cue.blue;red=cue.red}}
  return {title:presentation.title,text,blue,red};
 }
 function drawOverlay(){
  if(!overlayCanvas)return;
  const state=overlayState(),w=renderer.domElement.width,h=renderer.domElement.height;
  const key=JSON.stringify([state,w,h]);if(key===overlayKey)return;overlayKey=key;
  if(overlayCanvas.width!==w||overlayCanvas.height!==h){overlayCanvas.width=w;overlayCanvas.height=h;overlayTexture.dispose();overlayTexture=new T.CanvasTexture(overlayCanvas);overlayTexture.colorSpace=T.SRGBColorSpace;overlayScene.children[0].material.map=overlayTexture;overlayScene.children[0].material.needsUpdate=true;}
  const ctx=overlayCanvas.getContext("2d"),scale=Math.min(w,h)/600,pad=16*scale;
  ctx.clearRect(0,0,w,h);
  const fit=(str,max,size)=>{ctx.font="600 "+size*scale+"px sans-serif";while(str.length>1&&ctx.measureText(str).width>max){str=str.slice(0,-2)+"…"}return str};
  const bar=(str,y,size,fill)=>{if(!str)return;const value=fit(str,w-pad*4,size);const height=(size+20)*scale,bw=Math.min(w-pad*2,ctx.measureText(value).width+pad*2);ctx.fillStyle=fill;ctx.fillRect((w-bw)/2,y,bw,height);ctx.fillStyle="#ffffff";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(value,w/2,y+height/2)};
  bar(state.title,pad,25,"rgba(12,33,48,.85)");
  if(state.blue!==null){
   const y=state.title?pad+52*scale:pad,sw=122*scale,sh=40*scale;
   ctx.fillStyle="#1866ba";ctx.fillRect(w/2-sw,y,sw,sh);ctx.fillStyle="#c63f50";ctx.fillRect(w/2,y,sw,sh);
   ctx.font="bold "+22*scale+"px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#fff";ctx.fillText("AZUL "+state.blue,w/2-sw/2,y+sh/2);ctx.fillText(state.red+" ROJO",w/2+sw/2,y+sh/2);
  }
  bar(state.text,h-pad-50*scale,22,"rgba(12,33,48,.88)");
  overlayTexture.needsUpdate=true;
 }
 function setupOverlay(){
  overlayCanvas=document.createElement("canvas");overlayTexture=new T.CanvasTexture(overlayCanvas);overlayTexture.colorSpace=T.SRGBColorSpace;
  overlayScene=new T.Scene();overlayCamera=new T.OrthographicCamera(-1,1,1,-1,.1,10);overlayCamera.position.z=2;
  overlayScene.add(new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({map:overlayTexture,transparent:true,depthWrite:false,depthTest:false,toneMapped:false})));
 }
 let directorPlan=null,interactionPairs=null;
 function refreshPlayers(){
  directorPlan=null;interactionPairs=null;
  const previous=followPlayer.value;followPlayer.replaceChildren(new Option('Primer alumno disponible',''));
  for(const p of objects.filter(p=>p.kind==='alumno'))followPlayer.add(new Option('Alumno '+p.id,String(p.id)));
  if([...followPlayer.options].some(o=>o.value===previous))followPlayer.value=previous;
 }
 const W=20,D=12,unit=W/800;
 const toWorld=p=>({x:(p.x-400)*unit,z:(p.y-240)*unit});
 function note(s){message.textContent=s;message.hidden=!s}
 function mat(color,roughness=.74){return new T.MeshStandardMaterial({color,roughness})}
 function mesh(parent,g,m,x=0,y=0,z=0){
  const n=new T.Mesh(g,m);n.position.set(x,y,z);n.castShadow=true;n.receiveShadow=true;parent.add(n);return n;
 }
 function box(parent,w,h,d,m,x=0,y=0,z=0){return mesh(parent,new T.BoxGeometry(w,h,d),m,x,y,z)}
 function ball(parent,r,m,x=0,y=0,z=0){return mesh(parent,new T.SphereGeometry(r,12,10),m,x,y,z)}
 function cylinder(parent,rt,rb,h,m,x=0,y=0,z=0){return mesh(parent,new T.CylinderGeometry(rt,rb,h,16),m,x,y,z)}
 function ring(parent,r,t,m,x=0,y=0,z=0){const n=mesh(parent,new T.TorusGeometry(r,t,8,32),m,x,y,z);n.rotation.x=-Math.PI/2;return n}
 function limb(parent,x,y,z,len,r,upper,lower,shoe){
  const pivot=new T.Group();pivot.position.set(x,y,z);parent.add(pivot);
  const a=len*.51,b=len-a;
  const rounded=(parent,length,radius,material,y)=>mesh(parent,new T.CapsuleGeometry(radius,Math.max(.001,length-2*radius),5,10),material,0,y,0);
  // A continuous upper arm with a short sports sleeve, rather than a
  // separate cylinder for the whole shirt-coloured upper limb.
  rounded(pivot,a,r*.91,shoe?upper:lower,-a/2);
  if(!shoe)rounded(pivot,a*.66,r*1.08,upper,-a*.24);
  cylinder(pivot,r*.94,r*.91,.018,upper,0,-a*(shoe?.72:.51),0);
  const joint=new T.Group();joint.position.y=-a;pivot.add(joint);
  ball(joint,r*.9,lower);
  rounded(joint,b,r*.78,lower,-b/2);
  const tip=new T.Group();tip.position.y=-b;joint.add(tip);
  if(shoe){
   const sock=cylinder(joint,r*.75,r*.79,.055,mat(0xf4f5f2),0,-b+.045,0);
   const foot=ball(tip,r*1.23,shoe,0,0,.045);foot.scale.set(.93,.65,1.75);
   const sole=ball(tip,r*1.2,mat(0x415065),0,-.035,.052);sole.scale.set(.97,.23,1.72);
   const accent=ball(tip,r*.7,upper,0,.025,.055);accent.scale.set(.95,.28,1.15);
  }else{
   const hand=ball(tip,r*1.03,lower,0,-.013,0);hand.scale.set(.82,1.08,.67);
   // Joined, softly rounded fingers, not a closed spherical fist.
   for(let f=0;f<4;f++){
    const digit=ball(tip,r*.24,lower,(f-1.5)*r*.36,-.040+(f===0||f===3?.005:0),.005);
    digit.scale.set(.90,1.70,.96);digit.rotation.z=(f-1.5)*.045;
   }
   const thumb=ball(tip,r*.42,lower,x<0?.035:-.035,-.005,.014);thumb.rotation.z=x<0?-.3:.3;
  }
  pivot.userData.joint=joint;pivot.userData.tip=tip;pivot.userData.length=len;pivot.userData.radius=r;
  return pivot;
 }
 function pupil(o,g){
  const skinColors=[0xf1ba89,0xc98d5d,0x985e3d,0xe6a57d,0x75472e],hairColors=[0x302018,0x181a1d,0x6a3b22,0x4e2d20];
  const i=Math.abs(Number(o.id)||0),skin=mat(skinColors[i%skinColors.length]),hair=mat(hairColors[i%hairColors.length]),shirt=mat(o.color),shorts=mat(0x26374d),shoe=mat(0xf3f5f7),eyes=mat(0x29212a);
  const body=new T.Group();g.add(body);
  // Rounded continuous shirt silhouette, tapered waist and longer childlike limbs.
  const profile=[[0,0],[.125,0],[.147,.025],[.157,.13],[.188,.235],[.183,.28],[.142,.315],[.078,.34],[0,.34]];
  const torso=mesh(body,new T.LatheGeometry(profile.map(([x,y])=>new T.Vector2(x,y)),28),shirt,0,.54,0);torso.scale.z=.72;
  const waist=ball(body,.158,shorts,0,.535,0);waist.scale.set(1.03,.40,.81);
  const hem=mesh(body,new T.CylinderGeometry(.137,.139,.024,24),shirt,0,.555,0);hem.scale.z=.72;
  // Jersey number is stable across replays and independent of the selected camera.
  const jersey=document.createElement('canvas');jersey.width=128;jersey.height=128;
  const ctx=jersey.getContext('2d');ctx.fillStyle='#fff';ctx.font='bold 80px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(String(i%100),64,65);
  const numberMap=new T.CanvasTexture(jersey);numberMap.colorSpace=T.SRGBColorSpace;
  for(const z of [-.141,.141]){
   const label=mesh(body,new T.PlaneGeometry(.22,.22),new T.MeshBasicMaterial({map:numberMap,transparent:true,depthWrite:false}),0,.72,z);
   label.rotation.y=z<0?Math.PI:0;label.castShadow=false;label.receiveShadow=false;
  }
  cylinder(body,.068,.078,.115,skin,0,.895,0);
  const head=new T.Group();head.position.y=1.095;head.scale.setScalar(.87);body.add(head);
  // One continuous face surface instead of overlapping spheres for the jaw.
  // Lower half tapers toward the chin; subtle cheeks broaden the mid-face.
  const faceGeometry=new T.SphereGeometry(.245,32,24),fp=faceGeometry.getAttribute("position");
  const width=.94+(i%3-1)*.025;
  for(let n=0;n<fp.count;n++){
   const x=fp.getX(n),y=fp.getY(n),z=fp.getZ(n),v=y/.245;
   const taper=v<-.25?1-.19*Math.pow((-v-.25)/.75,1.3):1;
   const cheek=Math.exp(-Math.pow((v+.22)/.28,2))*.035;
   fp.setXYZ(n,x*width*taper*(1+cheek),y*1.06,z*(.94+(v<0?.035:0)));
  }
  fp.needsUpdate=true;faceGeometry.computeVertexNormals();
  mesh(head,faceGeometry,skin);
  const cap=mesh(head,new T.SphereGeometry(.251,24,16,0,Math.PI*2,0,Math.PI*.56),hair,0,.016,-.016);
  cap.scale.set(.99,1,.98);
  const back=ball(head,.22,hair,0,.025,-.09);back.scale.set(.98,1,.72);
  const style=i%6;
  if(style===0){for(let j=0;j<4;j++){const tuft=ball(head,.088,hair,-.135+j*.084,.157,.142);tuft.scale.set(1,.76,1.06)}}
  if(style===1){for(let k=0;k<7;k++){const a=k*Math.PI*2/7;ball(head,.092,hair,Math.cos(a)*.15,.202,Math.sin(a)*.15)}}
  if(style===2){const tail=ball(head,.105,hair,0,.02,-.27);tail.scale.set(.8,1.45,.8);ball(head,.049,shirt,0,.095,-.24)}
  if(style===3){for(let j=0;j<3;j++){const lock=ball(head,.085,hair,-.14+j*.08,.14,.172);lock.rotation.z=.45;lock.scale.set(.8,1.2,.7)}}
  if(style===4){for(const sign of [-1,1]){const lock=ball(head,.096,hair,sign*.169,.055,-.121);lock.scale.set(.9,1.6,.8);lock.rotation.z=sign*.12}for(let j=0;j<4;j++){const curl=ball(head,.085,hair,-.126+j*.084,.20,.09);curl.scale.set(1,.9,1.1)}}
  if(style===5){for(let j=0;j<5;j++){const lock=ball(head,.081,hair,-.145+j*.069,.17,.142);lock.scale.set(.95,.74,1.1);lock.rotation.z=-.42}}
  const whites=mat(0xfffaf3),iris=mat(i%3===0?0x493423:0x39464d),mouthMat=mat(0x7b4238);
  const earInner=mat(new T.Color(skin.color).lerp(new T.Color(0xb45d54),.24));
  const eyeGroups=[],gazeGroups=[],brows=[];
  for(const sign of [-1,1]){
   const x=sign*.085;
   const eye=new T.Group();eye.position.set(x,.019,.212);head.add(eye);eyeGroups.push(eye);
   const sclera=ball(eye,.038,whites);sclera.scale.set(1,.72,.42);
   const gaze=new T.Group();eye.add(gaze);gazeGroups.push(gaze);
   ball(gaze,.020,iris,0,0,.014);ball(gaze,.011,eyes,0,0,.029);ball(gaze,.005,whites,-.006,.007,.038);
   const brow=new T.Group();brow.position.set(x,.073,.207);head.add(brow);brows.push(brow);
   const browMesh=ball(brow,.034,hair);browMesh.scale.set(1.25,.25,.35);brow.rotation.z=sign*.1;
   const ear=ball(head,.043,skin,sign*.218,-.02,0);ear.scale.set(.72,1.22,.81);
   const inner=ball(head,.024,earInner,sign*.234,-.02,.022);inner.scale.set(.43,1.2,.65);
  }
  const nose=ball(head,.032,skin,0,-.031,.226);nose.scale.set(.77,.85,1.12);
  const smileCurve=new T.QuadraticBezierCurve3(new T.Vector3(-.052,-.079,.209),new T.Vector3(0,-.113,.231),new T.Vector3(.052,-.079,.209));
  const mouth=new T.Group();mouth.position.set(0,-.087,.216);head.add(mouth);
  const smile=mesh(mouth,new T.TubeGeometry(smileCurve,12,.006,5,false).translate(0,.087,-.216),mouthMat);
  // These two animated shapes must never be merged by rigid mesh batching.
  const mouthMotion=new T.Group();mouth.add(mouthMotion);
  const breathingMouth=ball(mouthMotion,.025,mouthMat,0,-.005,.002);breathingMouth.scale.set(1.16,.45,.22);breathingMouth.visible=false;
  const legs=[limb(body,-.092,.54,0,.48,.073,shorts,skin,shoe),limb(body,.092,.54,0,.48,.073,shorts,skin,shoe)];
  const arms=[limb(body,-.198,.81,0,.36,.050,shirt,skin),limb(body,.198,.81,0,.36,.050,shirt,skin)];
  for(let j=0;j<2;j++){const shoulder=ball(body,.074,shirt,j===0?-.176:.176,.80,0);shoulder.scale.set(1,1.05,.94);arms[j].rotation.z=j===0?-.12:.12}
  const collar=ring(body,.081,.012,mat(0xecefe6),0,.875,0);collar.scale.y=.82;
  for(const leg of legs){const seam=ring(leg,.062,.007,mat(0x3d5065),0,-.16,0);seam.scale.z=.82;}
  return {body,legs,arms,head,eyeGroups,gazeGroups,brows,smile,breathingMouth};
 }
 // Batch opaque rigid parts within each local joint. Do not merge across
 // articulated groups or textured jersey labels. Vertex colours preserve the
 // skin, fabric and shoe colours without a separate draw call per detail.
 function batchRigidParts(root){
  const groups=[],oldMaterials=new Set(),mergedMaterial=new T.MeshStandardMaterial({color:0xffffff,roughness:.74,vertexColors:true});
  root.traverse(n=>{if(n.isGroup)groups.push(n)});
  let before=0,after=0;
  for(const parent of groups){
   const parts=parent.children.filter(n=>n.isMesh&&n.material.isMeshStandardMaterial&&!n.material.map&&!n.material.transparent&&n.material.roughness===.74&&n.castShadow&&n.receiveShadow&&n.geometry.getAttribute("normal"));
   if(parts.length<2)continue;
   const positions=[],normals=[],colors=[],indices=[],v=new T.Vector3(),normalMatrix=new T.Matrix3();
   let offset=0;
   for(const part of parts){
    part.updateMatrix();normalMatrix.getNormalMatrix(part.matrix);
    const geometry=part.geometry,p=geometry.getAttribute("position"),n=geometry.getAttribute("normal"),color=part.material.color;
    for(let i=0;i<p.count;i++){
     v.fromBufferAttribute(p,i).applyMatrix4(part.matrix);positions.push(v.x,v.y,v.z);
     v.fromBufferAttribute(n,i).applyMatrix3(normalMatrix).normalize();normals.push(v.x,v.y,v.z);
     colors.push(color.r,color.g,color.b);
    }
    const idx=geometry.getIndex();
    if(idx){for(let i=0;i<idx.count;i++)indices.push(offset+idx.getX(i))}
    else for(let i=0;i<p.count;i++)indices.push(offset+i);
    offset+=p.count;
   }
   const geometry=new T.BufferGeometry();
   geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
   geometry.setAttribute("normal",new T.Float32BufferAttribute(normals,3));
   geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
   geometry.setIndex(indices);geometry.computeBoundingSphere();
   mesh(parent,geometry,mergedMaterial);
   for(const part of parts){parent.remove(part);part.geometry.dispose();oldMaterials.add(part.material)}
   before+=parts.length;after++;
  }
  const inUse=new Set();root.traverse(n=>{if(n.isMesh)inUse.add(n.material)});
  for(const material of oldMaterials)if(!inUse.has(material))material.dispose();
  if(!after)mergedMaterial.dispose();
  return {before,after};
 }
 function model(o){
  const catalogMaterial=LudoCatalog.material(o.kind),props=o.props||{};
  if(o.kind==='alumno'&&realistic&&window.StudioRealistic){
   try{
    const avatar=window.StudioRealistic.create(realistic,o);
    // El GLB comparte una textura. Recolorear solo el tejido azul, sin
    // alterar el material original de los demás juegos.
    avatar.g.traverse(mesh=>{
     if(!mesh.isSkinnedMesh||!mesh.material?.map)return;
     const shirt=mesh.material.clone();
     shirt.customProgramCacheKey=()=>'studio-shirt-1';
     shirt.onBeforeCompile=shader=>{
      shader.uniforms.laneTint={value:new T.Color(o.color)};
      shader.fragmentShader='uniform vec3 laneTint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
       #include <map_fragment>
       float fabric = smoothstep(0.008,0.055,diffuseColor.b-max(diffuseColor.r,diffuseColor.g));
       diffuseColor.rgb=mix(diffuseColor.rgb,laneTint*clamp(diffuseColor.b*3.0,0.38,1.2),fabric);`);
     };
     mesh.material=shirt;mesh.userData.studioShirt=shirt;
    });
    scene.add(avatar.g);
     return {g:avatar.g,pose:avatar.pose,spin:null,ring:null,batch:{before:1,after:1},key:o.kind+'|'+o.color+'|'+JSON.stringify(props),real:true,avatar};
   }catch(e){console.warn('No se pudo crear el alumno realista; se usa la figura estilizada.',e)}
  }
  const root=new T.Group(),g=new T.Group();root.add(g);
  const m=mat(o.color),white=mat(0xf4f3e7),dark=mat(0x36434a);
  if(props.soft)m.roughness=.96;
  let pose=null,spin=null,hoopRing=null;
  switch(o.kind){
   case 'alumno':pose=pupil(o,g);break;
   case 'balon':spin=new T.Group();spin.position.y=.12;g.add(spin);ball(spin,.115,m);for(let i=0;i<3;i++){const n=ring(spin,.114,.007,dark);n.rotation.set(i*Math.PI/3,0,i*Math.PI/3)}break;
   case 'aro':hoopRing=ring(g,.45,.02,m,0,.05,0);break;
   case 'cono':box(g,.62,.055,.62,m,0,.028,0);cylinder(g,.065,.25,.48,m,0,.27,0);cylinder(g,.11,.15,.07,white,0,.34,0);cylinder(g,.18,.22,.07,white,0,.17,0);break;
   case 'chino':cylinder(g,.13,.32,.11,m,0,.065,0);ring(g,.12,.02,white,0,.13,0);break;
   case 'pica':{const n=cylinder(g,.035,.035,.95,m,0,.045,0);n.rotation.z=Math.PI/2;break}
   case 'panuelo':{const a=box(g,.30,.022,.20,m,0,.04,0);a.rotation.set(.18,.35,.06);const b=box(g,.24,.02,.20,m,.04,.025,.05);b.rotation.set(-.14,-.40,-.08);ball(g,.045,m,-.06,.055,-.04);break}
   case 'peto':{box(g,.34,.04,.30,m,0,.025,0);box(g,.08,.042,.12,dark,-.10,.028,-.12);box(g,.08,.042,.12,dark,.10,.028,-.12);box(g,.11,.045,.11,white,0,.028,-.12);break}
   case 'cuerda':{const pts=[];for(let i=0;i<=24;i++)pts.push(new T.Vector3((i-12)*.047,.042,Math.sin(i/24*Math.PI*2)*.13));mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts),24,.025,6,false),m);break}
   // Banco sueco real: ~3 m de largo, 35 cm de ancho, tablero a 35 cm del suelo.
   case 'banco':{box(g,2.95,.09,.35,m,0,.305,0);for(const x of [-1.2,1.2])box(g,.09,.26,.30,dark,x,.13,0);for(const x of [-.9,0,.9])box(g,.07,.05,.32,dark,x,.02,0);break}
   case 'colchoneta':box(g,1,.08,.65,m,0,.05,0);break;
   case 'raqueta':{const n=ring(g,.22,.028,m,0,.045,-.18);n.scale.x=.8;box(g,.06,.05,.38,m,0,.045,.18);for(let j=-2;j<=2;j++){box(g,.008,.01,.32,white,j*.06,.046,-.18);box(g,.29,.01,.008,white,0,.046,-.18+j*.06)}break}
   case 'porteria':{const width=1.5,h=.85;for(const x of [-width/2,width/2])box(g,.055,h,.055,m,x,h/2,0);box(g,width,.055,.055,m,0,h,0);for(let i=0;i<=10;i++)box(g,.012,h,.012,white,-width/2+i*width/10,h/2,-.33);for(let i=0;i<=6;i++)box(g,width,.012,.012,white,0,i*h/6,-.33);for(const x of [-width/2,width/2])box(g,.045,.045,.36,m,x,.025,-.18);break}
   case 'churro':{const n=cylinder(g,.075,.075,.90,m,0,.45,0);n.rotation.z=Math.PI/2;break}
   case 'espaldera':{for(const x of [-.46,.46])box(g,.07,2.2,.10,m,x,1.1,0);for(let i=0;i<=10;i++)box(g,1.0,.055,.07,m,0,.18+i*.20,0);for(const x of [-.42,.42])box(g,.08,.10,.36,dark,x,.05,0);break}
   case 'barra':{for(const x of [-.55,.55])box(g,.06,.28,.06,dark,x,.14,0);const n=cylinder(g,.035,.035,1.2,m,0,.86,0);n.rotation.z=Math.PI/2;break}
   case 'trampolin':{ring(g,.48,.055,m,0,.16,0);box(g,.78,.05,.78,dark,0,.12,0);for(const x of [-.36,.36])for(const z of [-.36,.36])box(g,.055,.16,.055,dark,x,.08,z);break}
   case 'goma':{const n=ring(g,.25,.025,m,0,.26,0);n.scale.set(1.5,.7,1);break}
   case 'zanco':{for(const x of [-.12,.12]){cylinder(g,.038,.045,.68,m,x,.34,0);box(g,.12,.045,.16,dark,x,.69,.03)}break}
   case 'esqui':{for(const x of [-.13,.13]){const n=box(g,.11,.035,1.05,m,x,.045,0);n.rotation.y=.02*x;box(g,.05,.07,.10,dark,x,.075,.12)}break}
   case 'valla':{for(const x of [-.37,.37]){box(g,.07,.16,.34,m,x,.08,0);box(g,.055,.42,.055,m,x,.42,0)}box(g,.80,.10,.06,m,0,.55,0);break}
   case 'base':{cylinder(g,.20,.24,.10,m,0,.05,0);cylinder(g,.07,.07,.10,dark,0,.13,0);break}
   case 'ladrillo':{box(g,.20,.10,.10,m,0,.05,0);break}
   case 'escalera':{for(let i=0;i<6;i++)box(g,.05,.025,.34,m,-.45+i*.18,.03,0);for(const z of [-.16,.16])box(g,1.05,.025,.03,m,0,.02,z);break}
   case 'red':{for(const x of [-.76,.76])box(g,.055,1.02,.055,m,x,.51,0);box(g,1.55,.055,.055,m,0,1.02,0);for(let i=1;i<7;i++)box(g,.015,.95,.015,white,-.76+i*.2,.51,0);for(let i=1;i<5;i++)box(g,1.52,.015,.015,white,0,i*.2,0);break}
   case 'canasta':{cylinder(g,.07,.09,.20,dark,0,.10,0);box(g,.06,1.40,.06,dark,0,.72,0);const n=ring(g,.20,.025,m,0,1.30,.22);n.rotation.x=0;box(g,.48,.34,.045,m,0,1.26,.03);for(let i=0;i<6;i++)box(g,.012,.20,.012,white,-.18+i*.072,1.18,.22);break}
   case 'poste':{cylinder(g,.045,.055,1.55,m,0,.775,0);cylinder(g,.11,.12,.06,dark,0,.03,0);break}
   case 'diana':{const n=cylinder(g,.30,.30,.035,white,0,.32,0);n.rotation.x=Math.PI/2;const r=cylinder(g,.20,.20,.037,m,0,.32,-.002);r.rotation.x=Math.PI/2;const c=cylinder(g,.08,.08,.039,white,0,.32,-.004);c.rotation.x=Math.PI/2;box(g,.04,.32,.04,dark,0,.16,0);break}
   case 'paracaidas':{const n=ring(g,.72,.035,m,0,.22,0);n.scale.set(1,.25,1);cylinder(g,.06,.60,.18,m,0,.10,0);for(let i=0;i<8;i++){const a=i*Math.PI/4;box(g,.012,.32,.012,white,Math.cos(a)*.42,.15,Math.sin(a)*.42)}break}
   case 'saco':{const n=cylinder(g,.17,.21,.60,m,0,.30,0);n.scale.z=.72;ball(g,.10,m,0,.62,0);ring(g,.12,.015,dark,0,.55,0);break}
   case 'globo':{ball(g,.20,m,0,.58,0);const n=cylinder(g,.012,.012,.40,white,0,.20,0);break}
   case 'saquito':{const n=ball(g,.12,m,0,.08,0);n.scale.set(1.1,.65,1);break}
   case 'plataforma':{box(g,.66,.09,.42,m,0,.17,0);for(const x of [-.22,.22])for(const z of [-.15,.15]){const w=cylinder(g,.08,.08,.06,dark,x,.08,z);w.rotation.x=Math.PI/2}box(g,.06,.28,.06,dark,0,.34,-.12);box(g,.30,.04,.04,dark,0,.48,-.12);break}
   case 'disco_equilibrio':{cylinder(g,.19,.22,.09,m,0,.08,0);const n=ball(g,.20,dark,0,.03,0);n.scale.y=.28;break}
   case 'frisbee':{const f=cylinder(g,.135,.125,.030,m,0,.018,0);f.scale.z=.92;ring(g,.128,.008,white,0,.033,0);break}
   case 'pelota_gigante':{ball(g,.375,m,0,.375,0);ring(g,.374,.010,dark,0,.375,0);break}
   case 'balon_baloncesto':{const b=new T.Group();b.position.y=.12;g.add(b);ball(b,.12,m);for(let i=0;i<3;i++){const n=ring(b,.119,.006,dark);n.rotation.set(i*Math.PI/3,0,i*Math.PI/3)}break}
   case 'balon_futbol':{const b=new T.Group();b.position.y=.11;g.add(b);ball(b,.11,m);for(let i=0;i<5;i++){const n=ring(b,.109,.006,dark);n.rotation.set(0,i*2*Math.PI/5,Math.PI/3)}break}
   case 'balon_voleibol':{const b=new T.Group();b.position.y=.105;g.add(b);ball(b,.105,m);for(let i=0;i<3;i++){const n=ring(b,.104,.006,dark);n.rotation.set(i*Math.PI/3+.3,0,i*Math.PI/3)}break}
   case 'balon_balonmano':{const b=new T.Group();b.position.y=.095;g.add(b);ball(b,.095,m);for(let i=0;i<2;i++){const n=ring(b,.094,.005,dark);n.rotation.set(i*Math.PI/2,0,i*Math.PI/2)}break}
   case 'pelota_foam':{const n=ball(g,.05,m,0,.05,0);n.material.roughness=.97;break}
   case 'pelota_tenis':{const n=ball(g,.0335,m,0,.0335,0);ring(g,.033,.003,white,0,.034,0);break}
   case 'colchoneta_grande':{box(g,1.9,.11,.95,m,0,.06,0);box(g,1.86,.012,.90,white,0,.12,0);for(const x of [-.9,.9])box(g,.14,.10,.92,dark,x,.05,0);break}
   case 'colchoneta_pequena':{box(g,.95,.05,.48,m,0,.025,0);box(g,.9,.010,.44,white,0,.05,0);break}
   case 'cuerda_grande':{const pts=[];for(let i=0;i<=36;i++)pts.push(new T.Vector3((i-18)*.13,.04,Math.sin(i/36*Math.PI*2)*.16));mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts),36,.018,6,false),m);break}
   case 'cuerda_pequena':{const pts=[];for(let i=0;i<=16;i++)pts.push(new T.Vector3((i-8)*.09,.04,Math.sin(i/16*Math.PI*2)*.10));mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(pts),16,.015,6,false),m);break}
   case 'raqueta_tenis':{const n=ring(g,.13,.02,m,0,.05,-.10);n.scale.x=.85;box(g,.05,.05,.34,m,0,.05,.20);for(let j=-2;j<=2;j++){box(g,.007,.01,.24,white,j*.05,.052,-.10);box(g,.24,.01,.007,white,0,.052,-.10+j*.05)}break}
   case 'raqueta_badminton':{const n=ring(g,.10,.014,m,0,.04,-.06);n.scale.x=.78;box(g,.035,.035,.26,m,0,.04,.16);for(let j=-2;j<=2;j++){box(g,.005,.01,.19,white,j*.04,.042,-.06);box(g,.19,.008,.005,white,0,.042,-.06+j*.045)}break}
   case 'pala':{const n=cylinder(g,.115,.115,.030,m,0,.075,0);n.rotation.x=Math.PI/2;box(g,.05,.05,.16,m,0,.012,.15);ring(g,.114,.006,white,0,.075,0);break}
   case 'aro_grande':hoopRing=ring(g,.475,.025,m,0,.05,0);break;
   case 'aro_pequeno':hoopRing=ring(g,.25,.015,m,0,.04,0);break;
   case 'indiaca':{cylinder(g,.07,.10,.045,dark,0,.025,0);cylinder(g,.045,.005,.16,m,0,.11,0);for(let i=0;i<4;i++){const a=i*Math.PI/2;const f=box(g,.09,.16,.004,white,Math.cos(a)*.05,.22,Math.sin(a)*.05);f.rotation.y=a}break}
   case 'zueco':{box(g,.34,.07,.11,m,0,.045,0);box(g,.30,.02,.08,white,0,.085,0);for(const x of [-.13,.13])box(g,.04,.02,.09,dark,x,.012,0);break}
   default:box(g,.40,.40,.40,m,0,.20,0);
  }
  const dims=catalogMaterial?.dimensions||{width:1,height:1,depth:1};
  const sx=(props.width??dims.width)/(dims.width||1),sy=(props.height??dims.height)/(dims.height||1),sz=(props.depth??dims.depth)/(dims.depth||1);
  if(Math.abs(sx-1)+Math.abs(sy-1)+Math.abs(sz-1)>1e-6)g.scale.set(sx,sy,sz);
  const batch=batchRigidParts(root);
  scene.add(root);
  return {g:root,pose,spin,ring:hoopRing,batch,key:o.kind+'|'+o.color+'|'+JSON.stringify(props)};
 }
 function disposeModel(model){model.roleTag?.remove();if(model.real){model.g.traverse(n=>n.userData.studioShirt?.dispose());scene.remove(model.g);return}const materials=new Set(),textures=new Set();model.g.traverse(n=>{if(n.isMesh){n.geometry.dispose();materials.add(n.material);if(n.material.map)textures.add(n.material.map)}});textures.forEach(t=>t.dispose());materials.forEach(m=>m.dispose());scene.remove(model.g)}
 // Local, procedural venues: no external assets, downloads or paid API calls.
 function floorTexture(){
  const canvas=document.createElement("canvas");canvas.width=1024;canvas.height=640;
  const ctx=canvas.getContext("2d");let seed=23;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
  ctx.fillStyle="#c99359";ctx.fillRect(0,0,1024,640);
  for(let row=0;row<32;row++){
   const shift=(row%3)*51;
   for(let x=-shift;x<1024;x+=153){
    const light=56+rand()*12;ctx.fillStyle="hsl("+(28+rand()*7)+", 46%, "+light+"%)";
    ctx.fillRect(x,row*20,153,20);
    ctx.strokeStyle="rgba(79,48,29,.13)";ctx.strokeRect(x+.5,row*20+.5,152,19);
    for(let i=0;i<5;i++){
     const y=row*20+2+rand()*16;ctx.fillStyle="rgba(91,55,25,.05)";
     ctx.fillRect(x+rand()*60,y,25+rand()*65,.65);
    }
   }
  }
  const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());return tex;
 }
 function makeContactShadows(){
  const cv=document.createElement("canvas");cv.width=cv.height=64;
  const ctx=cv.getContext("2d"),grad=ctx.createRadialGradient(32,32,1,32,32,32);
  grad.addColorStop(0,"rgba(35,26,20,.45)");grad.addColorStop(.45,"rgba(35,26,20,.25)");grad.addColorStop(1,"rgba(35,26,20,0)");
  ctx.fillStyle=grad;ctx.fillRect(0,0,64,64);
  const texture=new T.CanvasTexture(cv);texture.colorSpace=T.SRGBColorSpace;
  const geometry=new T.PlaneGeometry(1,1);geometry.rotateX(-Math.PI/2);
  contactShadows=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false}),500);
  contactShadows.count=0;contactShadows.frustumCulled=false;contactShadows.instanceMatrix.setUsage(T.DynamicDrawUsage);
  contactShadows.renderOrder=1;scene.add(contactShadows);shadowDummy=new T.Object3D();
 }
 function updateContactShadows(){
  if(!contactShadows)return;
  let i=0;
  for(const m of models.values())if(m.pose){
   const s=m.g.scale.x,spread=1+Math.min(.6,m.footHeight||0)*.35;
   shadowDummy.position.set(m.g.position.x,.019,m.g.position.z);
   shadowDummy.rotation.y=m.g.rotation.y;shadowDummy.scale.set(.65*s*spread,1,.48*s*spread);
   shadowDummy.updateMatrix();contactShadows.setMatrixAt(i++,shadowDummy.matrix);
  }
  contactShadows.count=i;contactShadows.instanceMatrix.needsUpdate=true;
  panel.dataset.contactShadows=String(i);
  // Peto de equipo: cuántos alumnos llevan su chaleco de color.
  if(panel.dataset.inspectPositions==="1")panel.dataset.teamBibs=String([...models.values()].filter(m=>m.g.userData.bib).length);
 }
 function court(){
  worldGround=box(scene,80,.12,80,mat(0x498c96),0,-.17,0);
  courtApron=box(scene,23,.06,15,mat(0x708e98),0,-.09,0);
  courtFloor=box(scene,W,.14,D,mat(0x428d98),0,-.08,0);
  const line=mat(0xecefe6),yellow=mat(0xe8c66c);
  function stripe(x,z,w,d,m=line){const n=box(scene,w,.008,d,m,x,-.012,z);n.castShadow=false}
  for(const x of [-9.5,9.5])stripe(x,0,.055,11);
  for(const z of [-5.5,5.5])stripe(0,z,19,.055);
  stripe(0,0,.055,11);
  const center=ring(scene,1.63,.023,line,0,-.006,0);center.castShadow=false;
  for(const x of [-7.8,7.8]){stripe(x,0,.045,5.6,yellow);stripe(x<0?-8.65:8.65,-2.8,1.7,.045,yellow);stripe(x<0?-8.65:8.65,2.8,1.7,.045,yellow)}
  skyLight=new T.HemisphereLight(0xfff8ec,0x536e80,1.55);scene.add(skyLight);
  keyLight=new T.DirectionalLight(0xfff1dc,2.5);keyLight.position.set(-8,15,7);
  keyLight.castShadow=true;keyLight.shadow.mapSize.set(1024,1024);
  Object.assign(keyLight.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.5,far:45});
  keyLight.shadow.normalBias=.018;keyLight.shadow.bias=-.0002;scene.add(keyLight);
  fillLight=new T.DirectionalLight(0xdce9ff,.65);fillLight.position.set(6,7,-10);scene.add(fillLight);
  makeContactShadows();setVenue();
 }
 function setVenue(){
  if(!scene||!courtFloor)return;
  if(venue){
   const materials=new Set();
   venue.traverse(n=>{if(n.isMesh){n.geometry.dispose();materials.add(n.material)}});
   materials.forEach(m=>m.dispose());scene.remove(venue);
  }
  const mode=venueChoice.value;
  venue=new T.Group();scene.add(venue);
  const old=courtFloor.material;old.map?.dispose();old.dispose();
  const gym=mode==="gym",outdoor=mode==="outdoor";
  courtFloor.material=gym?new T.MeshStandardMaterial({map:floorTexture(),color:0xffffff,roughness:.67}):mat(outdoor?0x4c8381:0x428d98);
  courtApron.material.color.set(gym?0x426576:outdoor?0xc38c69:0x498c96);
  worldGround.material.color.set(gym?0xb7b9b8:outdoor?0x879a71:0x498c96);
  scene.background=new T.Color(gym?0xc5d2d7:outdoor?0xb9dced:0x4c8790);
  skyLight.color.set(gym?0xfaf2e4:0xd9edff);skyLight.groundColor.set(gym?0x8c7c69:0x6a795d);
  skyLight.intensity=gym?1.65:1.75;keyLight.intensity=gym?2.05:2.55;fillLight.intensity=gym?.65:.40;
  if(mode!=="simple"){
   for(let side=0;side<4;side++){
    const wall=new T.Group();wall.userData.side=side;venue.add(wall);
    const long=side<2,length=long?23:15;
    wall.position.set(long?0:side===2?-11.6:11.6,0,long?side===0?-7.6:7.6:0);
    if(!long)wall.rotation.y=Math.PI/2;
    const piece=(w,h,d,col,x,y,z=0)=>box(wall,w,h,d,mat(col),x,y,z);
    if(gym){
     piece(length,1.0,.22,0x42667a,0,.5);piece(length,2.25,.18,0xe3e6e2,0,2.125);
     piece(length,.08,.28,0x7299a5,0,1.04);piece(length,.12,.28,0x8d9ba4,0,3.28);
     for(let x=-length/2+1.5;x<length/2-2;x+=3){
      piece(.10,3.3,.28,0xb7c4c7,x,1.65);
      const face=side===0||side===3?1:-1;
      piece(1.85,.85,.045,0x9ebdce,x+1.38,2.43,.13*face);
      piece(.055,.90,.065,0xeaf0ee,x+1.38,2.43,.17*face);
     }
    }else{
     piece(length,.12,.1,0x526d61,0,.15);piece(length,.08,.08,0x658476,0,1.10);
     for(let x=-length/2+.1;x<length/2;x+=.85)piece(.035,1.1,.035,0x729286,x,.60);
     for(let x=-length/2+.1;x<length/2;x+=3.4)piece(.10,1.28,.10,0x496a5f,x,.65);
    }
    batchRigidParts(wall);wall.traverse(n=>{if(n.isMesh)n.castShadow=false});
   }
  }
  panel.dataset.venue=mode;
 }
 function updateVenueVisibility(){
  if(!venue||!camera)return;
  for(const wall of venue.children){
   const s=wall.userData.side,p=camera.position;
   wall.visible=s===0?p.z>=0:s===1?p.z<0:s===2?p.x>=0:p.x<0;
  }
 }
 function resize(){
  if(!renderer||!active)return;
  const w=Math.max(1,panel.clientWidth),h=Math.max(1,panel.clientHeight),aspect=w/h;
  renderer.setSize(w,h,false);
  updateCamera();draw();
 }
 // A deterministic shot list derived from the existing choreography. It
 // never writes to the scene and needs no additional AI request.
 // For stationary imitation exercises, detect actual reciprocal orientations.
 // Only use the paired director when the whole scene is a material-free pair
 // exercise. This avoids inferring relationships in unrelated team games.
 function stationaryPairs(pupils){
  const fixed=pupils.filter(o=>!o.path.some(p=>Math.hypot(p.x-o.x,p.y-o.y)>.01)&&Number.isFinite(o.angle));
  const nearest=new Map();
  for(const a of fixed){
   const heading=-(a.angle||0)*Math.PI/180;
   const options=fixed.filter(b=>b!==a).map(b=>{
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),yaw=Math.atan2(dx,dy);
    return {b,d,faces:Math.cos(yaw-heading)>.88&&Math.cos(yaw+Math.PI+(b.angle||0)*Math.PI/180)>.88};
   }).filter(v=>v.faces&&v.d>=25&&v.d<=150).sort((a,b)=>a.d-b.d||a.b.id-b.b.id);
   if(options.length)nearest.set(a.id,options[0].b.id);
  }
  return [...nearest].filter(([a,b])=>a<b&&nearest.get(b)===a).map(([a,b])=>[a,b]);
 }
 function planShots(seconds){
  if(seconds<9)return [{start:0,end:1,mode:"wide",ids:[]}];
  const bookend=Math.min(3,seconds*.2)/seconds;
  const count=Math.max(1,Math.round((1-2*bookend)*seconds/4));
  const result=[{start:0,end:bookend,mode:"wide",ids:[]}];
  const overlap=(a,b,start,end)=>a<end&&b>start;
  const pupils=objects.filter(o=>o.kind==="alumno");
  const pairs=objects.length===pupils.length?stationaryPairs(pupils):[];
  const allPaired=pairs.length>0&&pairs.length*2===pupils.length;
  const validIds=new Set(objects.map(o=>o.id));
  for(let i=0;i<count;i++){
   const start=bookend+(1-2*bookend)*i/count,end=bookend+(1-2*bookend)*(i+1)/count;
   const actors=new Set(),props=new Set(),linked=new Set(),detail=new Set(),moving=new Set();
   for(const p of pupils){
    if(p.path.some(q=>Math.hypot(q.x-p.x,q.y-p.y)>.01)&&overlap((p.start??0)/100,(p.end??100)/100,start,end)){actors.add(p.id);moving.add(p.id)}
    for(const cue of p.motionCues||[])if(cue.action!=="idle"&&overlap(cue.from/100,cue.to/100,start,end)){
     actors.add(p.id);if(!["walk","run"].includes(cue.action))detail.add(p.id);
    }
   }
   for(const o of objects){
    const l=o.passLink||o.shotLink;
    if(l&&overlap((o.start??0)/100,(o.end??100)/100,start,end)){
     actors.add(l.from);linked.add(l.from);props.add(o.id);
     if(o.passLink){actors.add(l.to);linked.add(l.to)}else props.add(l.goal);
    }
    for(const cue of o.carryCues||[])if(overlap(cue.from/100,cue.to/100,start,end)){
     actors.add(cue.player);props.add(o.id);
    }
    // A material moving independently is also part of the explanation.
    if(o.kind!=="alumno"&&o.path.length&&!l&&overlap((o.start??0)/100,(o.end??100)/100,start,end))props.add(o.id);
   }
   const ids=[...new Set([...actors,...props])].filter(id=>validIds.has(id));
   let mode="wide";
   if(actors.size>0&&actors.size<=3&&ids.length<=7){
    mode=actors.size>1||linked.size||props.size>1?"group":moving.size?"follow":detail.size?"close":"group";
   }
   // En una actividad colectiva, seguir a quienes manipulan el material
   // aunque toda la clase avance. Conservar pases y tiros completos.
   if(mode==="wide"&&!linked.size&&actors.size>3){
    const focus=new Set(),handlers=new Set();
    for(const o of objects)for(const c of o.carryCues||[]){
     if(!validIds.has(c.player)||!overlap(c.from/100,c.to/100,start,end))continue;
     focus.add(o.id);focus.add(c.player);handlers.add(c.player);
    }
    if(handlers.size&&handlers.size<=3&&focus.size<=7){
     result.push({start,end,mode:handlers.size===1?"follow":"group",ids:[...focus]});continue;
    }
   }
   if(allPaired&&!props.size){
    const activePairs=pairs.filter(pair=>pair.every(id=>detail.has(id)));
    if(activePairs.length){result.push({start,end,mode:"close",ids:activePairs[i%activePairs.length]});continue}
   }
   result.push({start,end,mode,ids:mode==="wide"?[]:ids});
  }
  result.push({start:1-bookend,end:1,mode:"wide",ids:[]});
  return result;
 }
 function directorShot(){
  const seconds=Math.max(1,Math.min(180,Number(controls.querySelector("[data-duration]").value)||6));
  if(!directorPlan||directorPlan.seconds!==seconds)directorPlan={seconds,shots:planShots(seconds)};
  const shot=directorPlan.shots.find(s=>progress>=s.start&&progress<s.end)||directorPlan.shots.at(-1);
  panel.dataset.directorShot=shot.mode;
  panel.dataset.directorIds=JSON.stringify(shot.ids);
  return shot;
 }
 // Compute an orthographic view from action bounds. The automatic overview
 // shows the actual group, not empty sections of the whole sports hall.
 function frameCoordinates(ids){
  return ids.map(id=>{
   const o=objects.find(o=>o.id===id),m=models.get(id);
   if(!o)return null;
   const p=m?m.g.position:toWorld(positionAt(o,progress)),s=o.scale||1;
   return {x:p.x,z:p.z,y:p.y||0,s,kind:o.kind};
  }).filter(Boolean);
 }
 function frameCorners(coords){
  const vertices=[];
  for(const p of coords){
   // Full body, outstretched limbs, and the maximum supported jump height.
   const radius=(p.kind==="alumno"?.74:.65)*p.s,h=(p.kind==="alumno"?2.05:.95)*p.s;
   for(const dx of [-radius,radius])for(const dz of [-radius,radius])
    for(const y of [0,p.y+h])vertices.push(new T.Vector3(p.x+dx,y,p.z+dz));
  }
  return vertices;
 }
 function fitSpan(vertices,aspect){
  camera.updateMatrixWorld(true);
  let hw=0,hh=0;
  for(const vertex of vertices){
   const v=vertex.clone().applyMatrix4(camera.matrixWorldInverse);
   hw=Math.max(hw,Math.abs(v.x));hh=Math.max(hh,Math.abs(v.y));
  }
  return Math.max(hh,hw/aspect);
 }
 function setFrameSpan(span,aspect){
  camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;camera.updateProjectionMatrix();
 }
 function captureView(){
  return {position:camera.position.clone(),orientation:camera.quaternion.clone(),span:camera.top};
 }
 function frameDirected(shot,aspect){
  const coords=frameCoordinates(shot.ids);
  if(!coords.length)return false;
  const minX=Math.min(...coords.map(p=>p.x-p.s*.65)),maxX=Math.max(...coords.map(p=>p.x+p.s*.65));
  const minZ=Math.min(...coords.map(p=>p.z-p.s*.65)),maxZ=Math.max(...coords.map(p=>p.z+p.s*.65));
  const x=(minX+maxX)/2,z=(minZ+maxZ)/2;
  const height=Math.max(...coords.map(p=>p.y+(p.kind==="alumno"?2.05:.95)*p.s));
  const close=shot.mode==="close",follow=shot.mode==="follow",wide=shot.mode==="wide";
  let ox=close?3.5:follow?5:wide?4:7,oz=close?7:follow?8:wide?14:12;
  let cy=close?1.95:follow?4.8:wide?12:8.5;
  // With two participants, view their interaction from the side, not
  // through the back of one child. Fixed orientation for stationary pairs.
  if(close&&coords.length===2&&coords.every(p=>p.kind==="alumno")){
   const dx=coords[1].x-coords[0].x,dz=coords[1].z-coords[0].z,d=Math.hypot(dx,dz);
   if(d>.1){const side=dx>=0?1:-1;ox=(-dz/d*7)*side;oz=(dx/d*7)*side;cy=2.15}
  }
  camera.position.set(x+ox,cy,z+oz);camera.up.set(0,1,0);camera.lookAt(x,height*.43,z);
  const span=Math.max(close?1.05:follow?2.45:wide?2.8:2.1,fitSpan(frameCorners(coords),aspect))*(wide?1.14:1.13);
  setFrameSpan(span,aspect);
  if(panel.dataset.inspectDirector==="1")inspectFrame(coords);
  return true;
 }
 function inspectFrame(coords){
  const bounds=frameCorners(coords).map(v=>{v.project(camera);return Math.max(Math.abs(v.x),Math.abs(v.y))});
  panel.dataset.directorFrameExtent=String(bounds.length?Math.max(...bounds):0);
 }
 function autoCamera(aspect){
  const shot=directorShot();
  const whole=objects.map(o=>o.id);
  if(!whole.length)return false;
  if(!frameDirected({mode:"wide",ids:whole},aspect))return false;
  const overview=captureView();
  if(shot.mode==="wide"){
   if(panel.dataset.inspectDirector==="1")panel.dataset.cameraBlend="0";
   return true;
  }
  if(!frameDirected(shot,aspect))return false;
  const target=captureView(),seconds=directorPlan.seconds;
  const fade=Math.min(1.05,(shot.end-shot.start)*seconds*.34);
  const mix=smooth01(Math.min((progress-shot.start)*seconds/fade,(shot.end-progress)*seconds/fade,1));
  // A common overview at both ends of a shot produces a continuous camera
  // path even when the next action is elsewhere. It is timeline-derived:
  // scrubbing, replaying and recording yield identical framing.
  camera.position.copy(overview.position).lerp(target.position,mix);
  camera.quaternion.copy(overview.orientation).slerp(target.orientation,mix);
  const coords=frameCoordinates(shot.ids);
  const span=Math.max(overview.span+(target.span-overview.span)*mix,fitSpan(frameCorners(coords),aspect)*1.13);
  setFrameSpan(span,aspect);
  if(panel.dataset.inspectDirector==="1"){
   inspectFrame(coords);panel.dataset.cameraBlend=String(mix);
  }
  return true;
 }
 function updateCamera(){
  const aspect=Math.max(1,panel.clientWidth)/Math.max(1,panel.clientHeight);
  if(cameraChoice.value==="auto"){
   if(autoCamera(aspect))return;
  }else{delete panel.dataset.directorShot;delete panel.dataset.directorIds;delete panel.dataset.cameraBlend;}
  const vertical=cameraChoice.value==='vertical',top=cameraChoice.value==='top',orbit=cameraChoice.value==='orbit';
  if(cameraChoice.value==="group"&&objects.length){
   const coords=objects.map(o=>({p:toWorld(positionAt(o,progress)),s:o.scale||1}));
   const minX=Math.min(...coords.map(o=>o.p.x-o.s*.5)),maxX=Math.max(...coords.map(o=>o.p.x+o.s*.5)),minZ=Math.min(...coords.map(o=>o.p.z-o.s*.5)),maxZ=Math.max(...coords.map(o=>o.p.z+o.s*.5));
   const x=(minX+maxX)/2,z=(minZ+maxZ)/2;
   camera.position.set(x+(aspect<1?15:4),16,z+(aspect<1?4:14));camera.up.set(0,1,0);camera.lookAt(x,.5,z);camera.updateMatrixWorld(true);
   let hw=0,hh=0;
   for(const px of [minX,maxX])for(const pz of [minZ,maxZ])for(const y of [0,Math.max(...coords.map(o=>o.s))*1.6]){const v=new T.Vector3(px,y,pz).applyMatrix4(camera.matrixWorldInverse);hw=Math.max(hw,Math.abs(v.x));hh=Math.max(hh,Math.abs(v.y));}
   const span=Math.max(2.2,hh,hw/aspect)*1.22;
   camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;camera.updateProjectionMatrix();return;
  }
  if(usesPlayerCamera()){
   const pupil=objects.find(o=>o.kind==="alumno"&&String(o.id)===followPlayer.value)||objects.find(o=>o.kind==="alumno");
   if(pupil){
    if(cameraChoice.value==="pair"){
     const p=positionAt(pupil,progress);
     const pair=stationaryPairs(objects.filter(o=>o.kind==="alumno")).find(ids=>ids.includes(pupil.id));
     const other=(pair&&objects.find(o=>o.id===pair.find(id=>id!==pupil.id)))||objects.filter(o=>o.kind==="alumno"&&o.id!==pupil.id).map(o=>({o,d:Math.hypot(positionAt(o,progress).x-p.x,positionAt(o,progress).y-p.y)})).sort((a,b)=>a.d-b.d||a.o.id-b.o.id)[0]?.o;
     if(other&&frameDirected({mode:"close",ids:[pupil.id,other.id]},aspect))return;
    }
    const p=toWorld(positionAt(pupil,progress)),s=pupil.scale||1,close=cameraChoice.value==="close";
    const span=(close?Math.max(1.15,1.15/aspect):Math.max(3,3/aspect))*s;
    const yaw=close?(models.get(pupil.id)?.g.rotation.y??0)+.65:.62;
    camera.position.set(p.x+Math.sin(yaw)*(close?6:8.6),close?2.8*s:5,p.z+Math.cos(yaw)*(close?6:8.6));
    camera.up.set(0,1,0);camera.lookAt(p.x,.65*s,p.z);
    camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;camera.updateProjectionMatrix();return
   }
  }
  if(orbit){const theta=(-.25+progress*.65)*Math.PI;camera.position.set(Math.sin(theta)*23,20,Math.cos(theta)*23)}else camera.position.set(top?0:vertical?20:3,top?24:vertical?24:21,top ? .001 : vertical ? 0 : 16);
  camera.up.set(0,1,0);camera.lookAt(0,0,0);
  // Fit every corner in camera space, including the tallest scaled figure.
  camera.updateMatrixWorld(true);
  let halfW=0,halfH=0;
  for(const x of [-10.2,10.2])for(const z of [-6.2,6.2])for(const y of [0,3.8]){
   const v=new T.Vector3(x,y,z).applyMatrix4(camera.matrixWorldInverse);halfW=Math.max(halfW,Math.abs(v.x));halfH=Math.max(halfH,Math.abs(v.y));
  }
  const span=Math.max(halfH,halfW/aspect)*1.09;
  camera.left=-span*aspect;camera.right=span*aspect;camera.top=span;camera.bottom=-span;camera.updateProjectionMatrix();
 }
 // Analytic foot support for the articulated shoes. Compute the lowest point
 // of the two ellipsoids (shoe and sole), including hip/knee/ankle and trunk
 // rotations. This avoids sinking into the court and floating during crouches.
 function footFloor(leg,body){
  const hip=leg.rotation.x,knee=leg.userData.joint.rotation.x,ankle=leg.userData.tip.rotation.x,
        a=leg.userData.length*.51,b=leg.userData.length-a,r=leg.userData.radius,
        theta=hip+knee+ankle,rx=body.rotation.x,rz=body.rotation.z,
        X=Math.sin(rz)*Math.cos(rx),Y=Math.cos(rz)*Math.cos(rx),Z=-Math.sin(rx),
        y=leg.position.y-a*Math.cos(hip)-b*Math.cos(hip+knee),
        z=leg.position.z-a*Math.sin(hip)-b*Math.sin(hip+knee),
        A=Y*Math.cos(theta)+Z*Math.sin(theta),B=-Y*Math.sin(theta)+Z*Math.cos(theta),
        center=X*leg.position.x+Y*y+Z*z;
  const bottom=(dy,dz,sx,sy,sz)=>center+A*dy+B*dz-Math.hypot(X*sx,A*sy,B*sz);
  return Math.min(bottom(0,.045,r*1.23*.93,r*1.23*.65,r*1.23*1.75),
                  bottom(-.035,.052,r*1.2*.97,r*1.2*.23,r*1.2*1.72));
 }
 const smooth01=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
 function pathFacing(o,t,seconds){
  if(freeRole(o)){
   const a=pathState(o,t-.004),b=pathState(o,t+.005);
   return Math.atan2(b.x-a.x,b.y-a.y);
  }
  const pts=points(o),segments=[];let total=0;
  for(let i=1;i<pts.length;i++){
   const dx=pts[i].x-pts[i-1].x,dy=pts[i].y-pts[i-1].y,len=Math.hypot(dx,dy);
   if(len>1e-6){segments.push({start:total,len,angle:Math.atan2(dx,dy)});total+=len}
  }
  if(!segments.length)return -(o.angle||0)*Math.PI/180;
  const from=(o.start??0)/100,to=(o.end??100)/100;
  const distance=pathState(o,t).d;
  const look=total*.30/Math.max(.01,seconds*(to-from));
  for(let i=1;i<segments.length;i++){
   const prev=segments[i-1],next=segments[i],radius=Math.min(prev.len*.45,next.len*.45,look);
   if(radius>1e-6&&Math.abs(distance-next.start)<=radius){
    const delta=((next.angle-prev.angle+3*Math.PI)%(2*Math.PI))-Math.PI;
    return prev.angle+delta*smooth01((distance-next.start+radius)/(2*radius));
   }
  }
  return (segments.find(s=>distance<s.start+s.len)||segments.at(-1)).angle;
 }
 function posePupil(m,o,moving,seconds){
  const t=progress*100,active=activeCues(o,t);
  const path=points(o),length=path.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-path[i].x,p.y-path[i].y)*unit,0),start=(o.start??0)/100,end=(o.end??100)/100;
  const travel=Math.max(0,Math.min(1,(progress-start)/Math.max(.001,end-start)));
  const scale=o.scale||1,speed=length/Math.max(.01,seconds*(end-start))/scale;
  const primary=active.find(c=>motionChannels[c.action].includes("legs"));
  const skill=activeSkill(o,t);
  const base=primary||skill||null;
  const layers=base?[base,...active.filter(c=>c!==base)]:[null,...active];
  const clock=progress*seconds;
  let exertion=0,focus=0;
  const {body,legs,arms,head,eyeGroups,gazeGroups,brows,smile,breathingMouth}=m.pose;
  body.position.y=0;body.rotation.set(0,0,0);let lift=0;
  const blink=(clock+(o.id%11)*.29)%4.3;const openness=blink<.15?Math.max(.06,Math.abs(blink-.075)/.075):1;
  eyeGroups.forEach(eye=>eye.scale.y=openness);head.rotation.set(0,0,0);
  for(let i=0;i<2;i++){legs[i].rotation.set(0,0,0);legs[i].userData.joint.rotation.x=0;legs[i].userData.tip.rotation.x=0;arms[i].rotation.set(0,0,i===0?-.12:.12);arms[i].userData.joint.rotation.x=0;arms[i].userData.tip.rotation.set(0,0,0);}
  for(const cue of layers){
  const action=cue?.action||(moving?(speed<1.6?'walk':'run'):'idle');
  const ballSkill=action==='bounce'||action==='dribble';
  const hoopSkill=action==='hoop_spin';
  const gaitAlias={carry_walk:'walk',carry_run:'run',stilts_walk:'walk'};
  const gaitAction=ballSkill||hoopSkill?(speed<1.6?'walk':'run'):(gaitAlias[action]||action);
  const k=cue?Math.max(0,Math.min(1,(t-cue.from)/(cue.to-cue.from))):0;
  const ease=smooth01;
  const ramp=Math.min(.18,.22/Math.max(.01,seconds*(end-start)));
  const gait=moving?ease(travel/ramp)*ease((1-travel)/ramp):cue?Math.sin(Math.PI*k):0;
  const stride=gaitAction==='walk'?.57:.92;
  const phase=moving?travel*length/scale/stride*Math.PI*2+(o.id%5)*.24:progress*seconds*Math.PI*2*(gaitAction==='walk'?1.2:1.9)+(o.id%5)*.24;
  const e=Math.sin(Math.PI*k);
  const cueSeconds=cue?Math.max(.01,(cue.to-cue.from)*seconds/100):0;
  const gesture=smooth01(Math.min(k*cueSeconds/.46,(1-k)*cueSeconds/.46,1));
  // When bouncing while explicitly walking/running, retain the gait and
  // override only the dribbling hand.
  if(action==="bounce"&&base&&base!==cue){
   const pulse=((clock-cue.from*seconds/100)*1.75%1+1)%1,high=Math.cos(pulse*Math.PI)**2;
   arms[1].rotation.x=-.50-.92*high;arms[1].rotation.z=.22;arms[1].userData.joint.rotation.x=-.35-.75*high;
  }else if(gaitAction==='run'||gaitAction==='walk'){
   const running=gaitAction==='run',amp=(running?.7:.36)*(ballSkill&&!moving?0:gait);
   for(let i=0;i<2;i++){
    const cycle=phase+i*Math.PI,s=Math.sin(cycle);
    // Contact, mid-stance, toe-off and swing: interpolated local joint poses.
    const u=((cycle/(2*Math.PI))%1+1)%1;
    const poses=running?[[0,-.68,.22,.07],[.22,.04,.42,-.10],[.44,.66,.54,-.27],[.65,.18,1.52,.12],[.83,-.59,.78,.18],[1,-.68,.22,.07]]:[[0,-.39,.10,.08],[.25,.03,.20,-.06],[.55,.37,.45,-.20],[.72,.05,.80,.14],[.88,-.30,.35,.09],[1,-.39,.10,.08]];
    let a=poses[0],b=poses[1];for(let j=1;j<poses.length;j++){if(u<=poses[j][0]){a=poses[j-1];b=poses[j];break}}
    const mix=ease((u-a[0])/(b[0]-a[0])),sample=j=>(a[j]+(b[j]-a[j])*mix)*(ballSkill&&!moving?0:gait);
    legs[i].rotation.x=sample(1);legs[i].userData.joint.rotation.x=sample(2);legs[i].userData.tip.rotation.x=-sample(1)-sample(2)+sample(3);
    arms[i].rotation.x=-amp*s*.76;arms[i].userData.joint.rotation.x=-(running?.82+.14*Math.cos(cycle):.25+.08*Math.cos(cycle))*gait;
   }
   body.rotation.x=(running?.13:.045)*gait;body.rotation.z=Math.sin(phase)*.027*gait;head.rotation.x=-body.rotation.x*.6;
   if(ballSkill){
    const pulse=((clock-(cue?.from||0)*seconds/100)*1.75%1+1)%1;
    if(action==='bounce'){const high=Math.cos(pulse*Math.PI)**2;arms[1].rotation.x=-.50-.92*high;arms[1].rotation.z=.22;arms[1].userData.joint.rotation.x=-.35-.75*high;}
    else{arms[0].rotation.z=-.29;arms[1].rotation.z=.29;head.rotation.x=.18;}
   }else if(hoopSkill){
    // Hula hoop relay: run while the hoop spins around the waist.
    for(let i=0;i<2;i++){const sign=i===0?-1:1;arms[i].rotation.x=-.20+.08*Math.sin(phase+i*Math.PI);arms[i].rotation.z=sign*.94;arms[i].userData.joint.rotation.x=-.58;arms[i].userData.tip.rotation.x=.12;}
    body.rotation.z=.06*Math.sin(clock*5.2+o.id);head.rotation.z=-body.rotation.z*.7;head.rotation.x=-.08;
   }
  }else if(action==='jump'||action==='hurdle'){
   // A jump is an impulse, not a prolonged levitation. Centre its physical
   // takeoff and landing on the scheduled action/obstacle midpoint.
   const j=Math.max(0,Math.min(1,.5+(k-.5)*Math.max(1,cueSeconds/1.30)));
   const flight=j>=.23&&j<=.77?4*((j-.23)/.54)*(1-(j-.23)/.54):0;
   const prep=j<.23?smooth01(j/.17):j<.37?1-smooth01((j-.23)/.14):0;
   const land=j<.77?0:j<.85?smooth01((j-.77)/.08):1-smooth01((j-.85)/.15);
   const compress=Math.max(prep,land);
   lift=(action==='hurdle'?.66:.40)*flight;body.rotation.x=.24*compress;
   for(let i=0;i<2;i++){
    legs[i].rotation.x=-.45*flight-.65*compress;legs[i].userData.joint.rotation.x=.7*flight+1.15*compress;
    legs[i].userData.tip.rotation.x=-legs[i].rotation.x-legs[i].userData.joint.rotation.x-body.rotation.x;
    arms[i].rotation.x=-1.65*flight+.45*prep-.35*land;
    arms[i].userData.joint.rotation.x=-.45*flight-.30*compress;
   }
  }else if(action==='crouch'||action==='pick'){
   const pick=action==='pick',bend=pick?smooth01(e):gesture;
   body.rotation.x=(pick?.58:.30)*bend;
   for(let i=0;i<2;i++){
    legs[i].rotation.x=-(pick?1.12:.85)*bend;
    legs[i].userData.joint.rotation.x=(pick?1.95:1.5)*bend;
    legs[i].userData.tip.rotation.x=-legs[i].rotation.x-legs[i].userData.joint.rotation.x-body.rotation.x;
    arms[i].rotation.x=-(pick?.08:.45)*bend;
    arms[i].rotation.z=(i===0?-.12:.12)*(1-.55*bend);
   }
   head.rotation.x=(pick?.12:-.15)*bend;
  }else if(action==='kick'){
   const wind=k<.38?smooth01(k/.38):1-smooth01((k-.38)/.18);
   const swing=k<.38?0:k<.62?smooth01((k-.38)/.24):1-smooth01((k-.62)/.38);
   legs[1].rotation.x=.55*wind-.98*swing;
   legs[1].userData.joint.rotation.x=1.1*wind+.12*swing;
   legs[1].userData.tip.rotation.x=-.25*swing;
   legs[0].rotation.x=-.14*e;legs[0].userData.joint.rotation.x=.26*e;
   arms[0].rotation.x=-.55*swing;arms[1].rotation.x=.36*swing;
   arms[0].rotation.z=-.42*e;arms[1].rotation.z=.36*e;
   body.rotation.x=-.12*swing+.09*wind;body.rotation.z=-.06*e;head.rotation.x=.15*e;
  }else if(action==='throw'){
   // Wind-up, release and follow-through. The animation illustrates a gesture;
   // ball trajectories remain governed by the saved representation.
   const wind=k<.32?smooth01(k/.32):1-smooth01((k-.32)/.23);
   const release=k<.32?0:k<.57?smooth01((k-.32)/.25):1-smooth01((k-.57)/.43);
   arms[1].rotation.x=.85*wind-2.25*release;arms[1].rotation.z=.22*wind;
   arms[1].userData.joint.rotation.x=-1.45*wind-.25*release;
   arms[0].rotation.x=-.48*e;body.rotation.z=-.08*release;body.rotation.x=-.12*wind+.16*release;head.rotation.x=-body.rotation.x*.6;
  }else if(action==='catch'){
   for(const a of arms){a.rotation.x=-1.2*e;a.userData.joint.rotation.x=-.6*e}
  }else if(action==='arms'){
   const layered=!!(base&&base!==cue);
   if(!layered){body.rotation.x=-.045*gesture;head.rotation.x=.045*gesture}
   else{body.rotation.x+=-.02*gesture;head.rotation.x+=.02*gesture}
   for(let i=0;i<2;i++){
    const a=arms[i],sign=i===0?-1:1;
    a.rotation.x=-2.62*gesture;a.rotation.z=sign*(.12+.32*gesture);
    a.userData.joint.rotation.x=-.25*gesture;a.userData.tip.rotation.x=.16*gesture;
   }
  }else if(action==='reach_left'||action==='reach_right'){
   const i=action==='reach_left'?0:1,sign=i===0?-1:1,layered=!!(base&&base!==cue);
   arms[i].rotation.x=-1.85*gesture;arms[i].rotation.z=sign*.65*gesture;arms[i].userData.joint.rotation.x=-.30*gesture;
   arms[1-i].rotation.z=-sign*.30*gesture;
   if(!layered){body.rotation.z=sign*.10*gesture;head.rotation.z=-body.rotation.z*.6;head.rotation.x=-.07*gesture}
   else{body.rotation.z+=sign*.06*gesture;head.rotation.z+=-sign*.035*gesture}
   arms[i].userData.tip.rotation.x=.20*gesture;
  }else if(action==='balance_left'||action==='balance_right'){
   const i=action==='balance_left'?0:1,sign=i===0?-1:1;
   legs[i].rotation.x=-1.22*gesture;legs[i].userData.joint.rotation.x=1.48*gesture;legs[i].userData.tip.rotation.x=-.26*gesture;
   body.rotation.z=-sign*.13*gesture;head.rotation.z=-body.rotation.z*.75;
   arms[0].rotation.z=-.12-1.00*gesture;arms[1].rotation.z=.12+1.00*gesture;
   for(const a of arms){a.userData.joint.rotation.x=-.18*gesture;a.userData.tip.rotation.x=.09*gesture}
  }else if(action==='chase'){
   // Persecución: carrera con orientación al objetivo (la trayectoria la
   // define la representación; el gesto enfatiza la persecución).
   body.rotation.x=.16*gesture;head.rotation.x=-.10*gesture;
   for(let i=0;i<2;i++){const sign=i===0?-1:1;
    arms[i].rotation.x=-.55*gesture;arms[i].rotation.z=sign*.16;arms[i].userData.joint.rotation.x=-.85*gesture;}
  }else if(action==='evade'){
   // Evasión: inclinación lateral rápida con brazos en equilibrio.
   const sway=Math.sin(k*Math.PI*2)*.5+.5;
   body.rotation.z=(k<.5?-.22:.22)*gesture;body.rotation.x=.10*gesture;
   arms[0].rotation.z=-.14-1.05*gesture;arms[1].rotation.z=.14+1.05*gesture;
   for(const a of arms){a.rotation.x=-.35*gesture;a.userData.joint.rotation.x=-.25*gesture}
   head.rotation.z=-body.rotation.z*.6;
   legs[0].rotation.x=-.35*gesture;legs[1].userData.joint.rotation.x=.55*gesture;
  }else if(action==='grab'||action==='grab_both'){
   for(let i=0;i<2;i++){const a=arms[i],sign=i===0?-1:1;const use=action==='grab_both'||i===1;a.rotation.x=(use?-1.15*gesture:-.05);a.rotation.z=sign*.14;a.userData.joint.rotation.x=(use?-.55*gesture:-.12);a.userData.tip.rotation.x=.12*gesture}
   if(action==='grab_both'){body.rotation.x=.16*gesture;head.rotation.x=.10*gesture}
  }else if(action==='strike'||action==='racket_strike'||action==='interact_net_goal'){
   const wind=k<.35?smooth01(k/.35):1-smooth01((k-.35)/.22),swing=k<.35?0:k<.65?smooth01((k-.35)/.30):1-smooth01((k-.65)/.35);
   arms[1].rotation.x=.75*wind-2.05*swing;arms[1].rotation.z=.26*wind-.10*swing;arms[1].userData.joint.rotation.x=-1.2*wind-.15*swing;
   arms[0].rotation.x=action==='interact_net_goal'?.45*wind-.45*swing:-.35*e;body.rotation.x=-.10*wind+.16*swing;body.rotation.z=-.10*swing;head.rotation.x=.08*e;
  }else if(action==='jump_rope'||action==='group_jump_rope'){
   const ph=clock*Math.PI*2*2.1+o.id;const hop=Math.max(0,Math.sin(ph));lift=(action==='group_jump_rope'?.22:.16)*hop;
   for(let i=0;i<2;i++){const a=arms[i],sign=i===0?-1:1;a.rotation.x=-.50+.25*Math.cos(ph);a.rotation.z=sign*.42;a.userData.joint.rotation.x=-.95;a.userData.tip.rotation.x=.15}
   for(let i=0;i<2;i++){legs[i].rotation.x=-.18*hop;legs[i].userData.joint.rotation.x=.34*hop;legs[i].userData.tip.rotation.x=-.16*hop}
  }else if(action==='climb_bench'){
   const ph=Math.sin(Math.PI*2*k),alt=Math.sin(clock*2.4+o.id);
   for(let i=0;i<2;i++){const sign=i===0?-1:1;arms[i].rotation.x=-1.85*gesture-.25*alt*sign;arms[i].rotation.z=sign*.28;arms[i].userData.joint.rotation.x=-.55*gesture;legs[i].rotation.x=(-.70+.30*alt*sign)*e;legs[i].userData.joint.rotation.x=(1.05-.20*alt*sign)*e;legs[i].userData.tip.rotation.x=-.30*e}
   body.rotation.x=.20*gesture;lift=.22*Math.max(0,ph)*gesture;
  }else if(action==='walk_bench'){
   for(let i=0;i<2;i++){arms[i].rotation.z=(i===0?-1:1)*(.95*gesture);arms[i].rotation.x=-.15*gesture;arms[i].userData.joint.rotation.x=-.15}
   body.rotation.x=.06*gesture;head.rotation.x=-.04*gesture;
  }else if(action==='roll'||action==='roll_mat'){
   const bend=smooth01(e);body.rotation.x=.95*bend;for(let i=0;i<2;i++){legs[i].rotation.x=-1.25*bend;legs[i].userData.joint.rotation.x=1.75*bend;legs[i].userData.tip.rotation.x=-.35*bend;arms[i].rotation.x=-1.10*bend;arms[i].userData.joint.rotation.x=-.45*bend}head.rotation.x=.45*bend;
  }else if(action==='wear_bib'){
   for(let i=0;i<2;i++){arms[i].rotation.x=-1.00*gesture;arms[i].rotation.z=(i===0?-.30:.30)*gesture;arms[i].userData.joint.rotation.x=-.85*gesture;arms[i].userData.tip.rotation.x=.20*gesture}
   body.rotation.x=.10*gesture;head.rotation.x=.16*gesture;
  }else if(action==='stretch'){
   for(let i=0;i<2;i++){arms[i].rotation.x=-2.20*gesture;arms[i].rotation.z=(i===0?-.42:.42)*gesture;arms[i].userData.joint.rotation.x=-.18*gesture;arms[i].userData.tip.rotation.x=.10*gesture}
   body.rotation.x=-.12*gesture;head.rotation.x=.10*gesture;
  }else if(action==='wave'){
   for(let i=0;i<2;i++){const sign=i===0?-1:1;arms[i].rotation.x=-2.55*gesture;arms[i].rotation.z=sign*(.25+.55*Math.sin(clock*4+i*Math.PI))*gesture;arms[i].userData.joint.rotation.x=-.25*gesture;arms[i].userData.tip.rotation.x=.15*gesture}
   body.rotation.z=.08*Math.sin(clock*2)*gesture;head.rotation.y=.18*Math.sin(clock*1.7)*gesture;
  }else if(action==='group_carry'){
   for(let i=0;i<2;i++){const sign=i===0?-1:1;arms[i].rotation.x=-1.25*gesture;arms[i].rotation.z=sign*.38*gesture;arms[i].userData.joint.rotation.x=-.72*gesture;arms[i].userData.tip.rotation.x=.15*gesture}
   body.rotation.x=.20*gesture;head.rotation.x=.06*gesture;
  }else if(action==='carry_walk'||action==='carry_run'||action==='stilts_walk'){
   for(let i=0;i<2;i++){arms[i].rotation.x=-.60;arms[i].rotation.z=(i===0?-.20:.20);arms[i].userData.joint.rotation.x=-.85}
   if(action==='stilts_walk'){body.rotation.x=.10*gait}
  }else if(action==='turn'){
   m.g.rotation.y+=k*Math.PI*2;
  }else if(action==="idle"){
   const sway=Math.sin(clock*1.1+o.id);
   body.rotation.z=.014*sway;body.rotation.x=.018;
   head.rotation.y=Math.sin(clock*.75+o.id)*.07;head.rotation.z=-body.rotation.z*.7;
   for(let i=0;i<2;i++){arms[i].rotation.x=-.055+.025*Math.sin(clock*1.5+o.id+i);arms[i].userData.joint.rotation.x=-.12}
  }
  // Expressions are deterministic at the same timeline position, including
  // seeking and video export. No randomized face changes between replays.
  exertion=Math.max(exertion,action==="run"?gait:ballSkill&&moving?.6*gait:0);
  focus=Math.max(focus,["pick","dribble","bounce","kick","catch","throw","grab","grab_both","strike","racket_strike","interact_net_goal","wear_bib","group_carry"].includes(action)?Math.max(e,.35):0);
  }
  const smileWeight=Math.max(.35,1-.55*focus-.35*exertion);
  smile.scale.set(1,smileWeight,1);
  breathingMouth.visible=exertion>.45;
  smile.visible=!breathingMouth.visible;
  breathingMouth.scale.y=.35+.26*(1+Math.sin(clock*4.8))*exertion;
  gazeGroups.forEach(g=>{g.position.x=.006*Math.sin(clock*.85+o.id);g.position.y=-.008*focus});
  brows.forEach((b,i)=>{const sign=i===0?-1:1;b.position.y=.073+.006*exertion;b.rotation.z=sign*(.10-.22*focus)});
  const spread=stanceAt(o,t,moving);
  if(spread)for(const leg of legs)leg.rotation.z=Math.sign(leg.position.x)*.55*spread;
  const floor=Math.min(...legs.map(leg=>footFloor(leg,body)));
  body.position.y=.006-floor+lift;
  m.footHeight=(floor+body.position.y)*(o.scale||1);

 }
 // Reproducción realista v0.8: clips esqueléticos run/walk sobre el GLB
// histórico, con gestos procedurales deterministas sobre los huesos.
// Las acciones de cueva (sostener vertical, aproximarse, agacharse, atravesar
// y continuar) se combinan entre el portador del aro y el corredor.
function gripVerticalHoop(carrier,ring){
 if(!carrier.avatar||!ring)return;
 const R=window.StudioRealistic;
 // Puntos opuestos al corredor, separados sobre el arco superior.
 // El marco del toro incorpora la escala, la orientación y el centro reales.
 for(const [side,x] of [.205,.065].entries()){
  const goal=ring.localToWorld(new T.Vector3(x,Math.sqrt(.45**2-x*x),side?-.023:.023));
  R.aimArm(carrier.avatar,side,goal);
 }
}
function hoopGripDistance(ring,point){
 const q=ring.worldToLocal(point.clone());
 const d=Math.hypot(q.x,q.y);
 const tube=ring.localToWorld(new T.Vector3(d ? .45*q.x/d : .45,d ? .45*q.y/d : 0,0));
 return tube.distanceTo(point);
}
function pairPhase(tool,id,t,seconds){
 if(!["banco","colchoneta","pelota_gigante"].includes(tool.kind)||tool.carryCues?.length!==1)return null;
 const c=tool.carryCues[0];
 if(c.coPlayer==null||c.player===c.coPlayer||![c.player,c.coPlayer].includes(id)||c.to<=c.from)return null;
 const dt=Math.min(t-c.from,c.to-t)*seconds/100;
 if(dt<=-.6)return null;
 const lift=smooth01(Math.min(1,Math.max(0,dt/Math.min(.62,(c.to-c.from)*seconds/200))));
 return {lift,weight:smooth01(Math.min(1,1+dt/.6))};
}
function pairPoint(kind,side,edge){
 if(kind==="pelota_gigante")return [.17*side,.375,edge*Math.sqrt(.375**2-.17**2)];
 return kind==="banco"?[.21*side,.305,.175*edge]:[.18*side,.05,.325*edge];
}
function pairBend(kind,phase){
 const down=1-phase.lift;
 const depth=kind==="pelota_gigante"?.83:1;
 return phase.weight*depth*down*(1+.68*phase.lift);
}
function pairStance(kind,scale,body,lift){
 const width=kind==="banco"?.175:kind==="colchoneta"?.325:.375;
 return width*scale+(.36-.07*lift)*body;
}
function pairMatDrop(vertical,horizontal,reach){
 if(vertical<=0||reach<=0)return 0;
 const clearance=Math.sqrt(Math.max(0,(reach*.96)**2-horizontal**2));
 return Math.max(0,Math.min(.075,vertical-clearance));
}
function pairMatBlend(kind,height,scale){
 if(kind!=="colchoneta")return 0;
 const u=Math.max(0,Math.min(1,(.22-height/scale)/.16));
 return u*u*(3-2*u);
}
function pairLean(arms,extra=0){
 // Elegir la flexión mínima que permita alcanzar los dos apoyos.
 const excess=t=>{
  const c=Math.cos(t),s=Math.sin(t);
  let worst=0;
  for(const a of arms){
   const x=a.x*c+a.y*s-a.tx,y=a.y*c-a.x*s-a.ty;
   worst=Math.max(worst,Math.hypot(x,y,a.cross)-a.reach*.96);
  }
  return worst;
 };
 let best=0,error=excess(0);
 for(let i=1;i<=48+Math.ceil(extra/.02)&&error>0;i++){
  const t=Math.min(.96+extra,i*.02),e=excess(t);
  if(e<error){best=t;error=e}
 }
 if(error===0&&best>0){
  let low=best-.02;
  for(let i=0;i<8;i++){
   const mid=(low+best)/2;
   if(excess(mid)>0)low=mid;else best=mid;
  }
 }
 return best;
}
function floorReachExtra(base,span,reach,angle,gap){
 if(gap<=0)return 0;
 return Math.min(.34,floorReachAngle(base,span,reach*.97,angle))*Math.min(1,gap/.012);
}
function floorReachAngle(base,span,reach,angle){
 if(base<=0||span<=0||angle<=0)return 0;
 const limit=(base*base+span*span-reach*reach)/(2*base*span);
 return Math.max(0,Math.min(.62,angle-Math.acos(Math.max(-1,Math.min(1,limit)))));
}
function floorTool(o){
 const shapes={chino:[0,.02,.13],pica:[0,.035,.045],aro:[.45,.02,.05],aro_grande:[.475,.025,.05],aro_pequeno:[.25,.015,.04]};
 if(!Object.hasOwn(shapes,o.kind)||o.carryCues?.length!==1||o.carryCues[0].coPlayer!=null||
    o.passSequence?.length||o.underbote||o.shotLink)return null;
 const [r,t,h]=shapes[o.kind],s=o.scale||1;
 return {radius:r*s,tube:t*s,height:h*s};
}
function floorBallStance(ball,player,t,seconds,forward,lateral,scale){
 const cue=ball.carryCues?.[0];
 if(!cue)return 0;
 const edge=Math.abs(t-cue.from)<=Math.abs(t-cue.to)?cue.from:cue.to;
 if(!floorBallPhase(ball,player,edge,seconds))return 0;
 const dt=Math.abs(t-edge)*seconds/100;
 if(dt>=1.15||Math.abs(lateral)>.42*scale||forward<-.20*scale-(floorTool(ball)?.radius||0))return 0;
 const fade=1-smooth01(Math.max(0,(dt-.42)/.73));
 return Math.max(0,.39*scale-forward)*fade;
}
// Corrección radial de la superficie respecto al punto de agarre.
function floorGripShift(distance,radius,elapsed){
 if(distance<1e-6||elapsed<=0)return 0;
 const u=Math.min(1,elapsed/.075);
 return (distance-radius)*u*u*(3-2*u)/distance;
}
function floorContactWeight(ball,player,t,seconds){
 if(!floorBallPhase(ball,player,t,seconds))return 0;
 const {from,to}=ball.carryCues[0];
 const ms=Math.min(Math.abs(t-from),Math.abs(t-to))*seconds*10;
 return ms>=75?0:1-smooth01(ms/75);
}
function floorBallPhase(ball,player,t,seconds){
 if((ball.kind!=="balon"&&!floorTool(ball))||ball.underbote||ball.shotLink||ball.passSequence?.length||ball.carryCues?.length!==1)return 0;
 const c=ball.carryCues[0];
 if(c.player!==player.id||c.coPlayer!=null||player.underbote||(c.to-c.from)*seconds<100)return 0;
 const dt=Math.min(Math.abs(t-c.from),Math.abs(t-c.to))*seconds/100;
 if(dt>=.50)return 0;
 if(player.motionCues?.some(a=>t>=a.from&&t<=a.to&&!["idle","walk","run","reach_left","reach_right","grab","grab_both","carry","pick","crouch","release"].includes(a.action)))return 0;
 return 1-smooth01(Math.max(0,(dt-.04)/.46));
}
function poseRealistic(m,o,moving,seconds){
 const R=window.StudioRealistic,av=m.avatar;
 const t=progress*100,active=activeCues(o,t);
 const has=a=>active.some(c=>c.action===a);
 const envOf=c=>{if(!c)return 0;const k=Math.max(0,Math.min(1,(t-c.from)/Math.max(1,c.to-c.from)));return smooth01(Math.min(1,k/.22,(1-k)/.22))};
 const passC=active.find(c=>c.action==='pass_through_hoop');
 const bendC=active.find(c=>['duck_hoop','crouch','pick'].includes(c.action));
 const hold=has('hold_hoop_vertical'),spin=has('hoop_spin'),pick=has('pick');
 const floorBend=objects.reduce((w,b)=>{
  const phase=pairPhase(b,o.id,t,seconds);
  return Math.max(w,phase?pairBend(b.kind,phase):floorBallPhase(b,o,t,seconds));
 },0);
 const pass=envOf(passC),bend=Math.max(pass,envOf(bendC),floorBend);
 const start=(o.start??0)/100,end=(o.end??100)/100,scale=o.scale||1;
 // Velocidad y avance reales del instante: con puntos temporizados («at»)
 // la marcha puede detenerse (esperar, sostener) o cambiar de ritmo.
 const step=.004,pa=pathState(o,Math.max(0,progress-step)),pb=pathState(o,Math.min(1,progress+step));
 const speed=Math.hypot(pb.x-pa.x,pb.y-pa.y)*unit/Math.max(.02,2*step*seconds)/scale;
 const distNow=pathState(o,progress).d*unit/scale;
 const clock=progress*seconds;
 const fast=["P","E"].includes(freeRole(o))||has('run')||has('approach_hoop')||has('continue_after_hoop')||has('hoop_spin')||has('carry_run')||has('stilts_walk')||has('turn');
 let clip='walk',time=0;
 if(hold&&!moving){clip='walk';time=av.actions.walk.getClip().duration*.5}
 else if(moving){
  const run=(speed>1.35||fast)&&!bend;
  clip=run?'run':'walk';
  const pairedRun=run&&speed>=1.35&&speed<=2.65&&objects.some(ball=>
   ball.passSequence?.some(seg=>seg.from===o.id||seg.to===o.id)&&
   chestPass(ball,new Map(objects.filter(v=>v.kind==='alumno').map(v=>[v.id,v]))));
  const cycle=pairedRun?1.48:run?2.15:1.45;
  time=distNow/cycle*av.actions[clip].getClip().duration+(o.id%7)*.027;
  if(bend&&!floorBend)time*=.42;
 }else if(active.length&&!has('idle')){clip='walk';time=has('pass_through_hoop')?.05:.03+(o.id%5)*.004}
 if(floorBend){
  const paired=objects.some(b=>pairPhase(b,o.id,t,seconds));
  if(paired){
   const period=av.actions[clip].getClip().duration;
   time-=Math.round(time/period)*period;
   time=(time*(1-smooth01(Math.min(1,floorBend*1.6)))+period)%period;
  }else time*=1-floorBend;
 }
 const throwCue=active.find(c=>c.action==='throw');
 const tk=throwCue?Math.max(0,Math.min(1,(t-throwCue.from)/Math.max(1,throwCue.to-throwCue.from))):0;
 const catchCue=active.find(x=>x.action==='catch');
 const ck=catchCue?Math.max(0,Math.min(1,(t-catchCue.from)/Math.max(1,catchCue.to-catchCue.from))):0;
 const kickCue=active.find(c=>c.action==='kick');
 const kk=kickCue?Math.max(0,Math.min(1,(t-kickCue.from)/Math.max(1,kickCue.to-kickCue.from))):0;
 const strikeCue=active.find(c=>['strike','racket_strike','interact_net_goal'].includes(c.action));
 const sk=strikeCue?Math.max(0,Math.min(1,(t-strikeCue.from)/Math.max(1,strikeCue.to-strikeCue.from))):0;
 // v0.9: prepara los gestos horneados ANTES de mezclar la locomoción para
 // que el fotograma consultado (también en pausa o al buscar) sea exacto,
 // sin arrastrar el gesto del fotograma anterior.
 const queued=[];
 if(hold)queued.push(['hold_hoop',.5,.5]);
 if(throwCue&&tk>0)queued.push(['throw',tk,.92]);
 if(catchCue)queued.push(['catch',ck,.92]);
 if(kickCue)queued.push(['kick',kk,.92]);
 if(strikeCue)queued.push(['strike',sk,.92]);
 if(has('grab')||has('grab_both')||has('group_carry'))queued.push(['grab',.5,.92]);
 if(has('carry_walk')||has('carry_run')||has('stilts_walk'))queued.push(['carry',(clock%1.4)/1.4,.92]);
 R.clearGestures&&R.clearGestures(av);
 for(const [name,k,w] of queued)R.play(av,name,k,w);
 R.begin(av,clip,time,clock);
 const D=(name,axis,angle)=>R.delta(av,name,axis,angle);
 // v0.9: gesto horneado con respaldo v0.8 (deltas) si no hay clip.
 const hasG=name=>R.hasGesture(av,name);
 const timed=c=>{if(!c)return 0;const a=(t-c.from)*seconds/100,b=(c.to-t)*seconds/100;return smooth01(Math.min(1,a/.25,b/.25))};
 const read={arms:[[0,0,0,0],[0,0,0,0]],legs:[[0,0],[0,0]]};
 if(hold){
  // Sostener un aro vertical: brazos aducidos hacia el tubo del aro con las
  // manos en su arco superior — agarre medido a menos de 12 cm del tubo.
  if(!hasG('hold_hoop')){
   D('Spine','x',.2);D('Spine01','x',.1);
   D('LeftArm','x',-1.15);D('LeftArm','z',-.85);D('LeftForeArm','x',-.3);
   D('RightArm','x',-1.15);D('RightArm','z',.85);D('RightForeArm','x',-.3);
   D('neck','x',-.05);D('Head','x',-.04);
  }
  // Inclinar el pecho hacia el apoyo antes de resolver los dos brazos.
  D('Spine02','x',.29);
  D('Head','x',.14);
  read.arms[0][0]=-1.15;read.arms[1][0]=-1.15;
 }else if(spin){
  const sway=Math.sin(clock*5.2+o.id),pulse=Math.sin(clock*5.2*2+o.id);
  D('LeftArm','x',-.18+.08*pulse);D('LeftArm','z',.82);D('LeftForeArm','x',-.38);
  D('RightArm','x',-.18-.08*pulse);D('RightArm','z',-.82);D('RightForeArm','x',-.38);
  D('Spine01','z',.055*sway);D('Spine','z',.035*sway);D('Head','z',-.05*sway);
 }
 if(bend>0){
  const d=bend;
  const contact=objects.reduce((w,b)=>Math.max(w,floorContactWeight(b,o,t,seconds)),0);
  R.dropHips(av,.5*d);
  D('Hips','x',.3*d);D('Spine02','x',.34*d);D('Spine01','x',.4*d);D('Spine','x',.3*d+.065*contact);
  D('neck','x',-.34*d);D('Head','x',-.6*d);
  D('LeftUpLeg','x',(-1.3-.12)*d);D('RightUpLeg','x',(-1.3+.12)*d);
  D('LeftLeg','x',2.3*d);D('RightLeg','x',2.3*d);
  D('LeftFoot','x',-.88*d);D('RightFoot','x',-.88*d);
  D('LeftArm','x',(-.34-.50*pass)*d);D('LeftArm','z',.16*d);
  D('RightArm','x',(-.34-.50*pass)*d);D('RightArm','z',-.16*d);
  D('LeftForeArm','x',-.32*d);D('RightForeArm','x',-.32*d);
  read.legs[0][0]=(-1.14-.12)*d;read.legs[0][1]=2.12*d;read.legs[1][0]=(-1.14+.12)*d;read.legs[1][1]=2.12*d;
  read.arms[0][0]=(-.34-.50*pass)*d;read.arms[1][0]=(-.34-.50*pass)*d;
  if(pass>.05){D('Spine01','x',.16*pass);D('Head','x',-.12*pass)}
  if(has('duck_hoop')||pass){
   // Mantener un pie de apoyo y recoger los antebrazos durante el cruce.
   for(const side of ['Left','Right'])D(side+'ForeArm','x',-.82*d);
   m.g.updateMatrixWorld(true);
   const sole=Math.min(...av.pose.legs.map(l=>l.userData.sole.matrixWorld.elements[13]));
   m.g.position.y+=(.012*scale-sole)*d;
   m.g.updateMatrixWorld(true);
  }
 }
 const leap=active.find(c=>c.action==='jump'||c.action==='hurdle');
 if(leap){
  const k=Math.max(0,Math.min(1,(t-leap.from)/Math.max(1,leap.to-leap.from))),flight=4*k*(1-k);
  m.g.position.y=(leap.action==='hurdle'?.55:.30)*flight*scale;
  D('LeftUpLeg','x',-.58*flight);D('RightUpLeg','x',-.58*flight);D('LeftLeg','x',.98*flight);D('RightLeg','x',.98*flight);
  D('LeftFoot','x',-.22*flight);D('RightFoot','x',-.22*flight);
  D('LeftArm','x',-.55*flight);D('RightArm','x',-.55*flight);
 }
 if(throwCue&&tk>0){
  if(!hasG('throw')){const gesture=Math.sin(Math.PI*tk);
   D('RightArm','x',-2.10*gesture);D('RightForeArm','x',-.55*gesture);D('Spine01','x',.10*gesture);D('LeftArm','x',.35*gesture);}
  read.arms[1][0]=-2.10*Math.sin(Math.PI*tk);
 }
 if(catchCue){
  const e=Math.sin(Math.PI*ck);
  if(!hasG('catch')){D('LeftArm','x',-1.15*e);D('RightArm','x',-1.15*e);D('LeftForeArm','x',-.55*e);D('RightForeArm','x',-.55*e);}
 }
 if(kickCue){
  const e=Math.sin(Math.PI*kk);
  if(!hasG('kick')){
   D('RightUpLeg','x',-1.15*e);D('RightLeg','x',.32*e);D('RightFoot','x',-.18*e);
   D('LeftUpLeg','x',.16*e);D('Spine01','x',.12*e);D('Spine','y',.22*e);
   D('LeftArm','z',.55*e);D('RightArm','z',-.42*e);D('LeftArm','x',.30*e);D('RightArm','x',.24*e);
  }
  read.legs[1]=[-1.15*e,null];read.arms[0][0]=.30*e;read.arms[1][0]=.24*e;
 }
 const raiseC=active.find(c=>['arms','stretch','wave'].includes(c.action));
 if(raiseC){
  const e=timed(raiseC),amt=raiseC.action==='arms'?2.62:raiseC.action==='stretch'?2.20:2.55,w=raiseC.action==='wave'?.22*Math.sin(clock*5.2):0;
  D('LeftArm','x',-amt*e);D('RightArm','x',-amt*e);
  D('LeftArm','z',(.38+w)*e);D('RightArm','z',(-.38+w)*e);
  read.arms[0][0]=-amt*e;read.arms[1][0]=-amt*e;
 }
 for(const [act,idx,bone] of [['reach_left',0,'LeftArm'],['reach_right',1,'RightArm'],['balance_left',0,'LeftUpLeg'],['balance_right',1,'RightUpLeg']]){
  if(!has(act))continue;
  const e=timed(active.find(x=>x.action===act));
  if(act.startsWith('reach')){D(bone,'x',-1.85*e);D(bone.replace('Arm','ForeArm'),'x',-.35*e);read.arms[idx][0]=-1.85*e}
  else{D(bone,'x',-1.15*e);D(bone.replace('UpLeg','Leg'),'x',1.35*e);D(bone.replace('UpLeg','Foot'),'x',-.40*e);D('LeftArm','z',.55*e);D('RightArm','z',-.55*e);read.legs[idx][0]=-1.15*e}
 }
 if(has('grab')||has('grab_both')||has('group_carry')){
  if(!hasG('grab')){const e=.75;for(const side of ['Left','Right']){D(side+'Arm','x',-1.05*e);D(side+'ForeArm','x',-.48*e)}}
 }
 if(has('wear_bib')){for(const side of ['Left','Right']){D(side+'Arm','x',-1.0);D(side+'ForeArm','x',-.75)}}
 if(has('carry_walk')||has('carry_run')||has('stilts_walk')){
  if(!hasG('carry')){D('LeftArm','x',-.45);D('RightArm','x',-.45);D('LeftForeArm','x',-.55);D('RightForeArm','x',-.55)}
 }
 const spread=stanceAt(o,t,moving);
 if(spread){
  for(const name of ['LeftUpLeg','RightUpLeg']){
   const leg=av.bones[name];
   const sign=Math.sign(leg.position.x);
   D(name,'z',sign*.55*spread);
   D(name.replace('UpLeg','Leg'),'z',sign*.45*bend*spread);
   D(name.replace('UpLeg','Foot'),'z',-sign*.55*spread);
  }
 }
 if(floorBend&&!spread){
  m.g.updateMatrixWorld(true);
  const sole=Math.min(...av.pose.legs.map(l=>l.userData.sole.matrixWorld.elements[13]));
  m.g.position.y+=(.012*scale-sole)*floorBend;
  m.g.updateMatrixWorld(true);
 }
 if((spread||o.underbote)&&!moving){
  m.g.updateMatrixWorld(true);
  const low=Math.min(...av.pose.legs.map(leg=>leg.userData.sole.matrixWorld.elements[13]));
  m.g.position.y+=.012*scale-low;
  m.g.updateMatrixWorld(true);
  if(o.underbote&&bend>0){
   const push=o.underbote==='line'||(o.underbote==='runner'&&t>=72);
   const shift=push?.12*smooth01(Math.max(0,Math.min(1,(t-(t<50?5:76))/2))):0;
   for(let i=0;i<2;i++){
    const target=m.g.localToWorld(new T.Vector3(i?-.065:.065,0,.10+shift));
    target.y=.22*scale;
    R.aimArm(av,i,target,bend);
   }
  }
 }
 if(has('idle')&&!moving){const sway=Math.sin(clock*1.1+o.id);D('Spine01','z',.018*sway);D('Head','y',.06*Math.sin(clock*.75+o.id))}
 // Expresiones deterministas para la instrumentación de pruebas (el GLB
 // conserva su rostro modelado; la boca abierta se aproxima con cabeceo).
 const blink=(clock+(o.id%11)*.29)%4.3,open=blink<.15?Math.max(.06,Math.abs(blink-.075)/.075):1;
 av.face.eyeGroups.forEach(eye=>eye.scale.y=open);
 const exertion=moving?Math.min(1,speed*.35):0,focus=has('pass_through_hoop')||has('duck_hoop')||has('hold_hoop_vertical')||has('pick')||has('crouch')||has('throw')||has('grab')?1:0;
 av.face.smile.scale.y=Math.max(.35,1-.55*focus-.35*exertion);
 av.face.breathingMouth.visible=exertion>.45&&!focus;
 av.face.smile.visible=!av.face.breathingMouth.visible;
 av.face.gazeGroups.forEach(g=>{g.position.x=.006*Math.sin(clock*.85+o.id);g.position.y=-.008*focus});
 av.face.brows.forEach((b,i)=>{const sign=i===0?-1:1;b.position.y=.073+.006*exertion;b.rotation.z=sign*(.10-.22*focus)});
 m.footHeight=0;
 m.motionReadout=read;
}

// Passes reuse the saved path and timing. Their airborne endpoints are in
 // front of the participants at chest height, instead of at floor level.
 // The trajectory is an illustrative arc rather than a physics simulation.
 function passAnchor(player,other,t,seconds,ballScale=1,chest=false){
  const pos=toWorld(basePositionAt(player,t)),target=toWorld(basePositionAt(other,t)),s=player.scale||1;
  const dx=target.x-pos.x,dz=target.z-pos.z,dist=Math.hypot(dx,dz);
  const facing=dist>.001?Math.atan2(dx,dz):pathFacing(player,t,seconds);
  const running=chest&&player.path?.length;
  const yaw=running?runChestYaw(pathFacing(player,t,seconds),facing):facing;
  // El balón sale y llega por delante del cuerpo: la separación crece con el
  // tamaño del balón para que un balón gigante no atraviese al alumno.
  // Reservar flexión de codo en los pases de pecho, incluso durante la respiración.
  const reach=(running ? .145 : chest ? .21 : .27)*s+.30*(ballScale-1)+.18;
  return {x:pos.x+Math.sin(yaw)*reach,z:pos.z+Math.cos(yaw)*reach,y:.84*s};
 }
 function runChestYaw(course,target){
  const turn=Math.atan2(Math.sin(target-course),Math.cos(target-course));
  return course+Math.max(-.72,Math.min(.72,turn*.55));
 }
 function activePassSegment(ball){
  if(ball.passSequence?.length){
   const t=progress*100;
   for(let i=0;i<ball.passSequence.length;i++){
    const s=ball.passSequence[i];
    if(t>=s.start&&t<=s.end)return {...s,state:'flight'};
    if(t<s.start)return i===0?{...s,state:'before'}:{...ball.passSequence[i-1],state:'after'};
   }
   return {...ball.passSequence.at(-1),state:'after'};
  }
  if(ball.passLink)return {from:ball.passLink.from,to:ball.passLink.to,start:ball.start??0,end:ball.end??100,state:'single'};
  return null;
 }
 function posePassParticipants(ball,seconds,players){
  const seg=activePassSegment(ball);if(!seg)return;
  const source=players.get(seg.from),target=players.get(seg.to);
  if(!source||!target)return;
  const start=seg.start/100,end=seg.end/100,fade=.9/seconds;
  // Lanzador: mantiene el gesto de lanzamiento durante todo el vuelo y lo
  // suelta después; el receptor adopta la recepción progresivamente. Ambos
  // se miran. El resto de participantes sigue el balón con la mirada.

  const roles=[[source,target,1-smooth01((progress-end)/fade)],[target,source,smooth01((end-progress)/fade)]];
  for(const [player,other,weight] of roles){
   const model=models.get(player.id),active=activeCues(player,progress*100);
   const moving=player.path.length&&progress>(player.start??0)/100&&progress<(player.end??0)/100;
   if(!model?.pose||weight<=0||moving||active.some(c=>c.action!=="idle")||
      objects.some(o=>o.carryCues?.some(c=>(c.player===player.id||c.coPlayer===player.id)&&progress*100>=c.from&&progress*100<c.to)))continue;
   const a=basePositionAt(player,progress),b=basePositionAt(other,progress),dx=b.x-a.x,dz=b.y-a.y;
   if(Math.hypot(dx,dz)>.001){
    const yaw=Math.atan2(dx,dz),delta=((yaw-model.g.rotation.y+3*Math.PI)%(2*Math.PI))-Math.PI;
    model.g.rotation.y+=delta*weight;
   }
   for(let i=0;i<2;i++){
    const arm=model.pose.arms[i];
    arm.rotation.x+=(-1.32-arm.rotation.x)*weight;
    arm.rotation.z+=((i===0?.34:-.34)-arm.rotation.z)*weight;
    arm.userData.joint.rotation.x+=(-.48-arm.userData.joint.rotation.x)*weight;
   }
  }
 }
 // Usar el balón ya animado de este fotograma. En varios pases simultáneos
 // cada observador atiende al más cercano, sin acumular giros.
 function trackPasses(players,flights,seconds){
  if(!flights.length)return;
  for(const [id,p] of players){
   const model=models.get(id);
   if(!model?.pose||flights.some(f=>f.seg.from===id||f.seg.to===id)||
      activeCues(p,progress*100).some(c=>c.action!=='idle')||
      (p.path.length&&progress>(p.start??0)/100&&progress<(p.end??100)/100))continue;
   const a=model.g.position;
   const best=flights.reduce((u,v)=>a.distanceToSquared(u.pos)<=a.distanceToSquared(v.pos)?u:v);
   const {pos,seg}=best;
   const w=smooth01(Math.min(progress-seg.start/100,seg.end/100-progress)*seconds/.24);
   const dx=pos.x-a.x,dz=pos.z-a.z;
   const yaw=Math.atan2(dx,dz)-model.g.rotation.y;
   const delta=Math.atan2(Math.sin(yaw),Math.cos(yaw));
   model.g.rotation.y+=delta*.55*w;
   const turn=Math.max(-.55,Math.min(.55,delta*.45))*w;
   if(model.avatar){
    const R=window.StudioRealistic;
    R.delta(model.avatar,'Head','y',turn);
    R.delta(model.avatar,'Head','x',w*Math.max(-.30,Math.min(.35,Math.atan2(1.4*(p.scale||1)-pos.y,Math.hypot(dx,dz)))));
   }else model.pose.head.rotation.y+=turn;
  }
 }
 function chestPass(ball,players){
  if(ball.kind!=='balon'||!ball.passSequence?.length||ball.carryCues?.length||ball.shotLink||ball.shotSequence?.length)return false;
  const seq=ball.passSequence,ids=[...new Set(seq.flatMap(s=>[s.from,s.to]))];
  if(ids.length<2||ids.length>4||ids.some(id=>!players.has(id)||!models.get(id)?.real))return false;
  if(seq.some((s,i)=>s.from===s.to||!(s.start>=0&&s.end>s.start&&s.end<=100)||
   (i&&(seq[i-1].to!==s.from||seq[i-1].end>s.start||
    (seq[i-1].from!==s.to&&seq[i-1].end===s.start)))))return false;
  const group=ids.map(id=>players.get(id));
  if(group.every(p=>!p.path?.length))return ids.length===2;
  if(!group.every(p=>p.path?.length===1&&!p.closed&&p.path[0].at==null&&
   (p.start??0)===0&&(p.end??100)===100&&Math.hypot(p.path[0].x-p.x,p.path[0].y-p.y)>1))return false;
  // Separación mínima en todo el recorrido, incluidas las diagonales.
  return group.every((p,i)=>group.slice(i+1).every(q=>{
   const x=q.x-p.x,y=q.y-p.y,dx=q.path[0].x-p.path[0].x-x,dy=q.path[0].y-p.path[0].y-y;
   const t=Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy||1)));
   return Math.hypot(x+t*dx,y+t*dy)>40;
  }));
 }
 function relayYaw(seq,id,t,course,players,seconds){
  const events=seq.filter(s=>s.from===id||s.to===id);
  const next=events.find(s=>t<=s.end)||events.at(-1),prev=events[events.indexOf(next)-1];
  const pos=basePositionAt(players.get(id),t/100);
  const angle=s=>{
   const q=basePositionAt(players.get(s.from===id?s.to:s.from),t/100);
   return runChestYaw(course,Math.atan2(q.x-pos.x,q.y-pos.y));
  };
  if(!prev||t>=next.start||next.start<=prev.end)return angle(next);
  const f=(t-prev.end)/(next.start-prev.end);
  return angle(prev)+(angle(next)-angle(prev))*f*f*(3-2*f);
 }
 function passTiming(t,start,end,seconds){
  const elapsed=(t-start)*seconds/100,left=(end-t)*seconds/100;
  const fade=x=>smooth01(Math.max(0,Math.min(1,x)));
  return {release:1-fade(elapsed/.34),receive:1-fade(left/.48),
   look:fade((elapsed+.5)/.5)*fade((left+.5)/.5)};
 }
 // Retroceso al pecho al recibir y preparación antes de soltar.
 // Se conservan los instantes y puntos de contacto del plan original.
 function chestDraw(sequence,t,seconds){
  const last=sequence.filter(s=>s.end<=t).at(-1);
  const next=sequence.find(s=>s.start>=t);
  if(sequence.some(s=>s.start<=t&&t<=s.end))return 0;
  const left=next?(next.start-t)*seconds/100:Infinity;
  const elapsed=last?(t-last.end)*seconds/100:Infinity;
  const pulse=x=>x>=1?0:.065*Math.sin(Math.PI*x)**2;
  if(left+elapsed<.68)return pulse(elapsed/(left+elapsed))*Math.min(1,(left+elapsed)/.32);
  return pulse(left/.36)+pulse(elapsed/.32);
 }
 function passLoad(sequence,id,t,seconds){
  let load=0,drive=0;
  const pulse=(dt,width)=>Math.abs(dt)>=width?0:Math.cos(dt*Math.PI/(2*width))**2;
  for(const seg of sequence){
   const out=(t-seg.start)*seconds/100,inc=(t-seg.end)*seconds/100;
   if(seg.from===id){load=Math.max(load,pulse(out+.18,.18));drive=Math.max(drive,pulse(out,.25))}
   if(seg.to===id)load=Math.max(load,pulse(inc-.09,.15));
  }
  return {drop:.026+.032*load,shift:.032*drive-.012*load};
 }
 const passSoles=new WeakMap();
 function soleFit(points){
  if(points.length<8)return null;
  let lo=Infinity,hi=-Infinity;
  for(const {z} of points){lo=Math.min(lo,z);hi=Math.max(hi,z)}
  if(!(hi-lo>.08&&hi-lo<.40))return null;
  const mid=(lo+hi)/2;
  const sample=angle=>{
   const c=Math.cos(angle),s=Math.sin(angle);
   let heel=Infinity,toe=Infinity;
   for(const v of points){
    const y=v.y*c-v.z*s;
    if(v.z<mid)heel=Math.min(heel,y);else toe=Math.min(toe,y);
   }
   return {angle,height:-Math.min(heel,toe),gap:toe-heel};
  };
  let a=-.95,b=.95;
  for(let i=0;i<14;i++){
   const m=(a+b)/2;
   if(sample(m).gap>0)a=m;else b=m;
  }
  const fit=sample((a+b)/2);
  return Math.abs(fit.gap)<.003&&fit.height>.012&&fit.height<.18?fit:null;
 }
 function shoeProfile(p,foot,ankle,orientation,front,scale){
  if(passSoles.has(foot))return passSoles.get(foot);
  const points=[],turn=orientation.clone().multiply(foot.getWorldQuaternion(new T.Quaternion()).invert());
  p.g.updateMatrixWorld(true);
  p.g.traverse(mesh=>{
   if(!mesh.isSkinnedMesh||!mesh.getVertexPosition)return;
   const {skinIndex:ids,skinWeight:weights}=mesh.geometry.attributes;
   if(!ids||!weights)return;
   const selected=mesh.skeleton.bones.map(b=>b===foot||b.parent===foot);
   if(!selected.some(Boolean))return;
   const v=new T.Vector3();
   for(let i=0;i<ids.count;i++){
    let weight=0;
    for(const key of ['getX','getY','getZ','getW'])if(selected[ids[key](i)])weight+=weights[key](i);
    if(weight<.7)continue;
    mesh.getVertexPosition(i,v);
    v.applyMatrix4(mesh.matrixWorld).sub(ankle).applyQuaternion(turn).divideScalar(scale);
    if(v.y<.10)points.push({mesh,i,y:v.y,z:v.dot(front)});
   }
  });
  const fit=soleFit(points);
  if(fit)passSoles.set(foot,fit);
  return fit;
 }
 function legClearance(vertical,horizontal,length){
  const limit=length*.985;
  return Math.max(0,vertical-Math.sqrt(Math.max(0,limit*limit-horizontal*horizontal)));
 }
 function passStride(distance,opposite){
  const period=1.48,contact=.34;
  const phase=((distance/period+(opposite ? .5:0))%1+1)%1;
  const u=Math.max(0,(phase-contact)/(1-contact));
  // En apoyo, compensar exactamente el avance del cuerpo. En vuelo
  // recuperar toda la zancada sin discontinuidad de velocidad.
  // La recuperación horizontal termina con velocidad y aceleración nulas en el suelo.
  const recovery=u*u*u*(10+u*(-15+6*u)-1.5*(1-u)**3*(1-2*u));
  const forward=period*(contact/2-phase+recovery);
  const wave=Math.sin(Math.PI*u)**2;
  return {forward,lift:wave*(.235+.095*Math.sin(2*Math.PI*u)),
   pitch:.58*wave*(1-u),planted:phase<=contact};
 }
 function passFeet(p,front,stance){
  const rig=p.avatar.bones,scale=p.g.scale.x;
  const pos=b=>b.getWorldPosition(new T.Vector3()),rot=b=>b.getWorldQuaternion(new T.Quaternion());
  const side=new T.Vector3(front.z,0,-front.x),down=new T.Vector3(0,-1,0);
  const move=front.clone().multiplyScalar(stance.shift*scale);
  move.y=-stance.drop*scale;
  const plans=[],legs=[];
  let extra=0;
  for(const name of ['Left','Right']){
   const hip=rig[name+'UpLeg'],knee=rig[name+'Leg'],foot=rig[name+'Foot'];
   const sole=p.pose.legs.map(l=>l.userData.sole).find(n=>n&&n.parent===foot);
   if(!hip||!knee||!foot||!sole)return;
   const h=pos(hip),k=pos(knee),ankle=pos(foot),axis=pos(sole).sub(ankle);
   const a=h.distanceTo(k),b=k.distanceTo(ankle),height=axis.length();
   if(height<.001)return;
   const orientation=new T.Quaternion().setFromUnitVectors(axis.normalize(),down).multiply(rot(foot));
   const sign=h.clone().sub(p.g.position).dot(side)<0?-1:1;
   const step=stance.stride!=null?passStride(stance.stride,name==='Right'):null;
   const f=p.g.position.clone().addScaledVector(side,sign*(step ? .09 : .135)*scale)
    .addScaledVector(front,(step?step.forward:sign*.065)*scale);
   const fit=shoeProfile(p,foot,ankle,orientation,front,scale);
   if(fit)orientation.premultiply(new T.Quaternion().setFromAxisAngle(side,fit.angle));
   f.y=fit?fit.height*scale:height;
   if(step){
    orientation.premultiply(new T.Quaternion().setFromAxisAngle(side,step.pitch));
    f.y+=step.lift*scale;
   }
   h.add(move);
   extra=Math.max(extra,legClearance(h.y-f.y,Math.hypot(h.x-f.x,h.z-f.z),a+b));
   legs.push({hip,knee,foot,h,f,a,b,orientation});
  }
  // Ambas piernas deben alcanzar sus apoyos con la misma altura de pelvis.
  if(extra>.12*scale)return;
  move.y-=extra;
  for(const {hip,knee,foot,h,f,a,b,orientation} of legs){
   h.y-=extra;
   const line=f.clone().sub(h),d=line.length();
   if(d>=a+b||d<=Math.abs(a-b))return;
   line.normalize();
   const along=(a*a-b*b+d*d)/(2*d);
   const bend=front.clone().addScaledVector(line,-front.dot(line)).normalize();
   const joint=h.addScaledVector(line,along).addScaledVector(bend,Math.sqrt(Math.max(0,a*a-along*along)));
   plans.push({hip,knee,foot,joint,f,orientation});
  }
       const orient=(bone,q)=>{
        if(!p.avatar.deltaBases)p.avatar.deltaBases=new Map();
        if(!p.avatar.deltaBases.has(bone))p.avatar.deltaBases.set(bone,bone.quaternion.clone());
        bone.quaternion.copy(rot(bone.parent).invert().multiply(q)).normalize();
        bone.updateMatrixWorld(true);
       };
       const aim=(bone,child,goal)=>{
        const origin=pos(bone);
        const turn=new T.Quaternion().setFromUnitVectors(pos(child).sub(origin).normalize(),goal.clone().sub(origin).normalize());
        orient(bone,turn.multiply(rot(bone)));
       };
  p.g.position.add(move);p.g.updateMatrixWorld(true);
  for(const leg of plans){
   aim(leg.hip,leg.knee,leg.joint);
   aim(leg.knee,leg.foot,leg.f);
   orient(leg.foot,leg.orientation);
  }
 }
 function readyOffset(reach,w){
  const rest=1-Math.max(0,Math.min(1,w));
  return {forward:.56*reach*rest,down:.34*reach*rest};
 }
 function chestPose(ball,players,seconds){
  if(!chestPass(ball,players))return;
  const seg=activePassSegment(ball),item=models.get(ball.id);
  if(!seg||!item)return;
  const timing=passTiming(progress*100,seg.start,seg.end,seconds);
  const a=models.get(seg.from),b=models.get(seg.to);
  const scale=ball.scale||1;
  const center=item.g.getWorldPosition(new T.Vector3());center.y+=.12*scale;
  const ids=[...new Set(ball.passSequence.flatMap(s=>[s.from,s.to]))];
  for(const id of ids){
   const actor=models.get(id),other=actor===a?b:a;
   const w=actor===a?timing.release:actor===b?timing.receive:0;
   const dir=other.g.position.clone().sub(actor.g.position);
   if(dir.lengthSq()<.001)continue;
   const player=players.get(id);
   const running=player.path?.length>0;
   const facing=Math.atan2(dir.x,dir.z);
   const course=running?pathFacing(player,progress,seconds):facing;
   const yaw=running?relayYaw(ball.passSequence,id,progress*100,course,players,seconds):facing;
   actor.g.rotation.y=course;
   if(running){
    const twist=yaw-course;
    for(const bone of ['Spine02','Spine01','Spine'])window.StudioRealistic.delta(actor.avatar,bone,'y',twist/3);
    const gaze=Math.atan2(center.x-actor.g.position.x,center.z-actor.g.position.z)-yaw;
    window.StudioRealistic.delta(actor.avatar,'Head','y',Math.max(-.65,Math.min(.65,Math.atan2(Math.sin(gaze),Math.cos(gaze))))*timing.look);
   }
   actor.g.updateMatrixWorld(true);
   const head=actor.avatar.bones.Head;
   if(head&&timing.look){
    const delta=center.clone().sub(head.getWorldPosition(new T.Vector3()));
    const pitch=Math.atan2(-delta.y,Math.hypot(delta.x,delta.z));
    window.StudioRealistic.delta(actor.avatar,'Head','x',Math.max(-.32,Math.min(.4,pitch))*timing.look);
   }
   if(running){
    const scale=actor.g.scale.x;
    const stride=pathState(player,progress).d*unit/scale+((Number(player.id)||0)%7)*.027*1.48;
    const speed=pathState(player,1).d*unit/(scale*seconds);
    if(speed>=1.35&&speed<=2.65){
     const drop=.045+.022*Math.cos(4*Math.PI*(stride/1.48-.17));
     passFeet(actor,new T.Vector3(Math.sin(course),0,Math.cos(course)),{stride,drop,shift:0});
    }
   }else passFeet(actor,new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)),passLoad(ball.passSequence,actor===a?seg.from:seg.to,progress*100,seconds));
   const tangent=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
   const front=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
   const shoulders=actor.pose.arms.map(arm=>arm.getWorldPosition(new T.Vector3()));
   const first=shoulders[0].clone().sub(shoulders[1]).dot(tangent)<0?-1:1;
   for(const [k,arm] of actor.pose.arms.entries()){
    const origin=shoulders[k],elbow=arm.userData.joint.getWorldPosition(new T.Vector3());
    const reach=origin.distanceTo(elbow)+elbow.distanceTo(arm.userData.tip.getWorldPosition(new T.Vector3()));
    const goal=center.clone().addScaledVector(tangent,(k?-first:first)*.092*scale).addScaledVector(front,-.069*scale);
    const d=origin.distanceTo(goal);
    if(d>reach*.995)goal.lerp(origin,1-reach*.995/d);
    // Mezclar después de limitar el alcance para que el balón lejano
    // no arrastre los brazos al empezar la anticipación.
    if(w<1){
     const offset=readyOffset(reach,w);
     goal.lerp(origin,1-w).addScaledVector(front,offset.forward);
     goal.y-=offset.down;
    }
    for(let n=0;n<6;n++){
     const hit=window.StudioRealistic.aimArm(actor.avatar,k,goal,1);
     if(!hit?.ok||hit.distance<.003)break;
    }
   }
  }
 }
 function passPose(ball,m,seconds,players){
  const seg=activePassSegment(ball);if(!seg)return;
  const source=players.get(seg.from),target=players.get(seg.to);
  if(!source||!target)return;
  const start=seg.start/100,end=seg.end/100;
  if(!(end>start))return;
  // Posesión: mientras un alumno transporta el balón (carryCues activo), lo
  // gobierna el agarre de manos; el vuelo solo aplica entre posesiones.
  if(ball.carryCues?.length){
   const st=carryState(ball,progress);
   if(st.held)return;
  }
  const k=Math.max(0,Math.min(1,(progress-start)/(end-start)));
  const height=flyableRadius(ball);
  // Arco proporcional al tamaño del balón y a la distancia: un balón gigante
  // necesita volar alto para no atravesar cuerpos ni obstáculos bajos.
  const bScale=ball.scale||1,chest=chestPass(ball,players);
  function heldAnchor(holder,other){
   const pos=passAnchor(holder,other,progress,seconds,bScale,chest);
   if(chest){
    const base=toWorld(basePositionAt(holder,progress));
    if(holder.path?.length){
     const course=pathFacing(holder,progress,seconds);
     const yaw=relayYaw(ball.passSequence,holder.id,progress*100,course,players,seconds);
     const radius=Math.hypot(pos.x-base.x,pos.z-base.z);
     pos.x=base.x+radius*Math.sin(yaw);pos.z=base.z+radius*Math.cos(yaw);
    }
    const dx=pos.x-base.x,dz=pos.z-base.z;
    const pull=chestDraw(ball.passSequence,progress*100,seconds)*(holder.scale||1);
    const f=Math.min(.25,pull/Math.max(.001,Math.hypot(dx,dz)));
    pos.x-=dx*f;pos.z-=dz*f;pos.y-=pull*.28;
   }
   return pos;
  }
  if(seg.state==='before'||(seg.state==='single'&&progress<=start)){
   // Antes de la primera recogida el balón descansa en el suelo en su
   // posición (no flota junto al pasador).
   if(ball.carryCues?.length){
    const firstPickup=Math.min(...ball.carryCues.map(c=>c.from));
    if(progress*100<firstPickup){
     const rest=toWorld(basePositionAt(ball,progress));
     m.g.position.set(rest.x,0,rest.z);return;
    }
   }
   const anchor=heldAnchor(source,target);
   m.g.position.set(anchor.x,Math.max(height*.4,anchor.y+(chest?0:height*.12)),anchor.z);return;
  }
  if(seg.state==='after'||(seg.state==='single'&&progress>=end)){
   const anchor=heldAnchor(target,source);
   m.g.position.set(anchor.x,Math.max(height*.4,anchor.y+(chest?0:height*.12)),anchor.z);return;
  }
  const a=passAnchor(source,target,start,seconds,bScale,chest),b=passAnchor(target,source,end,seconds,bScale,chest);
  const arc=Math.min(1.6,Math.max(.35+height*1.1,Math.hypot(b.x-a.x,b.z-a.z)*.11));
  if(seg.state==='flight'){
   m.g.position.set(a.x*(1-k)+b.x*k,Math.max(height*.4,a.y*(1-k)+b.y*k+4*arc*k*(1-k)),a.z*(1-k)+b.z*k);
  }else{
   const sourceGround=toWorld(basePositionAt(source,start)),targetGround=toWorld(basePositionAt(target,end));
   const q=toWorld(basePositionAt(ball,progress));
   m.g.position.set(q.x+(a.x-sourceGround.x)*(1-k)+(b.x-targetGround.x)*k,
    Math.max(height*.4,a.y*(1-k)+b.y*k+4*arc*k*(1-k)),
    q.z+(a.z-sourceGround.z)*(1-k)+(b.z-targetGround.z)*k);
  }
  if(m.spin)m.spin.rotation.set(k*Math.PI*4,0,k*Math.PI*.7);
 }
 // Lanzamientos encadenados: estados deterministas por segmento —
 // reposo → agarre (manos del lanzador) → vuelo → impacto (derribe por
 // proximidad) → rebote y rodadura → reposo hasta el siguiente segmento.
 function shotSequencePose(ball,m,byId,seconds){
  const seq=ball.shotSequence;
  if(!Array.isArray(seq)||!seq.length||!m)return;
  const t=progress*100,r=flyableRadius(ball);
  // Segmento en curso: el último cuyo inicio ya pasó.
  let idx=-1;
  for(let i=0;i<seq.length;i++)if(t>=seq[i].heldFrom)idx=i;
  if(idx<0){const rest=toWorld(basePositionAt(ball,0));m.g.position.set(rest.x,0,rest.z);return}
  const seg=seq[idx];
  const thrower=byId.get(seg.from),goal=byId.get(seg.goal);
  if(!thrower||!goal)return;
  const arrival=TARGET_ARRIVAL[goal.kind]??0;
  const dest=toWorld(basePositionAt(goal,(seg.end)/100));
  const land={x:dest.x+seg.landing[0],z:dest.z+seg.landing[1]};
  const hit=Math.hypot(seg.landing[0],seg.landing[1])<SHOT_HIT_RADIUS;
  if(t<seg.heldTo){
   // Agarre: el material en las manos del lanzador (sincronizado con la
   // recogida y la orientación; sigue al alumno si se desplaza con él).
   const anchor=passAnchor(thrower,goal,progress,seconds,r*2);
   m.g.position.set(anchor.x,Math.max(r*.4,.92),anchor.z);
   return;
  }
  if(t<seg.start)return;
  if(t<seg.end){
   const k=(t-seg.start)/(seg.end-seg.start);
   const a=passAnchor(thrower,goal,seg.start/100,seconds,r*2);
   const arc=Math.min(1.6,Math.max(.35+r*1.1,Math.hypot(land.x-a.x,land.z-a.z)*.11));
   m.g.position.set(a.x+(dest.x-a.x)*k,Math.max(arrival*.3,.92*(1-k)+4*arc*k*(1-k)+(arrival-.36)*k),a.z+(dest.z-a.z)*k);
   if(m.spin)m.spin.rotation.x=k*Math.PI*4;
   return;
  }
  // Impacto y física de caída: rebote y rodadura deterministas hasta el
  // reposo definitivo en el punto de caída del segmento.
  shotSequenceImpact(goal,byId,t,seg.end,hit,dest,land);
  const k=t-seg.end;
  if(k<1.2){const d=k/1.2;m.g.position.set(dest.x+(land.x-dest.x)*d,arrival*(1-d),dest.z+(land.z-dest.z)*d);return}
  const bounce=(height,duration)=>Math.abs(Math.sin(Math.min(1,(k-1.2)/duration)*Math.PI))*height;
  if(k<3)m.g.position.set(land.x,bounce(.16*r*8,1.8),land.z);
  else if(k<4.4)m.g.position.set(land.x,bounce(.05*r*8,1.4),land.z);
  else m.g.position.set(land.x,0,land.z);
 }
 // Derribe por proximidad real: el primer impacto a menos de HIT_RADIUS
 // derriba el objetivo en la dirección del vuelo; los fallos no lo mueven.
 function shotSequenceImpact(goal,byId,t,end,hit,dest,land){
  if(t<end||!hit)return;
  const model=models.get(goal.id);
  if(!model?.g)return;
  if(model.g.userData.knocked)return;
  model.g.userData.knocked=true;
  // Caída rápida (el derribe es un suceso puntual, no un gesto lento): se
  // completa en ~1,5 puntos de la escena con un pequeño rebote.
  const k=Math.max(0,Math.min(1,(t-end)/1.5));
  const yaw=Math.atan2(land.x-dest.x,land.z-dest.z)+Math.PI;
  const fall=1.42,bounce=Math.sin(Math.min(1,k)*Math.PI)*.08;
  model.g.rotation.set(Math.min(1,k*1.06)*(fall+bounce),yaw,0);
 }
 function shotPose(ball,m,byId){
  const source=byId.get(ball.shotLink.from),goal=byId.get(ball.shotLink.goal);
  if(!source||!goal||!m)return;
  const start=(ball.start??0)/100,end=(ball.end??100)/100,foot=ball.shotLink.style==="kick";
  if(!(end>start))return;
  const dest=toWorld(basePositionAt(goal,end)),s=source.scale||1,r=flyableRadius(ball);
  const arrival=TARGET_ARRIVAL[goal.kind]??0;
  const a=toWorld(basePositionAt(source,start)),p=toWorld(basePositionAt(source,Math.min(progress,start)));
  const yaw=Math.atan2(dest.x-a.x,dest.z-a.z),offset=(foot?.50:.30)*s;
  const dx=Math.sin(yaw)*offset,dz=Math.cos(yaw)*offset;
  const actor=models.get(source.id),cue=(source.motionCues||[]).find(c=>progress*100>=c.from&&progress*100<c.to&&c.action===ball.shotLink.style);
  if(actor?.pose&&cue)actor.g.rotation.y=yaw;
  const h=foot?0:Math.max(0,.84*s-r);
  // El material PERMANECE en su posición de reposo hasta el instante del
  // lanzamiento (nunca sigue al lanzador antes de tiempo: la fase «antes»
  // de un saque de portería también tiene el balón apoyado en su sitio).
  const rest=toWorld(basePositionAt(ball,Math.min(progress,start)));
  if(progress<=start){m.g.position.set(rest.x,0,rest.z);return}
  // Impacto y persistencia: al terminar el vuelo, el material cae al suelo
  // en un punto determinista próximo al objetivo (dispersión por índice,
  // sin desapariciones ni apilamiento) y permanece ahí hasta el final.
  if(progress>=end){
   const sc=shotLanding(ball,goal,r);
   const drop=Math.min(1,(progress-end)/Math.max(.001,.04));
   const lx=dest.x+sc.x,lz=dest.z+sc.z;
   m.g.position.set(dest.x+(lx-dest.x)*drop,arrival*(1-drop),dest.z+(lz-dest.z)*drop);
   m.g.rotation.y=yaw;
   goal.shotYaw=yaw;
   shotImpact(goal,byId,progress,end);
   return;
  }
  const k=(progress-start)/(end-start),q=toWorld(basePositionAt(ball,progress));
  m.g.position.set(q.x+dx*(1-k),Math.max(arrival*.3,h*(1-k)+(foot?.08:.36)*4*k*(1-k)+(arrival-.36)*k),q.z+dz*(1-k));
  m.g.rotation.y=yaw;if(m.spin)m.spin.rotation.x=k*Math.PI*5;
 }
 // Punto de caída determinista alrededor del objetivo: los materiales se
 // dispersan (por índice) en lugar de apilarse en el punto de impacto.
 function shotLanding(ball,goal,radius){
  const n=(ball.id||0),ang=n*2.399963;
  const d=(.25+(n%3)*.14)+radius*.6;
  return {x:Math.cos(ang)*d,z:Math.sin(ang)*d};
 }
 // Reacción del objetivo al impacto: los objetivos derribables (cono, chino,
 // diana) caen en la dirección del vuelo; los fijos (portería, canasta, red)
 // vibran brevemente. Capacidad universal de cualquier shotLink.
 function shotImpact(goal,byId,progress,end){
  const model=models.get(goal.id);
  if(!model)return;
  const k=Math.max(0,Math.min(1,(progress-end)/Math.max(.001,.06)));
  const dir=goal.shotYaw;
  if(dir===undefined)return;
  if(['cono','chino','diana','saquito'].includes(goal.kind)){
   // Caída con un pequeño rebote, en la dirección del impacto.
   const fall=1.42,bounce=k<1?Math.sin(k*Math.PI)*.08:0;
   model.g.rotation.set(Math.min(1,k*1.06)*(fall+bounce),dir,0);
  }else if(k<1){
   model.g.rotation.x=Math.sin(k*Math.PI)*.10;
  }
 }
 function draw(){
  if(!active||!renderer)return;
  applyQuality();
  const ids=new Set(objects.map(o=>o.id));
  for(const [id,m] of models)if(!ids.has(id)){disposeModel(m);models.delete(id)}
  const seconds=Math.max(1,Math.min(180,Number(controls.querySelector('[data-duration]').value)||6));
  for(const o of objects){
   let m=models.get(o.id);
   const roleColor=freeRole(o);
   const tint=roleColor==="X"?"#777777":roleColor==="F"?"#ffbb00":roleColor?(roleColor==="P"?"#ff210d":"#007aff"):o.color;
   if(m&&m.key!==o.kind+'|'+tint+'|'+JSON.stringify(o.props||{})){disposeModel(m);models.delete(o.id);m=null}
   if(!m){m=model(tint===o.color?o:{...o,color:tint});models.set(o.id,m)}
   const p=positionAt(o,progress),q=toWorld(p),a=positionAt(o,Math.max(0,progress-.001)),b=positionAt(o,Math.min(1,progress+.001));
   const moving=progress>=(o.start??0)/100&&progress<(o.end??100)/100&&(Math.hypot(b.x-a.x,b.y-a.y)>.0001||(o.kind==='alumno'&&!o.path.some(q=>Number.isInteger(q.at))&&points(o).some((p,i,pts)=>i&&Math.hypot(p.x-pts[i-1].x,p.y-pts[i-1].y)>.0001)));
   m.g.position.set(q.x,0,q.z);m.g.scale.setScalar(o.scale||1);
   m.g.rotation.set(0,-(o.angle||0)*Math.PI/180,0);if(m.spin)m.spin.rotation.set(0,0,0);if(m.ring&&!o.carryCues?.length)m.ring.rotation.x=-Math.PI/2;
   if(o.kind==='alumno'&&o.path.length)m.g.rotation.y=pathFacing(o,progress,seconds);
   if(o.kind==='alumno'&&!moving&&o.relayFacing)m.g.rotation.y=-o.angle*Math.PI/180;
   if(m.real&&o.kind==='alumno'){
    const fx=Math.sin(m.g.rotation.y),fz=Math.cos(m.g.rotation.y);
    for(const ball of objects){
     if((ball.kind!=="balon"&&!floorTool(ball))||ball.carryCues?.length!==1)continue;
     const c=ball.carryCues[0],t=progress*100;
     if(c.player!==o.id)continue;
     const anchor=toWorld(Math.abs(t-c.from)<=Math.abs(t-c.to)?ball:carryCenter(o,c,c.to/100,objects));
     const dx=anchor.x-q.x,dz=anchor.z-q.z;
     const back=floorBallStance(ball,o,t,seconds,dx*fx+dz*fz-(floorTool(ball)?.radius||0),dx*fz-dz*fx,o.scale||1);
     if(back){m.g.position.x-=fx*back;m.g.position.z-=fz*back;break}
    }
   }
   if(m.pose){if(m.real)poseRealistic(m,o,moving,seconds);else posePupil(m,o,moving,seconds)}
  }
  const players=new Map(objects.filter(o=>o.kind==='alumno').map(o=>[o.id,o]));
  // Facing stationary partners are detected once per scene; looking at the
  // other child adds attention without altering any saved positions/actions.
  if(!interactionPairs)interactionPairs=stationaryPairs([...players.values()]);
  for(const pair of interactionPairs)for(let i=0;i<2;i++){
   const a=models.get(pair[i]),b=models.get(pair[1-i]);
   if(!a?.pose||!b?.pose)continue;
   const dx=b.g.position.x-a.g.position.x,dz=b.g.position.z-a.g.position.z;
   const delta=((Math.atan2(dx,dz)-a.g.rotation.y+3*Math.PI)%(2*Math.PI))-Math.PI;
   if(Math.abs(delta)<.65){a.pose.head.rotation.y=delta*.52-a.pose.head.rotation.y*.15;
    for(const eye of a.pose.gazeGroups)eye.position.x=.018*Math.sin(delta)}
  }
  const flights=[];
  for(const ball of objects)if(flyableKind(ball.kind)&&(ball.passLink||ball.passSequence?.length)){
   posePassParticipants(ball,seconds,players);
   const model=models.get(ball.id);
   passPose(ball,model,seconds,players);
   const seg=activePassSegment(ball);
   if(seg&&progress>seg.start/100&&progress<seg.end/100&&!carryState(ball,progress).held)
    flights.push({seg,pos:model.g.position});
  }
  trackPasses(players,flights,seconds);
  // Anticipación de trayectorias: el receptor se acerca al punto de caída y
  // los compañeros próximos se recolocan (capacidad general del motor).
  for(const ball of objects)if(flyableKind(ball.kind)&&(ball.passLink||ball.passSequence?.length)){
   const seg=activePassSegment(ball);if(!seg||seg.state==='after')continue;
   const source=players.get(seg.from),target=players.get(seg.to);
   if(!source||!target)continue;
   const end=seg.end/100,ballModel=models.get(ball.id);
   const landing=ballModel?{x:ballModel.g.position.x,z:ballModel.g.position.z}:null;
   const anchor=passAnchor(target,source,end,seconds,ball.scale||1);
   const k=seg.state==='flight'?Math.max(0,Math.min(1,(progress-seg.start/100)/Math.max(.001,end-seg.start/100))):0;
   const receiver=models.get(target.id);
   if(receiver?.pose&&receiver.g.position&&!chestPass(ball,players)){
    const dx=anchor.x-receiver.g.position.x,dz=anchor.z-receiver.g.position.z,d=Math.hypot(dx,dz);
    if(d>.05){
     const step=Math.min(.5,d*.55)*k;
     receiver.g.position.x+=dx/d*step;receiver.g.position.z+=dz/d*step;
    }
    // El receptor mira al balón mientras lo espera.
    if(ballModel){
     const yaw=Math.atan2(ballModel.g.position.x-receiver.g.position.x,ballModel.g.position.z-receiver.g.position.z);
     receiver.g.rotation.y=yaw;
    }
   }
   // Recolocación colectiva: los compañeros del receptor se abren hacia la
   // trayectoria sin acumularse en el punto de caída.
   if(landing){
    for(const [pid,player] of players){
     if(pid===seg.from||pid===seg.to||ball.passSequence?.some(s=>s.from===pid||s.to===pid)&&chestPass(ball,players))continue;
     const model=models.get(pid);
     if(!model?.pose)continue;
     const px=model.g.position.x,pz=model.g.position.z;
     const distL=Math.hypot(px-landing.x,pz-landing.z);
     if(distL>2.6||distL<.01)continue;
     // Se desplazan lateralmente respecto a la caída para cubrir espacio,
     // no hacia el mismo punto (evita acumulaciones y solapamientos).
     const dirx=(px-landing.x)/distL,dirz=(pz-landing.z)/distL;
     const open=.25*k;
     model.g.position.x+=dirx*open;model.g.position.z+=dirz*open;
    }
   }
  }
  const byId=new Map(objects.map(o=>[o.id,o]));
  for(const ball of objects)if(ball.shotLink)shotPose(ball,models.get(ball.id),byId);
  for(const ball of objects)if(ball.shotSequence)shotSequencePose(ball,models.get(ball.id),byId,seconds);
  // Update all players first, then attach held material to the articulated hand.
  scene.updateMatrixWorld(true);
  for(const o of objects){
   if(!o.carryCues?.length)continue;
   const state=carryState(o,progress),held=state.held,m=models.get(o.id);
   if(!held||!m){
    // Entre entregas, el aro de la cueva sigue vertical en su sitio,
    // apoyado en el suelo, sin desaparecer ni tumbarse.
    if(o.kind==='aro'&&m&&(o.carryCues||[]).some(cc=>{
      const p=objects.find(x=>x&&x.id===cc.player&&x.kind==='alumno');
      return p&&(p.motionCues||[]).some(c=>c.action==='hold_hoop_vertical'&&c.from<=cc.to&&c.to>=cc.from);
    })){
     const s=o.scale||1,own=toWorld({x:o.x,y:o.y});
     m.g.position.set(own.x,(.45+.02-.05)*s,own.z);
     m.g.rotation.set(0,m.g.userData.holdYaw??0,0);
     if(m.ring){m.ring.rotation.x=0;m.ring.rotation.z=0}
    }
    continue;
   }
   const carrier=models.get(held.player.id);
   if(!carrier?.pose)continue;
   const arm=carrier.pose.arms[1],joint=arm.userData.joint;
   const carryCue=activeSkill(held.player,progress*100)||activeCues(held.player,progress*100).find(c=>["pick","crouch","throw","catch","arms","jump","grab","grab_both","strike","racket_strike","interact_net_goal","wear_bib","group_carry"].includes(c.action));
   const carryAction=carryCue?.action;
   if(o.kind==='aro'&&carryAction==='hold_hoop_vertical'){
    // El aro se sostiene en su posición de pizarra —la calle del corredor—,
    // vertical, apoyado en el suelo y perpendicular a quien lo sostiene: la
    // abertura queda en el plano de carrera para atravesarla, y el portador,
    // junto al aro, llega a él con las manos.
    const s=o.scale||1,own=toWorld({x:o.x,y:o.y});
    // El portador se gira hacia el aro que sostiene y el aro queda
    // perpendicular a su mirada: la abertura mira a la calle del corredor.
    const yaw=Math.atan2(own.x-carrier.g.position.x,own.z-carrier.g.position.z);
    carrier.g.rotation.y=yaw;
    m.g.position.set(own.x,(.45+.02-.05)*s,own.z);
    m.g.rotation.set(0,yaw+Math.PI/2,0);
    m.g.userData.holdYaw=yaw+Math.PI/2;
    if(m.ring){m.ring.rotation.x=0;m.ring.rotation.z=0}
    gripVerticalHoop(carrier,m.ring);
    if(panel.dataset.inspectCarry==='1'){
     // Diagnóstico genérico: distancia real entre las manos y el aro.
     const hands=[carrier.pose.arms[0],carrier.pose.arms[1]].map(a=>a.userData.tip.getWorldPosition(new T.Vector3()));
     const center=m.ring.getWorldPosition(new T.Vector3()),r=.45*s;
     const gaps=hands.map(h=>hoopGripDistance(m.ring,h)),contact=Math.max(...gaps);
     (panel.dataset.hoopContact=panel.dataset.hoopContact||'[]');
     try{const list=JSON.parse(panel.dataset.hoopContact);list.push({id:o.id,carrier:held.player.id,contact:+contact.toFixed(3),hands:gaps.map(v=>+v.toFixed(3)),dist:+Math.min(...hands.map(h=>Math.hypot(h.x-center.x,h.y-center.y,h.z-center.z))).toFixed(3),r:+r.toFixed(3),hand:hands[1].toArray().map(v=>+v.toFixed(2)).join(','),center:center.toArray().map(v=>+v.toFixed(2)).join(','),carrierPos:carrier.g.position.toArray().map(v=>+v.toFixed(2)).join(','),yaw:+carrier.g.rotation.y.toFixed(2)});panel.dataset.hoopContact=JSON.stringify(list.slice(-40))}catch(e){}
    }
    continue;
   }
   if(o.kind==='aro'&&m.ring)m.ring.rotation.x=-Math.PI/2;
   if(o.kind==='aro'&&carryAction==='hoop_spin'){
    const s=held.player.scale||1,elapsed=(progress-held.cue.from/100)*seconds,phase=elapsed*5.2+(o.id%3)*.7;
    const tilt=Math.sin(phase)*.62,rock=Math.cos(phase)*.62;
    m.g.position.set(carrier.g.position.x+Math.sin(phase)*.055*s,.54*s+.025*Math.abs(Math.sin(phase))*s,carrier.g.position.z+Math.cos(phase)*.055*s);
    m.g.rotation.set(tilt,carrier.g.rotation.y,rock);
    continue;
   }
   if(bounceableKind(o.kind)&&['bounce','dribble'].includes(carryAction)){
    const p=carrier.g.position,yaw=carrier.g.rotation.y,s=held.player.scale||1;
    const cue=carryCue;
    const elapsed=(progress-cue.from/100)*seconds,pulse=((elapsed*1.75)%1+1)%1;
    const k=(progress*100-held.cue.from)/(held.cue.to-held.cue.from),blend=smooth01(Math.min(k*10,(1-k)*10));
    const start=toWorld(state.rest),end=toWorld(basePositionAt(held.player,held.cue.to/100)),base=o.underbote==='roll'?p:k<.1?start:k>.9?end:p;
    const foot=carryAction==='dribble';
    const forward=(foot?.53+.17*Math.sin(pulse*Math.PI*2):.28)*s,side=(foot?.10*Math.cos(pulse*Math.PI*2):.30)*s;
    const x=p.x+Math.sin(yaw)*forward+Math.cos(yaw)*side,z=p.z+Math.cos(yaw)*forward-Math.sin(yaw)*side;
    const handBounce=carryAction==='bounce';
    if(handBounce&&carrier.avatar){
     const shoulder=arm.getWorldPosition(new T.Vector3());
     const reach=shoulder.distanceTo(joint.getWorldPosition(new T.Vector3()))+joint.getWorldPosition(new T.Vector3()).distanceTo(arm.userData.tip.getWorldPosition(new T.Vector3()));
     const down=.57+.48*Math.sin(Math.PI*pulse)**2;
     const target=new T.Vector3(-.37,-down,.43).normalize().multiplyScalar(.96*reach);
     target.applyAxisAngle(new T.Vector3(0,1,0),yaw).add(shoulder);
     window.StudioRealistic.aimArm(carrier.avatar,1,target,blend);
     carrier.g.updateMatrixWorld(true);
    }
    const hand=foot?null:arm.userData.tip.getWorldPosition(new T.Vector3());
    // At the high point the upper surface of the ball meets the hand;
    // at the low point the ball rests on the court.
    const ballScale=o.scale||1;
    const high=foot?0:Math.max(0,hand.y-.23*ballScale-.035*s);
    const height=foot?0:high*(handBounce?1-4*Math.min(pulse,1-pulse)**2:Math.abs(2*pulse-1)**.78);
    const px=foot?x:hand.x,pz=foot?z:hand.z;
    m.g.position.set(base.x+(px-base.x)*blend,height*blend,base.z+(pz-base.z)*blend);
    m.g.rotation.y=yaw;
    if(m.spin)m.spin.rotation.set(foot?elapsed*5:elapsed*2,0,0);
    continue;
   }
   if(!['pick','crouch','throw','catch','arms','jump','grab','grab_both','strike','racket_strike','interact_net_goal','wear_bib','group_carry'].includes(carryAction)){
    const w=smooth01(Math.min((progress*100-held.cue.from)*seconds/100/.24,(held.cue.to-progress*100)*seconds/100/.24));
    arm.rotation.x+=(-.44-arm.rotation.x)*w;arm.rotation.z+=(.10-arm.rotation.z)*w;joint.rotation.x+=(-.86-joint.rotation.x)*w;carrier.g.updateMatrixWorld(true);
   }
   if(held.cue.coPlayer!==undefined){
    const partner=models.get(held.cue.coPlayer);
    if(partner?.real&&carrier.real&&window.StudioRealistic?.aimArm&&pairPhase(o,held.player.id,progress*100,seconds))continue;
    if(partner?.pose){
     const w=smooth01(Math.min((progress*100-held.cue.from)*seconds/100/.24,(held.cue.to-progress*100)*seconds/100/.24));
     // Agarre cooperativo: los dos brazos de ambos compañeros se dirigen a
     // la carga y dominan el swing del ciclo de carrera (peso alto y ambos
     // brazos), de modo que las manos sostienen de verdad la pica compartida.
     for(const pModel of [carrier,partner]){
      for(let ai=0;ai<2;ai++){
       const pArm=pModel.pose.arms[ai],pJoint=pArm.userData.joint;
       const target=-.55-ai*.12;
       pArm.rotation.x+=(target-pArm.rotation.x)*Math.max(.88,w);
       pArm.rotation.z+=((ai===0?-.30:.30)-pArm.rotation.z)*Math.max(.88,w);
       pJoint.rotation.x+=(-.6-pJoint.rotation.x)*Math.max(.88,w);
      }
      pModel.g.updateMatrixWorld(true);
     }
     const hA=carrier.pose.arms[1].userData.tip.getWorldPosition(new T.Vector3());
     const hB=partner.pose.arms[1].userData.tip.getWorldPosition(new T.Vector3());
     const mid=hA.add(hB).multiplyScalar(.5);
     const k=(progress*100-held.cue.from)/(held.cue.to-held.cue.from);
     const blend=smooth01(Math.min(1,Math.max(0,(progress*100-held.cue.from)*seconds/100/.40),Math.max(0,(held.cue.to-progress*100)*seconds/100/.40)));
     const ground=toWorld(k<.5?state.rest:carryCenter(held.player,held.cue,held.cue.to/100,objects));
     m.g.position.set(ground.x+(mid.x-ground.x)*blend,Math.max(0,(mid.y+.115*(o.scale||1))*blend),ground.z+(mid.z-ground.z)*blend);
     m.g.rotation.y=Math.atan2(partner.g.position.x-carrier.g.position.x,partner.g.position.z-carrier.g.position.z);
     continue;
    }
   }
   // Material transportado en pareja (p. ej. la pica de La Mudanza): se
   // alinea horizontalmente con el compañero, a la altura de las manos de
   // ambos, formando la superficie sobre la que viaja la carga compartida.
   const partnerCue=objects.flatMap(o=>(o.carryCues||[])).find(c=>c.coPlayer!==undefined&&progress*100>=c.from&&progress*100<c.to&&(c.coPlayer===held.player.id||c.player===held.player.id));
   if(partnerCue&&o.kind==='pica'){
    const partner=models.get(partnerCue.coPlayer===held.player.id?partnerCue.player:partnerCue.coPlayer);
    if(partner?.pose){
     const handA=arm.userData.tip.getWorldPosition(new T.Vector3());
     const handB=partner.pose.arms[1].userData.tip.getWorldPosition(new T.Vector3());
     const mid=handA.clone().add(handB).multiplyScalar(.5);
     m.g.position.copy(mid);
     m.g.quaternion.setFromEuler(new T.Euler(0,Math.atan2(handA.x-handB.x,handA.z-handB.z),Math.PI/2,"YXZ"));
     continue;
    }
   }
   const hand=arm.userData.tip.getWorldPosition(new T.Vector3());
    // Los modelos esféricos tienen el origen en el suelo, no en el centro.
    // Para sujeción simple se usa la altura superior de la geometría 3D
    // escalada: colocar el centro en el hueso hundiría la mano en el balón.
   const transfer=directGrip(o,held.cue,progress*100,seconds);
   let shared=false;
   if(transfer){
    const a=models.get(transfer.from),b=models.get(transfer.to);
    if(a?.pose&&b?.pose){
     const left=a.pose.arms[1].userData.tip.getWorldPosition(new T.Vector3());
     const right=b.pose.arms[1].userData.tip.getWorldPosition(new T.Vector3());
     hand.copy(left).lerp(right,transfer.mix);
     const yaw=a.g.rotation.y,d=b.g.rotation.y-yaw;
     m.g.rotation.y=yaw+Math.atan2(Math.sin(d),Math.cos(d))*transfer.mix;
     shared=true;
    }
   }
   const k=(progress*100-held.cue.from)/(held.cue.to-held.cue.from);
   const blend=shared?1:smooth01(Math.min(1,Math.max(0,(progress*100-held.cue.from)*seconds/100/.40),Math.max(0,(held.cue.to-progress*100)*seconds/100/.40)));
   const ground=toWorld(k<.5?state.rest:carryCenter(held.player,held.cue,held.cue.to/100,objects));
   const floor=toWorld(basePositionAt(held.player,progress));
   const base=blend<1?ground:floor;
    if(!shared)m.g.rotation.y=carrier.g.rotation.y;
    let gripHeight=.12*(o.scale||1);
    if(LudoCatalog.material(o.kind)?.model==='sphere'){
     m.g.position.set(0,0,0);m.g.updateMatrixWorld(true);
     const bounds=new T.Box3().setFromObject(m.g);
     if(Number.isFinite(bounds.max.y)&&bounds.max.y>0)gripHeight=bounds.max.y;
    }
   m.g.position.set(base.x+(hand.x-base.x)*blend,Math.max(0,hand.y-gripHeight)*blend,base.z+(hand.z-base.z)*blend);
   let rimTilt=-Math.PI/2;
   if(carrier.real&&["aro","pica"].includes(o.kind)&&!o.passSequence?.length&&
      o.carryCues.some((a,i,list)=>{
       const b=list[i+1];
       return b&&(a===held.cue||b===held.cue)&&a.to===b.from&&a.player!==b.player&&a.coPlayer==null&&b.coPlayer==null;
      })){
    const s=o.scale||1,yaw=carrier.g.rotation.y;
    const grip=hand.clone();
    if(o.kind==='aro'&&m.ring){
     const drop=Math.min(.26*s,Math.max(0,grip.y-.48*s));
     grip.addScaledVector(new T.Vector3(Math.sin(yaw),0,Math.cos(yaw)),Math.sqrt((.45*s)**2-drop**2));
     grip.y-=drop+.05*s;
     rimTilt=-Math.PI/2*(1-blend);
     m.ring.rotation.x=rimTilt;
    }else grip.y-=.045*s;
    m.g.rotation.y=yaw-Math.PI/2*blend;
    m.g.position.set(ground.x,0,ground.z).lerp(grip,blend);
   }
   if(shared&&window.StudioRealistic?.aimArm){
    const pair=[models.get(transfer.from),models.get(transfer.to)];
    if(pair.every(p=>p?.real&&p.avatar)){
     const axis=pair[1].g.position.clone().sub(pair[0].g.position);
     axis.y=0;
     if(axis.lengthSq()<1e-6)continue;
     axis.normalize();
     const yaw=Math.atan2(axis.x,axis.z),s=o.scale||1;
     const w=smooth01(Math.min(1,4*Math.min(transfer.mix,1-transfer.mix)));
     const center=pair[0].g.position.clone().lerp(pair[1].g.position,.5);
     const shoulders=pair.map((p,i)=>{
      const delta=yaw+i*Math.PI-p.g.rotation.y;
      p.g.rotation.y+=w*Math.atan2(Math.sin(delta),Math.cos(delta));
      p.g.updateMatrixWorld(true);
      return p.pose.arms[1].getWorldPosition(new T.Vector3());
     });
     center.y=Math.min(...shoulders.map(v=>v.y))-.13;
     const hoop=o.kind==='aro',rod=o.kind==='pica';
     const origin=center.clone();
     origin.y-=(hoop?.05:rod?.045:.12)*s;
     m.g.position.lerp(origin,w);
     const turn=yaw-m.g.rotation.y;
     m.g.rotation.y+=w*Math.atan2(Math.sin(turn),Math.cos(turn));
     if(hoop&&m.ring)m.ring.rotation.x=rimTilt*(1-w);
     for(const [i,p] of pair.entries()){
      const arm=p.pose.arms[1],joint=arm.userData.joint;
      const elbow=joint.getWorldPosition(new T.Vector3());
      const tip=arm.userData.tip.getWorldPosition(new T.Vector3());
      const reach=shoulders[i].distanceTo(elbow)+elbow.distanceTo(tip);
      const target=center.clone().addScaledVector(axis,(i?1:-1)*s*(rod?.035:hoop?.02:.115));
      if(hoop||rod){
       const tangent=new T.Vector3(axis.z,0,-axis.x);
       const offset=shoulders[i].clone().sub(center).dot(tangent);
       target.addScaledVector(tangent,(offset<0?-1:1)*(rod?.18:.45)*s);
      }
      const d=target.distanceTo(shoulders[i]);
      if(d>reach*.995)target.lerp(shoulders[i],1-reach*.995/d);
      window.StudioRealistic.aimArm(p.avatar,1,target,w);
     }
    }
   }
  }
  // Apuntar al balón una vez calculada su posición final en este fotograma.
  for(const ball of objects){
   if(ball.kind!=="balon"||ball.carryCues?.length!==1)continue;
   const player=players.get(ball.carryCues[0].player);
   const carrier=player&&models.get(player.id),item=models.get(ball.id);
   if(!carrier?.real||!item||!window.StudioRealistic?.aimArm)continue;
   const weight=floorBallPhase(ball,player,progress*100,seconds);
   if(!weight)continue;
   const cue=ball.carryCues[0];
   const elapsed=Math.min(progress*100-cue.from,cue.to-progress*100)*seconds/100;
   const scale=ball.scale||1;
   const center=item.g.getWorldPosition(new T.Vector3());
   center.y+=.12*scale;
   for(const [side,arm] of carrier.pose.arms.entries()){
    const shoulder=arm.getWorldPosition(new T.Vector3());
    const elbow=arm.userData.joint.getWorldPosition(new T.Vector3());
    const tip=arm.userData.tip.getWorldPosition(new T.Vector3());
    const reach=shoulder.distanceTo(elbow)+elbow.distanceTo(tip);
    const yaw=carrier.g.rotation.y;
    const axis=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    const sign=shoulder.clone().sub(carrier.g.position).dot(axis)<0?-1:1;
    const support=side===1&&elapsed>=0;
    // Acercar las manos por la parte superior, pasando a una sola mano.
    const normal=shoulder.clone().sub(center).normalize();
    normal.addScaledVector(axis,sign*.28).normalize();
    if(support)normal.lerp(new T.Vector3(0,1,0),1-weight).normalize();
    const target=center.clone().addScaledVector(normal,.115*scale);
    const distance=target.distanceTo(shoulder);
    if(distance>reach*.999)target.lerp(shoulder,1-reach*.999/distance);
    window.StudioRealistic.aimArm(carrier.avatar,side,target,support?1:weight);
    const contact=floorContactWeight(ball,player,progress*100,seconds);
    if(contact>0){
     for(let iteration=0;iteration<3;iteration++){
      const gap=arm.userData.tip.getWorldPosition(new T.Vector3()).distanceTo(target);
      if(gap<=.004)break;
      window.StudioRealistic.aimArm(carrier.avatar,side,target,contact);
     }
    }
    if(support){
     const delta=arm.userData.tip.getWorldPosition(new T.Vector3()).sub(center);
     const shift=floorGripShift(delta.length(),.115*scale,elapsed);
     item.g.position.addScaledVector(delta,shift);
     item.g.position.y=Math.max(0,item.g.position.y);
    }
   }
  }
  // El agarre del aro está en el borde próximo, el de la pica en el centro.
  for(const tool of objects){
   const shape=floorTool(tool);
   if(!shape)continue;
   const c=tool.carryCues[0],player=players.get(c.player),carrier=models.get(c.player),item=models.get(tool.id);
   if(!player||!carrier?.real||!item||!window.StudioRealistic?.aimArm||!floorBallPhase(tool,player,c.from,seconds)||!floorBallPhase(tool,player,c.to,seconds))continue;
   const t=progress*100,elapsed=Math.min(t-c.from,c.to-t)*seconds/100;
   if(elapsed<=0&&item.ring)item.ring.rotation.x=-Math.PI/2;
   if(elapsed<-.5)continue;
   const w=floorBallPhase(tool,player,t,seconds);
   if(!w&&elapsed<0)continue;
   const {radius,tube,height}=shape;
   const anchor=toWorld(t-c.from<c.to-t?tool:carryCenter(player,c,c.to/100,objects));
   const yaw=carrier.g.rotation.y,forward=new T.Vector3(Math.sin(yaw),0,Math.cos(yaw));
   const arm=carrier.pose.arms[1],tip=arm.userData.tip;
   const angle=-(tool.angle||0)*Math.PI/180;
   const axis=new T.Vector3(Math.cos(angle),0,-Math.sin(angle));
   // Altura de la muñeca sobre la palma del avatar v0.8.
   const palm=tool.kind==="chino" ? .042*(player.scale||1) : 0;
   const ground=new T.Vector3(anchor.x,height+tube+palm,anchor.z);
   const shoulder=arm.getWorldPosition(new T.Vector3());
   const offset=shoulder.clone().sub(ground);offset.y=0;
   const radial=offset.lengthSq()>1e-8?offset.normalize():forward.clone().negate();
   if(radius)ground.addScaledVector(radial,radius);
   else if(tool.kind!=="chino")ground.addScaledVector(axis,Math.max(-.35,Math.min(.35,shoulder.clone().sub(ground).dot(axis))));
   if(w){
    const elbow=arm.userData.joint.getWorldPosition(new T.Vector3());
    const reach=shoulder.distanceTo(elbow)+elbow.distanceTo(tip.getWorldPosition(new T.Vector3()));
    // Inclinar desde la columna manteniendo los pies en el suelo.
    const spine=carrier.avatar.bones.Spine;
    if(spine){
     const pivot=spine.getWorldPosition(new T.Vector3());
     const a=shoulder.clone().sub(pivot),b=ground.clone().sub(pivot);
     const turn=floorReachAngle(b.length(),a.length(),reach*.96,a.angleTo(b))*w;
     const normal=a.cross(b);
     if(turn>0&&normal.lengthSq()>1e-9){
      normal.normalize().applyQuaternion(spine.parent.getWorldQuaternion(new T.Quaternion()).invert());
      spine.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(normal,turn)).normalize();
      carrier.g.updateMatrixWorld(true);
      arm.getWorldPosition(shoulder);
     }
    }
    // Repartir el alcance restante sin alargar los brazos ni mover el suelo.
    const upper=carrier.avatar.bones.Spine01;
    const gap=shoulder.distanceTo(ground)-reach*.985;
    if(upper&&gap>0){
     const pivot=upper.getWorldPosition(new T.Vector3());
     const a=shoulder.clone().sub(pivot),b=ground.clone().sub(pivot);
     const turn=floorReachExtra(b.length(),a.length(),reach,a.angleTo(b),gap)*w*w;
     const normal=a.cross(b);
     if(turn>0&&normal.lengthSq()>1e-9){
      normal.normalize().applyQuaternion(upper.parent.getWorldQuaternion(new T.Quaternion()).invert());
      upper.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(normal,turn)).normalize();
      carrier.g.updateMatrixWorld(true);
      arm.getWorldPosition(shoulder);
     }
    }
    const target=ground.clone();
    if(palm&&elapsed>0)target.y+=.045*smooth01(Math.min(1,elapsed/.1));
    const targetDistance=target.distanceTo(shoulder);
    if(targetDistance>reach*.999)target.lerp(shoulder,1-reach*.999/targetDistance);
    for(let n=0;n<8;n++){
     const result=window.StudioRealistic.aimArm(carrier.avatar,1,target,w);
     if(!result?.ok||result.distance<.003||w<.98)break;
    }
   }
   if(palm&&(elapsed>=0||w)){
    const up=new T.Vector3(0,1,0);
    const side=forward.clone().cross(up);
    const orientation=new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(side,forward,up));
    const local=tip.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(orientation);
    const bases=carrier.avatar.deltaBases??=new Map();
    if(!bases.has(tip))bases.set(tip,tip.quaternion.clone());
    tip.quaternion.slerp(local,elapsed>=0?1:w);
    tip.updateMatrixWorld(true);
   }
   if(elapsed<=0){
    item.g.rotation.y=angle;
    continue;
   }
   const lift=smooth01(Math.min(1,elapsed/.4));
   const hand=tip.getWorldPosition(new T.Vector3());
   const gripTime=tool.kind==="chino"? 0.04 : 0.075;
   const grip=ground.clone().lerp(hand,smooth01(Math.min(1,elapsed/gripTime)));
   const initial=radius?Math.atan2(-radial.x,-radial.z):angle;
   const final=radius?yaw:yaw-Math.PI/2;
   const rotation=initial+lift*Math.atan2(Math.sin(final-initial),Math.cos(final-initial));
   item.g.rotation.y=rotation;
   const tilt=radius?lift*Math.PI*.27:0;
   if(item.ring)item.ring.rotation.x=-Math.PI/2-tilt;
   item.g.position.copy(grip);
   if(radius)item.g.position.addScaledVector(new T.Vector3(Math.sin(rotation),0,Math.cos(rotation)),radius*Math.cos(tilt));
   else{
    const along=(ground.x-anchor.x)*axis.x+(ground.z-anchor.z)*axis.z;
    item.g.position.addScaledVector(new T.Vector3(Math.cos(rotation),0,-Math.sin(rotation)),-along*(1-lift));
   }
   item.g.position.y=Math.max(0,grip.y-height-tube-palm)+radius*Math.sin(tilt);
  }
  // Una misma transformación para la carga y los cuatro puntos de contacto.
  for(const tool of objects){
   const c=tool.carryCues?.[0];
   if(!c)continue;
   const phase=pairPhase(tool,c.player,progress*100,seconds);
   if(!phase)continue;
   const pair=[models.get(c.player),models.get(c.coPlayer)],item=models.get(tool.id);
   if(!item||!pair.every(p=>p?.real)||!window.StudioRealistic?.aimArm)continue;
   const axis=pair[1].g.position.clone().sub(pair[0].g.position);
   axis.y=0;
   if(axis.lengthSq()<1e-6)continue;
   axis.normalize();
   const yaw=Math.atan2(axis.x,axis.z),{lift,weight}=phase;
   const center=pair[0].g.position.clone().lerp(pair[1].g.position,.5);
   const height=pairPoint(tool.kind,1,1)[1]*(tool.scale||1);
   const ground=toWorld(positionAt(tool,progress));
   item.g.position.set(ground.x,0,ground.z);
   item.g.position.x+=(center.x-ground.x)*lift;
   item.g.position.z+=(center.z-ground.z)*lift;
   item.g.position.y=Math.max(0,.92*Math.min(...pair.map(p=>p.g.scale.x))-height)*lift;
   const angle=-(tool.angle||0)*Math.PI/180;
   item.g.rotation.y=angle+weight*Math.atan2(Math.sin(yaw-angle),Math.cos(yaw-angle));
   item.g.updateMatrixWorld(true);
   for(const [i,p] of pair.entries()){
    const edge=i?1:-1,delta=yaw+i*Math.PI-p.g.rotation.y;
    p.g.rotation.y+=weight*Math.atan2(Math.sin(delta),Math.cos(delta));
    const forward=axis.clone().multiplyScalar(-edge);
    const stance=pairStance(tool.kind,tool.scale||1,p.g.scale.x,lift);
    const desired=item.g.position.clone().addScaledVector(forward,-stance);
    desired.y=p.g.position.y;
    p.g.position.lerp(desired,weight);
    p.g.updateMatrixWorld(true);
    const shoulders=p.pose.arms.map(arm=>arm.getWorldPosition(new T.Vector3()));
    const tangent=new T.Vector3(Math.cos(item.g.rotation.y),0,-Math.sin(item.g.rotation.y));
    const first=shoulders[0].clone().sub(shoulders[1]).dot(tangent)<0?-1:1;
    const targets=[first,-first].map(side=>item.g.localToWorld(new T.Vector3(...pairPoint(tool.kind,side,edge))));
    if(lift<1){
     const near=weight*smooth01(Math.min(1,(1-lift)*3));
     for(const target of targets){
      if(tool.kind==="colchoneta")target.y+=.038*(tool.scale||1)*near;
      if(tool.kind==="pelota_gigante"){
       const local=item.g.worldToLocal(target);
       local.y=.375+.17*near;
       local.z=edge*Math.sqrt(.375**2-local.x**2-(local.y-.375)**2);
       item.g.localToWorld(local);
      }
     }
    }
    const mat=pairMatBlend(tool.kind,item.g.position.y,tool.scale||1);
    if(mat>0){
     // Mantener las dos manos sobre el canto, alineadas con los hombros.
     for(const [k,target] of targets.entries()){
      const x=item.g.worldToLocal(shoulders[k].clone()).x;
      const local=item.g.worldToLocal(target);
      local.x+=(Math.sign(local.x)*Math.max(.115,Math.min(.31,Math.abs(x)))-local.x)*mat;
      local.y+=(.09-local.y)*mat;
      item.g.localToWorld(local);
     }
    }
    const spine=p.avatar.bones.Spine;
    if(spine){
     const pivot=spine.getWorldPosition(new T.Vector3());
     const arms=p.pose.arms.map((arm,k)=>{
      const elbow=arm.userData.joint.getWorldPosition(new T.Vector3());
      const reach=elbow.distanceTo(shoulders[k])+elbow.distanceTo(arm.userData.tip.getWorldPosition(new T.Vector3()));
      const a=shoulders[k].clone().sub(pivot),b=targets[k].clone().sub(pivot);
      return {x:a.dot(forward),y:a.y,tx:b.dot(forward),ty:b.y,cross:a.sub(b).dot(tangent),reach};
     });
     const turn=pairLean(arms,.32*mat)*weight;
     if(turn>0){
      const normal=new T.Vector3(forward.z,0,-forward.x);
      normal.applyQuaternion(spine.parent.getWorldQuaternion(new T.Quaternion()).invert());
      if(!p.avatar.deltaBases)p.avatar.deltaBases=new Map();
      if(!p.avatar.deltaBases.has(spine))p.avatar.deltaBases.set(spine,spine.quaternion.clone());
      spine.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(normal,turn)).normalize();
      p.g.updateMatrixWorld(true);
     }
    }
    // Afinar el alcance con los hombros reales una vez aplicada la flexión.
    const upper=p.avatar.bones.Spine01;
    if(upper&&lift<1){
     const pivot=upper.getWorldPosition(new T.Vector3());
     const constraints=p.pose.arms.map((arm,k)=>{
      const a=arm.getWorldPosition(new T.Vector3()),elbow=arm.userData.joint.getWorldPosition(new T.Vector3());
      const reach=a.distanceTo(elbow)+elbow.distanceTo(arm.userData.tip.getWorldPosition(new T.Vector3()));
      const b=targets[k].clone().sub(pivot);
      a.sub(pivot);
      return {x:a.dot(forward),y:a.y,tx:b.dot(forward),ty:b.y,cross:a.sub(b).dot(tangent),reach};
     });
     const turn=Math.min(.38+.12*mat,pairLean(constraints))*weight*smooth01(Math.min(1,(1-lift)*3));
     if(turn>0){
      const normal=new T.Vector3(forward.z,0,-forward.x);
      normal.applyQuaternion(upper.parent.getWorldQuaternion(new T.Quaternion()).invert());
      if(!p.avatar.deltaBases)p.avatar.deltaBases=new Map();
      if(!p.avatar.deltaBases.has(upper))p.avatar.deltaBases.set(upper,upper.quaternion.clone());
      upper.quaternion.premultiply(new T.Quaternion().setFromAxisAngle(normal,turn)).normalize();
      p.g.updateMatrixWorld(true);
     }
    }
    // Descender la pelvis manteniendo los tobillos y la orientación de los pies.
    if(mat>0){
     const rig=p.avatar.bones;
     const pos=b=>b.getWorldPosition(new T.Vector3());
     const rot=b=>b.getWorldQuaternion(new T.Quaternion());
     const legs=['Left','Right'].map(side=>[rig[side+'UpLeg'],rig[side+'Leg'],rig[side+'Foot']]);
     const lower=Math.max(...p.pose.arms.map((arm,k)=>{
      const shoulder=pos(arm),elbow=pos(arm.userData.joint);
      const reach=shoulder.distanceTo(elbow)+elbow.distanceTo(pos(arm.userData.tip));
      return pairMatDrop(shoulder.y-targets[k].y,Math.hypot(shoulder.x-targets[k].x,shoulder.z-targets[k].z),reach);
     }))*mat*weight;
     if(lower>0&&legs.every(chain=>chain.every(Boolean))){
      const plans=legs.map(([hip,knee,foot])=>{
       const h=pos(hip),k=pos(knee),f=pos(foot);
       const a=h.distanceTo(k),b=k.distanceTo(f);
       h.y-=lower;k.y-=lower;
       const axis=f.clone().sub(h),length=axis.length();
       if(length<=Math.abs(a-b)+.001||length>=a+b)return null;
       axis.normalize();
       const along=(a*a-b*b+length*length)/(2*length);
       const plane=k.sub(h);
       plane.addScaledVector(axis,-plane.dot(axis));
       if(plane.lengthSq()<1e-8)return null;
       const joint=h.addScaledVector(axis,along).addScaledVector(plane.normalize(),Math.sqrt(Math.max(0,a*a-along*along)));
       return {hip,knee,foot,joint,f,orientation:rot(foot)};
      });
      if(plans.every(Boolean)){
       const orient=(bone,q)=>{
        if(!p.avatar.deltaBases)p.avatar.deltaBases=new Map();
        if(!p.avatar.deltaBases.has(bone))p.avatar.deltaBases.set(bone,bone.quaternion.clone());
        bone.quaternion.copy(rot(bone.parent).invert().multiply(q)).normalize();
        bone.updateMatrixWorld(true);
       };
       const aim=(bone,child,goal)=>{
        const origin=pos(bone);
        const turn=new T.Quaternion().setFromUnitVectors(pos(child).sub(origin).normalize(),goal.clone().sub(origin).normalize());
        orient(bone,turn.multiply(rot(bone)));
       };
       p.g.position.y-=lower;
       p.g.updateMatrixWorld(true);
       for(const plan of plans){
        aim(plan.hip,plan.knee,plan.joint);
        aim(plan.knee,plan.foot,plan.f);
        orient(plan.foot,plan.orientation);
       }
      }
     }
    }
    for(const [k,arm] of p.pose.arms.entries()){
     const shoulder=arm.getWorldPosition(new T.Vector3()),elbow=arm.userData.joint.getWorldPosition(new T.Vector3());
     const reach=shoulder.distanceTo(elbow)+elbow.distanceTo(arm.userData.tip.getWorldPosition(new T.Vector3()));
     const target=targets[k],d=shoulder.distanceTo(target);
     if(d>reach*.999)target.lerp(shoulder,1-reach*.999/d);
     for(let iteration=0;iteration<6;iteration++){
      const hit=window.StudioRealistic.aimArm(p.avatar,k,target,weight);
      if(weight<.99||!hit?.ok||hit.distance<.003)break;
     }
    }
   }
  }
  for(const ball of objects)if(ball.passSequence?.length)chestPose(ball,players,seconds);
  // Ensayo optativo de IK: inactivo en la aplicación normal. Los objetivos
  // son puntos reales de la malla, no desplazamientos fijados por juego.
  if(panel.dataset.experimentalReach==='1'){
   const results=[];
   for(const material of objects){
    const model=models.get(material.id);if(!model||!material.carryCues?.length)continue;
    for(const cue of material.carryCues){
     if(cue.coPlayer!==undefined)continue;
     const player=objects.find(o=>o.id===cue.player&&o.kind==='alumno'),carrier=models.get(cue.player);
     if(!player||!carrier?.real)continue;
     const t=progress*100,pick=activeCues(player,t).find(c=>c.action==='pick'&&
      ((c.from<=cue.from&&cue.from<c.to)||(c.from<cue.to&&cue.to<=c.to)));
     const held=t>=cue.from&&t<cue.to;
     if(!held&&!pick)continue;
     let weight=1;
     if(pick&&t<cue.from)weight=smooth01((t-pick.from)/Math.max(1,cue.from-pick.from));
     if(pick&&t>=cue.to)weight=1-smooth01((t-cue.to)/Math.max(1,pick.to-cue.to));
     for(let side=0;side<2;side++){
      scene.updateMatrixWorld(true);
      const shoulder=carrier.pose.arms[side].getWorldPosition(new T.Vector3());
      const hit=LudoEngine.kinematics.surfaceContact({root:model.g,point:shoulder,THREE:T});
      const result=hit.point?StudioRealistic.aimArm(carrier.avatar,side,hit.point,weight):{ok:false,reason:hit.error};
      results.push({actor:player.id,material:material.id,side,...result});
     }
    }
   }
   panel.dataset.experimentalReachResult=JSON.stringify(results);
  }
  if(["auto","follow","close","pair","orbit","group"].includes(cameraChoice.value))updateCamera();
  updateVenueVisibility();updateContactShadows();
  const home=objects.some(o=>savedMode(o)==="home");
  let ring=scene.getObjectByName("chase-home-zone");
  if(home&&!ring){
   ring=new T.Group();ring.name="chase-home-zone";scene.add(ring);
   const disk=(geo,color,y)=>{
    const part=new T.Mesh(geo,new T.MeshBasicMaterial({color,side:T.DoubleSide,toneMapped:false}));
    part.rotation.x=-Math.PI/2;part.position.y=y;ring.add(part)
   };
   disk(new T.CircleGeometry(2.45,96),0x079950,.035);
   disk(new T.RingGeometry(2.32,2.45,96),0xffffff,.046);
   disk(new T.RingGeometry(2.17,2.23,96),0xbaff40,.045);
   for(let j=0;j<8;j++){
    const a=j*Math.PI/4;
    const cone=new T.Mesh(new T.ConeGeometry(.15,.43,12),new T.MeshBasicMaterial({color:0xffb400,toneMapped:false}));
    cone.position.set(2.45*Math.cos(a),.24,2.45*Math.sin(a));ring.add(cone)
   }
  }
  if(ring)ring.visible=home;
  let tagHome=panel.querySelector(".zoneName");
  if(home&&!tagHome){
   tagHome=document.createElement("span");tagHome.className="zoneName";tagHome.textContent="REFUGIO";
   tagHome.style.cssText="position:absolute;pointer-events:none;transform:translate(-50%,-50%);background:#004d32;color:white;font:900 13px system-ui;letter-spacing:1px;border:2px solid white;padding:4px 9px;border-radius:8px";panel.append(tagHome)
  }
  if(tagHome)tagHome.hidden=!home;
  if(home){
   const anchor=new T.Vector3(0,.1,2.38).project(camera);
   tagHome.style.left=(.5+.5*anchor.x)*100+"%";tagHome.style.top=(.5-.5*anchor.y)*100+"%";
  }
  renderer.autoClear=true;renderer.render(scene,camera);
  // Las marcas siguen al alumno también al cambiar de cámara.
  const slots=chaseNumbers(objects,progress),placed=[];
  for(const o of objects){
   const m=models.get(o.id),role=freeRole(o);
   if(!m)continue;
   if(!role){m.roleTag?.remove();m.roleTag=null;continue}
   const hunter=role==="P";
   const protectedNow=home&&!hunter&&Math.hypot(m.g.position.x,m.g.position.z)<=2.45;
   if(!m.roleTag){
    m.roleTag=document.createElement("span");panel.append(m.roleTag);
   }
   const el=m.roleTag;
   if(el.dataset.role!==role||protectedNow){
    el.dataset.role=role;
    el.style.cssText="position:absolute;pointer-events:none;transform:translate(-50%,-100%);border:2px solid white;box-shadow:0 2px 6px #0008;color:white;font:900 14px system-ui;"+(hunter?"z-index:5;background:#dc200b;border-radius:6px;padding:2px 7px":"background:#005fd1;border-radius:50%;width:10px;height:10px");
   }
   if(role==="X"||role==="F")el.style.cssText="position:absolute;pointer-events:none;transform:translate(-50%,-100%);border:2px solid white;padding:2px 6px;border-radius:8px;font:bold 13px system-ui;color:#111;background:"+(role==="F"?"#ffcf40":"#ccc");
   if(protectedNow){el.dataset.role="safe";el.style.cssText="position:absolute;pointer-events:none;transform:translate(-50%,-100%);background:#baff40;color:#08351c;font:bold 12px system-ui;padding:3px 6px;border-radius:9px;border:1px solid white"}
   const label=protectedNow?"✓ A salvo":role==="F"?"Ⅱ":role==="X"?"×":hunter?"▼ P"+(slots.get(o.id)??o.id):"";
   if(el.textContent!==label)el.textContent=label;
   const pt=new T.Vector3(m.g.position.x,1.92,m.g.position.z).project(camera);
   const left=(.5+.5*pt.x)*panel.clientWidth;
   let top=(.5-.5*pt.y)*panel.clientHeight;
   if(hunter){
    while(placed.some(([x,y])=>Math.abs(x-left)<74&&Math.abs(y-top)<29))top-=30;
    placed.push([left,top]);
   }
   el.style.left=left+"px";el.style.top=top+"px";
  }

  panel.dataset.drawCalls=String(renderer.info.render.calls);
  const heights=[...models.values()].filter(m=>m.pose).map(m=>m.footHeight);
  panel.dataset.minFootHeight=String(heights.length?Math.min(...heights):0);
  panel.dataset.maxFootHeight=String(heights.length?Math.max(...heights):0);
  // Optional test instrumentation checks actual transformed shoe vertices,
  // not just the analytic support value. No extra vertex work in normal playback.
  if(panel.dataset.inspectPositions==="1")panel.dataset.positions=JSON.stringify(objects.map(o=>{
   const m=models.get(o.id);let size=null;
   try{const b=new T.Box3().setFromObject(m.g);size=[+(b.max.x-b.min.x).toFixed(3),+(b.max.y-b.min.y).toFixed(3),+(b.max.z-b.min.z).toFixed(3)]}catch(e){}
   return {kind:o.kind,id:o.id,position:m.g.position.toArray(),...(size?{size}:{}),rot:[+m.g.rotation.x.toFixed(3),+m.g.rotation.y.toFixed(3),+m.g.rotation.z.toFixed(3)]};}));
  if(panel.dataset.inspectBallSkill==="1")panel.dataset.ballSkillPositions=JSON.stringify(objects.filter(o=>o.kind==="balon"&&o.carryCues?.length).map(o=>{const p=models.get(o.id).g.position;return {id:o.id,x:p.x,y:p.y,z:p.z}}));
  if(panel.dataset.inspectShot==="1")panel.dataset.shotPositions=JSON.stringify(objects.filter(o=>o.shotLink).map(o=>{const p=models.get(o.id).g.position;return {id:o.id,x:p.x,y:p.y,z:p.z}}));
  if(panel.dataset.inspectPass==="1")panel.dataset.passPositions=JSON.stringify(objects.filter(o=>o.passLink).map(o=>{const p=models.get(o.id).g.position;return {id:o.id,x:p.x,y:p.y,z:p.z}}));
  if(panel.dataset.inspectCarry==='1')panel.dataset.carryPose=JSON.stringify(objects.filter(o=>o.carryCues?.length).map(o=>{const m=models.get(o.id),c=carryState(o,progress).held;return {id:o.id,kind:o.kind,carrier:c?c.player.id:null,ring:m.ring?[m.ring.rotation.x,m.ring.rotation.y,m.ring.rotation.z]:null,position:m.g.position.toArray(),yaw:m.g.rotation.y,axis:m.g.getWorldDirection?m.g.getWorldDirection(new T.Vector3()).toArray():null}}));
  if(panel.dataset.inspectFeet==="1"){
   const actual=[];
   for(const m of models.values())if(m.pose){
    let bottom=Infinity;
    for(const leg of m.pose.legs){
     if(m.real&&leg.userData.sole){bottom=Math.min(bottom,leg.userData.sole.matrixWorld.elements[13]);continue}
     leg.userData.tip.traverse(n=>{
      if(!n.isMesh)return;
      const p=n.geometry.getAttribute("position"),e=n.matrixWorld.elements;
      for(let i=0;i<p.count;i++)bottom=Math.min(bottom,e[1]*p.getX(i)+e[5]*p.getY(i)+e[9]*p.getZ(i)+e[13]);
     });
    }
    actual.push(bottom);
   }
   panel.dataset.actualFootMin=String(actual.length?Math.min(...actual):0);
   panel.dataset.actualFootMax=String(actual.length?Math.max(...actual):0);
  }
  if(panel.dataset.inspectDirector==="1")panel.dataset.cameraPose=JSON.stringify({position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),span:camera.top});
  if(panel.dataset.inspectMotion==="1")panel.dataset.motionPose=JSON.stringify([...models.values()].filter(m=>m.pose).map(m=>{const raw={arms:m.pose.arms.map(a=>[a.rotation.x,a.rotation.z,a.userData.joint.rotation.x,a.userData.tip.rotation.x]),legs:m.pose.legs.map(l=>[l.rotation.x,l.userData.joint.rotation.x]),head:m.pose.head.rotation.y,feet:m.footHeight};if(m.motionReadout){m.motionReadout.arms.forEach((a,i)=>a.forEach((v,j)=>{if(v)raw.arms[i][j]=v}));m.motionReadout.legs.forEach((l,i)=>l.forEach((v,j)=>{if(v)raw.legs[i][j]=v}))}return raw}));
  // Test optativo del rig realmente renderizado, sin usar motionReadout aproximado.
  if(panel.dataset.inspectRig==="1")panel.dataset.rigPose=JSON.stringify([...models.entries()].filter(([,m])=>m.real&&m.pose).map(([id,m])=>({id,arms:m.pose.arms.map(a=>({quaternion:a.quaternion.toArray(),hand:a.userData.tip.getWorldPosition(new T.Vector3()).toArray()}))})));
  // Sonda opcional: muestrea en cada render la distancia desde un hueso real
  // a los triángulos del material. Es diagnóstico, no detección de penetración.
  if(panel.dataset.contactProbe){
   if(panel.dataset.contactProbe!==contactProbeKey){contactProbeKey=panel.dataset.contactProbe;contactProbeSamples=[];panel.dataset.contactProbeTruncated="0"}
   let sample;
   try{
    const spec=JSON.parse(contactProbeKey),actor=models.get(spec.actor),material=models.get(spec.material);
    const bone={leftHand:actor?.pose?.arms?.[0]?.userData.tip,rightHand:actor?.pose?.arms?.[1]?.userData.tip,
     leftFoot:actor?.pose?.legs?.[0]?.userData.tip,rightFoot:actor?.pose?.legs?.[1]?.userData.tip}[spec.anchor];
    if(!actor?.real||!bone||!material||material.pose)throw Error("anclaje_o_material_no_disponible");
    const point=bone.getWorldPosition(new T.Vector3());
    const hit=LudoEngine.kinematics.surfaceContact({root:material.g,point,THREE:T});
    sample={t:progress,rig:actor.g.uuid,anchor:point.toArray(),materialPosition:material.g.getWorldPosition(new T.Vector3()).toArray(),...hit,
     ...(panel.dataset.experimentalReach==='1'?{reach:JSON.parse(panel.dataset.experimentalReachResult||'[]')}:{})};
   }catch(e){sample={t:progress,error:"sonda_invalida"}}
   if(contactProbeSamples.length<600)contactProbeSamples.push(sample);else panel.dataset.contactProbeTruncated="1";
   panel.dataset.contactSamples=JSON.stringify(contactProbeSamples);
  }else if(contactProbeKey){contactProbeKey="";contactProbeSamples=[];delete panel.dataset.contactSamples}
  if(panel.dataset.inspectFaces==='1')panel.dataset.faces=JSON.stringify([...models.values()].filter(m=>m.pose).map(m=>({eyes:m.pose.eyeGroups.map(g=>g.scale.y),gaze:m.pose.gazeGroups.map(g=>g.position.y),smile:m.pose.smile.scale.y,mouthOpen:m.pose.breathingMouth.visible})));
  panel.dataset.batchedParts=String([...models.values()].reduce((n,m)=>n+m.batch.before-m.batch.after,0));
  drawOverlay();if(overlayScene){renderer.autoClear=false;renderer.clearDepth();renderer.render(overlayScene,overlayCamera);renderer.autoClear=true}
  narrate();
  if(progress>=1&&recorder?.state==="recording"&&!controls.querySelector("[data-loop]").checked)recorder.stop();
 }
 async function start(){
  requested=true;if(active)return true;
  const requestGeneration=generation;
  panel.hidden=false;note('Cargando motor 3D…');
  try{
   if(!renderer){
    // Bundled MIT-licensed Three.js, served and cached with the application.
    if(!loadPromise)loadPromise=import('./three-r160.module.js');
    T=await Promise.race([loadPromise,new Promise((_,reject)=>setTimeout(()=>reject(Error('Tiempo de carga agotado')),4000))]);
    if(!requested||requestGeneration!==generation)return false;
    if(!realistic&&window.StudioRealistic){
     try{
      note('Cargando personajes realistas v0.8…');
      const gltf=await Promise.race([import('./gltf-loader-r160.js'),new Promise((_,reject)=>setTimeout(()=>reject(Error('Tiempo de carga agotado')),8000))]);
      realistic=await window.StudioRealistic.load(T,gltf.GLTFLoader);
      panel.dataset.realisticEngine='v08-rigged';
     }catch(e){realistic=null;panel.dataset.realisticEngine='estilizado';console.warn('Motor realista v0.8 no disponible; se usa la figura estilizada.',e)}
     if(!requested||requestGeneration!==generation)return false;
    }
    if(!renderer){
    renderer=new T.WebGLRenderer({antialias:true,alpha:false,preserveDrawingBuffer:false});
    renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
    renderer.domElement.style.cssText='display:block;width:100%;height:100%';
    renderer.domElement.setAttribute('aria-label','Pista deportiva animada en 3D');
    renderer.domElement.addEventListener('webglcontextlost',e=>{e.preventDefault();stop();note('Se perdió el contexto 3D. Continúa en 2D y recarga para volver al 3D.');status.textContent=message.textContent;failed=true});
    panel.prepend(renderer.domElement);
    scene=new T.Scene();camera=new T.OrthographicCamera(-12,12,8,-8,.1,100);court();setupOverlay();
    }
   }
   if(!requested||requestGeneration!==generation)return false;
   if(failed)throw Error('Contexto gráfico no disponible');
   active=true;svg.style.display='none';note('');
   recordButton.disabled=!(renderer.domElement.captureStream&&window.MediaRecorder);resize();return true;
  }catch(e){if(requestGeneration!==generation)return false;loadPromise=null;stop(false);status.textContent='3D no disponible: comprueba la conexión o WebGL. Puedes seguir en 2D.';return false}
 }
 function stop(cancelPlay=true){
  stopNarration();
  if(cancelPlay){playPending=false;playToken++;if(!playing)play.textContent='▶ Reproducir'}
  generation++;requested=false;active=false;panel.hidden=true;svg.style.display='';sync2DPositions();recordButton.disabled=true;
  if(recorder&&recorder.state!=='inactive')recorder.stop();
 }
 settings.querySelector('[data-edit-2d]').onclick=()=>{setSimpleStudio(false);pause();stop();preview();svg.focus({preventScroll:true})};
 controls.querySelector('[data-reset]').onclick=()=>{stop();reset()};
 mode3d.onchange=()=>{if(mode3d.value==='2d'){setSimpleStudio(false);stop()}else start()};
 cameraChoice.onchange=()=>{followLabel.hidden=!usesPlayerCamera();resize()};followPlayer.onchange=resize;qualityChoice.onchange=()=>{applyQuality();draw()};
 venueChoice.onchange=()=>{if(scene){setVenue();draw()}};
 formatChoice.onchange=()=>{if(formatChoice.value==='portrait'&&['wide','orbit'].includes(cameraChoice.value))cameraChoice.value='group';followLabel.hidden=!usesPlayerCamera();panel.style.aspectRatio=formatChoice.value==='portrait'?'9/16':'5/3';panel.style.maxWidth=formatChoice.value==='portrait'?'430px':'none';panel.style.margin='0 auto';resize()};
 if(window.ResizeObserver)new ResizeObserver(resize).observe(panel);
 window.addEventListener('resize',resize);
 // Record only the clean canvas. Browser support determines the container.
 recordButton.onclick=async()=>{
  if(recorder&&recorder.state!=='inactive'){recorder.stop();return}
  if(!active||!renderer||preparingAudio)return;
  const exportVoice=settings.querySelector("[data-export-voice]").checked;
  const requestGeneration=generation;
  let stream,context,source,buffer,output,localRecorder,retryPending=false,discardAttempt=false;
  const duration=Math.max(1,Math.min(180,Number(controls.querySelector("[data-duration]").value)||6))/Number(controls.querySelector("[data-speed]").value);
  try{
   if(exportVoice){
    if(controls.querySelector("[data-loop]").checked)throw Error("Desactiva la repetición para grabar con voz.");
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw Error("Este navegador no permite mezclar audio y vídeo.");
    const cfg=getSettings(),u=new URL(cfg.url);
    if(u.origin!==location.origin||!cfg.token)throw Error("Configura el acceso al NAS para generar voz local.");
    const cues=presentation.cues.filter(c=>c.at<100).map(c=>({at:c.at,text:c.text}));
    if(presentation.title&&(!cues.length||cues[0].at>0))cues.unshift({at:0,text:presentation.title});
    if(!cues.some(c=>c.text.trim()))throw Error("Añade textos en la línea de tiempo para grabar con voz.");
    pause();preparingAudio=true;recordButton.disabled=true;recordButton.textContent="Preparando voz…";
    context=new Audio();await context.resume();
    const response=await fetch(cfg.url.replace(/\/$/,"")+"/studio/narration",{method:"POST",headers:{"Content-Type":"application/json","X-MotorLab-Token":cfg.token},body:JSON.stringify({duration,cues}),signal:AbortSignal.timeout(45000)});
    if(!response.ok){let msg="No se pudo generar la voz en el NAS.";try{msg=(await response.json()).error||msg}catch{}throw Error(msg)}
    buffer=await context.decodeAudioData(await response.arrayBuffer());
    if(!active||generation!==requestGeneration)throw Error("Grabación cancelada al cambiar de vista.");
   }
   reset();stopNarration();
   let formats=(exportVoice?['video/mp4;codecs=avc1.42001f,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm']:['video/mp4;codecs=avc1.42001f','video/webm;codecs=vp8','video/webm']).filter(t=>MediaRecorder.isTypeSupported(t));
   if(!formats.length)formats=[undefined];
   let formatIndex=0;
   const stopStream=()=>{
    if(source){try{source.stop()}catch{}source=null}
    if(output){output.stream.getTracks().forEach(t=>t.stop());output=null}
    if(stream){stream.getTracks().forEach(t=>t.stop());stream=null}
   };
   const startAttempt=()=>{
    if(!active||generation!==requestGeneration){stopStream();releaseAudio();recordButton.textContent='Grabar vídeo 3D';return}
    stopStream();pause();reset();stopNarration();
    stream=renderer.domElement.captureStream(30);
    if(context&&buffer){
     output=context.createMediaStreamDestination();source=context.createBufferSource();source.buffer=buffer;source.connect(output);
     for(const track of output.stream.getAudioTracks())stream.addTrack(track);
    }
    const mime=formats[formatIndex];
    try{localRecorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined)}catch(e){
     if(formatIndex+1<formats.length){formatIndex++;return startAttempt()}
     throw e;
    }
    recorder=localRecorder;chunks=[];
    localRecorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    localRecorder.onstop=()=>{
     if(retryPending){retryPending=false;stopStream();startAttempt();return}
     const type=localRecorder.mimeType||'video/webm';
     stopStream();releaseAudio();recordButton.textContent='Grabar vídeo 3D';recordButton.disabled=!active||!(renderer?.domElement.captureStream&&window.MediaRecorder);
     if(discardAttempt||!chunks.length){discardAttempt=false;return}
     const url=URL.createObjectURL(new Blob(chunks,{type}));const a=document.createElement('a');a.href=url;a.download='ludomundo-studio-3d.'+(type.includes('mp4')?'mp4':'webm');a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
    };
    localRecorder.onerror=()=>{
     recordButton.disabled=true;
     if(formatIndex+1<formats.length){formatIndex++;retryPending=true;status.textContent='Reintentando grabación con otro formato…';narrationStatus.textContent=status.textContent;if(localRecorder.state!=='inactive')localRecorder.stop();return}
     discardAttempt=true;status.textContent='No se pudo grabar el vídeo.';narrationStatus.textContent=status.textContent;if(localRecorder.state!=='inactive')localRecorder.stop();
    };
    localRecorder.start(250);recordButton.textContent='■ Detener y descargar';recordButton.disabled=!active;
    if(context&&source){const start=context.currentTime+.08;audioClock={context,source,start,duration};source.start(start)}
    play.click();
   };
   startAttempt();
  }catch(e){if(localRecorder?.state==="recording")localRecorder.stop();stream?.getTracks().forEach(t=>t.stop());releaseAudio();if(context&&context.state!=="closed")context.close().catch(()=>{});recordButton.textContent="Grabar vídeo 3D";status.textContent=e.message||"Grabación no disponible en este navegador.";narrationStatus.textContent=status.textContent}
  finally{preparingAudio=false;recordButton.disabled=!active||!(renderer?.domElement.captureStream&&window.MediaRecorder)}
 };
 const original=play.onclick;
 play.onclick=async()=>{
  if(playPending){stop();return}
  if(playing||mode3d.value==='2d'||active){original();return}
  playPending=true;const token=++playToken;play.textContent='Cargando 3D…';
  await start();
  if(token!==playToken)return;
  playPending=false;play.textContent='▶ Reproducir';
  if(!root.classList.contains('hidden')&&!playing)original();
 };
 // Editing is always available, and the 3D scene is never the data source.
 root.addEventListener('click',e=>{if((active||playPending)&&e.target.closest('[data-add],[data-act],[data-object-delete],[data-new],[data-pos-apply],[data-waypoint-add],[data-cue-add],[data-cue-remove],[data-carry-add],[data-carry-remove]')){stop()}},true);
 new MutationObserver(()=>{if(root.classList.contains('hidden'))stop()}).observe(root,{attributes:true,attributeFilter:['class']});
 refreshPresentation();refreshPlayers();
 return {draw,stop,refreshPlayers,refreshPresentation,stopNarration,recordProgress,stopAudioRecording};
}
studio3D=setupStudio3D();

render();
})();
