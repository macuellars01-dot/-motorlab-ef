const test=require('node:test');
const assert=require('node:assert/strict');
const plan=require('../participation');
const check=(description,n,stock)=>plan({description},n,stock);
test('cantidad por alumno y alias balón',()=>{
 assert.equal(check('Cada alumno lleva dos balones',24,{pelota:47}).feasible,false);
 assert.equal(check('Dos balones por alumno',24,{pelota:48}).counts.pelota,48);
});
test('parejas con número impar requieren revisión',()=>{
 assert.equal(check('Un aro por pareja',25,{aro:12}).feasible,false);
 assert.match(check('Un aro por pareja',25,{aro:13}).note,/Revisa/);
});
test('grupos fijos y reparto equilibrado',()=>{
 assert.equal(check('Seis equipos. Cada equipo necesita dos pelotas',25,{pelota:11}).feasible,false);
 assert.equal(check('Seis equipos. Cada equipo necesita dos pelotas',25,{pelota:12}).grouping,'6 grupos (1 de 5 y 5 de 4)');
 assert.equal(check('Dos equipos de diez',18,{}).feasible,false);
});
test('sin inferir requisitos de una descripción ambigua',()=>{
 assert.deepEqual(check('Desplazarse por el patio',20,{}).counts,{});
});
test('el material más limitado determina el reparto común',()=>{
 const plan=check('Dos aros y una pelota por equipo',25,{aro:10,pelota:3});
 assert.equal(plan.grouping,'3 grupos (1 de 9 y 2 de 8)');
 assert.deepEqual(plan.counts,{aro:6,pelota:3});
 assert.equal(check('Cuatro equipos. Dos aros y una pelota por equipo',25,{aro:6,pelota:4}).feasible,false);
});
