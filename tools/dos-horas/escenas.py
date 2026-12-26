"""Las escenas de "¿A qué hora te queda bien?". Cada una es una función del tiempo: con el mismo segundo sale siempre el mismo cuadro."""
from montaje import *
from hilo import *
Q='¿A qué hora te queda bien?'
def lluvia_golpe(c,x,y,t,t0,col=0xFFD27A,n=26,seed=3,R=900):
    d=t-t0
    if not 0<=d<.7: return
    r=random.Random(seed); q=d/.7
    for k in range(n):
        a=r.uniform(0,6.28); s=r.uniform(.4,1)*R*eo(q); px,py=x+math.cos(a)*s,y+math.sin(a)*s; c.drawLine(px,py,px-math.cos(a)*60*(1-q),py-math.sin(a)*60*(1-q),P(C(col if k%2 else 0xFFFFFF),stroke=13*(1-q)+1))
# ---------- 1. el gancho: la pregunta se vuelve hilo y enreda a Lion
def s1(c,t):
    tg=.62; tu=cuando('¿a qué hora')+.10; tb=cuando('bien')
    ax,ay=shake(t,26*math.exp(-(t-tg)*6) if t>tg else 0)
    z=lerp(1.13,1.0,eo(pr(t,0,.5)))+.10*math.exp(-abs(t-tg)*9)+.07*pr(t,1.2,3.6)
    n=5.2*io(pr(t,tu+.15,3.45))
    with cam(c,540+ax,lerp(900,980,eo(pr(t,0,.5)))+ay,z,rot=-2+2.4*math.sin(t*1.5)):
        salon(c,20*math.sin(t*.6)); polvo(c,t)
        cara='feliz' if t<tg-.05 else ('susto' if t<tu+.7 else ('pena2' if t<2.75 else 'pena'))
        gx=16*math.sin(t*13)*pr(t,tu+.2,tu+.5)
        lion_enredado(c,540+gx,1240,1.95,n,cara,t,rot=(5*math.sin(t*11) if t>tu+.2 else 3*math.sin(t*5)))
        if n<1.2: # la pata que iba a mandar el mensaje
            q=eo(pr(t,0,.35)); xx,yy=lerp(900,770,q),lerp(1560,1130,q)+(60*back(pr(t,tg,tg+.3)) if t>tg else 0); p=skia.Path(); p.moveTo(690,1590); p.quadTo(900,1500,xx,yy); c.drawPath(p,P(OUT,stroke=104)); c.drawPath(p,P(0xFFFFFFFF,shader=lin(0,yy,0,1640,[C(0x3A5FA6),C(0x1B2F60)]),stroke=90)); pata(c,xx,yy,56,1,rot=-20)
        # el mensaje: sello, y luego se destempla en hilo
        u=io(pr(t,tu+.05,3.1)); esc=lerp(1,.0,ei(u))
        if esc>.02:
            with tr(c,540+gx*.5,lerp(760,800,u),esc,rot=-4+3*math.sin(t*4)+(u*40)):
                b=rr(-440,-190,440,190,80); b=skia.Op(b,poly([(250,170),(380,275),(340,150)]),skia.PathOp.kUnion_PathOp); glow(c,0,0,700,0x7CF0B8,.35)
                sh(c,b,lin(0,-190,0,190,[C(0x9CF8C8),C(0x35BC84)]),w=10,shadow=(0,22,34,.5)); shine(c,b,-220,-150,380,.45)
                text(c,'¿A qué hora',0,-22,112,C(0x103A2C)); text(c,'te queda bien?',0,104,112,C(0x103A2C))
                if t>tg:
                    k=eo(pr(t,tg,tg+.12)); q=P(C(0xE02E2E),stroke=46); w=P(C(0xFFFFFF),stroke=66)
                    for pp in(w,q): c.drawLine(-400,150,lerp(-400,410,k),lerp(150,-160,k),pp)
                    k2=eo(pr(t,tg+.13,tg+.24))
                    if k2>0:
                        for pp in(w,q): c.drawLine(-400,-160,lerp(-400,410,k2),lerp(-160,150,k2),pp)
        lluvia_golpe(c,540,760,t,tg,0xFF7A6A)
        # hilo que baja del mensaje y gira alrededor de Lion
        if t>tu+.1:
            a=t*9; pts=[(540+gx*.5+60*math.cos(a),800-40*u)]
            for k in range(1,16): f=k/15; pts.append((540+gx+math.cos(a+k*1.25)*lerp(80,330,f),lerp(800,1240+260*math.sin(t*2.1),f)+math.sin(a+k*1.25)*lerp(20,70,f)))
            with capa(c,pr(t,tu+.1,tu+.3)*(1-pr(t,3.2,3.5))): hilo(c,smooth(pts),16)
    vineta(c,.45)
