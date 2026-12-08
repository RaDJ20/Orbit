# Orbit

Le launcher Windows qui installe, met à jour et lance mes applications :

| Appli | Dépôt | Ce qu'Orbit télécharge |
|---|---|---|
| FrameX | RaDJ20/FrameX | `FrameX-Setup.exe` (installé en silence) |
| AirView | RaDJ20/AirView | `AirView.exe` (sans installation) |
| SovyaSync | RaDJ20/Sovya | `SovyaSync.exe` (sans installation) |
| CreatorDesk | RaDJ20/Youtube-Studio | `CreatorDesk-Setup.exe` (installé en silence) |

Quand une nouvelle Release sort sur GitHub, Orbit la voit (au démarrage puis toutes les 30 minutes), la télécharge et l'installe.
On n'a plus besoin de réinstaller le .exe soi-même. Orbit se met aussi à jour lui-même.

## L'interface (Orbit 2)

Façon launcher de jeux : **Accueil** (carrousel des applis, « Reprendre », mises à jour, dernières nouveautés), **Bibliothèque** (jaquettes, filtres, tri, recherche avec Ctrl+F), **fiche** de chaque appli, **Téléchargements** (en cours, file d'attente, historique) et **Profils** (favoris et temps d'utilisation par personne, choix du profil au démarrage).
Les profils et le temps d'utilisation sont enregistrés sur le PC, dans `state.json` (dossier de données d'Orbit).

## Comment ça marche

- `src/apps.js` : la liste des applis. Pour en ajouter une, ajoute une ligne (dépôt, nom du fichier de la Release, type).
- `src/github.js` : lit les Releases des dépôts privés avec une clé GitHub **en lecture seule**.
- `src/installer.js` : installe (installateur silencieux ou simple copie), lance, désinstalle.
- `ui/` : l'interface.
- Les applis sans installation sont rangées dans `%LOCALAPPDATA%\Orbit\apps`.

## La clé GitHub (une seule fois)

Les dépôts sont privés : Orbit a besoin d'une clé pour lire les Releases.

1. GitHub > Settings > Developer settings > **Fine-grained tokens** > Generate new token.
2. Resource owner : RaDJ20. Repository access : **Only select repositories** : Orbit, FrameX, AirView, Sovya, Youtube-Studio.
3. Permissions > Repository permissions > **Contents : Read-only** (rien d'autre).
4. Expiration : la plus longue possible. Copie la clé.
5. Dans un terminal : `gh secret set ORBIT_UPDATE_TOKEN -R RaDJ20/Orbit`, puis colle la clé.
6. Relance la fabrication : `gh workflow run Orbit -R RaDJ20/Orbit`.

La clé est mise dans Orbit au moment de la fabrication, jamais dans le code. Elle ne permet que de **lire** ces 5 dépôts.
Quand elle expire, il suffit d'en créer une nouvelle et de refaire les étapes 5 et 6.

## Publier une nouvelle version d'Orbit

Envoyer sur `main` : GitHub Actions fabrique `Orbit-Setup.exe` (version 2.0.N) et crée la Release. Les Orbit déjà installés se mettent à jour tout seuls.

## Tester sur le PC

```
npm install
$env:ORBIT_TOKEN = (gh auth token); npm start
```

© 2026 Racim DJEZZAR · Tous droits réservés.
