# Checks the built site before a deploy: internal links, JSON-LD, titles/descriptions, one h1, hreflang pairs. Usage: python3 pipeline/quality/dist-check.py
import os, re, json, glob, html, collections, sys
D='dist'; red={}
for l in open('public/_redirects'):
    p=l.split()
    if len(p)>=2 and not l.startswith('#'): red[p[0]]=p[1]
gone=set(json.load(open('worker/gone.json')))
def ok(u):
    u=u.split('#')[0].split('?')[0]
    if u in ('','/'): return True
    f=D+u
    return os.path.isfile(f) or os.path.isfile(f+'.html') or os.path.isfile(f+'/index.html')
err=[]; T=collections.defaultdict(list); H={}
for f in glob.glob(D+'/**/*.html',recursive=True):
    t=open(f).read(); p=f[len(D):].replace('/index.html','/').replace('.html','')
    noi='noindex' in (re.search(r'name="robots" content="([^"]*)',t) or ['',''])[1]
    for u in set(re.findall(r'href="(/[^"]*)"',t)):
        if u.startswith('//'): continue
        b=html.unescape(u).split('#')[0].split('?')[0]
        if b in gone: err.append((p,'link to 410',b))
        elif not ok(b): err.append((p,'redirect link' if b in red else 'BROKEN',b))
        m=re.search(r'#(.+)$',u)
    for j in re.findall(r'<script type="application/ld\+json"[^>]*>([\s\S]*?)</script>',t):
        try: json.loads(j)
        except Exception as e: err.append((p,'JSON-LD',str(e)))
    if noi or p=='/404': continue
    ti=html.unescape((re.search(r'<title>([^<]*)',t) or ['',''])[1]); de=html.unescape((re.search(r'name="description" content="([^"]*)',t) or ['',''])[1])
    T[ti].append(p)
    if len(ti)>65: err.append((p,'title %d'%len(ti),ti))
    if not 70<=len(de)<=165: err.append((p,'desc %d'%len(de),de[:80]))
    if len(re.findall(r'<h1[ >]',t))!=1: err.append((p,'h1',''))
    H[p]={a:b for a,b in re.findall(r'hreflang="([^"]+)" href="https://npcwire\.com([^"]*)"',t)}
for ti,ps in T.items():
    if len(ps)>1: err.append((ps[0],'dup title',str(ps)))
for p,h in H.items():
    for l,u in h.items():
        if l!='x-default' and (u or '/') in H and p.rstrip('/') not in [x.rstrip('/') for x in H[u or '/'].values()]: err.append((p,'hreflang no return',u))
# Every address we ever announced must still answer: page, redirect or 410. A page that silently disappears would be a 404.
if os.path.isfile('pipeline/state/indexnow.json'):
    moved=set(re.findall(r'"(/[^"]+)": "/',open('worker/index.js').read())); tag=re.compile(r'^/(?:(?:es|de|pt-br|tr)/)?tags(?:/|$)')
    lost=[p for u in json.load(open('pipeline/state/indexnow.json')) for p in [u.replace('https://npcwire.com','') or '/'] if not (p in gone or p in red or p in moved or tag.match(p) or ok(p))]
    for p in lost: err.append((p,'VANISHED','add it to worker/gone.json (410), public/_redirects or MOVED in worker/index.js'))
for e in sorted(err,key=lambda e:e[1]): print(e)
print(len(H),'indexable pages,',len(err),'issues')
# Gate for `npm run deploy`: length warnings pass, real faults stop the deploy (stderr so the phone review shows why).
hard=[e for e in err if not re.match(r'(title|desc) \d',e[1])]
if hard: sys.exit('dist-check: %d faults, deploy stopped. First: %s'%(len(hard),hard[0]))
