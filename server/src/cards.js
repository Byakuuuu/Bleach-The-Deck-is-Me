// Cartes Bleach — MVP
// Types : perso (unité sur le terrain), sort (effet immédiat)
export const CARDS = {
  // === Personnages ===
  ichigo_shikai: {
    id: 'ichigo_shikai', name: 'Ichigo Kurosaki', type: 'perso',
    cost: 3, attack: 4, health: 4,
    art: 'ichigo_shikai.png',
    flavor: 'Le Shinigami substitut.',
  },
  renji: {
    id: 'renji', name: 'Renji Abarai', type: 'perso',
    cost: 3, attack: 3, health: 5,
    art: 'renji.png',
    flavor: 'Zabimaru, serpent royal.',
  },
  byakuya: {
    id: 'byakuya', name: 'Byakuya Kuchiki', type: 'perso',
    cost: 5, attack: 5, health: 5,
    art: 'byakuya.png',
    flavor: 'Senbonzakura : des milliers de lames.',
  },
  zaraki: {
    id: 'zaraki', name: 'Kenpachi Zaraki', type: 'perso',
    cost: 6, attack: 8, health: 6,
    art: 'zaraki.png',
    flavor: 'Le combat est sa raison de vivre.',
  },
  rukia: {
    id: 'rukia', name: 'Rukia Kuchiki', type: 'perso',
    cost: 2, attack: 2, health: 3,
    art: 'rukia.png',
    flavor: 'Sode no Shirayuki, la plus belle zanpakuto.',
  },
  garylou: {
    id: 'garylou', name: 'Grimmjow Jaegerjaquez', type: 'perso',
    cost: 4, attack: 6, health: 3,
    art: 'grimmjow.png',
    flavor: "C'est parti pour du risque !",
  },
  // === Sorts ===
  getsuga: {
    id: 'getsuga', name: 'Getsuga Tensho', type: 'sort',
    cost: 2, damage: 3,
    art: 'getsuga.png',
    flavor: 'Une lame de reiatsu dévastatrice.',
  },
  kurohitsugi: {
    id: 'kurohitsugi', name: 'Kurohitsugi', type: 'sort',
    cost: 4, damage: 6,
    art: 'kurohitsugi.png',
    flavor: 'Le cercueil noir des enfers.',
  },
  saigo: {
    id: 'saigo', name: 'Saigo no Tensho', type: 'sort',
    cost: 5, damage: 9,
    art: 'saigo.png',
    flavor: 'La dernière Lune.',
  },
  kaido: {
    id: 'kaido', name: 'Kaido (soin)', type: 'sort',
    cost: 1, heal: 4,
    art: 'kaido.png',
    flavor: 'Les techniques de soin des Shinigamis.',
  },
};

export const DECK_LIST = [
  ['ichigo_shikai', 2], ['renji', 2], ['byakuya', 2], ['zaraki', 2],
  ['rukia', 2], ['garylou', 2], ['getsuga', 3], ['kurohitsugi', 2],
  ['saigo', 1], ['kaido', 2],
]; // 20 cartes

export function buildDeck() {
  const deck = [];
  for (const [id, n] of DECK_LIST) for (let i = 0; i < n; i++) deck.push(id);
  // mélange Fisher-Yates
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
