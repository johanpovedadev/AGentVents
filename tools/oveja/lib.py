"""Base para dibujar reels 2D con capas en skia: colores, curvas, cámara, tarjetas de números y subtítulos por palabra.

El guion (frases con sus segundos) vive en guion.py; cada historia trae el suyo. Aquí se calculan los tiempos de cada palabra.
"""
import math, os, random, re
import skia
from guion import FRASES,DUR,FINAL
AQUI=os.path.dirname(os.path.abspath(__file__))
FUENTES={'poppins-800':'Poppins-ExtraBold.ttf','poppins-600':'Poppins-SemiBold.ttf'}
W,H,FPS=1080,1920,30
OUT=0xFF40200E
def C(h,a=1.0):
    if isinstance(h,tuple): h=(h[0]<<16)|(h[1]<<8)|h[2]
    return ((int(max(0,min(1,a))*255)&255)<<24)|(h&0xFFFFFF)
def cl(x,a=0.,b=1.): return max(a,min(b,x))
def pr(t,a,b): return cl((t-a)/(b-a)) if b!=a else float(t>=a)
def lerp(a,b,p): return a+(b-a)*p
def io(p): return p*p*(3-2*p)
def eo(p): return 1-(1-p)**3
def ei(p): return p**3
def eio(p): return 4*p**3 if p<.5 else 1-(-2*p+2)**3/2
def back(p,s=1.9): 
    p=cl(p); return 1+(s+1)*(p-1)**3+s*(p-1)**2
def spring(t,f=2.6,d=6.0):
    return 0. if t<=0 else 1-math.exp(-d*t)*math.cos(2*math.pi*f*t)
def shake(t,amp,seed=0):
    return amp*math.sin(t*71+seed)*math.cos(t*47+seed*2), amp*math.sin(t*63+seed*3+1)*math.cos(t*53+seed)
_f={}
def tf(n): 
    if n not in _f: _f[n]=skia.Typeface.MakeFromFile(os.path.join(AQUI,FUENTES[n]))
    return _f[n]
def font(size,n='poppins-800'):
    f=skia.Font(tf(n),size); f.setEdging(skia.Font.Edging.kAntiAlias); f.setSubpixel(True); return f
def P(color=None,shader=None,stroke=None,blur=0,mode=None,alpha=None,cap=True):
    p=skia.Paint(AntiAlias=True)
    if color is not None: p.setColor(color)
    if shader is not None: p.setShader(shader)
    if stroke: 
        p.setStyle(skia.Paint.kStroke_Style); p.setStrokeWidth(stroke); p.setStrokeJoin(skia.Paint.kRound_Join)
        if cap: p.setStrokeCap(skia.Paint.kRound_Cap)
    if blur: p.setMaskFilter(skia.MaskFilter.MakeBlur(skia.kNormal_BlurStyle,blur))
    if mode is not None: p.setBlendMode(mode)
    if alpha is not None: p.setAlphaf(cl(alpha))
    return p
def lin(x0,y0,x1,y1,cols,pos=None):
    return skia.GradientShader.MakeLinear([skia.Point(x0,y0),skia.Point(x1,y1)],cols,pos)
def rad(x,y,r,cols,pos=None): return skia.GradientShader.MakeRadial(skia.Point(x,y),max(r,.1),cols,pos)
def rr(x0,y0,x1,y1,r):
    p=skia.Path(); p.addRRect(skia.RRect.MakeRectXY(skia.Rect.MakeLTRB(x0,y0,x1,y1),r,r)); return p
def el(cx,cy,rx,ry):
    p=skia.Path(); p.addOval(skia.Rect.MakeLTRB(cx-rx,cy-ry,cx+rx,cy+ry)); return p
def poly(pts,close=True):
    p=skia.Path(); p.moveTo(*pts[0]); [p.lineTo(*q) for q in pts[1:]]
    if close: p.close()
    return p
def smooth(pts,close=False):
    """Catmull-Rom"""
    p=skia.Path(); n=len(pts); p.moveTo(*pts[0])
    g=(lambda i:pts[i%n]) if close else (lambda i:pts[max(0,min(n-1,i))])
    for i in range(n if close else n-1):
        a,b,c,d=g(i-1),g(i),g(i+1),g(i+2)
        p.cubicTo(b[0]+(c[0]-a[0])/6,b[1]+(c[1]-a[1])/6,c[0]-(d[0]-b[0])/6,c[1]-(d[1]-b[1])/6,c[0],c[1])
    if close: p.close()
    return p
def sh(c,path,fill,w=7,out=OUT,shadow=None):
    """figura con relleno, borde y sombra. fill: color int o shader"""
    if shadow:
        c.save(); c.translate(shadow[0],shadow[1]); c.drawPath(path,P(C(0x140A1E,shadow[3] if len(shadow)>3 else .35),blur=shadow[2])); c.restore()
    if w: c.drawPath(path,P(out,stroke=w*2))
    c.drawPath(path,P(fill) if isinstance(fill,int) else P(0xFFFFFFFF,shader=fill))
