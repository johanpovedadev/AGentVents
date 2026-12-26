"""Música y efectos propios (sin samples ni canciones de nadie), hechos con numpy y cuadrados con el guion."""
import sys, wave
import numpy as np
from lib import cuando,DUR
SR=44100; N=int(DUR*SR); rng=np.random.default_rng(3)
mus=np.zeros((N,2)); fx=np.zeros((N,2))
def put(b,s,t,g=1,pan=0):
    i=int(t*SR); 
    if i<0 or i>=N: return
    s=s[:N-i]; b[i:i+len(s),0]+=s*g*np.sqrt((1-pan)/2)*1.4; b[i:i+len(s),1]+=s*g*np.sqrt((1+pan)/2)*1.4
T=lambda d:np.arange(int(d*SR))/SR
hz=lambda m:440*2**((m-69)/12)
def lp(x,f):
    X=np.fft.rfft(x); q=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(X/(1+(q/f)**4)**.5,len(x))
def hp(x,f):
    X=np.fft.rfft(x); q=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(X*((q/f)**2/(1+(q/f)**2)),len(x))
def marimba(m,d=.5): t=T(d);f=hz(m);return (np.sin(2*np.pi*f*t)*np.exp(-t*7)+.35*np.sin(2*np.pi*f*3.93*t)*np.exp(-t*22)+.12*np.sin(2*np.pi*f*9.2*t)*np.exp(-t*45))*np.minimum(1,t/.002)
def pizz(m,d=.35):
    t=T(d);f=hz(m);x=sum(np.sin(2*np.pi*f*k*t)/k*np.exp(-t*(6+3*k)) for k in range(1,9));return x*np.minimum(1,t/.003)
def bajo(m,d=.32): t=T(d);f=hz(m);return np.tanh(1.6*(np.sin(2*np.pi*f*t)+.4*np.sin(4*np.pi*f*t)*np.exp(-t*9)))*np.exp(-t*4.5)*np.minimum(1,t/.004)*np.minimum(1,(d-t)/.03)
def kick(): t=T(.26);return np.sin(2*np.pi*(48*t+ (150-48)/38*(1-np.exp(-38*t))))*np.exp(-t*13)
def clap(): 
    t=T(.2);n=hp(rng.standard_normal(len(t)),1100);e=sum(np.exp(-np.maximum(0,t-k)*60)*(t>=k) for k in(0,.011,.022))+.5*np.exp(-t*18);return lp(n*e,7000)*.35
def shk(a=1): t=T(.06);return hp(rng.standard_normal(len(t)),6000)*np.exp(-t*60)*a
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
def maquina(d,det=0):
    t=T(d); f=118*(1+.03*np.sin(2*np.pi*3.1*t)+det); ph=2*np.pi*np.cumsum(f*np.ones_like(t))/SR; x=sum(np.sin(ph*k)/k for k in range(1,16)); e=np.minimum(1,t/.05)*np.minimum(1,(d-t)/.08); return lp(np.tanh(x),3200)*e*.16
def ding(a=1): t=T(.7); return a*(np.sin(2*np.pi*1318*t)*np.exp(-t*8)+.8*np.sin(2*np.pi*1760*t)*np.exp(-np.maximum(0,t-.09)*7)*(t>.09)+.2*np.sin(2*np.pi*2637*t)*np.exp(-t*16))*.28
def vib(): t=T(.3); return lp(np.sign(np.sin(2*np.pi*165*t)),500)*np.minimum(1,t/.02)*np.minimum(1,(.3-t)/.03)*.2
def whoosh(d=.36,up=True):
    t=T(d);n=rng.standard_normal(len(t)); e=np.sin(np.pi*t/d)**2; a=lp(hp(n,300),1300); b=lp(hp(n,1500),6500); k=t/d if up else 1-t/d; return (a*(1-k)+b*k)*e*.5
def pop(f=420): t=T(.11); return np.sin(2*np.pi*(f*t+f*5*t*t))*np.exp(-t*32)*.45
def golpeS(g=1): t=T(.6); return g*(np.sin(2*np.pi*(45*t+4*(1-np.exp(-30*t))))*np.exp(-t*7)+.5*lp(rng.standard_normal(len(t)),900)*np.exp(-t*16))*.7
def metal(): t=T(.9); return sum(np.sin(2*np.pi*f*t+f)*np.exp(-t*d) for f,d in((523,6),(811,7),(1247,9),(1893,11),(2711,15)))*.10+hp(rng.standard_normal(len(t)),2500)*np.exp(-t*20)*.16
def bee(f0=300,d=.8):
    t=T(d); f=f0*(1-.12*t/d)*(1+.035*np.sin(2*np.pi*8.5*t)); ph=2*np.pi*np.cumsum(f)/SR; x=sum(np.sin(ph*k)*(np.exp(-((f0*k-620)/230)**2)+.8*np.exp(-((f0*k-1750)/330)**2)+.35*np.exp(-((f0*k-2600)/400)**2)+.05) for k in range(1,16)); tr=.55+.45*np.sin(2*np.pi*8.5*t+1); return x*tr*np.minimum(1,t/.05)*np.minimum(1,(d-t)/.18)*.22
def tic(): t=T(.05); return np.sin(2*np.pi*1900*t)*np.exp(-t*110)*.3
def sube(d=1): t=T(d); return np.sin(2*np.pi*(220*t+330*t*t/d))*np.minimum(1,t/.1)*(t/d)**2*.12
def cae(d=.8): t=T(d); return np.sin(2*np.pi*(900*t-430*t*t/d+6*np.sin(2*np.pi*7*t)/7))*np.minimum(1,t/.02)*np.minimum(1,(d-t)/.1)*.13
def silbato(t0=0):
    t=T(.55); return sum(np.sin(2*np.pi*f*t+.5*np.sin(2*np.pi*5*t)) for f in(587,740,880))*np.minimum(1,t/.05)*np.minimum(1,(.55-t)/.12)*.055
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
# mezcla con agache de música en golpes y dinámica
mix=mus*.8+fx*.8
pk=np.abs(mix).max(); mix=np.tanh(mix/pk*2.1)/np.tanh(2.1)*.86
fo=np.minimum(1,(N-np.arange(N))/(.35*SR)); mix*=fo[:,None]
w=wave.open(sys.argv[1] if len(sys.argv)>1 else 'audio.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes()); w.close(); print('pico',np.abs(mix).max(),'rms dB',20*np.log10(np.sqrt((mix**2).mean())))
