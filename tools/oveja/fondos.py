"""Fondos y ayudas que comparten las historias: el salón, polvo de luz, viñeta, chat del celular, ondas."""
from personajes import *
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
def vineta(c,a=.55,col=0x120A20):
    c.drawRect(skia.Rect.MakeWH(W,H),P(0xFFFFFFFF,shader=rad(W/2,H*.5,1180,[C(col,0),C(col,0),C(col,a)],[0,.55,1])))
def cielo_texto(c,a=.62):
    c.drawRect(skia.Rect.MakeWH(W,640),P(0xFFFFFFFF,shader=lin(0,0,0,640,[C(0x140A24,a),C(0x140A24,a*.75),C(0x140A24,0)],[0,.55,1])))
def chat_in(ts,nombre='Clienta nueva'):
    def f(t):
        def g(c,w,h):
            barra(c,w,nombre,tam=17); y=62
            for s,tt in ts:
                y+=globo(c,s,14,y,17,maxw=130,p=pr(t,tt,tt+.22))+12
        return g
    return f
def onda(c,x,y,t,t0,col=0x9CF5C8,n=3,R=260):
    for k in range(n):
        d=t-t0-k*.14
        if 0<d<.6: c.drawCircle(x,y,60+R*eo(d/.6),P(C(col,.8*(1-d/.6)),stroke=10*(1-d/.6)+1))
