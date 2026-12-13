# LIVE BARA BLACK — préparation du moteur vocal

## Choix retenu

Le moteur candidat est **OpenVoice V2** (projet officiel : https://github.com/myshell-ai/OpenVoice).
Le dépôt officiel annonce la prise en charge native du français et une licence MIT pour OpenVoice V1/V2.

## Architecture prévue

- Le site public reste léger : import audio/vidéo, aperçu, consentement et envoi uniquement après action explicite.
- Le navigateur extrait la piste audio d'une vidéo lorsque le format est pris en charge.
- Un service Python séparé exécutera OpenVoice V2. Le Worker Cloudflare ne doit pas tenter de charger PyTorch ou les poids du modèle.
- Le Worker servira de passerelle sécurisée vers ce service lorsque son adresse sera configurée dans un secret.
- Les fichiers temporaires devront être supprimés après traitement. Ne jamais enregistrer les échantillons vocaux dans D1 ni dans les journaux.
- Les requêtes de clonage devront exiger une confirmation d'autorisation, une limite de taille/durée, une authentification et une limitation de débit.

## Préparation du service

La documentation OpenVoice recommande un environnement Python (la procédure publiée utilise Python 3.9), l'installation du dépôt, puis pour V2 l'installation de MeloTTS et le téléchargement des checkpoints V2. Voir :
- https://github.com/myshell-ai/OpenVoice
- https://github.com/myshell-ai/OpenVoice/blob/main/docs/USAGE.md
- https://github.com/myshell-ai/OpenVoice/blob/main/demo_part3.ipynb

Commandes de référence à adapter à l'hébergeur choisi :

```bash
conda create -n openvoice python=3.9
conda activate openvoice
git clone https://github.com/myshell-ai/OpenVoice.git
cd OpenVoice
pip install -e .
pip install git+https://github.com/myshell-ai/MeloTTS.git
python -m unidic download
```

Télécharger ensuite les checkpoints OpenVoice V2 conformément à la documentation officielle et les conserver hors du dépôt Git.

## Contrat API envisagé (pas encore déployé)

- `GET /health` : disponibilité du service et état du modèle, sans révéler de secrets.
- `POST /v1/voice/clone` : audio de référence autorisé + texte à synthétiser + langue/paramètres pris en charge ; réponse audio généré.
- Entrées acceptées : audio directement ou piste audio extraite côté navigateur depuis une vidéo.
- Formats, durée et taille seront limités côté serveur. Rejeter les fichiers non audio après extraction.
- Retourner des erreurs explicites si le modèle n'est pas chargé ou si le service est indisponible.

## État réel

**Préparation documentaire uniquement.** Aucun modèle n'est téléchargé, aucun serveur GPU n'est créé et aucune route de clonage n'est active. Le service nécessitera un hébergement de calcul ; le code open source est gratuit, mais le calcul distant peut ne pas l'être. Ne pas afficher « clonage activé » avant un test réel de bout en bout.

## Confidentialité et consentement

Utiliser uniquement sa propre voix ou une voix dont l'autorisation explicite a été obtenue. Informer l'utilisateur avant tout transfert vers le serveur, transmettre uniquement après validation et supprimer les fichiers temporaires dès que possible.