# ---------- 2. la madeja amable enreda la agenda
RUTA_B=[(-160,900),(180,800),(420,720),(640,800),(820,1010),(560,1130),(300,960),(420,1270),(800,1300),(880,1090),(520,850),(240,1190),(330,1450),(690,1500),(900,1330),(610,1000),(300,1330),(560,1420),(700,1180)]
def s2(c,t):
    u=t-3.6; te=cuando('enreda')-.05; loca=t>te-.25
    c.drawRect(skia.Rect.MakeWH(W,H),P(0xFFFFFFFF,shader=lin(0,0,W,H,[C(0xE0708F),C(0xF08A5A),C(0xFFC46B)])))
    for k in range(14): c.save(); c.translate(540,1080); c.rotate(k*360/14+t*10); c.drawPath(poly([(0,0),(1700,-190),(1700,190)]),P(C(0xFFFFFF,.07))); c.restore()
    g=pr(t,te,6.9); ax,ay=shake(t,12*g)
    with cam(c,540+ax,945+ay,lerp(1.12,1.0,eo(pr(u,0,.7)))+.10*g,rot=lerp(-3,0,pr(u,0,.6))+9*math.sin((t-te)*5)*g):
        k=rr(90,560,990,1640,56); sh(c,k,lin(0,560,0,1640,[C(0xFFFBF2),C(0xF2E2C8)]),w=8,shadow=(0,24,40,.45)); sh(c,rr(90,560,990,690,56),lin(0,560,0,690,[C(0x3FC1B0),C(0x15787A)]),w=8); text(c,'Tu agenda',540,648,58)
        for k in range(5): sh(c,rr(210+k*160,530,240+k*160,600,14),lin(0,530,0,600,[C(0xE9EEF6),C(0x7F8AA0)]),w=5)
        for i,(h,q,co) in enumerate((('9:00','Nube',(0x7F9BE8,0x3A4AA0)),('10:00','',None),('11:00','Motas',(0xF2A03E,0xB0501A)),('2:00','',None),('4:00','',None))):
            y=725+i*178; text(c,h,205,y+92,42,C(0x5B3420)); b=rr(300,y,950,y+150,28)
            if co: sh(c,b,lin(0,y,0,y+150,[C(co[0]),C(co[1])]),w=5); text(c,q,350,y+92,50,al='l')
            else:
                p=P(C(0xC7A680),stroke=5); p.setPathEffect(skia.DashPathEffect.Make([20,16],0)); c.drawPath(b,P(C(0xFFFFFF,.6))); c.drawPath(b,p); text(c,'libre',350,y+90,42,C(0xB08A62),n='poppins-600',al='l')
        f=lerp(0,.20,eo(pr(u,.05,.8))) if not loca else lerp(.20,1,io(pr(t,te-.25,6.75)))
        o,(x,y),a=tramo(smooth(RUTA_B),0,max(.001,f)); hilo(c,o,24,6)
        sal=-70*abs(math.sin(t*7))*(not loca); bola(c,x,y+sal,118,rot=f*1900,cara='loca' if loca else 'linda',t=t,sq=.08*math.sin(t*14))
        if not loca:
            for k in range(4):
                d=(t*1.0+k*.27)%1; corazon(c,x-90+k*70+20*math.sin(t*5+k),y-140-210*d,34*(1-d*.4),a=min(1,3*(1-d)),rot=12*math.sin(t*4+k))
    vineta(c,.3,0x4A1430)
# ---------- 3. Copito pide una cita
MS=[(1,"Hola, ¿me das una cita?"),(-1,Q),(1,"¿En la tarde?"),(-1,"La tarde está llena"),(1,"¿El viernes?"),(-1,"El viernes tampoco"),(1,"¿Y el sábado?"),(-1,"¿A qué hora?"),(1,"Yo te aviso…")]
TM=[cuando('una cita')-.05,9.42,cuando('¿En')-.02,cuando('Está llena')-.02,cuando('¿El')-.02,cuando('Tampoco')-.02,13.42,13.72,14.0]
def nmsg(t): return sum(t>=a for a in TM)
def nsuave(t): return sum(eo(pr(t,a+.05,a+.38)) for a in TM[1:])/8*9
def s3(c,t):
    u=t-7.05; e=eo(pr(u,0,.5))
    with cam(c,540,lerp(1080,1010,e),lerp(1.2,1.0,e)+.05*u,rot=1.5*math.sin(t*1.6)):
        prado(c,-30*u); y=1200-150*abs(math.sin(min(u,1.05)*6))*(1-pr(u,.7,1.05)); sq=.05*math.sin(t*8)
        c.drawOval(skia.Rect.MakeLTRB(300,1700,780,1770),P(C(0x0A3020,.35),blur=14))
        copito(c,540,y,1.12,t,1,(.5,.55) if t<TM[0] else (0,-.4),1 if t%2.1<.1 else 0,'sonrisa' if t<TM[0] else 'bee',rot=5*math.sin(t*4),brazo_=[((-100,230),(-150,300+10*math.sin(t*5))),((100,230),(188,196))],sq=sq,ceja=1 if t>TM[0] else 0)
        tel(c,540+206*1.12,y+140*1.12,.50,10+3*math.sin(t*4),espalda=True,brillo=.3); pata_=el(540+150*1.12,y+206*1.12,28,26); sh(c,pata_,C(0x4A2A20),w=5)
        burbuja(c,MS[0][1],520,640,56,1,pr(t,TM[0],TM[0]+.3),rot=-3+2*math.sin(t*3),maxw=900)
    vineta(c,.35,0x0A2030)
