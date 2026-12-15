# Prototype local Windows — LivePortrait

Ce dossier prépare un premier banc d'essai local pour l'animation d'un portrait importé. Il n'est pas encore relié à la caméra virtuelle LIVE BARA BLACK.

## Ce que ce prototype permet

- Installer le dépôt officiel LivePortrait sur le PC Windows.
- Exécuter son interface Gradio uniquement sur `127.0.0.1`.
- Tester une photo de référence avec une vidéo de mouvement choisie localement.
- Garder les médias sur le PC : ne pas utiliser de lien public Gradio (`--share`).

Le dépôt officiel décrit une inférence image + vidéo de mouvement et recommande un cadrage centré sur le visage avec peu de mouvements d'épaules. Il génère une vidéo de résultat ; ce n'est pas un moteur webcam temps réel ni un système corps entier. Voir https://github.com/KwaiVGI/LivePortrait.

## Pré-requis

- Windows 10 x64.
- Git for Windows avec Git LFS.
- Miniconda ou Anaconda.
- FFmpeg et ffprobe accessibles dans PATH.
- Connexion Internet uniquement pour récupérer le code et les dépendances/modèles.
- Espace disque suffisant pour Python, PyTorch et les poids IA. La taille totale varie selon les versions et les dépendances.

Aucun GPU précis n'est présumé. Le temps d'inférence dépend du matériel ; un PC sans GPU compatible peut être trop lent.

## Diagnostic du PC avant installation

Avant de télécharger les dépendances et les poids IA, ouvre PowerShell dans ce dossier et lance :

`./CHECK-PC.ps1`

Le script affiche localement le processeur, la mémoire disponible, l'espace disque, les cartes graphiques et la présence de quelques outils. Il ne modifie rien et n'envoie aucune donnée. Copie-colle le résultat dans la conversation pour choisir une installation adaptée au matériel réel.

## Installation

1. Ouvre PowerShell dans ce dossier.
2. Si Windows bloque les scripts locaux, autorise uniquement pour cette fenêtre :
   `Set-ExecutionPolicy -Scope Process Bypass`
3. Lance :
   `./INSTALL-WINDOWS.ps1`
4. Le script clone le dépôt officiel et installe les dépendances dans l'environnement Conda `livebara-liveportrait`.
5. Le script ne télécharge pas automatiquement les poids IA. Vérifie ton espace disque et ta connexion, puis lance `./DOWNLOAD-WEIGHTS.ps1`. Ce script utilise Git LFS, vérifie la présence des fichiers essentiels et refuse d’écraser un dossier de poids déjà existant.
6. Lance `RUN-WINDOWS.bat`, puis ouvre `http://127.0.0.1:7860` sur le même PC.

## Test

- Choisis une photo de référence nette, de préférence visage visible de face.
- Choisis une courte vidéo de mouvement cadrée sur le visage.
- Lance la génération dans l'interface locale.
- Vérifie les yeux, la bouche, les rotations de tête, les artefacts et la fluidité.
- Ne téléverse aucune photo privée sur un espace public.

## Limites impératives

- Le moteur officiel documenté prend une vidéo de conduite et génère un fichier vidéo. Cette interface n'est pas le suivi live du site.
- Ce prototype ne reproduit pas les bras, mains, jambes et posture complète de façon photoréaliste.
- Il n'est pas relié à `public/index.html`, au pont WebSocket ou à Softcam.
- Il ne crée pas encore une caméra virtuelle sélectionnable dans les applications.
- Ne pas diffuser le résultat comme si le mode live complet était prêt.
- Vérifier séparément les licences du code, des poids et des modèles tiers avant redistribution ou usage commercial.

## Budget et confidentialité

- Aucun appel ChapCam.
- Aucune clé API ChapCam.
- Aucun service d'inférence payant.
- Interface locale seulement : ne pas ajouter `--share`.
- Les médias de test restent sur le PC.
