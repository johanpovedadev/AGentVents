"""Hoja de contactos para revisar: python3 hoja.py salida.png columnas seg1 seg2 ... [--historia ../dos-horas]"""
import sys
import historia
from escenas import *
def png(t,esc=1):
    s=skia.Surface(W,H)
    with s as c: cuadro(c,t)
    return s.makeImageSnapshot()
if __name__=='__main__':
    out=sys.argv[1]; col=int(sys.argv[2]); ts=[float(x) for x in sys.argv[3:]]; k=.42 if len(ts)<=8 else .3
    w,h=int(W*k),int(H*k); S=skia.Surface(col*w,-(-len(ts)//col)*h)
    with S as c:
        for i,t in enumerate(ts): 
            dimg(c,png(t).withDefaultMipmaps(),i%col*w,i//col*h,i%col*w+w-4,i//col*h+h-4); text(c,f'{t:.2f}',i%col*w+60,i//col*h+30,24)
    S.makeImageSnapshot().save(out,skia.kPNG)
