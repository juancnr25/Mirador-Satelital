import subprocess, json, time, re, urllib.request, datetime as dt
from websocket import create_connection
P='com.juancnr25.empleos'; ok=0; mal=[]
def sh(*a,t=60): return subprocess.run(['adb',*a],capture_output=True,text=True,timeout=t).stdout
def T(n,c,x=''):
    global ok
    print(('  ok   ' if c else '  FALLA ')+n+(f'  [{x}]' if not c else ''),flush=True)
    if c: ok+=1
    else: mal.append(n)
class CDP:
    def __init__(s):
        for _ in range(40):
            pid=sh('shell','pidof',P).strip()
            if pid and f'webview_devtools_remote_{pid}' in sh('shell','cat','/proc/net/unix'):
                sh('forward','tcp:9333',f'localabstract:webview_devtools_remote_{pid}')
                try:
                    l=[x for x in json.load(urllib.request.urlopen('http://127.0.0.1:9333/json',timeout=5)) if x['type']=='page']
                    if l: s.ws=create_connection(l[0]['webSocketDebuggerUrl'],timeout=30,suppress_origin=True); s.n=0; return
                except Exception: pass
            time.sleep(1)
        print('  pid:',sh('shell','pidof',P),'| foco:',re.findall(r'ResumedActivity: .*',sh('shell','dumpsys','activity','activities'))[:1]); print(sh('logcat','-b','crash','-d')[-2500:]); print(sh('shell','dumpsys','activity','exit-info',P)[:1800]); raise SystemExit('No se pudo conectar al WebView')
    def cmd(s,m,**p):
        s.n+=1; s.ws.send(json.dumps({'id':s.n,'method':m,'params':p}))
        while True:
            r=json.loads(s.ws.recv())
            if r.get('id')==s.n: return r.get('result',r)
    def js(s,e):
        r=s.cmd('Runtime.evaluate',expression=e,awaitPromise=True,returnByValue=True)
        if 'exceptionDetails' in r: return 'ERR '+json.dumps(r['exceptionDetails'])[:300]
        return r.get('result',{}).get('value')
    def espera(s,e,t=20):
        f=time.time()+t
        while time.time()<f:
            v=s.js(e)
            if v and not str(v).startswith('ERR'): return v
            time.sleep(.4)
        return None
import sys
def motivo(*a):
    sys.__excepthook__(*a); print('  pid:',sh('shell','pidof',P)); print('CRASH',sh('logcat','-b','crash','-d')[-2500:]); print('SALIDAS',sh('shell','dumpsys','activity','exit-info',P)[:2600]); print('AM',''.join(l+'\n' for l in sh('logcat','-d').splitlines() if P in l and re.search(r'Kill|died|ANR|crash|Force|lowmem',l))[-2500:])
sys.excepthook=motivo
f=lambda n:(dt.date.today()+dt.timedelta(days=n)).isoformat()
ahora=dt.datetime.now(dt.timezone.utc).isoformat()
OF=[dict(id=('%024x'%(i+1)),titulo=t,entidad='Empresa',lugar='Iquitos, Loreto',puntaje=p,puntaje_kw=60,cierre=f(5+i),sector='privado',fuente='prueba',encontrado=ahora,motivo='',faltantes=None,sueldo=None,contrato=None,publicado=None,url='https://example.com/oferta',resumen='',ia='') for i,(t,p) in enumerate([('Supervisor HSE uno',88),('Supervisor HSE dos',77),('Supervisor HSE tres',72)])]
STUB='const _f=window.fetch;window.fetch=(u,o)=>{u=String(u.url||u);if(!u.includes("supabase"))return _f(u,o);const m=(o&&o.method)||"GET";let b=[];if(u.includes("empleos_ofertas")&&m==="GET")b=u.includes("select=detalle")?[{detalle:"Requisitos"}]:%s;if(u.includes("empleos_runs"))b=[{inicio:new Date().toISOString(),resumen:{leidas:9,candidatas:3,nuevas:3,alertas:0,fuentes:{}}}];return Promise.resolve(new Response(JSON.stringify(b),{status:200,headers:{"content-type":"application/json"}}))};'%json.dumps(OF)
def abrir(*extra):
    sh('shell','am','start','-W','-n',f'{P}/.MainActivity',*extra); return CDP()
