const fs=require('node:fs'),path=require('node:path');
const src=path.join(require('os').homedir(),'Documents','LudoContacto3D.cjs');
let code=fs.readFileSync(src,'utf8');
const a=code.indexOf('for(const [i,[name,data]] of cases.entries())'),b=code.indexOf('const jpg=await page.evaluate',a);
if(a<0||b<a||!code.includes('return renderer.domElement.toDataURL'))throw Error('Versión de LudoContacto3D.cjs incompatible');
code=(code.slice(0,a)+`
 const rows=['material,porcentaje,A0_mm,A1_mm,B0_mm,B1_mm,altura_base_mm'];
 for(let i=0;i<6;i++){
 const data=structuredClone(cases[5+Math.floor(i/2)][1]),kind=data[2].kind;
 const name=kind+(i%2?' deposito':' recogida');
 const times=i%2?[60,79,79.75,80]:[10,10.25,11,45];
 const frames=[];
 for(const side of [0,1])for(const t of times){
 const [frame,gap]=await page.evaluate(async args=>[await window.foto(...args),window.gap],[data,t,side]);
 frames.push(frame);
 if(!side)rows.push([kind,t,...gap].join(','));
 }
 fs.writeFileSync(path.join(out,'parejas.csv'),rows.join('\\n'));
 `+code.slice(b)).replace('return renderer.domElement.toDataURL',`
 const kind=objects[2].kind,s=objects[2].scale||1;
 window.gap=[a,b].flatMap(p=>p.pose.arms.map(arm=>{
  const v=item.g.worldToLocal(arm.userData.tip.getWorldPosition(new T.Vector3()));
  const bench=kind==='banco';
  const x=Math.abs(v.x)-(bench?1.475:.5),y=Math.abs(v.y-(bench?.305:.05))-(bench?.045:.04),z=Math.abs(v.z)-(bench?.175:.325);
  const gap=kind==='pelota_gigante'?Math.hypot(v.x,v.y-.375,v.z)-.375:
   Math.hypot(Math.max(x,0),Math.max(y,0),Math.max(z,0))+Math.min(0,Math.max(x,y,z));
  return Math.round(gap*s*1000);
 }));
 window.gap.push(Math.round(item.g.position.y*1000));
 return renderer.domElement.toDataURL`);
const run=new Function('require','__dirname','__filename','module',code);
if(!process.argv.includes('--check'))run(require,path.dirname(src),src,module);
