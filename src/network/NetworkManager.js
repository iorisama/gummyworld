import { io } from 'socket.io-client';
import { MqttRealtimeClient } from './MqttRealtimeClient.js';

export const MAX_PLAYERS_PER_ROOM = 25;
const PEER_TIMEOUT_MS = 14000;

/**
 * Dual-mode Multiplayer NetworkManager:
 * 1. Connects to local/custom Socket.IO server when `/api/health` responds (local `npm run dev` or `VITE_SOCKET_URL`).
 * 2. When deployed on Vercel (static hosting), connects via pure-browser WebSocket MQTT
 *    (`wss://broker.emqx.io:8084/mqtt` with automatic failover to `wss://broker.hivemq.com:8884/mqtt`)
 *    + BroadcastChannel. Works reliably across ALL WiFi, 4G/5G CGNAT, iOS, Android, and Desktop!
 */
export class NetworkManager {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.mode = 'offline'; // 'socket.io' | 'cloud-ws'
    this.selfId = `gummy-${Math.random().toString(36).slice(2, 9)}`;
    this.roomCode = 'GUMMY';
    this.localProfile = null;
    this.localState = { x: 0, y: 0.08, z: 8, rotY: Math.PI, moving: false, pose: null };

    this.socket = null;
    this.mqtt = null;
    this.bc = null;
    this.peers = new Map(); // id -> { ...playerData, _lastSeen }
    this.heartbeatInterval = null;
    this.cleanupInterval = null;
    this.probeTimer = null;
    this.pendingJoinAction = 'create';
    this.isJoined = false;
  }

  async connect(profile, initialState, roomCode = 'GUMMY', action = 'create') {
    this.disconnect();
    this.pendingJoinAction = action === 'join' ? 'join' : 'create';
    this.isJoined = false;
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
      const timeout = setTimeout(() => controller.abort(), 1400);
      const res = await fetch(healthUrl, { signal: controller.signal });
      clearTimeout(timeout);
      if (res.ok) {
        const ct = res.headers.get('content-type') || '';
        if (ct.includes('application/json')) {
          const data = await res.json();
          if (data && data.service === 'gummyland-socket-server') {
            hasSocketServer = true;
          }
        }
      }
    } catch {
      hasSocketServer = false;
    }

    if (hasSocketServer) {
      this._connectSocketIO(customSocketUrl);
    } else {
      this._connectCloudWebSocket();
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
        action: this.pendingJoinAction,
      });
    });

    this.socket.on('room:not_found', ({ roomCode }) => {
      this.cb.onRoomNotFound?.(roomCode);
      this.disconnect();
    });

    this.socket.on('room:full', ({ roomCode, maxPlayers }) => {
      this.cb.onRoomFull?.(roomCode, maxPlayers || MAX_PLAYERS_PER_ROOM);
      this.disconnect();
    });

    this.socket.on('room:init', ({ selfId, players, chatHistory }) => {
      this.selfId = selfId;
      this.isJoined = true;
      this.cb.onJoined?.(this.roomCode);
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

  _connectCloudWebSocket() {
    this.mode = 'cloud-ws';
    this.cb.onStatus?.('p2p-vercel', 'Menghubungkan...');
    this.cb.onPlayerCountChange?.(1);

    const makeHelloPacket = () => ({
      id: this.selfId,
      ...this.localProfile,
      ...this.localState,
    });

    const finishCloudJoin = () => {
      if (this.isJoined) return;
      this.isJoined = true;
      clearTimeout(this.probeTimer);
      this.probeTimer = null;
      this.cb.onJoined?.(this.roomCode);
      this._publishCloud('hello', makeHelloPacket());
      this._publishCloud('who', { id: this.selfId });

      // Periodic heartbeat every 4s so late joiners & presence stay 100% synced
      this.heartbeatInterval = setInterval(() => {
        this._publishCloud('hello', makeHelloPacket());
      }, 4000);
    };
    this._finishCloudJoin = finishCloudJoin;

    // 1. BroadcastChannel for instant multi-tab sync on the same browser
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`gummyland-room-${this.roomCode}`);
      this.bc.onmessage = (ev) => {
        const msg = ev.data;
        if (!msg || msg.senderId === this.selfId) return;
        this._handleCloudEvent(msg.type, msg.payload, msg.senderId);
      };
    }

    // 2. Pure-browser WebSocket MQTT Pub/Sub (zero WebRTC NAT/firewall issues!)
    const topic = `gummyland/2ndanniv/v3/${this.roomCode}`;
    this.mqtt = new MqttRealtimeClient({
      topic,
      clientId: `${this.selfId}_${Date.now().toString(36).slice(-4)}`,
      onStatus: (_state, label) => {
        this.cb.onStatus?.('p2p-vercel', label);
      },
      onReady: () => {
        if (this.pendingJoinAction === 'create') {
          finishCloudJoin();
        } else {
          // Verify room exists by probing active players in this room!
          this._publishCloud('probe', { id: this.selfId });
          clearTimeout(this.probeTimer);
          this.probeTimer = setTimeout(() => {
            if (!this.isJoined) {
              const code = this.roomCode;
              this.disconnect();
              this.cb.onRoomNotFound?.(code);
            }
          }, 2400);
        }
      },
      onMessage: (msg) => {
        if (!msg || msg.senderId === this.selfId) return;
        this._handleCloudEvent(msg.type, msg.payload, msg.senderId);
      },
    });
    this.mqtt.connect();

    // Also probe same-browser tabs immediately if joining
    if (this.pendingJoinAction === 'join' && this.bc) {
      this.bc.postMessage({ type: 'probe', senderId: this.selfId, payload: { id: this.selfId } });
    }

    // Clean up disconnected peers who haven't sent any packet for 14s
    this.cleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [id, p] of this.peers.entries()) {
        if (now - (p._lastSeen || 0) > PEER_TIMEOUT_MS) {
          this.peers.delete(id);
          this.cb.onPlayerLeave?.(id);
          this.cb.onSystemMessage?.(`👋 ${p.name} meninggalkan kerajaan.`);
          this.cb.onPlayerCountChange?.(this.peers.size + 1);
        }
      }
    }, 3000);

    const handleLeave = () => {
      this._publishCloud('leave', { id: this.selfId });
    };
    window.addEventListener('beforeunload', handleLeave);
    window.addEventListener('pagehide', handleLeave);
  }

  _publishCloud(type, payload) {
    const envelope = { type, senderId: this.selfId, payload };
    this.mqtt?.publish(envelope);
    if (this.bc) {
      try {
        this.bc.postMessage(envelope);
      } catch {
        // ignore
      }
    }
  }

  _handleCloudEvent(type, payload, senderId) {
    if (!payload || senderId === this.selfId) return;
    const now = Date.now();

    if (type === 'probe') {
      // Only active joined players confirm that this room exists!
      if (this.isJoined) {
        this._publishCloud('probe_ack', {
          id: this.selfId,
          count: this.peers.size + 1,
        });
      }
      return;
    }

    if (type === 'probe_ack') {
      if (!this.isJoined && this.pendingJoinAction === 'join') {
        if ((payload.count || 1) >= MAX_PLAYERS_PER_ROOM) {
          const code = this.roomCode;
          this.disconnect();
          this.cb.onRoomFull?.(code, MAX_PLAYERS_PER_ROOM);
          return;
        }
        this._finishCloudJoin?.();
      }
      return;
    }

    // Ignore regular room events while still verifying room existence
    if (!this.isJoined) {
      if (this.pendingJoinAction === 'join' && (type === 'hello' || type === 'move')) {
        // Hearing a live player in the room also proves the room exists!
        this._finishCloudJoin?.();
      } else {
        return;
      }
    }

    if (type === 'who') {
      // Someone just joined and asked who is here — immediately reply with our hello!
      this._publishCloud('hello', {
        id: this.selfId,
        ...this.localProfile,
        ...this.localState,
      });
      return;
    }

    if (type === 'hello') {
      const id = payload.id || senderId;
      const existing = this.peers.get(id);
      if (!existing) {
        if (this.peers.size >= MAX_PLAYERS_PER_ROOM - 1) {
          this.cb.onRoomFull?.(this.roomCode, MAX_PLAYERS_PER_ROOM);
          this.disconnect();
          return;
        }
        this.peers.set(id, { ...payload, _lastSeen: now });
        this.cb.onPlayerJoin?.(payload);
        this.cb.onSystemMessage?.(`🍬 ${payload.name} bergabung ke Kerajaan Permen!`);
        this.cb.onPlayerCountChange?.(this.peers.size + 1);
        // Reply immediately so the newcomer sees us right away
        this._publishCloud('hello', {
          id: this.selfId,
          ...this.localProfile,
          ...this.localState,
        });
      } else {
        const profileChanged = existing.name !== payload.name || existing.color !== payload.color;
        this.peers.set(id, { ...existing, ...payload, _lastSeen: now });
        if (profileChanged) {
          this.cb.onPlayerUpdate?.(payload);
        }
        this.cb.onPlayerMove?.({
          id,
          x: payload.x,
          y: payload.y,
          z: payload.z,
          rotY: payload.rotY,
          moving: Boolean(payload.moving),
          pose: payload.pose || null,
        });
      }
    } else if (type === 'move') {
      const id = payload.id || senderId;
      const existing = this.peers.get(id);
      if (existing) {
        existing._lastSeen = now;
        this.cb.onPlayerMove?.(payload);
      } else {
        // Missed initial hello — ask them to re-introduce!
        this._publishCloud('who', { id: this.selfId });
      }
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

  sendMove(state) {
    this.localState = state;
    if (this.mode === 'socket.io' && this.socket?.connected) {
      this.socket.emit('player:move', state);
    } else if (this.mode === 'cloud-ws') {
      this._publishCloud('move', { id: this.selfId, ...state });
    }
  }

  sendProfileUpdate(profile) {
    this.localProfile = { ...this.localProfile, ...profile };
    if (this.mode === 'socket.io' && this.socket?.connected) {
      this.socket.emit('player:profile', this.localProfile);
    } else if (this.mode === 'cloud-ws') {
      this._publishCloud('hello', {
        id: this.selfId,
        ...this.localProfile,
        ...this.localState,
      });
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
      this._publishCloud('chat', msg);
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
      this._publishCloud('emote', payload);
    }
  }

  disconnect() {
    this.isJoined = false;
    if (this.probeTimer) {
      clearTimeout(this.probeTimer);
      this.probeTimer = null;
    }
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
    if (this.socket) {
      try {
        this.socket.disconnect();
      } catch {
        // ignore
      }
      this.socket = null;
    }
    if (this.mqtt) {
      this.mqtt.close();
      this.mqtt = null;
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
      this._publishCloud('fw', payload);
    }
  }
}
