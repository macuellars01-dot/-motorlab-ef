const fs=require('fs'),assert=require('node:assert/strict');
const ai=fs.readFileSync('ludo-ai.js','utf8'),app=fs.readFileSync('app.js','utf8');
function part(s,start,end){
 const a=s.indexOf(start),b=s.indexOf(end,a);
 assert(a>=0&&b>a,start);return s.slice(a,b);
}
class Element{
 constructor(){this.children=[];this.style={};this.dataset={};this.classList={add(){}}}
 set innerHTML(html){this.children=[];if(html.includes('data-approve'))this.append(new Element())}
 get firstElementChild(){return this.children[0]}
 append(...nodes){this.children.push(...nodes)}
 replaceChildren(...nodes){this.children=nodes}
 setAttribute(){} addEventListener(){} showModal(){}
 querySelector(){return {checked:false}}
 querySelectorAll(){return []}
 all(){return [this,...this.children.flatMap(n=>n instanceof Element?n.all():[])]}
}
const runtime=new Function('Element',[
part(app,'function normalize(s)','\n'),part(app,'const fichaFields=','\n'),
part(app,'function normalizeGameImportTitle','function exportGamesJson'),
part(app,'function importGamesPayload','function validateChatImport'),
part(ai,'function localTeamCard','function libraryGames'),
part(ai,'function reviewGames','const discover='),
part(ai,'function line(who','// Keep original'),
`const window={},document={createElement:()=>new Element()},games=[],form={},proposalForm=new Element(),
log=new Element(),input={},panel=new Element(),chatButton={},sessionButton={},importBtn={},focus=null,
requestAnimationFrame=fn=>fn(),getSettings=()=>({token:''}),getAiSettings=()=>{throw Error('Ruta externa')},
KEYS={},read=()=>({}),write=(key,data)=>saved=data,renderGames=()=>{},renderHome=()=>{},markPending=()=>{},
confirm=()=>true,$=()=>({}),uid=()=> 'local-test',now=()=>new Date().toISOString(),provider=()=>mode;
let saved,proposal,history,lastDraft,mode='auto';`,
part(ai,'form.onsubmit=async e=>','function reviewPlan'),
'return {games,log,proposalForm,saved:()=>saved,send:(q,m)=>{mode=m;input.value=q;return form.onsubmit({preventDefault(){}})}}'
].join('\n'))(Element);
(async()=>{
 const q='un juego de equipos donde se utilice un balon, las dos porterias y los petos para diferenciar los equipos y no esté dentro de mi biblioteca';
 const locate=(parent,txt)=>parent.all().find(n=>String(n.textContent).startsWith(txt));
 for(const extra of [' sin petos',' con aros',' para 3 años',' sin usar las manos']){
   await runtime.send(q+extra,'simulated');assert(locate(runtime.log,'Sistema: El motor local'));
 }
 await runtime.send(q,'auto');
 assert.equal(runtime.games.length,0);
 locate(runtime.log,'Revisar e importar').onclick();
 const dialog=runtime.proposalForm;
 const title=dialog.all().find(n=>n.name==='title');
 title.value+=' · B';title.oninput();
 const check=dialog.all().find(n=>n.onchange);check.checked=true;check.onchange({target:check});
 await locate(dialog,'Guardar fichas revisadas').onclick();
 assert.equal(runtime.games.length,1);const game=runtime.saved()['local-test'];
 assert.equal(game.title,title.value);assert.equal(game.needsReview,false);
 assert(locate(dialog,'Copia local. Pendiente del NAS.'));
 await runtime.send(q,'auto');assert(locate(runtime.log,'Sistema: Ya existe'));
 console.log(JSON.stringify(game));
})();
