# LIVE BARA BLACK — tests du protocole audio temps réel

Le protocole partagé est défini dans `realtime_protocol.py` :

- PCM signé 16 bits little-endian, mono ;
- fréquence de transport : 48 000 Hz ;
- taille d'une trame : 2 048 échantillons (4 096 octets) ;
- consentement explicite et jeton serveur obligatoires ;
- refus des formats, tailles et sorties moteur incorrects.

## Exécuter les tests localement

Depuis ce dossier :

```bash
python -m unittest discover -s tests -v
```

Le workflow GitHub Actions `.github/workflows/realtime-protocol.yml` exécute ces tests à chaque modification pertinente.

## Limite importante

Ces tests valident le contrat et les contrôles de trames. Ils ne testent pas un modèle RVC, la qualité audio, la latence réseau, ni une sortie microphone virtuelle. Aucun adaptateur RVC réel n'est encore branché.
