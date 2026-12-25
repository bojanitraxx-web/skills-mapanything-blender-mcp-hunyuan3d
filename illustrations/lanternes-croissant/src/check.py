"""Controle de l'EPS final. Usage : python check.py fichier.eps apercu.png"""
import re, subprocess, sys, tempfile, os
import numpy as np
from PIL import Image
eps, png = sys.argv[1:3]; t = open(eps, encoding='ascii').read()        # echoue si non ASCII
bb = list(map(int, re.search(r'%%BoundingBox: (.*)', t).group(1).split())); w, h = bb[2]-bb[0], bb[3]-bb[1]
ops = {k: len(re.findall(rf'(?<![\w/]){k}(?![\w])', t)) for k in ('image', 'imagemask', 'colorimage', 'shfill', 'findfont', 'show')}
print('entete', t[:23].strip(), '| bbox', bb, '| ratio', round(w/h, 4), '(16/9 = 1.7778)')
print('operateurs image/degrade/police :', ops); print('ligne max', max(map(len, t.split('\n'))), '| %.1f Mo' % (os.path.getsize(eps)/1e6), '| traces', len(re.findall(r'(?<=\s)f(?=\s)', t)))
im = np.asarray(Image.open(png).convert('RGB')).astype(int); H, W = im.shape[:2]; print('apercu', W, H)
L = im[:, :W*2//3]                                                       # deux tiers gauches
g = max(np.abs(np.diff(L, axis=0)).max(), np.abs(np.diff(L, axis=1)).max())
print('2/3 gauches : ecart max entre pixels voisins =', g, '(<=2 : degrade pur, aucun objet)')
warm = (im[..., 0] > im[..., 2]+15); xs = np.where(warm.any(0))[0]; print('objets dores : x de %.3f a %.3f de la largeur (tiers droit : >= 0.667)' % (xs.min()/W, xs.max()/W))
for n, e in (('haut', im[:3]), ('bas', im[-3:])): print('bord', n, 'ecart', np.abs(np.diff(e[:, :W//2], axis=0)).max())
print('noir pur aux bords :', int((im[[0, -1]].sum(2) == 0).sum()+(im[:, [0, -1]].sum(2) == 0).sum()))
