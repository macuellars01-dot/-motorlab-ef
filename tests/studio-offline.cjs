const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),{execFileSync}=require('child_process');
const read=f=>fs.readFileSync(f,'utf8');
const noop=()=>{},mock=new Proxy(function(){},{get(t,k){if(k===Symbol.iterator)return function*(){};if(k===Symbol.toPrimitive)return ()=>'';if(k==='length')return 0;if(k==='then')return undefined;return mock},apply(){return mock},construct(){return mock}});
function boot(storage=new Map()){
const localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,String(v)),removeItem:k=>storage.delete(k)};
const ctx=vm.createContext({console,structuredClone,document:mock,localStorage,confirm:()=>true,switchView:noop,Event,sessionStorage:mock,MutationObserver:mock,Option:mock,addEventListener:noop,cancelAnimationFrame:noop,requestAnimationFrame:noop,setTimeout:noop,performance,location:{origin:'http://localhost'},fetch:async()=>({ok:false}),games:[],navigator:{},URL,Blob});
ctx.window=ctx;
if(!process.env.NO_CATALOG)ctx.XMLHttpRequest=class{open(){}send(){this.status=200;this.responseText=read("catalog-studio.json")}};
for(const file of ['catalog-client.js','studio-editor.js']){
 let src=read(file);
 if(file==='studio-editor.js')src=src.slice(0,src.lastIndexOf('studio3D=setupStudio3D();'))+'window.test={open:r=>{openRecord(r);return {objects,opened,presentation}},cardDiagramDefaults,sample:(board,o,t)=>{objects=board;return positionAt(o,t)},decodeDiagram,validRecord,decodeAutoPresentation,hasRealAnimation,checkDiagramCounts};})();';
 vm.runInContext(src,ctx,{filename:file});
}
return ctx;
}
const ctx=boot();
function roundTrip(record){
 const storage=new Map(),initial=boot(storage);
 const raw={type:'studio-representation',id:'studio:'+record.id,data:record,version:0,deleted:false,updatedAt:record.updated};
 const validated=JSON.parse(execFileSync('python3',['-B','-c',`
import json,sys
sys.path.insert(0,"tests")
from test_pedagogical_persistence import server
print(json.dumps(server.validate(json.load(sys.stdin))))
`],{input:JSON.stringify(raw)}));
 initial.studioSync.apply([validated]);
 const restored=boot(storage);
 const rows=restored.studioSync.collect();
 assert.equal(rows.length,1);
 assert.deepEqual(structuredClone(rows[0].data),structuredClone(record));
 const opened=restored.test.open(rows[0].data);
 assert.equal(opened.opened,record.id);
 assert.deepEqual(structuredClone(opened.objects),structuredClone(record.objects));
 assert.deepEqual(structuredClone(opened.presentation),structuredClone(record.presentation));
}
const game=JSON.parse(execFileSync('node',['tests/send-offline.cjs']));
const {counts}=ctx.test.cardDiagramDefaults(game);
const run=s=>JSON.parse(execFileSync('python3',['-c','import sys,json;sys.path.insert(0,"backend");import ludo_ai as a,catalog_bridge as b;req=json.load(sys.stdin);g=req.pop("saved");print(json.dumps(a.chat(b.ai_catalog(req,{g["id"]:b.public_card(g)}))))'],{input:JSON.stringify({provider:'simulated',operation:'generate_diagram',saved:game,catalog:[{id:game.id}],students:s,counts,animated:true,choreography:true,presentation:true,prompt:'Genera una representación'})}));
for(const n of [6,7,20,24,60]){
 const p=run(n).proposal,objects=ctx.test.decodeDiagram(p,game.id);
 ctx.test.checkDiagramCounts(p.items,counts);
 assert(ctx.test.hasRealAnimation(objects));
 const record={objects,gameId:game.id,id:'auto3d-'+game.id,title:game.title,name:game.title,loop:false,speed:1,updated:new Date().toISOString(),...ctx.test.decodeAutoPresentation(p.presentation,game.title)};
 assert(ctx.test.validRecord(JSON.parse(JSON.stringify(record))));
 assert.equal(objects.find(o=>o.kind==='balon').passSequence.length,3);
 roundTrip(record);
 console.log('Studio OK',n);
}
const cases=JSON.parse(execFileSync('python3',['-c',`
import sys,json
sys.path.insert(0,"backend")
import video_ai as v
out=[]
for n in [6,20,24,60]:
 src=dict(kind="youtube",url="https://www.youtube.com/watch?v=abcdefghijk",start=0,end=20)
 game=dict.fromkeys(v.FIELDS,"Prueba")
 from unittest.mock import patch
 game.update(material="2 balones, 3 chinos",development="El corredor esquiva lanzamientos laterales.")
 seq=[dict(paso=i,actor=actor,accion=action,nota=time,certeza="observado")
      for i,(actor,action,time) in enumerate([
      ("corredor rojo","Corre hacia el fondo","0-9 s"),
      ("lanzador","Lanza una pelota desde el lateral","4-6 s"),
      ("corredor rojo","Recoge un objeto","10-11 s"),
      ("corredor rojo","Regresa esquivando lanzamientos laterales","11-20 s")],1)]
 c=dict(actor="participante rojo",instante="0:10.5",certeza="observado",
        manos_antes="vacías",manos_despues="cono bajo",objeto_en_mano="cono bajo")
 doc=dict(game=game,plan={},pedagogical=dict(secuencia=seq),contactos=[c],reply="Prueba")
 with patch.object(v,"source",return_value=(src,None)),patch("providers.generate",return_value=doc):
  draft=v.analyze(dict(students=n),b"test",[])
 assert draft["plan"]["movement"]=="retrieve",draft["warning"]
 rows=[]
 v.commit(dict(draft,reviewed=True),b"test",[],lambda records,insert_only:rows.extend(records))
 assert draft["game"]["material"]=="2 balones, 3 chinos"
 out.append(rows[1]["data"])
print(json.dumps(out))
`]));
const editor=read('studio-editor.js');
const floor=vm.runInNewContext(editor.match(/const smooth01=[^\n]+/)[0]+'\n'+
 editor.slice(editor.indexOf('function floorTool('),editor.indexOf('function poseRealistic('))+
 '({floorTool,floorBallPhase,floorBallStance})');
