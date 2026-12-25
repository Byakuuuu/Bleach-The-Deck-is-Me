import { CARDS, buildDeck } from './cards.js';

const MAX_HAND = 8;
const MAX_BOARD = 5;

class Game {
  constructor(id, players) {
    this.id = id;
    this.turn = 0;
    this.active = players[Math.floor(Math.random() * 2)]; // premier joueur actif
    this.finished = false;
    this.winner = null;
    this.players = Object.fromEntries(players.map((pid) => [pid, {
      id: pid,
      manaMax: 1, mana: 1,
      life: 30,
      deck: buildDeck(),
      hand: [], // instances de cartes { uid, cardId }
      board: [], // { uid, cardId, attack, health, canAttack }
      fatigued: false,
    }]));
    for (const p of Object.values(this.players)) this.draw(p, 3);
    // Le second joueur reçoit 4 cartes + 1 mana bonus au tour 1 (compensation simple)
    const other = players.find((p) => p !== this.active);
    this.draw(this.players[other]);
  }

  draw(p, n = 1) {
    for (let i = 0; i < n; i++) {
      if (p.deck.length === 0) { p.fatigued = true; continue; }
      const cardId = p.deck.shift();
      if (p.hand.length >= MAX_HAND) continue; // brûlée
      p.hand.push({ uid: `${p.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, cardId });
    }
  }

  // Renvoie { ok, error?, log: [...] }
  action(playerId, act) {
    if (this.finished) return { ok: false, error: 'Partie terminée.' };
    if (playerId !== this.active) return { ok: false, error: "Ce n'est pas ton tour." };
    const p = this.players[playerId];
    const opp = this.players[Object.keys(this.players).find((k) => k !== playerId)];
    const log = [];
    const fail = (error) => ({ ok: false, error });

    switch (act.type) {
      case 'play': {
        const card = p.hand.find((c) => c.uid === act.uid);
        if (!card) return fail('Carte introuvable en main.');
        const def = CARDS[card.cardId];
        if (def.cost > p.mana) return fail(`Mana insuffisant (${def.cost} requis, ${p.mana} dispo).`);
        if (def.type === 'perso' && p.board.length >= MAX_BOARD) return fail('Terrain plein (5 max).');
        p.mana -= def.cost;
        p.hand = p.hand.filter((c) => c.uid !== act.uid);
        if (def.type === 'perso') {
          // Mal d'invocation : ne peut pas attaquer ce tour
          p.board.push({ uid: card.uid, cardId: card.cardId, attack: def.attack, health: def.health, canAttack: false });
          log.push(`${p.id} joue **${def.name}** (${def.attack}/${def.health}).`);
        } else if (def.damage) {
          let target = act.targetUid;
          if (target === 'hero') target = opp.id;
          if (target === opp.id) {
            opp.life -= def.damage;
            log.push(`**${def.name}** inflige ${def.damage} au héros adverse.`);
          } else {
            const unit = opp.board.find((u) => u.uid === target);
            if (!unit) return fail('Cible invalide pour le sort.');
            unit.health -= def.damage;
            log.push(`**${def.name}** inflige ${def.damage} à ${CARDS[unit.cardId].name}.`);
          }
        } else if (def.heal) {
          p.life = Math.min(30, p.life + def.heal);
          log.push(`**${def.name}** rend ${def.heal} PV à ${p.id}.`);
        }
        break;
      }
      case 'attack': {
        const unit = p.board.find((u) => u.uid === act.uid);
        if (!unit) return fail('Unité introuvable sur ton terrain.');
        if (!unit.canAttack) return fail("Cette unité a déjà attaqué ou vient d'être jouée.");
        if (act.targetUid === 'hero' || act.targetUid === opp.id) {
          opp.life -= unit.attack;
          unit.canAttack = false;
          log.push(`${CARDS[unit.cardId].name} attaque le héros adverse (-${unit.attack}).`);
        } else {
          const tgt = opp.board.find((u) => u.uid === act.targetUid);
          if (!tgt) return fail('Cible invalide.');
          tgt.health -= unit.attack;
          unit.health -= tgt.attack; // riposte
          unit.canAttack = false;
          log.push(
            `${CARDS[unit.cardId].name} (${unit.attack}/${unit.health}) échange avec ${CARDS[tgt.cardId].name} (${tgt.attack}/${tgt.health}).`,
          );
        }
        // nettoyage des morts
        for (const pl of [p, opp]) {
          pl.board = pl.board.filter((u) => {
            if (u.health <= 0) { log.push(`${CARDS[u.cardId].name} est détruit.`); return false; }
            return true;
          });
        }
        break;
      }
      case 'endturn':
        this.endTurn();
        log.push(`${this.active} commence le tour ${this.turn}.`);
        break;
      default:
        return fail(`Action inconnue : ${act.type}`);
    }

    this.checkEnd();
    return { ok: true, log };
  }

  endTurn() {
    const ids = Object.keys(this.players);
    const nextId = ids.find((k) => k !== this.active);
    this.active = nextId;
    this.turn += 1;
    const p = this.players[nextId];
    p.manaMax = Math.min(10, p.manaMax + 1);
    p.mana = p.manaMax;
    for (const u of p.board) u.canAttack = true;
    this.draw(p);
  }

  checkEnd() {
    for (const [id, p] of Object.entries(this.players)) {
      if (p.life <= 0) {
        this.finished = true;
        this.winner = Object.keys(this.players).find((k) => k !== id);
      }
    }
  }

  /** Vue publique : la main n'est visible que par son propriétaire */
  view(forPlayerId) {
    return {
      id: this.id,
      turn: this.turn,
      active: this.active,
      finished: this.finished,
      winner: this.winner,
      you: this.snapshot(this.players[forPlayerId], true),
      opponent: this.snapshot(
        this.players[Object.keys(this.players).find((k) => k !== forPlayerId)],
        false,
      ),
    };
  }

  snapshot(p, showHand) {
    return {
      id: p.id,
      life: p.life,
      mana: p.mana,
      manaMax: p.manaMax,
      deckCount: p.deck.length,
      handCount: p.hand.length,
      hand: showHand
        ? p.hand.map((c) => ({ uid: c.uid, ...CARDS[c.cardId] }))
        : undefined,
      board: p.board.map((u) => ({ uid: u.uid, ...CARDS[u.cardId], attack: u.attack, health: u.health, canAttack: u.canAttack })),
      fatigued: p.fatigued,
    };
  }
}

export class GameStore {
  constructor() {
    this.games = new Map(); // gameId -> Game
    this.byChannel = new Map(); // channelId -> gameId
  }

  create(channelId, players) {
    const id = Math.random().toString(36).slice(2, 10);
    const g = new Game(id, players);
    this.games.set(id, g);
    this.byChannel.set(channelId, id);
    return g;
  }

  get(channelId) {
    const id = this.byChannel.get(channelId);
    return id ? this.games.get(id) : null;
  }

  remove(gameId, channelId) {
    this.games.delete(gameId);
    for (const [ch, gid] of this.byChannel) if (gid === gameId) this.byChannel.delete(ch);
    void channelId;
  }
}