def simulada():
    for _ in range(3):
        try:
            c=CDP(); c.cmd('Page.enable'); c.cmd('Page.addScriptToEvaluateOnNewDocument',source=STUB); c.cmd('Page.reload'); time.sleep(3); c.js('1'); return c
        except Exception as e: print('  nota: Android cerró el proceso, se reabre',type(e).__name__); time.sleep(3); sh('shell','am','start','-W','-n',f'{P}/.MainActivity')
    raise SystemExit('sin depuración')

print(sh('install','-r','-g','app.apk',t=180)); sh('shell','input','keyevent','82')
c=abrir(); T('la app abre en Android 14',c.espera('document.querySelector(".titular")?.innerText'))
T('letras propias cargadas',c.espera('document.fonts.check("600 20px \'Barlow Condensed\'")'))
v=c.espera('window.Capacitor?.Plugins?.App?.getInfo().then(i=>i.build)'); T('versión del APK',v=='900',v)
c=simulada(); T('muestra ofertas',c.espera('document.querySelector(".mejor h3")?.innerText')=='Supervisor HSE uno')

# recordatorios
c.js('localStorage.recordar="1";localStorage.rec_pregunta="1"'); c.js('document.querySelector(".mejor [data-g]").click()'); time.sleep(2)
n=c.js('Capacitor.Plugins.LocalNotifications.getPending().then(r=>r.notifications.length)'); T('guardar programa dos avisos de cierre',n==2,n)
T('Android tiene las alarmas',P in sh('shell','dumpsys','alarm'))
c.js('document.querySelector("#toast button")?.click()'); time.sleep(1.5); n=c.js('Capacitor.Plugins.LocalNotifications.getPending().then(r=>r.notifications.length)'); T('deshacer los cancela',n==0,n)
r=c.js('Capacitor.Plugins.LocalNotifications.schedule({notifications:[{id:77,title:"Cierra hoy",body:"Supervisor HSE dos",schedule:{at:new Date(Date.now()+6000).toISOString(),allowWhileIdle:true},extra:{o:"%s"}}]}).then(()=>1)'%OF[1]['id'])
T('acepta programar',r==1,r)
v=''
for _ in range(40):
    time.sleep(3); v=sh('shell','dumpsys','notification','--noredact')
    if 'Cierra hoy' in v: break