for(const record of cases){
 assert(ctx.test.validRecord(record));
 const board=record.objects,disc=board.find(o=>o.carryCues),runner=board.find(o=>o.id===disc.carryCues[0].player);
 const shape=floor.floorTool(disc);
 assert(shape,'El chino no activa la recogida 3D');
 assert(Math.abs(shape.height+shape.tube-.15*(disc.scale||1))<1e-8);
 assert.equal(floor.floorBallPhase(disc,runner,50,12),1);
 assert.equal(floor.floorBallPhase(disc,runner,75,12),0);
 assert(floor.floorBallStance(disc,runner,50,12,0,0,1)>0);
 assert.equal(floor.floorTool({...disc,carryCues:[]}),null);
 assert.equal(board.filter(o=>o.kind==='balon'&&o.path.length).length,2);
 assert.equal(board.filter(o=>o.kind==='chino').length,3);
 for(let i=0;i<=100;i++){
  const t=i/100,pt=ctx.test.sample(board,disc,t),expected=i<50?disc:ctx.test.sample(board,runner,t);
  assert(Math.hypot(pt.x-expected.x,pt.y-expected.y)<0.001);
 }
 roundTrip(record);
 console.log('Recogida OK',board.length-5);
}
{
 const store=new Map(),sample=cases[0],client=boot(store);
 const row={type:'studio-representation',id:'studio:'+sample.id,deleted:false,updatedAt:sample.updated,data:sample};
 client.studioSync.apply([row]);
 const expected=JSON.stringify(client.studioSync.collect());
 const remove={...row,data:null,deleted:true};
 const bad={...row,id:'studio:wrong-id'};
 assert.throws(()=>client.studioSync.apply([remove,bad]),/incompatible/);
 assert.throws(()=>client.studioSync.apply([row,remove]),/duplicado/);
 assert.equal(JSON.stringify(boot(store).studioSync.collect()),expected);
 const write=client.localStorage.setItem;
 client.localStorage.setItem=(key,val)=>{
  if(key==='ludomundo_final_studio_v1')throw Error('Cuota agotada');
  write(key,val);
 };
 assert.throws(()=>client.studioSync.apply([remove]),/guardar/);
 assert.equal(JSON.stringify(boot(store).studioSync.collect()),expected);
 const fresh=boot(store);
 fresh.studioSync.apply([remove]);
 assert.equal(boot(store).studioSync.collect()[0].deleted,true);
 console.log('Studio OK · lote inválido, duplicado, fallo de escritura y baja');
}
async function checkApproval(){
 const client=boot(),scene=cases[2];
 const original={id:scene.gameId,title:scene.title,needsReview:true,material:'2 balones, 3 chinos',
   development:'Recoge un chino y regresa.',updatedAt:scene.updated};
 const approved={...original,needsReview:false,updatedAt:new Date(Date.parse(scene.updated)+5000).toISOString()};
 client.games.push(approved);
 client.studioSync.apply([{type:'studio-representation',id:'studio:'+scene.id,deleted:false,updatedAt:scene.updated,data:scene}]);
 client.studioAutoEnabled=()=>true;
 let calls=0;
 client.studioAutoGenerate=async()=>{calls++;return {message:'generado'}};
 const output={};
 await client.studioAutoAfterSave([approved],output,{previousGame:original});
 assert.equal(calls,0,'Aprobar sin cambiar la dinámica solicitó otra escena');
 assert.match(output.textContent,/conserva/);
 await client.studioAutoAfterSave([{...approved,material:'3 balones'}],output,{previousGame:original});
 assert.equal(calls,1);
 await client.studioAutoAfterSave([{...approved,development:'Sale botando'}],output,{previousGame:original});
 assert.equal(calls,2);
 console.log('Aprobación sin regenerar y cambios de dinámica OK');
}
checkApproval().catch(err=>{console.error(err);process.exitCode=1});

