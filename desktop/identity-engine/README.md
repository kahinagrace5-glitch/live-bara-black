# LIVE BARA BLACK — moteur d'identité animé

## Contrat obligatoire du moteur

Le moteur reçoit une image d'identité choisie par l'utilisateur et des repères de mouvement issus de la caméra locale. Il doit produire un rendu indépendant de la caméra réelle.

Entrées :
- image de référence (photo de la personne à animer) ;
- repères visage (maillage, pose de tête et expressions) ;
- repères corps (épaules, coudes, poignets, hanches, genoux, chevilles) ;
- repères des mains si disponibles ;
- horodatage monotone et profil de performance de l'appareil.

Sortie :
- un canvas RGBA final, 640 × 480 pour le pont Windows actuel ;
- uniquement la personne de référence animée et son décor choisi ;
- aucune image brute de la webcam, aucun calque de squelette, aucun retour caméra ;
- état explicite : initializing, tracking, rendering, degraded ou unavailable.

## Architecture en deux profils

### Android / navigateur mobile
- Inférence locale et progressive ; aucun envoi de la caméra vers le Worker ou D1.
- Priorité à la stabilité : résolution adaptative, cadence limitée, réduction de qualité en cas de chauffe.
- Prévoir un moteur visage léger en premier, puis le transfert du corps entier lorsque le modèle et la mémoire le permettent.
- Ne pas présenter un simple maillage facial ou une silhouette 2D comme une transformation complète de la personne.
- Le navigateur Android ne peut pas exposer une caméra virtuelle système à toutes les applications. La diffusion doit passer par une sortie compatible (par exemple WebRTC dans une application ou un navigateur qui l'accepte).

### Windows 10 x64
- Inférence locale sur le PC ; GPU utilisé seulement s'il est compatible.
- Le moteur anime l'identité de référence et rend chaque image dans son propre canvas final.
- Le pont local transmet exclusivement ce canvas final au compagnon Windows.
- Le compagnon publie ce rendu via le pilote de caméra virtuelle natif, sans OBS.

## Interface attendue

Le futur adaptateur doit exposer :
- `initialize({ identityImage, deviceProfile })`
- `updateMotion({ face, pose, hands, timestamp })`
- `renderTo(canvas)`
- `getStatus()`
- `dispose()`

L'interface ne doit jamais basculer silencieusement vers la vidéo réelle si le moteur d'identité échoue. En cas d'erreur, la sortie doit rester vide ou afficher un état d'indisponibilité.

## Sécurité et budget

- Construction et tests gratuits uniquement.
- Aucun appel ChapCam, aucun endpoint de session, de vérification ou d'arrêt ChapCam.
- Ne jamais lire ni transmettre le secret `CHAPCAM_API_KEY` depuis le navigateur.
- Les images et vidéos restent locales pendant les tests.
- Aucun transfert de média par D1 ; D1 ne pourra servir qu'à un éventuel échange de petits messages de contrôle.

## Critères de validation avant d'annoncer la fonction

1. La photo importée devient le sujet animé, pas une image fixe.
2. Les expressions et rotations de tête suivent la personne filmée sans montrer son visage réel.
3. Les mouvements du torse, des bras et des mains sont reproduits sur la même identité.
4. Les mouvements des jambes et la posture sont reproduits lorsque le corps est visible.
5. Le décor reste cohérent et aucun flux webcam n'apparaît dans la sortie.
6. Le rendu tient une cadence utilisable sur l'appareil ciblé sans surchauffe excessive.
7. Le test est réalisé séparément sur Samsung A14 et Windows 10.
8. La caméra virtuelle Windows est réellement sélectionnable dans une application de visioconférence compatible.

## État actuel vérifié

Le site capture la caméra et détecte des repères visage/corps/mains. Il affiche encore la photo de référence sans l'animer. Le rendu final d'identité, le transfert photoréaliste corps entier, la transformation vocale et la liaison mobile-vers-PC ne sont pas encore intégrés. Le compagnon Windows et le pilote Softcam ne sont pas compilés/testés. Aucun de ces éléments ne doit être présenté comme opérationnel avant les essais ci-dessus.
