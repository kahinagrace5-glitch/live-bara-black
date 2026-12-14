# LIVE BARA BLACK — base Worker + D1

Ce paquet conserve l'interface `public/index.html` fournie et ajoute un Worker Cloudflare avec une liaison D1.

## Ce que cette base fait
- Sert l'interface web actuelle.
- Fournit `GET /api/health` pour vérifier le Worker et D1.
- Fournit inscription, connexion, session HTTP-only et déconnexion :
  - `POST /api/auth/register` avec `{ "email": "...", "password": "..." }`
  - `POST /api/auth/login` avec `{ "email": "...", "password": "..." }`
  - `GET /api/auth/me`
  - `POST /api/auth/logout`\n- Prépare le proxy serveur ChapCam (la clé reste dans Cloudflare) :\n  - `GET /api/chapcam/verify` : vérifie la clé et le solde, compte connecté requis.\n  - `POST /api/chapcam/session` : ouvre une session live_transform, compte connecté requis.\n  - `POST /api/chapcam/session/:id/end` : arrête une session appartenant au compte connecté.
- Stocke les mots de passe sous forme de dérivés PBKDF2 et ne stocke que le hash des jetons de session.

## Important
Cette version est une fondation technique, pas encore une copie fonctionnelle de facEvo. L'interface fournie reste inchangée et ses fonctions d'animation IA, de conversion vocale en direct, de caméra/micro virtuels, de paiement et de traduction ne sont pas implémentées. Elles nécessitent des services spécialisés, des clés API, des applications ou pilotes compatibles et des tests. N'importez pas de photos ou d'échantillons vocaux sensibles avant que le stockage sécurisé et les règles de consentement soient mis en place.

## Déploiement
Le Worker actuel a été créé comme site statique uniquement. Le proxy ChapCam ajouté dans le code ne sera actif qu'après le déploiement du Worker avec assets via Wrangler. Pour utiliser ce projet, il faut le déployer comme Worker avec assets via Wrangler ou un dépôt Git relié à Cloudflare. Le tableau de bord ne permet pas d'ajouter directement une liaison D1 à un Worker qui ne contient que des actifs statiques.

1. Garder une copie de l'interface actuelle et ne pas supprimer le Worker.
2. Installer Wrangler dans un environnement de développement.
3. Dans ce dossier, exécuter `npx wrangler login`.
4. Appliquer le schéma à la base existante :
   `npx wrangler d1 execute live-bara-black-db --remote --file=./schema.sql`
5. Ajouter le secret côté Worker, sans le mettre dans GitHub ni dans le navigateur :\n   `npx wrangler secret put CHAPCAM_API_KEY`\n   Coller la clé ChapCam dans le terminal sécurisé, puis valider.\n6. Déployer :
   `npx wrangler deploy`
7. Tester :
   ouvrir `https://live-bara-black.kahinagrace5.workers.dev/api/health`

Le `database_id` dans `wrangler.toml` correspond à la base D1 créée dans ce compte. Vérifiez le compte Cloudflare connecté avant toute commande de déploiement.
