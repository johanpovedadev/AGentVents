"""Las 10 escenas del reel. Cada una es una función del tiempo: con el mismo segundo sale siempre el mismo cuadro."""
from personajes import *
# ================= FONDOS =================
def f_salon(c):
    w,h=1500,2300
    c.drawRect(skia.Rect.MakeWH(w,h),P(0xFFFFFFFF,shader=lin(0,0,0,h,[C(0x3B2A63),C(0x6B3F7C),C(0xC0625F),C(0xE89A5B)],[0,.35,.72,1])))
    for k in range(19): c.drawRect(skia.Rect.MakeLTRB(k*84,0,k*84+42,h),P(C(0xFFFFFF,.035)))
    # ventana con sol
    v=rr(70,430,470,1080,190); sh(c,v,lin(0,430,0,1080,[C(0xFFE7A8),C(0xFFB56B),C(0xF07F6A)]),w=20,out=C(0x4A2440)); 
    c.save(); c.clipPath(v,doAntiAlias=True); glow(c,240,700,330,0xFFF3C4,.9); c.drawCircle(240,700,74,P(C(0xFFFBE6)))
    c.drawPath(smooth([(40,960),(150,890),(260,950),(370,880),(520,960),(520,1200),(40,1200)],True),P(C(0xB25B78))); c.drawPath(smooth([(40,1020),(200,960),(330,1030),(520,980),(520,1200),(40,1200)],True),P(C(0x7F3F6C)))
    c.restore(); c.drawLine(270,430,270,1080,P(C(0x4A2440),stroke=12)); c.drawLine(80,760,460,760,P(C(0x4A2440),stroke=12))
    # espejo con bombillos
    e=rr(1010,420,1420,1120,60); sh(c,e,lin(1010,420,1420,1120,[C(0xBFE8EE),C(0x6FB4C6),C(0x3F6E92)]),w=26,out=C(0xF0A24A)); 
    c.save(); c.clipPath(e,doAntiAlias=True); 
    for q in(0,120): c.drawPath(poly([(1040+q,1120),(1290+q,420),(1340+q,420),(1090+q,1120)]),P(C(0xFFFFFF,.16)))
    c.restore()
    for k in range(7):
        for xx in(1000,1430): glow(c,xx,460+k*104,70,0xFFE3A0,.7); c.drawCircle(xx,460+k*104,16,P(C(0xFFF8DC)))
    # repisa y frascos
    sh(c,rr(560,985,960,1015,10),lin(0,985,0,1015,[C(0x8A4B34),C(0x5B2C28)]),w=5)
    for x,hh,co in((600,110,0x3FC1B0),(668,150,0xF0741F),(738,90,0xFFD27A),(812,140,0xE0566F),(886,105,0x7F9BE8)):
        sh(c,rr(x,985-hh,x+50,985,14),lin(x,0,x+50,0,[C(co),C(co,1)]),w=5); sh(c,rr(x+13,985-hh-26,x+37,985-hh,6),C(0x3A2440),w=5); c.drawRect(skia.Rect.MakeLTRB(x+7,985-hh*.6,x+43,985-hh*.28),P(C(0xFFF6E6,.85)))
    # lámparas
    for x,y in((330,250),(760,170),(1190,250)):
        c.drawLine(x,0,x,y,P(C(0x24163A),stroke=8)); glow(c,x,y+90,330,0xFFD890,.55); sh(c,smooth([(x-80,y+70),(x-52,y+12),(x,y-8),(x+52,y+12),(x+80,y+70)],True),lin(0,y,0,y+70,[C(0xFFB04A),C(0xC9521A)]),w=6); c.drawCircle(x,y+74,24,P(C(0xFFF8DC)))
    # piso y muebles
    c.drawRect(skia.Rect.MakeLTRB(0,1690,w,h),P(0xFFFFFFFF,shader=lin(0,1690,0,h,[C(0x7A3B4A),C(0x351B38)]))); c.drawRect(skia.Rect.MakeLTRB(0,1672,w,1694),P(C(0x4A2440)))
    # planta
    for a in(-60,-35,-12,12,36,62):
        with tr(c,1390,1500,1,rot=a): sh(c,smooth([(0,0),(-34,-130),(0,-300),(34,-130)],True),lin(0,-300,0,0,[C(0x5FD08A),C(0x1C6B56)]),w=5)
    sh(c,poly([(1310,1490),(1470,1490),(1445,1690),(1335,1690)]),lin(1310,0,1470,0,[C(0xF0A24A),C(0xB0511E)]),w=7)
def salon(c,px=0,blur=5): 
    im=cache('salon',1500,2300,f_salon,.8,blur); dimg(c,im,-210+px,-190,1290+px,2110)
def polvo(c,t,n=26,seed=1,col=0xFFF0D0,al=.5):
    r=random.Random(seed)
    for i in range(n):
        x=(r.random()*1300-100+math.sin(t*.8+i)*30); y=(r.random()*2000-t*(20+r.random()*40))%2000; q=2+r.random()*5
        c.drawCircle(x,y,q,P(C(col,al*(.4+.6*abs(math.sin(t*1.4+i)))),blur=q*.4))
def mechones(c,t,t0,x,y,n=14,seed=2,fz=1):
    """motas de lana que saltan"""
    r=random.Random(seed)
    for i in range(n):
        a0=t0+i*.13; d=(t-a0)
        if d<0: continue
        d=d%1.7 if fz==1 else d
        if d>1.6: continue
        vx=r.uniform(-330,330); vy=r.uniform(-620,-220); q=r.uniform(13,28)
        px,py=x+vx*d,y+vy*d+780*d*d*.5*1.5
        with tr(c,px,py,1,rot=d*200+i*40):
            sh(c,skia.Op(el(-q*.6,0,q*.8,q*.75),el(q*.6,0,q*.8,q*.7),skia.PathOp.kUnion_PathOp),C(0xFFF6E6),w=3.5)
def vineta(c,a=.55,col=0x120A20):
    c.drawRect(skia.Rect.MakeWH(W,H),P(0xFFFFFFFF,shader=rad(W/2,H*.5,1180,[C(col,0),C(col,0),C(col,a)],[0,.55,1])))
def cielo_texto(c,a=.62):
    c.drawRect(skia.Rect.MakeWH(W,640),P(0xFFFFFFFF,shader=lin(0,0,0,640,[C(0x140A24,a),C(0x140A24,a*.75),C(0x140A24,0)],[0,.55,1])))
# trayectoria del corte (coordenadas de la lana, (0,0)=centro del copete)
RUTA=[(-128,-262),(-138,-190),(-128,-120),(-70,-78),(100,-120),(190,-30),(70,30),(-100,-8),(-195,70),(-60,125),(80,105)]
def corte(p):
    pts=smooth(RUTA); m=skia.PathMeasure(pts,False); L=m.getLength(); o=skia.Path(); m.getSegment(0,max(1,L*p),o,True); pos,_=m.getPosTan(L*p); return o,(pos.x(),pos.y())
