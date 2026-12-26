"""Lion peluquero, la oveja, la máquina de rapar, el celular y el tren de pasos, dibujados con código."""
from lib import *
A=os.path.join(AQUI,'cabezas','')
def pata(c,x,y,r=26,dedos=0,rot=0):
    with tr(c,x,y,1,rot=rot):
        if dedos:
            for i in range(4):
                a=math.radians(-60+i*40); sh(c,el(math.sin(a)*r*.85,-math.cos(a)*r*.75,r*.42,r*.5),C(0xF6C062),w=3.4)
        b=el(0,0,r,r*.95); sh(c,b,rad(-r*.3,-r*.4,r*1.5,[C(0xFFDE8C),C(0xEBA03E)]),w=3.6)
def brazo(c,sx,mano,codo=None,dedos=0):
    hx,hy=sx*74,176; mx,my=mano
    if codo is None: codo=((hx+mx)/2+sx*34,(hy+my)/2+26)
    p=skia.Path(); p.moveTo(hx,hy); p.quadTo(codo[0],codo[1],mx,my)
    c.drawPath(p,P(OUT,stroke=53)); 
    c.drawPath(p,P(0xFFFFFFFF,shader=lin(0,min(hy,my)-30,0,max(hy,my)+40,[C(0x2F4F8E),C(0x16264E)]),stroke=46))
    # puño de la manga
    d=math.atan2(my-codo[1],mx-codo[0]); q=skia.Path(); q.moveTo(mx-math.cos(d)*30,my-math.sin(d)*30); q.lineTo(mx-math.cos(d)*20,my-math.sin(d)*20)
    c.drawPath(q,P(C(0x8FB2F2,.55),stroke=44,cap=False))
def manga(c,a,q,b,puno=False):
    p=skia.Path(); p.moveTo(*a); p.quadTo(*q,*b); c.drawPath(p,P(OUT,stroke=53)); y0,y1=min(a[1],b[1]),max(a[1],b[1])
    c.drawPath(p,P(0xFFFFFFFF,shader=lin(0,y0-40,0,y1+50,[C(0x3A5FA6),C(0x1B2F60)]),stroke=46))
def torso(c):
    b=rr(-82,140,82,345,46)
    sh(c,b,lin(0,140,0,340,[C(0x2F4F8E),C(0x131F42)]),w=3.8,shadow=(0,8,14,.35)); shine(c,b,-42,180,95,.22)
    sh(c,poly([(-34,143),(0,190),(34,143)]),C(0xFFFFFF),w=2.8)
    sh(c,el(-40,192,18,18),rad(-45,186,26,[C(0xFFBE50),C(0xDC6E19)]),w=2.6,out=C(0xFFFFFF)); text(c,'L',-40,200,23)
def lion(c,x,y,s,cara='neutral',rot=0,hdx=0,hdy=0,izq=(-104,300),der=(104,300),codo_i=None,codo_d=None,detras=None,cuerpo=True,t=0,sq=0):
    """(x,y)=centro de la cabeza. detras: función que dibuja entre cuerpo y brazos"""
    with tr(c,x,y,s):
        if cuerpo:
            torso(c)
            if izq: brazo(c,-1,izq,codo_i); pata(c,*izq)
            if der: brazo(c,1,der,codo_d); pata(c,*der)
        with tr(c,hdx,120+hdy,1+sq,1-sq,rot=rot):
            im=img(A+cara+'.png'); dimg(c,im,-150,-260,150,42)
def parpadea(t,cara='neutral',cada=2.7,fase=0): return 'parpadeo' if ((t+fase)%cada)<.13 else cara

# ---------- oveja ----------
_r=random.Random(7)
RIZOS=[]
for i in range(400):
    a=_r.random()*2*math.pi; r=math.sqrt(_r.random())*.93; x,y=math.cos(a)*r*262,math.sin(a)*r*228
    if all((x-q[0])**2+(y-q[1])**2>46**2 for q in RIZOS): RIZOS.append((x,y,_r.random()*360,15+_r.random()*9))
