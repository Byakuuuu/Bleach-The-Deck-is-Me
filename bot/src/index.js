import { Client, Events, EmbedBuilder } from '@fluxerjs/core';

const SERVER_URL = process.env.GAME_SERVER_URL || 'http://game-server:3000';
const TOKEN = process.env.GAME_SERVER_TOKEN || '';

const headers = { 'content-type': 'application/json' };
if (TOKEN) headers.authorization = `Bearer ${TOKEN}`;

async function api(path, method = 'GET', body) {
  const res = await fetch(`${SERVER_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

const client = new Client();

// channelId -> { gameId, players: [a, b] }
const games = new Map();
// userId -> pending target selection { kind: 'spell'|'attack', ... }
const pending = new Map();

const EMOJI = { life: '❤️', mana: '💠', deck: '🂠', sword: '⚔️', sleep: '💤', dead: '💀' };

function fmtBoard(board) {
  if (board.length === 0) return '*(vide)*';
  return board
    .map((u, i) => `**${i + 1}.** ${EMOJI.sword}${u.attack} ${EMOJI.life}${u.health} ${u.name}${u.canAttack ? '' : ` ${EMOJI.sleep}`}`)
    .join('\n');
}

function fmtHand(hand) {
  return hand
    .map((c, i) => `\`${i + 1}\` ${EMOJI.mana}${c.cost} ${c.type === 'sort' ? '✨' : '👤'} **${c.name}**${c.type === 'perso' ? ` ${c.attack}/${c.health}` : c.damage ? ` (dmg ${c.damage})` : c.heal ? ` (soin ${c.heal})` : ''}`)
    .join('\n');
}

function renderView(view, logText) {
  const me = view.you;
  const op = view.opponent;
  const embed = new EmbedBuilder()
    .setTitle(`⚔️ Duel Bleach — Tour ${view.turn}`)
    .setColor(view.active === me.id ? 0x00b0f0 : 0x999999);

  if (view.finished) {
    embed.setColor(0xffd700);
    embed.setDescription(`🏆 **${view.winner === me.id ? 'TU AS GAGNÉ !' : `${view.winner} a gagné.`}**`);
    return embed;
  }

  embed.addFields(
    {
      name: `🔻 Adversaire — ${op.id}  ${EMOJI.life}${op.life}`,
      value: `Mana : ${op.manaMax} max · Deck : ${op.deckCount} · Main : ${op.handCount}\n${fmtBoard(op.board)}`,
    },
    {
      name: `🔺 Toi — ${me.id}  ${EMOJI.life}${me.life}  ${EMOJI.mana}${me.mana}/${me.manaMax}`,
      value: `Deck : ${me.deckCount}${me.fatigued ? ' ⚠️ fatigue' : ''}\n${fmtBoard(me.board)}\n\n**Main**\n${fmtHand(me.hand ?? [])}`,
    },
  );

  if (logText) embed.setFooter({ text: logText.slice(0, 200) });
  return embed;
}

async function postView(channelId, playerId, logText) {
  const session = games.get(channelId);
  if (!session) return;
  const { data } = await api(`/games/${session.gameId}/view?playerId=${encodeURIComponent(playerId)}`);
  if (data.you) {
    await channelOf(channelId)?.send({ embeds: [renderView(data, logText)] });
  }
}

const channels = new Map();
function channelOf(channelId) {
  return channels.get(channelId);
}
client.on(Events.ChannelCreate, (c) => channels.set(c.id, c));
client.on(Events.Ready, () => {
  console.log(`Bot prêt : ${client.user?.id ?? 'ok'}`);
});

function parseNumbered(s, max) {
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n >= 1 && n <= max ? n - 1 : null;
}

