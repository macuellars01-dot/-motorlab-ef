let games=[], sources=[], session=[], savedSessions=[], units=[];
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'}[c]));
const KEYS={sessions:'ludomundo_final_sessions',units:'ludomundo_final_units',overrides:'ludomundo_final_game_overrides',deleted:'ludomundo_final_deleted_games',deletedSessions:'ludomundo_final_deleted_sessions',deletedUnits:'ludomundo_final_deleted_units',meta:'ludomundo_final_game_meta',settings:'ludomundo_final_sync_settings',sync:'ludomundo_final_sync_meta'};
const DEFAULT_API=location.origin+'/api';
const CATALOG_VERSION='2026-10-06T16:30:00.000Z';
let syncState='idle', syncTimer=null, sessionAddMode=false, sessionSelection=new Set(), videoThumbCache=new Map();

const unreadable=new Set();
function read(k,f){
 try{return JSON.parse(localStorage.getItem(k))??f}
 catch{unreadable.add(k);return f}
}
function write(k,v){
 try{
   if(unreadable.has(k))throw Error();
   localStorage.setItem(k,JSON.stringify(v));
 }catch{
   setSyncState('error','No se pudo escribir en este dispositivo');
   throw Error('Almacenamiento local lleno o ilegible. Conserva los datos y revisa el espacio disponible.');
 }
}
function now(){return new Date().toISOString()}
function uid(prefix){return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2,8)}`}
function aiProviderLabel(data){
  if(data.providerUsed==='simulated')return 'LUDO IA · Motor local (simulado)';
  if(data.providerUsed==='gemini')return 'LUDO IA · Gemini';
  if(data.providerUsed==='gpt')return data.fallbackReason?'LUDO IA · GPT tras cambio automático':'LUDO IA · GPT';
  return 'LUDO IA';
}
function getSettings(){return {url:DEFAULT_API,token:sessionStorage.getItem(KEYS.settings)||''}}
function setSyncState(state,msg){syncState=state;const el=$('#syncStatus');if(!el)return;const map={idle:['🟢','Sincronizado'],pending:['🟠','Cambios pendientes'],syncing:['🔄','Sincronizando…'],error:['🔴','Error']};const [icon,label]=map[state]||map.idle;el.textContent=`${icon} ${msg||label}`;el.className=`sync-status ${state}`}
function scheduleSync(){clearTimeout(syncTimer);const s=getSettings();if(!s.token)return;syncTimer=setTimeout(()=>syncNow({silent:true}),1200)}
function markPending(){if(syncState!=='syncing')setSyncState('pending',getSettings().token?'Pendiente del NAS':'Solo local');scheduleSync()}

async function init(){
  try{
    const gameResponse=await fetch('data/games.json',{cache:'no-store'});
    if(!gameResponse.ok)throw new Error(`games.json ${gameResponse.status}`);
    games=await gameResponse.json();
    if(!Array.isArray(games))throw new Error('games.json no es un array');

    // MotorLab v16.4-v92: mantener las 141 fichas recuperadas, pero NO cargar todavía la transcripción v62 hasta completar su revisión visual.
    const optionalCatalogPatch=async(path)=>{
      try{
        const r=await fetch(path,{cache:'no-store'});
        if(!r.ok)return[];
        const data=await r.json();
        return Array.isArray(data)?data:[];
      }catch(_){return[]}
    };
    const catalogPatch=await optionalCatalogPatch('data/catalog_patch_v60.json');
    const catalogAdditions=await optionalCatalogPatch('data/catalog_patch_v61_additions.json');
    const verifiedPatch=await optionalCatalogPatch('data/catalog_patch_v62_verified_141.json');
    const catalogById=new Map(games.map(g=>[g.id,g]));
    [...catalogPatch,...catalogAdditions,...verifiedPatch].forEach(p=>{
      if(p.op==='add') catalogById.set(p.id,p.data);
      else if(p.op==='update'&&catalogById.has(p.id)) catalogById.set(p.id,{...catalogById.get(p.id),...p.data});
    });
    const auditV62=await fetch('data/catalog_patch_v62_audit.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    auditV62.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV63=await fetch('data/catalog_patch_v63_corrections.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV63.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const integrityV64=await fetch('data/catalog_patch_v64_integrity.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    integrityV64.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV65=await fetch('data/catalog_patch_v65_corrections.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV65.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV66=await fetch('data/catalog_patch_v66_source_block_148_205.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV66.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV67=await fetch('data/catalog_patch_v67_integrity_final.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV67.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV68=await fetch('data/catalog_patch_v68_game002_final.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV68.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV69=await fetch('data/catalog_patch_v69_120j_titles.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV69.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV70=await fetch('data/catalog_patch_v70_cuarto_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV70.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV71=await fetch('data/catalog_patch_v71_tercero_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV71.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV72=await fetch('data/catalog_patch_v72_primero_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV72.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV73=await fetch('data/catalog_patch_v73_primeroB_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV73.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV74=await fetch('data/catalog_patch_v74_quinto_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV74.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV75=await fetch('data/catalog_patch_v75_sexto_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV75.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV76=await fetch('data/catalog_patch_v76_juegos6a12_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV76.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV77=await fetch('data/catalog_patch_v77_juegos6a12_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV77.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV78=await fetch('data/catalog_patch_v78_120j_titles.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV78.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV79=await fetch('data/catalog_patch_v79_infantil_integrity.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV79.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV80=await fetch('data/catalog_patch_v80_juegos6a12_integrity.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV80.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV81=await fetch('data/catalog_patch_v81_libro_integrity.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV81.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV82=await fetch('data/catalog_patch_v82_juegos6a12_magos.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const correctionsV83=await fetch('data/catalog_patch_v83_juegos6a12_compound_titles.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const correctionsV84=await fetch('data/catalog_patch_v84_juegos6a12_early_titles.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const correctionsV85=await fetch('data/catalog_patch_v85_juegos6a12_mid_titles.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const correctionsV86=await fetch('data/catalog_patch_v86_juegos6a12_conos.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const correctionsV87=await fetch('data/catalog_patch_v87_120juegos_confirmed_titles.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const correctionsV88=await fetch('data/catalog_patch_v88_120juegos_author_titles.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    const correctionsV89=await fetch('data/catalog_patch_v89_120juegos_ocr_fragments.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV82.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    correctionsV83.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    correctionsV84.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    correctionsV85.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    correctionsV86.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    correctionsV87.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    correctionsV88.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    correctionsV89.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    const correctionsV90=await fetch('data/catalog_patch_v90_global_audit.json',{cache:'no-store'}).then(r=>r.ok?r.json():[]).catch(()=>[]);
    correctionsV90.forEach(p=>{const g=catalogById.get(p.id);if(g&&p.op==='update')Object.assign(g,p.data)});
    // Limpieza final de transcripciones de juegos 6a12años: la ficha conserva
    // desarrollo, reglas y variantes, pero no repite los campos bibliográficos.
    catalogById.forEach(g=>{
      if(!String(g.id||'').startsWith('j6a12-'))return;
      const d=String(g.description||'');
      if(!/Desarrollo:/i.test(d))return;
      const parts=[];
      const md=d.match(/Desarrollo:\s*(.*?)(?=\nReglas?:|\nVariantes:|$)/is);
      const mr=d.match(/Reglas?:\s*(.*?)(?=\nVariantes:|$)/is);
      const mv=d.match(/Variantes:\s*(.*)$/is);
      if(md)parts.push('Desarrollo: '+md[1].replace(/\s+/g,' ').trim());
      if(mr)parts.push('Reglas: '+mr[1].replace(/\s+/g,' ').trim());
      if(mv)parts.push('Variantes: '+mv[1].replace(/\s+/g,' ').trim());
      if(parts.length)g.description=parts.join(' ');
    });
    games=[...catalogById.values()];
    console.info('[MotorLab] Catálogo v16.4-v93 · auditoría global OCR:',games.length,'registros');



    // sources.json is optional: if it fails, the game catalog still loads.
    try{
      const sourceResponse=await fetch('data/sources.json',{cache:'no-store'});
      sources=sourceResponse.ok?await sourceResponse.json():[];
      if(!Array.isArray(sources))sources=[];
    }catch(sourceError){
      console.warn('No se pudo cargar sources.json:',sourceError);
      sources=[];
    }

    savedSessions=read(KEYS.sessions,[]); units=read(KEYS.units,[]);
    applyGameLocalState();
    $('#totalGames').textContent=games.length;
    $('#sessionCount').textContent=session.length;
    buildFilters(); renderGames(); renderSaved(); renderUnits(); renderSources(); renderSession();
    $('#sessionDate').value=new Date().toISOString().slice(0,10);
    loadSyncSettingsUI(); setSyncState('pending','Sin comprobar');
    updateTotals();

    renderHome();window.catalogReady=true;
    if(getSettings().token) syncNow({silent:true}); else setSyncState('pending','Solo local');
    window.addEventListener('online',()=>syncNow({silent:true}));
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&getSettings().token)syncNow({silent:true})});
    setInterval(()=>{if(document.visibilityState==='visible'&&getSettings().token&&syncState!=='syncing')syncNow({silent:true})},60000);
  }catch(e){
    console.error(e);
    $('#resultSummary').textContent='Error al cargar el catálogo';
    $('#empty')?.classList.remove('hidden');
    setSyncState('error');
  }
}
// Tombstones de juegos eliminados: formato objeto {id:updatedAt}; se
// tolera el histórico array de ids sin marca de tiempo.
function deletedGames(){const raw=read(KEYS.deleted,{});const out={};
 if(Array.isArray(raw)){for(const id of raw)out[id]={id,updatedAt:'1970-01-01T00:00:00.000Z'}}
 else if(raw&&typeof raw==='object')for(const [id,v] of Object.entries(raw))out[id]=typeof v==='string'?{id:v,updatedAt:'1970-01-01T00:00:00.000Z'}:v;
 return out}
function deleteGame(id){
 const g=games.find(x=>x.id===id);
 if(!g)return;
 if(!confirm(`¿Eliminar el juego "${g.title}"? Quedará en la papelera del NAS y podrá recuperarse desde la sincronización.`))return;
 const tombs=deletedGames();
 tombs[id]={id,updatedAt:now()};
 write(KEYS.deleted,tombs);
 const overrides=read(KEYS.overrides,{});
 delete overrides[id];
 write(KEYS.overrides,overrides);
 games=games.filter(x=>x.id!==id);
 gameDialog.close();
 renderGames();
 markPending();
}
function applyGameLocalState(){
  const overrides=read(KEYS.overrides,{}), deleted=new Set(Object.keys(deletedGames()));
  games=games.filter(g=>!deleted.has(g.id)).map(g=>({...g,...(overrides[g.id]||{}),updatedAt:(overrides[g.id]?.updatedAt||g.updatedAt||CATALOG_VERSION)}));
  Object.values(overrides).forEach(g=>{if(g?.id&&g.title&&!games.some(x=>x.id===g.id)&&!deleted.has(g.id))games.push(g)});
}
window.deleteGame=deleteGame;
function persistGame(g){const o=read(KEYS.overrides,{});o[g.id]={...g,updatedAt:g.updatedAt||now()};write(KEYS.overrides,o);markPending()}
function normalize(s){return String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()}
function materialTag(m){
  const x=normalize(m);
  if(!x||x==='no especificado'||x==='ninguno'||x.includes('sin material')||x.includes('sin materiales')||x.includes('ningun material'))return'Sin material';
  if(/pelot|balon|balones/.test(x))return'Balones/pelotas';
  if(x.includes('aro'))return'Aros';
  if(/\b(?:chinos?|conos? (?:bajos?|planos?)|setas?)\b/.test(x))return'Chinos';
  if(x.includes('cono'))return'Conos';
  if(/cuerda|comba/.test(x))return'Cuerdas/combas';
  if(/pica|picas/.test(x))return'Picas';
  if(/pañuel|panuel|petos?|chalecos?/.test(x))return'Pañuelos/petos';
  if(/colchoneta/.test(x))return'Colchonetas';
  if(/raqueta/.test(x))return'Raquetas';
  if(/tiza|yeso/.test(x))return'Tizas';
  if(/globo/.test(x))return'Globos';
  if(/tarjet|cartulina|cartas/.test(x))return'Tarjetas';
  if(/banco|vallas?/.test(x))return'Bancos/vallas';
  if(/variado|diverso|varios materiales|material diverso/.test(x))return'Material variado';
  return'Otros';
}
function ageBucket(g){
  const x=normalize(Array.isArray(g?.age)?g.age.join(' '):g?.age);
  if(!x)return'No especificada';
  if(/infantil|3\s*(?:-|a|hasta)\s*6|4\s*(?:-|a|hasta)\s*6/.test(x))return'Infantil';
  if(/1\.?\s*(?:º|o)?\s*(?:-|a)\s*2|primer|segundo/.test(x))return'1.º-2.º Primaria';
  if(/3\.?\s*(?:º|o)?\s*(?:-|a)\s*4|tercer|cuarto/.test(x))return'3.º-4.º Primaria';
  if(/5\.?\s*(?:º|o)?\s*(?:-|a)\s*6|quinto|sexto/.test(x))return'5.º-6.º Primaria';
  if(/primaria|todas|cualquier edad/.test(x))return'Primaria';
  return'No especificada';
}
function spaceBucket(g){
  const x=normalize(g?.space);
  if(!x)return'No especificado';
  if(/aula|clase|interior|cerrado|gimnasio/.test(x))return'Interior';
  if(/patio|pista|cancha|exterior|aire libre/.test(x))return'Exterior';
  if(/agua|piscina/.test(x))return'Acuático';
  return g.space||'No especificado';
}function intensityBucket(g){
  const x=normalize(g?.intensity);
  if(!x)return'No especificada';
  if(/muy\s*baja|baja|suave|ligera/.test(x))return'Baja';
  if(/muy\s*alta|alta|intensa|elevada/.test(x))return'Alta';
  if(/media|moderada/.test(x))return'Media';
  return'No especificada';
}
function materialTags(m){
  const x=normalize(m);
  const patterns=[
    ['Balones/pelotas',/\b(?:pelotas?|balon(?:es)?)\b/],['Aros',/\baros?\b/],['Conos',/\bconos?\b(?!\s+(?:chinos?|bajos?|planos?)\b)/],['Chinos',/\b(?:chinos?|conos? (?:bajos?|planos?)|setas?)\b/],
    ['Cuerdas/combas',/\b(?:cuerdas?|combas?)\b/],['Picas',/\b(?:picas?|bastones?|baston|palos?)\b/],
    ['Pañuelos/petos',/\b(?:panuelos?|petos?|chalecos?)\b/],['Colchonetas',/\bcolchonetas?\b/],
    ['Raquetas',/\braquetas?\b/],['Tizas',/\b(?:tizas?|yeso)\b/],['Globos',/\bglobos?\b/],
    ['Tarjetas',/\b(?:tarjetas?|cartulinas?|cartas?)\b/],['Bancos/vallas',/\b(?:bancos?|vallas?)\b/],
    ['Porterías',/\bporterias?\b/]
  ];
  const tags=patterns.filter(([,pattern])=>pattern.test(x)).map(([label])=>label);
  return tags.length?tags:[materialTag(m)];
}
function ageBuckets(g){
  const age=normalize(g.age),course=normalize(g.course);
  const cycles=['1.º-2.º Primaria','3.º-4.º Primaria','5.º-6.º Primaria'];
  if(String(g.id||'').startsWith('video-')){
    const found=cycles.filter((_,i)=>includesCourse(g,String(2*i+1))||includesCourse(g,String(2*i+2)));
    if(found.length)return found;
    const match=age.match(/(\d{1,2})\s*(?:(?:-|–|—|a|hasta)\s*(\d{1,2}))?\s*anos/);
    if(match){
      const low=Number(match[1]),high=Number(match[2]||match[1]),out=[];
      if(low<=5&&high>=3)out.push('Infantil');
      for(let i=0;i<3;i++)if(low<=7+2*i&&high>=6+2*i)out.push(cycles[i]);
      if(out.length)return out;
    }
  }
  return [ageBucket(g)];
}
function spaceBuckets(g){
  const x=normalize(g.space),out=[];
  if(/aula|clase|interior|cerrado|gimnasio/.test(x))out.push('Interior');
  if(/patio|pista|cancha|exterior|aire libre/.test(x))out.push('Exterior');
  if(/agua|piscina/.test(x))out.push('Acuático');
  return out.length?out:[spaceBucket(g)];
}
function ageCompatible(g,cycle){const ages=ageBuckets(g);return ages.includes('Primaria')||ages.includes(cycle)}
function inferIntensity(g){
  const v=normalize(g?.intensity);
  if(v.includes('baja'))return'Baja';
  if(v.includes('media'))return'Media';
  if(v.includes('alta'))return'Alta';
  return'No especificada';
}
function uniqSorted(values){return [...new Set(values.filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'es',{sensitivity:'base'}))}
// Group imported videos by platform, not the individual author/license text.
// Preserve bibliographic sources and the full original attribution in each ficha.
const VIDEO_SOURCES=['Facebook','Instagram','TikTok','YouTube'];
function sourceLabel(g){
  const source=String(g.source||'').trim();
  if(String(g.id||'').startsWith('video-')){
    const prefix=source.split(' · ')[0].trim();
    const platform=VIDEO_SOURCES.find(name=>normalize(name)===normalize(prefix));
    if(platform)return platform;
    try{
      const u=new URL(g.videoSource||g.videoUrl),host=u.hostname.toLowerCase();
      if(u.protocol==='https:'&&!u.username&&!u.password){
        const groups=[['Facebook',['facebook.com','fb.watch']],['Instagram',['instagram.com']],['TikTok',['tiktok.com']],['YouTube',['youtube.com','youtu.be','youtube-nocookie.com']]];
        for(const [name,domains] of groups)if(domains.some(domain=>host===domain||host.endsWith('.'+domain)))return name;
      }
    }catch(_){}
  }
  return source||'Fuente no especificada';
}
function gameCreationOrigins(g){
  const id=String(g.id||''),source=normalize(g.source),origins=new Set();
  const ai=/creacion original mediante ia|propuesta de chatgpt|ludo ia|inteligencia artificial/.test(source);
  const own=/creacion propia|elaboracion propia/.test(source);
  const video=id.startsWith('video-')||/ludo video ia/.test(source);
  if(ai||id.startsWith('ai-'))origins.add('ai');
  if(own||((g.manual===true||id.startsWith('manual-'))&&!ai&&!video))origins.add('own');
  if(video)origins.add('video');
  const platforms=[['facebook',['facebook.com','fb.watch']],['instagram',['instagram.com']],['tiktok',['tiktok.com']],['youtube',['youtube.com','youtu.be','youtube-nocookie.com']]];
  for(const [name,domains] of platforms){
    if(source===name||source.startsWith(name+' ·')||source.startsWith(name+' -'))origins.add(name);
    for(const url of [g.videoSource,g.videoUrl]){
      try{
        const u=new URL(url),host=u.hostname.toLowerCase();
        if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password&&domains.some(domain=>host===domain||host.endsWith('.'+domain)))origins.add(name);
      }catch(_){}
    }
  }
  return origins;
}
function sourceOptions(){
  return uniqSorted([...games.map(sourceLabel),...VIDEO_SOURCES,'Creación propia','Creación original mediante IA','Propuesta de ChatGPT revisada en LUDOMUNDO']);
}
function refreshSourceFilters(){
  const options=sourceOptions();
  for(const suffix of ['','Dialog']){
    const node=$('#sourceFilters'+suffix);
    if(!node)continue;
    const inputs=[...node.querySelectorAll('input')];
    if(inputs.length===options.length&&inputs.every((input,i)=>input.value===options[i]))continue;
    const checked=new Set(inputs.filter(input=>input.checked).map(input=>sourceKey(input.value)));
    node.innerHTML=options.map(o=>'<label class="check"><input type="checkbox" value="'+esc(o)+'"'+(checked.has(sourceKey(o))?' checked':'')+'> '+esc(o)+'</label>').join('');
  }
}
function sourceKey(v){
  return normalize(String(v||'').split('/').pop().trim());
}
function rawGroupings(g){return Array.isArray(g.groupings)&&g.groupings.length?g.groupings:['No especificado']}
function rawObjectives(g){return Array.isArray(g.objectives)&&g.objectives.length?g.objectives:['No especificado']}
function normalizedLabels(values,patterns){
  const text=normalize(values.join(' '));
  const labels=patterns.filter(([,regex])=>regex.test(text)).map(([label])=>label);
  return labels.length?labels:['No especificado'];
}
function groupingValues(g){
  const raw=rawGroupings(g);
  return String(g.id||'').startsWith('video-')?normalizedLabels(raw,[
    ['Individual',/individual|uno a uno|por turnos/],['Parejas',/pareja|duo/],
    ['Pequeños grupos',/equipos?|grupos? pequenos|pequenos grupos|trios|filas|relevos/],['Gran grupo',/gran grupo|grupo clase|todo el grupo|colectivo/]]):raw;
}
function objectiveValues(g){
  const raw=rawObjectives(g);
  return String(g.id||'').startsWith('video-')?normalizedLabels(raw,[
    ['Lanzamiento',/lanz|recepci/],['Saltos',/salt/],['Giros',/giro|rotaci/],['Desplazamientos y carrera',/desplaz|carrera|velocidad|agilidad/],
    ['Equilibrio',/equilib/],['Coordinación',/coordin|oculo|visomotr/],['Conducción y manejo',/conducc|manejo|control (?:de |del )?(?:balon|pelota)|manipul/],
    ['Percepción y atención',/percep|atenci|reacci|orientaci/],['Ritmo y expresión',/ritmo|expresi/],['Cooperación',/cooper|colabor|trabajo en equipo/],
    ['Oposición y persecución',/oposici|persecuci/],['Predeporte',/predeport/],['Relajación y vuelta a la calma',/relaja|calma/]]):raw;
}
function buildFilters(){
  const sources=sourceOptions();
  const configs=[
    ['ageFilters',['Infantil','1.º-2.º Primaria','3.º-4.º Primaria','5.º-6.º Primaria','Primaria','No especificada']],
    ['materialFilters',['Sin material','Balones/pelotas','Aros','Conos','Chinos','Cuerdas/combas','Picas','Pañuelos/petos','Colchonetas','Raquetas','Tizas','Globos','Tarjetas','Bancos/vallas','Porterías','Material variado','Otros']],
    ['spaceFilters',['Interior','Exterior','Acuático','No especificado']],
    ['intensityFilters',['Baja','Media','Alta','No especificada']],
    ['sourceFilters',sources],
    ['groupingFilters',['Individual','Parejas','Pequeños grupos','Gran grupo','No especificado']],
    ['objectiveFilters',['Lanzamiento','Saltos','Giros','Desplazamientos y carrera','Equilibrio','Coordinación','Conducción y manejo','Percepción y atención','Ritmo y expresión','Cooperación','Oposición y persecución','Predeporte','Relajación y vuelta a la calma','No especificado']]
  ];
  for(const [id,opts] of configs){
    const html=opts.map(o=>`<label class="check"><input type="checkbox" value="${esc(o)}"> ${esc(o)}</label>`).join('');
    const a=$('#'+id), b=$('#'+id+'Dialog');
    if(a)a.innerHTML=html; if(b)b.innerHTML=html;
  }
  const courseOptions=Array.from({length:6},(_,i)=>'<option value="'+(i+1)+'">'+(i+1)+'.º de Primaria</option>').join('');
  for(const suffix of ['','Dialog']){
    const age=$('#ageFilters'+suffix).parentElement;
    const block=document.createElement('div');
    block.className='filter-group field-filters';
    block.innerHTML='<label>Curso indicado<select data-field="course"><option value="">Todos los cursos</option>'+courseOptions+'</select></label>'+
      '<label>Tipo de juego<input data-field="type" type="search" placeholder="Ej. cooperativo"></label>'+
      '<label>Descripción<input data-field="description" type="search" placeholder="Ej. saltar aros"></label>'+
      '<label>Origen de creación<select data-field="creation"><option value="">Todos</option><option value="own">Creación propia</option><option value="ai">Creación mediante IA</option><option value="video">LUDO Vídeo IA</option><option value="facebook">Facebook</option><option value="youtube">YouTube</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option></select></label>';
    age.after(block);
  }
  $('#filters').addEventListener('input',renderGames);
}
// Mobile controls are a draft until the user applies them.
function copyFilters(from,to){
  for(const key of filterGroups){
    const checked=new Set(selected('#'+key+from));
    for(const input of $$('#'+key+to+' input'))input.checked=checked.has(input.value);
  }
  $('#ocrOnly'+to).checked=$('#ocrOnly'+from).checked;
  const source=from?'#filterDialog':'#filters',dest=to?'#filterDialog':'#filters';
  for(const input of $$(source+' [data-field]'))$(dest+' [data-field="'+input.dataset.field+'"]').value=input.value;
}
function clearAllFilters(){
  $$('#filters input[type="checkbox"], #filterDialog input[type="checkbox"]').forEach(x=>x.checked=false);
  $$('#filters [data-field], #filterDialog [data-field]').forEach(x=>x.value='');
  $('#favoritesOnly').checked=false;$('#search').value='';renderGames();
}
const filterGroups=['ageFilters','materialFilters','spaceFilters','intensityFilters','sourceFilters','groupingFilters','objectiveFilters'];
function selected(sel){return $$(sel+' input:checked').map(x=>x.value)}
function includesCourse(g,number){
  const age=normalize(g.age);
  // Never interpret ages such as “6-8 años” as school years.
  let value=normalize(g.course).trim();
  if(!value&&/(º|\bcurso|\bprimer|\bsegundo|\btercer|\bcuarto|\bquinto|\bsexto)/.test(age))value=age;
  if(!value||/\banos\b|\bciclo/.test(value))return false;
  const words=['primer','segundo','tercer','cuarto','quinto','sexto'];
  value=value.replace(/\b(primero?|segundo|tercero?|cuarto|quinto|sexto)\b/g,word=>String(1+words.findIndex(w=>word.startsWith(w))))
    .replace(/([1-6])\s*\.?[º°o]/g,'$1');
  for(const range of value.matchAll(/\b([1-6])\s*(?:-|–|—|a|al|hasta)\s*([1-6])\b/g)){
    if(+range[1]<=number&&number<=+range[2])return true;
  }
  return (value.match(/\b[1-6]\b/g)||[]).includes(number);
}
function catalogMatcher(){
  const words=v=>normalize(v).trim().split(/\s+/).filter(Boolean);
  const fields=Object.fromEntries($$('#filters [data-field]').map(el=>[el.dataset.field,el.value.trim()]));
  const q=words($('#search').value),types=words(fields.type),descriptions=words(fields.description);
  const favorites=$('#favoritesOnly').checked,review=$('#ocrOnly').checked;
  const groupsChecked=filterGroups.map(key=>selected('#'+key));
  const [ages,mats,spaces,ints,srcs,groups,objs]=groupsChecked;
  const total=groupsChecked.flat().length+Object.values(fields).filter(Boolean).length+Number(favorites)+Number(review);
  $('#activeFilterCount').textContent=total?total+' filtro'+(total===1?' activo':'s activos'):'Sin filtros';
  $('#filterToggle').textContent='☰ Filtrar juegos'+(total?' ('+total+')':'');
  return g=>{
    if((favorites&&!g.favorite)||(review&&!g.needsReview))return false;
    if(fields.creation&&!gameCreationOrigins(g).has(fields.creation))return false;
    if(fields.course&&!includesCourse(g,fields.course)&&!(String(g.id||'').startsWith('video-')&&!g.course&&ageCompatible(g,Number(fields.course)<=2?'1.º-2.º Primaria':Number(fields.course)<=4?'3.º-4.º Primaria':'5.º-6.º Primaria')))return false;
    if(!types.every(word=>normalize(g.type).includes(word)))return false;
    if(!descriptions.every(word=>normalize(g.description).includes(word)))return false;
    if(q.length){
      const text=normalize([g.id,g.title,g.description,g.material,g.age,g.course,g.source,g.space,g.intensity,g.type,g.rules,g.development,...groupingValues(g),...objectiveValues(g),...rawGroupings(g),...rawObjectives(g)].join(' '));
      if(!q.every(term=>text.includes(term)))return false;
    }
    return (!ages.length||ages.some(v=>ageBuckets(g).includes(v)))
      &&(!mats.length||mats.some(v=>materialTags(g.material).includes(v)))
      &&(!spaces.length||spaces.some(v=>spaceBuckets(g).includes(v)))
      &&(!ints.length||ints.includes(intensityBucket(g)))
      &&(!srcs.length||srcs.some(v=>sourceKey(v)===sourceKey(sourceLabel(g))))
      &&(!groups.length||groups.some(v=>groupingValues(g).includes(v)))
      &&(!objs.length||objs.some(v=>objectiveValues(g).includes(v)));
  };
}
function youtubeVideoId(url){
 try{
   const u=new URL(url);
   if(u.protocol!=='https:')return null;
   const parts=u.pathname.split('/').filter(Boolean);
   const id=u.hostname==='youtu.be'?parts[0]:
     ['youtube.com','www.youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(u.hostname)?
     (u.searchParams.get('v')||(['shorts','embed','live'].includes(parts[0])?parts[1]:null)):null;
   return /^[a-zA-Z0-9_-]{11}$/.test(id||'')?id:null;
 }catch{return null}
}
function videoSearch(form){
 const box=document.createElement('fieldset');
 box.className='full';
 box.innerHTML='<legend>Buscar vídeos explicativos</legend><label>Nombre o palabras de las reglas<input type="search" maxlength="160"></label><p>Comprueba las reglas antes de asociar el vídeo.</p><div></div><a target="_blank" rel="noopener noreferrer">Buscar estas palabras en YouTube ↗</a>';
 form.querySelector('[name=videoUrl]').closest('label').after(box);
 const query=box.querySelector('input'),out=box.querySelector('div');
 query.value=form.elements.title.value.slice(0,160);
 const search=document.createElement('button'),remote=document.createElement('div');
 search.type='button';search.textContent='Buscar en Wikimedia Commons';
 remote.setAttribute('aria-live','polite');
 box.append(search,remote);
 let request;
 query.addEventListener('input',()=>{
   request?.abort();remote.replaceChildren();search.disabled=false;
 });
 search.onclick=async()=>{
   const terms=query.value.trim(),{url,token}=getSettings();
   if(!terms||!token){remote.textContent='Escribe palabras de búsqueda y configura el acceso al NAS.';return}
   const active=request=new AbortController();
   search.disabled=true;remote.textContent='Consultando vídeos públicos…';
   try{
     const response=await fetch(url+'/videos/search',{method:'POST',
       headers:{'X-MotorLab-Token':token,'Content-Type':'application/json'},
       body:JSON.stringify({query:terms}),signal:active.signal});
     if(!response.ok)throw Error();
     const {videos}=await response.json();
     if(active.signal.aborted)return;
     remote.textContent=videos.length?'Comprueba el contenido y la licencia en la fuente antes de elegir.':'Sin vídeos en Commons. Prueba otras palabras.';
     for(const video of videos){
       const row=document.createElement('article'),title=document.createElement('h4');
       const source=document.createElement('a'),preview=document.createElement('video'),use=document.createElement('button');
       if(new URL(video.url).origin!=='https://upload.wikimedia.org'||new URL(video.source).origin!=='https://commons.wikimedia.org')continue;
       title.textContent=video.title;
       source.href=video.source;source.target='_blank';source.rel='noopener noreferrer';source.textContent='Autor y licencia en Commons';
       preview.controls=true;preview.playsInline=true;preview.preload='none';preview.src=video.url;
       preview.style.cssText='display:block;width:100%;max-height:260px;margin:10px 0';
       use.type='button';use.textContent='Asociar este vídeo';
       use.onclick=()=>{
         form.elements.videoUrl.value=video.url;
         form.elements.videoUrl.dispatchEvent(new Event('input'));
         form.dataset.videoSource=video.source;
         preview.pause();remote.textContent='Vídeo seleccionado. Guarda la ficha para confirmar el cambio.';
       };
       row.append(title,source,preview,use);remote.append(row);
     }
   }catch{
     if(!active.signal.aborted)remote.textContent='No se pudo consultar Commons. Revisa la conexión e inténtalo de nuevo.';
   }finally{if(active===request)search.disabled=false}
 };
 query.oninput=()=>{
   const words=normalize(query.value).trim().split(/\s+/).filter(Boolean);
   box.querySelector('a').href='https://www.youtube.com/results?search_query='+encodeURIComponent(query.value+' educación física');
   out.replaceChildren();
   const matches=games.filter(g=>g.videoUrl&&normalizeNasMediaUrl(g.videoUrl)&&words.every(w=>normalize([g.title,g.description,g.rules].join(' ')).includes(w)));
   out.textContent=matches.length?'Vídeos del catálogo · '+matches.length:'Sin vídeos coincidentes en el catálogo.';
   for(const g of matches.slice(0,12)){
     const row=document.createElement('p'),a=document.createElement('a'),b=document.createElement('button');
     a.textContent='Ver · '+g.title;a.href=displayMedia(g.videoUrl);a.target='_blank';a.rel='noopener noreferrer';
     b.type='button';b.textContent='Usar este vídeo';
     b.onclick=()=>{form.elements.videoUrl.value=g.videoUrl;form.elements.videoUrl.dispatchEvent(new Event('input'))};
     row.append(a,' ',b);out.append(row);
   }
 };
 query.oninput();
}
function normalizeNasMediaUrl(value){
  const raw=String(value||'').trim();
  if(!raw)return '';
  try{
    const u=new URL(raw,location.href);
    if(!['http:','https:'].includes(u.protocol)||u.username||u.password)return '';
    return raw;
  }catch(_){return ''}
}
let legacyMedia=[];
function displayMedia(value){
  const raw=normalizeNasMediaUrl(value);
  if(!raw||!legacyMedia.length||!/^https?:\/\//i.test(raw))return raw;
  const source=new URL(raw);
  for(const base of legacyMedia){
    if(source.origin!==base.origin||!source.pathname.startsWith(base.pathname))continue;
    const tail=source.pathname.slice(base.pathname.length);
    if(/^(images|videos)\/.+/.test(tail)){
      // Signed queries belong only to the old host. Keep them on the original record.
      return location.origin+'/motorlab/media/'+tail+source.hash;
    }
  }
  return raw;
}
function configuredVideo(url){
  const base=new URL(NAS_BASE_URL);
  const prefix=base.pathname.replace(/\/$/,'')+'/videos/';
  return url.origin===base.origin && url.pathname.startsWith(prefix) &&
    !url.pathname.slice(prefix.length).includes('/') && !url.search;
}
function normalizeImageUrls(value){const list=Array.isArray(value)?value.map(v=>String(v||'').trim()):String(value||'').split(/[\n,]+/).map(v=>v.trim());return list.map(normalizeNasMediaUrl).filter(Boolean)}
function imageThumbMarkup(urls,extraClass=''){const list=normalizeImageUrls(urls).map(displayMedia);if(!list.length)return'';return '<div class="image-gallery '+extraClass+'">'+list.map((url,i)=>'<a class="image-thumb" href="'+esc(url)+'" data-image-url="'+esc(url)+'" data-image-index="'+i+'" title="Ampliar imagen"><img src="'+esc(url)+'" alt="Imagen del juego '+(i+1)+'" loading="lazy" decoding="async"></a>').join('')+'</div>'}
function imageCardMarkup(urls,extraClass=''){const url=displayMedia(firstImageUrl(urls));if(!url)return'';return '<div class="image-gallery '+extraClass+'"><a class="image-thumb image-card-thumb" href="'+esc(url)+'" data-image-url="'+esc(url)+'" title="Ampliar imagen"><img src="'+esc(url)+'" alt="Imagen del juego" loading="lazy" decoding="async"></a></div>'}
function firstImageUrl(value){return normalizeImageUrls(value)[0]||''}
function videoPosterUrl(url){
  try{
    url=displayMedia(url);
    const u=new URL(url,location.href);
    if(u.origin===location.origin && /^\/(?:motorlab\/)?media\/videos\/ludo-importados\/[a-f0-9]{64}\.mp4$/.test(u.pathname)){
      return u.pathname.replace('/videos/','/images/').replace(/\.mp4$/,'-poster.jpg');
    }
    if(configuredVideo(u) && /\.mp4$/i.test(u.pathname)){
      const filename=decodeURIComponent(u.pathname.split('/').pop()||'');
      const stem=filename.substring(0,filename.length-4);
      return NAS_BASE_URL+'/images/'+encodeURIComponent(stem+'-poster.jpg');
    }
  }catch(_){}
  return '';
}
function videoThumbMarkup(url,extraClass='',posterUrl=''){
  url=displayMedia(url);
  if(!url)return'';
  const id=youtubeVideoId(url);
  const nasPoster=videoPosterUrl(url);
  const poster=posterUrl||nasPoster||(id?'https://img.youtube.com/vi/'+encodeURIComponent(id)+'/hqdefault.jpg':'');
  if(poster)return '<div class="video-thumb '+extraClass+'" data-video-url="'+esc(url)+'" data-poster-url="'+esc(poster)+'"><img src="'+esc(poster)+'" alt="Miniatura del vídeo" loading="lazy" decoding="async" style="width:100%;height:100%;object-fit:cover;display:block"><span class="video-play">▶</span></div>';
  return '<div class="video-thumb '+extraClass+'" data-video-url="'+esc(url)+'"><div class="video-thumb-loading">Cargando vídeo…</div><span class="video-play">▶</span></div>';
}
function videoPreviewUrl(url){
  url=displayMedia(url);
  try{
    const u=new URL(url,location.href);
    if(/^https?:$/i.test(u.protocol)){
      u.hash='t=1.5';
      return u.toString();
    }
  }catch(_){}
  return url;
}
function nasH264FallbackUrl(value){
  try{
    const u=new URL(value,location.href);
    if(!configuredVideo(u))return'';
    const filename=decodeURIComponent(u.pathname.split('/').pop()||'');
    if(!/\.mp4$/i.test(filename)||/ H264\.mp4$/i.test(filename))return'';
    const replacement=filename.replace(/\.mp4$/i,' H264.mp4');
    u.pathname=u.pathname.slice(0,u.pathname.lastIndexOf('/')+1)+encodeURIComponent(replacement);
    u.hash='';
    return u.toString();
  }catch(_){return''}
}
function renderVideoFrame(container,url){
  if(!container||!url||youtubeVideoId(url))return;
  const video=document.createElement('video');
  // En iPhone/iPad WebKit puede mostrar un <video> negro hasta que empieza
  // una reproducción inline. Lo reproducimos en silencio y lo pausamos
  // inmediatamente alrededor de 1,5 s para forzar el pintado del fotograma.
  video.src=videoPreviewUrl(url);
  video.muted=true;
  video.defaultMuted=true;
  video.autoplay=true;
  video.playsInline=true;
  video.setAttribute('playsinline','');
  video.setAttribute('webkit-playsinline','');
  video.preload='auto';
  video.controls=false;
  video.style.width='100%';
  video.style.height='100%';
  video.style.display='block';
  video.style.objectFit='cover';
  container.innerHTML='';
  container.appendChild(video);
  const play=document.createElement('span');
  play.className='video-play';
  play.textContent='▶';
  container.appendChild(play);
  let stopped=false;
  const stopAtPreview=()=>{
    if(stopped)return;
    if(Number.isFinite(video.currentTime)&&video.currentTime>=1.5){
      stopped=true;
      video.pause();
      video.currentTime=1.5;
    }
  };
  video.addEventListener('timeupdate',stopAtPreview);
  video.addEventListener('loadeddata',()=>{
    const p=video.play();
    if(p&&typeof p.catch==='function')p.catch(()=>{});
  },{once:true});
  video.addEventListener('error',()=>{
    if(!container.contains(video))return;
    const fallback=nasH264FallbackUrl(url);
    if(fallback&&!video.dataset.h264FallbackTried){
      video.dataset.h264FallbackTried='1';
      video.src=videoPreviewUrl(fallback);
      video.load();
      const card=container.closest('.video-thumb');
      if(card)card.dataset.videoUrl=fallback;
      return;
    }
    container.innerHTML='<div class="video-thumb-loading">No se puede cargar el vídeo</div><span class="video-play">▶</span>';
  });
  video.load();
}
function renderGames(){refreshSourceFilters();$('#totalGames').textContent=games.length;const visibleCatalog=games.filter(g=>g.kind!=='page-review'&&g.kind!=='fragment-review'&&g.visibility!=='review'&&g.visibility!=='reference');let list=visibleCatalog.filter(catalogMatcher());const sort=$('#sort').value;if(sort==='az')list.sort((a,b)=>a.title.localeCompare(b.title,'es'));if(sort==='za')list.sort((a,b)=>b.title.localeCompare(a.title,'es'));if(sort==='recent')list.sort((a,b)=>(Date.parse(b.createdAt||(b.manual?b.updatedAt:''))||0)-(Date.parse(a.createdAt||(a.manual?a.updatedAt:''))||0));$('#resultSummary').textContent=list.length+' juego'+(list.length===1?'':'s')+' encontrados';const grid=$('#gameGrid');grid.innerHTML='';const tpl=$('#gameCardTemplate');list.forEach(g=>{const n=tpl.content.cloneNode(true),card=n.querySelector('.game-card');card.dataset.id=g.id;
const favorite=document.createElement('button');
favorite.className='favorite';favorite.type='button';
favorite.textContent=g.favorite?'★':'☆';favorite.setAttribute('aria-label','Favorito · '+g.title);
favorite.setAttribute('aria-pressed',String(!!g.favorite));
favorite.onclick=e=>{e.stopPropagation();g.favorite=!g.favorite;g.updatedAt=now();persistGame(g);renderGames()};
card.querySelector('.card-foot').prepend(favorite);
card.querySelector('.age').textContent=g.age||'Edad variable';card.querySelector('.ocr-badge').classList.toggle('hidden',!g.needsReview);card.querySelector('.custom-badge').classList.toggle('hidden',!g.manual);card.querySelector('h3').textContent=g.title;card.querySelector('.desc').textContent=g.description;card.querySelector('.material').textContent=materialTags(g.material).join(' · ');card.querySelector('.space').textContent=g.space||'No especificado';card.querySelector('.intensity').textContent=inferIntensity(g);card.querySelector('.source').textContent=sourceLabel(g)+' · pág. '+(g.page||'—');card.querySelector('.chips').insertAdjacentHTML('beforeend',groupingValues(g).slice(0,1).map(v=>'<span class="chip grouping-chip">'+esc(v)+'</span>').join(''));card.querySelector('.chips').insertAdjacentHTML('beforeend',objectiveValues(g).slice(0,2).map(v=>'<span class="chip objective-chip">'+esc(v)+'</span>').join(''));if(g.videoUrl){card.querySelector('h3').insertAdjacentHTML('beforebegin',videoThumbMarkup(g.videoUrl,'',displayMedia(firstImageUrl(g.imageUrls))));hydrateVideoThumbnail(card.querySelector('.video-thumb'),g.videoUrl)}else{const imageMarkup=imageCardMarkup(g.imageUrls,'card-images');if(imageMarkup)card.querySelector('h3').insertAdjacentHTML('beforebegin',imageMarkup)}const addBtn=card.querySelector('.add-btn');addBtn.textContent=sessionAddMode?(sessionSelection.has(g.id)?'✓':'＋'):'＋';addBtn.classList.toggle('selected',sessionAddMode&&sessionSelection.has(g.id));addBtn.onclick=e=>{e.stopPropagation();sessionAddMode?toggleSessionSelection(g.id):addToSession(g.id)};card.classList.toggle('session-selected',sessionAddMode&&sessionSelection.has(g.id));card.querySelector('.details').onclick=e=>{e.stopPropagation();openGame(g.id)};card.onclick=()=>openGame(g.id);card.ondragstart=e=>e.dataTransfer.setData('text/plain',g.id);grid.appendChild(n)});$('#empty').classList.toggle('hidden',list.length>0);$('#totalGames').textContent=visibleCatalog.length;updateSessionAddBar()}

const fichaFields={course:'Curso',type:'Tipo de juego',organization:'Organización inicial',development:'Desarrollo',rules:'Reglas',variants:'Variantes',adaptations:'Adaptaciones',safety:'Seguridad'};
function fichaExtras(g,edit){
 return Object.entries(fichaFields).map(([field,label])=>edit?
 '<label class="full">'+label+'<textarea name="'+field+'">'+esc(g[field]||'')+'</textarea></label>':
 g[field]?'<h3>'+label+'</h3><p class="detail-desc">'+esc(g[field])+'</p>':'').join('');
}
function openGame(id){const g=games.find(x=>x.id===id);if(!g)return;const videoUrl=displayMedia(g.videoUrl);const imageUrls=normalizeImageUrls(g.imageUrls);const imageBlock=imageUrls.length?imageThumbMarkup(imageUrls,'detail-images'):'';const yt=youtubeVideoId(videoUrl);
const videoBlock=yt?'<iframe width="100%" height="260" loading="lazy" title="Vídeo asociado" referrerpolicy="strict-origin-when-cross-origin" src="https://www.youtube-nocookie.com/embed/'+yt+'" allowfullscreen></iframe><a target="_blank" rel="noopener noreferrer" href="'+esc(videoUrl)+'">Abrir en YouTube</a>':videoUrl?'<div class="game-video-detail"><video class="detail-video-player" controls playsinline webkit-playsinline preload="metadata" poster="'+esc(videoPosterUrl(videoUrl))+'" src="'+esc(videoUrl)+'"></video><a class="video-link" href="'+esc(videoUrl)+'" target="_blank" rel="noopener">Abrir vídeo en una pestaña nueva ↗</a><div class="video-detail-help">Si el reproductor no carga, abre el vídeo en una pestaña nueva para comprobar el acceso al archivo.</div></div>':'';$('#dialogContent').innerHTML='<div class="eyebrow">FICHA DE JUEGO</div><div class="source-box" style="margin:0 0 12px"><strong>FUENTE DE PROCEDENCIA</strong><br>'+esc(g.source||'MotorLab')+' · página '+esc(g.page||'—')+'</div><h2>'+esc(g.title)+'</h2>'+videoBlock+imageBlock+'<div class="detail-meta"><span class="tag">'+esc(g.age||'Edad variable')+'</span><span class="chip">'+esc(materialTag(g.material))+'</span><span class="chip">'+esc(g.space||'')+'</span><span class="chip">'+esc(inferIntensity(g))+'</span>'+groupingValues(g).map(v=>'<span class="chip">👥 '+esc(v)+'</span>').join('')+objectiveValues(g).map(v=>'<span class="chip">🎯 '+esc(v)+'</span>').join('')+'</div><p class="detail-desc">'+esc(g.description||'')+'</p>'+fichaExtras(g,false)+'<div class="source-box"><strong>Fuente</strong><br>'+esc(g.source||'MotorLab')+' · página '+esc(g.page||'—')+'<br><small>Material original: '+esc(g.material||'')+'</small></div><div class="dialog-actions"><button class="primary" id="editGameBtn">✏️ Editar ficha</button><button class="primary secondary" id="addGameSessionBtn">＋ Añadir a sesión</button><button class="ghost" id="deleteGameBtn">🗑️ Eliminar</button><button class="ghost" onclick="gameDialog.close()">Cerrar</button></div>';const detailPlayer=$('#dialogContent .detail-video-player');if(detailPlayer){detailPlayer.addEventListener('error',()=>{const fallback=nasH264FallbackUrl(videoUrl);if(fallback&&!detailPlayer.dataset.h264FallbackTried){detailPlayer.dataset.h264FallbackTried='1';detailPlayer.src=fallback;detailPlayer.load();}}, {once:true})}$('#editGameBtn').onclick=()=>{gameDialog.close();openGameEditor(g.id)};
      $('#deleteGameBtn').onclick=()=>deleteGame(g.id);$('#addGameSessionBtn').onclick=()=>{addToSession(g.id);gameDialog.close()};const consult=document.createElement('button');
consult.textContent='Consultar en LUDO IA';consult.onclick=()=>{gameDialog.close();window.askAbout({gameId:g.id,title:g.title})};
if(videoUrl&&/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/.test(g.videoSource||'')){
 const a=document.createElement('a');a.textContent='Autor y licencia del vídeo · Wikimedia Commons';
 a.href=g.videoSource;a.target='_blank';a.rel='noopener noreferrer';$('#dialogContent').append(a);
}
if(g.videoSource&&/^https:\/\/(?:www\.facebook\.com|fb\.watch|www\.instagram\.com|www\.tiktok\.com|vm\.tiktok\.com|vt\.tiktok\.com)\//.test(g.videoSource)){
 const a=document.createElement('a');a.textContent='Ver publicación original en la red social';a.href=g.videoSource;a.target='_blank';a.rel='noopener noreferrer';$('#dialogContent').append(a);
}
$('#dialogContent').append(consult);window.studioForGame?.(g.id,$('#dialogContent'));gameDialog.showModal()}
let NAS_BASE_URL=localStorage.getItem('ludomundo_final_media')||location.origin+'/motorlab/media';
function buildNasUrl(kind,filename){
  let f=String(filename||'').trim().replace(/^['"]|['"]$/g,'').replace(/\\/g,'/');
  f=f.replace(/^.*[\\/]/,'');
  f=f.split('/').pop().trim();
  if(!f)return'';
  return NAS_BASE_URL+'/'+(kind==='image'?'images':'videos')+'/'+encodeURIComponent(f).replace(/%2F/g,'/');
}
function addNasVideoUrl(){
  const input=$('#gameForm [name=videoUrl]');
  const filename=prompt('Escribe el nombre exacto del archivo de vídeo en la carpeta videos del NAS (por ejemplo: balon-prisionero.mp4):',input?.value.split('/').pop()||'');
  if(filename===null)return;
  const url=buildNasUrl('video',filename);
  if(!url){alert('Indica un nombre de archivo válido.');return;}
  input.value=url; input.dispatchEvent(new Event('input',{bubbles:true}));
}
function addNasImageUrl(){
  const input=$('#gameForm [name=imageUrls]');
  const filename=prompt('Escribe el nombre exacto del archivo de imagen en la carpeta images del NAS (por ejemplo: balon-prisionero.jpg):','');
  if(filename===null)return;
  const url=buildNasUrl('image',filename);
  if(!url){alert('Indica un nombre de archivo válido.');return;}
  const urls=normalizeImageUrls(input.value);
  if(!urls.includes(url))urls.push(url);
  input.value=urls.join('\\n'); input.dispatchEvent(new Event('input',{bubbles:true}));
}
function openGameEditor(id=null){const g=id?games.find(x=>x.id===id):{id:uid('manual'),title:'',description:'',age:'Primaria',material:'Sin material',space:'Pista / gimnasio',intensity:'Media',source:'Creación propia',page:'—',manual:true,needsReview:false,videoUrl:'',imageUrls:[],updatedAt:now()};if(!g)return;const gameSnapshot=JSON.stringify(stable(g));$('#editGameDialogContent').innerHTML='<div class="dialog-head"><div><div class="eyebrow">'+(id?'EDITAR FICHA':'NUEVO JUEGO')+'</div><h2>'+(id?'Editar juego':'Añadir juego al repositorio')+'</h2></div><button class="icon" onclick="editGameDialog.close()">×</button></div><form id="gameForm" class="form-grid"><label>Nombre*<input name="title" required value="'+esc(g.title)+'"></label><label>Edad<input name="age" value="'+esc(g.age)+'"></label><label>Material<input name="material" value="'+esc(g.material)+'"></label><label>Espacio<input name="space" value="'+esc(g.space)+'"></label><label>Intensidad<select name="intensity"><option '+(g.intensity==='Baja'?'selected':'')+'>Baja</option><option '+(g.intensity==='Media'?'selected':'')+'>Media</option><option '+(g.intensity==='Alta'?'selected':'')+'>Alta</option></select></label><label>Fuente<input name="source" value="'+esc(g.source)+'"></label><label>Página<input name="page" value="'+esc(g.page||'—')+'"></label><label class="full">URL del vídeo<div class="inline-field"><input name="videoUrl" type="text" inputmode="url" placeholder="https://.../juego.mp4" value="'+esc(g.videoUrl||'')+'"><button type="button" class="small ghost" onclick="addNasVideoUrl()">🔗 NAS</button></div><small class="form-help">Puedes pegar la URL directamente o pulsar <strong>🔗 NAS</strong> y escribir solo el nombre exacto del archivo que has guardado en <code>videos</code>.</small><div id="editorVideoPreview" class="full video-editor-preview"></div></label><label class="full">Imágenes del juego<div class="inline-field"><textarea name="imageUrls" rows="4" placeholder="Una URL por línea&#10;https://.../imagen1.jpg&#10;https://.../imagen2.jpg">'+esc(normalizeImageUrls(g.imageUrls).join('\n'))+'</textarea><button type="button" class="small ghost" onclick="addNasImageUrl()">🔗 Añadir NAS</button></div><small class="form-help">Una URL por línea. Pulsa <strong>🔗 Añadir NAS</strong> para añadir una imagen indicando solo su nombre de archivo.</small><div id="editorImagePreview" class="full image-editor-preview"></div></label><label class="full">Descripción / reglas<textarea name="description" rows="7" required>'+esc(g.description)+'</textarea></label>'+fichaExtras(g,true)+'<div class="form-actions full"><button type="button" class="ghost" onclick="editGameDialog.close()">Cancelar</button><button class="primary">Guardar ficha</button></div></form>';videoSearch($('#gameForm'));
if(g.needsReview){
 const label=document.createElement('label');
 label.innerHTML='<input type="checkbox" name="approveGame"> He revisado la ficha y su seguridad. Permitir su uso en el planificador.';
 $('#gameForm').prepend(label);
}
$('#gameForm').dataset.videoSource=g.videoSource||'';
$('#gameForm [name=videoUrl]').addEventListener('input',()=>{delete $('#gameForm').dataset.videoSource});
const videoInput=$('#gameForm [name=videoUrl]');const imageInput=$('#gameForm [name=imageUrls]');const refreshVideoPreview=()=>{const box=$('#editorVideoPreview');const url=videoInput.value.trim();box.innerHTML=url?videoThumbMarkup(url,'editor-video-thumb'): '<div class="video-empty">Aquí aparecerá la miniatura del vídeo</div>';if(url)hydrateVideoThumbnail(box.querySelector('.video-thumb'),url)};videoInput.addEventListener('input',refreshVideoPreview);const refreshImagePreview=()=>{const box=$('#editorImagePreview');const urls=normalizeImageUrls(imageInput.value);box.innerHTML=urls.length?imageThumbMarkup(urls,'editor-images'):'<div class="image-empty">Aquí aparecerán las miniaturas de las imágenes</div>';refreshVideoPreview()};imageInput.addEventListener('input',refreshImagePreview);refreshImagePreview();$('#gameForm').onsubmit=e=>{e.preventDefault();const f=new FormData(e.target);if(f.get('videoUrl').trim()&&!normalizeNasMediaUrl(f.get('videoUrl'))){alert('URL de vídeo no válida');return}if(id&&JSON.stringify(stable(games.find(x=>x.id===id)))!==gameSnapshot){
 alert('La ficha cambió durante la edición. Copia tus cambios y vuelve a abrirla para comparar.');return;
}
const updated={...g,...(f.has('approveGame')?{needsReview:false}:{}),...Object.fromEntries(Object.keys(fichaFields).map(k=>[k,String(f.get(k)??g[k]??'').trim()])),title:f.get('title').trim(),age:f.get('age').trim(),material:f.get('material').trim(),space:f.get('space').trim(),intensity:f.get('intensity'),source:(g.manual||!id)?(g.source||'Creación propia'):(f.get('source').trim()||'Fuente no especificada'),page:f.get('page').trim()||'—',description:f.get('description').trim(),videoUrl:f.get('videoUrl').trim(),videoSource:e.target.dataset.videoSource||'',imageUrls:normalizeImageUrls(f.get('imageUrls')),updatedAt:now(),manual:g.manual||!id};games=games.map(x=>x.id===updated.id?updated:x);if(!id)games.push(updated);persistGame(updated);renderGames();editGameDialog.close();openGame(updated.id);if(window.studioAutoEnabled?.()){const button=[...document.querySelectorAll('[data-auto3d-game]')].find(b=>b.dataset.auto3dGame===String(updated.id));const approving=g.needsReview&&!updated.needsReview;const needsUpdate=window.studioAutoNeedsUpdate?.(String(updated.id));if((approving||needsUpdate)&&button?.nextElementSibling)window.studioAutoAfterSave([updated],button.nextElementSibling)}};editGameDialog.showModal()}
function sessionMetaFromUI(){return{name:$('#sessionName').value.trim(),date:$('#sessionDate').value,group:$('#sessionGroup').value.trim(),students:$('#studentCount')?.value||'',duration:$('#sessionDuration')?.value||'',grouping:$('#sessionGrouping')?.value||'Gran grupo',unitId:$('#sessionUnit')?.value||'',objectives:$('#sessionObjectives')?.value.trim()||'',competencies:$('#sessionCompetencies')?.value.trim()||'',observations:$('#sessionObservations')?.value.trim()||''}}
function addToSession(id){if(!session.some(x=>x.id===id)){session.push({id,phase:'Sin asignar',minutes:'',grouping:$('#sessionGrouping')?.value||'Gran grupo',note:''});markPending()}renderSession();$('#sessionCount').textContent=session.length}
function removeFromSession(i){session.splice(i,1);renderSession();$('#sessionCount').textContent=session.length;markPending()}
function phaseOptions(current){return ['Sin asignar','Calentamiento','Parte principal','Vuelta a la calma'].map(p=>`<option ${p===current?'selected':''}>${p}</option>`).join('')}
function renderSession(){const box=$('#sessionList');box.innerHTML='';if(!session.length){box.innerHTML='<div class="dropzone" id="dropzone">Arrastra aquí juegos para empezar</div>';bindDrop();updateTotals();return}session.forEach((item,i)=>{const g=games.find(x=>x.id===item.id);if(!g)return;const el=document.createElement('div');el.className='session-item';el.draggable=true;el.innerHTML=`<div class="drag">☷</div><div class="session-game-info"><h4>${esc(i+1+'. '+g.title)}</h4><p>${esc(g.age||'')} · ${esc(materialTag(g.material))}</p><div class="session-description">${esc(g.description||'Descripción no disponible.')}</div><div class="session-total">${esc(item.note||'')}</div></div><div class="session-controls"><select class="phase">${phaseOptions(item.phase)}</select><input class="minutes" type="number" min="1" placeholder="min" value="${esc(item.minutes||'')}"><input class="note" placeholder="Variante / observación" value="${esc(item.note||'')}"></div><button class="remove">×</button>`;el.querySelector('.phase').onchange=e=>{item.phase=e.target.value||'Sin asignar';if(phasePercentages().total===100&&Number($('#sessionDuration')?.value)>0)redistributePhaseTimes();else{updateTotals();markPending()}};el.querySelector('.minutes').onchange=e=>{item.minutes=e.target.value;updateTotals();markPending()};el.querySelector('.note').oninput=e=>{item.note=e.target.value;el.querySelector('.session-total').textContent=e.target.value;markPending()};el.querySelector('.remove').onclick=()=>removeFromSession(i);sessionLock(el,item);el.ondragstart=e=>e.dataTransfer.setData('text/plain',JSON.stringify({id:item.id,from:i}));el.ondragover=e=>e.preventDefault();el.ondrop=e=>{e.preventDefault();try{const d=JSON.parse(e.dataTransfer.getData('text/plain'));if(d.from!==undefined){const moved=session.splice(d.from,1)[0];session.splice(i,0,moved);renderSession();markPending()}else addToSession(d.id||e.dataTransfer.getData('text/plain'))}catch(_){}};box.appendChild(el)});const dz=document.createElement('div');dz.className='dropzone';dz.textContent='Suelta aquí para añadir otro juego';dz.id='dropzone';box.appendChild(dz);bindDrop();updateTotals()}
function updateTotals(){
  const mins=session.reduce((a,x)=>a+(Number(x.minutes)||0),0),target=Number($('#sessionDuration')?.value||0);
  $('#sessionTotals').textContent=`${session.length} juegos · ${mins} min${target?` / objetivo ${target} min`:``}`;
  const summary=$('#sessionPhaseSummary');
  if(!summary)return;
  const phases=[['Calentamiento','warm'],['Parte principal','main'],['Vuelta a la calma','cool'],['Sin asignar','unassigned']];
  const parts=phases.map(([name,cls])=>{
    const items=session.filter(x=>(x.phase||'Sin asignar')===name);
    if(!items.length)return'';
    const total=items.reduce((a,x)=>a+(Number(x.minutes)||0),0);
    const juegos=items.length;
    return `<span class="phase-summary-item ${cls}">${name} · ${juegos} juego${juegos===1?'':'s'} · ${total} min</span>`;
  }).filter(Boolean);
  let statusClass='total',statusText=`Total · ${mins}${target?`/${target}`:''} min`;
  if(target&&mins===target){statusClass='total ok';statusText=`✓ Total · ${mins}/${target} min`;}
  else if(target&&mins<target){statusClass='total short';statusText=`⚠ Faltan ${target-mins} min · ${mins}/${target}`;}
  else if(target&&mins>target){statusClass='total over';statusText=`⚠ Sobran ${mins-target} min · ${mins}/${target}`;}
  parts.push(`<span class="phase-summary-item ${statusClass}">${statusText}</span>`);
  summary.innerHTML=parts.join('');
}
function bindDrop(){const dz=$('#dropzone');if(!dz)return;dz.ondragover=e=>e.preventDefault();dz.ondrop=e=>{e.preventDefault();const raw=e.dataTransfer.getData('text/plain');try{const d=JSON.parse(raw);addToSession(d.id)}catch(_){if(raw)addToSession(raw)}}}
function phasePercentages(){const warm=Math.max(0,Number($('#phaseWarmPct')?.value)||0),main=Math.max(0,Number($('#phaseMainPct')?.value)||0),cool=Math.max(0,Number($('#phaseCoolPct')?.value)||0);return{warm,main,cool,total:warm+main+cool}}
function updatePhasePctStatus(){const el=$('#phasePctStatus');if(!el)return;const p=phasePercentages();const target=Math.max(0,Number($('#sessionDuration')?.value)||0);el.textContent=p.total===100?`100 % ✓ · ${target} min`:`${p.total} % · debe sumar 100 %`;el.classList.toggle('invalid',p.total!==100);const vals=[['phaseWarmMinutes',p.warm],['phaseMainMinutes',p.main],['phaseCoolMinutes',p.cool]];vals.forEach(([id,pct])=>{const node=$('#'+id);if(node)node.textContent=`${target?Math.round(target*pct/100):0} min`})}
function redistributePhaseTimes(){updatePhasePctStatus();if(!session.length)return;const target=Math.max(0,Number($('#sessionDuration')?.value)||0);const p=phasePercentages();if(!target||p.total!==100)return;const phases=[['Calentamiento',p.warm],['Parte principal',p.main],['Vuelta a la calma',p.cool]];for(const [name,pct] of phases){const items=session.filter(x=>(x.phase||'Sin asignar')===name);if(!items.length)continue;const total=Math.round(target*pct/100);const base=Math.floor(total/items.length);let rem=total-base*items.length;items.forEach(x=>{x.minutes=String(base+(rem>0?1:0));if(rem>0)rem--})}const assigned=session.filter(x=>['Calentamiento','Parte principal','Vuelta a la calma'].includes(x.phase||'Sin asignar')).reduce((a,x)=>a+(Number(x.minutes)||0),0);const targetAssigned=phases.reduce((a,[,pct])=>a+Math.round(target*pct/100),0);if(assigned!==targetAssigned){const items=session.filter(x=>(x.phase||'Sin asignar')==='Parte principal');if(items.length)items[items.length-1].minutes=String((Number(items[items.length-1].minutes)||0)+(targetAssigned-assigned))}renderSession();markPending()}
function autoPhase(){if(!session.length)return;const n=session.length;session.forEach((x,i)=>{x.phase=i===0?'Calentamiento':(i===n-1&&n>2?'Vuelta a la calma':'Parte principal')});if(Number($('#sessionDuration')?.value)>0&&phasePercentages().total===100)redistributePhaseTimes();else{session.forEach((x,i)=>{if(!x.minutes)x.minutes=i===0?'10':(i===n-1&&n>2?'5':'10')});renderSession();markPending()}}
function clearCurrentSession(){
  if(!session.length)return;
  if(!confirm('¿Vaciar todos los juegos de la sesión actual?'))return;
  session=[];
  renderSession();
  $('#sessionCount').textContent=0;
  markPending();
}
function duplicateSession(i){
  const source=savedSessions[i];
  if(!source)return;
  const copy={...source,id:uid('session'),name:`${source.name||'Sesión'} (copia)`,games:(source.games||[]).map(x=>({...x})),updatedAt:now()};
  savedSessions.unshift(copy);
  write(KEYS.sessions,savedSessions);
  renderSaved();
  markPending();
  loadSession(0);
}
function startNewSessionFromUnit(unitId){
  switchView('builder');
  session=[];
  $('#editingSessionId').value='';
  $('#sessionName').value='';
  $('#sessionGroup').value='';
  $('#sessionDate').value=new Date().toISOString().slice(0,10);
  $('#sessionUnit').value=unitId||'';
  if($('#studentCount'))$('#studentCount').value='';
  if($('#sessionDuration'))$('#sessionDuration').value='';
  if($('#sessionGrouping'))$('#sessionGrouping').value='Gran grupo';
  if($('#sessionObjectives'))$('#sessionObjectives').value='';
  if($('#sessionCompetencies'))$('#sessionCompetencies').value='';
  if($('#sessionObservations'))$('#sessionObservations').value='';
  renderSession();
  $('#sessionCount').textContent=0;
}
function updateSessionAddBar(){const bar=$('#sessionAddBar');if(!bar)return;bar.classList.toggle('hidden',!sessionAddMode);$('#sessionSelectedCount').textContent=sessionSelection.size+' seleccionado'+(sessionSelection.size===1?'':'s');}
function toggleSessionSelection(id){if(sessionSelection.has(id))sessionSelection.delete(id);else sessionSelection.add(id);renderGames()}
function finishAddingSelected(){sessionSelection.forEach(id=>addToSession(id));sessionAddMode=false;sessionSelection.clear();switchView('builder');renderSession();window.scrollTo({top:0,behavior:'smooth'})}
function cancelAddingSelected(){sessionAddMode=false;sessionSelection.clear();renderGames()}
function openLibraryForAdding(){sessionAddMode=true;sessionSelection.clear();switchView('library');renderGames();window.scrollTo({top:0,behavior:'smooth'})}
let activeUnitFilter=null;
function revealSection(target){
  if(!target)return;
  target.style.scrollMarginTop=(($('.topbar')?.getBoundingClientRect().height||0)+12)+'px';
  target.scrollIntoView({block:'start',behavior:'instant'});
}
function renderSaved(){
  const el=$('#savedList');
  const unit=units.find(u=>u.id===activeUnitFilter);
  if(!unit)activeUnitFilter=null;
  const rows=unit?orderedSessions(unit):savedSessions;
  el.replaceChildren();
  if(unit){
    const header=document.createElement('div'),title=document.createElement('h3');
    header.dataset.unitSessions='';title.textContent=unit.name+' · '+rows.length+' sesiones';
    const reset=document.createElement('button');
    reset.type='button';reset.className='ghost';reset.textContent='Ver todas las sesiones';
    reset.onclick=()=>{activeUnitFilter=null;renderSaved();revealSection(el)};
    header.append(title,reset);el.append(header);
  }
  if(!rows.length){
    const empty=document.createElement('p');empty.className='muted';
    empty.textContent=unit?'Esta unidad aún no tiene sesiones.':'Aún no hay sesiones guardadas.';
    el.append(empty);
  }
  rows.forEach(s=>{
    const i=savedSessions.indexOf(s);
    const d=document.createElement('div');
    d.className='saved-card';
    const u=units.find(x=>x.id===s.unitId);
    const mins=(s.games||[]).reduce((a,x)=>a+(Number(x.minutes)||0),0);
    const duration=s.duration?(`${mins} / objetivo ${s.duration} min`):(`${mins} min`);
    d.innerHTML=`<strong>${esc(s.name||'Sesión sin nombre')}</strong><small>${esc(s.date||'')} · ${esc(s.group||'Sin grupo')}${u?` · 📚 ${esc(u.name)}`:''} · ${(s.games||[]).length} juegos · ${duration}</small><div class="card-actions"><button data-act="load">Abrir</button><button data-act="duplicate">Duplicar</button><button data-act="rename">Renombrar</button><button data-act="delete">Eliminar</button></div>`;
    d.querySelector('[data-act=load]').onclick=()=>loadSession(i);
    d.querySelector('[data-act=duplicate]').onclick=()=>duplicateSession(i);
    d.querySelector('[data-act=rename]').onclick=()=>renameSession(i);
    d.querySelector('[data-act=delete]').onclick=()=>deleteSession(i);
    el.appendChild(d);
  })
}
let editingSnapshot=null;
function loadSession(i){const s=savedSessions[i];editingSnapshot=JSON.stringify(stable(s));$('#editingSessionId').value=s.id||'';session=structuredClone(s.games||[]).map(x=>typeof x==='string'?{id:x,phase:'Sin asignar',minutes:'',grouping:s.grouping||'Gran grupo',note:''}:x);fillSessionMeta(s);renderSession();$('#sessionCount').textContent=session.length;switchView('builder');revealSection($('#builderView .builder-title'))}
function fillSessionMeta(s){$('#sessionName').value=s.name||'';$('#sessionDate').value=s.date||'';$('#sessionGroup').value=s.group||'';if($('#studentCount'))$('#studentCount').value=s.students||'';if($('#sessionDuration'))$('#sessionDuration').value=s.duration||'';if($('#sessionGrouping'))$('#sessionGrouping').value=s.grouping||'Gran grupo';if($('#sessionUnit'))$('#sessionUnit').value=s.unitId||'';if($('#sessionObjectives'))$('#sessionObjectives').value=s.objectives||'';if($('#sessionCompetencies'))$('#sessionCompetencies').value=s.competencies||'';if($('#sessionObservations'))$('#sessionObservations').value=s.observations||''}
function checkSavedPlan(draft,allSessions=savedSessions,allUnits=units){
  if(draft.planningVersion!==1)return;
  const students=Number(draft.students),duration=Number(draft.duration);
  if(!Number.isInteger(students)||students<1||students>100)throw Error('Revisa el número de participantes.');
  const local=draft.planner==='local';
  if(!Number.isInteger(duration)||duration<(local?3:5)||duration>(local?270:180))throw Error('Revisa la duración de la sesión.');
  const phases=['Calentamiento','Parte principal','Vuelta a la calma'];
  const times=Object.fromEntries(phases.map(name=>[name,0]));
  const used=new Set(),covered=new Set(),excluded=new Set(draft.excludedGameIds);
  const coolOnly=new Set();
  const unit=allUnits.find(u=>u.id===draft.unitId);
  if(unit?.allowRepeat===false){
    for(const other of allSessions){
      if(other.id===draft.id||other.unitId!==unit.id)continue;
      for(const row of other.games){
        const id=String(typeof row==='string'?row:row.id);
        if(unit.repeatCool&&row.phase==='Vuelta a la calma')coolOnly.add(id);
        else excluded.add(id);
      }
    }
  }
  if(!window.sessionEquipment)throw Error('Espera a que se cargue el planificador.');
  let previous=-1;
  for(const entry of draft.games){
    const id=String(entry.id),game=games.find(g=>String(g.id)===id);
    if(!game||game.needsReview)throw Error('Revisa la ficha de cada juego.');
    const cycle=draft.grade<=2?'1.º-2.º Primaria':draft.grade<=4?'3.º-4.º Primaria':'5.º-6.º Primaria';
    if(!ageCompatible(game,cycle))throw Error('Revisa el curso de '+game.title);
    if(excluded.has(id)||used.has(id)||(coolOnly.has(id)&&entry.phase!=='Vuelta a la calma'))throw Error('Juego excluido o repetido en la planificación. Revisa '+game.title);
    used.add(id);
    const counts=window.sessionEquipment(game,students,draft.stock,draft.space);
    if(!counts)throw Error('Revisa el material y el espacio de '+game.title);
    if(draft.pedagogy?.avoidElimination&&planningRisk(game))throw Error('Revisa los indicios de eliminación de '+game.title);
    if(!phaseIntensityAllowed(intensityBucket(game),entry.phase,draft.pedagogy?.effort))throw Error('Revisa la intensidad de '+game.title+' en '+entry.phase);
    for(const [kind,count] of Object.entries(counts))if(count>0)covered.add(kind);
    const index=phases.indexOf(entry.phase),minutes=Number(entry.minutes);
    if(index<0||index<previous||!Number.isInteger(minutes)||minutes<1)
      throw Error('Revisa el orden de las fases y los minutos de cada juego.');
    previous=index;
    times[entry.phase]+=minutes;
  }
  if(draft.requiredGameIds.some(id=>!used.has(id)))throw Error('Falta un juego obligatorio.');
  if(draft.requiredMaterials.some(kind=>!covered.has(materialKey(kind))))throw Error('Falta material obligatorio.');
  if(Object.values(times).some(n=>!n)||Object.values(times).reduce((a,b)=>a+b,0)!==duration)
    throw Error('Revisa las tres fases y la duración total.');
  Object.assign(draft,{duration,students,phaseMinutes:times});
}
function sessionLock(el,item){
  const saved=savedSessions.find(s=>s.id===$('#editingSessionId').value);
  if(saved?.planningVersion!==1&&!item.locked)return;
  const required=saved?.requiredGameIds?.includes(String(item.id));
  const lock=document.createElement('button');
  lock.type='button';lock.className='session-lock';
  const update=()=>{
    lock.disabled=!!required;
    lock.textContent=required?'Obligatorio':item.locked?'Desbloquear':'Bloquear';
    el.querySelector('.remove').disabled=!!(required||item.locked);
  };
  lock.onclick=()=>{item.locked=!item.locked;update()};
  el.querySelector('.session-game-info').append(lock);
  update();
}
function saveCurrentSession(){const meta=sessionMetaFromUI();if(!meta.name){alert('Pon un nombre a la sesión antes de guardarla.');return}let existingId=$('#editingSessionId').value;
const original=savedSessions.find(s=>s.id===existingId);
if(existingId&&editingSnapshot!==JSON.stringify(stable(original))){
 if(!confirm('La sesión ha cambiado o se ha eliminado en otro dispositivo. ¿Guardar esta edición como una sesión nueva?'))return;
 existingId='';
}
const s={...original,...meta,id:existingId||uid('session'),games:structuredClone(session),updatedAt:now()};
try{checkSavedPlan(s)}catch(err){alert(err.message);return}
existingId=s.id;editingSnapshot=JSON.stringify(stable(s));const idx=savedSessions.findIndex(x=>x.id===existingId);if(idx>=0)savedSessions[idx]=s;else savedSessions.unshift(s);write(KEYS.sessions,savedSessions);$('#editingSessionId').value=existingId;renderSaved();markPending();if(getSettings().token)syncNow();else alert('Sesión solo en este dispositivo. Configura el NAS para sincronizar.')}
function renameSession(i){const s=savedSessions[i],name=prompt('Nuevo nombre de la sesión:',s.name||'');if(name&&name.trim()){s.name=name.trim();s.updatedAt=now();write(KEYS.sessions,savedSessions);renderSaved();markPending()}}
function deleteSession(i){const s=savedSessions[i];if(!s||!confirm('¿Eliminar esta sesión del repositorio?'))return;savedSessions.splice(i,1);const deleted=read(KEYS.deletedSessions,{});deleted[s.id]={id:s.id,updatedAt:now()};write(KEYS.deletedSessions,deleted);write(KEYS.sessions,savedSessions);renderSaved();markPending()}
function orderedSessions(unit){
  const rank=new Map((Array.isArray(unit.sessionOrder)?unit.sessionOrder:[]).map((id,i)=>[id,i]));
  const position=s=>rank.get(s.id)??Infinity;
  return savedSessions.filter(s=>s.unitId===unit.id).sort((a,b)=>
    position(a)-position(b)||String(a.date||'').localeCompare(String(b.date||''))||
    String(a.name).localeCompare(String(b.name),'es',{numeric:true})||String(a.id).localeCompare(String(b.id)));
}
function editUnitPlan(unit){
  const snapshot=JSON.stringify(stable(unit));
  const rows=orderedSessions(unit);
  const original=JSON.stringify(rows.map(s=>s.id));
  const dialog=document.createElement('dialog');
  dialog.className='unit-plan';
  dialog.innerHTML='<form><h2></h2><div class="form-grid"></div><h3>Orden de las sesiones</h3><ol></ol><p role="status"></p><div class="form-actions"><button type="button" class="ghost">Cancelar</button><button type="submit" class="primary">Guardar unidad</button></div></form>';
  const form=dialog.querySelector('form'),list=form.querySelector('ol'),out=form.querySelector('[role=status]');
  form.querySelector('h2').textContent=unit.name;
  const fields={grade:'Curso',space:'Espacio',objectives:'Objetivos',contents:'Contenidos',progression:'Progresión pedagógica',adaptations:'Adaptaciones previstas'};
  for(const [key,text] of Object.entries(fields)){
    const label=document.createElement('label');
    const control=document.createElement(['grade','space'].includes(key)?'input':'textarea');
    label.textContent=text;control.name=key;control.maxLength=4000;
    control.value=unit[key]??'';label.append(control);form.querySelector('.form-grid').append(label);
  }
  function draw(){
    list.replaceChildren();
    if(!rows.length)list.textContent='Vincula sesiones desde el constructor para ordenarlas aquí.';
    rows.forEach((s,i)=>{
      const li=document.createElement('li'),label=document.createElement('span');
      li.dataset.sessionId=s.id;
      label.textContent=(i+1)+'. '+s.name+' · '+s.games.reduce((sum,g)=>sum+(Number(g.minutes)||0),0)+' min';
      li.append(label);
      for(const [step,title] of [[-1,'Subir'],[1,'Bajar']]){
        const b=document.createElement('button');b.type='button';b.textContent=title;b.className='ghost';
        b.disabled=!rows[i+step];b.setAttribute('aria-label',title+' '+s.name);
        b.onclick=()=>{
          rows.splice(i,1);rows.splice(i+step,0,s);draw();
          list.children[i+step].querySelector('button:not(:disabled)')?.focus();
        };
        li.append(b);
      }
      list.append(li);
    });
  }
  draw();
  form.querySelector('.form-actions .ghost').onclick=()=>dialog.close();
  form.onsubmit=async e=>{
    e.preventDefault();
    const current=units.find(u=>u.id===unit.id);
    if(!current||JSON.stringify(stable(current))!==snapshot||
       JSON.stringify(orderedSessions(current).map(s=>s.id))!==original){
      out.textContent='La unidad cambió mientras la editabas. Conserva tus notas y vuelve a abrirla.';return;
    }
    const updated={...current,sessionOrder:rows.map(s=>s.id),updatedAt:now()};
    for(const [key,value] of new FormData(form)){
      if(value!==String(current[key]??''))updated[key]=value.trim();
    }
    const next=units.map(u=>u.id===unit.id?updated:u);
    try{write(KEYS.units,next)}catch(err){out.textContent=err.message;return}
    units=next;renderUnits();renderSaved();markPending();dialog.close();
    if(getSettings().token)await syncNow();
  };
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);dialog.showModal();
}
function renderUnits(){const list=$('#unitsList');if(!list)return;const countEl=$('#unitCount');if(countEl)countEl.textContent=units.length;list.innerHTML=units.length?'':'<p class="muted">Aún no hay unidades didácticas.</p>';units.forEach((u,i)=>{const count=savedSessions.filter(s=>s.unitId===u.id).length;const d=document.createElement('div');d.className='saved-card';d.innerHTML=`<strong>📚 ${esc(u.name)}</strong><small>${count} sesiones · ${esc(u.updatedAt?.slice(0,10)||'')}</small><div class="card-actions"><button data-a="rename">Renombrar</button><button data-a="open">Ver sesiones</button><button data-a="delete">Eliminar</button></div>`;d.dataset.unitId=u.id;
const edit=document.createElement('button');edit.textContent='Editar planificación';edit.dataset.editPlan='';
edit.onclick=()=>editUnitPlan(u);d.querySelector('.card-actions').prepend(edit);
const ask=document.createElement('button');ask.textContent='Consultar en LUDO IA';
ask.onclick=()=>window.askAbout({title:u.name,unit:u.name,objectives:u.objectives,contents:u.contents,progression:u.progression,sessions:orderedSessions(u).slice(0,30).map(s=>({name:s.name,games:s.games.map(g=>g.id||g)}))});
d.querySelector('.card-actions').append(ask);d.querySelector('[data-a=rename]').onclick=()=>renameUnit(i);d.querySelector('[data-a=open]').onclick=()=>filterSessionsByUnit(u.id);d.querySelector('[data-a=delete]').onclick=()=>deleteUnit(i);list.appendChild(d)});renderUnitSelect()}
function renderUnitSelect(){const sel=$('#sessionUnit');if(!sel)return;const current=sel.value;sel.innerHTML='<option value="">Sin unidad didáctica</option>'+units.map(u=>`<option value="${esc(u.id)}">${esc(u.name)}</option>`).join('');sel.value=current}
function createUnit(){const name=prompt('Nombre de la unidad didáctica:');if(!name||!name.trim())return;const u={id:uid('unit'),name:name.trim(),updatedAt:now()};units.unshift(u);write(KEYS.units,units);renderUnits();$('#sessionUnit').value=u.id;markPending()}
function renameUnit(i){const u=units[i],name=prompt('Nuevo nombre de la unidad didáctica:',u.name);if(name&&name.trim()){u.name=name.trim();u.updatedAt=now();write(KEYS.units,units);renderUnits();renderSaved();markPending()}}
function deleteUnit(i){const u=units[i];if(!u||!confirm(`¿Eliminar la unidad "${u.name}"? Las sesiones no se borrarán.`))return;units.splice(i,1);const deleted=read(KEYS.deletedUnits,{});deleted[u.id]={id:u.id,updatedAt:now()};savedSessions=savedSessions.map(s=>s.unitId===u.id?{...s,unitId:'',updatedAt:now()}:s);write(KEYS.deletedUnits,deleted);write(KEYS.units,units);write(KEYS.sessions,savedSessions);renderUnits();renderSaved();markPending()}
function filterSessionsByUnit(unitId){
  const unit=units.find(u=>u.id===unitId);
  if(!unit)return;
  activeUnitFilter=unit.id;
  switchView('builder');renderSaved();
  revealSection($('#savedList [data-unit-sessions]'));
}
function renderSources(){$('#sourcesList').innerHTML=sources.map(s=>`<div class="source-row"><strong>${esc(s.display)}</strong><small>${esc(s.name)} · ${s.pages} páginas · ${s.type}${s.loaded_games?` · ${s.loaded_games} juegos extraídos`:''}</small></div>`).join('')}
function switchView(v){$('#studioView').classList.toggle('hidden',v!=='studio');$('#homeView').classList.toggle('hidden',v!=='home');if(v==='home')renderHome();$$('.tab').forEach(x=>x.classList.toggle('active',x.dataset.view===v));$('#libraryView').classList.toggle('hidden',v!=='library');$('#builderView').classList.toggle('hidden',v!=='builder');$('#unitsView')?.classList.toggle('hidden',v!=='units');if(v==='units')renderUnits()}
function loadSyncSettingsUI(){const s=getSettings();$('#apiUrl').value=s.url;$('#mediaUrl').value=NAS_BASE_URL;$('#apiToken').value=s.token}
const recordKey=r=>JSON.stringify([r.type,r.id]);
function stable(value){
  if(Array.isArray(value))return value.map(stable);
  if(value && typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));
  return value;
}
// MotorLab sometimes stored the modification date only on the envelope.
function withSyncDate(row){
  if(row.deleted||!row.data||!row.updatedAt)return row;
  const field=row.type==='studio-representation'?'updated':'updatedAt';
  if(Object.hasOwn(row.data,field))return row;
  return {...row,data:{...row.data,[field]:row.updatedAt}};
}
const fingerprint=({version,...record})=>JSON.stringify(stable(withSyncDate(record)));
// Contenido real de un registro, sin marcas de tiempo ni metadatos de
// sincronización: dos versiones con el mismo contenido y estado de
// eliminación SON la misma versión aunque difiera updatedAt (relojes de
// dispositivos distintos no deben generar conflictos ni revisiones).
const contentBody=record=>{
  if(record.deleted)return JSON.stringify({type:record.type,id:record.id,deleted:true});
  if(!record.data)return JSON.stringify({type:record.type,id:record.id});
  const data={...record.data};
  delete data[record.type==='studio-representation'?'updated':'updatedAt'];
  return JSON.stringify(stable({type:record.type,id:record.id,deleted:false,data}));
};
const sameContent=(a,b)=>!!a&&!!b&&contentBody(a)===contentBody(b);
let baseline=read(KEYS.sync+'.versions',{});
// Keep canonical bodies in memory. Persist only digests when Web Crypto is available.
async function digestBody(body){
  if(!globalThis.crypto?.subtle)throw Error('Abre LUDOMUNDO por HTTPS para comprobar las revisiones.');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body));
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
async function batches(rows,fn){
  for(let i=0;i<rows.length;i+=64)await Promise.all(rows.slice(i,i+64).map(fn));
}
async function hydrateVersions(local,versions){
  const missing=local.filter(r=>versions[recordKey(r)]?.sha256&&!versions[recordKey(r)].body);
  await batches(missing,async r=>{
    const ref=versions[recordKey(r)],body=fingerprint(r);
    if(await digestBody(body)===ref.sha256)ref.body=body;
  });
}
function persistVersions(versions){
  write(KEYS.sync+'.versions',Object.fromEntries(Object.entries(versions).map(([key,row])=>
    [key,row.sha256?{version:row.version,sha256:row.sha256}:row])));
  baseline=versions;
}
// Repositorio en memoria de los cuerpos brutos del último sync confirmado,
// para la reconciliación por contenido entre sincronizaciones (el baseline
// persistido solo guarda versiones/digestos).
let lastSyncedRaw=new Map();
const rememberRaw=records=>{for(const r of records)lastSyncedRaw.set(recordKey(r),r)};
// Adopta la marca de tiempo del servidor en el dato local cuando el
// contenido es idéntico: así el fingerprint local coincide con el del NAS y
// la siguiente sincronización no detecta un cambio fantasma.
function adoptRemoteDate(remote){
  if(remote.deleted||!remote.data)return;
  const type=remote.type;
  if(type==='game'){
    const o=read(KEYS.overrides,{});
    const g=o[remote.id];
    if(g){
      g.updatedAt=remote.updatedAt;
      o[remote.id]=g;write(KEYS.overrides,o);
      const live=games.find(x=>x.id===remote.id);
      if(live)live.updatedAt=remote.updatedAt;
    }
  }else if(type==='session'){
    const idx=savedSessions.findIndex(x=>x.id===remote.id);
    if(idx>=0){savedSessions[idx].updatedAt=remote.updatedAt;write(KEYS.sessions,savedSessions)}
  }else if(type==='unit'){
    const idx=units.findIndex(x=>x.id===remote.id);
    if(idx>=0){units[idx].updatedAt=remote.updatedAt;write(KEYS.units,units)}
  }
}
const rawOf=record=>lastSyncedRaw.get(recordKey(record))?.data!==undefined?lastSyncedRaw.get(recordKey(record)):null;
function showConflict(remote,local){
 const dialog=document.querySelector('#recordConflict');
 if(!remote||!local||dialog.open)return;
 const describe=r=>r.deleted?'Eliminado':JSON.stringify(r.data,null,2);
 dialog.querySelector('[data-local]').textContent=describe(local);
 dialog.querySelector('[data-server]').textContent=describe(remote);
 // Resumen legible de las diferencias: un cambio invisible (p. ej. el
 // favorito o la marca de tiempo) no debe parecer "dos versiones iguales".
 const diffBox=dialog.querySelector('[data-diff]');
 if(diffBox){
   if(remote.deleted||local.deleted){
     diffBox.hidden=false;
     diffBox.textContent=(remote.deleted?'El NAS tiene el registro eliminado':'Este dispositivo tiene el registro eliminado')+'.';
   }else{
     const keys=[...new Set([...Object.keys(local.data||{}),...Object.keys(remote.data||{})])];
     const rows=keys.filter(k=>JSON.stringify((local.data||{})[k])!==JSON.stringify((remote.data||{})[k]))
       .map(k=>`${k}: ${JSON.stringify((local.data||{})[k])} → ${JSON.stringify((remote.data||{})[k])}`);
     if(rows.length){diffBox.hidden=false;diffBox.textContent='Diferencias: '+rows.slice(0,6).join(' · ')+(rows.length>6?` … (+${rows.length-6})`:'');}
     else{diffBox.hidden=false;diffBox.textContent='Las dos versiones tienen los mismos datos; solo cambia la marca de tiempo.';}
   }
 }
 const keep=dialog.querySelector('[data-keep]');
 keep.disabled=remote.deleted;
 async function resolve(useLocal){
   dialog.close();
   if(syncState==='syncing')return;
   const key=recordKey(remote);
   const current=buildLocalRecords().find(r=>recordKey(r)===key);
   if(!current||fingerprint(current)!==fingerprint(local)){setSyncState('pending','Vuelve a sincronizar');return}
   if(!useLocal){
     if(!confirm('¿Sustituir la edición de este dispositivo por la versión del NAS?'))return;
     mergeRemote([remote]);window.studioSync.apply([remote]);
     renderGames();renderSaved();renderUnits();renderHome();
   }
   persistVersions({...baseline,[key]:{version:remote.version,body:fingerprint(remote)}});
   await syncNow();
 }
 keep.onclick=()=>resolve(true);
 dialog.querySelector('[data-accept]').onclick=()=>resolve(false);
 dialog.showModal();
}
let activeSync=null;
function syncNow(opts={}){
  if(activeSync)return Promise.resolve(false);
  activeSync=performSync(opts).finally(()=>{activeSync=null});
  return activeSync;
}
async function performSync(opts){
  const {url,token}=getSettings();
  if(!token){if(!opts.silent)openSyncDialog();return false}
  setSyncState('syncing');
  try{
    if(unreadable.size)throw Error('Datos locales ilegibles. Sincronización detenida.');
    const local=buildLocalRecords();
    await hydrateVersions(local,baseline);
    // Reconciliación automática por contenido: si el registro local solo
    // difiere del baseline en metadatos temporales (updatedAt del reloj del
    // dispositivo), no es un cambio real y no se envía. Evita conflictos
    // repetitivos y revisiones innecesarias sin tocar los datos locales.
    const localWithBase=local.map(r=>{
      const key=recordKey(r);
      const remote=rawOf(r);
      if(remote&&sameContent(remote,r)){
        // Contenido idéntico: adoptar la fecha del servidor en el dato
        // local para que el fantasma temporal no reaparezca cada recarga.
        adoptRemoteDate(remote);
        return {...r,__reconciled:baseline[key]?.version||0};
      }
      // Sin cuerpo bruto (baseline histórico de disco): comparar por
      // digesto/fingerprint del contenido entre el body guardado y el local.
      const base=baseline[key];
      if(base?.body){
        try{
          const baseRecord=JSON.parse(base.body);
          if(sameContent(baseRecord,r))return {...r,__reconciled:base.version};
        }catch(e){}
      }
      return r;
    });
    const changes=localWithBase.filter(r=>!r.__reconciled&&baseline[recordKey(r)]?.body!==fingerprint(r))
      .map(r=>({...r,version:baseline[recordKey(r)]?.version||0}));
    const known=changes.length?Object.entries(baseline).map(([key,row])=>[...JSON.parse(key),row.version]):[];
    const outdated='NAS incompleto o anterior. Revisa la base de destino antes de sincronizar.';
    const response=await fetch(url+'/sync',{
      method:'POST',headers:{'X-MotorLab-Token':token,'Content-Type':'application/json'},
      body:JSON.stringify({items:changes,known}),signal:AbortSignal.timeout(30000)
    });
    if(response.status===412)throw Error(outdated);
    if(response.status===409){
      const {remote}=await response.json();
      if(remote){
        const mine=changes.find(r=>recordKey(r)===recordKey(remote));
        if(mine&&sameContent(remote,mine)){
          // Falso conflicto: contenido idéntico (solo difieren metadatos
          // temporales). Aceptar la versión del NAS sin diálogo y sin
          // generar nuevas revisiones: el estado del servidor es canónico.
          mergeRemote([withSyncDate(remote)]);
          window.studioSync.apply([withSyncDate(remote)]);
          adoptRemoteDate(remote);
          renderGames();renderSaved();renderUnits();renderHome();
          persistVersions({...baseline,[recordKey(remote)]:{version:remote.version,body:fingerprint(remote),raw:remote}});
          rememberRaw([remote]);
          setSyncState('pending','Reconciliado con el NAS');
          scheduleSync();
          return false;
        }
        showConflict(withSyncDate(remote),mine);
      }
    }
    if(!response.ok)throw Error(response.status===409?'Conflicto · se conserva tu copia local':
      response.status===401?'Revisa el token del NAS':'NAS sin confirmar');
    const {protocol,items,legacyMedia:bases=[]}=await response.json();
    if(protocol!==2||!Array.isArray(items))throw Error('Respuesta del NAS no válida');
    window.dispatchEvent(new Event('ludomundo:media-ready'));
    const next=Object.fromEntries(items.map(r=>[recordKey(r),{version:r.version,body:fingerprint(r),raw:r}]));
    if(Object.keys(next).length!==items.length||items.some(r=>!Number.isSafeInteger(r.version)||r.version<1))
      throw Error('Revisiones del NAS no válidas');
    if(globalThis.crypto?.subtle)await batches(Object.entries(next),async ([key,row])=>{
      const prev=baseline[key];
      row.sha256=prev?.body===row.body&&prev.sha256?prev.sha256:await digestBody(row.body);
    });
    for(const [key,previous] of Object.entries(baseline)){
      const row=next[key];
      if(!row||row.version<previous.version||
         (row.version===previous.version&&(previous.sha256?row.sha256!==previous.sha256:row.body!==previous.body)))throw Error(outdated);
    }
    // El servidor puede conservar su revisión si solo cambió la fecha.
    // Verificar también los registros omitidos al reconciliar con la base.
    const studioDates=new Set();
    for(const row of local){
      if(row.type!=='studio-representation'||row.deleted)continue;
      const key=recordKey(row),remote=next[key]?.raw;
      if(remote&&remote.deleted===false&&remote.data&&sameContent(row,remote)
         &&(!Object.hasOwn(remote.data,'updated')||remote.data.updated===remote.updatedAt)
         &&fingerprint(row)!==next[key].body)studioDates.add(key);
    }
    for(const r of changes){
      const key=recordKey(r);
      if(next[key]?.body!==fingerprint(r)&&!studioDates.has(key))
        throw Error(r.type==='studio-representation'?'Studio · '+(next[key]?'el contenido devuelto difiere':'registro ausente en la respuesta'):'Falta confirmación del NAS');
    }
    if(JSON.stringify(local)!==JSON.stringify(buildLocalRecords())){
      const partial={...baseline};
      for(const r of changes)partial[recordKey(r)]=next[recordKey(r)];
      persistVersions(partial);
      setSyncState('pending');scheduleSync();return false;
    }
    const incoming=items.map(withSyncDate).filter(r=>studioDates.has(recordKey(r))||baseline[recordKey(r)]?.version!==r.version||baseline[recordKey(r)]?.body!==fingerprint(r));
    mergeRemote(incoming);
    window.studioSync.apply(incoming);
    const confirmed=buildLocalRecords();
    if(confirmed.some(r=>next[recordKey(r)]?.body!==fingerprint(r))||confirmed.length!==items.length)
      throw Error('Revisa los registros incompatibles');
    persistVersions(next);
    rememberRaw(items);
    try{localStorage.setItem(KEYS.sync+'.confirmed',String(Date.now()))}catch{}
    if($('#syncDialog')?.open)renderPendingChanges();
    const mediaChanged=JSON.stringify(legacyMedia)!==JSON.stringify(bases);
    legacyMedia=bases.map(base=>new URL(base));
    if(incoming.length||mediaChanged){renderGames();renderSaved();renderUnits();renderHome()}
    setSyncState('idle','Confirmado por el NAS');return true;
  }catch(e){setSyncState('error',e.name==='Error'?e.message:'NAS sin confirmar');return false}
}
function buildLocalRecords(){
  // Legacy local records without a timestamp must have the same fingerprint on every read.
  const unknownDate='1970-01-01T00:00:00.000Z';
  const overrides=read(KEYS.overrides,{});
  const gameRecords=Object.values(overrides).map(g=>({id:g.id,type:'game',data:g,updatedAt:g.updatedAt??unknownDate,deleted:false}));
  const sessionRecords=savedSessions.map(s=>({id:s.id,type:'session',data:s,updatedAt:s.updatedAt??unknownDate,deleted:false}));
  const unitRecords=units.map(u=>({id:u.id,type:'unit',data:u,updatedAt:u.updatedAt??unknownDate,deleted:false}));
  const deletedSessions=Object.values(read(KEYS.deletedSessions,{})).map(x=>({id:x.id,type:'session',data:null,updatedAt:x.updatedAt,deleted:true}));
  const deletedGameRecords=Object.values(deletedGames()).map(x=>({id:x.id,type:'game',data:null,updatedAt:x.updatedAt,deleted:true}));
  const deletedUnits=Object.values(read(KEYS.deletedUnits,{})).map(x=>({id:x.id,type:'unit',data:null,updatedAt:x.updatedAt,deleted:true}));
  const diagramRecords=Object.values(read('ludomundo_final_diagrams',{})).filter(d=>d&&games.some(g=>String(g.id)===d.gameId)).map(d=>({id:'diagram:'+d.gameId,type:'diagram',data:d,updatedAt:d.updatedAt,deleted:false}));
  return [...gameRecords,...deletedGameRecords,...sessionRecords,...unitRecords,...deletedSessions,...deletedUnits,...diagramRecords,...window.studioSync.collect()];
}
function mergeRemote(remote){
  let changed=false;
  const override=read(KEYS.overrides,{});
  const remoteSessions=[],remoteUnits=[];
  remote.forEach(r=>{
    if(r.type==='diagram'){
      const d=r.data;
      if(r.deleted||!d||r.id!=='diagram:'+d.gameId||!Array.isArray(d.items)||d.items.length>100||!d.items.every(v=>v&&['blue','red','cone','disc','hoop','ball','stick','rope','bench','mat','racket','goal'].includes(v.kind)&&['x','y','tx','ty'].every(k=>((k==='tx'||k==='ty')&&!(k in v))||(typeof v[k]==='number'&&v[k]>=15&&v[k]<=(k.endsWith('x')?585:345)))&&(('tx' in v)===('ty' in v))))return;
      const all=read('ludomundo_final_diagrams',{});
      all[d.gameId]={...d,updatedAt:r.updatedAt};write('ludomundo_final_diagrams',all);
      return;
    }
    if(r.type==='game'){
      if(r.deleted){
        const had=games.some(x=>x.id===r.id);
        games=games.filter(x=>x.id!==r.id);
        const tombs=deletedGames();
        if(!tombs[r.id]||Date.parse(tombs[r.id].updatedAt)<Date.parse(r.updatedAt)){
          tombs[r.id]={id:r.id,updatedAt:r.updatedAt};
          write(KEYS.deleted,tombs);
        }
        if(had)changed=true;
        return;
      }
      const idx=games.findIndex(x=>x.id===r.id);
      // Historical catalog imports need not be marked as manual.
      if(!r.data||r.data.id!==r.id||typeof r.data.title!=='string'||!r.data.title.trim())return;
      const g={...r.data,updatedAt:r.data?.updatedAt||r.updatedAt};
      if(idx>=0)games[idx]=g;else games.push(g);
      override[g.id]=g;
      // Recuperación: el NAS devolvió el juego; quitar el tombstone local
      // para que no se filtre de nuevo (gana la última marca de tiempo).
      const tombs=deletedGames();
      if(tombs[r.id]&&Date.parse(tombs[r.id].updatedAt)<Date.parse(r.updatedAt)){
        delete tombs[r.id];
        write(KEYS.deleted,tombs);
      }
      changed=true;
    }else if(r.type==='session')remoteSessions.push(r);
    else if(r.type==='unit')remoteUnits.push(r);
  });
  const deletedSessions=read(KEYS.deletedSessions,{});
  const deletedUnits=read(KEYS.deletedUnits,{});
  // The committed revision is authoritative even when device clocks differ.
  function applyRows(rows,collection,tombs){
    for(const row of rows){
      const index=collection.findIndex(x=>x.id===row.id);
      if(row.deleted){
        if(index>=0)collection.splice(index,1);
        tombs[row.id]={id:row.id,updatedAt:row.updatedAt};
      }else{
        if(index>=0)collection[index]=row.data;else collection.push(row.data);
        delete tombs[row.id];
      }
      changed=true;
    }
  }
  applyRows(remoteSessions,savedSessions,deletedSessions);
  applyRows(remoteUnits,units,deletedUnits);
  if(changed){
    write(KEYS.overrides,override);
    write(KEYS.sessions,savedSessions);
    write(KEYS.units,units);
    write(KEYS.deletedSessions,deletedSessions);
    write(KEYS.deletedUnits,deletedUnits);
  }
}
let pendingGeneration=0;
async function renderPendingChanges(){
  const generation=++pendingGeneration;
  const panel=$('#pendingChanges');
  if(!panel)return;
  panel.replaceChildren();
  const add=(tag,text)=>{
    const node=document.createElement(tag);
    node.textContent=text;
    panel.append(node);
  };
  if(!window.catalogReady||!window.studioSync){
    add('p','Espera a que termine de cargar la biblioteca.');
    return;
  }
  try{
    await hydrateVersions(buildLocalRecords(),baseline);
    if(generation!==pendingGeneration)return;
    const labels={game:'Juegos',session:'Sesiones',unit:'Unidades',diagram:'Esquemas',
      'studio-representation':'LUDO Studio'};
    const counts=new Map(),keys=new Set();
    let pending=0,removed=0;
    for(const row of buildLocalRecords()){
      const key=recordKey(row);
      if(keys.has(key))throw Error();
      keys.add(key);
      if(baseline[key]?.body===fingerprint(row))continue;
      pending++;
      if(row.deleted)removed++;
      else counts.set(row.type,(counts.get(row.type)||0)+1);
    }
    const last=read(KEYS.sync+'.confirmed',null);
    if(unreadable.size||Object.keys(baseline).some(key=>!keys.has(key)))throw Error();
    add('strong',pending?'Cambios pendientes de confirmar · '+pending:'Sin cambios locales pendientes');
    for(const [kind,count] of counts)add('span',labels[kind]+' · '+count);
    if(removed)add('span','Bajas pendientes · '+removed);
    add('p',Number.isFinite(last)?'Última confirmación completa del NAS · '+new Date(last).toLocaleString('es-ES'):
      'Todavía no consta una confirmación completa del NAS en este navegador.');
    if(pending&&!getSettings().token)add('p','Introduce el token para enviar los cambios guardados en este dispositivo.');
    add('small','Solo se cuentan registros guardados. Los borradores abiertos no se incluyen.');
  }catch{
    panel.replaceChildren();
    add('p','No se pudo comprobar la copia local. Conserva los datos de este navegador.');
  }
}
function openSyncDialog(){loadSyncSettingsUI();renderPendingChanges();syncDialog.showModal()}
function csvCell(value){
  const text=Array.isArray(value)?value.join('; '):(value&&typeof value==='object'?JSON.stringify(value):String(value??''));
  return '"'+text.replace(/"/g,'""')+'"';
}
function exportChatCatalogCSV(){
  const columns=[
    ['id','Identificador','id'],
    ['title','Título','title,name,nombre,titulo'],
    ['age','Edad','age,ages,edad,edades,course,courses,curso,cursos'],
    ['material','Material','material,materials,materiales'],
    ['space','Espacio','space,spaces,espacio,espacios'],
    ['intensity','Intensidad','intensity,intensidad'],
    ['kind','Tipo / agrupamiento','kind,type,category,categoria,categoría,grouping,agrupamiento'],
    ['source','Fuente','source,sourceName,fuente,autor'],
    ['objectives','Objetivos','objectives,objetivos'],
    ['description','Descripción','description,descripcion,descripción,development,desarrollo,rules,reglas'],
    ['imageUrls','Imágenes','imageUrls,images,image,imageUrl,imagen,imagenes,imágenes'],
    ['videoUrl','Vídeo','videoUrl,video,video_url,urlVideo']
  ];
  const rows=[columns.map(c=>c[1])];
  const pick=(game,aliases)=>{
    for(const key of aliases.split(',')){
      const value=game[key];
      if(value!==undefined&&value!==null&&value!=='')return value;
    }
    return '';
  };
  games.forEach(game=>rows.push(columns.map((column,index)=>index===0?game.id:pick(game,column[2]))));
  const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n');
  const blob=new Blob([csv],{type:'text/csv;charset=utf-8;'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download='ludomundo-catalogo-chatgpt.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  $('#dataToolsStatus').textContent='Catálogo exportado para ChatGPT: '+games.length+' juegos. Incluye los datos disponibles en la versión actual de LUDOMUNDO; vuelve a exportarlo cuando cambie el catálogo.';
}
async function copyChatImportData(){
  const payload={format:'ludomundo-chat-import-v1',exportedAt:now(),units,sessions:savedSessions};
  const json=JSON.stringify(payload,null,2);
  try{
    await navigator.clipboard.writeText(json);
    $('#dataToolsJson').value=json;
    $('#dataToolsStatus').textContent='JSON copiado al portapapeles y mostrado en el cuadro. Pégalo en ChatGPT para consultar o continuar trabajando con tus sesiones y unidades.';
  }catch(_){
    $('#dataToolsJson').value=json;
    $('#dataToolsJson').focus();$('#dataToolsJson').select();
    $('#dataToolsStatus').textContent='No se pudo copiar automáticamente. El JSON está seleccionado en el cuadro: usa ⌘C (Mac) o Ctrl+C (Windows).';
  }
}
function exportChatImportData(){
  const payload={format:'ludomundo-chat-import-v1',exportedAt:now(),units,sessions:savedSessions};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob);const a=document.createElement('a');
  a.href=url;a.download='ludomundo-sesiones-unidades.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  $('#dataToolsStatus').textContent='Exportación preparada. El archivo contiene sesiones y unidades, no tokens ni ajustes de conexión.';
}
function exportGameRecord(g){return {...Object.fromEntries(Object.keys(fichaFields).map(k=>[k,g[k]])),favorite:!!g.favorite,id:g.id,title:g.title,description:g.description,age:g.age,material:g.material,space:g.space,intensity:g.intensity,source:g.source,page:g.page,groupings:g.groupings||[],objectives:g.objectives||[],needsReview:Boolean(g.needsReview),manual:Boolean(g.manual),videoUrl:g.videoUrl||'',videoFilename:g.videoFilename||'',videoSource:g.videoSource||'',imageUrls:g.imageUrls||[]}}
function normalizeGameImportTitle(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim()}
function validateGamesImport(payload){
  if(!payload||payload.format!=='ludomundo-games-import-v1')throw new Error('Formato no reconocido. Debe ser ludomundo-games-import-v1.');
  if(!Array.isArray(payload.games))throw new Error('El JSON debe incluir un array "games".');
  if(payload.games.length>5000)throw new Error('El archivo supera el límite de 5000 fichas por importación.');
  const byId=new Map(games.map(g=>[String(g.id),g]));
  const signature=(title,description)=>normalizeGameImportTitle(title)+'::'+String(description||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
  const existingSignatures=new Map(games.map(g=>[signature(g.title,g.description),g]));
  const seenSignatures=new Map();
  const clean=[];let skipped=0;
  payload.games.forEach((raw,i)=>{
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Ficha no válida en la posición '+(i+1)+'.');
    const pick=(...keys)=>{for(const k of keys){const v=raw[k];if(v!==undefined&&v!==null&&v!=='')return v}return ''};
    const suppliedId=String(pick('id')).trim();
    const sameId=byId.get(suppliedId);
    if(sameId&&JSON.stringify(stable(raw))===JSON.stringify(stable(exportGameRecord(sameId)))){
      skipped++;return;
    }
    const title=String(pick('title','name','nombre','titulo','título')).trim();
    const description=String(pick('description','descripcion','descripción','development','desarrollo','rules','reglas')).trim();
    if(!title)throw new Error('La ficha '+(i+1)+' no tiene título.');
    if(!description)throw new Error('La ficha "'+title+'" no tiene descripción. Añádela antes de importar.');
    const signatureKey=signature(title,description);
    const prior=sameId||existingSignatures.get(signatureKey)||seenSignatures.get(signatureKey);
    const listValue=(...keys)=>{const v=pick(...keys);if(Array.isArray(v))return v.map(x=>String(x).trim()).filter(Boolean);if(typeof v==='string'&&v.trim())return v.split(/[;,|]/).map(x=>x.trim()).filter(Boolean);return []};
    const age=pick('age','ages','edad','edades','course','courses','curso','cursos')||'Por determinar';
    const material=pick('material','materials','materiales')||'No especificado';
    const space=pick('space','spaces','espacio','espacios')||'No especificado';
    const intensity=pick('intensity','intensidad')||'No especificada';
    const source=pick('source','sourceName','fuente','autor')||'Creación propia / vídeo aportado';
    const videoUrl=String(pick('videoUrl','video_url','urlVideo','video')).trim();
    const imageUrls=listValue('imageUrls','images','image','imageUrl','imagen','imagenes','imágenes');
    if(suppliedId&&(!/^[a-zA-Z0-9_.:-]{1,180}$/.test(suppliedId)||Object.hasOwn(Object.prototype,suppliedId)))throw Error('Identificador no válido.');
    const extra=Object.fromEntries(Object.keys(fichaFields).filter(k=>raw[k]!=null).map(k=>[k,String(raw[k])]));
    if(!extra.course&&pick('curso','cursos','courses'))extra.course=String(pick('curso','cursos','courses')).trim();
    const game={...extra,favorite:raw.favorite===true,id:suppliedId||uid('manual'),title,description,age,material,space,intensity,source,page:String(pick('page','pagina','página')||''),needsReview:Boolean(raw.needsReview),manual:true,videoUrl,videoSource:String(raw.videoSource||''),imageUrls,updatedAt:now()};
    const groupings=listValue('groupings','grouping','agrupamiento','kind','type','category','categoria','categoría');
    const objectives=listValue('objectives','objetivos');
    if(groupings.length)game.groupings=groupings;
    if(objectives.length)game.objectives=objectives;
    if(pick('videoFilename','videoFile','nombreVideo'))game.videoFilename=String(pick('videoFilename','videoFile','nombreVideo')).trim();
    if(prior&&(!suppliedId||sameId)){
      const before=exportGameRecord(prior),after=exportGameRecord(game);
      // Compare only supplied fields for partial legacy imports, including aliases.
      const aliases={
        age:['ages','edad','edades'],course:['curso','cursos','courses'],material:['materials','materiales'],space:['spaces','espacio','espacios'],
        intensity:['intensidad'],source:['sourceName','fuente','autor'],page:['pagina','página'],
        videoUrl:['video_url','urlVideo','video'],videoFilename:['videoFile','nombreVideo'],
        imageUrls:['images','image','imageUrl','imagen','imagenes','imágenes'],
        objectives:['objetivos'],groupings:['grouping','agrupamiento','kind','category','categoria','categoría']
      };
      const changed=Object.keys(after).some(k=>{
        if(k==='id'||k==='manual')return false;
        if(!['title','description'].includes(k)&&![k,...(aliases[k]||[])].some(a=>Object.hasOwn(raw,a)))return false;
        return JSON.stringify(before[k]??'')!==JSON.stringify(after[k]??'');
      });
      if(!changed){skipped++;return}
      if(sameId)throw Error('Identificador en conflicto: '+suppliedId+'. Se conserva la ficha existente.');
      throw Error('La ficha '+title+' coincide con otra pero tiene diferencias. Revisa los datos y asigna un identificador antes de importar.');
    }
    clean.push(game);seenSignatures.set(signatureKey,game);byId.set(game.id,game);
  });
  return {games:clean,skipped};
}
function exportGamesJson(){
  const payload={format:'ludomundo-games-import-v1',exportedAt:now(),games:games.map(exportGameRecord)};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='ludomundo-juegos.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  $('#dataToolsStatus').textContent='Exportación preparada: '+games.length+' fichas de juegos. El archivo incluye las fichas disponibles en este dispositivo.';
}
function importGamesPayload(payload){
  const incoming=validateGamesImport(payload);
  if(!incoming.games.length){$('#dataToolsStatus').textContent='No hay fichas nuevas para añadir. Se omitieron '+incoming.skipped+' fichas duplicadas por identificador o título.';return}
  if(!confirm('Se añadirán '+incoming.games.length+' fichas nuevas al catálogo y se omitirán '+incoming.skipped+' duplicadas. No se borrará ni reemplazará ningún juego existente. ¿Continuar?'))return;
  const overrides=read(KEYS.overrides,{});
  incoming.games.forEach(g=>{overrides[g.id]=g});
  write(KEYS.overrides,overrides);games.push(...incoming.games);renderGames();markPending();
  $('#dataToolsStatus').textContent='Importación completada en este dispositivo: '+incoming.games.length+' fichas nuevas añadidas; '+incoming.skipped+' duplicadas omitidas. Se intentará sincronizarlas con el NAS si la conexión está configurada.';
  return incoming.games;
}
function validateChatImport(payload){
  if(!payload||payload.format!=='ludomundo-chat-import-v1')throw new Error('Formato no reconocido. Debe ser ludomundo-chat-import-v1.');
  if(!Array.isArray(payload.sessions)||!Array.isArray(payload.units))throw new Error('El JSON debe incluir arrays "sessions" y "units".');
  if(payload.sessions.length>500||payload.units.length>200)throw new Error('El archivo supera el límite de sesiones o unidades.');
  const validUnits=payload.units.map((u,i)=>{
    if(!u||typeof u!=='object'||typeof u.name!=='string'||!u.name.trim())throw new Error('Unidad no válida en la posición '+(i+1)+'.');
    return {...u,id:typeof u.id==='string'&&u.id.trim()?u.id.trim():uid('unit'),name:u.name.trim(),updatedAt:now()};
  });
  const validUnitIds=new Set([...units,...validUnits].map(u=>u.id));
  const validGames=new Set(games.map(g=>String(g.id)));
  const validSessions=payload.sessions.map((s,i)=>{
    if(!s||typeof s!=='object'||typeof s.name!=='string'||!s.name.trim()||!Array.isArray(s.games))throw new Error('Sesión no válida en la posición '+(i+1)+'.');
    const entries=s.games.map((entry,j)=>{
      const e=typeof entry==='string'?{id:entry}:entry;
      if(!e||!['string','number'].includes(typeof e.id)||!validGames.has(String(e.id)))throw new Error('La sesión "'+s.name+'" referencia un juego que no existe en el catálogo (juego '+(j+1)+').');
      return typeof entry==='string'?{id:e.id,phase:'Sin asignar',minutes:'',grouping:s.grouping||'Gran grupo',note:''}:{id:e.id,...(e.locked===true?{locked:true}:{}),phase:String(e.phase||'Sin asignar'),minutes:String(e.minutes??''),grouping:String(e.grouping||s.grouping||'Gran grupo'),note:String(e.note||'')};
    });
    const unitId=typeof s.unitId==='string'&&validUnitIds.has(s.unitId)?s.unitId:'';
    return {...s,id:typeof s.id==='string'&&s.id.trim()?s.id.trim():uid('session'),name:s.name.trim(),games:entries,unitId,updatedAt:now()};
  });
  for(const u of validUnits){
    if(u.sessionOrder===undefined)u.sessionOrder=validSessions.filter(s=>s.unitId===u.id).map(s=>s.id);
    if(!Array.isArray(u.sessionOrder)||u.sessionOrder.some(id=>typeof id!=='string'||!id)||new Set(u.sessionOrder).size!==u.sessionOrder.length)
      throw Error('Orden de sesiones no válido en '+u.name);
  }
  return {units:validUnits,sessions:validSessions};
}
function checkPlanningImport(incoming,payload){
  const sessions=new Map(savedSessions.map(s=>[s.id,s]));
  const unitIndex=new Map(units.map(u=>[u.id,u]));
  for(const [i,s] of incoming.sessions.entries()){
    if(payload.sessions[i].unitId&&!s.unitId)throw Error('Falta la unidad de la sesión '+(i+1)+'.');
    sessions.set(s.id,s);
  }
  for(const u of incoming.units)unitIndex.set(u.id,u);
  const changedSessions=new Set(incoming.sessions.map(s=>s.id));
  const changedUnits=new Set(incoming.units.map(u=>u.id));
  for(const u of unitIndex.values()){
    for(const id of u.sessionOrder||[]){
      if(!changedUnits.has(u.id)&&!changedSessions.has(id))continue;
      const session=sessions.get(id);
      if(!session)throw Error('Falta una sesión del orden de la unidad.');
      if(session.unitId&&session.unitId!==u.id)throw Error('La sesión pertenece a otra unidad.');
    }
  }
  const body=({updatedAt,...data})=>JSON.stringify(stable(data));
  function different(rows,raw,existing){
    const known=new Map(existing.map(row=>[row.id,body(row)]));
    return rows.filter((row,i)=>!known.has(row.id)||
      (known.get(row.id)!==body(raw[i])&&known.get(row.id)!==body(row)));
  }
  incoming.sessions=different(incoming.sessions,payload.sessions,savedSessions);
  incoming.units=different(incoming.units,payload.units,units);
}
async function importChatImportData(){
  const status=$('#dataToolsStatus');status.textContent='';
  try{
    const payload=JSON.parse($('#dataToolsJson').value);
    if(payload?.format==='ludomundo-games-import-v1'){importGamesPayload(payload);return}
    const incoming=validateChatImport(payload);
    for(const rows of [incoming.sessions,incoming.units]){
      if(new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Identificadores repetidos en el lote.');
    }
    checkPlanningImport(incoming,payload);
    if(!incoming.sessions.length&&!incoming.units.length){
      status.textContent='Sin cambios. No hay sesiones ni unidades nuevas o modificadas.';
      return true;
    }
    const conflicts=[...incoming.sessions.filter(r=>savedSessions.some(s=>s.id===r.id)),...incoming.units.filter(r=>units.some(u=>u.id===r.id))];
    if(conflicts.length&&!confirm('Se reemplazarían estos registros: '+conflicts.map(r=>r.name).join(', ')+'. ¿Autorizar reemplazo?'))return;

    if(!confirm('Se añadirán o actualizarán '+incoming.sessions.length+' sesiones y '+incoming.units.length+' unidades. Los demás datos locales no se borrarán. ¿Continuar?'))return;
    const unitMap=new Map(units.map(u=>[u.id,u]));incoming.units.forEach(u=>unitMap.set(u.id,u));units=[...unitMap.values()];
    const sessionMap=new Map(savedSessions.map(s=>[s.id,s]));incoming.sessions.forEach(s=>sessionMap.set(s.id,s));savedSessions=[...sessionMap.values()];
    // Si se reimporta un registro eliminado anteriormente, quitar su marca de borrado para que la sincronización no lo elimine de nuevo.
    const deletedSessions=read(KEYS.deletedSessions,{}),deletedUnits=read(KEYS.deletedUnits,{});
    incoming.sessions.forEach(s=>delete deletedSessions[s.id]);incoming.units.forEach(u=>delete deletedUnits[u.id]);
    write(KEYS.deletedSessions,deletedSessions);write(KEYS.deletedUnits,deletedUnits);
    write(KEYS.units,units);write(KEYS.sessions,savedSessions);
    renderUnits();renderSaved();renderUnitSelect();markPending();
    status.textContent='Importación local completada: '+incoming.sessions.length+' sesiones y '+incoming.units.length+' unidades. Si la sincronización está configurada, se enviarán al NAS.';
    return true;
  }catch(e){status.textContent='No se ha importado nada: '+String(e.message||e)}
}

$('#favoritesOnly').onchange=renderGames;$('#search').addEventListener('input',renderGames);$('#sort').addEventListener('change',renderGames);$('#filterToggle').onclick=()=>{if($('#filterDialog')?.showModal){copyFilters('','Dialog');$('#filterDialog').showModal();}else $('#filters').classList.toggle('open')};$('#clearFilters').onclick=clearAllFilters;$('#clearFiltersDialog').onclick=clearAllFilters;$('#applyFiltersDialog').onclick=()=>{copyFilters('Dialog','');renderGames();filterDialog.close()};$('#closeFilterDialog').onclick=()=>filterDialog.close();$$('.tab').forEach(x=>x.onclick=()=>switchView(x.dataset.view));
$('#newSessionBtn').onclick=()=>{switchView('builder');session=[];$('#editingSessionId').value='';$('#sessionName').value='';$('#sessionGroup').value='';$('#sessionDate').value=new Date().toISOString().slice(0,10);if($('#sessionUnit'))$('#sessionUnit').value='';if($('#studentCount'))$('#studentCount').value='';if($('#sessionDuration'))$('#sessionDuration').value='';if($('#sessionGrouping'))$('#sessionGrouping').value='Gran grupo';if($('#sessionObjectives'))$('#sessionObjectives').value='';if($('#sessionCompetencies'))$('#sessionCompetencies').value='';if($('#sessionObservations'))$('#sessionObservations').value='';renderSession();$('#sessionCount').textContent=0};
$('#sessionAddConfirm').onclick=finishAddingSelected;$('#sessionAddCancel').onclick=cancelAddingSelected;$('#saveSession').onclick=saveCurrentSession;$('#printSession').onclick=()=>window.print();$('#autoPhaseBtn').onclick=autoPhase;$('#clearSessionBtn')?.addEventListener('click',clearCurrentSession);$('#addGamesBtn')?.addEventListener('click',openLibraryForAdding);$('#newUnitFromSession')?.addEventListener('click',createUnit);$('#sessionDuration')?.addEventListener('input',()=>{updateTotals();updatePhasePctStatus();if(phasePercentages().total===100)redistributePhaseTimes()});$('#phaseWarmPct')?.addEventListener('input',()=>{updatePhasePctStatus();if(phasePercentages().total===100)redistributePhaseTimes()});$('#phaseMainPct')?.addEventListener('input',()=>{updatePhasePctStatus();if(phasePercentages().total===100)redistributePhaseTimes()});$('#phaseCoolPct')?.addEventListener('input',()=>{updatePhasePctStatus();if(phasePercentages().total===100)redistributePhaseTimes()});$('#sourcesBtn').onclick=()=>sourcesDialog.showModal();$('#newGameBtn').onclick=()=>openGameEditor();$('#newUnitBtn').onclick=createUnit;$('#syncBtn').onclick=()=>syncNow();$('#syncSettingsBtn').onclick=openSyncDialog;
$('#dataToolsBtn').onclick=()=>{$('#dataToolsStatus').textContent='';$('#dataToolsDialog').showModal()};
$('#closeDataTools').onclick=()=>$('#dataToolsDialog').close();
$('#exportDataTools').onclick=exportChatImportData;
$('#exportGamesJson').onclick=exportGamesJson;
$('#copyChatImportData').onclick=copyChatImportData;
$('#exportChatCatalog').onclick=exportChatCatalogCSV;
$('#importDataTools').onclick=importChatImportData;
$('#dataToolsFile').onchange=async e=>{const f=e.target.files?.[0];if(!f)return;try{$('#dataToolsJson').value=await f.text();$('#dataToolsStatus').textContent='Archivo cargado. Pulsa "Validar e importar" para comprobarlo.'}catch(_){$('#dataToolsStatus').textContent='No se pudo leer el archivo.'}e.target.value=''};

$('#syncForm').onsubmit=e=>{e.preventDefault();const url=$('#apiUrl').value.trim().replace(/\/$/,'');const token=$('#apiToken').value.trim();const media=new URL($('#mediaUrl').value||location.origin+'/motorlab/media',location.href);
if((media.protocol!=='https:'&&media.origin!==location.origin)||media.username||media.password||media.search||media.hash){alert('Introduce una dirección HTTPS sin credenciales.');return}
NAS_BASE_URL=media.href.replace(/\/$/,'');localStorage.setItem('ludomundo_final_media',NAS_BASE_URL);
sessionStorage.setItem(KEYS.settings,token);syncDialog.close();syncNow()};
document.addEventListener('keydown',e=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();$('#search').focus()}});document.addEventListener('click',e=>{const link=e.target.closest?.('.image-thumb');if(!link)return;e.preventDefault();e.stopPropagation();const src=link.dataset.imageUrl||link.getAttribute('href');const img=$('#imageViewerImg');if(!src||!img||!$('#imageViewerDialog'))return;img.src=src;img.alt=link.querySelector('img')?.alt||'Imagen del juego';$('#imageViewerDialog').showModal()});$('#imageViewerDialog')?.addEventListener('click',e=>{if(e.target.id==='imageViewerDialog'||e.target.closest('[data-close-image-viewer]'))$('#imageViewerDialog').close()});
function renderHome(){ $('#homeGames').textContent=games.filter(g=>!['page-review','fragment-review'].includes(g.kind)&&!['review','reference'].includes(g.visibility)).length;$('#homeSessions').textContent=savedSessions.length;$('#homeUnits').textContent=units.length;const list=$('#homeRecent');list.replaceChildren();const recent=savedSessions.map((s,i)=>({s,i})).sort((a,b)=>String(b.s.updatedAt||b.s.date||'').localeCompare(String(a.s.updatedAt||a.s.date||''))).slice(0,5);if(!recent.length)list.textContent='Todavía no hay sesiones guardadas.';recent.forEach(({s,i})=>{const btn=document.createElement('button');btn.className='studio-recent-item';btn.textContent=s.name||'Sin nombre';btn.onclick=()=>loadSession(i);list.appendChild(btn)})}
$$('[data-home-view]').forEach(btn=>btn.onclick=()=>switchView(btn.dataset.homeView));
$('#homeSearchForm').onsubmit=e=>{e.preventDefault();$('#search').value=$('#homeSearch').value;switchView('library');renderGames();$('#search').focus()};

init();
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>console.warn('Modo sin conexión no disponible'));
