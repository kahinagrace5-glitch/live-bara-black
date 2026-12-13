# LIVE BARA BLACK — conversion vocale en temps réel

## Décision technique

Le moteur OpenVoice V2 déjà documenté reste une piste pour la conversion **texte + voix de référence**. Il ne doit pas être présenté comme le moteur du microphone en direct.

Pour la conversion **microphone → voix cible en continu**, la piste technique retenue est RVC (Retrieval-based Voice Conversion), avec une chaîne audio découpée en blocs et une inférence persistante. Le projet OpenVoiceChanger (https://github.com/sioaeko/OpenVoiceChanger) est une référence d'architecture web : AudioWorklet dans le navigateur, WebSocket binaire, moteur ONNX/RVC côté service. Sa documentation décrit également la gestion de la file d'attente afin de limiter la latence. Le projet RVC officiel documente une interface de changement de voix en temps réel et indique une latence mesurée qui dépend fortement du matériel.

Références :
- https://github.com/sioaeko/OpenVoiceChanger
- https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI

## Chaîne cible

1. Le navigateur demande l'accès au microphone uniquement après un clic explicite.
2. AudioWorklet capture des blocs PCM courts sans bloquer l'interface.
3. Un canal WebSocket sécurisé envoie les blocs au service vocal.
4. Le moteur RVC traite les blocs avec un modèle de voix autorisé.
5. Les blocs convertis reviennent au navigateur et sont lus avec une faible latence.
6. Sur les plateformes qui le permettent, une application compagnon ou un pilote audio virtuel expose cette sortie comme microphone sélectionnable dans les autres applications.

La file doit être bornée : une seule trame en traitement, quelques trames en attente au maximum, et abandon des trames trop anciennes pour éviter une latence qui augmente sans fin. En cas de perte du moteur, l'interface doit afficher une erreur clairement et ne jamais prétendre que la voix a été convertie.

## Compatibilité réaliste

- **Web / Android / iOS :** aperçu et écoute dans le navigateur possibles avec autorisation micro et HTTPS. Cela ne crée pas automatiquement un périphérique microphone système utilisable par WhatsApp ou une autre application.
- **Windows :** une application compagnon et un périphérique audio virtuel compatible seront nécessaires pour exposer le son converti aux applications de bureau.
- **macOS :** une application compagnon et un périphérique audio virtuel compatible seront également nécessaires.
- **Android et iOS dans les appels d'autres applications :** dépend des API et autorisations système. Une simple page web ou PWA ne peut pas promettre une injection universelle du microphone dans les applications tierces.

## Sécurité et consentement

- N'activer que la voix de l'utilisateur ou une voix dont l'autorisation explicite est confirmée.
- Afficher clairement l'état du micro et du moteur, avec un bouton d'arrêt immédiatement accessible.
- Chiffrer le transport (HTTPS/WSS), authentifier chaque session et limiter la taille, le débit et la durée.
- Ne pas conserver les flux audio par défaut. Ne pas écrire les échantillons ou les clés dans les logs.
- En cas de panne, couper la sortie convertie et signaler l'erreur ; ne pas faire passer la voix brute pour la voix clonée.

## Étapes d'implémentation

1. Définir et tester le protocole audio temps réel et les contrôles de session.
2. Construire un prototype navigateur AudioWorklet + WebSocket avec mode de test DSP sans modèle.
3. Brancher un vrai moteur RVC et mesurer la latence sur matériel réel.
4. Ajouter l'application compagnon Windows avec sortie microphone virtuelle.
5. Étudier séparément les options natives Android, iOS et macOS.

## État actuel

Ce document fixe l'architecture. Il ne signifie pas que la conversion RVC en direct, le serveur, le modèle, le périphérique virtuel ou l'intégration dans WhatsApp sont déjà installés ou opérationnels. Un moteur IA temps réel exige des ressources de calcul ; le fait que le code soit open source ne garantit pas un hébergement GPU gratuit et permanent.
