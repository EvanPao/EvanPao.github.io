# Écho — consignes de reprise

Écho est une appli de musique perso bâtie sur le lecteur officiel YouTube (IFrame).
Ce dépôt (`EvanPao/EvanPao.github.io`) contient à la fois le site publié (racine) et
**tout le code source dans `app/`**. Toujours répondre **en français**.

## Où tourne l'appli
- **Web** : https://evanpao.github.io (code d'accès demandé à l'ouverture : l'utilisateur le connaît, il n'est écrit nulle part dans le dépôt).
- **PC (Windows)** : app Electron (`app/electron/`) qui **charge le site en ligne**. Toute modif du site arrive sur le PC sans réinstaller. Version actuelle : voir `app/package.json` (1.3.9 au 08/12/2026). Releases GitHub `pc-v<version>`, mise à jour automatique dans l'app.
- **iPhone** : app native (Swift, WKWebView, `app/ios/`) installée avec SideStore, qui **charge aussi le site en ligne**. Le fichier `Echo.ipa` à la racine est fabriqué par GitHub (`ios.yml`).

## Règles de l'utilisateur (à respecter sans exception)
- **Tu fais TOUT toi-même** : code, outils, lancement, tests, corrections, README, publication. L'utilisateur ne fait que choisir le design et donner ses liens de playlists. Ne jamais lui demander de lancer une commande, de créer un compte, une clé ou de configurer quoi que ce soit.
- Pas de clé API, pas de connexion Google.
- Aucun téléchargement ni extraction audio. (Blocage des pubs et lecture en arrière-plan autorisés pour usage perso, mais **aucune mention du blocage de pubs dans les textes publics** ; le site ne doit pas être indexé : `robots.txt` + `noindex`.)
- Ne copier ni le nom, ni le logo, ni les couleurs, ni l'identité de Spotify.
- La recherche interne de YouTube est autorisée (usage perso).
- **Ne pas toucher au comportement de la version téléphone sauf si l'utilisateur en parle.**
- Pas de widget.
- Quand il demande une analyse ou des propositions : **proposer d'abord, coder après son accord**.
- Ne jamais écrire son e-mail ni son code d'accès dans le dépôt (il est public).
- Logo / icône : garder **son** icône (`app/build/logo-source.png`, `icon.ico`), ne jamais la remplacer par une icône inventée.

## Technique
- React 19 + TypeScript + Vite. Store maison (`src/lib/store.ts`, `useSyncExternalStore`, localStorage préfixe `echo:v1:`). En console : `window.__echoDebug.getState()/setState()`.
- Lecteur : `src/lib/player.ts` (préchargement PC avec un 2ᵉ lecteur muet `prewarm()`, désactivé en mode léger / économie de données ; suite automatique en fin de file `extendWithRadio()` ; sons « je n'aime pas » sautés).
- Recherche YouTube : `src/lib/yt.ts` (cache 10 min).
- Mise en page PC : classes `.app.desk`, `slim`, `has-side`, `lite` ; téléphone : `.app.narrow`. `.desk-only` = visible seulement sur PC.
- Electron : `electron/main.cjs`, `preload.cjs` (pont `window.echo`), `mini.html` + `mini-preload.cjs` (mini-lecteur toujours au-dessus, déplacement manuel par IPC — **pas** de `-webkit-app-region: drag`, ça bloquait les clics sous Windows), `player-net.cjs`.
- Vérification de type : `npx tsc -b` (ou `npm run build`).

## Travailler et publier
**Attention** : `deploy/publish.sh` vide la racine du dépôt (dont `app/`) avant d'y recopier. Ne jamais le lancer *depuis* `app/`. Toujours travailler sur une copie :

```bash
# une fois par session
git clone https://github.com/EvanPao/EvanPao.github.io site   # ou le dépôt déjà présent
cp -r site/app ~/echo && cd ~/echo && npm ci
# ... modifs dans ~/echo ...
npx tsc -b && npm run build
# publier
cd ~/site && git pull --rebase -q
cp ~/site/app/public/playlists.json ~/site/app/public/discover.json ~/echo/public/   # garder les playlists rafraîchies par GitHub
bash ~/echo/deploy/publish.sh ~/site
git add -A && git commit -m "…" && git pull --rebase && git push
```
- Le site est en ligne ~1 min après le push (vérifier que le nom `index-*.js` de `https://evanpao.github.io/` correspond à celui de `index.html`).
- **Modif dans `electron/`** : augmenter `version` dans `package.json` ; le workflow `pc.yml` fabrique `pc-vX`. S'il ne démarre pas : `gh api -X POST repos/EvanPao/EvanPao.github.io/actions/workflows/pc.yml/dispatches -f ref=main`, puis attendre `gh api repos/EvanPao/EvanPao.github.io/releases/latest -q .tag_name`.
- **Modif dans `ios/`** : `ios.yml` refabrique `Echo.ipa` (Mac GitHub).
- `refresh.yml` rafraîchit régulièrement `playlists.json` / `discover.json` sur GitHub.

## Tests (à lancer avant chaque publication)
Serveur local : `cd ~/echo && npm run build && PORT=4399 setsid nohup node server/server.cjs &`
Scripts Playwright dans `scripts/tests/` (Chromium déjà installé ; captures dans `$SHOTS`, par défaut `/tmp`) :
- `prewarm.js` : préchargement PC / enchaînement des sons (faux lecteur YouTube).
- `v3.js` : démarrage préparé, sélection multiple, glisser-déposer, tri, mode léger.
- `dislike.js` : bouton « je n'aime pas », saut, réglages.
- `recap.js` : Bilan du mois PC. `phone.js` : écrans téléphone 390 px (`ECHO_PIN` en variable si l'écran de code apparaît). `audit.js` : captures de toutes les vues en 1440 et 900.
- `electron-mini.cjs` : mini-lecteur dans le vrai Electron :
  `xvfb-run -a -s "-screen 0 1600x1000x24" node_modules/electron/dist/electron --no-sandbox scripts/tests/electron-mini.cjs`
  (Electron charge le site **en ligne** : publier le web avant de tester une modif côté page.)
- Les erreurs `Cannot read properties of undefined (reading 'target')` dans les tests viennent du faux lecteur, elles sont normales.
- Regarder les captures avant de dire que c'est fini.

## Historique récent (décembre 2026)
- Bouton 👎 « je n'aime pas » (barre de lecture PC, lecteur plein écran téléphone, menu « … »), liste dans Réglages → Lecture.
- Suite de fin de playlist améliorée (plusieurs sons de départ, filtres live/cover/slowed…, max 2 par artiste, rien d'écouté depuis 48 h).
- Bilan du mois refait (PC + barres jour par jour sur téléphone), barres « 14 derniers jours » sur téléphone.
- Recherche plus rapide, préparation du son dans Ctrl+K et au survol du Mix du jour.
- Mini-lecteur PC 1.3.9 : volume vertical au survol, déplaçable, suit les couleurs du son.
- L'utilisateur considère que tous les bugs connus sont réglés.
