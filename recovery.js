/* One-time recovery of saved browser records. Never read old connection settings. */
(()=>{
'use strict';
const container=document.getElementById('syncDialog');
const details=document.createElement('details');
details.innerHTML=`
<summary>Copias privadas y recuperación</summary>
<p>Solo registros guardados en este navegador. Las imágenes y vídeos se conservan como enlaces. No incluye ajustes de conexión ni cambios sin guardar.</p>
<label>Perfil para la copia
<select data-profile>
<option value="final">LUDOMUNDO 2.0</option>
<option value="alpha">Alpha y biblioteca de Studio</option>
<option value="original">MotorLab y diagramas Beta</option>
</select></label>
<p>Los perfiles anteriores solo se detectan en el mismo navegador y dirección de origen. Se conserva el original.</p>
<label>Contraseña de la copia (mínimo 12 caracteres)
<input data-pass type="password" autocomplete="new-password" minlength="12" maxlength="256"></label>
<p>Usa una frase única. Guárdala aparte. Si la pierdes, la copia no se podrá abrir.</p>
<button type="button" class="ghost" data-backup>Descargar copia cifrada</button>
<hr><label>Recuperar en este NAS desde un archivo .ludo
<input type="file" accept=".ludo" data-file></label>
<button type="button" class="ghost" data-restore>Comprobar antes de recuperar</button>
<hr><label>Biblioteca antigua de Studio (JSON sin contraseña)
<input type="file" accept=".json,application/json" data-studio-file></label>
<p>Solo se recuperan escenas activas. Se excluyen las marcadas como eliminadas en la copia.</p>
<button type="button" class="ghost" data-studio-restore>Comprobar biblioteca RC45</button>
<p role="status"></p>`;
details.className='recovery';
container.append(details);
const q=selector=>details.querySelector(selector);
const status=q('[role=status]'),pass=q('[data-pass]'),file=q('[data-file]');
const encoder=new TextEncoder(),magic=encoder.encode('LUDO2.01');
const maxBytes=15000000;
class Notice extends Error{}
function check(value,message){if(!value)throw new Notice(message)}
function legacy(profile){
  const prefix=profile==='alpha'?'ludomundo_alpha_':'motorlab_';
  const items=[];
  function readList(key,array=false,field='id'){
    const value=localStorage.getItem(key);
    if(value===null)return [];
    const parsed=JSON.parse(value);
    check(parsed&&typeof parsed==='object'&&Array.isArray(parsed)===array,'Formato anterior incompatible. Conserva el navegador de origen.');
    if(!array){
      for(const [id,row] of Object.entries(parsed)){
        check(id&&row?.[field]===id,'La clave y el identificador de un registro no coinciden. Conserva el navegador de origen para revisar la copia.');
      }
    }
    return Object.values(parsed);
  }
  for(const [suffix,type,array] of [['game_overrides','game',false],['sessions','session',true],['units','unit',true]]){
    for(const data of readList(prefix+suffix,array)){
      // Match buildLocalRecords without altering the source profile or masking invalid dates.
      const updatedAt=Object.hasOwn(data,'updatedAt')?data.updatedAt:'1970-01-01T00:00:00.000Z';
      items.push({type,id:data.id,updatedAt,data,deleted:false});
    }
  }
  for(const [suffix,type] of [['deleted_sessions','session'],['deleted_units','unit']]){
    for(const row of readList(prefix+suffix)){
      items.push({type,id:row.id,updatedAt:row.updatedAt,data:null,deleted:true});
    }
  }
  if(profile==='alpha'){
    const key='ludomundo_studio_library_v1';
    for(const data of readList(key,true)){
      items.push({type:'studio-representation',id:'studio:'+data.id,updatedAt:data.updated,data,deleted:false});
    }
    const tombs=JSON.parse(localStorage.getItem(key+'_deleted')||'{}');
    for(const [id,updatedAt] of Object.entries(tombs)){
      items.push({type:'studio-representation',id:'studio:'+id,updatedAt,data:null,deleted:true});
    }
  }else{
    for(const data of readList('ludo_diagrams_v1',false,'gameId')){
      items.push({type:'diagram',id:'diagram:'+data.gameId,updatedAt:data.updatedAt,data,deleted:false});
    }
  }
  return items;
}
function validate(items){
  check(Array.isArray(items)&&items.length,'No hay registros recuperables en ese perfil de este navegador.');
  check(items.length<=5000,'La copia supera los 5000 registros. Conserva los originales para revisión.');
  const seen=new Set();
  for(const item of items){
    check(typeof item.id==='string'&&item.id&&typeof item.updatedAt==='string'&&Number.isFinite(Date.parse(item.updatedAt)),
      'Registro sin identificador o fecha válida. No se modificarán los originales.');
    check(!seen.has(recordKey(item)),'Hay dos versiones del mismo registro. Se requiere revisión.');
    seen.add(recordKey(item));
  }
}
function adaptStudio45(data){
  const scene={...data};
  if(data.animation!==undefined){
    const a=data.animation;
    check(a&&[3000,6000,12000,24000].includes(a.duration)&&[0.5,1,2].includes(a.speed)&&
      typeof a.loop==='boolean'&&['duration','speed','loop'].every(k=>!Object.hasOwn(data,k)),
      'Ajustes de animación incompatibles. Conserva la copia original.');
    scene.duration=a.duration/1000;scene.speed=a.speed;scene.loop=a.loop;
    delete scene.animation;
  }
  scene.objects=data.objects.map(o=>{
    const item={...o};
    if(Object.hasOwn(o,'rotation')){
      check(Number.isFinite(o.rotation)&&Math.abs(o.rotation)<=180&&!Object.hasOwn(o,'angle'),'Giro incompatible.');
      item.angle=(o.rotation+360)%360;delete item.rotation;
    }
    if(Object.hasOwn(o,'timing')){
      const t=o.timing;
      check(t&&Number.isFinite(t.start)&&Number.isFinite(t.end)&&t.start>=0&&t.end<=1&&t.start<t.end&&
        o.path.length&&!Object.hasOwn(o,'start')&&!Object.hasOwn(o,'end'),'Turno incompatible.');
      item.start=t.start*100;item.end=t.end*100;delete item.timing;
    }
    return item;
  });
  return scene;
}
async function derive(salt,password){
  const base=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},base,
    {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function backup(password){
  const profile=q('[data-profile]').value;
  const items=profile==='final'?buildLocalRecords():legacy(profile);
  if(profile==='final')check(!unreadable.size,'Hay registros locales ilegibles. Conserva el navegador.');
  validate(items);
  const bytes=encoder.encode(JSON.stringify({profile,items,createdAt:new Date().toISOString()}));
  check(bytes.length<=maxBytes,'Copia demasiado grande. Conserva los datos de este dispositivo.');
  const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:magic},await derive(salt,password),bytes);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([magic,salt,iv,cipher],{type:'application/octet-stream'}));
  a.download='ludomundo-'+profile+'-'+Date.now()+'.ludo';a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  status.textContent='Descarga solicitada · '+items.length+' registros. Comprueba el archivo descargado.';
}
async function restore(password){
  const source=file.files[0];
  check(source&&source.size>52&&source.size<=maxBytes+52,'Selecciona un archivo .ludo válido.');
  const bytes=new Uint8Array(await source.arrayBuffer());
  check(magic.every((v,i)=>bytes[i]===v),'Formato de copia desconocido.');
  const key=await derive(bytes.slice(8,24),password);
  const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(24,36),additionalData:magic},key,bytes.slice(36))
    .catch(()=>{throw new Notice('Contraseña incorrecta o archivo dañado. No se han enviado datos.')});
  const {profile,items}=JSON.parse(new TextDecoder().decode(clear));
  if(profile==='alpha')for(const item of items){
    if(item.type==='studio-representation'&&!item.deleted)item.data=adaptStudio45(item.data);
  }
  return sendRecovery(items);
}
async function restoreStudio(){
  const source=q('[data-studio-file]').files[0];
  check(source&&source.size>0&&source.size<=maxBytes,'Elige la copia JSON de Studio.');
  const payload=JSON.parse(await source.text());
  check(payload?.format==='ludomundo-studio-backup-v1'&&typeof payload.libraryRaw==='string',
    'Formato incorrecto. Selecciona la copia original de representaciones de Studio.');
  const library=JSON.parse(payload.libraryRaw);
  const tombs=payload.deletedRaw==null?{}:JSON.parse(payload.deletedRaw);
  check(Array.isArray(library)&&library.length<=5000&&tombs&&typeof tombs==='object'&&!Array.isArray(tombs),
    'Biblioteca de Studio incompatible.');
  const items=[];
  for(const entry of library){
    check(typeof entry?.id==='string'&&entry.id.trim(),'Hay una representación sin identificador.');
    if(Object.hasOwn(tombs,entry.id))continue;
    const data=adaptStudio45(entry);
    items.push({type:'studio-representation',id:'studio:'+data.id,data,updatedAt:data.updated,deleted:false});
  }
  check(items.length,'No hay representaciones activas para recuperar.');
  return sendRecovery(items);
}
async function sendRecovery(items){
  validate(items);
  const {url,token}=getSettings();
  check(token,'Configura primero el acceso al NAS. La copia se ha podido abrir.');
  const headers={'X-MotorLab-Token':token,'Content-Type':'application/json'};
  const get=await fetch(url+'/sync',{headers,cache:'no-store',signal:AbortSignal.timeout(30000)});
  check(get.ok,'No se pudo consultar el NAS.');
  const snapshot=await get.json();
  check(snapshot.protocol===2&&Array.isArray(snapshot.items),'Servidor incompatible.');
  const index=list=>new Map(list.map(row=>[recordKey(row),fingerprint(row)]));
  const remote=index(snapshot.items),local=index(buildLocalRecords()),fresh=[];
  check(!unreadable.size,'Hay registros locales ilegibles. Se detiene la recuperación.');
  for(const item of items){
    const id=recordKey(item),body=fingerprint(item);
    for(const map of [local,remote])check(!map.has(id)||map.get(id)===body,
      'Hay versiones distintas para '+item.type+' '+item.id+'. No se ha aplicado el lote.');
    if(!remote.has(id))fresh.push({...item,version:0});
  }
  // Recheck matching rows under the same lock as the inserts. Preserve legacy envelopes.
  const stored=new Map(snapshot.items.map(row=>[recordKey(row),row]));
  const batch=items.map(row=>stored.get(recordKey(row))||row);
  const removed=fresh.filter(r=>r.deleted).length;
  if(fresh.length&&!confirm('Se añadirán '+(fresh.length-removed)+' registros y '+removed+' marcas de baja al NAS. No se reemplazará ningún registro. ¿Continuar?')){
    status.textContent='Comprobación terminada. Recuperación cancelada.';return;
  }
  const response=await fetch(url+'/recover',{method:'POST',headers,body:JSON.stringify({items:batch}),signal:AbortSignal.timeout(30000)});
  check(response.status!==422,'Faltan registros vinculados. Revisa juegos, sesiones y unidades de la copia. No se ha aplicado el lote.');
  check(response.ok,response.status===409?'Conflicto en el NAS. No se ha aplicado el lote.':'Recuperación sin confirmar. Repite la comprobación.');
  const result=await response.json(),confirmed=index(result.items);
  check(result.protocol===2&&items.every(r=>confirmed.get(recordKey(r))===fingerprint(r)),'Falta confirmación del NAS. Repite la comprobación.');
  if(!fresh.length){status.textContent='El NAS ya contiene los '+items.length+' registros idénticos.';return}
  status.textContent='NAS confirmado · '+fresh.length+' registros. Sincroniza para actualizar este dispositivo.';
}
for(const [selector,action] of [['[data-backup]',backup],['[data-restore]',restore],['[data-studio-restore]',restoreStudio]]){
  q(selector).onclick=async()=>{
    const buttons=details.querySelectorAll('button');
    try{
      check(window.catalogReady&&window.studioSync,'Espera a que termine de cargar la aplicación.');
      check(globalThis.crypto?.subtle,'Se necesita HTTPS para el cifrado.');
      if(action!==restoreStudio)check(pass.value.length>=12&&pass.value!==getSettings().token,'Usa una contraseña propia de 12 caracteres o más, diferente del token.');
      buttons.forEach(b=>b.disabled=true);
      status.textContent='Preparando la operación…';
      await action(pass.value);
    }catch(error){
      status.textContent=error instanceof Notice?error.message:'Operación sin confirmar. Conserva el original y comprueba la conexión y el archivo.';
    }finally{
      buttons.forEach(b=>b.disabled=false);pass.value='';
    }
  };
}
container.addEventListener('close',()=>{pass.value='';file.value='';q('[data-studio-file]').value='';status.textContent='';details.open=false});
})();