client.on(Events.MessageCreate, async (message) => {
  try {
    if (message.author?.bot) return;
    const content = (message.content ?? '').trim();
    if (!content.startsWith('!')) return;
    const [cmd, ...args] = content.split(/\s+/);
    const channelId = message.channelId;
    const uid = message.author.id;

    // --- Lancer un duel : !duel @joueur2 ---
    if (cmd === '!duel') {
      const opp = message.mentions?.users?.first?.() ?? message.mentions?.[0]?.user;
      const oppId = typeof opp === 'string' ? opp : opp?.id;
      if (!oppId || oppId === uid) {
        await message.reply('Utilise `!duel @adversaire` (un autre joueur).');
        return;
      }
      if (games.has(channelId)) {
        await message.reply('Une partie est déjà en cours dans ce channel. `!abandon` pour la quitter.');
        return;
      }
      const { status, data } = await api('/games', 'POST', { channelId, players: [uid, oppId] });
      if (status !== 200) {
        await message.reply(`Erreur serveur de jeu : ${JSON.stringify(data)}`);
        return;
      }
      games.set(channelId, { gameId: data.gameId, players: [uid, oppId] });
      await message.reply(`Le duel commence ! 🎴 ${uid} vs ${oppId}`);
      await postView(channelId, uid);
      return;
    }

    const session = games.get(channelId);
    if (!session) return; // autres commandes ignorées hors partie

    const you = session.players.includes(uid) ? uid : null;
    if (!you) { await message.reply("Tu n'es pas dans cette partie."); return; }

    // --- Aide ---
    if (cmd === '!aide' || cmd === '!help') {
      await message.reply([
        '**Commandes du duel :**',
        '`!duel @joueur` — lancer un duel',
        '`!j <n>` — jouer la carte n°n de ta main',
        '`!c hero|<n>` — cibler (sort/attaque) : hero = héros adverse, n = unité adverse',
        '`!a <n> hero|<n>` — attaquer avec ton unité n vers le héros (`hero`) ou l\'unité adverse n',
        '`!fin` — fin de tour',
        '`!abandon` — arrêter la partie',
      ].join('\n'));
      return;
    }

    // --- Jouer une carte : !j 2 ---
    if (cmd === '!j') {
      const view = (await api(`/games/${session.gameId}/view?playerId=${you}`)).data;
      const idx = parseNumbered(args[0], view.you.hand?.length ?? 0);
      if (idx == null) { await message.reply(`Usage : \`!j <1-${view.you.hand?.length ?? 0}>\``); return; }
      const card = view.you.hand[idx];
      if (card.type === 'sort') {
        // Demande une cible
        pending.set(you, { kind: 'spell', uid: card.uid, name: card.name, channelId });
        await message.reply(`✨ **${card.name}** — cible ? \`!cible hero\` ou \`!cible <n° unité adverse>\`.`);
        return;
      }
      const res = await act(session.gameId, you, { type: 'play', uid: card.uid });
      await message.reply(res.text);
      await postView(channelId, you);
      return;
    }

    // --- Cibler : !cible hero / !cible 2 ---
    if (cmd === '!cible' || cmd === '!c') {
      const p = pending.get(you);
      if (!p || p.channelId !== channelId) { await message.reply('Rien à cibler. Utilise `!j <n>` d\'abord.'); return; }
      const target = args[0];
      if (!target) { await message.reply('Cible attendue : `hero` ou n° d\'unité adverse.'); return; }
      let targetUid = target === 'hero' ? 'hero' : null;
      if (!targetUid) {
        const view = (await api(`/games/${session.gameId}/view?playerId=${you}`)).data;
        const idx = parseNumbered(target, view.opponent.board.length);
        if (idx == null) { await message.reply('Cible invalide : `hero` ou n° d\'unité adverse.'); return; }
        targetUid = view.opponent.board[idx].uid;
      }
      pending.delete(you);
      const res = await act(session.gameId, you, { type: 'play', uid: p.uid, targetUid });
      await message.reply(res.text);
      await postView(channelId, you);
      return;
    }

    // --- Attaquer : !a 1 hero ou !a 1 2 ---
    if (cmd === '!a' || cmd === '!attaque') {
      const view = (await api(`/games/${session.gameId}/view?playerId=${you}`)).data;
      const idx = parseNumbered(args[0], view.you.board.length);
      if (idx == null) { await message.reply(`Usage : \`!a <1-${view.you.board.length}> hero|<n° unité adverse>\``); return; }
      const unit = view.you.board[idx];
      const target = args[1];
      let targetUid = target === 'hero' ? 'hero' : null;
      if (!targetUid) {
        const tIdx = parseNumbered(target, view.opponent.board.length);
        if (tIdx == null) { await message.reply('Cible : `hero` ou n° d\'unité adverse.'); return; }
        targetUid = view.opponent.board[tIdx].uid;
      }
      const res = await act(session.gameId, you, { type: 'attack', uid: unit.uid, targetUid });
      await message.reply(res.text);
      await postView(channelId, you);
      return;
    }

    // --- Fin de tour ---
    if (cmd === '!fin') {
      pending.delete(you);
      const res = await act(session.gameId, you, { type: 'endturn' });
      await message.reply(res.text);
      await postView(channelId, you);
      return;
    }

    // --- Abandon / nettoyage ---
    if (cmd === '!abandon') {
      await api(`/games/${session.gameId}`, 'DELETE');
      games.delete(channelId);
      await message.reply('Partie arrêtée. 🗑️');
      return;
    }
  } catch (err) {
    console.error(err);
    await message.reply(`⚠️ Erreur : ${err.message}`).catch(() => {});
  }
});

async function act(gameId, playerId, action) {
  const { status, data } = await api(`/games/${gameId}/action`, 'POST', { playerId, action });
  if (status !== 200) return { text: `⚠️ Erreur : ${JSON.stringify(data)}`, ok: false };
  if (!data.ok) return { text: `❌ ${data.error}`, ok: false };
  return { text: data.log.join(' · ') || 'OK', ok: true };
}

// Reconnexion aux channels connus après redémarrage
client.on(Events.Ready, async () => {
  channels.clear();
  const chs = client.channels?.cache ?? new Map();
  for (const [id, ch] of chs) channels.set(id, ch);
});

await client.login(process.env.FLUXER_BOT_TOKEN);