# ---------- 4. nueve mensajes: cada uno le saca lana a Copito y enreda a Lion
def duelo(c,t,z=1):
    """pantalla partida: Lion a la izquierda, Copito a la derecha y el hilo entre los dos"""
    n=nsuave(t); dn=nmsg(t); ult=TM[max(0,dn-1)]; q=math.exp(-(t-ult)*6); quien=MS[dn-1][0] if dn else 1
    salon(c,-40)
    c.save(); c.clipPath(poly([(600,-300),(1500,-300),(1500,2300),(480,2300)]),doAntiAlias=True); prado(c,60); c.restore()
    c.drawLine(600,-300,480,2300,P(C(0xFFF6E6),stroke=16))
    LX,LY,CX,CY=262,1230,812,1255; sx=(quien<0)*q*16
    pul=1-n/9
    # hilo del vellón de Copito a Lion
    a=(CX-118*.86*lerp(.5,1,pul),CY-lerp(110,190,pul)); b=(LX+130,LY+lerp(150,40,n/9)); cu=(lerp(a[0],b[0],.5),max(a[1],b[1])+lerp(170,40,cl(q*1.2))); p=skia.Path(); p.moveTo(*a); p.quadTo(*cu,*b)
    c.drawOval(skia.Rect.MakeLTRB(CX-190,1690,CX+190,1744),P(C(0x0A3020,.35),blur=12)); c.drawOval(skia.Rect.MakeLTRB(LX-190,1716,LX+190,1770),P(C(0x1A0A24,.4),blur=12))
    cara=('neutral' if n<1.6 else 'pena' if n<5 else 'susto' if q>.35 else 'pena2')
    lion_enredado(c,LX,LY-24*q*(quien<0),1.42,n,cara,t,rot=(7*math.sin(t*16)*q)+3*math.sin(t*3))
    frio=pr(n,6.5,9)
    copito(c,CX,CY-24*q*(quien>0),.86,t,cl(1-n/9.0)**.8 if n<8.95 else 0,(-.7,-.1),0 if t%1.9>.1 else 1,('bee' if quien>0 and q>.2 else ('sonrisa' if n<3 else 'plana' if n<6 else 'mal')),rot=5*math.sin(t*14)*q,brazo_=[((-100,230),(-168,300)),((100,230),(160,270+12*math.sin(t*6)))],ceja=1 if n>4 else 0,frio=frio*.7,orejas=lerp(0,16,n/9))
    if n>.05: hilo(c,p,15); 
    d=(t*2.2)%1; m=skia.PathMeasure(p,False); 
    if n>.05:
        for k in range(3): pos,_=m.getPosTan(m.getLength()*((d+k/3)%1)); c.drawCircle(pos.x(),pos.y(),13,P(C(0xFFFFFF,.9),blur=3))
def s4(c,t):
    dn=nmsg(t); ult=TM[dn-1]; q=math.exp(-(t-ult)*7); quien=MS[dn-1][0]
    ax,ay=shake(t,9*q)
    lado=lerp(0,1,eo(pr(t,ult,ult+.3)))
    with cam(c,540-quien*-26*lado+ax,985+ay,1.03+.05*q,rot=quien*1.6*lado):
        duelo(c,t)
        # conversación: el mensaje nuevo entra abajo y los otros suben
        su=eo(pr(t,ult,ult+.25)); base=870
        for i in range(max(0,dn-3),dn):
            pos=dn-1-i; yy=base-(pos-(1-su)*(pos>0))*150 if pos else base; k=pos-(1-su) if pos else 0
            al=1 if k<=1 else 1-(k-1)*.75; l,s=MS[i]
            tam=54 if s!=Q else 50; an=font(tam).measureText(s)+tam*1.3; burbuja(c,s,540+l*max(0,min(150,470-an/2)),yy,tam,l,pr(t,TM[i],TM[i]+.26),rot=l*1.5,maxw=720,a=al if k<1.95 else 0)
    y=1640; insignia(c,str(dn),540,y,150,0xFFE3B0 if dn<6 else 0xFFB09A,0xF0801F if dn<6 else 0xE02E2E,esc=1+.35*q,rot=-4,gl=0xF0801F)
    with capa(c,1): text(c,'mensajes' if dn>1 else 'mensaje',540,y+168,46,stroke=10,scol=C(0x1C1130))
    vineta(c,.4)
# ---------- 5. nueve mensajes y no hay cita
def s5(c,t):
    tt=cuando('todavía')-.05; tn=cuando('no hay cita')-.02; q=eio(pr(t,tt-.12,tt+.3)); r=eio(pr(t,tn-.25,tn+.02))
    x=lerp(lerp(300,800,q),540,r); z=lerp(lerp(1.75+.12*pr(t,14.1,15.6),1.6,q),1.02,r); y=lerp(lerp(1190,1180,q),985,r); ax,ay=shake(t,20*math.exp(-(t-tn-.1)*7) if t>tn+.1 else 6*math.exp(-(t-14.1)*5))
    with cam(c,x+ax,y+ay,z,rot=lerp(-4,4,q)*(1-r)+1.2*math.sin(t*2)):
        duelo(c,t)
        if t>tn-.3:
            e=back(pr(t,tn-.28,tn-.02))
            with tr(c,540,840,e*.98,rot=-3):
                b=rr(-400,-130,400,130,40); sh(c,b,lin(0,-130,0,130,[C(0xFFFBF2),C(0xF2E2C8)]),w=8,shadow=(0,18,28,.5)); sh(c,rr(-400,-130,-180,130,40),lin(0,-130,0,130,[C(0xB8B2C8),C(0x6E6786)]),w=8); text(c,'?',-290,52,150); text(c,'Copito',-140,-12,62,C(0x3A2416),al='l'); text(c,'sin hora todavía',-140,56,42,C(0x8A6244),n='poppins-600',al='l')
            sello(c,'NO HAY CITA',560,890,88,pr(t,tn+.1,tn+.24))
    if t<tt+.1:
        with capa(c,1-pr(t,tt-.1,tt+.1)):
            k=back(pr(t,14.05,14.35)); insignia(c,'9',790,1500,300,0xFFB09A,0xE02E2E,esc=k*(1+.03*math.sin(t*10)),rot=7,gl=0xE02E2E); 
            if k>.5: text(c,'mensajes',790,1738,56,stroke=12,scol=C(0x1C1130))
    vineta(c,.5)
