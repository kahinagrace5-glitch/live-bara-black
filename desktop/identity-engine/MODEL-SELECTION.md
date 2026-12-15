# LIVE BARA BLACK — évaluation des moteurs d'animation

Dernière vérification : 15 décembre 2026

## Décision

Aucun des moteurs examinés ci-dessous ne peut être intégré honnêtement comme moteur final LIVE BARA BLACK sans essais supplémentaires. Le besoin du produit est plus exigeant qu'une animation de visage : conserver l'identité de la photo et reproduire en direct les mouvements de la tête, du torse, des bras, des mains et, si le corps est visible, des jambes, sans jamais montrer la webcam.

La sortie doit rester fail-closed : si le moteur n'est pas prêt, ne pas remplacer le rendu par la webcam ou par un avatar générique.

## Candidats examinés

### 1. LivePortrait — candidat portrait/visage sur Windows, pas moteur corps entier

Dépôt : https://github.com/KwaiVGI/LivePortrait

- Implémentation officielle PyTorch d'animation de portrait.
- Le parcours documenté demande Python 3.10, Conda, FFmpeg, PyTorch et des poids pré-entraînés.
- Le mode d'inférence documenté prend une image ou vidéo source et une vidéo de mouvement, puis produit un fichier vidéo. Ce n'est pas, à lui seul, une API temps réel qui reçoit les landmarks MediaPipe du site.
- Le guide demande une vidéo de conduite cadrée sur le visage et recommande de limiter les mouvements d'épaules.
- Conclusion : intéressant pour un prototype local de visage/tête sur PC compatible, mais insuffisant pour le corps entier et pas encore adapté au flux temps réel actuel.

### 2. Thin-Plate-Spline Motion Model (TPSMM) — transfert d'image, candidat expérimental

Dépôt : https://github.com/yoyo-nb/Thin-Plate-Spline-Motion-Model

- Projet de recherche CVPR 2022, licence MIT sur le dépôt.
- La démo documentée anime une image source à partir d'une vidéo de conduite.
- Les dépendances épinglées sont anciennes (notamment PyTorch 1.10.0 + CUDA 11.3 dans le fichier requirements examiné).
- Les instructions de démonstration reposent sur Python et un checkpoint pré-entraîné ; la documentation d'évaluation utilise CUDA.
- Conclusion : piste de laboratoire pour tester le transfert de pose d'une personne entière, mais pas un moteur mobile ou temps réel prêt à brancher. Il faut vérifier la licence du checkpoint/dataset séparément de la licence du code.

### 3. First Order Motion Model (FOMM) — pas retenu comme base produit

Dépôt : https://github.com/AliaksandrSiarohin/first-order-model

- Modèle de recherche historique pour transférer le mouvement d'une vidéo vers une image.
- Le dépôt historique est signalé comme peu maintenu/abandonné par une analyse externe ; la pile logicielle est ancienne.
- Des exports Qualcomm existent, mais les mesures publiées concernent des appareils Snapdragon récents et ne prouvent pas la compatibilité avec le Samsung A14.
- Conclusion : utile comme référence technique, pas comme base principale de production.

## Architecture retenue pour poursuivre

### PC Windows 10

1. Conserver MediaPipe pour l'acquisition locale des repères de mouvement.
2. Ajouter un moteur d'identité natif/local séparé du frontend.
3. Utiliser LivePortrait uniquement comme piste d'essai portrait/tête, après vérification de licence des poids et benchmark du PC.
4. Évaluer séparément un moteur d'animation articulée du corps entier. Ne pas assimiler un squelette 2D à une animation photoréaliste de l'identité.
5. Produire exclusivement un canvas final RGBA 640 × 480 contenant l'identité animée et le décor.
6. Envoyer uniquement ce canvas au compagnon caméra virtuelle existant.

### Android Samsung A14

- Continuer l'interface et le suivi léger déjà présents.
- Ne pas charger LivePortrait ou un gros modèle PyTorch dans le navigateur mobile.
- Le Samsung A14 existe en variantes matérielles différentes ; aucun benchmark de ce téléphone n'a encore été effectué.
- Prévoir un moteur mobile séparé uniquement après mesure réelle de mémoire, cadence, chauffe et compatibilité du chipset exact.
- Un site Android ne peut pas créer une caméra virtuelle système disponible dans toutes les applications.

## Conditions obligatoires avant intégration

- Examiner la licence du code ET celle de chaque poids pré-entraîné.
- Télécharger les modèles uniquement depuis leurs dépôts officiels, sans service d'inférence payant.
- Vérifier la taille des poids et l'espace disque avant téléchargement.
- Mesurer l'inférence locale sur le PC réel ; ne pas supposer qu'un GPU NVIDIA est présent.
- Ne pas envoyer les photos, vidéos ou images webcam au Worker/D1.
- Ne jamais appeler ChapCam, ni lire ou exposer CHAPCAM_API_KEY.
- En cas d'échec du moteur, afficher « moteur indisponible » et garder la sortie vidéo vide.

## État au moment de cette évaluation

- Capture locale et repères MediaPipe : présents dans le site.
- Animation de la photo de référence en direct : absente.
- Transfert photoréaliste corps entier : absent.
- Transformation vocale : absente.
- Pont mobile vers PC : absent.
- Compagnon Windows et caméra virtuelle Softcam : code présent, compilation et tests réels non effectués.

Cette évaluation ne constitue pas une déclaration de fonctionnement. Elle sert à éviter d'intégrer un modèle inadapté et à guider le prochain prototype local.
