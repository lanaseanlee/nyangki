"""src/ → dist/offline.html (파일 하나), dist/pwa/ (웹 주소에 올리면 폰에 설치되는 앱)"""
import base64,shutil,hashlib
from pathlib import Path
R=Path(__file__).parent;S=R/'src';D=R/'dist';P=D/'pwa'
P.mkdir(parents=True,exist_ok=True)
t=lambda n:(S/n).read_text('utf8')
u=lambda n,m:f'data:{m};base64,'+base64.b64encode((S/n).read_bytes()).decode()
js=lambda n:t(n).replace('</script','<\\/script').replace('<!--','<\\!--')
h=t('index.html')
o=h.replace('<link rel="stylesheet" href="style.css">','<style>'+t('style.css').replace('url(jua.woff2)','url('+u('jua.woff2','font/woff2')+')')+'</style>')
o=o.replace('icon-192.png',u('icon-192.png','image/png'))
for n in('cmaps.js','extract.js','app.js'):
    code=js(n)
    if n=='app.js': code='const CAT="'+u('cat.webp','image/webp')+'";\n'+code.replace('src="cat.webp"','src="${CAT}"')
    if n=='cmaps.js': code+='</script><script type="text/plain" id="pdf-main">'+js('pdf.min.js')+'</script><script type="text/plain" id="pdf-worker">'+js('pdf.worker.min.js')
    o=o.replace(f'<script src="{n}"></script>','<script>'+code+'</script>')
(D/'offline.html').write_text(o,'utf8')
fs=[f.name for f in S.iterdir()]+[f.name for f in (R/'src-pwa').iterdir()]
src=lambda n:(S/n if (S/n).exists() else R/'src-pwa'/n)
for f in fs: shutil.copy(src(f),P/f)
(P/'app.js').write_text(t('app.js').replace('https://claude.ai/artifact/YOUR-ARTIFACT',''),'utf8')
(P/'index.html').write_text(h.replace('이 미리보기에서는 냥키가 열리지 않아요','냥키를 열려면 자바스크립트가 필요해요').replace('파일을 컴퓨터의 Chrome이나 Edge로 열거나, 온라인 냥키(claude.ai/artifact/YOUR-ARTIFACT)를 쓰세요.','브라우저 설정에서 자바스크립트를 켠 뒤 새로고침해 주세요.').replace('<!--HEAD-->','<link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><meta name="apple-mobile-web-app-title" content="냥키"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta property="og:title" content="냥키 암기장"><meta property="og:description" content="자료를 넣으면 문제를 내 주는 고양이 암기장">').replace('<script src="cmaps.js">','<script src="config.js"></script>\n<script src="cmaps.js">'),'utf8')
(P/'manifest.webmanifest').write_text('{"name":"냥키 암기장","short_name":"냥키","lang":"ko","start_url":"./","scope":"./","display":"standalone","background_color":"#c4ebfc","theme_color":"#c4ebfc","icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png","purpose":"any"},{"src":"icon-mask.png","sizes":"512x512","type":"image/png","purpose":"maskable"}],"description":"자료를 넣으면 문제를 내 주는 고양이 암기장","categories":["education"],"screenshots":[{"src":"shot-1.png","sizes":"780x1688","type":"image/png","form_factor":"narrow","label":"오늘 볼 카드"},{"src":"shot-2.png","sizes":"780x1688","type":"image/png","form_factor":"narrow","label":"보기마다 붙는 해설"},{"src":"shot-3.png","sizes":"780x1688","type":"image/png","form_factor":"narrow","label":"날짜별 공부 기록"}]}','utf8')
v=hashlib.sha1(b''.join(src(f).read_bytes() for f in sorted(fs))).hexdigest()[:8]
(P/'sw.js').write_text(f"""const C='nyangki-{v}',F={['./','manifest.webmanifest']+sorted(f for f in fs if f!='index.html' and not f.startswith('shot'))};
addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{{cache:'reload'}})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('nyangki-')&&x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{{if(e.request.method==='GET'&&new URL(e.request.url).origin===location.origin)e.respondWith(caches.match(e.request,{{ignoreSearch:true}}).then(r=>r||fetch(e.request)))}});
""")
print((D/'offline.html').stat().st_size)
