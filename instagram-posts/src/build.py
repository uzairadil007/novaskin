#!/usr/bin/env python3
"""Generates the 10 Nova Skin Instagram posts (1080x1350) as separate HTML files, then renders each to PNG."""
import os, asyncio
from PIL import Image
HERE=os.path.dirname(os.path.abspath(__file__)); OUT=os.path.dirname(HERE)
def size(k): return Image.open(f'{HERE}/assets/{k}.webp').size

CSS='''
@font-face{font-family:"Nova Serif";src:url(assets/serif.woff2) format("woff2");font-weight:300 400;font-style:normal}
@font-face{font-family:"Nova Serif";src:url(assets/serif-italic.woff2) format("woff2");font-weight:300;font-style:italic}
@font-face{font-family:"Nova Sans";src:url(assets/sans.woff2) format("woff2");font-weight:400 600}
:root{--ivory:#F6F1E7;--porcelain:#FCFAF5;--stone:#E9E2D5;--stone-deep:#DFD7C7;--green:#1E3A2F;--ink:#1D1A15;--ink-soft:#544C42;--gold:#B08A3E;--gold-light:#D8BC78;--bronze:#765A18;--line:#DDD4C3;--on-green:#F3EEE2;--on-green-mute:#BFCBC1;
--serif:"Nova Serif",Georgia,serif;--sans:"Nova Sans",system-ui,sans-serif}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1080px;height:1350px;overflow:hidden}
body{background:var(--ivory);color:var(--ink);font:400 26px/1.5 var(--sans);-webkit-font-smoothing:antialiased}
.post{position:relative;width:1080px;height:1350px;overflow:hidden;background:var(--ivory)}
.label{font:500 21px/1.2 var(--sans);letter-spacing:.17em;text-transform:uppercase;color:var(--bronze)}
.dark .label{color:var(--gold-light)}
.logo{position:absolute;top:64px;left:72px;width:150px}
.num{position:absolute;top:76px;right:72px}
h1,h2{font-family:var(--serif);font-weight:300;letter-spacing:-.02em}
em{font-style:italic}
.price{font:400 52px/1 var(--serif);letter-spacing:-.015em}
.price s{font:400 28px/1 var(--sans);color:#6B6257;margin-right:16px;text-decoration-thickness:1px}
.foot{position:absolute;left:72px;right:72px;bottom:60px;display:flex;justify-content:space-between;align-items:center;font:400 22px/1 var(--sans);letter-spacing:.04em;color:var(--ink-soft)}
.dark .foot{color:var(--on-green-mute)}
.foot b{font-weight:500;color:var(--ink);letter-spacing:.02em}.dark .foot b{color:var(--on-green)}
.rule{position:absolute;left:72px;right:72px;height:1px;background:var(--line)}
.dark .rule{background:rgba(216,188,120,.35)}
.pack{position:absolute;display:block}
'''
def page(title,body,dark=False):
    return f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title}</title><style>{CSS}</style></head><body><div class="post{" dark" if dark else ""}">{body}</div></body></html>'
def rs(n): return f'Rs {n:,}'
LOGO='<img class="logo" src="assets/logo.webp" alt="Nova Skin">'

P={ # id: name, step, size, price, line
 'p1':('Brightening<br>Face Wash','Cleanse','100 ml',1200,'Glutathione, niacinamide and aloe vera for brighter-looking skin.'),
 'p6':('Acne Removal<br>Face Wash','Cleanse','100 ml',1200,'Salicylic acid helps keep pores clear. For oily, blemish-prone skin.'),
 'p5':('Vitamin-C<br>Whitening Serum','Treat','30 ml',2500,'Vitamin C, alpha arbutin and hyaluronic acid to help dull skin look brighter and more even.'),
 'p2':('Anti-Acne<br>Serum','Treat','30 ml',2800,'Salicylic and azelaic acid in a lightweight serum for oily, blemish-prone skin.'),
 'p8':('Whitening<br>Cream','Moisturise','50 g',2500,'Kojic acid, vitamin C and glutathione for a more even-looking tone.'),
 'p7':('Sun Block<br>SPF 60','Protect','50 g',1000,'Broad-spectrum SPF 60 with zinc. Light, non-greasy and paraben-free.'),
}
def img(k,h=None,w=None,style=''):
    iw,ih=size(k)
    if h: w=round(iw*h/ih)
    else: h=round(ih*w/iw)
    return f'<img class="pack" src="assets/{k}.webp" style="width:{w}px;height:{h}px;{style}" alt="">'
def cta(extra='Cash on delivery'): return f'<div class="foot"><span><b>novaskinofficial.com</b></span><span>{extra}</span></div>'

