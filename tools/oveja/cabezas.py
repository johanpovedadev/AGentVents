"""Saca las cabezas de Lion a triple tamaño (y caras nuevas: mirando el celular, susto, pena) en cabezas/."""
import os,sys
AQUI=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,os.path.dirname(AQUI)); os.makedirs(os.path.join(AQUI,'cabezas'),exist_ok=True)
import dibujarLionExpresiones as D
X=D.EXPRESIONES
X.update({
 'cel':dict(ojos='normal',cejas='una_arriba',boca='lado',mira=(6,5)),
 'cel_feliz':dict(ojos='normal',cejas='arriba',boca='sonrisa',mira=(6,5)),
 'abajo':dict(ojos='normal',cejas='normal',boca='sonrisa',mira=(-3,7)),
 'susto':dict(ojos='grandes',cejas='muy_arriba',boca='o',mira=(-3,5)),
 'pena':dict(ojos='normal',cejas='preocupadas',boca='ondulada',mira=(-4,5)),
 'pena2':dict(ojos='normal',cejas='preocupadas',boca='ondulada',mira=(0,0)),
 'guino_h':dict(ojos='guino',cejas='arriba',boca='abierta'),
})
for n in ['neutral','hablando','parpadeo','feliz','sorprendido','celebrando','cel','cel_feliz','abajo','susto','pena','pena2','guino_h','decidido']:
    L=D.Lienzo();D.cabeza(L,n)
    L.img.crop((150*3,190*3,450*3,492*3)).save(os.path.join(AQUI,'cabezas',f'{n}.png'))
