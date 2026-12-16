import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, '../dist');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

const PORT = process.env.PORT || 3001;
const MAX_HISTORY = 40;
const MAX_PLAYERS_PER_ROOM = 25;

// rooms: roomCode -> { players: Map<socketId, playerData>, recentMessages: [] }
const rooms = new Map();
// socketRoom: socketId -> roomCode
const socketRoom = new Map();

function sanitizePlayerName(raw) {
  const clean = String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 15);
  return clean.length >= 2 ? clean : 'GummyGuest';
}

function normalizeRoomCode(raw) {
  const clean = String(raw || '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 5);
  return clean.length === 5 ? clean : 'GUMMY';
}

function getOrCreateRoom(code) {
  if (!rooms.has(code)) {
    rooms.set(code, {
      players: new Map(),
      recentMessages: [],
    });
  }
  return rooms.get(code);
}

app.get('/api/health', (_req, res) => {
  let totalPlayers = 0;
  for (const r of rooms.values()) totalPlayers += r.players.size;
  res.json({
    ok: true,
    service: 'gummyland-socket-server',
    roomsActive: rooms.size,
    playersOnline: totalPlayers,
  });
});

// Serve built frontend when running in production Node mode
app.use(express.static(distDir));

io.on('connection', (socket) => {
  console.log(`[GummyLand] Connected: ${socket.id}`);

  socket.on('player:join', (profile = {}) => {
    const roomCode = normalizeRoomCode(profile.roomCode);
    const isJoiningExisting = profile.action === 'join';

    if (isJoiningExisting && !rooms.has(roomCode)) {
      socket.emit('room:not_found', { roomCode });
      return;
    }

    const room = getOrCreateRoom(roomCode);

    if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
      socket.emit('room:full', {
        roomCode,
        maxPlayers: MAX_PLAYERS_PER_ROOM,
      });
      return;
    }

    socket.join(roomCode);
    socketRoom.set(socket.id, roomCode);

    const playerData = {
      id: socket.id,
      roomCode,
      name: sanitizePlayerName(profile.name),
      color: profile.color || '#ff6fa8',
      x: typeof profile.x === 'number' ? profile.x : 0,
      y: typeof profile.y === 'number' ? profile.y : 0.08,
      z: typeof profile.z === 'number' ? profile.z : 8,
      rotY: typeof profile.rotY === 'number' ? profile.rotY : Math.PI,
      moving: false,
      pose: profile.pose || null,
    };

    room.players.set(socket.id, playerData);
    console.log(`[GummyLand] ${playerData.name} joined room ${roomCode} (${room.players.size} online)`);

    // Send existing players & chat history of THIS room only
    socket.emit('room:init', {
      selfId: socket.id,
      roomCode,
      players: Array.from(room.players.values()),
      chatHistory: room.recentMessages,
    });

    // Notify everyone else in THIS room
    socket.to(roomCode).emit('player:joined', playerData);
  });

  socket.on('player:move', (state) => {
    const roomCode = socketRoom.get(socket.id);
    const room = roomCode ? rooms.get(roomCode) : null;
    const p = room?.players.get(socket.id);
    if (!p || !state) return;

    p.x = state.x;
    p.y = state.y;
    p.z = state.z;
    p.rotY = state.rotY;
    p.moving = Boolean(state.moving);
    p.pose = state.pose || null;

    socket.to(roomCode).emit('player:moved', {
      id: socket.id,
      x: p.x,
      y: p.y,
      z: p.z,
      rotY: p.rotY,
      moving: p.moving,
      pose: p.pose,
    });
  });

  socket.on('player:profile', (profile) => {
    const roomCode = socketRoom.get(socket.id);
    const room = roomCode ? rooms.get(roomCode) : null;
    const p = room?.players.get(socket.id);
    if (!p || !profile) return;

    if (profile.name) p.name = sanitizePlayerName(profile.name);
    if (profile.color) p.color = profile.color;

    socket.to(roomCode).emit('player:updated', p);
  });

  socket.on('chat:send', (payload) => {
    const roomCode = socketRoom.get(socket.id);
    const room = roomCode ? rooms.get(roomCode) : null;
    const p = room?.players.get(socket.id);
    if (!p || !payload?.text) return;

    const text = String(payload.text).trim().slice(0, 180);
    if (!text) return;

    const msg = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      playerId: socket.id,
      name: p.name,
      color: p.color,
      text,
      timestamp: Date.now(),
    };
    room.recentMessages.push(msg);
    if (room.recentMessages.length > MAX_HISTORY) room.recentMessages.shift();

    io.to(roomCode).emit('chat:message', msg);
  });

  socket.on('player:emote', (payload) => {
    const roomCode = socketRoom.get(socket.id);
    const room = roomCode ? rooms.get(roomCode) : null;
    const p = room?.players.get(socket.id);
    if (!p || !payload?.type) return;

    io.to(roomCode).emit('player:emote', {
      playerId: socket.id,
      name: p.name,
      type: payload.type,
    });
  });

  socket.on('world:fireworks', () => {
    const roomCode = socketRoom.get(socket.id);
    const room = roomCode ? rooms.get(roomCode) : null;
    const p = room?.players.get(socket.id);
    if (!roomCode) return;

    io.to(roomCode).emit('world:fireworks', {
      by: p?.name || 'Someone',
    });
  });

  socket.on('disconnect', () => {
    const roomCode = socketRoom.get(socket.id);
    socketRoom.delete(socket.id);
    if (!roomCode) return;

    const room = rooms.get(roomCode);
    const p = room?.players.get(socket.id);
    if (p) {
      room.players.delete(socket.id);
      io.to(roomCode).emit('player:left', { id: socket.id, name: p.name });
      console.log(`[GummyLand] ${p.name} left room ${roomCode} (${room.players.size} remaining)`);
      if (room.players.size === 0) {
        rooms.delete(roomCode);
      }
    }
  });
});

server.listen(PORT, () => {
  console.log(`🍬 GummyLand Multiplayer Server running on http://localhost:${PORT}`);
});
