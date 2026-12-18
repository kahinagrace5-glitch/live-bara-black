# LIVE BARA BLACK — Architecture cible

## 1. Principes

- Conserver l'application web et le Worker Cloudflare comme point d'entrée.
- Séparer les fonctions web, les données privées, les moteurs IA et les composants natifs.
- Ne jamais exécuter une inférence vidéo ou vocale lourde dans le Worker edge.
- Utiliser des adaptateurs de modèles afin de remplacer un fournisseur sans réécrire l'application.
- N'afficher un module comme opérationnel qu'après un test réel de bout en bout.

## 2. Architecture logique

```text
Navigateur / application web
  ├─ Authentification et espace personnel
  ├─ Galerie d'apparences et de profils vocaux
  ├─ Capture caméra / microphone
  ├─ MediaPipe : repères visage, pose et mains
  ├─ Prévisualisation et métriques
  └─ WebRTC / flux média
          │ API HTTPS authentifiée
          ▼
Cloudflare Worker
  ├─ Sessions et contrôle d'accès
  ├─ API des apparences / profils / consentements
  ├─ API de supervision
  └─ D1 : comptes, sessions, métadonnées et autorisations
          │
          ├──────── Cloudflare R2 : photos, audio et médias privés
          │
          ▼
Services d'inférence isolés (conteneurs GPU)
  ├─ Live Identity Engine : rendu humain photoréaliste
  ├─ Full Body Motion Sync : pose et transfert de mouvement
  ├─ Live Voice Identity Engine : conversion vocale
  ├─ Voice2Face : animation faciale pilotée par la parole
  └─ Realtime Audio Video Sync : horodatage et buffers
          │
          ▼
Compagnon natif Windows
  ├─ Caméra virtuelle système
  ├─ Microphone virtuel système
  └─ Contrôle local, installation et mises à jour
```

## 3. Responsabilités des couches

### Application web

L'application actuelle utilise HTML, CSS et JavaScript natif. Il est préférable de conserver cette base pendant la stabilisation de la Phase 1 plutôt que de faire une migration React/Next.js sans nécessité immédiate.

Le navigateur gère l'interface, les autorisations caméra/microphone, la capture locale, les repères de mouvement et la prévisualisation. MediaPipe fournit des repères faciaux, corporels et des mains ; ces repères ne constituent pas à eux seuls un remplacement d'identité photoréaliste.

### API et données

Le Worker Cloudflare authentifie chaque requête et vérifie le propriétaire de chaque ressource. D1 conserve les comptes, sessions, métadonnées, consentements et états des traitements.

R2 est la cible recommandée pour les fichiers binaires privés. Les clés d'objets doivent être cloisonnées par identifiant utilisateur ; les accès doivent passer par le Worker ou des URL temporaires à durée courte. Le stockage Base64 en D1 introduit dans la première itération de galerie est une solution transitoire de petite capacité, pas le stockage final des médias.

### Moteurs IA

Les moteurs lourds doivent être servis séparément derrière une API authentifiée. Chaque moteur expose une interface versionnée et un adaptateur de modèle. Les tâches doivent préciser les contraintes GPU, mémoire, résolution, fréquence d'images et latence.

- Le suivi facial/pose/mains peut fonctionner dans le navigateur sur des appareils compatibles.
- Le rendu humain photoréaliste en direct nécessite un modèle dédié et généralement un GPU adapté.
- La conversion vocale en continu nécessite un modèle speech-to-speech ou voice-conversion, un flux audio segmenté, un VAD et un tampon de sortie.
- Voice2Face peut synchroniser les lèvres et certaines expressions avec la parole ; il ne doit pas prétendre reconstituer des gestes corporels sans source de mouvement.

### Synchronisation audiovisuelle

Chaque trame et bloc audio doit conserver un horodatage monotone. Le gestionnaire de synchronisation mesure les retards de capture, d'inférence et de sortie, puis ajuste les buffers dans des limites configurées. Les indicateurs doivent refléter les mesures réellement obtenues.

### Composant Windows

Une page web ne peut pas installer un périphérique webcam ou microphone système. Le compagnon Windows devra être un programme natif installé séparément, qui reçoit le flux média local et le publie dans des périphériques virtuels reconnus par les applications. La signature, l'installation, les mises à jour et les tests avec Zoom/Meet/Teams/Discord/OBS sont des livrables distincts.

## 4. Données et confidentialité

- Identité utilisateur vérifiée par session serveur HttpOnly.
- Toutes les lectures, modifications et suppressions de ressources filtrées par `user_id`.
- Images et voix privées par défaut.
- Consentement explicite avant toute création de profil vocal ou utilisation d'une apparence tierce.
- Aucun enregistrement d'appel par défaut.
- Suppression des ressources liées au compte lors de sa suppression.
- Secrets fournisseurs conservés uniquement dans les secrets du service, jamais dans le navigateur ou le dépôt Git.
- Journalisation des métadonnées techniques sans conserver le contenu des appels.

## 5. Déploiement et coûts

- Cloudflare Worker + D1 pour l'API et les comptes.
- Cloudflare R2 pour le stockage privé des médias.
- Service GPU séparé pour les modèles de rendu et de conversion vocale.
- Compagnon Windows distribué avec un installateur signé.

La couche Worker et les fonctions de suivi web peuvent être exploitées à faible coût, mais un moteur photoréaliste et une conversion vocale en direct de qualité nécessitent souvent des ressources GPU. Aucun coût d'inférence ne doit être engagé avant affichage du fournisseur, de la limite et de l'estimation à l'utilisateur.

## 6. État réel au début de la Phase 1

| Module | État constaté dans le dépôt |
|---|---|
| Authentification e-mail / mot de passe | Présente : inscription, connexion, sessions et suppression du compte |
| Récupération de mot de passe par e-mail | À ajouter : nécessite un fournisseur d'e-mail et un secret |
| Caméra navigateur | Code de capture présent ; test matériel réel à effectuer |
| Repères visage / pose / mains | Intégration MediaPipe présente ; dépend du navigateur, du CDN et de l'appareil |
| Galerie privée multi-utilisateur | Première version ajoutée dans la branche Phase 1 |
| Transformation humaine photoréaliste | Non intégrée |
| Transfert de mouvement complet vers une identité humaine | Non intégré |
| Clonage et conversion vocale temps réel | Non opérationnels ; moteur et adaptateur à connecter |
| Caméra et microphone virtuels système | Non validés comme périphériques installables et utilisables |
| Administration multi-utilisateur | À développer |

## 7. Ordre de réalisation

1. Terminer et déployer la Phase 1 : comptes, galerie privée, tests d'isolation des utilisateurs, récupération de mot de passe.
2. Stabiliser la capture et le suivi facial/corporel sur les appareils cibles.
3. Sélectionner et évaluer un moteur de rendu photoréaliste avec tests de latence et de stabilité.
4. Intégrer le transfert corporel sans inventer les parties cachées.
5. Ajouter les profils vocaux autorisés, puis la conversion vocale temps réel.
6. Synchroniser les flux audio/vidéo et développer Voice2Face.
7. Développer et signer le compagnon Windows pour caméra et microphone virtuels.
8. Ajouter l'administration, la surveillance, les limites d'usage et les contrôles de sécurité.

Chaque étape doit être validée par un test réel avant d'être marquée comme terminée.
