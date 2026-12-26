"""Une las escenas: transiciones (zoom, whip, whipv, nada) y subtítulos encima."""
from fondos import *
D=.17
ZOOM_ESCENA=.035
def acercar(f,a,b):
  """ADR-053: cada escena se acerca despacio (3,5 % de principio a fin), como la cámara de los reels que enganchan."""
  def g(c,t):
      with cam(c,W/2,H/2,1+ZOOM_ESCENA*io(pr(t,a,b))): f(c,t)
  return g
def montar(ESC,TRANS):
  """devuelve la función que pinta el cuadro del segundo t, con transición entre escenas y subtítulo"""
  def cuadro(c,t):
      c.clear(0xFF000000); i=next(k for k,(a,b,_) in enumerate(ESC) if a<=t<b); a,b,f=ESC[i]; f=acercar(f,a,b)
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
  return cuadro