# ---- Layout A: stone stage, caption beneath
def prod_stage(i,pid,h,tag=None):
    n,step,sz,pr,line=P[pid]; iw,ih=size(pid); w=round(iw*h/ih)
    top=840-h+14
    body=f'''<div style="position:absolute;inset:0 0 auto 0;height:860px;background:var(--stone)"></div>
<div style="position:absolute;left:0;right:0;top:600px;height:260px;background:var(--stone-deep)"></div>
{LOGO}<div class="label num">No. {i:02d}</div>
{img(pid,h=h,style=f'left:{(1080-w)//2}px;top:{top}px')}
{f'<div class="label" style="position:absolute;left:72px;top:880px;color:var(--bronze)">{tag}</div>' if tag else ''}
<div class="label" style="position:absolute;left:72px;top:{920 if tag else 898}px">{step} &nbsp;·&nbsp; {sz}</div>
<h1 style="position:absolute;left:72px;top:{958 if tag else 936}px;font-size:64px;line-height:1">{n.replace("<br>"," ")}</h1>
<p style="position:absolute;left:72px;top:{1062 if tag else 1042}px;width:600px;font-size:24px;line-height:1.5;color:var(--ink-soft)">{line}</p>
<div class="price" style="position:absolute;right:72px;top:{1000 if tag else 980}px;text-align:right">{rs(pr)}</div>
<div class="rule" style="top:1236px"></div>{cta()}'''
    return page(n.replace('<br>',' '),body)

# ---- Layout B: ivory, arch
def prod_arch(i,pid,h,head):
    n,step,sz,pr,line=P[pid]; iw,ih=size(pid); w=round(iw*h/ih)
    body=f'''{LOGO}<div class="label num">No. {i:02d}</div>
<div style="position:absolute;left:380px;top:230px;width:628px;height:790px;background:var(--stone);border-radius:314px 314px 0 0"></div>
<div style="position:absolute;left:380px;top:820px;width:628px;height:200px;background:var(--stone-deep)"></div>
<h2 style="position:absolute;left:72px;top:270px;width:330px;font-size:84px;line-height:.98">{head}</h2>
{img(pid,h=h,style=f'left:{380+(628-w)//2}px;top:{1030-h+10}px')}
<div class="label" style="position:absolute;left:72px;top:1070px">{step} &nbsp;·&nbsp; {sz}</div>
<h1 style="position:absolute;left:72px;top:1110px;font-size:50px;line-height:1.05">{n.replace('<br>',' ')}</h1>
<div class="price" style="position:absolute;right:72px;top:1114px;text-align:right">{rs(pr)}</div>
<p style="position:absolute;left:72px;top:1182px;width:760px;font-size:22px;line-height:1.45;color:var(--ink-soft)">{line}</p>
{cta()}'''
    return page(n.replace('<br>',' '),body)

# ---- Layout C: evergreen
def prod_green(i,pid,h,head,tag=None):
    n,step,sz,pr,line=P[pid]; iw,ih=size(pid); w=round(iw*h/ih)
    body=f'''{LOGO.replace('class="logo"','class="logo" style="filter:brightness(1.35) saturate(.9)"')}<div class="label num">No. {i:02d}</div>
<div style="position:absolute;left:72px;right:72px;top:210px;height:620px;background:var(--stone)"></div>
<div style="position:absolute;left:72px;right:72px;top:600px;height:230px;background:var(--stone-deep)"></div>
<div style="position:absolute;left:96px;right:96px;top:234px;height:572px;border:1px solid rgba(176,138,62,.55)"></div>
{img(pid,h=h,style=f'left:{(1080-w)//2}px;top:{820-h+12}px')}
{f'<div class="label" style="position:absolute;left:72px;top:862px;color:var(--gold-light)">{tag}</div>' if tag else ''}
<h2 style="position:absolute;left:72px;top:{896 if tag else 890}px;font-size:76px;line-height:1;color:var(--on-green)">{head}</h2>
<div class="label" style="position:absolute;right:72px;top:{868 if tag else 900}px;text-align:right">{step} &nbsp;·&nbsp; {sz}</div>
<div class="price" style="position:absolute;right:72px;top:{920 if tag else 956}px;color:var(--on-green);text-align:right">{rs(pr)}</div>
<p style="position:absolute;left:72px;top:1090px;width:700px;font-size:24px;line-height:1.5;color:var(--on-green-mute)">{line}</p>
<div class="rule" style="top:1236px"></div>{cta()}'''
    return page(n.replace('<br>',' '),body.replace('class="post"','class="post"'),dark=True).replace('background:var(--ivory)}\n.post','background:var(--green)}\n.post') if False else page(n.replace('<br>',' '),'<style>.post{background:var(--green)!important}</style>'+body,dark=True)

