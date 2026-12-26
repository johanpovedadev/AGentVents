"""El hilo de lana: la madeja, las vueltas que enredan a Lion, y Copito que se va quedando sin lana."""
from fondos import *
CREMA=[C(0xFFFDF4),C(0xEAD6B4)]
def hilo(c,p,w=17,borde=4.5,sombra=True):
    if sombra: c.save(); c.translate(4,9); c.drawPath(p,P(C(0x140A1E,.28),stroke=w+borde*2,blur=7)); c.restore()
    c.drawPath(p,P(OUT,stroke=w+borde*2)); c.drawPath(p,P(C(0xFBEFD9),stroke=w))
    q=P(C(0xC79F74,.75),stroke=w*.72,cap=False); q.setPathEffect(skia.DashPathEffect.Make([w*.16,w*.62],0)); c.drawPath(p,q)
def tramo(p,a,b):
    m=skia.PathMeasure(p,False); L=m.getLength(); o=skia.Path(); m.getSegment(L*cl(a),max(L*cl(a)+.5,L*cl(b)),o,True); pos,ta=m.getPosTan(L*cl(b)); return o,(pos.x(),pos.y()),math.degrees(math.atan2(ta.y(),ta.x()))
def bola(c,x,y,r,rot=0,cara=None,t=0,sq=0):
    """madeja redonda; cara: None, 'linda' o 'loca'"""
    with tr(c,x,y,1+sq,1-sq):
        b=el(0,0,r,r); sh(c,b,rad(-r*.35,-r*.4,r*1.6,[C(0xFFFDF4),C(0xF3E2C4),C(0xCBA679)],[0,.55,1]),w=max(3,r*.045),shadow=(0,r*.12,r*.14,.4))
        c.save(); c.clipPath(b,doAntiAlias=True); c.rotate(rot)
        for g,n in((0,6),(62,5),(-55,5)):
            c.save(); c.rotate(g)
            for k in range(n):
                yy=lerp(-.8,.8,k/(n-1))*r; q=skia.Path(); q.moveTo(-r*1.1,yy-r*.2); q.quadTo(0,yy+r*.34,r*1.1,yy-r*.2)
                c.drawPath(q,P(C(0xA97C50,.5),stroke=r*.035)); c.save(); c.translate(0,r*.045); c.drawPath(q,P(C(0xFFFFFF,.55),stroke=r*.03)); c.restore()
            c.restore()
        c.restore()
        if cara:
            for s in(-1,1):
                sh(c,el(s*r*.27,-r*.08,r*.19,r*.23),C(0xFFFFFF),w=r*.03)
                if cara=='linda': c.drawCircle(s*r*.27+r*.03,-r*.05,r*.13,P(C(0x2A160E))); c.drawCircle(s*r*.27+r*.08,-r*.11,r*.045,P(0xFFFFFFFF)); c.drawCircle(s*r*.46,r*.2,r*.12,P(C(0xFF7E7E,.45),blur=r*.04))
                else:
                    e=skia.Path(); 
                    for k in range(26): a=k*.55+t*14*s; q=r*.17*k/26; (e.moveTo if k==0 else e.lineTo)(s*r*.27+math.cos(a)*q,-r*.08+math.sin(a)*q)
                    c.drawPath(e,P(C(0x2A160E),stroke=r*.032))
            if cara=='linda': c.drawPath(smooth([(-r*.13,r*.22),(0,r*.32),(r*.13,r*.22)]),P(C(0x2A160E),stroke=r*.045))
            else: m=rr(-r*.2,r*.18,r*.2,r*.44,r*.12); sh(c,m,C(0x8A2430),w=r*.03)