# ---------- 6. por dentro: un túnel con todas las horas de la semana
DIAS=['LUN','MAR','MIÉ','JUE','VIE','SÁB']; HORAS=['8:00','9:00','10:00','11:00','2:00','3:00','4:00','5:00']; COLT=[(0xFFB04A,0xC9521A),(0x3FC1B0,0x15787A),(0xE0708F,0x8A2F70),(0x7F9BE8,0x3A4AA0)]
def ficha_t(d,h,k):
    def f(c):
        co=COLT[k%4]; b=rr(12,12,308,228,40); sh(c,b,lin(0,12,0,228,[C(co[0]),C(co[1])]),w=8); shine(c,b,80,30,170,.4); text(c,d,160,86,56); text(c,h,160,178,88)
    return cache(f'ft{d}{h}{k%4}',320,240,f)
def tunel(c,t,vel,fuga=0):
    c.drawRect(skia.Rect.MakeLTRB(-600,-500,W+600,H+500),P(0xFFFFFFFF,shader=rad(540,1040,1250,[C(0xFFE7B0),C(0xE0708F),C(0x5A2A80),C(0x160C34)],[0,.16,.5,1])))
    N=17; L=[]
    for r in range(N):
        z=(r-(vel%1))
        L.append((z,r+int(vel)))
    for z,idx in sorted(L,reverse=True):
        zz=z*.36+.16
        if zz<.1: continue
        e=.62/zz; al=cl((N-1-z)/3)*cl((zz-.16)/.12)
        for k in range(8):
            a=k*math.pi/4+idx*.33+t*.35+.12*math.sin(t+idx); R=(300+fuga*1500)*e; x,y=540+math.cos(a)*R,1040+math.sin(a)*R*1.35
            if not(-400<x<1480 and -400<y<2320): continue
            al_=al*cl((y-470)/170); im=ficha_t(DIAS[(idx+k)%6],HORAS[(idx*3+k*5)%8],idx+k)
            with tr(c,x,y,e*.62,rot=math.degrees(a)*.0+10*math.sin(idx+k)): dimg(c,im,-160,-120,160,120,al_)
def s6(c,t):
    ts=cuando('toda la semana'); v=(t-17.6)*1.9+ei(pr(t,ts-.2,22.2))*6
    with cam(c,540,960,1+.08*math.sin(t*1.3),rot=10*math.sin((t-17.6)*.9)): tunel(c,t,v)
    # Copito dando vueltas en medio de todas las horas
    e=back(pr(t,17.7,18.1)); u=t-17.6; s=lerp(.92,.66,pr(t,18.6,21.5)); x,y=540+90*math.sin(u*1.7),1130+50*math.cos(u*2.1)
    with tr(c,x,y,e,rot=16*math.sin(u*2.3)*pr(t,18.4,19)):
        glow(c,0,60,560,0xFFF0C8,.75)
        copito(c,0,0,s,t,.0,(math.cos(t*7),math.sin(t*7)),0,'o' if t<ts else 'mal',brazo_=[((-100,230),(-190,170+40*math.sin(t*9))),((100,230),(190,170+40*math.cos(t*9)))],ceja=1,salto=1)
        for k in range(2): a=t*4+k*3.14; text(c,'¿?'[k],math.cos(a)*250*s,-190*s+math.sin(a)*50,110,C(0xFFE3A0),stroke=16,scol=C(0x3A1450))
    vineta(c,.55)
# ---------- 7. dos puertas, una respuesta
def puerta(c,x,y,dia,hora,hh,col,p,luz=0,abre=0):
    if p<=0: return
    yy=lerp(-1300,0,ei(p)) if p<1 else 0
    with tr(c,x,y+yy):
        if luz: glow(c,0,-60,620,0xFFE3A0,.75*luz)
        m=rr(-225,-420,225,420,200); m=skia.Op(m,skia.Path().addRect(skia.Rect.MakeLTRB(-225,100,225,420)) or m,skia.PathOp.kUnion_PathOp); sh(c,m,lin(0,-420,0,420,[C(0xFFF6E6),C(0xD9BFA0)]),w=9,shadow=(0,24,34,.5))
        v=rr(-188,-383,188,420,170); v=skia.Op(v,skia.Path().addRect(skia.Rect.MakeLTRB(-188,120,188,420)) or v,skia.PathOp.kUnion_PathOp); c.drawPath(v,P(0xFFFFFFFF,shader=rad(0,60,600,[C(0xFFFDE8),C(0xFFD27A)])))
        c.save(); c.translate(-188,0); c.scale(1-abre*.82,1); c.translate(188,0); sh(c,v,lin(0,-383,0,420,[C(col[0]),C(col[1])]),w=7); shine(c,v,-80,-240,300,.3+.3*luz)
        for a,b_ in((195,385),): sh(c,rr(-140,a,140,b_,24),C(0x000000,.12),w=0)
        reloj(c,0,-205,112,hh,0); text(c,dia,0,8 if len(dia)<5 else 4,78 if len(dia)<5 else 66,shadow=8); text(c,hora,0,124,122,shadow=10); sh(c,el(142,250,20,20),rad(136,244,28,[C(0xFFF2B0),C(0xE8A020)]),w=5); c.restore()