T('la notificación aparece','Cierra hoy' in v)
if 'Cierra hoy' in v:
    m=re.search(r'icon=Icon\(typ=RESOURCE pkg=%s id=0x([0-9a-f]+)'%re.escape(P),v); T('usa un ícono de la app',bool(m))
    sh('shell','cmd','statusbar','expand-notifications'); time.sleep(2); sh('shell','uiautomator','dump','/sdcard/u.xml'); x=sh('shell','cat','/sdcard/u.xml')
    b=re.search(r'text="Cierra hoy"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',x)
    if b:
        a=[int(k) for k in b.groups()]; sh('shell','input','tap',str((a[0]+a[2])//2),str((a[1]+a[3])//2)); T('tocarla abre esa oferta',c.espera('document.querySelector("#hoja.on h2")?.innerText',15)=='Supervisor HSE dos')
    else: T('notificación visible en la barra',False)

# botón atrás y gestos con el dedo
c.js('document.querySelector("#hoja.on")||document.querySelector(".mejor h3").click()'); time.sleep(1); T('el detalle está abierto antes de volver',bool(c.espera('document.querySelector("#hoja.on h2")?.innerText',6))); sh('shell','input','keyevent','4'); time.sleep(1.5)
T('atrás cierra la hoja y no la app',c.js('!document.querySelector("#hoja.on")') and P in sh('shell','dumpsys','activity','activities').split('ResumedActivity')[-1][:300])
c.js('document.querySelector("[data-tab=ofertas]").click()'); time.sleep(1)
def fila(t): return c.js('(()=>{const e=[...document.querySelectorAll("#v-ofertas .desl")].find(x=>x.innerText.includes("%s"));if(!e)return null;const r=e.getBoundingClientRect(),d=devicePixelRatio;return [r.x*d,r.y*d,r.width*d,r.height*d]})()'%t)
sh('shell','input','keyevent','4'); time.sleep(1); T('atrás desde Ofertas vuelve a Hoy',c.js('!document.querySelector("#v-hoy").hidden')); c.js('document.querySelector("[data-tab=ofertas]").click()'); time.sleep(1)
s=re.search(r'statusBars.*?frame=\[0,0\]\[\d+,(\d+)\]',sh('shell','dumpsys','window'))
off=int(c.js('Math.round((screen.height-innerHeight)*devicePixelRatio)') or 0)
sh('shell','uiautomator','dump','/sdcard/u.xml'); wv=re.search(r'class="android.webkit.WebView"[^>]*bounds="\[\d+,(\d+)\]',sh('shell','cat','/sdcard/u.xml')); TOPE=int(wv.group(1)) if wv else 0; print('  WebView empieza en',TOPE)
def desliza(t,der):
    r=fila(t)
    if not r: return False
    # Si el WebView no llega arriba, se suma la barra de estado.
    base=TOPE
    y=int(r[1]+base+r[3]/2); x1,x2=(int(r[2]*.35),int(r[2]*.9)) if der else (int(r[2]*.8),int(r[2]*.2))
    sh('shell','input','swipe',str(x1),str(y),str(x2),str(y),'350'); time.sleep(1.6); return fila(t) is None or c.js('[...document.querySelectorAll("details .desl")].some(x=>x.innerText.includes("%s"))'%t)
c.js('window.__ev=[];for(const k of ["pointerdown","pointermove","pointerup","pointercancel"])document.addEventListener(k,e=>__ev.push([k.slice(7),Math.round(e.clientX),Math.round(e.clientY),e.target.className?.baseVal??e.target.className]),true);1')
print('  filas',[fila(x) for x in ('uno','dos','tres')])
T('deslizar con el dedo guarda',desliza('HSE tres',True),f'off={off}')
print('  eventos',json.dumps(c.js('__ev.slice(0,4).concat(__ev.slice(-3))')))
T('deslizar con el dedo descarta',desliza('HSE dos',False))
sh('shell','input','swipe','500','1500','500','700','300'); time.sleep(1); T('subir la lista no guarda ni abre nada',fila('HSE uno') is not None and c.js('!document.querySelector("#hoja.on")'))

# compartir desde otra app
tx='Jefe\\ HSE\\ para\\ Lote\\ 95\\ https://www.linkedin.com/jobs/view/999'
sh('shell','am','start','-a','android.intent.action.SEND','-t','text/plain','--es','android.intent.extra.TEXT',tx,'-n',f'{P}/.MainActivity'); T('compartir con la app abierta',c.espera('document.querySelector("#a-url")?.value')=='https://www.linkedin.com/jobs/view/999',c.js('document.querySelector("#a-texto")?.value'))
sh('shell','am','force-stop',P); time.sleep(2); sh('shell','am','start','-W','-a','android.intent.action.SEND','-t','text/plain','--es','android.intent.extra.TEXT',tx,'-n',f'{P}/.MainActivity'); c=CDP()
T('compartir con la app cerrada',c.espera('document.querySelector("#a-titulo")?.value')=='Jefe HSE para Lote 95',c.js('document.querySelector("#a-titulo")?.value'))
sh('shell','am','force-stop',P); time.sleep(2); c=abrir(); time.sleep(2); T('al abrir normal no repite lo compartido',c.js('!document.querySelector("#a-url")'))
c=CDP(); c.js('location.reload()'); time.sleep(3); c=simulada(); c.espera('document.querySelector(".mejor h3")'); c.js('document.querySelector(".mejor h3").click()'); time.sleep(1); 
try: c.js('document.querySelector("[data-a=abrir]").click()')
except Exception as e: print('  nota: se cortó la depuración al salir',type(e).__name__)
time.sleep(4)
res=sh('shell','dumpsys','activity','activities'); T('el aviso abre en el navegador, fuera de la app',P not in re.findall(r'ResumedActivity: .*',res)[0],re.findall(r'ResumedActivity: .*',res)[:1])
T('la app sigue viva',bool(sh('shell','pidof',P).strip())); print(sh('logcat','-d','-s','AndroidRuntime:E')[-900:])
print(f'RESULTADO {ok} bien, {len(mal)} mal: {mal}')
