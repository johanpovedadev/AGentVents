"""Música y efectos de "¿A qué hora te queda bien?", cuadrados con el guion."""
from sonidos import *
from escenas import TM
BPM=124; B=60/BPM
AL=[(53,[60,65,69,72]),(50,[57,62,65,69]),(46,[58,62,65,70]),(48,[60,64,67,70])]   # fa, re menor, si bemol, do
def silba(m,d=.3): t=T(d); f=hz(m)*(1+.006*np.sin(2*np.pi*6*t)); return np.sin(2*np.pi*np.cumsum(f*np.ones_like(t))/SR)*np.minimum(1,t/.03)*np.minimum(1,(d-t)/.08)*.5
MEL=[72,None,77,76,None,74,72,None,69,None,74,72,None,70,67,None]
def bloque(t0,t1,modo):
    k=int(round(t0/B))
    while k*B<t1:
        t=k*B
        if t>=t0-.01:
            bt=k%4; root,ch=AL[(k//4)%4]
            if modo in('salto','fiesta'):
                put(mus,bajo(root-12 if bt in(0,2) else root-5,.28),t,.30)
                for j in(.5,): 
                    for i,n in enumerate(ch[1:]): put(mus,pizz(n+12,.25),t+j*B,.085,[-.4,0,.4][i])
                m=MEL[k%16]
                if m: put(mus,marimba(m+12,.5),t,.15,-.3)
                put(mus,shk(),t+.5*B,.12,.3); put(mus,shk(.6),t+.75*B,.10,.3)
                if modo=='fiesta':
                    put(mus,kick(),t,.38); 
                    if m: put(mus,silba(m+12,.26),t,.07,.2)
                elif bt%2==0: put(mus,kick(),t,.38)
                if bt%2==1: put(mus,clap(),t,.33)
            elif modo=='carrera':     # pregunta y respuesta: sube medio tono cada compás
                up=(k-int(round(t0/B)))//4; r2=50+up; put(mus,bajo(r2-12,.22),t,.30); put(mus,bajo(r2-12,.16),t+.5*B,.22); put(mus,kick(),t,.34)
                for j in range(4): put(mus,pizz(r2+12+[0,3,7,10][(k+j)%4],.18),t+j*B/4,.11,.5*(-1)**j)
                put(mus,shk(),t+.25*B,.10); put(mus,shk(),t+.75*B,.10)
                if bt%2==1: put(mus,clap(),t,.22)
            elif modo=='tunel':
                r2=[43,43,46,45][(k//4)%4]; put(mus,bajo(r2-12,.5),t,.24)
                for j in range(3): put(mus,marimba(r2+24+[0,6,3,9,12,6][(k*3+j)%6],.35),t+j*B/3,.10,.6*(-1)**(j+k))
                put(mus,tic(),t,.35,-.3); put(mus,tic()*.7,t+.5*B,.35,.3)
        k+=1
g=.62; te=cuando('enreda')-.05; tn=cuando('no hay cita')-.02; t1=cuando('solo dos horas')+.12; t2=t1+.42; tm=cuando('tres mensajes',1)-.05
bloque(0,te-.2,'salto'); bloque(7.1,9.4,'salto'); bloque(9.42,14.0,'carrera'); bloque(17.6,t1-.5,'tunel'); bloque(t2+.35,29.9,'salto'); bloque(29.95,DUR-.9,'fiesta')
for i,n in enumerate((65,69,72,77,81)): put(mus,marimba(n+12,1.2),DUR-.9+i*.05,.16,-.4+.2*i)
put(mus,bajo(41,.6),DUR-.9,.35)
for i,(n,t) in enumerate(((45,14.1),(44,14.8),(43,15.5),(42,16.1))): put(mus,bajo(n-5,.4),t,.32); put(mus,pizz(n+24),t,.14)
# ---- efectos
def cuerda(f0=180,d=.3): t=T(d); return np.tanh(2*np.sin(2*np.pi*(f0*t+f0*1.6*t*t/d)))*np.exp(-t*9)*.22   # el hilo que se tensa
def boing(): t=T(.45); return np.sin(2*np.pi*(260*t+22*np.sin(2*np.pi*11*t)*np.exp(-t*6)/3))*np.exp(-t*7)*.3
def raya(): t=T(.16); return hp(rng.standard_normal(len(t)),1800)*np.sin(np.pi*t/.16)*.4
put(fx,whoosh(.4),0,.7); put(fx,golpeS(1.1),g,.9); put(fx,raya(),g,.8); put(fx,raya(),g+.13,.8); put(fx,cae(.5),g+.2,.7)
for k in range(9): put(fx,cuerda(150+k*22,.24),2.0+k*.17,.5,.5*(-1)**k)
for t in(3.45,6.9,9.27,17.45,29.8,31.95,34.5,39.15): put(fx,whoosh(),t,.7)
for k in range(5): put(fx,boing(),3.85+k*.449,.35)
put(fx,sube(1.2),te-.2,1.0); put(fx,cae(1.2),te+.1,.8)
for k in range(8): put(fx,cuerda(200+30*k,.2),te+k*.13,.45,.6*(-1)**k)
put(fx,bee(340,.5),TM[0]+.05,.55); put(fx,pop(500),7.75,.6)
for i,t in enumerate(TM): put(fx,pop(330+i*45),t,.9,-.4 if i%2 else .4); put(fx,ding(.45),t,.6,.4 if i%2==0 else -.4); put(fx,cuerda(140+i*26,.3),t+.08,.8 if i else 0)
put(fx,golpeS(1.1),14.12,.9); put(fx,bee(250,.9),cuando('todavía')+.15,.6,.3); put(fx,golpeS(1.2),tn+.2,.95); put(fx,raya(),tn+.16,.7)
for k in range(9): put(fx,whoosh(.42),17.7+k*.5,.28,.7*(-1)**k)
for k in range(18): put(fx,tic(),17.7+k*.25,.7,.5*(-1)**k)
put(fx,sube(.9),t1-.9,1.3)
for t in(t1,t2): put(fx,golpeS(1.3),t,1); put(fx,metal()*.5,t,.4)
for w,n in(('¿Hoy',79),('mañana',84)): put(fx,marimba(n,.8),cuando(w),.4); put(fx,marimba(n+4,.8),cuando(w)+.08,.3)
e=cuando('Escoge'); put(fx,pop(420),e,.8); put(fx,whoosh(.5),e+.05,.5); put(fx,boing(),e+.4,.7)
t3=cuando('Tres mensajes')
for k in range(3): put(fx,pop(450+k*90),t3+.05+k*.24,.8,.3)
put(fx,golpeS(.8),t3+.5,.7); h=cuando('hay cita',1)
for i,n in enumerate((77,81,84,89)): put(fx,marimba(n,.9),h+i*.06,.32)
put(fx,pop(380),cuando('Guárdalo'),.9); c_=cuando('cópialo hoy'); put(fx,tic(),c_,1.2); put(fx,pop(620),c_+.03,.8); put(fx,marimba(84,.6),c_+.08,.35)
for k in range(22): put(fx,tic(),34.8+k*.205,.35,-.4)
w=cuando('WhatsApp'); o=cuando('las ofrece por ti'); put(fx,boing(),w-.35,.6); put(fx,ding(.7),w-.15,.7,.3); put(fx,pop(560),o-.05,.8,.3); put(fx,ding(.5),o+.75,.6,.3)
for i,n in enumerate((77,81,84)): put(fx,marimba(n,.8),o+1.12+i*.06,.32)
g=cuando('GUÍA'); put(fx,golpeS(.6),g,.6)
for i in range(4): put(fx,tic(),g-.05+i*.083,.8)
for i in range(3): put(fx,pop(420+i*110),tm+i*.26,.9,.3*(i-1))
p=cuando('plantado'); put(fx,sube(.4),p-.45,.7); put(fx,golpeS(1),p-.02,.9); put(fx,boing(),p+.02,.9); put(fx,bee(360,.6),p+.1,.5,.4); put(fx,pop(300),45.5,1); put(fx,marimba(89,1),45.62,.3)
mezcla(.70)