def s7(c,t):
    t1=cuando('solo dos horas')+.12; t2=t1+.42; th=cuando('¿Hoy')-.03; tm=cuando('mañana')-.03; te=cuando('Escoge')-.02; ts=te+.38
    ax,ay=shake(t,22*(math.exp(-(t-t1)*8)*(t>t1)+math.exp(-(t-t2)*8)*(t>t2)))
    lx=lerp(0,-1,eio(pr(t,th-.2,th+.15)))+lerp(0,2,eio(pr(t,tm-.2,tm+.15)))-lerp(0,2,eio(pr(t,te-.15,te+.2))); en=eio(pr(t,ts+.15,ts+.85))
    f=pr(t,t1-.55,t1)
    if t<t1:
        with capa(c,1): tunel(c,t,14.74+(t-22.2)*4,fuga=2.6*ei(f)); copito(c,540+90*math.sin(4.6*1.7),1130+50*math.cos(4.6*2.1),.66,t,0,(0,-1),0,'o',ceja=1,salto=1,rot=10*math.sin(t*6),brazo_=[((-100,230),(-190,120)),((100,230),(190,120))])
        c.drawRect(skia.Rect.MakeWH(W,H),P(C(0xFFF3D8,.95*ei(f))))
    else:
        with cam(c,540+lx*30+ax,960+ay+80*0,lerp(.94,1.0,pr(t,25,28.4))*(1+1.5*ei(en)),rot=lx*1.6,at=(lerp(540,540,en),960)):
            if en>0: c.translate(230*en,-60*en)
            c.drawRect(skia.Rect.MakeLTRB(-400,-400,1500,2400),P(0xFFFFFFFF,shader=lin(0,0,0,H,[C(0x2A1B5C),C(0x6B3F9C),C(0xF08A6A),C(0xFFC98A)],[0,.35,.68,.74])))
            r=random.Random(9)
            for k in range(60): c.drawCircle(r.random()*1300-100,r.random()*900,1.5+r.random()*4,P(C(0xFFF0D0,.35+.5*abs(math.sin(t*2+k)))))
            c.drawRect(skia.Rect.MakeLTRB(-400,1445,1500,2400),P(0xFFFFFFFF,shader=lin(0,1445,0,2100,[C(0x7A3B7A),C(0x2A1448)]))); 
            for k in range(-6,16): c.drawPath(poly([(540+(k-5)*110,1445),(540+(k-5)*110+8,1445),(540+(k-5)*330+20,2400),(540+(k-5)*330,2400)]),P(C(0xFFFFFF,.07)))
            puerta(c,290,1030,'HOY','4:00',4,(0xFFB04A,0xD9591A),pr(t,t1-.2,t1),luz=(eo(pr(t,th,th+.15))*(1-pr(t,tm-.1,tm+.1))+eo(pr(t,te,te+.15))),abre=back(pr(t,te+.05,te+.45),1.0) if t>te else 0)
            puerta(c,790,1030,'MAÑANA','10:00',10,(0x3FC1B0,0x0F6A6C),pr(t,t2-.2,t2),luz=eo(pr(t,tm,tm+.15))*(1-pr(t,te-.1,te+.1)))
            for a,xx in((t1,290),(t2,790)):
                d=t-a
                if 0<d<.8:
                    for k in range(9): c.drawCircle(xx+(k-4)*(70+120*eo(d/.8)),1450-40*d*(k%3),(30+60*d)*(1),P(C(0xFFE9D8,.6*(1-d/.8)),blur=9))
            # Copito escoge y entra
            e=back(pr(t,t1+.1,t1+.45)); p=eio(pr(t,ts,ts+.55)); cx=lerp(540,300,p); cy=lerp(1500,1180,p)-170*math.sin(p*math.pi); s=lerp(.80,.52,p)*max(.01,e)
            if en<1:
                with capa(c,1-pr(t,ts+.55,ts+.8)): copito(c,cx,cy,s,t,.0,(lx*.95,-.55),0,'sonrisa' if t>th else 'o',rot=lx*5,sq=.05*math.sin(t*9),brazo_=[((-100,230),(-180,(120 if lx<-.3 else 290))),((100,230),(180,(120 if lx>.3 else 290)))],salto=p*(p<1),orejas=-8)
        c.drawRect(skia.Rect.MakeWH(W,H),P(C(0xFFF3D8,(1-pr(t,t1,t1+.3))+ei(pr(t,ts+.5,30.0))*.8)))
    vineta(c,.35)
# ---------- 8. nueve contra tres
CORTOS=[(0,"Hola, ¿me das una cita?"),(1,"¿A qué hora te queda bien?"),(0,"¿En la tarde?"),(1,"La tarde está llena"),(0,"¿El viernes?"),(1,"El viernes tampoco"),(0,"¿Y el sábado?"),(1,"¿A qué hora?"),(0,"Yo te aviso…")]
TRES=[(0,"Hola, ¿me das una cita?"),(1,"¡Claro! ¿Hoy a las 4 o mañana a las 10?"),(0,"Hoy a las 4")]
def chat_de(L,tam,sep,desde,paso,nombre='Copito'):
    def f(t):
        def g(c,w,h):
            barra(c,w,nombre,tam=17); y=58
            for i,(m,s) in enumerate(L): y+=globo(c,s,w-10 if m else 10,y,tam,bool(m),pr(t,desde+i*paso,desde+i*paso+.2),maxw=w*.66)+sep
        return g
    return f
