# Compagnon Windows LIVE BARA BLACK

Prototype de pont local vers une caméra virtuelle Softcam. Cible : Windows 10 x64 et .NET 8.

## Ce que ce prototype fait

- Ouvre une caméra virtuelle Softcam en 640 × 480 à 30 images/s.
- Écoute uniquement sur 127.0.0.1:8765.
- Accepte une connexion WebSocket depuis le site LIVE BARA BLACK (origine vérifiée).
- Demande un code de jumelage aléatoire affiché dans la console.
- Attend des images RGBA de taille fixe, les convertit en BGR et les transmet à Softcam.
- Ne lit pas la webcam et ne capture aucune image par lui-même.

## Dépendance native requise

Le projet ne contient pas le pilote. Obtenir et compiler Softcam depuis son dépôt officiel :
https://github.com/tshino/softcam

Compiler et installer la version x64 selon les instructions du projet, puis placer `softcam.dll` à côté de l'exécutable du compagnon. L'installation/enregistrement du filtre DirectShow demande une confirmation administrateur Windows. Ne télécharge pas de DLL provenant d'un site tiers.

## Compilation

Installer le SDK .NET 8 et utiliser un terminal dans ce dossier :

```powershell
dotnet build -c Release
```

L'exécutable se trouve sous `bin/Release/net8.0-windows/`.

## Protocole

1. Lancer le compagnon.
2. Saisir le code affiché dans le studio.
3. Le navigateur ouvre `ws://127.0.0.1:8765/` et envoie le code en premier message texte.
4. Après le message `PAIRED`, le navigateur peut envoyer des trames binaires RGBA 640 × 480.

## Limites explicites

Ce pont n'est pas encore branché à un moteur d'animation. Le studio actuel n'a pas de rendu photoréaliste du personnage complet à transmettre. Ne pas lui envoyer la vidéo brute de la webcam : seules les images finales du personnage animé doivent alimenter ce pont. L'absence de trames signifie absence de vidéo utile, même si le périphérique virtuel est créé.

Aucun service payant, clé API ou session externe n'est utilisé.
