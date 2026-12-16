/**
 * Lightweight, zero-dependency, pure-browser MQTT 3.1.1 over WebSocket (WSS) client.
 * Works across ALL WiFi, 4G/5G CGNAT, iOS Safari, Android Chrome, and Desktop browsers
 * without any WebRTC STUN/TURN firewall failures!
 */

const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

const encoder = new TextEncoder();
const decoder = new TextDecoder();

function encodeUtf8Str(str) {
  const bytes = encoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeVarLen(n) {
  const bytes = [];
  do {
    let digit = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) digit |= 128;
    bytes.push(digit);
  } while (n > 0);
  return new Uint8Array(bytes);
}

function concatBytes(...arrays) {
  let total = 0;
  for (const a of arrays) total += a.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function buildConnectPacket(clientId) {
  // Protocol "MQTT", Level 4 (3.1.1), Clean Session (0x02), KeepAlive 30s
  const varHeader = concatBytes(encodeUtf8Str('MQTT'), new Uint8Array([4, 0x02, 0, 30]));
  const payload = encodeUtf8Str(clientId);
  const body = concatBytes(varHeader, payload);
  return concatBytes(new Uint8Array([0x10]), encodeVarLen(body.length), body);
}

function buildSubscribePacket(packetId, topic) {
  const varHeader = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const payload = concatBytes(encodeUtf8Str(topic), new Uint8Array([0x00]));
  const body = concatBytes(varHeader, payload);
  return concatBytes(new Uint8Array([0x82]), encodeVarLen(body.length), body);
}

function buildPublishPacket(topic, messageStr) {
  const body = concatBytes(encodeUtf8Str(topic), encoder.encode(messageStr));
  return concatBytes(new Uint8Array([0x30]), encodeVarLen(body.length), body);
}

const PINGREQ_PACKET = new Uint8Array([0xc0, 0x00]);

export class MqttRealtimeClient {
  constructor({ topic, clientId, onReady, onMessage, onStatus }) {
    this.topic = topic;
    this.clientId = clientId || `gummy_${Math.random().toString(36).slice(2, 10)}`;
    this.onReady = onReady;
    this.onMessage = onMessage;
    this.onStatus = onStatus;

    this.brokerIndex = 0;
    this.ws = null;
    this.isReady = false;
    this.closedManually = false;
    this.pingTimer = null;
    this.reconnectTimer = null;
    this.connectTimeout = null;
  }

  connect() {
    this.closedManually = false;
    this._tryNextBroker();
  }

  _tryNextBroker() {
    if (this.closedManually) return;
    this._cleanupSocket();

    const url = BROKERS[this.brokerIndex % BROKERS.length];
    this.onStatus?.('connecting', 'Menghubungkan...');

    let ws;
    try {
      ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
    } catch {
      this._scheduleFailover();
      return;
    }

    this.ws = ws;

    this.connectTimeout = setTimeout(() => {
      if (!this.isReady && this.ws === ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        this._scheduleFailover();
      }
    }, 5500);

    ws.onopen = () => {
      if (this.ws !== ws) return;
      ws.send(buildConnectPacket(this.clientId));
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      const buf = new Uint8Array(ev.data);
      this._parsePackets(buf);
    };

    ws.onerror = () => {
      // handled by onclose
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.isReady = false;
      this._clearTimers();
      if (!this.closedManually) {
        this._scheduleFailover();
      }
    };
  }

  _scheduleFailover() {
    this.brokerIndex = (this.brokerIndex + 1) % BROKERS.length;
    this.onStatus?.('reconnecting', 'Menghubungkan ulang...');
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => this._tryNextBroker(), 1500);
  }

  _parsePackets(buf) {
    let offset = 0;
    while (offset < buf.length) {
      const header = buf[offset];
      const packetType = header >> 4;
      offset += 1;

      // Decode MQTT variable-length remaining length
      let multiplier = 1;
      let remLen = 0;
      let encodedByte;
      do {
        if (offset >= buf.length) return;
        encodedByte = buf[offset++];
        remLen += (encodedByte & 127) * multiplier;
        multiplier *= 128;
      } while ((encodedByte & 128) !== 0);

      const end = offset + remLen;
      if (end > buf.length) return;

      if (packetType === 2) {
        // CONNACK -> subscribe to room topic
        this.ws?.send(buildSubscribePacket(1, this.topic));
      } else if (packetType === 9) {
        // SUBACK -> ready to publish & receive!
        clearTimeout(this.connectTimeout);
        this.isReady = true;
        this.onStatus?.('connected', 'Cloud Live');
        this.pingTimer = setInterval(() => {
          if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(PINGREQ_PACKET);
          }
        }, 20000);
        this.onReady?.();
      } else if (packetType === 3) {
        // PUBLISH
        const qos = (header >> 1) & 0x03;
        const topicLen = (buf[offset] << 8) | buf[offset + 1];
        let payloadStart = offset + 2 + topicLen;
        if (qos > 0) payloadStart += 2; // skip packet identifier for QoS 1/2
        if (payloadStart <= end) {
          const text = decoder.decode(buf.subarray(payloadStart, end));
          try {
            const parsed = JSON.parse(text);
            this.onMessage?.(parsed);
          } catch {
            // ignore non-JSON
          }
        }
      }

      offset = end;
    }
  }

  publish(obj) {
    if (!this.isReady || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    try {
      const json = JSON.stringify(obj);
      this.ws.send(buildPublishPacket(this.topic, json));
    } catch {
      // ignore send errors
    }
  }

  _clearTimers() {
    clearTimeout(this.connectTimeout);
    clearTimeout(this.reconnectTimer);
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _cleanupSocket() {
    this._clearTimers();
    this.isReady = false;
    if (this.ws) {
      try {
        this.ws.onopen = null;
        this.ws.onmessage = null;
        this.ws.onerror = null;
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  close() {
    this.closedManually = true;
    this._cleanupSocket();
  }
}
