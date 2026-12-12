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
      items.push({type,id:data.id,updatedAt:data.updatedAt,data,deleted:false});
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
  const {items}=JSON.parse(new TextDecoder().decode(clear));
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
for(const [selector,action] of [['[data-backup]',backup],['[data-restore]',restore]]){
  q(selector).onclick=async()=>{
    const buttons=details.querySelectorAll('button');
    try{
      check(window.catalogReady&&window.studioSync,'Espera a que termine de cargar la aplicación.');
      check(globalThis.crypto?.subtle,'Se necesita HTTPS para el cifrado.');
      check(pass.value.length>=12&&pass.value!==getSettings().token,'Usa una contraseña propia de 12 caracteres o más, diferente del token.');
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
container.addEventListener('close',()=>{pass.value='';file.value='';status.textContent='';details.open=false});
})();