def lana_path(t=0,rx=262,ry=228,n=17,b=48,seed=3,amp=2.2):
    p=el(0,0,rx*.97,ry*.97)
    for i in range(n):
        a=2*math.pi*i/n+.1; k=1+.16*math.sin(i*2.4+seed)
        q=el(math.cos(a)*rx*.95+amp*math.sin(t*7+i),math.sin(a)*ry*.95+amp*math.cos(t*6+i*1.7),b*1.25*k,b*1.2*k)
        p=skia.Op(p,q,skia.PathOp.kUnion_PathOp)
    return p
_lp={}
def lana(c,t=0,cortes=None,ancho=84,rx=262,ry=228,forma=None,rizos=True):
    """copete de lana centrado en (0,0). cortes: lista de caminos ya rapados"""
    k=(rx,ry,forma)
    if k not in _lp: _lp[k]=lana_path(0,rx,ry,amp=0) if forma is None else forma_corazon()
    p=_lp[k]; cortes=cortes or []
    if cortes:
        cu=el(0,16,rx*.93,ry*.9)
        sh(c,cu,rad(-60,-90,330,[C(0xFFD3B8),C(0xE39A7E)]),w=6,out=C(0x8A4A36))
        c.save(); c.clipPath(cu,doAntiAlias=True)
        rs=random.Random(5)
        for i in range(230): 
            a=rs.random()*6.28; r=math.sqrt(rs.random()); c.drawCircle(math.cos(a)*r*rx,16+math.sin(a)*r*ry,2.6,P(C(0xB96F55,.5)))
        c.restore()
    c.saveLayer(None,None)
    c.drawPath(p,P(OUT,stroke=15))
    c.drawPath(p,P(0xFFFFFFFF,shader=rad(-90,-130,480,[C(0xFFFDF6),C(0xF7E9D2),C(0xD9BFA0)],[0,.5,1])))
    c.save(); c.clipPath(p,doAntiAlias=True)
    if rizos:
        for x,y,g,r in RIZOS:
            if abs(x)>rx*1.02 or abs(y)>ry*1.05: continue
            o=skia.Rect.MakeLTRB(x-r,y-r,x+r,y+r)
            c.drawArc(o,g,235,False,P(C(0xC9A985,.75),stroke=5)); c.drawArc(skia.Rect.MakeLTRB(x-r*.45,y-r*.45,x+r*.45,y+r*.45),g+80,220,False,P(C(0xC9A985,.6),stroke=4))
            c.drawArc(skia.Rect.MakeLTRB(x-r-3,y-r-5,x+r-3,y+r-5),g,120,False,P(C(0xFFFFFF,.8),stroke=3))
    c.restore()
    for q in cortes:
        c.drawPath(q,P(C(0x7A4A30,.55),stroke=ancho+44,blur=12,mode=skia.BlendMode.kSrcATop))
        c.drawPath(q,P(OUT,stroke=ancho+13,mode=skia.BlendMode.kSrcATop))
    for q in cortes: c.drawPath(q,P(0xFF000000,stroke=ancho,mode=skia.BlendMode.kDstOut))
    c.restore()
def forma_corazon():
    p=skia.Path(); s=1.0
    p.moveTo(0,235); p.cubicTo(-330,60,-330,-250,-120,-250); p.cubicTo(-50,-250,-10,-210,0,-160); p.cubicTo(10,-210,50,-250,120,-250); p.cubicTo(330,-250,330,60,0,235); p.close()
    m=skia.PathMeasure(p,False); L=m.getLength(); n=26
    for i in range(n):
        pos,_t=m.getPosTan(L*i/n); p=skia.Op(p,el(pos.x(),pos.y(),44+8*math.sin(i*2),44+8*math.sin(i*2)),skia.PathOp.kUnion_PathOp)
    return p
