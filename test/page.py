"""Drives the real page in headless Chrome with its clock in our hands: no draw loop runs, only the frames we ask for are drawn.
CDN requests are answered from node_modules, so the page itself is tested unchanged."""
import json, os, re, sys, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TYPES = {'.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.woff2': 'font/woff2'}
FONT = '/tmp/fonts/node_modules/@fontsource'

def css():
    out = []
    for fam, slug, ws in (('Barlow Condensed', 'barlow-condensed', (600, 700, 800)), ('Barlow', 'barlow', (500, 600))):
        for w in ws: out.append("@font-face{font-family:'%s';font-weight:%d;src:url(https://fonts.gstatic.com/%s-latin-%d-normal.woff2) format('woff2')}" % (fam, w, slug, w))
    return '\n'.join(out)

def route(r):
    u = r.request.url.split('?')[0]
    if u.startswith('http://game.test/'): f = os.path.join(ROOT, u[len('http://game.test/'):] or 'index.html')
    elif '/npm/' in u: f = os.path.join(ROOT, 'node_modules', re.sub(r'@[\d.]+/', '/', u.split('/npm/')[1], count=1))
    elif 'fonts.googleapis.com' in u: return r.fulfill(status=200, content_type='text/css', body=css(), headers={'access-control-allow-origin': '*'})
    elif 'fonts.gstatic.com' in u:
        n = u.split('/')[-1]; f = os.path.join(FONT, n.split('-latin')[0], 'files', n)
    else: return r.abort()
    if not os.path.isfile(f): return r.fulfill(status=404, body='')
    r.fulfill(status=200, content_type=TYPES.get(os.path.splitext(f)[1], 'application/octet-stream'), body=open(f, 'rb').read(), headers={'access-control-allow-origin': '*'})

INIT = """
window.__raf=[]; window.__t=performance.now(); window.requestAnimationFrame=f=>(window.__raf.push(f),window.__raf.length); window.cancelAnimationFrame=()=>{};
window.__adv=(sec,draw,fps=60)=>{const g=window.yard,r=g.view.renderer; if(!r.__real){r.__real=r.render.bind(r);} const n=Math.max(1,Math.round(sec*fps)); r.render=()=>{};
  const t0=performance.now(); for(let i=0;i<n;i++){ window.__t+=1000/fps; if(draw&&i===n-1) r.render=r.__real; const q=window.__raf; window.__raf=[]; for(const f of q) f(window.__t); } r.render=()=>{}; return performance.now()-t0; };
"""
class Page:
    def __init__(self, w=1280, h=720, scale=1, touch=False):
        self.pw = sync_playwright().start()
        self.br = self.pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox'])
        self.cx = self.br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=scale, has_touch=touch, is_mobile=touch)
        self.p = self.cx.new_page(); self.log = []
        self.p.on('console', lambda m: self.log.append(m.type + ': ' + m.text)); self.p.on('pageerror', lambda e: self.log.append('PAGEERROR ' + str(e)))
        self.p.route('**/*', route); self.p.add_init_script(INIT)
    def open(self, url='http://game.test/index.html'):
        t = time.time(); self.p.goto(url)
        for _ in range(400):
            if self.p.evaluate('!!window.yard') or any('ERROR' in l for l in self.log): break
            self.p.wait_for_timeout(100)
        print('ready in %.1fs' % (time.time() - t)); return self
    def adv(self, sec, draw=False, fps=60): return self.p.evaluate('([s,d,f])=>window.__adv(s,d,f)', [sec, draw, fps])
    def shot(self, file): self.p.screenshot(path=file)
    def js(self, code): return self.p.evaluate(code)
    def close(self):
        for l in self.log: print('  log', l[:400])
        self.br.close(); self.pw.stop()
