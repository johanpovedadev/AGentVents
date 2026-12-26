"""Instrumentos y efectos propios (sin samples ni canciones de nadie), hechos con numpy. Los usan los audio.py de cada historia."""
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
def mezcla(nivel=.86):
    """suma música y efectos, nivela y escribe el wav que se pide por consola"""
    mix=mus*.8+fx*.8
    pk=np.abs(mix).max(); mix=np.tanh(mix/pk*2.1)/np.tanh(2.1)*nivel
    fo=np.minimum(1,(N-np.arange(N))/(.35*SR)); mix*=fo[:,None]
    w=wave.open(sys.argv[1] if len(sys.argv)>1 else 'audio.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes()); w.close(); print('pico',np.abs(mix).max(),'rms dB',20*np.log10(np.sqrt((mix**2).mean())))
