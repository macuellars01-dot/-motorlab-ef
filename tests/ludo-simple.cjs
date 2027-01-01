const assert=require('node:assert/strict');
const fs=require('node:fs');
const source=fs.readFileSync('ludo-ai.js','utf8');
const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const {gameRequest,libraryGames}=new Function('games','ageBucket','normalize',source.slice(source.indexOf('function gameRequest('),source.indexOf('function showLibrary('))+';return {gameRequest,libraryGames}')([
 {id:'120j-007',title:'El espejo',material:'sin material'},
 {id:'120j-025',title:'Juego De Los 10 Pases',description:'Dos equipos con pelota.'}
],()=> 'Primaria',normalize);
for(const [text,mode,n] of [
 ['Invéntame tres juegos para 5.º de Primaria con un balón, dos porterías y petos','new',3],
 ['Quiero un juego que no esté en mi biblioteca','new',1],
 ['Búscame cinco juegos de cooperación de mi biblioteca','local',5],
 ['Dame 2 juegos de mi ludoteca','local',2],
 ['Prepara una sesión con tres juegos',undefined,undefined]
]){
 const r=gameRequest(text);assert.equal(r.mode,mode);assert.equal(r.n,n);
}
assert.deepEqual(libraryGames(gameRequest('Busca un juego con balón')).map(g=>g.id),['120j-025']);
assert.equal(libraryGames(gameRequest('Busca juegos con raqueta')).length,0);
console.log('OK · petición, cantidad y búsqueda local');