# vueltas sobre Lion, en sus coordenadas (cabeza en ~0,10; torso 140 a 345)
_V=[(250,96,14,8),(208,98,-10,18),(292,96,-6,10),(158,112,10,16),(232,98,-30,0),(-86,112,8,-26),(118,146,-7,34),(270,98,22,6),(-52,146,-14,-20),(188,102,2,24),(92,152,12,40),(140,128,-14,20),(312,94,6,10),(-112,84,-10,-16),(222,100,16,14),(76,154,-16,30),(-30,152,20,-22),(172,108,-4,18)]
def vueltas(c,n,t=0):
    """n (con decimales) de 0 a 9: cada mensaje da dos vueltas"""
    k=n*2
    for i,(y,w,inc,cur) in enumerate(_V):
        p=cl(k-i)
        if p<=0: break
        d=1 if i%2 else -1; tem=2.2*math.sin(t*9+i)
        q=skia.Path(); w=w*.93; up=-9 if cur>=0 else 9; q.moveTo(-w*d,y-inc*d+up); q.cubicTo(-w*.93*d,y-inc*.6*d+cur*1.25+tem,w*.93*d,y+inc*.6*d+cur*1.25+tem,w*d,y+inc*d+up)
        o,_,_=tramo(q,0,p); hilo(c,o,13,3.6,sombra=i%3==0)
def lion_enredado(c,x,y,s,n,cara,t=0,rot=0,tel_=None,giro=0):
    """Lion con n vueltas; suelta los brazos solo mientras queda libre"""
    a=2.0; libre=n<1.2
    lion(c,x,y,s,cara,rot,izq=(-104,300) if libre else None,der=None,t=t)
    if n>0:
        with tr(c,x,y,s,rot=rot*.25): vueltas(c,n,t)
def copito(c,x,y,s,t=0,lana_=1.,ojos=(0,0),parp=0.,boca='sonrisa',rot=0,ceja=0,brazo_=None,sueter=0,sq=0,orejas=0,frio=0,lagrima=0,salto=0,piernas=True):
    """Copito de cuerpo entero; (x,y)=centro de la cara. lana_ 1=esponjosa, 0=sin lana. sueter 0..1"""
    x+=frio*4*math.sin(t*70)
    with tr(c,x,y,s):
        if piernas:
            for k in(-1,1):
                pz=9*math.sin(t*9+k)*(salto>0); q=rr(k*52-24,380,k*52+24,520+pz,18); sh(c,q,lin(0,380,0,520,[C(0xF2B695),C(0xC98465)]),w=6); sh(c,rr(k*52-30,496+pz,k*52+30,532+pz,14),C(0x4A2A20),w=5)
        b=smooth([(-78,140),(-124,230),(-136,340),(-86,418),(0,432),(86,418),(136,340),(124,230),(78,140)],True)
        sh(c,b,rad(-50,220,300,PIEL),w=6.5,shadow=(0,12,18,.35))
        if sueter>0:
            c.save(); c.clipPath(b,doAntiAlias=True); y1=lerp(130,440,sueter); c.drawRect(skia.Rect.MakeLTRB(-150,120,150,y1),P(0xFFFFFFFF,shader=lin(0,130,0,430,[C(0xFFAA48),C(0xE4651A)])))
            for yy in range(150,int(y1)-8,26):
                for xx in range(-140,150,26): c.drawPath(poly([(xx,yy),(xx+8,yy+13),(xx+16,yy)],False),P(C(0x9C3D0C,.5),stroke=4.5))
            if sueter>.6: c.drawRect(skia.Rect.MakeLTRB(-150,270,150,300),P(C(0xFFF6E6))); 
            c.restore(); c.drawPath(b,P(OUT,stroke=6))
        elif lana_>.06:
            k=.25+.75*lana_
            with tr(c,0,lerp(330,285,lana_),.62*k,.70*k): lana(c,t,None)
        if brazo_:
            for (ax,ay),(mx,my) in brazo_:
                p=skia.Path(); p.moveTo(ax,ay); p.quadTo((ax+mx)/2+(18 if mx>ax else -18),(ay+my)/2+36,mx,my); col=[C(0xFFAA48),C(0xE4651A)] if sueter>.6 else [C(0xF7C6A6),C(0xDC9C7C)]
                c.drawPath(p,P(OUT,stroke=48)); c.drawPath(p,P(0xFFFFFFFF,shader=lin(0,min(ay,my)-10,0,max(ay,my)+20,col),stroke=36)); sh(c,el(mx,my,25,24),C(0x4A2A20),w=5)
        if sueter>.3: sh(c,rr(-92,118,92,166,24),lin(0,118,0,166,[C(0xFFD08A),C(0xF08A35)]),w=6)
        oveja(c,0,0,1,t,ojos,parp,boca,cuerpo=False,rot=rot,ceja=ceja,orejas=orejas,lagrima=lagrima,sq=sq,lana_s=max(.13,lana_))
