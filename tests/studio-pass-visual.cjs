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
 code=code.replace('window.gap.push(...center',`
 window.hands=[a,b].flatMap(p=>{
  const front=new T.Vector3(0,0,1).applyQuaternion(p.g.getWorldQuaternion(new T.Quaternion()));
  return p.pose.arms.flatMap(arm=>{
   const elbow=arm.userData.joint.getWorldPosition(new T.Vector3());
   const shoulder=arm.getWorldPosition(new T.Vector3()),tip=arm.userData.tip.getWorldPosition(new T.Vector3());
   const angle=shoulder.clone().sub(elbow).angleTo(tip.clone().sub(elbow));
   return [Math.round(tip.sub(shoulder).dot(front)*1000),Math.round(angle*180/Math.PI)];
  });
 });
 window.gap.push(...center`);
 code=code.replace('window.gap.push(...center', 'window.feet=[a,b].flatMap(p=>p.pose.legs.flatMap(l=>l.userData.sole.getWorldPosition(new T.Vector3()).toArray().map(v=>Math.round(v*1000))));window.gap.push(...center');
 code=code.replace("if(!source.includes('window.foto='))",`
 source=source.replace('const fit=soleFit(points);',
 "const fit=soleFit(points);const mid=(Math.min(...points.map(v=>v.z))+Math.max(...points.map(v=>v.z)))/2;foot.readShoe=()=>{const out=[Infinity,Infinity],v=new T.Vector3();for(const q of points){q.mesh.getVertexPosition(q.i,v);v.applyMatrix4(q.mesh.matrixWorld);const k=q.z<mid?0:1;out[k]=Math.min(out[k],v.y)}return out.map(y=>Number.isFinite(y)?Math.round(y*10000)/10:'NA').concat(fit?Math.round(fit.angle*1800/Math.PI)/10:'NA')};");
 source=source.replace('window.feet=',"window.shoes=[a,b].flatMap(p=>p.pose.legs.flatMap(l=>l.userData.tip.readShoe?.()||['NA','NA','NA']));window.feet=");
 if(!source.includes('window.foto='))`);
 const begin=code.indexOf('const rows='),end=code.indexOf("require('child_process').execFileSync('ditto'",begin);
 if(begin<0||end<0||!code.includes("value='30'"))throw Error('Plantilla de vídeo incompatible');
 code=(code.slice(0,begin)+`
 const data=structuredClone(cases[1][1]);
 if(data[2].passSequence.map(s=>[s.start,s.end]).flat().join()!=='20,36,42,58')throw Error('Tiempos de pase distintos');
 const shoes=["ms,"+["A0","A1","B0","B1"].flatMap(n=>[n+"_talon_mm",n+"_antepie_mm",n+"_ajuste_deg"]).join(",")];
 const hands=["ms,A0_mm,A0_deg,A1_mm,A1_deg,B0_mm,B0_deg,B1_mm,B1_deg"];
 const feet=['ms,A0x,A0y,A0z,A1x,A1y,A1z,B0x,B0y,B0z,B1x,B1y,B1z'];let baseline,vertical=0,slide=0;
 const shots=[],rows=['ms,A0_mm,A1_mm,B0_mm,B1_mm,x_mm,y_mm,z_mm'];
 let maxGap=0;
 for(let i=0;i<80;i++){
  const [frame,gap,xyz,arms,shoe]=await page.evaluate(async args=>[await window.foto(...args),window.gap,window.feet,window.hands,window.shoes],[data,i,0]);
  if(xyz.length!==12||!xyz.every(Number.isFinite))throw Error('Faltan apoyos');
  if(arms.length!==8||!arms.every(Number.isFinite))throw Error('Faltan medidas de brazos');
  hands.push([i*40,...arms].join(','));
  if(shoe.some(v=>!Number.isFinite(v)))console.warn('Suela sin calibrar en fotograma',i);
  shoes.push([i*40,...shoe].join(','));
  baseline??=xyz;
  for(let n=0;n<12;n+=3){
   vertical=Math.max(vertical,Math.abs(xyz[n+1]));
   slide=Math.max(slide,Math.hypot(xyz[n]-baseline[n],xyz[n+2]-baseline[n+2]));
  }
  feet.push([i*40,...xyz].join(','));
  if(!frame.startsWith('data:image/jpeg')||gap.length!==7||!gap.every(Number.isFinite))throw Error('Fotograma inválido '+i);
  shots.push(frame);rows.push([i*40,...gap].join(','));
  const hand=i<=20||i>=58?0:i>=36&&i<=42?2:null;
  if(hand!==null)maxGap=Math.max(maxGap,Math.abs(gap[hand]),Math.abs(gap[hand+1]));
 }
 console.log('Pies en mm · altura absoluta',vertical,'deslizamiento',slide);
 fs.writeFileSync(path.join(out,'suelas.csv'),shoes.join('\\n'));
 fs.writeFileSync(path.join(out,'brazos.csv'),hands.join('\\n'));
 fs.writeFileSync(path.join(out,'pies.csv'),feet.join('\\n'));
 fs.writeFileSync(path.join(out,'movimiento.csv'),rows.join('\\n'));
 console.log('Máximo en posesión (mm)',maxGap,maxGap<10?'OK':'REVISAR');
 fs.writeFileSync(path.join(out,'Pases.html'),'<meta charset=utf-8><title>Pases · Studio 3D</title><body style="background:#152536;color:white;text-align:center"><img id="foto" style="width:min(100%,960px)"><br><button onclick="speed=1">Normal</button> <button onclick="speed=.25">Cámara lenta</button> <button onclick="speed=0">Pausa</button> <input type=range min=0 max=79 id="barra" oninput="speed=0;t=+this.value"><script>const frames='+JSON.stringify(shots)+';let t=0,speed=1;setInterval(()=>{foto.src=frames[Math.floor(t)];barra.value=Math.floor(t);t=(t+speed)%80},40)</script>');
 `+code.slice(end)).replace("value='30'","value='4'").replace('const target=item.g.getWorldPosition(new T.Vector3());','const target=a.g.position.clone().lerp(b.g.position,.5);').replace('-2.2,2.2,1.375,-1.375','-2.6,2.6,1.625,-1.625');
}
if(process.argv.includes('--carrera')){
 if(!process.argv.includes('--video'))throw Error('Usa --video --carrera');
 code=code.replace('const shoes=[',`
 for(const [i,p] of data.slice(0,2).entries()){
  const x=330+i*140;
  Object.assign(p,{x,y:80,start:0,end:100,closed:false,path:[{x,y:400}]});
 }
 const track=['ms,Ax_mm,Az_mm,Bx_mm,Bz_mm'];
 const contacts=['ms,pie,min_mm,deriva_mm'],starts=Array(4).fill(null);
 let previous,minStep=Infinity;
 const shoes=[`)
 .replace('window.hands=[a,b]', 'window.track=[a,b].flatMap(p=>[p.g.position.x,p.g.position.z].map(v=>Math.round(v*1000)));window.hands=[a,b]')
 .replace('xyz,arms,shoe]','xyz,arms,shoe,coords]')
 .replace('window.hands,window.shoes]','window.hands,window.shoes,window.track]')
 .replace("  if(shoe.some(v=>!Number.isFinite(v)))console.warn('Suela sin calibrar en fotograma',i);",`
  if(coords.length!==4||!coords.every(Number.isFinite))throw Error('Posiciones inválidas');
  if(previous)minStep=Math.min(minStep,coords[1]-previous[1],coords[3]-previous[3]);
  for(let n=0;n<4;n++){
   const h=Math.min(shoe[3*n],shoe[3*n+1]);
   if(!Number.isFinite(h)||h>5){starts[n]=null;continue}
   const x=xyz[n*3],z=xyz[n*3+2];
   if(!starts[n])starts[n]=[x,z];
   contacts.push([i*40,n,h,Math.hypot(x-starts[n][0],z-starts[n][1]).toFixed(1)].join(','));
  }
  previous=coords;
  track.push([i*40,...coords].join(','));`)
 .replace("console.log('Pies en mm · altura absoluta',vertical,'deslizamiento',slide);",`
 console.log('Avance mínimo por 40 ms (mm)',minStep,minStep>=78?'OK':'REVISAR');
 fs.writeFileSync(path.join(out,'apoyos.csv'),contacts.join('\\n'));
 fs.writeFileSync(path.join(out,'carrera.csv'),track.join('\\n'));`)
 .replace('side?5:0,side?3:1.2,side?2:6','2.3,2.1,6');
 if(!code.includes('window.track=')||!code.includes('carrera.csv')||!code.includes('track.push('))throw Error('Prueba de carrera incompatible');
}
if(process.argv.includes('--trio')){
 if(!process.argv.includes('--video')||process.argv.includes('--carrera'))throw Error('Usa --video --trio');
 const first=code.indexOf(' const shoes=['),last=code.indexOf(" fs.writeFileSync(path.join(out,'Pases.html')",first);
 if(first<0||last<0)throw Error('Plantilla de trío incompatible');
 code=(code.slice(0,first)+`
 const third=structuredClone(data[0]);
 third.id=Math.max(...data.map(p=>Number(p.id)||0))+1;
 third.color='#f97316';
 data.push(third);
 const group=[data[0],data[1],third];
 const routes=[[300,60,340,380],[400,110,425,390],[500,70,540,370]];
 group.forEach((p,i)=>{
  const [x,y,u,v]=routes[i];
  Object.assign(p,{x,y,path:[{x:u,y:v}],start:0,end:100,closed:false,motionCues:[]});
 });
 const seq=data[2].passSequence;
 Object.assign(seq[1],{from:group[1].id,to:third.id,start:48,end:64});
 const shots=[],rows=['ms,poseedor,A0,A1,B0,B1,C0,C1,Ax,Az,Bx,Bz,Cx,Cz,balonX,balonY,balonZ'];
 let maxGap=0,previous,minStep=Infinity;
 for(let i=0;i<80;i++){
  const [frame,v]=await page.evaluate(async args=>[await window.foto(...args),window.trio],[data,i,0]);
  if(!frame.startsWith('data:image/jpeg')||v.length!==15||!v.every(Number.isFinite))throw Error('Fotograma inválido '+i);
  const owner=i<=20?0:i<36?-1:i<=48?1:i<64?-1:2;
  if(owner>=0)maxGap=Math.max(maxGap,Math.abs(v[2*owner]),Math.abs(v[2*owner+1]));
  if(previous)for(const j of [6,8,10])minStep=Math.min(minStep,Math.hypot(v[j]-previous[j],v[j+1]-previous[j+1]));
  previous=v;shots.push(frame);rows.push([i*40,owner<0?'vuelo':'ABC'[owner],...v].join(','));
 }
 fs.writeFileSync(path.join(out,'trio.csv'),rows.join('\\n'));
 console.log('Trío · contacto máximo (mm)',maxGap,'avance mínimo en 40 ms (mm)',minStep.toFixed(1),maxGap<10&&minStep>60?'OK':'REVISAR');
 `+code.slice(last))
 .replace('const target=a.g.position.clone().lerp(b.g.position,.5);','const target=b.g.position.clone();')
 .replace('-2.6,2.6,1.625,-1.625','-4,4,2.5,-2.5')
 .replace('side?5:0,side?3:1.2,side?2:6','1,3,6')
 .replace('window.gap=[a,b]',`
 const runners=[a,b,models.get(objects[3].id)];
 window.trio=[...runners.flatMap(p=>p.pose.arms.map(arm=>arm.userData.tip.getWorldPosition(new T.Vector3()).distanceTo(center)-.115*s)),
 ...runners.flatMap(p=>[p.g.position.x,p.g.position.z]),...center.toArray()].map(v=>Math.round(v*1000));
 window.gap=[a,b]`);
 if(!code.includes('window.trio=['))throw Error('Medición de trío incompatible');
}
if(process.argv.includes('--rondo')){
 if(!process.argv.includes('--video')||process.argv.includes('--carrera'))throw Error('Usa --video --rondo');
 const first=code.indexOf(' const shoes=['),last=code.indexOf(" fs.writeFileSync(path.join(out,'Pases.html')",first);
 if(first<0||last<0)throw Error('Plantilla de rondo incompatible');
 code=(code.slice(0,first)+`
 const third=structuredClone(data[0]);
 third.id=Math.max(...data.map(p=>Number(p.id)||0))+1;
 third.color=data[0].color;
 const defender=structuredClone(third);defender.id=third.id+1;defender.color='#ef442b';
 data.push(third,defender);
 const group=[data[0],data[1],third,defender];
 const routes=[[300,80,300,320],[400,160,400,400],[500,80,500,320],[400,40,400,340]];
 group.forEach((p,i)=>{
  const [x,y,u,v]=routes[i];
  Object.assign(p,{x,y,path:[{x:u,y:v}],start:0,end:100,closed:false,motionCues:[]});
 });
 data[2].passSequence=[[0,1,10,24],[1,2,34,48],[2,0,60,80]].map(([i,j,start,end])=>({from:group[i].id,to:group[j].id,start,end}));
 const seq=await page.evaluate(data=>window.resolveRondo(data,data[4].id),data);
 if(seq.length!==3||seq[2].to!==defender.id||seq[2].end!==70)throw Error('Intercepción inesperada');
 data[2].passSequence=seq;
 const shots=[],rows=['ms,poseedor,A0,A1,B0,B1,C0,C1,D0,D1,Ax,Az,Bx,Bz,Cx,Cz,Dx,Dz,balonX,balonY,balonZ'];
 let maxGap=0,previous,minStep=Infinity;
 for(let i=0;i<90;i++){
  const [frame,v]=await page.evaluate(async args=>[await window.foto(...args),window.rondo],[data,i,0]);
  if(!frame.startsWith('data:image/jpeg')||v.length!==19||!v.every(Number.isFinite))throw Error('Fotograma inválido '+i);
  const owner=i<=10?0:i<24?-1:i<=34?1:i<48?-1:i<=60?2:i<70?-1:3;
  if(owner>=0)maxGap=Math.max(maxGap,Math.abs(v[2*owner]),Math.abs(v[2*owner+1]));
  if(previous)for(const j of [8,10,12,14])minStep=Math.min(minStep,Math.hypot(v[j]-previous[j],v[j+1]-previous[j+1]));
  previous=v;shots.push(frame);rows.push([i*40,owner<0?'vuelo':'ABCD'[owner],...v].join(','));
 }
 fs.writeFileSync(path.join(out,'rondo.csv'),rows.join('\\n'));
 console.log('Rondo · contacto máximo (mm)',maxGap,'avance mínimo en 40 ms (mm)',minStep.toFixed(1),maxGap<10&&minStep>=59?'OK':'REVISAR');
 `+code.slice(last))
 .replace('window.foto=async','window.resolveRondo=planRondo;window.foto=async')
 .replace('max=79','max=89').replace('%80','%90')
 .replace('const target=a.g.position.clone().lerp(b.g.position,.5);','const target=a.g.position.clone().lerp(b.g.position,.5);target.x=0;')
 .replace('-2.6,2.6,1.625,-1.625','-4.5,4.5,2.8125,-2.8125')
 .replace('side?5:0,side?3:1.2,side?2:6','1,5,6')
 .replace('window.gap=[a,b]',`
 const runners=[a,b,models.get(objects[3].id),models.get(objects[4].id)];
 window.rondo=[...runners.flatMap(p=>p.pose.arms.map(arm=>arm.userData.tip.getWorldPosition(new T.Vector3()).distanceTo(center)-.115*s)),
 ...runners.flatMap(p=>[p.g.position.x,p.g.position.z]),...center.toArray()].map(v=>Math.round(v*1000));
 window.gap=[a,b]`);
 if(!code.includes('window.rondo=['))throw Error('Medición de rondo incompatible');
}
const run=new Function('require','__dirname','__filename','module',code);
if(!process.argv.includes('--check'))run(require,path.dirname(src),src,module);
