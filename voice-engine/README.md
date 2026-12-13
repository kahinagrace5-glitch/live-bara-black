# LIVE BARA BLACK — moteur vocal OpenVoice V2

## Ce qui existe dans le dépôt

Un premier service Python FastAPI a été ajouté dans ce dossier :

- `app.py` : routes `GET /health` et `POST /v1/voice/clone`.
- `requirements.txt` : dépendances Python.
- `Dockerfile` : image de démarrage du service.
- `.gitignore` : empêche l'ajout des poids de modèles et des fichiers audio au dépôt.

Le service demande une autorisation explicite (`consent=true`) et une clé Bearer (`VOICE_ENGINE_API_TOKEN`). Les fichiers de travail sont temporaires et le dossier est supprimé après traitement. L'API accepte un fichier audio ; pour une vidéo, le navigateur devra d'abord en extraire la piste sonore.

## État réel — important

**Le code est préparé, mais le clonage n'est pas encore opérationnel.** Aucun serveur n'est hébergé, aucun checkpoint OpenVoice V2 n'est installé et le site/Worker n'est pas encore relié à cette API. Sans les poids du modèle, `/health` indique `model_loaded: false` et la route de clonage répond qu'il manque le modèle.

Le dépôt OpenVoice documente une installation Python, les checkpoints V2 et MeloTTS. OpenVoice V2 annonce le français parmi ses langues natives. Voir la documentation officielle :
- https://github.com/myshell-ai/OpenVoice
- https://github.com/myshell-ai/OpenVoice/blob/main/docs/USAGE.md
- https://github.com/myshell-ai/OpenVoice/blob/main/demo_part3.ipynb

## Démarrage prévu sur un serveur de calcul

Préparer un environnement Python 3.9, installer les dépendances du projet, installer les checkpoints officiels dans `checkpoints_v2/`, puis définir :

- `VOICE_ENGINE_API_TOKEN` : secret long et aléatoire.
- `OPENVOICE_MODEL_ROOT` : chemin du dossier des checkpoints (par défaut `./checkpoints_v2`).

Lancer ensuite :

```bash
uvicorn app:app --host 0.0.0.0 --port 8000
```

Ne pas exposer le port publiquement sans HTTPS, clé API, limites réseau et quotas. Le Dockerfile fournit seulement une base de conteneur ; il ne fournit ni GPU ni hébergement.

## Coût et appareils

Le code OpenVoice est open source, mais faire tourner PyTorch et les modèles demande des ressources de calcul. Un hébergement GPU gratuit et permanent ne peut pas être garanti. Le site web restera léger sur les téléphones ; le traitement vocal sera effectué sur un serveur distant lorsqu'un hébergement adapté sera disponible.

## Confidentialité et consentement

N'utiliser que sa propre voix ou une voix pour laquelle une autorisation explicite a été obtenue. Informer l'utilisateur avant tout transfert vers le serveur. Ne pas enregistrer les échantillons dans D1 ou dans les journaux. Ajouter une durée maximale et un contrôle renforcé des fichiers avant ouverture publique du service.
