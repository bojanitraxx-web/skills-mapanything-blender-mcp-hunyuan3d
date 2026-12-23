# Linx

Studio vidéo cinématique gratuit, dans le navigateur, en français. On décrit un plan, on ajoute une photo ou une vidéo, on règle la caméra, et on exporte un reel ou un film en MP4 jusqu'en 4K.

![L'écran principal de Linx : la source du plan à gauche, l'aperçu au centre, les mouvements de caméra à droite](apercu.jpg)

## Lancer Linx

Il faut [Node.js](https://nodejs.org) 22.12 ou plus récent.

```bash
cd linx
npm install
npm run dev
```

Ouvrez l'adresse affichée, en général http://localhost:5199, dans une version récente de Chrome, Edge, Safari ou Firefox. Une carte graphique, même intégrée, rend l'aperçu fluide et l'export plus rapide.

Pour mettre Linx en ligne : `npm run build`, puis déposez le dossier `dist` chez n'importe quel hébergeur de fichiers statiques. Il n'y a pas de serveur à gérer.

## Les quatre moteurs

| Moteur | Ce qu'il fait | Prix | Ce qu'il faut |
|---|---|---|---|
| **Linx Studio** | Dessine sept décors en 3D, met les photos en relief, étalonne les vidéos. Calcule réellement chaque image jusqu'en 4K. | Gratuit, sans limite | Rien |
| **IA gratuite** (LTX-2.3 et 2.5) | Vidéo créée par IA depuis un texte, une photo, ou une image de début et une de fin, avec le son. | Gratuit, mais limité : souvent un seul clip par jour sans compte, quelques-uns avec | Une connexion, et de préférence un [jeton Hugging Face](https://huggingface.co/settings/tokens) gratuit |
| **Votre carte graphique** (Wan 2.2 5B) | Vidéo créée par IA sur votre ordinateur, depuis un texte ou une photo. | Gratuit, sans limite | ComfyUI et une carte graphique d'au moins 8 Go |
| **Google Gemini Omni** | Le successeur de Veo : voix, sons, 4K. | Payant, facturé par Google | Une clé Gemini |

Les clips d'IA arrivent dans le montage comme les autres plans : look, effets, titres, musique et raccords s'y appliquent, et Linx les agrandit à la qualité d'export choisie.

### Régler ComfyUI

1. Installez [ComfyUI](https://github.com/comfyanonymous/ComfyUI) et ouvrez son modèle « Wan 2.2 5B » : il propose de télécharger les trois fichiers nécessaires.
2. Lancez-le avec `python main.py --enable-cors-header`, sans quoi le navigateur refuse de lui parler.
3. Dans Linx, page Réglages, vérifiez l'adresse (`http://127.0.0.1:8188` par défaut).

## Ce que Linx sait faire

- **Caméra** : 28 mouvements, à combiner par trois : travellings, orbites, crash zoom, effet Vertigo, bullet time, drone FPV, bras robotisé, hyperlapse…
- **Optique** : focale de 14 à 135 mm, ouverture, mise au point, angle d'obturateur, anamorphique.
- **Image** : 12 étalonnages, grain, halo, vignettage, bandes cinéma, 12 effets.
- **Montage** : plusieurs plans, 8 raccords, coupes calées sur le rythme, modèles prêts à l'emploi.
- **Son** : ambiances et bruitages liés à l'image, 4 musiques composées par le programme (libres de droits), morceau importé, voix off au micro.
- **Texte** : titres, accroches, sous-titres par petits groupes de mots.
- **Formats** : 9:16, 16:9, 4:5, 1:1, 21:9, en 720p, 1080p ou 4K, à 24, 30 ou 60 images par seconde.

## Limites à connaître

- Linx Studio dessine sept décors et six sujets, pas n'importe quelle scène. Pour un visage, un animal ou une action précise, il faut une IA ou votre propre image.
- L'IA gratuite dépend de Hugging Face, qui offre chaque jour [2 minutes de calcul sans compte et 5 avec un compte gratuit](https://huggingface.co/docs/hub/spaces-zerogpu). Un clip réserve au moins 75 secondes. Pour des clips d'IA sans limite, utilisez votre carte graphique avec ComfyUI.
- Les clips d'IA gratuits sont créés vers 1 500 pixels de long. L'export 4K les agrandit, il n'invente pas de détail.
- Un export 4K occupe la carte graphique. Sans carte graphique, un décor détaillé demande environ une minute par image en 4K : choisissez alors 720p.
- Les films sont gardés dans le navigateur. Téléchargez ceux qui comptent.

## Vie privée

Photos, vidéos, voix et projets restent sur l'appareil. Une image ne part que si vous choisissez un moteur d'IA en ligne, et seulement vers lui. Les clés sont gardées dans le navigateur et envoyées uniquement au service qu'elles ouvrent. Le modèle de relief (environ 40 Mo) est téléchargé une fois depuis Hugging Face.

## Pour modifier le code

```bash
npm test          # tests unitaires
npm run e2e       # l'application pilotée dans Chromium (demande Playwright)
npm run build     # vérifie les types et construit dist/
```

| Dossier | Contenu |
|---|---|
| `src/core` | Formats, mouvements de caméra, chronologie, lecture des descriptions |
| `src/gl` | Moteur d'image WebGL 2 : décors, relief, profondeur de champ, finition |
| `src/audio` | Ambiances, bruitages, musiques, mixage |
| `src/engines` | Connexions aux moteurs d'IA |
| `src/export` | Encodage MP4 |
| `src/ui` | Interface |

## Composants externes

[Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small-ONNX) (Apache-2.0) pour le relief, [Mediabunny](https://mediabunny.dev) (MPL-2.0) pour les fichiers vidéo, [Transformers.js](https://github.com/huggingface/transformers.js) (Apache-2.0), React (MIT), police Archivo (OFL). Les modèles LTX, Wan et Gemini ont leurs propres conditions d'utilisation : lisez-les avant un usage commercial.
