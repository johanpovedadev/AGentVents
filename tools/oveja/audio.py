"""Música y efectos de la oveja, cuadrados con el guion."""
from sonidos import *
BPM=116; B=60/BPM
# acordes
AL=[(48,[60,64,67,72]),(45,[57,60,64,69]),(41,[57,60,65,69]),(43,[59,62,67,71])]
def bloque(t0,t1,modo):
    k=int(round(t0/B)); 
    while k*B<t1:
        t=k*B
        if t>=t0-.01:
            bar=(k//4)%4; root,ch=AL[bar]; bt=k%4
            if modo in('jugueton','brillante'):
                put(mus,bajo(root-12 if bt in(0,2) else root-5,.3),t,.30)
                for j,n in((.5,ch[(k)%4]),(.75,ch[(k+2)%4])): put(mus,pizz(n+12),t+j*B,.13,.35)
                put(mus,marimba(ch[(k*2)%4]+12),t,.17,-.35); 
                if bt==3: put(mus,marimba(ch[1]+14),t+.25*B,.12,-.2)
                for j in(0,.5): put(mus,shk(),t+j*B,.10,.2)
                if modo=='brillante' or k>4: put(mus,kick(),t,.42 if bt%2==0 else .0); 
                if bt%2==1: put(mus,clap(),t,.34)
                if modo=='brillante':
                    for i,n in enumerate(ch[1:]): put(mus,marimba(n+12,.4),t+.5*B,.07,[-.5,0,.5][i])
                    put(mus,kick(),t+.5*B if bt==2 else t,.25)
            elif modo=='mente':
                r2=[45,45,41,40][bar]; esc=[0,3,7,12,15,12,7,3]
                for j in range(2): put(mus,pizz(r2+12+esc[(k*2+j)%8]),t+j*B/2,.16,.4*(-1)**j)
                put(mus,bajo(r2-12,.4),t,.26); put(mus,shk(1.2),t+B/2,.12)
                for j in range(4): put(mus,lp(shk(1),5000),t+j*B/4,.16 if j%4 in(0,1) else .06,0)
            elif modo=='prueba':
                r2=[45,41,48,43][bar]; put(mus,bajo(r2-12,.25),t,.28); put(mus,bajo(r2-12,.2),t+.5*B,.18); put(mus,kick(),t,.36)
                for j in range(4): put(mus,marimba(r2+24+[0,7,12,7][j]),t+j*B/4,.10,.5*(-1)**j)
                put(mus,shk(),t+.5*B,.13)
                if bt%2==1: put(mus,clap(),t,.2)
        k+=1
golpe=cuando('mensaje')+.62; tb=cuando('bueno')
bloque(0,8.15,'jugueton'); bloque(8.25,golpe-.05,'mente'); bloque(golpe+.75,19.0,'mente'); bloque(19.0,29.7,'prueba'); bloque(33.4,DUR-1.0,'brillante')
for i,n in enumerate((60,64,67,72,76)): put(mus,marimba(n+12,1.2),DUR-1.0+i*.05,.16,-.4+.2*i)
put(mus,bajo(36,.6),DUR-1.0,.35)
for i,(n,t) in enumerate(((43,29.95),(42,30.45),(41,30.95))): put(mus,bajo(n,.4),t,.33); put(mus,pizz(n+24),t,.15)
# ---- efectos
put(fx,maquina(4.6),0,.75,-.25); put(fx,maquina(3.45,.02),4.75,.4,-.5); put(fx,maquina(2,.0),8.3,.3); put(fx,maquina(5.1),40.1,.28,-.5)
for t in(.95,1.6,2.25,3.1): put(fx,vib(),t,.9,.4)
for t in(.95,1.6,2.25): put(fx,ding(),t,.9,.4)
put(fx,bee(330,.55),1.75,.5,0); put(fx,golpeS(),3.62,.6); put(fx,pop(300),3.62,.8)
for t in(5.0,5.9,6.8): put(fx,ding(.7),t,.8); put(fx,vib(),t,.8)
for k in range(12): put(fx,tic(),5.0+k*.25,1 if k%4==0 else .5)
for t in(4.5,8.1,18.85,29.62,33.2,37.18,39.83,45.22): put(fx,whoosh(),t,.7)
put(fx,sube(1.1),9.95,1.4); put(fx,whoosh(.8),10.3,.7); put(fx,silbato(),11.3,1.1,.3)
for w in('corto','reviso','emparejo'): t=cuando(w); put(fx,pop(520),t,.8); put(fx,whoosh(.25),t-.2,.4)
put(fx,ding(1.3),cuando('mensaje'),1.2); put(fx,vib(),cuando('mensaje'),1)
put(fx,golpeS(1.3),golpe,1); put(fx,metal(),golpe,1.2); put(fx,cae(1.3),golpe+.15,1.2); put(fx,metal()*.5,golpe+1.3,.5,-.4)
for k in range(24): put(fx,pop(500+k*32),19.15+k*.048,.16,rng.uniform(-.6,.6))
t=cuando('trescientas'); put(fx,golpeS(.8),t,.7)
for i in range(12): put(fx,tic(),t+i*.05,.5)
for n,(a,m) in enumerate(((cuando('tres segundos',1),cuando('el doble',1)-.05),(cuando('cuatro'),cuando('el triple')-.05))):
    k=a+.1
    while k<m-.15: put(fx,tic(),k,.55); k+=.2
    for j in range(2+n): put(fx,bee(340-45*j,.4),m+j*.13,.4,-.5+j*.5)
    put(fx,golpeS(1),m,.85); put(fx,ding(.5),a,.6)
put(fx,bee(250,1.15),30.5,1.0); 
for t in(30.35,30.75): put(fx,tic(),t,.6)
put(fx,whoosh(.5,False),tb-.15,.6); put(fx,cae(.7),32.35,.9); put(fx,pop(180),33.05,.9)
for t in(33.6,34.3): put(fx,vib(),t,.8); put(fx,ding(.7),t,.7)
f=cuando('boca abajo')-.05; put(fx,whoosh(.4),f,.8); put(fx,golpeS(1.1),f+.43,.9); put(fx,marimba(84,.6),f+.55,.35); put(fx,marimba(88,.8),f+.65,.35)
for i in(0,1): put(fx,pop(380+i*60),37.4+i*.18,.6)
t=cuando('entre cita'); put(fx,marimba(79,.6),t,.35); put(fx,marimba(84,.8),t+.09,.4)
put(fx,ding(.8),40.5,.8,.3); r=cuando('whatsapp',1)-.05; put(fx,pop(600),r-.1,.8,.3); put(fx,ding(.5),r+.75,.6,.3); ta=cuando('la cita anotada')-.05; put(fx,pop(600),ta-.35,.8,.3); put(fx,whoosh(.4),ta,.6)
for i,n in enumerate((72,76,79,84)): put(fx,marimba(n+12,.8),ta+.45+i*.06,.3)
g=cuando('guía'); put(fx,golpeS(.6),g,.6); 
for i in range(4): put(fx,tic(),g-.05+i*.083,.8)
for i in range(26): put(fx,tic(),cuando('negocio')-.45+i*.09+rng.uniform(0,.03),.32)
put(fx,bee(380,.5),49.5,.45,-.4); put(fx,bee(240,.5),49.95,.4,.5)
mezcla()
