# LIVE BARA BLACK — plateforme multi-utilisateurs

## Positionnement

LIVE BARA BLACK est un produit public destiné à plusieurs personnes. Le développeur/propriétaire du dépôt n'est pas l'unique utilisateur. Chaque personne doit pouvoir créer son propre compte et utiliser son propre espace, depuis un téléphone Android ou un ordinateur Windows compatible.

## Ce qui existe déjà dans le dépôt

Le Worker `src/index.js` contient une première base de comptes :
- création de compte par adresse e-mail et mot de passe ;
- dérivation du mot de passe avec PBKDF2-SHA-256 (210 000 itérations et sel individuel) ;
- sessions aléatoires dont seul le hash SHA-256 est enregistré dans D1 ;
- cookie de session `HttpOnly; Secure; SameSite=Lax`, avec une durée actuelle de 7 jours ;
- routes `/api/auth/register`, `/api/auth/login`, `/api/auth/me` et `/api/auth/logout`.

Cette base est une fondation technique, pas encore un système d'authentification prêt pour une ouverture publique à grande échelle. Aucune vérification d'adresse e-mail, récupération de compte, limitation de tentatives, procédure de suppression de compte ou audit de sécurité complet n'est actuellement garanti par cette seule implémentation.

## Règles produit non négociables

1. **Isolation par compte** : toute donnée privée future doit être liée à un `user_id` obtenu côté serveur depuis la session vérifiée. Ne jamais faire confiance à un `user_id` envoyé par le navigateur.
2. **Aucune fuite entre comptes** : une personne ne peut lire, modifier, exporter ou supprimer les données d'une autre.
3. **Médias privés par défaut** : photo de référence, audio, vidéo et sorties générées ne sont jamais publics. Préférer le traitement local sur l'appareil ; ne transférer un média vers un serveur qu'avec une fonction clairement expliquée et un consentement explicite.
4. **Pas de média dans D1** : D1 conserve les comptes, sessions, préférences et métadonnées minimales ; pas de fichiers photo, vidéo ou audio.
5. **Suppression** : prévoir une fonction de suppression du compte et des médias associés, avec une politique de conservation courte et annoncée.
6. **Sécurité des sessions** : expiration, révocation à la déconnexion, protection contre les tentatives répétées, validation des entrées et contrôle d'origine/CSRF pour les actions sensibles.
7. **Consentement et droits** : l'utilisateur doit avoir le droit d'utiliser la photo et la voix importées. Interdire l'usurpation non consentie, l'escroquerie et les usages visant à tromper ou harceler.
8. **Limites honnêtes** : ne pas annoncer l'animation photoréaliste du corps entier, la voix transformée en direct, la caméra virtuelle ou le fonctionnement simultané de plusieurs utilisateurs tant que chaque fonction n'a pas été intégrée et testée sur les appareils concernés.

## Architecture cible

- **Frontend public** : interface commune, responsive, accessible sur mobile et ordinateur.
- **Identité** : comptes séparés et sessions sécurisées gérées par le Worker.
- **D1** : données de compte et métadonnées strictement nécessaires, toujours cloisonnées par utilisateur.
- **Traitement local** : caméra, suivi des mouvements et traitement des médias sur l'appareil autant que possible.
- **Moteur Windows** : moteur local et caméra virtuelle native, sans OBS, après compilation et tests réels.
- **Android** : expérience autonome adaptée aux ressources du téléphone ; ne pas promettre la parité avec Windows avant benchmark.
- **Services temps réel** : si une coordination distante devient nécessaire, utiliser le Worker pour la signalisation et non pour transporter les flux vidéo/audio. Évaluer WebRTC séparément.

## Étapes avant une ouverture publique

### Phase 1 — sécuriser la fondation
- auditer les routes d'inscription, connexion et déconnexion ;
- ajouter une limitation des tentatives et des protections anti-automatisation ;
- prévoir vérification d'e-mail et récupération de compte ;
- définir suppression/export des données et politique de confidentialité ;
- tester l'isolation de deux comptes distincts.

### Phase 2 — finaliser le produit fonctionnel
- intégrer un vrai moteur d'identité, sans fallback vers l'image de la webcam ;
- valider les mouvements et expressions sur Windows ;
- mesurer les performances Android sur plusieurs appareils, dont les modèles modestes ;
- intégrer et tester la voix en direct séparément ;
- compiler et tester le compagnon et la caméra virtuelle Windows.

### Phase 3 — préparer la montée en charge
- mesurer CPU, mémoire, stockage et consommation réseau par session ;
- définir des limites d'utilisation et une gestion propre des erreurs ;
- effectuer des tests de charge avec plusieurs comptes ;
- publier les conditions d'utilisation, la politique de confidentialité et les limites connues.

## État actuel à ne pas masquer

À la date de cette note :
- comptes et sessions : première implémentation présente dans le Worker, audit et durcissement encore nécessaires ;
- suivi des repères caméra : présent dans le frontend ;
- animation de l'identité importée : moteur non intégré ; la photo reste statique ;
- transformation vocale en direct : non intégrée ;
- compagnon Windows et caméra virtuelle : prototype source présent, compilation et tests non effectués ;
- pont mobile-vers-PC : non intégré ;
- ChapCam : désactivé par le Worker (HTTP 410) pour préserver le budget de développement à 0 FCFA. Ne pas réactiver ni appeler ses routes pendant les travaux gratuits.

**Règle de livraison :** chaque nouvelle fonction doit être étiquetée comme « intégrée », « expérimentale » ou « à venir », puis vérifiée sur les appareils ciblés avant d'être annoncée comme opérationnelle.
