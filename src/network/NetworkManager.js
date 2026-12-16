import { io } from 'socket.io-client';
import { joinRoom } from 'trystero/nostr';

const RELIABLE_NOSTR_RELAYS = [
  'wss://relay.damus.io',
  'wss://nos.lol',
  'wss://relay.primal.net',
  'wss://relay.snort.social',
  'wss://relay.nostr.band',
  'wss://nostr.mom',
];

const RTC_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
};

/**
 * Dual-mode Multiplayer NetworkManager:
 * 1. Automatically connects to Socket.IO when running locally (`npm run dev`)
 *    or when `VITE_SOCKET_URL` is configured.
 * 2. When deployed to Vercel (static hosting without persistent WebSockets),
 *    seamlessly uses WebRTC P2P Mesh (Trystero) + BroadcastChannel so players
 *    across devices & tabs can still walk, chat, emote, and launch fireworks together!
 */
export const MAX_PLAYERS_PER_ROOM = 25;

export class NetworkManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.mode = 'offline'; // 'socket.io' | 'p2p-vercel'
    this.selfId = `gummy-${Math.random().toString(36).slice(2, 9)}`;
    this.roomCode = 'GUMMY';
    this.localProfile = null;
    this.localState = { x: 0, y: 0.08, z: 8, rotY: Math.PI, moving: false };

    this.socket = null;
    this.p2pRoom = null;
    this.p2pActions = {};
    this.bc = null;
    this.peers = new Map();
    this.heartbeatInterval = null;
  }

  async connect(profile, initialState, roomCode = 'GUMMY') {
    this.roomCode = String(roomCode || 'GUMMY')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 5);
    this.localProfile = { ...profile };
    this.localState = { ...initialState };

    const customSocketUrl = import.meta.env.VITE_SOCKET_URL || '';
    const healthUrl = customSocketUrl ? `${customSocketUrl.replace(/\/$/, '')}/api/health` : '/api/health';

    let hasSocketServer = false;
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 1600);
      const res = await fetch(healthUrl, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const data = await res.json();
        if (data && data.service === 'gummyland-socket-server') {
          hasSocketServer = true;
        }
      }
    } catch {
      hasSocketServer = false;
    }

    if (hasSocketServer) {
      this._connectSocketIO(customSocketUrl);
    } else {
      this._connectVercelP2P();
    }
  }

  _connectSocketIO(serverUrl) {
    this.mode = 'socket.io';
    this.socket = io(serverUrl || undefined, {
      transports: ['websocket', 'polling'],
    });

    this.socket.on('connect', () => {
      this.selfId = this.socket.id;
      this.cb.onStatus?.('socket.io', 'Live Server');
      this.socket.emit('player:join', {
        ...this.localProfile,
        ...this.localState,
        roomCode: this.roomCode,
      });
    });

    this.socket.on('room:full', ({ roomCode, maxPlayers }) => {
      this.cb.onRoomFull?.(roomCode, maxPlayers || MAX_PLAYERS_PER_ROOM);
      this.disconnect();
    });

    this.socket.on('room:init', ({ selfId, players, chatHistory }) => {
      this.selfId = selfId;
      players.forEach((p) => {
        if (p.id !== this.selfId) {
          this.peers.set(p.id, p);
          this.cb.onPlayerJoin?.(p);
        }
      });
      if (Array.isArray(chatHistory)) {
        chatHistory.forEach((msg) => this.cb.onChatMessage?.(msg, true));
      }
      this.cb.onPlayerCountChange?.(this.peers.size + 1);
    });

    this.socket.on('player:joined', (p) => {
      if (p.id === this.selfId) return;
      this.peers.set(p.id, p);
      this.cb.onPlayerJoin?.(p);
      this.cb.onSystemMessage?.(`🍬 ${p.name} bergabung ke Kerajaan Permen!`);
      this.cb.onPlayerCountChange?.(this.peers.size + 1);
    });

    this.socket.on('player:moved', (state) => {
      this.cb.onPlayerMove?.(state);
    });

    this.socket.on('player:updated', (p) => {
      this.peers.set(p.id, p);
      this.cb.onPlayerUpdate?.(p);
    });

    this.socket.on('player:left', ({ id, name }) => {
      if (this.peers.has(id)) {
        this.peers.delete(id);
        this.cb.onPlayerLeave?.(id);
        this.cb.onSystemMessage?.(`👋 ${name || 'Seorang teman'} meninggalkan kerajaan.`);
        this.cb.onPlayerCountChange?.(this.peers.size + 1);
      }
    });

    this.socket.on('chat:message', (msg) => {
      this.cb.onChatMessage?.(msg, false);
    });

    this.socket.on('player:emote', (payload) => {
      this.cb.onEmote?.(payload);
    });

    this.socket.on('world:fireworks', (payload) => {
      this.cb.onFireworks?.(payload);
    });

    this.socket.on('disconnect', () => {
      this.cb.onStatus?.('offline', 'Menghubungkan ulang...');
    });
  }

  _connectVercelP2P() {
    this.mode = 'p2p-vercel';
    this.cb.onStatus?.('p2p-vercel', 'P2P Live (Vercel)');
    this.cb.onPlayerCountChange?.(1);

    // 1. BroadcastChannel scoped to this 5-char room code
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`gummyland-room-${this.roomCode}`);
      this.bc.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg.senderId === this.selfId) return;
        this._handleP2PEvent(msg.type, msg.payload, msg.senderId);
      };
      this.bc.postMessage({
        type: 'hello',
        senderId: this.selfId,
        payload: { id: this.selfId, ...this.localProfile, ...this.localState },
      });
    }

    // 2. Trystero WebRTC P2P Mesh via browser-native Nostr relays (zero Node polyfills!)
    try {
      const room = joinRoom(
        {
          appId: 'gummyland-happy2ndannivgummy-v2',
          relayUrls: RELIABLE_NOSTR_RELAYS,
          relayRedundancy: 4,
          rtcConfig: RTC_CONFIG,
        },
        `candy-room-${this.roomCode}`
      );
      this.p2pRoom = room;

      const [sendHello, getHello] = room.makeAction('hello');
      const [sendMove, getMove] = room.makeAction('move');
      const [sendChat, getChat] = room.makeAction('chat');
      const [sendEmote, getEmote] = room.makeAction('emote');
      const [sendFireworks, getFireworks] = room.makeAction('fw');

      this.p2pActions = { sendHello, sendMove, sendChat, sendEmote, sendFireworks };

      const makeHelloPacket = () => ({
        id: this.selfId,
        ...this.localProfile,
        ...this.localState,
      });

      room.onPeerJoin((peerId) => {
        // Send immediately and once more after 700ms so late channel opens never miss it
        sendHello(makeHelloPacket(), peerId);
        setTimeout(() => {
          if (this.p2pRoom === room) {
            try {
              sendHello(makeHelloPacket(), peerId);
            } catch {
              // ignore if peer already left
            }
          }
        }, 700);
      });

      room.onPeerLeave((peerId) => {
        // Find peer by rtcPeerId or id
        for (const [id, p] of this.peers.entries()) {
          if (p._rtcPeerId === peerId || id === peerId) {
            this.peers.delete(id);
            this.cb.onPlayerLeave?.(id);
            this.cb.onSystemMessage?.(`👋 ${p.name} meninggalkan kerajaan.`);
            this.cb.onPlayerCountChange?.(this.peers.size + 1);
            break;
          }
        }
      });

      getHello((data, peerId) => {
        this._handleP2PEvent('hello', { ...data, _rtcPeerId: peerId }, data.id || peerId);
      });
      getMove((data, peerId) => {
        this._handleP2PEvent('move', data, data.id || peerId);
      });
      getChat((data, peerId) => {
        this._handleP2PEvent('chat', data, data.playerId || peerId);
      });
      getEmote((data, peerId) => {
        this._handleP2PEvent('emote', data, data.playerId || peerId);
      });
      getFireworks((data, peerId) => {
        this._handleP2PEvent('fw', data, peerId);
      });
    } catch (err) {
      console.warn('[NetworkManager] P2P WebRTC unavailable, using local BroadcastChannel:', err);
    }

    // Periodic hello/keepalive across BOTH WebRTC peers and same-browser tabs
    this.heartbeatInterval = setInterval(() => {
      const packet = {
        id: this.selfId,
        ...this.localProfile,
        ...this.localState,
      };
      try {
        this.p2pActions.sendHello?.(packet);
      } catch {
        // ignore
      }
      this._broadcastLocal('hello', packet);
    }, 3500);

    window.addEventListener('beforeunload', () => {
      if (this.bc) {
        this.bc.postMessage({ type: 'leave', senderId: this.selfId, payload: { id: this.selfId } });
      }
      if (this.p2pRoom) {
        try {
          this.p2pRoom.leave();
        } catch {
          // ignore
        }
      }
    });
  }

  _handleP2PEvent(type, payload, senderId) {
    if (!payload || senderId === this.selfId) return;

    if (type === 'hello') {
      const id = payload.id || senderId;
      const isNew = !this.peers.has(id);
      if (isNew && this.peers.size >= MAX_PLAYERS_PER_ROOM - 1) {
        // Enforce 25-player cap per room in Vercel P2P mode
        this.cb.onRoomFull?.(this.roomCode, MAX_PLAYERS_PER_ROOM);
        this.disconnect();
        return;
      }
      this.peers.set(id, payload);
      if (isNew) {
        this.cb.onPlayerJoin?.(payload);
        this.cb.onSystemMessage?.(`🍬 ${payload.name} bergabung ke Kerajaan Permen!`);
        this.cb.onPlayerCountChange?.(this.peers.size + 1);
        // Reply with our own profile so the newcomer sees us immediately
        this._broadcastLocal('hello', {
          id: this.selfId,
          ...this.localProfile,
          ...this.localState,
        });
      } else {
        this.cb.onPlayerUpdate?.(payload);
      }
    } else if (type === 'move') {
      this.cb.onPlayerMove?.(payload);
    } else if (type === 'chat') {
      this.cb.onChatMessage?.(payload, false);
    } else if (type === 'emote') {
      this.cb.onEmote?.(payload);
    } else if (type === 'fw') {
      this.cb.onFireworks?.(payload);
    } else if (type === 'leave') {
      const id = payload.id || senderId;
      const p = this.peers.get(id);
      if (p) {
        this.peers.delete(id);
        this.cb.onPlayerLeave?.(id);
        this.cb.onSystemMessage?.(`👋 ${p.name} meninggalkan kerajaan.`);
        this.cb.onPlayerCountChange?.(this.peers.size + 1);
      }
    }
  }

  _broadcastLocal(type, payload) {
    if (this.bc) {
      this.bc.postMessage({ type, senderId: this.selfId, payload });
    }
  }

  sendMove(state) {
    this.localState = state;
    if (this.mode === 'socket.io' && this.socket?.connected) {
      this.socket.emit('player:move', state);
    } else if (this.mode === 'p2p-vercel') {
      const packet = { id: this.selfId, ...state };
      this.p2pActions.sendMove?.(packet);
      this._broadcastLocal('move', packet);
    }
  }

  sendProfileUpdate(profile) {
    this.localProfile = { ...this.localProfile, ...profile };
    if (this.mode === 'socket.io' && this.socket?.connected) {
      this.socket.emit('player:profile', this.localProfile);
    } else if (this.mode === 'p2p-vercel') {
      const packet = { id: this.selfId, ...this.localProfile, ...this.localState };
      this.p2pActions.sendHello?.(packet);
      this._broadcastLocal('hello', packet);
    }
  }

  sendChat(text) {
    const clean = String(text || '').trim().slice(0, 180);
    if (!clean) return;

    if (this.mode === 'socket.io' && this.socket?.connected) {
      this.socket.emit('chat:send', { text: clean });
    } else {
      const msg = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        playerId: this.selfId,
        name: this.localProfile?.name || 'Gummy Guest',
        color: this.localProfile?.color || '#ff6fa8',
        text: clean,
        timestamp: Date.now(),
      };
      this.cb.onChatMessage?.(msg, false);
      this.p2pActions.sendChat?.(msg);
      this._broadcastLocal('chat', msg);
    }
  }

  sendEmote(type) {
    if (this.mode === 'socket.io' && this.socket?.connected) {
      this.socket.emit('player:emote', { type });
    } else {
      const payload = {
        playerId: this.selfId,
        name: this.localProfile?.name || 'Gummy Guest',
        type,
      };
      this.cb.onEmote?.(payload);
      this.p2pActions.sendEmote?.(payload);
      this._broadcastLocal('emote', payload);
    }
  }

  disconnect() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.socket) {
      try {
        this.socket.disconnect();
      } catch {
        // ignore
      }
      this.socket = null;
    }
    if (this.p2pRoom) {
      try {
        this.p2pRoom.leave();
      } catch {
        // ignore
      }
      this.p2pRoom = null;
    }
    if (this.bc) {
      try {
        this.bc.close();
      } catch {
        // ignore
      }
      this.bc = null;
    }
    this.peers.clear();
  }

  sendFireworks() {
    if (this.mode === 'socket.io' && this.socket?.connected) {
      this.socket.emit('world:fireworks');
    } else {
      const payload = { by: this.localProfile?.name || 'Gummy Guest' };
      this.cb.onFireworks?.(payload);
      this.p2pActions.sendFireworks?.(payload);
      this._broadcastLocal('fw', payload);
    }
  }
}