def corazon(c,x,y,r,col=0xFF6B7F,a=1,rot=0):
    with tr(c,x,y,r/100,rot=rot):
        p=skia.Path(); p.moveTo(0,85); p.cubicTo(-130,0,-100,-95,-45,-85); p.cubicTo(-15,-80,0,-55,0,-40); p.cubicTo(0,-55,15,-80,45,-85); p.cubicTo(100,-95,130,0,0,85); p.close()
        with capa(c,a): sh(c,p,lin(0,-90,0,90,[C(0xFF9FAE),C(col)]),w=9); shine(c,p,-40,-45,40,.6)
def burbuja(c,s,x,y,tam,lado,p=1,rot=0,col=None,maxw=560,a=1):
    """mensaje grande con colita. lado -1 = lo dice Lion (izquierda), 1 = Copito (derecha). (x,y)=centro"""
    if p<=0 or a<=0.01: return
    f=font(tam); L=[]; cur=''
    for w in s.split(' '):
        n=(cur+' '+w).strip()
        if f.measureText(n)>maxw and cur: L.append(cur); cur=w
        else: cur=n
    L.append(cur); w=max(f.measureText(l) for l in L)+tam*1.3; h=len(L)*tam*1.16+tam*.95
    col=col or ((0xFFC06A,0xF0801F) if lado<0 else (0xFFFFFF,0xEDE3F2))
    with capa(c,a):
        with tr(c,x,y,back(p),rot=rot):
            b=rr(-w/2,-h/2,w/2,h/2,min(h/2,tam*.8)); q=lado*(w/2-tam*1.2); b=skia.Op(b,poly([(q-tam*.45,h/2-14),(q+lado*tam*.55,h/2+tam*.62),(q+tam*.45,h/2-14)]),skia.PathOp.kUnion_PathOp)
            sh(c,b,lin(0,-h/2,0,h/2,[C(col[0]),C(col[1])]),w=6,shadow=(0,12,18,.4)); shine(c,b,-w*.3,-h*.4,w*.5,.3)
            for i,l in enumerate(L): text(c,l,0,-h/2+tam*.42+tam*1.16*(i+.74),tam,C(0x2A1630) if lado>0 else C(0x3A1606))
def sello(c,s,x,y,tam,p,col=0xE02E2E,rot=-9):
    if p<=0: return
    f=font(tam); w=f.measureText(s)/2+tam*.4
    with capa(c,cl(p*3)):
        with tr(c,x,y,1+1.4*(1-eo(cl(p))),rot=rot):
            b=rr(-w,-tam*.75,w,tam*.75,tam*.28); sh(c,b,C(0xFFF6EC),w=0,shadow=(0,10,16,.45)); c.drawPath(b,P(C(col),stroke=tam*.13)); text(c,s,0,tam*.36,tam,C(col))
def visto(c,x,y,r,p,bien=True):
    if p<=0: return
    with tr(c,x,y,p*r/56): 
        glow(c,0,0,150,0x5FE88A if bien else 0xFF5A4A,.6); sh(c,el(0,0,56,56),rad(-14,-18,90,[C(0x9CF5A8),C(0x1F9A54)] if bien else [C(0xFF9A8A),C(0xD62A2A)]),w=6,shadow=(0,7,10,.4))
        if bien: c.drawPath(smooth([(-25,2),(-8,21),(27,-19)]),P(C(0xFFFFFF),stroke=14))
        else: c.drawLine(-20,-20,20,20,P(C(0xFFFFFF),stroke=14)); c.drawLine(-20,20,20,-20,P(C(0xFFFFFF),stroke=14))