RUTA2=[(150,-250),(205,-170),(120,-190),(215,-90)]
def corte2(): return smooth(RUTA2)
OV=(520,1330,1.16)   # oveja en el salón
def en_lana(q,o=OV): return o[0]+q[0]*o[2],o[1]+(q[1]-175)*o[2]
def grupo(c,t,p,cara='abajo',mano_tel=(1,None),ojos=(0,-.4),parp=.15,boca='sonrisa',rot=0,hdx=0,sq=0,cortes=None,maq=True,brillo=.25,gest=0,telchat=None,orejas=0,ceja=0,lagrima=0,mrot=None,telrot=8,telvib=0,on=True,lana_ry=228,der=None,hy=0):
    """Lion detrás de la oveja, con la máquina y el celular"""
    lx,ly,ls=600,752+hy+5*math.sin(t*2.2),1.52
    o,q=corte(p) if p is not None else (None,(-128,-262)); mx,my=en_lana(q)
    jit=2.2*math.sin(t*95) if on else 0
    mrot=(-24+12*math.sin(t*3.1) if mrot is None else mrot)
    CO=(172+.10*(mx-400),925+.12*(my-1000))
    # mano de la máquina = sobre el cuerpo de la máquina
    a=math.radians(mrot); gx,gy=mx+math.sin(a)*150*.95,my-math.cos(a)*150*.95
    toL=lambda X,Y:((X-lx)/ls,(Y-ly)/ls)
    izq=toL(gx,gy) if maq else (-104,300); tx,ty=905+telvib,930+4*math.sin(t*2.2+1)+telvib*.5
    d=der or toL(tx,ty+70)
    with tr(c,lx,ly,ls):
        torso(c); brazo(c,1,d,codo=(150,280) if not der else None)
        if maq: e=toL(*CO); manga(c,(-74,176),((-74+e[0])/2-10,(176+e[1])/2+30),e)
    if mano_tel[0]:
        tel(c,tx,ty,.62,telrot+telvib*.8,telchat,brillo=brillo)
    with tr(c,lx,ly,ls):
        pata(c,*d,27,1 if mano_tel[0] else 0,rot=-80)
    lion(c,lx,ly,ls,cara,rot,hdx,0,cuerpo=False,sq=sq)
    ov_c=[o] if o is not None else []
    if cortes: ov_c+=cortes
    oveja(c,*OV,t,ojos,parp,boca,ov_c or None,orejas=orejas,ceja=ceja,lagrima=lagrima,ry=lana_ry)
    if maq:
        with tr(c,lx,ly,ls): e=toL(*CO); manga(c,e,((e[0]+izq[0])/2-6,(e[1]+izq[1])/2-26),izq,True)
        maquina(c,mx+jit,my,.95,mrot,t,on)
        pata(c,gx,gy,40,1,rot=90+mrot)
    return (tx,ty),(mx,my)
def chat_in(ts,nombre='Clienta nueva'):
    def f(t):
        def g(c,w,h):
            barra(c,w,nombre,tam=17); y=62
            for s,tt in ts:
                y+=globo(c,s,14,y,17,maxw=130,p=pr(t,tt,tt+.22))+12
        return g
    return f
MSG=[("Hola, ¿tienes cita hoy?",.9),("¿O mañana?",1.5),("¿Holaaa?",2.1)]
def onda(c,x,y,t,t0,col=0x9CF5C8,n=3,R=260):
    for k in range(n):
        d=t-t0-k*.14
        if 0<d<.6: c.drawCircle(x,y,60+R*eo(d/.6),P(C(col,.8*(1-d/.6)),stroke=10*(1-d/.6)+1))

# ================= ESCENAS =================
def s1(c,t):
    # 0 -> 4.65
    ding=.95
    if t<ding: p=lerp(.03,.27,pr(t,0,ding)); cara='abajo'; oj=(0,-.8); pa=.2; bo='sonrisa'
    else:
        p=lerp(.27,.80,io(pr(t,ding+.25,4.3))); cara='cel' if t<2.9 or t>3.9 else 'cel_feliz'; oj=(math.sin(t*3)*.4,-1); pa=0 if t>1.5 else .15; bo='o' if t>1.5 else 'sonrisa'
        if t>2.7: bo='mal'
    z=lerp(1.34,1.0,eio(pr(t,0,1.3)))+.05*pr(t,1.3,4.65); ax,ay=shake(t,7*max(0,1-abs(t-ding-.1)*3)+5*pr(t,2.55,2.6)*(1-pr(t,2.6,3.1)))
    cx=lerp(560,560,1)+ax; cy=lerp(1090,960,eio(pr(t,0,1.3)))+ay
    vib=6*math.sin(t*120)*(1 if any(a<t<a+.35 for a in(ding,1.6,2.25,3.1)) else 0)
    with cam(c,cx,cy,z,rot=-1.2*math.sin(t*.9)):
        with cam(c,W/2+(cx-540)*.0,H/2,1.0): salon(c,20*math.sin(t*.5))
        polvo(c,t)
        T,M=grupo(c,t,p,cara,rot=lerp(-4,9,back(pr(t,ding,ding+.35))),hdx=lerp(0,10,pr(t,ding,ding+.3)),ojos=oj,parp=pa,boca=bo,telvib=vib,brillo=.25+.5*(t>ding),telchat=chat_in([(a,b) for a,b in MSG])(t),orejas=-14*pr(t,1.5,1.7),ceja=1 if t>1.5 else 0,mrot=-22+(20*math.sin(t*5) if t>ding else 0))
        for a in(ding,1.6,2.25): onda(c,*T,t,a)
        mechones(c,t,0,*M,n=13)
    p=back(pr(t,3.62,3.92)); 
    if t>3.62: insignia(c,'×2',250+shake(t,6*(1-pr(t,3.7,4.1)))[0],1010,230,0xFFD08A,0xF0641F,esc=p*(1+.03*math.sin(t*9)),rot=-8,gl=0xFF7A2A)
    if t>3.75: 
        with capa(c,pr(t,3.75,3.9)): text(c,'errores',250,1206,58,stroke=11,scol=C(0x1C1130))