def s8(c,t):
    t3=cuando('Tres mensajes')-.02; th=cuando('hay cita',1)-.02
    dimg(c,cache('dosl',W,H,lambda c:(c.drawRect(skia.Rect.MakeWH(W,H),P(0xFFFFFFFF,shader=lin(0,0,0,H,[C(0x5A1F3A),C(0x2A1030)]))),c.drawPath(poly([(560,0),(W,0),(W,H),(420,H)]),P(0xFFFFFFFF,shader=lin(0,0,0,H,[C(0x1F8A6A),C(0x0C4A48)]))),c.drawLine(560,0,420,H,P(C(0xFFF6E6),stroke=14)))),0,0,W,H)
    polvo(c,t,seed=8)
    with cam(c,540+14*math.sin(t*1.3),975,1.0+.05*pr(t,30,32.1),rot=.8*math.sin(t*2)):
        a=back(pr(t,29.95,30.25)); 
        with capa(c,lerp(1,.8,pr(t,th,th+.2))):
            tel(c,238,1000,1.16*a,-5+math.sin(t*3),chat_de(CORTOS,12.4,5,-5,0)(t),w=230,h=440)
            with tr(c,238,1000,1.0,rot=-5):  # hilo enredado encima
                o,_,_=tramo(smooth([(-190,-120),(120,-210),(170,-20),(-170,40),(-60,210),(180,130),(60,-90),(-180,170),(120,250),(190,30)]),0,eo(pr(t,30.05,30.5))); hilo(c,o,17)
        insignia(c,'9',170,1440,170,0xFFB09A,0xE02E2E,esc=back(pr(t,30.15,30.4)),rot=-7,gl=0xE02E2E); visto(c,262,1360,40,back(pr(t,30.4,30.6)),False)
        e=back(pr(t,t3-.1,t3+.2)); 
        tel(c,748,1000,1.62*max(.01,e),4+math.sin(t*2.4),chat_de(TRES,17,14,t3+.05,.24)(t),brillo=.45,w=230,h=440)
        insignia(c,'3',770,1450,250,0xC8FFD8,0x3FD07E,esc=back(pr(t,t3+.45,t3+.75))*(1+.03*math.sin(t*10)),rot=5,gl=0x3FD07E)
        if t>th:
            visto(c,930,1330,62,spring(t-th,2.6,8)); r=random.Random(5)
            for k in range(46):
                d=t-th; vx,vy=r.uniform(-520,420),r.uniform(-1500,-500); x,y=760+vx*d,1300+vy*d+1500*d*d
                with tr(c,x,y,1,rot=d*r.uniform(-500,500)): c.drawRect(skia.Rect.MakeLTRB(-13,-7,13,7),P(C(r.choice([0xFFB04A,0x9CF5A8,0xFFFFFF,0xFF9FAE,0x7F9BE8]))))
        with capa(c,pr(t,30.3,30.6)): sh(c,rr(270,1716,810,1782,33),C(0x1C0A24,.75),w=0); text(c,'ejemplo con los dos chats',540,1761,34,C(0xFFF6E6),n='poppins-600')
    vineta(c,.4)
# ---------- 9. para guardar y copiar
def s9(c,t):
    u=t-32.1; tg=cuando('Guárdalo'); tc=cuando('cópialo hoy')
    c.drawRect(skia.Rect.MakeWH(W,H),P(0xFFFFFFFF,shader=lin(0,0,W,H,[C(0xFFB04A),C(0xF0741F),C(0xC9421A)])))
    for k in range(9):
        for j in range(16): c.drawPath(poly([(k*140-60+(j%2)*70,j*130-(t*40)%260),(k*140-26+(j%2)*70,j*130+44-(t*40)%260),(k*140+8+(j%2)*70,j*130-(t*40)%260)],False),P(C(0xFFFFFF,.11),stroke=13))
    with cam(c,540,960,lerp(1.18,1.0,back(pr(u,0,.4)))+.03*u,rot=-2+1.2*math.sin(t*2)):
        b=rr(80,600,1000,1400,60); sh(c,b,lin(0,600,0,1400,[C(0xFFFFFF),C(0xFFF1DE)]),w=10,shadow=(0,30,44,.5))
        text(c,'Cuando te pidan cita:',150,710,50,C(0x8A6244),n='poppins-600',al='l')
        q=rr(140,770,940,1190,56); sh(c,q,lin(0,770,0,1190,[C(0xD8FBE4),C(0xAEEFC8)]),w=6)
        for i,(a,b_) in enumerate((('¡Claro! Tengo',''),('hoy a las 4:00','k'),('o mañana a las 10:00.','k'),('¿Cuál te sirve?',''))): text(c,a,190,862+i*92,60,C(0xC9480A) if b_ else C(0x12382A),al='l')
        k=spring(t-tc,2.6,8); g=rr(300,1235,780,1345,55)
        with tr(c,540,1290,1+.12*math.exp(-(t-tc)*7)*(t>tc)): c.translate(-540,-1290); sh(c,g,lin(0,1235,0,1345,[C(0x4FD088),C(0x1F9A54)] if t>tc else [C(0x4B4866),C(0x15122A)]),w=6,shadow=(0,8,12,.35)); text(c,'Copiado' if t>tc else 'Copiar',540,1308,52)
        # cinta de guardar
        s=back(pr(t,tg-.05,tg+.22),2.6); y=lerp(300,600,s)
        with tr(c,880,y,1,rot=3*math.sin(t*9)*math.exp(-(t-tg)*3)): sh(c,poly([(-58,-40),(58,-40),(58,170),(0,118),(-58,170)]),lin(0,-40,0,170,[C(0x7F9BE8),C(0x3A4AA0)]),w=8,shadow=(0,10,14,.4)); c.drawPath(smooth([(-24,40),(-6,60),(28,18)]),P(C(0xFFFFFF),stroke=14))
        # la pata que copia
        h=eo(pr(t,tg+.25,tc)); x_,y_=lerp(1250,700,h),lerp(1900,1330,h)+(26*math.exp(-(t-tc)*9) if t>tc else 0); p=skia.Path(); p.moveTo(x_+20,y_+20); p.quadTo(x_+150,y_+240,x_+330,y_+700); c.drawPath(p,P(OUT,stroke=170)); c.drawPath(p,P(0xFFFFFFFF,shader=lin(x_,y_,x_+200,y_+300,[C(0x2F4F8E),C(0x16264E)]),stroke=156)); pata(c,x_,y_,80,1,rot=-38); onda(c,560,1290,t,tc,0xFFFFFF,2,420)
    vineta(c,.35,0x5A1A08)