// Recorrer el envío de la ficha con los registros reales del importador.
const approvedVideos=JSON.parse(execFileSync('python3',['-B','-c',`
import sys,json
sys.path.insert(0,"backend")
import video_ai as v
src=dict(kind="youtube",url="https://www.youtube.com/watch?v=abcdefghijk",start=0,end=20)
out=[]
for skill,move,stock in [('none','dodge',dict(ball=2,cone=2)),('bounce','relay',dict(ball=1)),
 ('dribble','relay',dict(ball=1)),('air_pass','pass',dict(ball=1)),('none','retrieve',dict(ball=2,disc=3))]:
 plan=dict(skill=skill,movement=move,layout='pairs' if move=='pass' else 'rows',lanes=1,materials=stock)
 game=dict.fromkeys(v.FIELDS,'Ejemplo')
 game.update(title=move+' '+skill,material='Pelotas y señalizadores')
 rows=[]
 v.commit(dict(ticket=v.sign(src,6,b'test'),reviewed=True,game=game,plan=plan),b'test',[],
          lambda records,insert_only:rows.extend(records))
 out.append([rows[0]['data'],rows[1]])
print(json.dumps(out))
`]));
const appSource=read('app.js');
const submitSource=appSource.split("$('#gameForm').onsubmit=")[1].split(';editGameDialog.showModal()')[0];
async function approveVideo([g,row]){
 const client=boot(),id=g.id;
 client.studioSync.apply([row]);
 const initial=JSON.stringify(client.studioSync.collect());
 let requests=0,done;
 Object.assign(client,{games:[g],g,id,stable:x=>x,gameSnapshot:JSON.stringify(g),
  FormData:class{get(k){return g[k]??''}has(k){return k==='approveGame'}},
  normalizeNasMediaUrl:()=>true,normalizeImageUrls:()=>[],now:()=>new Date(Date.parse(g.updatedAt)+1000).toISOString(),
  fichaFields:{course:1,type:1,organization:1,development:1,rules:1,variants:1,adaptations:1,safety:1},
  persistGame:noop,renderGames:noop,editGameDialog:mock,openGame:noop,gameDialog:mock,
  studioAutoEnabled:()=>true,studioAutoGenerate:async()=>{requests++;return {message:'generado'}}});
 const after=client.studioAutoAfterSave;
 client.studioAutoAfterSave=(...args)=>done=after(...args);
 vm.runInContext('('+submitSource+')',client)({preventDefault:noop,target:{dataset:{videoSource:g.videoSource}}});
 assert(done);
 await done;
 assert.equal(client.games[0].needsReview,false);
 assert.equal(requests,0,g.title);
 assert.equal(JSON.stringify(client.studioSync.collect()),initial);
 return g.title;
}
Promise.all(approvedVideos.map(approveVideo)).then(titles=>console.log('Fichas conservadas',titles))
 .catch(err=>{console.error(err);process.exitCode=1});