def shine(c,path,x,y,r,a=.35,col=0xFFFFFF):
    c.save(); c.clipPath(path,doAntiAlias=True); c.drawCircle(x,y,r,P(0xFFFFFFFF,shader=rad(x,y,r,[C(col,a),C(col,0)]))); c.restore()
def glow(c,x,y,r,col,a=.6):
    c.drawCircle(x,y,r,P(0xFFFFFFFF,shader=rad(x,y,r,[C(col,a),C(col,a*.35),C(col,0)],[0,.45,1]),mode=skia.BlendMode.kScreen))
def text(c,s,x,y,size,col=0xFFFFFFFF,n='poppins-800',al='c',shadow=0,stroke=0,scol=0xFF1A1020,shader=None):
    f=font(size,n); w=f.measureText(s); x0=x-w/2 if al=='c' else (x-w if al=='r' else x)
    if shadow: c.drawString(s,x0,y+shadow*.5,f,P(C(0x0A0614,.75),blur=shadow))
    if stroke: c.drawString(s,x0,y,f,P(scol,stroke=stroke))
    c.drawString(s,x0,y,f,P(col) if shader is None else P(0xFFFFFFFF,shader=shader)); return w
class cam:
    """cámara: centra (x,y) con zoom y giro"""
    def __init__(s,c,x,y,z=1,rot=0,at=(W/2,H/2)): s.c,s.a=c,(x,y,z,rot,at)
    def __enter__(s):
        x,y,z,r,at=s.a; s.c.save(); s.c.translate(*at); s.c.rotate(r); s.c.scale(z,z); s.c.translate(-x,-y)
    def __exit__(s,*a): s.c.restore()
class tr:
    def __init__(s,c,x=0,y=0,sx=1,sy=None,rot=0): s.c,s.a=c,(x,y,sx,sx if sy is None else sy,rot)
    def __enter__(s):
        x,y,sx,sy,r=s.a; s.c.save(); s.c.translate(x,y); s.c.rotate(r); s.c.scale(sx or 1e-4,sy or 1e-4)
    def __exit__(s,*a): s.c.restore()
class capa:
    def __init__(s,c,alpha=1,blur=(0,0)): s.c,s.al,s.b=c,alpha,blur
    def __enter__(s):
        p=skia.Paint(); p.setAlphaf(cl(s.al))
        if s.b[0]>.4 or s.b[1]>.4: p.setImageFilter(skia.ImageFilters.Blur(max(s.b[0],.01),max(s.b[1],.01)))
        s.c.saveLayer(None,p)
    def __exit__(s,*a): s.c.restore()
_im={}
def img(path):
    if path not in _im: _im[path]=skia.Image.open(path).withDefaultMipmaps()
    return _im[path]
SMP=skia.SamplingOptions(skia.FilterMode.kLinear,skia.MipmapMode.kLinear)
def dimg(c,im,x0,y0,x1,y1,alpha=1):
    p=skia.Paint(AntiAlias=True); p.setAlphaf(cl(alpha)); c.drawImageRect(im,skia.Rect.MakeLTRB(x0,y0,x1,y1),SMP,p)
_bg={}
def cache(nombre,w,h,f,esc=1.0,blur=0):
    if nombre not in _bg:
        s=skia.Surface(int(w*esc),int(h*esc))
        with s as c:
            c.scale(esc,esc)
            if blur:
                with capa(c,1,(blur,blur)): f(c)
            else: f(c)
        _bg[nombre]=s.makeImageSnapshot().withDefaultMipmaps()
    return _bg[nombre]
def insignia(c,s,x,y,size,col1,col2,esc=1,rot=0,gl=None,pad=.32):
    """número gigante en tarjeta oscura con brillo de color"""
    if esc<=.01: return
    f=font(size); w=f.measureText(s); px,py=size*pad,size*.16
    if gl: glow(c,x,y,(w/2+size)*esc*1.1,gl,.55)
    with tr(c,x,y,esc,rot=rot):
        b=rr(-w/2-px,-size*.5-py,w/2+px,size*.5+py,size*.3)
        sh(c,b,lin(0,-size*.6,0,size*.6,[C(0x33264A),C(0x150E24)]),w=0,shadow=(0,size*.08,size*.09,.55))
        c.drawPath(b,P(0xFFFFFFFF,shader=lin(0,-size*.6,0,size*.6,[C(col1),C(col2)]),stroke=max(3,size*.028)))
        text(c,s,0,size*.355,size,shader=lin(0,-size*.35,0,size*.4,[C(col1),C(col2)]))