(()=>{
 const dialog=document.getElementById('syncDialog');
 const panel=document.createElement('section');
 panel.className='nas-trash';
 panel.innerHTML='<h3>Papelera del NAS</h3><p>Sesiones, unidades, juegos y representaciones de Studio que el NAS guardó antes de su eliminación. Al recuperar una unidad, sus sesiones permanecen independientes.</p><button class="ghost" type="button">Consultar papelera</button><p role="status"></p><div></div>';
 dialog.append(panel);
 const refresh=panel.querySelector('button'),status=panel.querySelector('[role=status]'),list=panel.querySelector('div');
 let busy=false;
 async function run(item){
   if(busy)return;
   const {url,token}=getSettings();
   if(!token){status.textContent='Configura primero la conexión con el NAS.';return}
   if(item&&!confirm('¿Recuperar «'+item.name+'» con su identificador original?'))return;
   busy=true;
   refresh.disabled=true;
   list.replaceChildren();
   status.textContent='Consultando el NAS…';
   try{
     const headers={'X-MotorLab-Token':token};
     const options={headers,signal:AbortSignal.timeout(30000),cache:'no-store'};
     if(item){
       headers['Content-Type']='application/json';
       options.method='POST';
       options.body=JSON.stringify({type:item.type,id:item.id,version:item.version});
     }
     const response=await fetch(url+(item?'/undelete':'/trash'),options);
     if(!response.ok){
       status.textContent=response.status===409?'La papelera cambió. Vuelve a consultarla.':
         response.status===422?'Faltan registros vinculados. Revisa primero las fichas originales.':'No se pudo confirmar la operación. Revisa la conexión y el token.';
       return;
     }
     const data=await response.json();
     if(item){
       if(data.id!==item.id||data.type!==item.type||data.version!==item.version+1)throw Error();
       if(activeSync)await activeSync;
       const synced=await syncNow({silent:true});
       const rows=item.type==='studio-representation'?window.studioSync.collect().filter(r=>!r.deleted):
         item.type==='unit'?units:item.type==='game'?games:savedSessions;
       status.textContent=synced&&rows.some(r=>r.id===item.id)?'Recuperación confirmada por el NAS.':'El NAS confirmó la recuperación. Sincroniza este dispositivo.';
       return;
     }
     if(!dialog.open)return;
     status.textContent=data.items.length?'Registros recuperables · '+data.items.length:'No hay registros recuperables.';
     for(const row of data.items){
       const line=document.createElement('p'),button=document.createElement('button');
       button.type='button';button.className='ghost';button.textContent='Recuperar';
       button.onclick=()=>run(row);
       line.append((row.type==='studio-representation'?'LUDO Studio':row.type==='unit'?'Unidad':'Sesión')+' · '+row.name+' · '+new Date(row.deletedAt).toLocaleString('es-ES')+' ',button);
       list.append(line);
     }
   }catch{status.textContent='Operación sin confirmar. Consulta la papelera y sincroniza antes de repetir.'}
   finally{busy=false;refresh.disabled=false}
 }
 refresh.onclick=()=>run();
 dialog.addEventListener('close',()=>{list.replaceChildren();status.textContent=''});
})();