# ---------- 10. manos ocupadas: Lion teje y el WhatsApp ofrece
def s10(c,t):
    u=t-34.65; tw=cuando('WhatsApp')-.05; to=cuando('las ofrece por ti')-.03
    with cam(c,540,960,1.0+.05*pr(t,35,39.3),rot=-1+1.4*math.sin(t*.9)):
        salon(c,-30*math.sin(t*.4)); polvo(c,t,seed=9)
        # Copito espera su saco
        jj=eio(pr(t,tw-.42,tw+.05)); cy_=lerp(1205,742+7*math.sin(t*1.8),jj)-170*math.sin(jj*math.pi)
        if jj==0: c.drawOval(skia.Rect.MakeLTRB(740,1450,900,1486),P(C(0x1A0A24,.4),blur=9))
        copito(c,820,cy_,.50,t,0,(-.8,.3) if t<to else (-.2,.9),0 if t%2>.1 else 1,'plana' if t<to else 'sonrisa',frio=1-.5*pr(t,36,39),brazo_=[((-100,230),(20,250)),((100,230),(-20,280))])
        # Lion teje
        k=math.sin(t*13); lx,ly=350,900+5*math.sin(t*2.5); s=1.5; largo=lerp(120,430,pr(t,34.6,39.2))
        lion(c,lx,ly,s,parpadea(t,'abajo'),3*math.sin(t*2.2),izq=None,der=None)
        yb=ly+255*s; tejido(c,lx-165,yb,lx+165,yb+largo)
        for sg in(-1,1):
            hx,hy=lx+sg*150+k*7,yb-8+sg*k*13
            with tr(c,hx,hy,1,rot=sg*(-58)+k*6): sh(c,rr(-8,-190,8,150,8),lin(-8,0,8,0,[C(0xFFFFFF),C(0x98A4B8)]),w=4); sh(c,el(0,150,17,17),C(0xE0566F),w=4)
            p=skia.Path(); p.moveTo(lx+sg*74*s,ly+180*s); p.quadTo(lx+sg*190,ly+250*s,hx,hy); c.drawPath(p,P(OUT,stroke=78)); c.drawPath(p,P(0xFFFFFFFF,shader=lin(0,ly+150*s,0,hy+40,[C(0x2F4F8E),C(0x16264E)]),stroke=66)); pata(c,hx,hy,42,1,rot=sg*-50)
        q=smooth([(lx+150,yb),(lx+260,yb+190),(lx+90,yb+420),(150,1700)]); hilo(c,q,14); bola(c,130,1700+6*math.sin(t*13),105,rot=-t*160,cara='linda',t=t)
        # el celular contesta solo
        x=lerp(1500,768,back(pr(t,tw-.55,tw-.1),1.2))
        def ch(c,w,h):
            barra(c,w,'Tu negocio',tam=19); y=66
            for a,m,st in((tw-.1,0,"Hola, ¿me das una cita?"),(to-.05,1,"¡Claro! ¿Hoy a las 4 o mañana a las 10?"),(to+.75,0,"Hoy a las 4")): y+=globo(c,st,w-12 if m else 12,y,20,bool(m),pr(t,a,a+.22),maxw=w*.66)+15
        tel(c,x,1350+7*math.sin(t*1.8),1.52,4+1.5*math.sin(t*1.3),ch,brillo=.45,w=250,h=430); onda(c,x,1350,t,to,0x9CF5C8,3,420)
        ta=to+1.12
        if t>ta: 
            z=spring(t-ta,2.4,8)
            with tr(c,x-6,1690,z,rot=-3): b=rr(-270,-66,270,66,34); sh(c,b,lin(0,-66,0,66,[C(0xFFFBF2),C(0xF2E2C8)]),w=7,shadow=(0,14,20,.45)); text(c,'Cita anotada',26,20,54,C(0x3A2416)); visto(c,-230,0,46,1)
    vineta(c,.42)