def reloj(c,x,y,r,h,m,borde=0xF0A24A):
    sh(c,el(x,y,r,r),C(borde),w=r*.06); sh(c,el(x,y,r*.84,r*.84),rad(x-r*.2,y-r*.3,r*1.4,[C(0xFFFFFF),C(0xF2E2C8)]),w=r*.03)
    for k in range(12): a=k*math.pi/6; c.drawLine(x+math.cos(a)*r*.68,y+math.sin(a)*r*.68,x+math.cos(a)*r*.77,y+math.sin(a)*r*.77,P(C(0x5B3420),stroke=r*.05))
    a=math.radians((h%12+m/60)*30-90); c.drawLine(x,y,x+math.cos(a)*r*.42,y+math.sin(a)*r*.42,P(C(0x3A2416),stroke=r*.11)); a=math.radians(m*6-90); c.drawLine(x,y,x+math.cos(a)*r*.63,y+math.sin(a)*r*.63,P(C(0xE0661A),stroke=r*.075)); c.drawCircle(x,y,r*.09,P(C(0x3A2416)))
def f_prado(c):
    w,h=1500,2300
    c.drawRect(skia.Rect.MakeWH(w,h),P(0xFFFFFFFF,shader=lin(0,0,0,1500,[C(0x2C6FB0),C(0x63B8D8),C(0xFFE3B0),C(0xFFC58A)],[0,.45,.8,1]))); glow(c,1120,760,520,0xFFF3C4,.9); c.drawCircle(1120,760,96,P(C(0xFFFBE6)))
    for x,y,s in((220,560,1.2),(900,430,.9),(1300,1000,.8),(520,860,.7)):
        p=el(x,y,120*s,44*s)
        for a,b,r in((-70,-20,52),(0,-46,66),(66,-18,50)): p=skia.Op(p,el(x+a*s,y+b*s,r*s,r*s),skia.PathOp.kUnion_PathOp)
        c.drawPath(p,P(C(0xFFFFFF,.85)))
    for ys,co in((1180,(0x8FCF8A,0x4FA27A)),(1330,(0x6BC07A,0x2F8A62)),(1520,(0x4FAE62,0x1C6B4A))):
        c.drawPath(smooth([(-60,ys+60),(250,ys-50),(620,ys+40),(980,ys-60),(1560,ys+50),(1560,2400),(-60,2400)],True),P(0xFFFFFFFF,shader=lin(0,ys-60,0,2300,[C(co[0]),C(co[1])])))
    r=random.Random(4)
    for k in range(9): x=60+k*180; sh(c,rr(x,1385,x+34,1590,12),lin(0,1385,0,1590,[C(0xFFF6E6),C(0xD9BFA0)]),w=5)
    for y in(1430,1510): sh(c,rr(-20,y,1520,y+28,10),lin(0,y,0,y+28,[C(0xFFF6E6),C(0xD9BFA0)]),w=5)
    for k in range(60):
        x,y=r.random()*w,1640+r.random()*600; q=r.choice([0xFFFFFF,0xFFD27A,0xFF9FAE]); c.drawCircle(x,y,7,P(C(q))); c.drawCircle(x,y,3,P(C(0xE08A2A)))
def prado(c,px=0,blur=4): dimg(c,cache('prado',1500,2300,f_prado,.8,blur),-210+px,-190,1290+px,2110)
def tejido(c,x0,y0,x1,y1,col=(0xFFAA48,0xE4651A)):
    b=rr(x0,y0,x1,y1,18); sh(c,b,lin(0,y0,0,y1,[C(col[0]),C(col[1])]),w=6,shadow=(0,8,12,.35)); c.save(); c.clipPath(b,doAntiAlias=True)
    for yy in range(int(y0)+6,int(y1)+20,24):
        for xx in range(int(x0)-4,int(x1)+20,24): c.drawPath(poly([(xx,yy),(xx+8,yy+12),(xx+16,yy)],False),P(C(0x9C3D0C,.5),stroke=4.5))
    c.restore()
