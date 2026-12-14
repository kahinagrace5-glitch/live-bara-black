# LIVE BARA BLACK — sortie caméra native sans OBS

## Décision technique

LIVE BARA BLACK ne dépendra pas d'OBS. Sur le PC Windows 10 x64, la sortie destinée aux applications d'appel sera publiée par une caméra virtuelle native DirectShow, alimentée par un petit compagnon Windows.

## Base libre retenue pour le prototype

- Projet : https://github.com/tshino/softcam
- Licence annoncée : MIT (vérifier les notices des composants tiers avant redistribution).
- Principe : le filtre DirectShow apparaît comme une caméra Windows et expose une API d'envoi d'images.
- L'installation du filtre demande une validation administrateur Windows (UAC).
- Les applications compatibles DirectShow peuvent sélectionner cette caméra.

## Architecture cible

1. LIVE BARA BLACK dans le navigateur capture les mouvements de la caméra réelle.
2. Le moteur d'identité anime la photo importée et produit des images propres (sans image de la webcam réelle).
3. Un canal local sécurisé transmet ces images au compagnon Windows.
4. Le compagnon convertit les images au format attendu et appelle l'API Softcam.
5. Windows expose « LIVE BARA BLACK Virtual Camera » aux applications d'appel.

Le flux envoyé à la caméra virtuelle doit être exclusivement le rendu de l'identité animée. La webcam physique reste une source de suivi et ne doit jamais être retransmise telle quelle.

## Sécurité et coûts

- Aucun appel à ChapCam ni à une API payante.
- Aucun envoi de photo ou de vidéo à un service tiers pour cette sortie locale.
- Le compagnon doit écouter uniquement sur l'interface locale, vérifier l'origine et exiger un jeton de session aléatoire.
- Arrêt du flux et libération de la caméra à la fermeture du compagnon ou de la session.

## État réel

Cette note fixe l'architecture de la sortie sans OBS. Le pilote/filtre, le compagnon Windows, le transport local et le moteur photoréaliste d'animation ne sont pas encore intégrés ni testés. La caméra virtuelle ne doit donc pas être annoncée comme disponible avant un test réel dans une application d'appel.