# ---- Bundles
def bundle(i,name,items,price,blurb,heights,overlap=-30,widthmode=None):
    total=sum(P[k][3] for k in items); save=total-price
    imgs=''
    ws=[]
    for k,h in zip(items,heights):
        iw,ih=size(k); ws.append((k,h,round(iw*h/ih)))
    span=sum(w for _,_,w in ws)+overlap*(len(ws)-1)
    x=(1080-span)//2
    floor=830
    for k,h,w in ws:
        imgs+=img(k,h=h,style=f'left:{x}px;top:{floor-h+12}px'); x+=w+overlap
    steps=' &nbsp;+&nbsp; '.join(P[k][1] for k in items)
    names=' · '.join(P[k][0].replace('<br>',' ') for k in items)
    body=f'''<div style="position:absolute;inset:0 0 auto 0;height:860px;background:var(--stone)"></div>
<div style="position:absolute;left:0;right:0;top:600px;height:260px;background:var(--stone-deep)"></div>
{LOGO}<div class="label num">No. {i:02d}</div>
{imgs}
<div class="label" style="position:absolute;left:72px;top:898px">{steps}</div>
<h1 style="position:absolute;left:72px;top:936px;font-size:64px;line-height:1.02;width:640px">{name.replace(' Bundle','<br><em>Bundle</em>')}</h1>
<p style="position:absolute;left:72px;top:1090px;width:600px;font-size:24px;line-height:1.5;color:var(--ink-soft)">{blurb}</p>
<div style="position:absolute;right:72px;top:944px;text-align:right"><div class="price"><s>{rs(total)}</s>{rs(price)}</div>
<div class="label" style="margin-top:20px">Save {rs(save)}</div></div>
<div class="rule" style="top:1236px"></div>{cta('Cash on delivery')}'''
    return page(name,body)

def brand():
    body=f'''<style>.post{{background:var(--green)!important}}</style>
<img class="logo" src="assets/logo.webp" style="filter:brightness(1.35) saturate(.9)" alt="Nova Skin"><div class="label num">Islamabad</div>
<div class="label" style="position:absolute;left:72px;top:330px">Six everyday formulas</div>
<h1 style="position:absolute;left:72px;top:380px;font-size:200px;line-height:.9;letter-spacing:-.03em;color:var(--on-green)">Skin,<br><em>unhurried.</em></h1>
<div style="position:absolute;left:72px;right:72px;top:860px;height:1px;background:rgba(216,188,120,.4)"></div>
<div style="position:absolute;left:72px;right:72px;top:900px;display:grid;grid-template-columns:repeat(3,1fr);gap:0 24px;font:400 25px/1.35 var(--serif);color:var(--on-green)">
<div>Brightening<br>Face Wash</div><div>Acne Removal<br>Face Wash</div><div>Vitamin-C<br>Whitening Serum</div>
<div style="margin-top:28px">Anti-Acne<br>Serum</div><div style="margin-top:28px">Whitening<br>Cream</div><div style="margin-top:28px">Sun Block<br>SPF 60</div></div>
<div class="rule" style="top:1236px"></div>
<div class="foot"><span><b>novaskinofficial.com</b></span><span>Cash on delivery &nbsp;·&nbsp; Free delivery over Rs 3,000</span></div>'''
    return page('Nova Skin — Skin, unhurried.',body,dark=True)

POSTS=[
 ('01-brightening-face-wash',prod_stage(1,'p1',640)),
 ('02-acne-removal-face-wash',prod_arch(2,'p6',600,'Clear,<br><em>calmly.</em>')),
 ('03-vitamin-c-whitening-serum',prod_green(3,'p5',500,'Brighter, <em>gently.</em>')),
 ('04-anti-acne-serum',prod_stage(4,'p2',560)),
 ('05-whitening-cream',prod_arch(5,'p8',380,'Even,<br><em>and soft.</em>')),
 ('06-sun-block-spf-60',prod_green(6,'p7',530,'The last step,<br><em>every morning.</em>','Bestseller')),
 ('07-brightening-ritual-bundle',bundle(7,'Brightening Ritual Bundle',['p1','p5','p7'],4000,'Cleanse, brighten, protect. The everyday trio for dull or uneven-looking skin.',[400,400,400],-8)),
 ('08-clear-skin-bundle',bundle(8,'Clear Skin Bundle',['p6','p2','p7'],4250,'Cleanse, treat, protect. A simple routine for oily, breakout-prone skin.',[400,400,400],-8)),
 ('09-glow-and-whiten-bundle',bundle(9,'Glow & Whiten Bundle',['p1','p5','p8'],5300,'Cleanse, brighten, moisturise. For skin that wants more glow and comfort.',[380,380,235],-20)),
 ('10-skin-unhurried',brand()),
]

for name,html in POSTS:
    open(f'{HERE}/{name}.html','w').write(html); print(name)
