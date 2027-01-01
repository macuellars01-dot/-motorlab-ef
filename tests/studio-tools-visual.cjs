const fs=require('node:fs'),path=require('node:path');
const src=path.join(require('os').homedir(),'Documents','LudoContacto3D.cjs');
let code=fs.readFileSync(src,'utf8');
const a=code.indexOf('for(const [i,[name,data]] of cases.entries())'),b=code.indexOf('const jpg=await page.evaluate',a);
if(a<0||b<a||!code.includes('return renderer.domElement.toDataURL'))throw Error('Versión de LudoContacto3D.cjs incompatible');
code=(code.slice(0,a)+`
 const rows=['material,porcentaje,distancia_mm'];
 for(let i=0;i<8;i++){
 const kind=['pica','aro','aro_grande','aro_pequeno'][Math.floor(i/2)];
 const name=kind+(i%2?' deposito':' recogida');
 const data=structuredClone(cases[0][1]);data[2].kind=kind;
 const times=i%2?[35,64.5,64.75,65]:[9.75,10,10.25,10.5];
 const frames=[];
 for(const side of [0,1])for(const t of times){
 const [frame,gap]=await page.evaluate(async args=>[await window.foto(...args),window.gap],[data,t,side]);
 frames.push(frame);
 if(!side)rows.push([kind,t,gap].join(','));
 }
 fs.writeFileSync(path.join(out,'materiales.csv'),rows.join('\\n'));
 `+code.slice(b)).replace('return renderer.domElement.toDataURL',`
 const point=a.pose.arms[1].userData.tip.getWorldPosition(new T.Vector3());
 const dims=floorTool(objects[2]),s=objects[2].scale||1;
 const local=(item.ring||item.g).worldToLocal(point).multiplyScalar(s);
 const dist=item.ring?Math.hypot(Math.hypot(local.x,local.y)-dims.radius,local.z):
 Math.hypot(Math.max(0,Math.abs(local.x)-.475*s),local.y-dims.height,local.z);
 window.gap=Math.round((dist-dims.tube)*1000);
 return renderer.domElement.toDataURL`);
const run=new Function('require','__dirname','__filename','module',code);
if(!process.argv.includes('--check'))run(require,path.dirname(src),src,module);