PIEL=[C(0xFFE3CC),C(0xF2B695)]
def oveja(c,x,y,s,t=0,ojos=(0,0),parp=0.,boca='plana',cortes=None,capa_col=(0x2FB5A8,0x14706F),rot=0,cuerpo=True,forma=None,orejas=0,ceja=0,lagrima=0,gorro=False,flor=False,sq=0,ry=228,lana_s=1):
    """(x,y)=centro de la cara. parp 0 abierto..1 cerrado (0.35=aburrida)"""
    with tr(c,x,y,s):
        if cuerpo:
            sh(c,rr(-26,640,26,900,10),lin(-26,0,26,0,[C(0xE9EEF6),C(0x7F8AA0)]),w=6); sh(c,el(0,905,190,34),lin(0,870,0,940,[C(0xC9D2E2),C(0x5E6880)]),w=6,shadow=(0,14,18,.4))
            b=smooth([(-60,120),(-190,190),(-330,330),(-400,620),(0,680),(400,620),(330,330),(190,190),(60,120)],True)
            sh(c,b,lin(-300,150,300,620,[C(capa_col[0]),C(capa_col[1])]),w=7,shadow=(0,14,26,.4)); shine(c,b,-150,260,240,.25)
            for k in(-190,-70,70,190): c.drawPath(smooth([(k*.35,205),(k*.8,380),(k*1.25,640)]),P(C(0x0A3F44,.35),stroke=6))
            q=smooth([(-105,128),(-40,168),(40,168),(105,128)]); c.drawPath(q,P(OUT,stroke=50)); c.drawPath(q,P(C(0xFFF6E6),stroke=37))
        with tr(c,0,130,1+sq,1-sq,rot=rot):
            c.translate(0,-130)
            for sx in(-1,1):   # orejas
                with tr(c,sx*128,-18,1,rot=sx*(22+orejas)):
                    o=el(sx*62,0,72,34); sh(c,o,lin(0,-30,0,34,PIEL),w=6); sh(c,el(sx*66,3,44,17),C(0xF08F86),w=0)
                    if forma: sh(c,el(sx*104,34,11,11),rad(sx*100,30,14,[C(0xFFF2B0),C(0xE8A020)]),w=3.5)
            with tr(c,0,-175-(ry-228)*.8+(1-lana_s)*70,lana_s): lana(c,t,cortes,ry=ry,forma=forma) if not gorro else None
            f=smooth([(0,-120),(98,-96),(132,-10),(104,92),(56,146),(0,158),(-56,146),(-104,92),(-132,-10),(-98,-96)],True)
            sh(c,f,rad(-30,-40,230,PIEL),w=6.5,shadow=(0,6,12,.3)); shine(c,f,-40,-50,90,.4)
            for sx in(-1,1): c.drawCircle(sx*86,58,30,P(0xFFFFFFFF,shader=rad(sx*86,58,32,[C(0xFF7E7E,.5),C(0xFF7E7E,0)])))
            # fleco
            if not gorro:
                for k,(fx,fy,r) in enumerate([(-62,-112,36),(-14,-120,42),(40,-114,36)]):
                    sh(c,el(fx,fy,r,r*.8),rad(fx-8,fy-12,r*1.6,[C(0xFFFDF6),C(0xE3CDAE)]),w=5)
            for sx in(-1,1):
                ex,ey=sx*54,-22; o=el(ex,ey,40,45); sh(c,o,C(0xFFFFFF),w=5)
                c.save(); c.clipPath(o,doAntiAlias=True)
                px,py=ex+ojos[0]*17,ey+ojos[1]*19
                c.drawCircle(px,py,22,P(C(0x4A2A1A))); c.drawCircle(px,py,14,P(C(0x140A08))); c.drawCircle(px+7,py-8,6.5,P(0xFFFFFFFF))
                if parp>0:
                    yy=ey-47+96*parp; c.drawRect(skia.Rect.MakeLTRB(ex-50,ey-60,ex+50,yy),P(0xFFFFFFFF,shader=lin(0,ey-50,0,ey+40,[C(0xF4BE9E),C(0xE8A583)])))
                    c.drawLine(ex-44,yy,ex+44,yy,P(OUT,stroke=6))
                c.restore()
                c.drawPath(el(ex,ey,40,45),P(OUT,stroke=5))
                yl=ey-45+92*parp if parp>.05 else ey-40   # pestañas
                for k in(0,1,2):
                    a=math.radians(20+k*22); xx=ex+sx*(26+k*6); y1=max(ey-38+k*9,yl-6) if parp>.05 else ey-38+k*9
                    c.drawLine(xx,y1,xx+sx*(9+k*5),y1-15+k*4,P(OUT,stroke=5.5))
                if ceja: 
                    c.drawPath(smooth([(ex-sx*26,ey-62-ceja*14),(ex,ey-72),(ex+sx*28,ey-60+ceja*4)]),P(C(0xB98862),stroke=9))
            # hocico
            c.drawPath(smooth([(-24,54),(-12,64),(0,68),(12,64),(24,54)]),P(C(0xC4604F),stroke=9)); c.drawLine(0,68,0,86,P(OUT,stroke=5))
            if boca=='plana': c.drawPath(smooth([(-30,102),(0,99),(30,102)]),P(OUT,stroke=6.5))
            elif boca=='sonrisa': c.drawPath(smooth([(-34,88),(-16,108),(0,86+2),(16,108),(34,88)]),P(OUT,stroke=6.5))
            elif boca=='mal': c.drawPath(smooth([(-34,112),(-16,98),(0,106),(16,96),(34,110)]),P(OUT,stroke=6.5))
            elif boca=='o': sh(c,el(0,110,17,21),C(0x8A2430),w=5)
            elif boca=='bee':
                m=rr(-34,90,34,136,20); sh(c,m,C(0x8A2430),w=5); c.save(); c.clipPath(m); c.drawCircle(0,140,24,P(C(0xF27986))); c.restore()
            if lagrima: 
                yy=22+lagrima*70; sh(c,smooth([(84,yy-16),(94,yy+4),(84,yy+14),(74,yy+4)],True),C(0x8FD8FF),w=3.5)
            if gorro:
                g=smooth([(-128,-88),(-140,-190),(-60,-270),(60,-270),(140,-190),(128,-88)],True); sh(c,g,lin(0,-270,0,-90,[C(0xFFB347),C(0xE0601A)]),w=7); shine(c,g,-50,-220,90,.35)
                for k in(-70,0,70): c.drawPath(smooth([(k*.6,-262),(k*1.05,-180),(k*1.1,-110)]),P(C(0x9C3D0C,.45),stroke=6))
                sh(c,rr(-146,-124,146,-76,22),lin(0,-124,0,-76,[C(0xFFD08A),C(0xF08A35)]),w=6.5); sh(c,el(0,-284,30,28),C(0xFFF6E6),w=6)
