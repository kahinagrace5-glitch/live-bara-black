# LIVE BARA BLACK — compatibilité de la voix en direct

## Choix moteur

Pour transformer une voix parlée depuis le microphone en temps réel, utiliser une chaîne de conversion vocale RVC (et non OpenVoice V2, qui répond à un autre cas d'usage de génération vocale).

Le dépôt RVC officiel documente une interface de conversion en temps réel. La documentation indique environ 170 ms de latence de bout en bout, et environ 90 ms avec des périphériques ASIO, selon le matériel et les pilotes : https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI

Le dépôt officiel propose aussi un plug-in RVC Realtime VST pour Windows x64. Il sépare le traitement audio dans un processus Python et utilise un plug-in VST2/VST3 comme interface audio : https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI/tree/main/RVCRealtimeVST

## Ce que le site web peut faire

- Demander l'accès au microphone dans un navigateur HTTPS.
- Capturer et traiter l'audio dans une page web.
- Envoyer des blocs audio à un serveur de conversion via WebSocket.
- Lire la voix convertie dans le navigateur, si un moteur streaming est installé et disponible.

Une page web ou une PWA ne peut pas créer à elle seule un périphérique microphone système universel. Elle ne peut donc pas promettre que WhatsApp, TikTok, Discord ou toutes les applications mobiles utiliseront automatiquement la voix transformée.

## Compatibilité visée

| Plateforme | Objectif réaliste |
| --- | --- |
| Android | Écoute de la voix transformée dans le navigateur ; routage vers les autres applications dépend d'une application native et des restrictions audio Android. |
| iPhone/iPad | Écoute dans le navigateur ; injection audio dans les autres applications non garantie et nécessite une solution native compatible avec iOS. |
| Windows 10/11 | Application compagnon / plug-in VST et périphérique audio virtuel ou routage audio système ; c'est la première cible réaliste pour un micro virtuel. |
| macOS | Application native et périphérique audio virtuel à développer séparément. |
| Navigateur ordinateur | Microphone et monitoring de la voix transformée dans la page, sans exposition automatique comme micro système. |

## Plan d'exécution

1. Stabiliser le protocole WebSocket et les tests de capture audio.
2. Intégrer une vraie inférence RVC streaming avec modèle de voix autorisé.
3. Mesurer la latence, la qualité et la consommation sur un serveur réel.
4. Créer la première application compagnon Windows et tester le micro virtuel avec OBS et une application de visioconférence.
5. Étudier ensuite des intégrations natives Android, iOS et macOS.

## Gratuité

Le code source RVC est ouvert, mais un modèle, une machine suffisamment puissante et un périphérique virtuel peuvent être nécessaires. Un serveur GPU gratuit et disponible en permanence ne peut pas être garanti. Le site public peut rester gratuit à consulter ; les coûts du traitement en direct doivent être évalués avant de promettre un service gratuit illimité.

## État actuel de LIVE BARA BLACK

Le site possède une capture microphone locale de démonstration. Le service Python contient un point d'entrée WebSocket et un contrat d'adaptateur RVC, mais aucun moteur RVC streaming réel n'est branché. Aucun microphone virtuel n'est livré. Les capacités listées dans ce document sont une feuille de route, pas des fonctions déjà activées.

N'utiliser que sa propre voix ou une voix avec autorisation explicite. Informer avant tout envoi audio au serveur, chiffrer le transport, limiter les sessions et ne pas conserver les flux par défaut.
