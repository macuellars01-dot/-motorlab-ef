const fs=require('node:fs'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(f,'utf8');
const app=read('app.js'),ai=read('ludo-ai.js'),studio=read('studio-editor.js');
const games=process.argv[2]?JSON.parse(read(process.argv[2])).games.map(g=>g.data):[];
const block=(s,a,b)=>s.slice(s.indexOf(a),s.indexOf(b,s.indexOf(a)));
const run=new Function('games',[
block(app,'function normalize(s)','\n'),block(app,'const fichaFields=','\n'),
block(app,'function normalizeGameImportTitle','function exportGamesJson'),
block(ai,'function localTeamCard','function offerLocalGame'),block(ai,'function gameRequest','function libraryGames'),
block(ai,'function similarGames','// Keep original'),block(studio,'function cardDiagramDefaults','// Automatic generation'),
"const norm=normalize,LudoCatalog={materials:()=>[]},uid=()=> 'local-test',now=()=>0;",
'return {localTeamCard,similarGames,cardDiagramDefaults,validateGamesImport};'].join('\n'))(games);
const g=run.localTeamCard('un juego de equipos donde se utilice un balon, las dos porterias y los petos para diferenciar los equipos y no esté dentro de mi biblioteca');
assert(g);assert.equal(run.localTeamCard('Busca juegos de mi biblioteca'),null);
const matches=run.similarGames(g);
console.error(games.length,'fichas, similitud máxima',matches[0]?.score||0);
assert(!matches.some(m=>m.score>=0.65));
const game=run.validateGamesImport({format:'ludomundo-games-import-v1',games:[g]}).games[0];
assert(game.needsReview);
const {counts}=run.cardDiagramDefaults(game);
assert.deepEqual(counts,{ball:1,goal:2});
console.log(JSON.stringify({game,counts}));
const conflict=new Function(block(ai,'function goalConflict','function similarGames')+';return goalConflict')();
const fixed={safety:'Proteger las porterías fijas.'};
assert.ok(conflict({...fixed,title:'Duelo de la Portería Móvil'}));
assert.ok(conflict({...fixed,description:'La portería no está fija'}));
assert.equal(conflict({...fixed,title:'Portero móvil'}),'');
assert.equal(conflict({title:'Portería móvil',variants:'Porterías fijas'}),'');