# ---------- frases y subtítulos ----------
def voz(s): return re.sub(r'\s+',' ',s.replace('*','').replace('-',' ').replace('|',' ')).strip()
def sil(w): 
    w=w.lower().replace('whatsapp','guasap'); n=len(re.findall(r'[aeiouáéíóúü]+',re.sub(r'(?<=[qg])u(?=[eiéí])','',w))); return max(1,n)
def _plan():
    out=[]
    for a,b,s in FRASES:
        chunks=[k.split() for k in s.split('|')]; 
        # peso por sílabas + pausas
        W_=[]; 
        for ci,k in enumerate(chunks):
            for w in k:
                pes=sil(w.replace('-',' '))+(1.0 if w.strip('*')[-1] in ',:…?' else 0); W_.append((ci,w,pes))
        tot=sum(x[2] for x in W_); T=a+.05; esc=(b-a-.25)/tot; res={}
        for ci,w,pes in W_:
            res.setdefault(ci,[]).append((w,T)); T+=pes*esc
        L=[res[i] for i in sorted(res)]
        for i,l in enumerate(L):
            fin=L[i+1][0][1]-.02 if i+1<len(L) else b+.12
            ws=[]; hi=False
            for w,tt in l:
                key=w.startswith('*') or hi
                hi=key and not w.endswith('*')
                ws.append((w.replace('*','').replace('-',' '),tt,key))
            out.append((l[0][1]-.04,fin,ws))
    return out
CHUNKS=_plan()
_a,_b,_w=CHUNKS[0]; CHUNKS[0]=(0,_b,[(_w[0][0],-1,_w[0][2])]+_w[1:])
CHUNKS.append((FINAL[0],DUR+1,FINAL[1]))
def cuando(palabra,n=0):
    """segundo en que se dice una palabra"""
    k=0
    for _,_,ws in CHUNKS:
        for w,t,_ in ws:
            if palabra.lower() in w.lower():
                if k==n: return t
                k+=1
    raise KeyError(palabra)
ANCHO_SUB=930; SUB_MIN=58
def tam_una_linea(ws,size):
    """ADR-053: el subtítulo va en UNA línea; si no cabe, la letra baja hasta SUB_MIN antes de partir la frase."""
    while size>SUB_MIN:
        f=font(size); tw=sum(f.measureText(w[0])+(size*.44 if w[2] else 0) for w in ws)+size*.27*(len(ws)-1)
        if tw<=ANCHO_SUB: break
        size-=2
    return size
def subtitulo(c,t,y=350,size=76):
    for a,b,ws in CHUNKS:
        if not(a<=t<b): continue
        size=tam_una_linea(ws,size)
        f=font(size); sp=size*.27; lines=[[]]; lw=0
        for w in ws:
            wd=f.measureText(w[0])+(size*.44 if w[2] else 0)
            if lines[-1] and lw+sp+wd>ANCHO_SUB: lines.append([]); lw=0
            lines[-1].append((w,wd)); lw+=wd+(sp if len(lines[-1])>1 else 0)
        LH=size*1.32; y0=y-(len(lines)-1)*LH/2
        act=max([w[1] for w in ws if w[1]<=t],default=-1)
        for li,l in enumerate(lines):
            tw=sum(x[1] for x in l)+sp*(len(l)-1); x=W/2-tw/2; yy=y0+li*LH
            for (w,tt,key),wd in l:
                if t>=tt:
                    p=spring(t-tt+.03,3.0,13); cx=x+wd/2; s=lerp(.72,1,p)
                    with tr(c,cx,yy,s):
                        if key:
                            b_=rr(-wd/2,-size*.62,wd/2,size*.56,size*.24)
                            c.save(); c.translate(0,8); c.drawPath(b_,P(C(0x0A0614,.45),blur=12)); c.restore()
                            c.drawPath(b_,P(0xFFFFFFFF,shader=lin(0,-size*.6,0,size*.6,[C(0xFFA63D),C(0xF26A1B)])))
                            text(c,w,0,size*.33,size,C(0xFFFFFF),shadow=0)
                        else:
                            # ADR-053: la palabra que suena en blanco, las ya dichas en gris suave; borde fino y sombra.
                            col=C(0xFFFFFF) if tt==act else C(0xC9C2D8)
                            text(c,w,0,size*.33,size,col,stroke=size*.1,scol=C(0x1C1130),shadow=18)
                x+=wd+sp
def fuente(c,t,lineas,a,b,y,size=30):
    """ADR-053: línea pequeña bajo una prueba real que dice de dónde sale (p. ej. el informe del agente)."""
    al=pr(t,a,a+.25)*(1-pr(t,b-.25,b))
    if al<=0: return
    with capa(c,al):
        for i,l in enumerate([lineas] if isinstance(lineas,str) else lineas):
            text(c,l,W/2,y+i*size*1.35,size,C(0xF4F0FA),n='poppins-600',stroke=size*.12,scol=C(0x1C1130),shadow=8)
