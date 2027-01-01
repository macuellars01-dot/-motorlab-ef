const fs=require('node:fs'),path=require('node:path');
const src=path.join(require('os').homedir(),'Documents','LudoContacto3D.cjs');
let code=fs.readFileSync(src,'utf8');
const a=code.indexOf('for(const [i,[name,data]] of cases.entries())'),b=code.indexOf('const jpg=await page.evaluate',a);
if(a<0||b<a||!code.includes('return renderer.domElement.toDataURL'))throw Error('Versión de LudoContacto3D.cjs incompatible');
code=(code.slice(0,a)+`
 const rows=['fase,porcentaje,A0_mm,A1_mm,B0_mm,B1_mm,x_mm,y_mm,z_mm'];
 const data=structuredClone(cases[1][1]);
 if(data[2].passSequence?.length!==2||data.slice(0,2).some(p=>p.path.length)||data[2].carryCues?.length)throw Error('Escena incompatible');
 for(let i=0;i<6;i++){
 const seg=data[2].passSequence[Math.floor(i/3)];
 const kind=['Salida','Vuelo','Recepcion'][i%3]+(i<3?' ida':' vuelta'),name=kind;
 const times=i%3===0?[-1,-.25,0,.25].map(d=>seg.start+d):i%3===2?[-.25,0,.25,1].map(d=>seg.end+d):[.15,.4,.6,.85].map(d=>+(seg.start+d*(seg.end-seg.start)).toFixed(2));
 const frames=[];
 for(const side of [0,1])for(const t of times){
 const [frame,gap]=await page.evaluate(async args=>[await window.foto(...args),window.gap],[data,t,side]);
 frames.push(frame);
 if(!side)rows.push([kind,t,...gap].join(','));
 }
 fs.writeFileSync(path.join(out,'pases.csv'),rows.join('\\n'));
 `+code.slice(b)).replace('return renderer.domElement.toDataURL',`
 const s=objects[2].scale||1;
 const center=item.g.getWorldPosition(new T.Vector3());center.y+=.12*s;
 window.gap=[a,b].flatMap(p=>p.pose.arms.map(arm=>Math.round(1000*(arm.userData.tip.getWorldPosition(new T.Vector3()).distanceTo(center)-.115*s))));
 window.gap.push(...center.toArray().map(n=>Math.round(n*1000)));
 return renderer.domElement.toDataURL`);
const run=new Function('require','__dirname','__filename','module',code);
if(!process.argv.includes('--check'))run(require,path.dirname(src),src,module);