def s2(c,t):
    # 4.65 -> 8.25  celular grande con cronómetro
    u=t-4.65; salon(c,-60-u*22,5); c.drawRect(skia.Rect.MakeWH(W,H),P(C(0x1A0F33,.45)))
    polvo(c,t,seed=4)
    t3=7.0; falta=3-3*pr(t,5.0,8.0); n=max(1,math.ceil(falta))
    z=lerp(1.12,1.0,eo(pr(u,0,.6)))+.08*pr(t,5,8.2)
    with cam(c,W/2,H/2,z,rot=2.0*math.sin(t*1.1)):
        glow(c,540,960,760,0x5FE8B0,.35)
        R=455; c.drawCircle(540,960,R,P(C(0x140A24,.55),stroke=44))
        col=0x5FE8B0 if falta>2 else (0xFFC04A if falta>1 else 0xFF5A4A)
        c.drawArc(skia.Rect.MakeLTRB(540-R,960-R,540+R,960+R),-90,-360*falta/3,False,P(C(col),stroke=34)); 
        c.drawArc(skia.Rect.MakeLTRB(540-R,960-R,540+R,960+R),-90,-360*falta/3,False,P(C(col,.5),stroke=60,blur=24))
        vib=7*math.sin(t*120)*(1 if any(a<t<a+.3 for a in(5.0,5.9,6.8)) else 0)
        def ch(c,w,h):
            barra(c,w,'Clienta nueva',tam=17); y=62
            for s,a,m in(("Hola, ¿tienes cita hoy?",3,0),("¿O mañana?",5.0,0),("¿Holaaa?",5.9,0),("¿Cuánto vale?",6.8,0)): y+=globo(c,s,14,y,18,maxw=135,p=pr(t,a,a+.22))+13
            if t>7.2: 
                q=rr(10,h-52,w-10,h-12,20); c.drawPath(q,P(C(0xFFFFFF))); text(c,'Hola, sí te'[:int((t-7.2)*14)],26,h-26,17,C(0x2A1A3A),n='poppins-600',al='l')
        tel(c,540+vib,975,1.72,-5+4*math.sin(t*1.6),ch,brillo=.35)
        with tr(c,540,1330,1): 
            pata(c,0,40,74,1,rot=-6); q=skia.Path(); q.moveTo(20,100); q.quadTo(60,300,140,760); c.drawPath(q,P(OUT,stroke=172)); c.drawPath(q,P(0xFFFFFFFF,shader=lin(-60,0,200,0,[C(0x2F4F8E),C(0x16264E)]),stroke=158)); pata(c,0,40,74,1,rot=-6)
    for k in(3,2,1):
        a=8.0-k
        if a<=t<a+1.0+(k==1)*.4: 
            s=spring(t-a,2.4,9); insignia(c,str(k),846,690,210,0xFFFFFF if k>1 else 0xFFC0A8,col,esc=s,rot=7*(1-s)+6,gl=col)
    # abajo: el copete sigue solo, con la máquina sin rumbo
    y=lerp(2300,1905,eo(pr(u,.15,.8)))
    with tr(c,300,y,1.02,rot=2*math.sin(t*3)):
        q=smooth([(-250,-150),(-150,-140),(-90+0,-60),(0,-150)]); m=skia.PathMeasure(q,False); o=skia.Path(); g=pr(t,5.0,8.3); m.getSegment(0,max(1,m.getLength()*g),o,True); pos,_=m.getPosTan(m.getLength()*g)
        lana(c,t,[smooth([(-40,-268),(-44,-200),(-40,-120),(-20,-80),(120,-110),(190,-20)]),o]); maquina(c,pos.x(),pos.y(),.95,-24+20*math.sin(t*4),t)
    mechones(c,t,5,160,1720,n=9,seed=8)
def cabeza_portal(c,t):
    # 8.25 -> 11.05  entramos a la cabeza de Lion
    u=pr(t,8.25,11.05)
    z=lerp(1.0,1.65,io(pr(t,8.25,9.9)))*(1+3.4*ei(pr(t,9.9,11.05))); cx=lerp(560,600,io(pr(t,8.25,9.9))); cy=lerp(900,716,io(pr(t,8.25,9.9)))
    with cam(c,cx,cy,z,rot=3*math.sin(t*1.3)*(1-u)):
        salon(c,0); polvo(c,t)
        cara='cel' if t<8.9 else ('pena2' if t<9.5 else 'sorprendido')
        grupo(c,t,.80,cara,rot=5*math.sin(t*2),ojos=(0,-1),parp=.0,boca='mal',brillo=.4,telchat=chat_in([(a,-1) for a,b in MSG])(t),ceja=1)
        r=0 if t<9.15 else 62*back(pr(t,9.15,9.5))+420*ei(pr(t,10.1,11.05))
        if r>1:
            X,Y=600,668
            glow(c,X,Y,r*2.3,0xFFB04A,.9)
            c.save(); c.clipPath(el(X,Y,r,r),doAntiAlias=True)
            with tr(c,X,Y,lerp(.16,.30,pr(t,10.1,11.05))): 
                c.translate(-W/2,-H/2); mundo(c,11.05,mini=True)
            c.restore(); c.drawCircle(X,Y,r,P(C(0xFFE3A0),stroke=7)); 
            for k in range(3):
                d=(t*1.1+k/3)%1; c.drawCircle(X,Y,r+90*d,P(C(0xFFD27A,.7*(1-d)),stroke=4))
# --- dentro de la cabeza
def f_mente(c):
    w,h=2600,2300
    c.drawRect(skia.Rect.MakeWH(w,h),P(0xFFFFFFFF,shader=lin(0,0,0,h,[C(0x1B1140),C(0x3C2170),C(0x8A3B7E),C(0xE0785F)],[0,.3,.6,.85])))
    r=random.Random(4)
    for i in range(130): c.drawCircle(r.random()*w,r.random()*1200,1+r.random()*4,P(C(0xFFE8C0,.3+r.random()*.6)))
    # neuronas
    N=[(r.random()*w,300+r.random()*800) for _ in range(26)]
    for i,a in enumerate(N):
        for b in N[i+1:]:
            if math.dist(a,b)<340: c.drawPath(smooth([a,((a[0]+b[0])/2+30,(a[1]+b[1])/2-30),b]),P(C(0xB98AF0,.28),stroke=4))
    for x,y in N: glow(c,x,y,60,0xC9A0FF,.8); c.drawCircle(x,y,9,P(C(0xF4E6FF)))