# ---------- objetos ----------
def maquina(c,x,y,s=1,rot=0,t=0,on=True):
    """máquina de rapar; (0,0)=punta de las cuchillas, cuerpo hacia arriba"""
    vx=1.6*math.sin(t*190) if on else 0
    with tr(c,x+vx,y,s,rot=rot):
        cab=smooth([(0,-250),(60,-262),(120,-330),(190,-300)]); c.drawPath(cab,P(OUT,stroke=16)); c.drawPath(cab,P(C(0x33304A),stroke=8))
        sh(c,rr(-46,-262,46,-34,34),lin(-46,0,46,0,[C(0xFFB04A),C(0xF0741F),C(0xB94A0E)],[0,.45,1]),w=5.5,shadow=(6,10,12,.4))
        sh(c,rr(-34,-242,-16,-70,9),C(0xFFFFFF,.45),w=0)
        sh(c,rr(-20,-190,20,-120,18),lin(0,-190,0,-120,[C(0x3A3654),C(0x1A1730)]),w=4); c.drawCircle(0,-140 if on else -170,8,P(C(0x6CF08C if on else 0xE04A4A)))
        sh(c,rr(-54,-52,54,-22,9),lin(0,-52,0,-22,[C(0xE9EEF6),C(0x98A4B8)]),w=5)
        q=skia.Path()
        for k in range(8):
            xx=-50+k*13; q.addRect(skia.Rect.MakeLTRB(xx,-24,xx+7,4+vx*0))
        sh(c,q,C(0xD6DEEA),w=3)