# ---------- 11. cierre: tres mensajes de regalo y Lion que casi se queda plantado
REG=["Apenas pide la cita","El día antes","Si no llegó"]
def s11(c,t):
    u=t-39.3; tg=cuando('GUÍA'); tm=cuando('tres mensajes',1)-.05; td=cuando('dejen')-.1; tp=cuando('plantado')
    salon(c,20,6)
    for k in range(18): a=k*math.pi/9+t*.2; c.drawPath(poly([(540,1050),(540+1700*math.cos(a),1050+1700*math.sin(a)),(540+1700*math.cos(a+.17),1050+1700*math.sin(a+.17))]),P(C(0xFFE0A0,.12)))
    ax,ay=shake(t,14*math.exp(-(t-tp)*7) if t>tp else 0)
    with cam(c,540+ax,960+ay,lerp(1.1,1.0,eo(pr(u,0,.6)))+.03*pr(t,40,46.6),rot=.8*math.sin(t*1.2)):
        polvo(c,t,40,seed=11)
        pot=back(pr(t,td,tp),1.3)*(1-ei(pr(t,45.45,45.7))); fuera=pr(t,45.6,45.8)
        cara='celebrando' if t>45.7 else ('susto' if t>tp-.05 and t<tp+.45 else 'pena2' if t>td else ('guino_h' if tg<t<tg+.5 else 'hablando' if int(t*7)%2 else 'neutral'))
        lx,ly=300,1140+6*math.sin(t*3)-120*math.sin(pr(t,45.55,46.0)*math.pi)
        lib=t<td or t>45.6
        lion(c,lx,ly,1.34,cara,4*math.sin(t*2.6) if lib else 0,izq=(-140,190+14*math.sin(t*4)) if lib else None,der=(150,70+20*math.sin(t*9)) if lib else None,t=t)
        if pot>.02:   # la matera
            y0=lerp(1900,1385,pot); m=poly([(lx-190,y0),(lx+190,y0),(lx+140,y0+330),(lx-140,y0+330)]); sh(c,el(lx,y0,190,34),C(0x4A2A20),w=6); sh(c,m,lin(lx-190,0,lx+190,0,[C(0xF08A4A),C(0xD9591A),C(0x9C3410)]),w=8,shadow=(0,14,22,.4)); sh(c,rr(lx-214,y0-12,lx+214,y0+62,18),lin(0,y0,0,y0+62,[C(0xFFA868),C(0xE0661A)]),w=8)
            g=spring(t-tp+.05,2.2,6)
            if g>0 and t<45.7:
                with tr(c,lx-6,ly-172,g*.85,rot=8*math.sin(t*5)):
                    c.drawPath(smooth([(0,10),(4,-50),(0,-96)]),P(OUT,stroke=20)); c.drawPath(smooth([(0,10),(4,-50),(0,-96)]),P(C(0x3FA05A),stroke=11))
                    for sg in(-1,1):
                        with tr(c,0,-88,1,rot=sg*52): sh(c,smooth([(0,0),(-30,-52),(0,-112),(30,-52)],True),lin(0,-112,0,0,[C(0x9CF08A),C(0x2F9A54)]),w=6)
        copito(c,800,1190+7*math.sin(t*2.6)-60*abs(math.sin(t*7))*(t>45.6),.76,t,0,(-.6,.0) if t>td else (0,-.3),1 if t%2.3<.12 else 0,'bee' if tp<t<tp+.7 else 'sonrisa',rot=4*math.sin(t*3),sueter=1,brazo_=[((-100,230),(-150,310)),((100,230),(168,150+22*math.sin(t*8)))])
        # los tres mensajes de regalo
        for i,s in enumerate(REG):
            a=tm+i*.26; e=pr(t,a,a+.28)
            if e>0:
                y=535+i*108; f=font(48); w=f.measureText(s); X=540+(-1 if i%2 else 1)*26
                with tr(c,X,y-260*(1-eo(e)),back(e),rot=(-1.6,1.4,-1)[i]+math.sin(t*2+i)):
                    b=rr(-370,-48,370,48,48); sh(c,b,lin(0,-52,0,52,[C(0xFFFFFF),C(0xF3E6F0)]),w=6,shadow=(0,10,16,.4)); sh(c,el(-316,0,40,40),lin(0,-40,0,40,[C(0xFFB04A),C(0xF0741F)]),w=5); text(c,str(i+1),-316,17,48); text(c,s,-256,17,46,C(0x2A1630),al='l')
        # comentario
        s=back(pr(t,tg-.25,tg+.05))
        if s>0:
            glow(c,540,1672,560,0xFF9A3A,.45)
            with tr(c,540,1672,s*(1+.015*math.sin(t*6)),rot=-1.5):
                b=rr(-400,-84,400,84,84); sh(c,b,lin(0,-84,0,84,[C(0xFFFFFF),C(0xF6E8D8)]),w=8,shadow=(0,18,30,.5)); c.save(); c.clipPath(el(-312,0,58,58),doAntiAlias=True); c.drawCircle(-312,0,58,P(C(0x3FC1B0))); dimg(c,img(A+'feliz.png'),-372,-66,-252,56); c.restore()
                f=font(78); n=int(cl((t-tg+.1)*12,0,4)); c.drawString('GUÍA'[:n],-226,28,f,P(C(0xE0661A))); w=f.measureText('GUÍA'[:n])
                if int(t*2.6)%2: c.drawRect(skia.Rect.MakeLTRB(-226+w+8,-40,-226+w+15,38),P(C(0xE0661A)))
                k=pr(t,tg+.45,tg+.65)
                if k>0: visto(c,312,0,46,back(k))
    vineta(c,.35)
ESC=[(0,3.6,s1),(3.6,7.05,s2),(7.05,9.42,s3),(9.42,14.05,s4),(14.05,17.6,s5),(17.6,22.2,s6),(22.2,29.95,s7),(29.95,32.1,s8),(32.1,34.65,s9),(34.65,39.3,s10),(39.3,DUR+1,s11)]
TRANS={1:'whip',2:'whipv',3:'whip',4:'nada',5:'zoom',6:'nada',7:'zoom',8:'whipv',9:'whip',10:'zoom'}
cuadro=montar(ESC,TRANS)