def f_pliegues(col1,col2,seed):
    def f(c):
        r=random.Random(seed); p=skia.Path(); p.addRect(skia.Rect.MakeLTRB(0,330,2600,1300)); x=0
        while x<2600:
            q=r.uniform(110,190); p=skia.Op(p,el(x+q*.8,330,q,q*r.uniform(.8,1.15)),skia.PathOp.kUnion_PathOp); x+=q*1.45
        sh(c,p,lin(0,130,0,1300,[C(col1),C(col2)]),w=6,out=C(0x3A1450))
        c.save(); c.clipPath(p,doAntiAlias=True)
        for i in range(26):
            x,y=(i%9)*300+r.uniform(-40,60),300+(i//9)*260+r.uniform(-50,50); k=r.choice([-1,1]); e=r.uniform(.9,1.35)
            q=[(0,0),(60,-70),(150,-60),(170,30),(100,70),(110,130),(200,140)]; q=[(x+k*u*e,y+v*e) for u,v in q]
            c.drawPath(smooth(q),P(C(0x5A1E58,.32),stroke=20)); c.drawPath(smooth([(u,v-9) for u,v in q]),P(C(0xFFD8E0,.22),stroke=7))
        c.restore()
    return f
def loopx(c,im,off,y,w,h):
    k=int(off//w); x=-(off%w)-w
    while x<4200:
        c.save(); c.translate(x-1500,y)
        if k%2: c.translate(w,0); c.scale(-1,1)
        dimg(c,im,0,0,w,h); c.restore(); x+=w; k+=1
VIA=1290
def mundo(c,t,mini=False):
    """vagones: loco en X=0, van hacia la derecha; el mundo corre hacia la izquierda"""
    v=t*430
    ding=cuando('mensaje'); golpe=ding+.62; se=cuando('vagón')
    # cámara: loco -> vagones -> abierto
    tc,tr_,te=cuando('corto'),cuando('reviso'),cuando('emparejo')
    K=[(11.0,-420,1.22),(11.55,60,1.12),(12.6,40,1.0),(tc,-390,1.24),(tr_,-770,1.24),(te,-1150,1.24),(te+.75,-1150,1.24),(ding+.1,-560,.70),(golpe,-600,.72),(golpe+.8,-720,.86),(18.4,-640,.66),(19.3,-640,.60)]
    x,z=K[0][1:]
    for (a,xa,za),(b,xb,zb) in zip(K,K[1:]):
        if a<=t<b or (b==K[-1][0] and t>=b):
            q=eio(pr(t,a+max(0,(b-a)-.55) if b-a>.9 else a,b)); x,z=lerp(xa,xb,q),lerp(za,zb,q)
    if mini: x,z=-420,.85
    ax,ay=shake(t,34*(t>golpe)*math.exp(-(t-golpe)*4) if t>golpe else 0); x+=ax/z; 
    bg=cache('mente',2600,2300,f_mente,.7); dimg(c,bg,-400-(v*.05)%600,-150,2200-(v*.05)%600,2150)
    with cam(c,W/2,1100,lerp(1,z,.45),at=(W/2,1100+ay)):
        loopx(c,cache('p1',2600,1300,f_pliegues(0xB85A9A,0x6B2C78,3),.6),v*.22+x*.3,800,2600,1300)
        for k in range(5):   # engranajes
            gx=((k*760-v*.32)%3800)-1200; gy=930+60*math.sin(k*2); g=130+30*(k%2)
            with tr(c,gx,gy,1,rot=t*(40 if k%2 else -40)): 
                p=el(0,0,g,g)
                for q in range(10): 
                    m=skia.Matrix(); m.setRotate(q*36); b=rr(-26,-g-30,26,-g+20,8); b.transform(m); p=skia.Op(p,b,skia.PathOp.kUnion_PathOp)
                p=skia.Op(p,el(0,0,g*.42,g*.42),skia.PathOp.kDifference_PathOp); sh(c,p,lin(0,-g,0,g,[C(0xFFC46B),C(0xC9521A)]),w=6,out=C(0x4A1A40))
    with cam(c,x,1130,z,rot=-1.6+.8*math.sin(t*1.2),at=(W/2,1130+ay)):
        loopx(c,cache('p2',2600,1300,f_pliegues(0xE8789A,0x8A2F70,9),.6),v*.55-3000,VIA-190,2600,1500)
        # vía
        c.drawRect(skia.Rect.MakeLTRB(-3600,VIA+36,3000,VIA+70),P(C(0x3A1430)))
        for k in range(70):
            xx=((k*92-v)%6440)-3500; sh(c,rr(xx,VIA+44,xx+54,VIA+86,6),lin(0,VIA+44,0,VIA+86,[C(0xA8653A),C(0x5B2C1E)]),w=4)
        c.drawRect(skia.Rect.MakeLTRB(-3600,VIA+30,3000,VIA+44),P(C(0xF2E6FF))); c.drawRect(skia.Rect.MakeLTRB(-3600,VIA+44,3000,VIA+49),P(OUT))
        bob=lambda k:4*math.sin(t*13+k)
        for k in range(9):   # humo
            d=((t*1.6+k/3)%3)/3; c.drawCircle(125-620*d,VIA-340-190*d+20*math.sin(k*3+t),30+100*d,P(C(0xFFF0E6,.75*(1-d)),blur=4+10*d))
        cz='decidido' if t<golpe else 'susto'
        loco(c,0,VIA+bob(0),t,cz)
        W3=[(-390,(0x3FC1B0,0x15787A),lambda c:ic_tijera(c,t),'CORTO',tc),(-770,(0x7F9BE8,0x3A4AA0),lambda c:ic_ojo(c,t),'REVISO',tr_),(-1150,(0xF2A03E,0xB0501A),lambda c:ic_peine(c,t),'EMPAREJO',te)]
        for i,(xx,co,ic,et,tt) in enumerate(W3):
            s=1+.12*math.exp(-max(0,t-tt)*5)*math.sin(max(0,t-tt)*22) if t>tt else 1
            if i==1 and t>golpe:
                # hueco
                d=t-golpe; pul=.5+.5*math.sin(t*10)
                if d>.55:
                    c.drawPath(rr(xx-150,VIA-262,xx+150,VIA-30,34),P(C(0xFF4A4A,.12+.14*pul))); 
                    pp=P(C(0xFF6A5A,.6+.4*pul),stroke=9); pp.setPathEffect(skia.DashPathEffect.Make([34,24],t*60)); c.drawPath(rr(xx-150,VIA-262,xx+150,VIA-30,34),pp); text(c,'?',xx,VIA-90,170,C(0xFF7A66),stroke=16,scol=C(0x3A1020))
                continue
            vagon(c,xx,VIA+bob(i+1),0,co,ic,et,t,s,luz=.8*math.exp(-max(0,t-tt)*2) if t>tt else 0)
        # el mensaje cae
        if ding-.05<t:
            q=pr(t,golpe-.24,golpe); yy=lerp(VIA-660,VIA-330,ei(q))+14*math.sin(t*50)*(1-q)*(t<golpe); en=back(pr(t,ding,ding+.2)); xx=-770; d=max(0,t-golpe); yy-=520*d-900*d*d*.9 if d else 0; xx+=-260*d
            if d<1.5:
                with tr(c,xx,yy,1.5*en,rot=-8+d*170):
                    b=rr(-175,-92,175,92,46); b=skia.Op(b,poly([(-120,70),(-150,150),(-50,84)]),skia.PathOp.kUnion_PathOp); glow(c,0,0,320,0x7CF0B8,.55)
                    sh(c,b,lin(0,-92,0,92,[C(0x8CF5C0),C(0x2FB57E)]),w=8,shadow=(0,14,22,.4)); shine(c,b,-90,-70,170,.4)
                    for k in range(3): sh(c,el(-80+k*80,6*math.sin(t*12+k),23,23),C(0xFFFFFF),w=5)
                    sh(c,el(168,-88,40,40),rad(158,-98,50,[C(0xFF8A7A),C(0xE02E2E)]),w=6); text(c,'1',168,-68,54)
        if t>golpe:
            d=t-golpe; i=1
            xx,yy=-770-120*d,VIA-560*d+900*d*d*.55; 
            if d<2.4: vagon(c,xx,yy,-d*150,(0x7F9BE8,0x3A4AA0),lambda c:ic_ojo(c,t),'REVISO',t,1+1.05*d)
            r=random.Random(3)
            for k in range(34):   # chispas
                a=r.uniform(-math.pi,0); sp=r.uniform(300,1300); q=d/1.0
                if q<1: px,py=-770+math.cos(a)*sp*d,VIA-60+math.sin(a)*sp*d+900*d*d; c.drawLine(px,py,px-math.cos(a)*50*(1-q),py-(math.sin(a)*sp+1800*d)*.05*(1-q),P(C(0xFFD27A if k%2 else 0xFF8A3A),stroke=11*(1-q)+1))
            if d<.16: glow(c,-770,VIA-160,900,0xFFF0C0,1-d/.16)
def s4(c,t):
    mundo(c,t); im=cache('p3',2600,1300,f_pliegues(0x6B2C78,0x2A1048,21),.6)
    with capa(c,1,(7,7)): g=cuando('mensaje')+.62; loopx(c,im,t*820-1500,1330+14*math.sin(t*2)+560*(1-eo(pr(t,11.0,11.6)))+560*eio(pr(t,g-.1,g+.4))*(1-eio(pr(t,g+1.7,g+2.3))),2600,1300)
    vineta(c,.5)
# --- la prueba
def f_lab(c):
    c.drawRect(skia.Rect.MakeWH(W,H),P(0xFFFFFFFF,shader=rad(540,960,1300,[C(0x2F4F8E),C(0x1A2A5C),C(0x0D1230)],[0,.5,1])))
    for k in range(13): c.drawLine(k*90,0,k*90,H,P(C(0x9CC0FF,.06),stroke=2))
    for k in range(22): c.drawLine(0,k*90,W,k*90,P(C(0x9CC0FF,.06),stroke=2))
_g=random.Random(12); GENTE=[(_g.choice([0xFFB04A,0x3FC1B0,0xFF8A7A,0xFFF0D0,0x7F9BE8]),_g.random()) for _ in range(300)]
def gente(c,t,t0):
    n=0
    for i in range(300):
        col,r=GENTE[i]; k,f=i%15,i//15; d=t-t0-(abs(k-7)+abs(f-9.5))*.055
        if d<=0: continue
        n+=1; s=back(min(1,d/.3)); x,y=113+k*61,592+f*52
        y+=6*math.sin(t*4+k*.5+f*.4)
        with tr(c,x,y,s):
            c.drawCircle(0,-9,10.5,P(C(col))); p=skia.Path(); p.addArc(skia.Rect.MakeLTRB(-19,4,19,40),180,180); p.close(); c.drawPath(p,P(C(col)))
    return n
def s5(c,t):
    dimg(c,cache('lab',W,H,f_lab,.7),0,0,W,H)
    ta,tb,tc=22.15,26.35,29.8
    if t<ta+.35:
        o=pr(t,ta,ta+.35)
        with cam(c,W/2,H/2,lerp(1.14,1.0,eo(pr(t,19.0,20.2)))*(1+.8*ei(o)),rot=2*math.sin(t)):
            with capa(c,1-o): 
                n=gente(c,t,19.1)
                p=back(pr(t,cuando('trescientas')-.05,cuando('trescientas')+.25)); 
                if p>0: insignia(c,str(min(300,int(300*eo(pr(t,cuando('trescientas'),cuando('trescientas')+.7))))),540,1090,300,0xBFF5E8,0x3FC1B0,esc=p,gl=0x3FC1B0,rot=-4); 
    if t>=ta:
        i=pr(t,ta,ta+.4); 
        for (a,b,seg,n,mul,c1,c2,wn,wm) in((ta,tb,'2,8 s',2,'×2',0xFFD08A,0xF0741F,'tres segundos','el doble de'),(tb,tc,'4,4 s',3,'×3',0xFF9A80,0xE02E2E,'cuatro','el triple')):
            if not(a<=t<b+.3): continue
            q=eo(pr(t,a,a+.4)); s=ei(pr(t,b,b+.3)); 
            with capa(c,1-s*(b<29)):
              with cam(c,W/2,H/2,1+.03*pr(t,a,b),rot=1.2*math.sin(t*1.4)):
                c.translate((1-q)*900-s*900*(b<29),0)
                # tarjeta: sin interrupción
                y0=640; k=rr(60,y0-120,1020,y0+120,48); sh(c,k,lin(0,y0-120,0,y0+120,[C(0x24407A),C(0x16264E)]),w=4,out=C(0x6F9BE0),shadow=(0,10,24,.4))
                with cam(c,0,0,1,at=(0,0)): oveja(c,200,y0+44,.32,t,(0,0),.2,'sonrisa',[smooth([(-40,-268),(-44,-200),(-40,-140)])],cuerpo=False)
                text(c,'Sin interrupciones',330,y0-14,46,al='l'); text(c,'errores normales',330,y0+44,38,C(0xB8D0F5),n='poppins-600',al='l')
                # con interrupción
                m=t>=cuando('el doble',1)-.05 if n==2 else t>=cuando('el triple')-.05; tm=(cuando('el doble',1) if n==2 else cuando('el triple'))-.05
                k=rr(60,820,1020,1500,60); ax,ay=shake(t,12*math.exp(-(t-tm)*5) if m else 0); c.translate(ax,ay)
                sh(c,k,lin(0,820,0,1500,[C(c2,.9),C(0x3A1238)]),w=5,out=C(c1),shadow=(0,14,30,.5)); shine(c,k,300,860,560,.18)
                tn=cuando('tres segundos',1) if n==2 else cuando('cuatro')
                tel(c,170,950,.34,-10+6*math.sin(t*40)*(tn<t<tn+.5),chat_in([("Hola, ¿cita?",0),("¿Hoy?",0)])(t),brillo=.5)
                text(c,'Interrupción de',270,918,42,C(0xFFE9D8),n='poppins-600',al='l')
                pz=back(pr(t,tn-.1,tn+.2)); 
                if pz>0: 
                    with tr(c,270,1000,pz): text(c,seg.replace(' s',' segundos'),0,18,76,al='l')
                for j in range(n):
                    d=tm+j*.13-.1; e=back(pr(t,d,d+.25)); xs=(320,760) if n==2 else (225,540,855)
                    if e>0: oveja(c,xs[j],1312+10*math.sin(t*5+j),(.52 if n==2 else .43)*e,t+j,(0,-.6),.0,'mal' if j%2 else 'o',[corte(.8)[0]]+([corte2()] if j else []),cuerpo=False,ceja=1,rot=5*math.sin(t*6+j*2))
                seg_n=float(seg[:3].replace(',','.')); dn=tn+.15; v=seg_n*pr(t,dn,tm-.12)
                if t<tm: 
                    e=back(pr(t,a+.25,a+.5))*(1-pr(t,tm-.1,tm)); 
                    if e>0:
                        with tr(c,540,1275,e): 
                            c.drawCircle(0,0,172,P(C(0x1C0A20,.55),stroke=34)); o=skia.Rect.MakeLTRB(-172,-172,172,172); c.drawArc(o,-90,360*v/seg_n,False,P(C(c1),stroke=30)); c.drawArc(o,-90,360*v/seg_n,False,P(C(c1,.6),stroke=50,blur=18)); text(c,f'{v:.1f}'.replace('.',','),0,30,104); text(c,'segundos',0,82,34,n='poppins-600')
              if m: insignia(c,mul,540,1555,260,c1,c2,esc=back(pr(t,tm,tm+.25))*(1+.03*math.sin(t*10)),rot=-5,gl=c2)
    if t>22.6:
        with capa(c,pr(t,22.6,23)*(1-pr(t,29.5,29.8))): 
            text(c,'Altmann, Trafton y Hambrick (2014)',540,1756,29,C(0xC8D8F5),n='poppins-600'); text(c,'estudiantes, tarea por pasos en computador',540,1796,29,C(0x9FB6E0),n='poppins-600')
    vineta(c,.45)
# --- la oveja quedó así
def s6(c,t):
    tb=cuando('bueno'); q=eio(pr(t,tb-.15,tb+.45)); z=lerp(2.05,1.02,q); cy=lerp(1330,1010,q); cx=lerp(520,548,q)
    z*=1+.05*pr(t,29.8,31); 
    tq=32.35
    with cam(c,cx,cy,z,rot=lerp(-3,1.5*math.sin(t*2),q)):
        salon(c,0)
        if q>.3:
            for k in range(16):
                a=k*math.pi/8+t*.25; c.drawPath(poly([(520,1080),(520+1700*math.cos(a),1080+1700*math.sin(a)),(520+1700*math.cos(a+.17),1080+1700*math.sin(a+.17))]),P(C(0xFFE0A0,.10*q)))
        bl=1 if (30.35<t<30.47 or 30.75<t<30.87) else (.34 if t>31.6 else 0.05)
        cara='pena' if t<32.2 else 'pena2'
        lx=600
        grupo(c,t,1.0,cara,mano_tel=(0,),hy=-45,ojos=(0 if t<31.3 else .0,-.9 if 31<t<32 else 0),parp=bl,boca='plana' if t>31 else 'mal',maq=False,cortes=[corte2(),smooth([(-250,-60),(-180,-90),(-230,20)])],rot=6*math.sin(t*2.4),lagrima=pr(t,31.9,33.3)*1.6 if t>31.9 else 0,orejas=lerp(0,16,pr(t,31.2,31.6)),der=(118,110),on=False,ceja=0)
        # último mechón que se cae
        if t>31.2:
            d=max(0,t-tq); y=en_lana((0,-330))[1]
            with tr(c,455+30*math.sin(d*6),895+240*d*d+110*d,1.1,rot=d*140): 
                if d<1.6: sh(c,lana_path(0,44,38,7,18,amp=0),rad(-10,-14,90,[C(0xFFFDF6),C(0xE3CDAE)]),w=6)
    vineta(c,.5)
# --- celular boca abajo
def f_mesa(c):
    w,h=1300,2200
    c.drawRect(skia.Rect.MakeWH(w,h),P(0xFFFFFFFF,shader=lin(0,0,w,h,[C(0xE9A05E),C(0xB8622F),C(0x7A3420)])))
    r=random.Random(2)
    for k in range(6): c.drawRect(skia.Rect.MakeLTRB(0,k*370,w,k*370+9),P(C(0x5B2414,.6)))
    for k in range(60):
        x,y=r.random()*w,r.random()*h; c.drawPath(smooth([(x,y),(x+120,y+8),(x+260,y-5),(x+400,y+4)]),P(C(0x6B2C18,.18),stroke=5))
    glow(c,250,300,1000,0xFFE0A0,.5)
    with tr(c,1020,760,1.25,rot=24): 
        p=rr(-60,-240,60,-130,20); sh(c,rr(-58,-230,-10,230,16),C(0x2F4F8E),w=6,shadow=(8,14,14,.4))
        for k in range(24): sh(c,rr(-12,-214+k*18,62,-204+k*18,4),C(0x2F4F8E),w=3)
    maquina(c,180,1690,1.25,-150,0,False)
def s7(c,t):
    fl=cuando('boca abajo')-.05; q=eio(pr(t,fl,fl+.42)); g=math.cos(q*math.pi); tierra=fl+.44
    z=1+.05*pr(t,33.4,37.4)+.10*math.sin(q*math.pi); ax,ay=shake(t,16*math.exp(-(t-tierra)*7) if t>tierra else 0)
    with cam(c,W/2+ax,H/2+ay,z,rot=-2+3*pr(t,33.4,37.4)):
        dimg(c,cache('mesa',1300,2200,f_mesa,.7),-110,-140,1190,2060)
        X,Y=520,1010; alt=math.sin(q*math.pi)
        c.drawPath(rr(X-250-alt*60,Y-410+alt*120,X+270+alt*90,Y+450+alt*170,60),P(C(0x2A0E0A,.5-.2*alt),blur=26+30*alt))
        vib=5*math.sin(t*120)*(1 if any(a<t<a+.3 for a in(33.6,34.3)) else 0)
        esc=2.0*(1+.16*alt)
        def ch(c,w,h):
            barra(c,w,'Clienta nueva',tam=17); y=62
            for s,a in(("Hola, ¿tienes cita?",0),("¿Hoy puedes?",33.6),("¿Holaaa?",34.3)): y+=globo(c,s,14,y,18,maxw=135,p=pr(t,a,a+.2))+13
        tel(c,X+vib,Y-alt*70,esc,-6+3*alt,ch,sx=max(.03,abs(g)),espalda=g<0,brillo=.4*(g>0))
        if t>tierra: 
            onda(c,X,Y,t,tierra,0xFFF0C8,3,560)
        # mano
        hq=eo(pr(t,33.5,34.5)); sale=ei(pr(t,tierra+.35,tierra+.95)); mx=lerp(1350,X+215-150*math.sin(q*math.pi),hq)+sale*700; my=lerp(1700,Y+230,hq)+sale*520
        pth=skia.Path(); pth.moveTo(mx+30,my+20); pth.quadTo(mx+260,my+160,mx+520,my+620); c.drawPath(pth,P(OUT,stroke=196)); c.drawPath(pth,P(0xFFFFFFFF,shader=lin(mx,my,mx+300,my+300,[C(0x2F4F8E),C(0x16264E)]),stroke=180)); pata(c,mx,my,92,1,rot=-62)
    if t>tierra+.1:
        s=spring(t-tierra-.1,2.4,8)
        with tr(c,830,650,s*1.0,rot=8*(1-s)): glow(c,0,0,250,0x5FE88A,.6); sh(c,el(0,0,104,104),rad(-30,-40,170,[C(0x9CF5A8),C(0x1F9A54)]),w=9,shadow=(0,12,18,.4)); c.drawPath(smooth([(-46,4),(-14,38),(50,-36)]),P(C(0xFFFFFF),stroke=24))
    vineta(c,.45)
# --- entre cita y cita
def s8(c,t):
    c.drawRect(skia.Rect.MakeWH(W,H),P(0xFFFFFFFF,shader=lin(0,0,0,H,[C(0x0F5A60),C(0x178A80),C(0x5FC79A)]))); polvo(c,t,seed=6)
    te=cuando('entre cita')-.05; q=eio(pr(t,37.4,38.3)); 
    with cam(c,W/2,lerp(820,1010,q),lerp(1.12,1.0,q),rot=1.4*math.sin(t*1.7)):
        k=rr(90,520,990,1560,56); sh(c,k,lin(0,520,0,1560,[C(0xFFFBF2),C(0xF2E2C8)]),w=8,shadow=(0,20,36,.45))
        sh(c,rr(90,520,990,640,56),lin(0,520,0,640,[C(0xFFB04A),C(0xF0741F)]),w=8); text(c,'Tu agenda de hoy',540,602,54)
        for i in range(6): c.drawLine(290,690+i*150,950,690+i*150,P(C(0xD9BFA0,.7),stroke=3))
        def cita(y,h_,hora,quien,col,i):
            e=back(pr(t,37.35+i*.18,37.65+i*.18)); text(c,hora,190,y+58,40,C(0x5B3420))
            if e>0:
                with tr(c,620,y+h_/2,e):
                    b=rr(-330,-h_/2,330,h_/2,30); sh(c,b,lin(0,-h_/2,0,h_/2,[C(col[0]),C(col[1])]),w=6,shadow=(0,6,10,.3)); shine(c,b,-200,-80,260,.25); oveja(c,-232,38,.27,t,(0,0),.1,'sonrisa',cuerpo=False,forma='c' if i else None); text(c,quien,-120,-2,46,al='l'); text(c,'Corte',-120,46,36,C(0xFFFFFF,.85),n='poppins-600',al='l')
        cita(680,210,'10:00','Nube',(0x7F9BE8,0x3A4AA0),0); cita(1250,210,'11:00','Copito',(0xE0708F,0x8A2F70),1)
        e=back(pr(t,te,te+.28)); 
        if e>0:
            pu=.5+.5*math.sin(t*8); glow(c,620,1070,430*e,0x5FE88A,.5+.2*pu)
            with tr(c,620,1070,e): 
                b=rr(-330,-130,330,130,30); sh(c,b,lin(0,-130,0,130,[C(0x7CF0A0),C(0x1F9A54)]),w=7,shadow=(0,10,16,.35)); shine(c,b,-200,-120,280,.35); text(c,'Aquí sí',-90,-4,60,al='l'); text(c,'contestas',-90,56,48,al='l',n='poppins-600')
                tel(c,-215,-16,.52,-10+5*math.sin(t*20)*(t<te+.6),chat_in([("Hola, ¿cita?",0),("¡Claro!",te+.4)])(t),brillo=.3)
            text(c,'10:45',190,1030,40,C(0x1F7A44))
    vineta(c,.35,0x04282A)
# --- responde solo
def s9(c,t):
    tr1=cuando('whatsapp',1)-.05; ta=cuando('la cita anotada')-.05
    salon(c,-30*math.sin(t*.4),5)
    u=t-40.0
    with cam(c,W/2,H/2,1.0+.05*pr(t,40,45.4),rot=-1+1.6*math.sin(t*.9)):
        polvo(c,t,seed=9)
        # Lion trabajando tranquilo, atrás
        with tr(c,-150+30*eo(pr(u,0,.7)),170,.80): grupo(c,t,None,parpadea(t,'abajo'),mano_tel=(0,),ojos=(.2,-.3),parp=.45+.05*math.sin(t*2),boca='sonrisa',mrot=-20+10*math.sin(t*6),der=(118,150))
        mechones(c,t,40,270,860,n=8,seed=5)
        x=lerp(1500,735,back(pr(u,.05,.55),1.2))
        def ch(c,w,h):
            barra(c,w,'Tu negocio',tam=17); c.save(); y=60; dy=0
            L=[("Hola, ¿tienes cita hoy?",40.5,0),("¡Hola! Sí: 4:00 o 5:30. ¿Cuál te sirve?",tr1-.1,1),("A las 4:00",tr1+.75,0),("Listo, te espero hoy a las 4:00",ta-.35,1)]
            for s,a,m in L: y+=globo(c,s,w-12 if m else 12,y,16.5,bool(m),pr(t,a,a+.22),maxw=132)+10
            c.restore()
        esc=1.62; tel(c,x,1010+8*math.sin(t*1.8),esc,4+1.5*math.sin(t*1.3),ch,brillo=.4)
        # avatar de Lion con diadema en el celular
        s=spring(t-tr1+.1,2.2,7)
        if s>0: 
            with tr(c,x-190,1290,s): 
                glow(c,0,0,190,0xFFB04A,.6); sh(c,el(0,0,98,98),rad(-20,-30,150,[C(0x3FC1B0),C(0x0F5A60)]),w=8,shadow=(0,10,16,.4)); c.save(); c.clipPath(rr(-98,-160,98,98,97)); dimg(c,img(A+('hablando' if int(t*7)%2 and tr1<t<tr1+1.0 else 'neutral')+'.png'),-104,-116,104,94); c.restore()
        # la cita queda anotada
        if t>ta:
            e=eio(pr(t,ta,ta+.45)); r=pr(t,ta+.45,ta+.6); X=lerp(x,540,e); Y=lerp(1150,1500,e); zz=lerp(.5,1.0,e)*(1+.10*math.sin(r*math.pi)); 
            glow(c,X,Y,480*zz,0x5FE88A,.45)
            with tr(c,X,Y,zz,rot=lerp(20,-3,e)):
                b=rr(-400,-118,400,118,40); sh(c,b,lin(0,-118,0,118,[C(0xFFFBF2),C(0xF2E2C8)]),w=8,shadow=(0,18,28,.5)); sh(c,rr(-400,-118,-190,118,40),lin(0,-118,0,118,[C(0xFFB04A),C(0xF0741F)]),w=8); text(c,'4:00',-295,8,72); text(c,'hoy',-295,62,42,n='poppins-600')
                text(c,'Cita anotada',-160,-10,58,C(0x3A2416),al='l'); text(c,'Clienta nueva · Corte',-160,50,38,C(0x8A6244),n='poppins-600',al='l')
                k=spring(t-ta-.5,2.6,8)
                if k>0: 
                    with tr(c,372,-104,k): sh(c,el(0,0,56,56),rad(-14,-18,90,[C(0x9CF5A8),C(0x1F9A54)]),w=7); c.drawPath(smooth([(-25,2),(-8,21),(27,-19)]),P(C(0xFFFFFF),stroke=14))
    vineta(c,.4)
# --- cierre
def s10(c,t):
    u=t-45.4; salon(c,20,6); 
    for k in range(18):
        a=k*math.pi/9+t*.2; c.drawPath(poly([(540,1050),(540+1700*math.cos(a),1050+1700*math.sin(a)),(540+1700*math.cos(a+.17),1050+1700*math.sin(a+.17))]),P(C(0xFFE0A0,.12)))
    tg=cuando('guía')
    with cam(c,W/2,H/2,lerp(1.1,1.0,eo(pr(u,0,.7)))+.04*pr(t,46,50.6),rot=.8*math.sin(t*1.2)):
        polvo(c,t,40,seed=11)
        cara=('guino_h' if tg<t<tg+.5 else ('hablando' if int(t*7)%2 and t<49 else 'feliz' if t>49 else 'neutral'))
        lx=560+6*math.sin(t*2); 
        lion(c,lx,800+8*math.sin(t*3),1.42,cara,4*math.sin(t*2.6),izq=(-150,170+12*math.sin(t*4)),der=(152,60+20*math.sin(t*9)),t=t)
        oveja(c,280,1255+7*math.sin(t*2.6),.72,t,(.25,-.1),1 if (t%2.3)<.12 else 0,'sonrisa',forma='c',rot=4*math.sin(t*3),capa_col=(0xE0708F,0x8A2F70))
        en=back(pr(u,.5,.95),1.4); oveja(c,lerp(1400,835,en),1300+5*math.sin(t*2+1),.66,t,(-.5,.1),.38,'plana',gorro=True,rot=-3+2*math.sin(t*2))
        # caja de comentario
        s=back(pr(t,tg-.25,tg+.05)); 
        if s>0:
            glow(c,540,1600,620,0xFF9A3A,.5)
            with tr(c,540,1600,s*(1+.015*math.sin(t*6)),rot=-1.5):
                b=rr(-450,-92,450,92,92); sh(c,b,lin(0,-92,0,92,[C(0xFFFFFF),C(0xF6E8D8)]),w=8,shadow=(0,18,30,.5))
                c.save(); c.clipPath(el(-358,0,64,64),doAntiAlias=True); c.drawCircle(-358,0,64,P(C(0x3FC1B0))); oveja(c,-358,26,.2,t,(0,0),.1,'sonrisa',cuerpo=False,forma='c'); c.restore()
                f=font(66); full='GUÍA'; n=int(cl((t-tg+.1)*12,0,4)); x=-270; c.drawString(full[:n],x,24,f,P(C(0xE0661A))); w=f.measureText(full[:n])
                td=cuando('negocio')-.5; neg=('tengo un spa','tengo una barbería','hago uñas')[int(cl((t-td)/1.25,0,2))] if t>td else ''
                if neg: 
                    m=int(cl((((t-td)%1.25) if t<td+2.5 else t-td-2.5)*22,0,len(neg))); f2=font(40,'poppins-600'); c.drawString(neg[:m],x+w+22,18,f2,P(C(0x3A2416))); w+=22+f2.measureText(neg[:m])
                if int(t*2.6)%2: c.drawRect(skia.Rect.MakeLTRB(x+w+8,-36,x+w+14,34),P(C(0xE0661A)))
    vineta(c,.35)

# ================= MONTAJE =================
ESC=[(0,4.65,s1),(4.65,8.25,s2),(8.25,11.0,cabeza_portal),(11.0,19.0,s4),(19.0,29.8,s5),(29.8,33.4,s6),(33.4,37.35,s7),(37.35,40.0,s8),(40.0,45.4,s9),(45.4,DUR+1,s10)]
# transición al entrar a cada escena: tipo, media duración
TRANS={1:'zoom',2:'whip',3:'nada',4:'zoom',5:'zoom',6:'whipv',7:'whipv',8:'whip',9:'zoom'}
D=.17
def cuadro(c,t):
    c.clear(0xFF000000); i=next(k for k,(a,b,_) in enumerate(ESC) if a<=t<b); a,b,f=ESC[i]
    tipo=None; 
    if i>0 and t<a+D: tipo,q,ent=TRANS[i],1-(t-a)/D,True
    elif i+1<len(ESC) and t>b-D: tipo,q,ent=TRANS[i+1],1-(b-t)/D,False
    if tipo in(None,'nada'): f(c,t)
    else:
        g=ei(q)
        if tipo=='zoom':
            z=(1+1.1*g) if not ent else (1+.45*g); 
            with capa(c,1,(14*g,14*g)):
                with cam(c,W/2,H/2,z): f(c,t)
            c.drawRect(skia.Rect.MakeWH(W,H),P(C(0xFFF0D0,.55*g)))
        else:
            v=tipo=='whipv'; s=(1 if ent else -1)*g; dx,dy=(0,s*H*.7) if v else (s*W*.95,0)
            with capa(c,1,(0,60*g) if v else (60*g,0)):
                for k in(-1,0,1):
                    c.save(); c.translate(dx+(0 if v else k*W),dy+(k*H if v else 0)); 
                    if k==0: c.clipRect(skia.Rect.MakeWH(W,H)); f(c,t)
                    else:
                        if v: c.translate(0,H); c.scale(1,-1)
                        else: c.translate(W,0); c.scale(-1,1)
                        if abs(dx+(0 if v else k*W))<W and abs(dy+(k*H if v else 0))<H: c.clipRect(skia.Rect.MakeWH(W,H)); f(c,t)
                    c.restore()
    cielo_texto(c,.55); subtitulo(c,t)