def tel(c,x,y,s=1,rot=0,chat=None,sx=1,brillo=.0,w=200,h=400,espalda=False,barra='WhatsApp'):
    """celular; chat: función que dibuja la pantalla en un lienzo w x h"""
    with tr(c,x,y,s*sx,s,rot=rot):
        if brillo: glow(c,0,0,h*.95,0x7CF0B8,brillo)
        b=rr(-w/2-14,-h/2-14,w/2+14,h/2+14,40); sh(c,b,lin(-w/2,-h/2,w/2,h/2,[C(0x4B4866),C(0x15122A)]),w=5,shadow=(0,14,22,.45))
        if espalda:
            i=rr(-w/2-2,-h/2-2,w/2+2,h/2+2,30); sh(c,i,lin(-w/2,-h/2,w/2,h/2,[C(0xFFB04A),C(0xD9591A)]),w=0); shine(c,i,-w*.3,-h*.35,h*.45,.35)
            sh(c,rr(-w/2+14,-h/2+14,-w/2+92,-h/2+128,24),C(0x2A2440),w=4)
            for k in(0,1): sh(c,el(-w/2+53,-h/2+46+k*50,19,19),rad(-w/2+48,-h/2+40+k*50,22,[C(0x7FA8D8),C(0x0F1326)]),w=4,out=C(0x15122A))
            sh(c,el(0,40,46,46),C(0xFFFFFF,.95),w=0); text(c,'L',0,62,64,C(0xE0661A))
        else:
            p=rr(-w/2,-h/2,w/2,h/2,28); c.save(); c.clipPath(p,doAntiAlias=True); c.drawPath(p,P(0xFFFFFFFF,shader=lin(0,-h/2,0,h/2,[C(0xEAF6EF),C(0xCFE9DC)])))
            c.translate(-w/2,-h/2)
            if chat: chat(c,w,h)
            c.restore()
            c.save(); c.clipPath(p,doAntiAlias=True); c.drawPath(poly([(-w/2,-h/2),(w*.1,-h/2),(-w*.3,h/2),(-w/2,h/2)]),P(C(0xFFFFFF,.07))); c.restore()
def globo(c,s,x,y,tam,mio=False,p=1,maxw=None,avatar=False,col=None):
    """burbuja de chat; x = borde (izq si entra, der si sale). devuelve alto"""
    f=font(tam,'poppins-600'); lines=[]; cur=''
    for w in s.split(' '):
        n=(cur+' '+w).strip()
        if maxw and f.measureText(n)>maxw and cur: lines.append(cur); cur=w
        else: cur=n
    lines.append(cur); wd=max(f.measureText(l) for l in lines)+tam*1.3; hh=len(lines)*tam*1.28+tam*.8
    if p<=0: return hh
    with tr(c,x,y+hh/2,lerp(.4,1,back(p)) if p<1 else 1):
        a=(-wd,0) if mio else (0,wd); b=rr(a[0],-hh/2,a[1],hh/2,tam*.7)
        sh(c,b,col or (C(0xFFB65C) if mio else C(0xFFFFFF)),w=0,shadow=(0,4,7,.22))
        for i,l in enumerate(lines): c.drawString(l,a[0]+tam*.65,-hh/2+tam*.4+tam*1.28*(i+.72),f,P(C(0x2A1A3A)))
    return hh
def barra(c,w,tit,col=0x2C2648,tam=26):
    c.drawRect(skia.Rect.MakeWH(w,tam*2.7),P(C(col))); sh(c,el(tam*1.3,tam*1.35,tam*.78,tam*.78),C(0xF6E3C6),w=0); text(c,tit,tam*2.5,tam*1.68,tam,al='l',n='poppins-600')
def vagon(c,x,y,rot=0,col=(0x3FC1B0,0x15787A),icono=None,etq=None,t=0,s=1,luz=0):
    with tr(c,x,y,s,rot=rot):
        c.drawLine(-190,-34,190,-34,P(OUT,stroke=22)); c.drawLine(-190,-34,190,-34,P(C(0x8D88A8),stroke=10))
        b=rr(-150,-262,150,-30,34); sh(c,b,lin(0,-262,0,-30,[C(col[0]),C(col[1])]),w=7,shadow=(0,14,20,.4)); shine(c,b,-90,-230,170,.35)
        sh(c,rr(-166,-292,166,-248,20),lin(0,-292,0,-248,[C(0xFFF6E6),C(0xE7CFA8)]),w=6)
        sh(c,el(0,-150,76,76),C(0xFFF6E6),w=6)
        if luz: glow(c,0,-150,170,0xFFD27A,luz)
        if icono: icono(c)
        for k in(-86,86):
            with tr(c,k,-8,1,rot=t*300):
                sh(c,el(0,0,44,44),rad(-8,-8,56,[C(0x6A6488),C(0x2C2744)]),w=6); 
                for q in range(5): a=q*2*math.pi/5; c.drawLine(0,0,math.cos(a)*34,math.sin(a)*34,P(C(0xF6C062),stroke=7))
                sh(c,el(0,0,12,12),C(0xFFB04A),w=3)
        if etq:
            text(c,etq,0,-263+4 if False else -258,31,C(0x4A2412))
