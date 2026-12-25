# Bleach: The Deck is Me

Jeu de cartes 1v1 sur le thème de Bleach (style Hearthstone/LoR), jouable via un bot Fluxer.

## Architecture

- **`server/`** — serveur de jeu (Fastify) : règles, états des parties, API REST + WebSocket
- **`bot/`** — bot Fluxer (`@fluxerjs/core`) : relais entre les joueurs et le serveur, affiche l'état en embeds

## Lancement (Docker Compose)

```bash
cp .env.example .env    # puis renseigne FLUXER_BOT_TOKEN
docker compose up -d --build
```

## Commandes (dans un channel)

| Commande | Effet |
|---|---|
| `!duel @joueur` | Lance un duel 1v1 |
| `!j <n>` | Joue la carte n°n de ta main |
| `!cible hero\|<n>` | Cible d'un sort : héros adverse ou unité adverse n |
| `!a <n> hero\|<n>` | Attaque avec ton unité n |
| `!fin` | Fin de tour |
| `!abandon` | Arrête la partie |
| `!aide` | Liste des commandes |

## Règles du MVP

- 30 PV par héros, mana croissant de 1 à 10 (+1/tour, reset à chaque tour)
- Deck de 20 cartes identiques pour les deux joueurs (tirage aléatoire)
- Max 5 unités sur le terrain, 8 cartes en main
- Les unités ne peuvent pas attaquer le tour où elles sont jouées (mal d'invocation)
- Échange : l'attaquant et le défenseur s'infligent mutuellement leurs dégâts
- Sorts : dégâts directs (Getsuga, Kurohitsugi…) ou soin (Kaido)
- Pioche vide = fatigue (pas de dégâts pour l'instant, juste pas de pioche)

## Prochaines étapes

- Artworks des cartes (dossier prévu via champ `art` dans `server/src/cards.js`)
- Effets de cartes plus complexes (mots-clés : charge, provocation, cri de guerre…)
- Decks personnalisés par joueur
- IA solo
