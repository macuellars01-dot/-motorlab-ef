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

test('proporciones de material ampliado y aliases antiguos',()=>{
 assert.equal(check('Cada alumno lleva una cuerda',24,{cuerdas:23}).feasible,false);
 assert.equal(check('Una comba por alumno',24,{cuerda:24}).counts.cuerda,24);
 const result=check('Cuatro equipos. Dos conos y una pica por equipo',24,{conos:8,picas:4});
 assert.deepEqual(result.counts,{cono:8,pica:4});
 assert.equal(check('Dos colchonetas por pareja',20,{colchonetas:19}).feasible,false);
 assert.equal(check('Una raqueta por pareja',20,{raqueta:10}).counts.raqueta,10);
 assert.equal(check('Una cuerda por alumno',20,{cuerdas:20,cuerda:19}).feasible,false);
});

test('preferencias de intensidad e indicios de exclusión',()=>{
 const {planningRisk,phaseIntensityAllowed}=plan;
 assert.equal(planningRisk({rules:"Quien pierde queda fuera"}),true);
 assert.equal(planningRisk({description:"Todos realizan pases"}),false);
 assert.equal(planningRisk({description:"Si te da, tienes que sentarte. Podrás levantarte cuando consigas coger un balón"}),true);
 assert.equal(planningRisk({description:"El niño que ha perdido se sale del camino y empieza el siguiente"}),true);
 assert.equal(planningRisk({rules:"Todos sentados en círculo para relajarse"}),false);
 assert.equal(phaseIntensityAllowed("Alta","Calentamiento","Alta"),false);
 assert.equal(phaseIntensityAllowed("Alta","Parte principal","Alta"),true);
 assert.equal(phaseIntensityAllowed("Media","Vuelta a la calma","Media"),false);
 assert.equal(phaseIntensityAllowed("Baja","Parte principal",""),true);
});
