# Écho

Écho est ton lecteur de musique perso. Il joue tes playlists YouTube avec le **lecteur YouTube officiel**. Il ne demande ni clé API ni connexion Google, ne télécharge rien et n'extrait pas l'audio.

## Où l'utiliser

| Appareil | Comment |
|---|---|
| **iPhone** | Ouvre l'adresse de ton app (`https://evanpao.github.io`) dans **Safari**, puis Partager → **« Sur l'écran d'accueil »**. Écho s'ouvre ensuite comme une vraie app, sans le PC. |
| **PC Windows** | Télécharge [Echo-Windows-portable.exe](https://github.com/EvanPao/EvanPao.github.io/releases/latest/download/Echo-Windows-portable.exe) et double-clique dessus (rien à installer). Le contenu se met à jour tout seul, et l'app elle-même aussi (depuis la 1.1 : la nouvelle version s'installe quand tu quittes Écho). Mini-lecteur (Ctrl + M), notification à chaque son, boutons dans l'aperçu de la barre des tâches, liens `echo://sync` ouverts directement. La première fois, Windows peut afficher « Windows a protégé votre ordinateur » : clique sur **Informations complémentaires → Exécuter quand même** (l'app n'est pas signée, c'est normal pour une app perso). |
| **iPhone, vraie app** | Sans pubs, en arrière-plan et sur l'écran verrouillé : installe `Echo.ipa` avec SideStore (gratuit, renouvellement tous les 7 jours depuis le téléphone). Guide pas à pas : `https://evanpao.github.io/iphone.html`. |
| **N'importe quel navigateur** | La même adresse `https://evanpao.github.io` fonctionne aussi sur un ordinateur. |

**Mises à jour :** sur iPhone comme sur PC, Écho se met à jour tout seul à chaque ouverture. Rien à réinstaller.

**Code d'accès :** la version en ligne demande un code à 4 chiffres, une seule fois par appareil. L'app PC ne le demande pas.

## Fonctions

- **Lecteur :** lecture / pause, suivant, précédent, aléatoire, répétition (liste ou morceau), barre de progression.
  - Raccourcis clavier : `Espace` lecture/pause, `←` `→` reculer/avancer de 5 s, `Ctrl` + `←` `→` morceau précédent/suivant.
  - Sur PC, les touches multimédia du clavier fonctionnent aussi.
- **File d'attente :**
  - « Lire ensuite », « Ajouter à la file », retirer un morceau ;
  - réordonner par glisser-déposer (sur PC) ;
  - revoir les morceaux déjà écoutés.
- **Mes playlists :**
  - ajouter une playlist en collant son lien ;
  - « Actualiser » pour relire les playlists depuis YouTube.
- **Découvrir :** les sons tendance du moment, tirés des classements officiels YouTube (Top titres France, Top clips France, Top titres Monde), relus chaque jour.
  - « Tendances du moment » sur l'accueil ;
  - « Dans ton style » : les tendances qui ne sont pas encore dans tes playlists, dans les ambiances que tu écoutes le plus.
- **Favoris :** le cœur ♡ sur chaque morceau, et une page Favoris.
- **Recherche :** dans les apps iPhone et PC, dans tout YouTube (titre, artiste, album), en plus de tes playlists. Sur le site dans un navigateur, seulement dans tes playlists (le navigateur refuse la recherche YouTube).
- **Réglages (roue dentée en haut) :** sauvegarde et restauration (fichier à garder dans Fichiers / iCloud Drive), synchronisation PC → iPhone par QR code (iPhone → PC par fichier), lecture continue (radio), mode voiture, stats.
- **Radio / lecture continue :** à la fin de la file, Écho enchaîne sur des sons similaires (sélection « Mix » de YouTube). Aussi : ⋯ → « Radio à partir de ce son ».
- **Page artiste :** touche le nom de l'artiste dans le lecteur, ou ⋯ → « Voir l'artiste ».
- **Mode voiture :** gros boutons ; s'ouvre tout seul quand l'iPhone se connecte à CarPlay (app iPhone 1.5).
- **Mes stats :** minutes d'écoute, artistes et sons les plus écoutés (7 jours, 30 jours, depuis le début).
- **Nouveautés :** dans Découvrir, les sorties récentes de tes artistes les plus écoutés (apps).
- **Recherches récentes**, « Tout ajouter à une playlist », « Copier dans mes playlists » (playlists YouTube), « Changer l'ordre » (playlists créées).
- **Playlists créées dans Écho :** bouton ⋯ d'un morceau → « Ajouter à une playlist ». Renommer, supprimer, retirer un son depuis la page de la playlist. Elles sont gardées sur l'appareil (iPhone et PC séparés).
- **Paroles :**
  - recherchées automatiquement sur **LRCLIB** (base libre et gratuite), synchronisées quand c'est possible ; touche une ligne pour y aller ;
  - sinon, tu peux les coller toi-même : elles sont gardées.
- **Ambiances :**
  - les couleurs suivent le style du morceau en cours (Rock, Rap, Soul / R&B, Pop, Électro, Chill, Chanson, Latino) et la couleur de sa miniature ;
  - pour changer l'ambiance d'un morceau : menu « ⋯ » → Changer l'ambiance ;
  - pour une playlist : touche sa pastille d'ambiance.
- **Mode jour / nuit / automatique :** les 3 boutons en haut à droite.
- **Visualiseur :** le disque tourne et les barres bougent pendant la lecture.
- **Écran allumé :** dans le lecteur, le bouton « Écran allumé » empêche l'écran de se mettre en veille pendant la lecture (pratique en voiture ou sur une enceinte).

## Limites connues (dues à YouTube et aux téléphones)

- **Sur PC, la musique continue en arrière-plan :**
  - fermer la fenêtre ne quitte pas Écho : la musique continue et l'icône d'Écho reste près de l'horloge (zone de notification, flèche ^ si elle est cachée) ;
  - clic droit sur l'icône : Lecture/Pause, Précédent, Suivant, Ouvrir Écho, **Quitter Écho** ;
  - le PC ne se met pas en veille tout seul pendant la musique ; l'écran, lui, peut s'éteindre ou être verrouillé (Windows + L) sans couper le son.
- **Écran verrouillé / app en arrière-plan :**
  - sur iPhone, la musique s'arrête quand tu verrouilles l'écran ou quittes l'app ;
  - c'est une règle d'iOS pour les lecteurs vidéo intégrés, aucune app web ne peut la contourner sans enfreindre les règles de YouTube ;
  - solution dans Écho : le bouton **« Écran allumé »** garde l'écran actif (baisse la luminosité pour économiser la batterie) ;
  - la seule écoute écran verrouillé autorisée par YouTube est celle de l'abonnement YouTube Premium, dans l'app YouTube Music ou YouTube.
- **Lecture automatique :** sur iPhone, le premier morceau se lance d'un appui sur ▶ ; ensuite, les morceaux s'enchaînent seuls.
- **Pubs :**
  - **app PC :** un bloqueur intégré coupe les serveurs publicitaires et passe automatiquement les pubs vidéo qui arriveraient quand même. C'est contraire aux conditions d'utilisation de YouTube : usage personnel uniquement, et YouTube peut changer son lecteur et rendre le bloqueur inefficace du jour au lendemain ;
  - **iPhone :** Écho ne peut pas bloquer les pubs lui-même (iOS l'interdit aux apps web). Solution gratuite : l'extension Safari **uBlock Origin Lite** (iOS 18.5+), en utilisant Écho dans un **onglet Safari** (les extensions ne marchent pas depuis l'icône de l'écran d'accueil). Écho affiche le mode d'emploi et un bouton « Ouvrir dans Safari » sur iPhone.
- **Morceaux refusés :** certains clips (souvent les chaînes VEVO ou de labels) interdisent la lecture hors de YouTube.
  - Écho passe alors automatiquement au suivant et marque le morceau « lisible seulement sur YouTube » ;
  - ce refus est oublié au bout de 3 jours, et un clic direct sur le morceau retente toujours sa lecture.
- **Lecteur toujours visible :** le lecteur YouTube reste visible à l'écran (au moins 200 px de haut), comme l'exigent les règles de YouTube.
  - Sur téléphone, c'est une petite fenêtre carrée flottante : glisse-la par sa poignée dans le coin de ton choix, ⤢ ouvre le grand lecteur.
- **Visualiseur décoratif :** l'app n'a pas accès au son du lecteur YouTube.
- **Données par appareil :** favoris, historique et réglages sont enregistrés sur chaque appareil séparément ; ils ne se synchronisent pas entre le PC et l'iPhone.
- **Site public :**
  - le site GitHub gratuit est accessible à qui connaît l'adresse (il n'est pas référencé par les moteurs de recherche) ;
  - le code à 4 chiffres arrête les curieux, mais ce n'est pas une sécurité forte ;
  - tes favoris et réglages restent, eux, sur tes appareils.

## Pour le développeur

Projet React + Vite + TypeScript (PWA), avec un emballage Electron pour le PC.

```bash
npm install
npm run dev          # développement
npm run build        # version web dans dist/
npm start            # sert dist/ sur le réseau local (port 4321)
npm run desktop      # lance l'app PC (Electron)
npm run dist:win     # fabrique l'exe Windows dans release/
npm run scan         # relit playlists.links.json -> public/playlists.json et discover.links.json -> public/discover.json
node scripts/set-pin.cjs 1234   # change le code d'accès
```

- `ios/` : l'app iPhone (Swift, WKWebView + bloqueur + lecture en arrière-plan). Elle est fabriquée par GitHub (`.github/workflows/ios.yml`, Mac fourni par GitHub) dans `Echo.ipa` à la racine du site.
- `playlists.links.json` contient les liens de tes playlists.
- `discover.links.json` liste les classements YouTube de la zone Découvrir.
- `public/playlists.json` est le cache des morceaux (titres via oEmbed, liste via le lecteur officiel).
- `src/lib/moods.ts` associe les artistes aux ambiances.


## Nouveautés (décembre 2026)
- **Mix du jour** sur l'accueil : tes sons les plus écoutés + des découvertes proches, refait chaque jour.
- **Historique** (« Écoutés récemment », jour par jour) et **Bilan du mois** avec image à partager.
- **Reprise** : à l'ouverture, le dernier son repart où tu l'avais laissé.
- **Glisser pour réorganiser** la file d'attente et tes playlists (poignée à droite).
- **Partager** un son ou une playlist (lien YouTube).
- **Synchronisation** : le PC scanne le code de l'iPhone avec sa webcam ; ou « Envoyer mon code » depuis l'iPhone.
- **Économie de données** (iPhone : seulement en 4G/5G).
- **iPhone 1.8** : appui long sur l'icône (Reprendre, Mix du jour, Favoris, Rechercher), vibrations, icônes au choix.
- **Raccourcis clavier** listés dans les Réglages (Espace, Ctrl + ←/→, ←/→, /, L, Ctrl + M).
