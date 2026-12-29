"""Ejecutar desde la raíz con python3 tests/check_phase52_browser.py. Requiere Playwright y Chromium."""
from pathlib import Path
import json,re,shutil
from playwright.sync_api import sync_playwright
from test_pedagogical_persistence import model,scene,server
from pedagogical_sequence import compilar_solicitud

base=Path(__file__).resolve().parents[1]
html=re.sub(r'<script\b.*?</script>', '', (base/'index.html').read_text(),flags=re.S|re.I)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    page=browser.new_page()
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on('dialog',lambda d:d.accept())
    def respond(route):
        if route.request.url.endswith("/catalog-studio.json"):return route.fulfill(path=base/"catalog-studio.json")
        if route.request.url=="http://localhost/":
            return route.fulfill(body=html,content_type='text/html')
        if route.request.url.endswith('/compile-pedagogical'):
            return route.fulfill(json=compilar_solicitud(route.request.post_data_json))
        return route.abort()
    page.route("**/*", respond)
    def load():
        page.goto("http://localhost/")
        page.evaluate("""()=>{window.switchView=()=>{};window.games=[{id:'120j-001',title:'Juego'}];window.norm=s=>String(s).toLowerCase();window.getSettings=()=>({url:'/api',token:'local-test'})}""")
        for f in ['catalog-client']+['studio-engine/'+s for s in 'engine contract actions state navigation materials sequence'.split()]:
            page.add_script_tag(path=str(base/(f+'.js')))
        source=(base/'studio-editor.js').read_text()
        page.add_script_tag(content=source.rsplit('})();',1)[0]+'window.demo={openRecord,q,save,seed(r){openRecord(r);opened=null;openedStamp=null;q("[data-name]").value=""}};})();')
        assert not errors,errors
    load()
    r=scene(with_pedagogy=False)
    ball=r['objects'][2]
    ball.pop('carryCues')
    ball['x']=120
    page.evaluate('(r)=>demo.openRecord(r)',r)
    field=page.locator('[data-pedagogical-model]')
    def edit(data):
        field.evaluate('(f,t)=>{f.value=t;f.dispatchEvent(new Event("input"))}',json.dumps(data))
    edit(model())
    page.evaluate('async()=>await demo.q("[data-pedagogical-compile]").onclick()')
    print(page.locator('[data-pedagogical-status]').text_content())
    page.evaluate("""()=>document.querySelector('#studioView [data-act="undo"]').click()""")
    assert not field.input_value()
    page.evaluate("""()=>document.querySelector('#studioView [data-act="redo"]').click()""")
    assert json.loads(field.input_value())==model()
    page.evaluate('()=>demo.save(false)')
    def collect():
        return page.evaluate('()=>studioSync.collect()')
    rows=collect()
    assert rows and rows[0]['data']['pedagogy']['model']==model(),errors
    server.validate_scene(rows[0]['data'])
    load()
    assert collect()==rows
    page.evaluate('r=>demo.openRecord(r)',rows[0]['data'])
    assert json.loads(field.input_value())==model()
    assert json.loads(page.locator('[data-pedagogical-plan]').text_content())==rows[0]['data']['pedagogy']['plan']
    page.evaluate("""()=>{demo.q('[data-name]').value='Actualizada';demo.save(true)}""")
    rows=collect()
    assert len(rows)==1 and rows[0]['data']['name']=='Actualizada'
    edit(dict(model(),nota='cambio'))
    page.evaluate('()=>{demo.save(true);demo.save(false)}')
    assert collect()==rows
    page.evaluate('()=>localStorage.clear()')
    load()
    page.evaluate('rows=>studioSync.apply(rows)',rows)
    assert collect()==rows
    page.evaluate('r=>demo.openRecord(r)',r)
    assert not field.input_value() and not errors,errors
    edit(model())
    page.evaluate("""()=>{window.running=demo.q('[data-pedagogical-compile]').onclick();demo.q('[data-pedagogical-model]').value='{}'}""")
    page.evaluate('()=>window.running')
    assert field.input_value()=='{}' and 'cambió' in page.locator('[data-pedagogical-status]').text_content()
    # Fase 53. Partir de una pizarra nueva sin registro previo.
    page.evaluate('()=>localStorage.clear()')
    load()
    page.evaluate('r=>demo.seed(r)',r)
    edit(model())
    auto='()=>demo.q("[data-pedagogical-save]").onclick()'
    status=page.locator('[data-pedagogical-status]')
    page.evaluate("""()=>{window.write=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('quota')}}""")
    page.evaluate(auto)
    assert 'No se pudo guardar' in status.text_content(),status.text_content()
    assert collect()==[] and json.loads(field.input_value())==model()
    page.evaluate('()=>{Storage.prototype.setItem=window.write}')
    page.evaluate("""async()=>{const b=demo.q('[data-pedagogical-save]');await Promise.all([b.onclick(),b.onclick()])}""")
    created=collect()
    assert len(created)==1,status.text_content()
    server.validate_scene(created[0]['data'])
    assert created[0]['data']['pedagogy']['model']==model()
    assert created[0]['data']['name']=='Secuencia pedagógica'
    load()
    assert collect()==created
    page.evaluate('r=>demo.openRecord(r)',created[0]['data'])
    page.evaluate("""()=>{demo.q('[data-name]').value='Grupo A'}""")
    revised=dict(model(),nota_docente={"texto":"Grupo A"})
    edit(revised)
    page.evaluate(auto)
    updated=collect()
    assert updated[0]['data']['pedagogy']['model']==revised,status.text_content()
    server.validate_scene(updated[0]['data'])
    assert len(updated)==1 and updated[0]['id']==created[0]['id']
    assert updated[0]['data']['name']=='Grupo A'
    assert updated[0]['data']['objects']==created[0]['data']['objects']
    field.evaluate("f=>f.value='{'")
    page.evaluate(auto)
    assert collect()==updated and "JSON" in status.text_content()
    edit(model())
    page.evaluate("""()=>localStorage.setItem('ludomundo_final_studio_v1','[]')""")
    page.evaluate(auto)
    assert 'otra ventana' in status.text_content() and collect()==updated
    assert not errors,errors
    browser.close()
    print('OK')