def ic_tijera(c,t=0):
    a=15+11*math.sin(t*9)
    for s in(-1,1):
        with tr(c,0,-144,1,rot=s*a):
            sh(c,poly([(-7,8),(0,-54),(8,8)]),lin(0,-60,0,0,[C(0xF4F8FF),C(0x9AA8C0)]),w=4)
            c.drawLine(0,6,-s*6,24,P(OUT,stroke=14)); c.drawCircle(-s*8,38,14,P(OUT,stroke=16)); c.drawCircle(-s*8,38,14,P(C(0xF0741F),stroke=8))
    sh(c,el(0,-144,6,6),C(0xFFD27A),w=3)
def ic_ojo(c,t=0):
    sh(c,smooth([(-54,-150),(-26,-178),(0,-186),(26,-178),(54,-150),(26,-122),(0,-114),(-26,-122)],True),C(0xFFFFFF),w=5)
    x=12*math.sin(t*3); sh(c,el(x,-150,23,23),rad(x-5,-158,26,[C(0x57C7B8),C(0x0F5A60)]),w=0); c.drawCircle(x,-150,11,P(C(0x140A08))); c.drawCircle(x+7,-158,6,P(0xFFFFFFFF))
def ic_peine(c,t=0):
    with tr(c,0,-150+3*math.sin(t*5),1,rot=-28):
        q=rr(-54,-30,54,-6,10); sh(c,q,C(0xF0741F),w=5)
        for k in range(9): sh(c,rr(-52+k*12,-8,-45+k*12,34,3),C(0xF0741F),w=3)
def loco(c,x,y,t=0,cara='decidido',s=1,rot=0):
    with tr(c,x,y,s,rot=rot):
        sh(c,rr(-200,-300,-20,-30,26),lin(0,-300,0,-30,[C(0xF0741F),C(0xA83C0A)]),w=7,shadow=(0,14,20,.4))
        v=rr(-172,-268,-48,-138,20); sh(c,v,lin(0,-268,0,-138,[C(0x33264A),C(0x5B4A80)]),w=6)
        c.save(); c.clipPath(rr(-172,-330,-48,-138,20)); dimg(c,img(A+cara+'.png'),-196+4*math.sin(t*8),-292+3*math.sin(t*11),-24+4*math.sin(t*8),-119+3*math.sin(t*11)); c.restore()
        c.drawPath(v,P(OUT,stroke=6))
        sh(c,rr(-222,-330,2,-288,18),lin(0,-330,0,-288,[C(0x2F4F8E),C(0x16264E)]),w=6)
        b=rr(-30,-200,190,-46,60); sh(c,b,lin(0,-200,0,-46,[C(0xFFB04A),C(0xF0741F),C(0xA83C0A)],[0,.4,1]),w=7); shine(c,b,30,-190,110,.4)
        for k in(40,110): c.drawLine(k,-198,k,-48,P(C(0xFFE0A0),stroke=9,cap=False))
        sh(c,poly([(96,-200),(88,-286),(164,-286),(152,-200)]),lin(0,-286,0,-200,[C(0x5B4A80),C(0x2A2144)]),w=6); sh(c,rr(78,-308,174,-280,12),C(0xFFD08A),w=6)
        glow(c,236,-126,210,0xFFE9A8,.55); sh(c,el(190,-126,24,30),rad(186,-130,34,[C(0xFFFFFF),C(0xFFD27A)]),w=6)
        sh(c,poly([(150,-44),(250,6),(150,6)]),C(0x5B4A80),w=6)
        for k,r in((-140,46),(-20,46),(96,46)):
            with tr(c,k,-8,1,rot=t*300):
                sh(c,el(0,0,r,r),rad(-8,-8,56,[C(0x6A6488),C(0x2C2744)]),w=6)
                for q in range(5): a=q*2*math.pi/5; c.drawLine(0,0,math.cos(a)*34,math.sin(a)*34,P(C(0xF6C062),stroke=7))
        yy=-4+18*math.sin(t*5.2); c.drawLine(-140,yy,96,yy,P(OUT,stroke=20)); c.drawLine(-140,yy,96,yy,P(C(0xE9EEF6),stroke=10))
