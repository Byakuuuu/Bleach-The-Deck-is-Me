import Fastify from 'fastify';
import cors from '@fastify/cors';
import websocket from '@fastify/websocket';
import { GameStore } from './engine.js';
import { CARDS } from './cards.js';

const PORT = Number(process.env.PORT || 3000);
const TOKEN = process.env.GAME_SERVER_TOKEN || '';

const store = new GameStore();
const app = Fastify({ logger: true });
await app.register(cors);
await app.register(websocket);

// map gameId -> Set<ws>
const sockets = new Map();

function requireToken(req, reply) {
  if (!TOKEN) return; // pas d'auth en dev
  if (req.headers.authorization !== `Bearer ${TOKEN}`) {
    reply.code(401).send({ error: 'unauthorized' });
  }
}

function broadcast(gameId) {
  const game = store.games.get(gameId);
  if (!game) return;
  const set = sockets.get(gameId);
  if (!set) return;
  const payload = JSON.stringify({ type: 'update' });
  for (const ws of set) {
    if (ws.readyState === ws.OPEN) ws.send(payload);
  }
}

app.addHook('onRequest', async (req, reply) => {
  if (req.url.startsWith('/ws')) return; // WS auth via query param
  requireToken(req, reply);
});

// --- REST ---

app.post('/games', async (req, reply) => {
  const { channelId, players } = req.body ?? {};
  if (!channelId || !Array.isArray(players) || players.length !== 2) {
    return reply.code(400).send({ error: 'channelId et players[2] requis' });
  }
  const game = store.create(channelId, players);
  broadcast(game.id);
  return { gameId: game.id };
});

app.get('/games/:id/view', async (req, reply) => {
  const game = store.games.get(req.params.id);
  if (!game) return reply.code(404).send({ error: 'not found' });
  return game.view(req.query.playerId);
});

app.post('/games/:id/action', async (req, reply) => {
  const game = store.games.get(req.params.id);
  if (!game) return reply.code(404).send({ error: 'not found' });
  const { playerId, action } = req.body ?? {};
  const res = game.action(playerId, action);
  if (res.ok) broadcast(game.id);
  return res;
});

app.delete('/games/:id', async (req, reply) => {
  store.remove(req.params.id);
  return { ok: true };
});

app.get('/cards', async () => ({ cards: Object.values(CARDS) }));

// --- WS : le serveur notifie le bot qu'une partie a changé ---

app.get('/ws', { websocket: true }, (socket, req) => {
  const url = new URL(req.url, 'http://localhost');
  if (TOKEN && url.searchParams.get('token') !== TOKEN) {
    socket.close(4001, 'unauthorized');
    return;
  }
  socket.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    if (msg.type === 'subscribe') {
      // subscribe { gameId } ou { gameIds: [...] }
      const ids = msg.gameIds ?? [msg.gameId].filter(Boolean);
      for (const gameId of ids) {
        if (!sockets.has(gameId)) sockets.set(gameId, new Set());
        sockets.get(gameId).add(socket);
      }
      socket._subscribed = ids;
    }
  });
  socket.on('close', () => {
    for (const set of sockets.values()) set.delete(socket);
  });
});

await app.listen({ port: PORT, host: '0.0.0.0' });
