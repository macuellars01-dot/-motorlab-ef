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
if(process.argv.includes('--video')){
 const begin=code.indexOf('const rows='),end=code.indexOf("require('child_process').execFileSync('ditto'",begin);
 if(begin<0||end<0||!code.includes("value='30'"))throw Error('Plantilla de vídeo incompatible');
 code=(code.slice(0,begin)+`
 const data=structuredClone(cases[1][1]);
 if(data[2].passSequence.map(s=>[s.start,s.end]).flat().join()!=='20,36,42,58')throw Error('Tiempos de pase distintos');
 const shots=[],rows=['ms,A0_mm,A1_mm,B0_mm,B1_mm,x_mm,y_mm,z_mm'];
 let maxGap=0;
 for(let i=0;i<80;i++){
  const [frame,gap]=await page.evaluate(async args=>[await window.foto(...args),window.gap],[data,i,0]);
  if(!frame.startsWith('data:image/jpeg')||gap.length!==7||!gap.every(Number.isFinite))throw Error('Fotograma inválido '+i);
  shots.push(frame);rows.push([i*40,...gap].join(','));
  const hand=i<=20||i>=58?0:i>=36&&i<=42?2:null;
  if(hand!==null)maxGap=Math.max(maxGap,Math.abs(gap[hand]),Math.abs(gap[hand+1]));
 }
 fs.writeFileSync(path.join(out,'movimiento.csv'),rows.join('\\n'));
 console.log('Máximo en posesión (mm)',maxGap,maxGap<10?'OK':'REVISAR');
 fs.writeFileSync(path.join(out,'Pases.html'),'<meta charset=utf-8><title>Pases · Studio 3D</title><body style="background:#152536;color:white;text-align:center"><img id="foto" style="width:min(100%,960px)"><br><button onclick="speed=1">Normal</button> <button onclick="speed=.25">Cámara lenta</button> <button onclick="speed=0">Pausa</button> <input type=range min=0 max=79 id="barra" oninput="speed=0;t=+this.value"><script>const frames='+JSON.stringify(shots)+';let t=0,speed=1;setInterval(()=>{foto.src=frames[Math.floor(t)];barra.value=Math.floor(t);t=(t+speed)%80},40)</script>');
 `+code.slice(end)).replace("value='30'","value='4'").replace('const target=item.g.getWorldPosition(new T.Vector3());','const target=a.g.position.clone().lerp(b.g.position,.5);').replace('-2.2,2.2,1.375,-1.375','-2.6,2.6,1.625,-1.625');
}
const run=new Function('require','__dirname','__filename','module',code);
if(!process.argv.includes('--check'))run(require,path.dirname(src),src,module);
