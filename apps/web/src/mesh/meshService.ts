import { api, MSG_TYPE_TEXT } from '@/api/client';
import {
  MESH_BLE_POLL_MS,
  MESH_PROTOCOL_VERSION,
  MESH_RELAY_DELAY_MS,
  MESH_RELAY_OPTOUT_KEY,
  MESH_STORAGE_KEY,
} from './constants';
import { inboxAdd, outboxAdd, outboxPending, outboxRemove, outboxUpdateState } from './outbox';
import { defaultTtl, relayQueueList } from './relayQueue';
import { MeshRouter } from './router';
import { SimulatedTransport } from './simulatedTransport';
import type { MeshEnvelope, MeshMessageListener, MeshPeer, MeshStatus, MeshWirePacket } from './types';
import { buildWirePacket, decodePacket, type MeshTransport } from './transport';
import { WebBleTransport, checkBleAvailability } from './webBleTransport';

const SYNC_INTERVAL_MS = 8000;

function readRelayOptOut(): boolean {
  if (localStorage.getItem(MESH_RELAY_OPTOUT_KEY) === 'true') return true;
  if (localStorage.getItem(MESH_STORAGE_KEY) === 'false') return true;
  return false;
}

class MeshService {
  private relayOptOut = readRelayOptOut();
  private userId = '';
  private displayName = '';
  private simulated = new SimulatedTransport();
  private ble = new WebBleTransport();
  private transports: MeshTransport[] = [this.simulated, this.ble];
  private router: MeshRouter | null = null;
  private listeners = new Set<MeshMessageListener>();
  private statusListeners = new Set<(s: MeshStatus) => void>();
  private syncTimer: ReturnType<typeof setInterval> | null = null;
  private blePollTimer: ReturnType<typeof setInterval> | null = null;
  private relayTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSyncAt: number | null = null;
  private lastError: string | null = null;
  private relayedTotal = 0;
  private running = false;
  private gestureHookInstalled = false;

  getStatus(): MeshStatus {
    const relayActive = this.running && !this.relayOptOut;
    return {
      relayActive,
      relayOptOut: this.relayOptOut,
      enabled: relayActive,
      online: typeof navigator !== 'undefined' ? navigator.onLine : true,
      bleAvailable: this.ble.isAvailable(),
      bleScanning: this.ble.isScanning(),
      bleNeedsGesture: this.ble.needsUserGesture(),
      peers: [...this.simulated.getPeers(), ...this.ble.getPeers()],
      outboxCount: 0,
      relayQueueCount: 0,
      relayedTotal: this.relayedTotal,
      lastSyncAt: this.lastSyncAt,
      lastError: this.lastError,
    };
  }

  private notifyStatus(): void {
    Promise.all([outboxPending(), relayQueueList()]).then(([pending, relay]) => {
      const status = {
        ...this.getStatus(),
        outboxCount: pending.length,
        relayQueueCount: relay.length,
      };
      for (const fn of this.statusListeners) fn(status);
    });
  }

  onStatus(cb: (s: MeshStatus) => void): () => void {
    this.statusListeners.add(cb);
    this.notifyStatus();
    return () => this.statusListeners.delete(cb);
  }

  onMessage(cb: MeshMessageListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  isEnabled(): boolean {
    return this.running && !this.relayOptOut;
  }

  isRelayOptOut(): boolean {
    return this.relayOptOut;
  }

  /** Auto-start relay on login — no manual toggle. */
  async ensureRelay(userId: string, displayName: string): Promise<void> {
    this.userId = userId;
    this.displayName = displayName;
    if (this.relayOptOut) {
      this.notifyStatus();
      return;
    }
    if (this.running) {
      this.notifyStatus();
      return;
    }
    await this.startRelay();
    this.installGestureHook();
  }

  async setRelayOptOut(optOut: boolean): Promise<void> {
    this.relayOptOut = optOut;
    localStorage.setItem(MESH_RELAY_OPTOUT_KEY, optOut ? 'true' : 'false');
    if (optOut) {
      this.stopRelay();
    } else if (this.userId) {
      await this.startRelay();
      this.installGestureHook();
    }
    this.notifyStatus();
  }

  /** @deprecated use setRelayOptOut(false) or ensureRelay */
  async setEnabled(value: boolean, userId?: string, displayName?: string): Promise<void> {
    if (userId) {
      this.userId = userId;
      this.displayName = displayName || 'Denmushi';
    }
    await this.setRelayOptOut(!value);
  }

  /** One-time BLE unlock (also called automatically on first app click). */
  async activateBluetooth(): Promise<boolean> {
    const ok = await this.ble.activateScan();
    this.notifyStatus();
    return ok;
  }

  private installGestureHook(): void {
    if (this.gestureHookInstalled || typeof document === 'undefined') return;
    this.gestureHookInstalled = true;
    const unlock = () => {
      if (this.ble.needsUserGesture()) {
        this.ble.activateScan().then(() => this.notifyStatus());
      }
    };
    document.addEventListener('click', unlock, { passive: true });
    document.addEventListener('touchstart', unlock, { passive: true });
  }

  private async startRelay(): Promise<void> {
    this.running = true;

    this.router = new MeshRouter(
      this.userId,
      async (envelope, peer) => {
        const isNew = await inboxAdd(envelope);
        if (!isNew) return;
        for (const fn of this.listeners) fn(envelope, peer);
        this.notifyStatus();
      },
      (envelope, excludePeerId) => {
        if (this.relayTimer) clearTimeout(this.relayTimer);
        this.relayTimer = setTimeout(() => {
          this.sendRelay([envelope], excludePeerId).catch(() => {});
        }, MESH_RELAY_DELAY_MS);
      },
    );

    const handleWire = (packet: MeshWirePacket) => {
      const peer: MeshPeer = {
        id: packet.relay_user_id,
        name: packet.relay_user_name,
        source: 'local',
        lastSeen: Date.now(),
      };
      for (const env of decodePacket(packet.payload)) {
        this.router?.processIncoming(env, peer).catch(() => {});
      }
    };

    for (const t of this.transports) {
      t.onWire(handleWire);
    }

    if (this.simulated.isAvailable()) {
      await this.simulated.start(this.userId, this.displayName);
    }
    if (this.ble.isAvailable() && (await checkBleAvailability())) {
      await this.ble.start(this.userId, this.displayName);
    }

    window.addEventListener('online', this.onOnline);
    window.addEventListener('offline', this.onOffline);
    document.addEventListener('visibilitychange', this.onVisibility);

    this.syncTimer = setInterval(() => this.sync(), SYNC_INTERVAL_MS);
    this.blePollTimer = setInterval(() => this.bleBackgroundExchange(), MESH_BLE_POLL_MS);

    this.sync().catch(() => {});
    this.notifyStatus();
  }

  stopRelay(): void {
    this.running = false;
    this.router = null;
    for (const t of this.transports) t.stop();
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('offline', this.onOffline);
    document.removeEventListener('visibilitychange', this.onVisibility);
    if (this.syncTimer) clearInterval(this.syncTimer);
    if (this.blePollTimer) clearInterval(this.blePollTimer);
    if (this.relayTimer) clearTimeout(this.relayTimer);
    this.syncTimer = null;
    this.blePollTimer = null;
    this.relayTimer = null;
    this.notifyStatus();
  }

  private onOnline = (): void => {
    this.sync();
    this.flushOutboxToServer();
    this.notifyStatus();
  };

  private onOffline = (): void => {
    this.notifyStatus();
  };

  private onVisibility = (): void => {
    if (document.visibilityState === 'visible' && this.running) {
      this.sync().catch(() => {});
      this.bleBackgroundExchange().catch(() => {});
    }
  };

  private getNeighborUserIds(excludePeerId?: string): string[] {
    const ids = new Set<string>();
    for (const t of this.transports) {
      for (const id of t.getNeighborUserIds()) {
        if (id !== excludePeerId) ids.add(id);
      }
    }
    return [...ids];
  }

  private buildExchangePacket(envelopes: MeshEnvelope[]): MeshWirePacket {
    const neighbors = this.getNeighborUserIds();
    return buildWirePacket(this.userId, this.displayName, neighbors, envelopes);
  }

  createEnvelope(chatId: string, content: string, recipientId?: string): MeshEnvelope {
    return {
      v: MESH_PROTOCOL_VERSION,
      id: crypto.randomUUID(),
      chat_id: chatId,
      sender_id: this.userId,
      sender_name: this.displayName,
      recipient_id: recipientId,
      type: MSG_TYPE_TEXT,
      content,
      created_at: new Date().toISOString(),
      ttl_hops: defaultTtl(),
      route_path: [this.userId],
    };
  }

  async sendMessage(
    chatId: string,
    content: string,
    recipientId?: string,
  ): Promise<{ mode: 'online' | 'mesh' | 'queued'; envelope?: MeshEnvelope }> {
    if (navigator.onLine) {
      try {
        await api.sendMessage(chatId, content);
        return { mode: 'online' };
      } catch {
        /* mesh fallback */
      }
    }

    const envelope = this.createEnvelope(chatId, content, recipientId);
    if (!recipientId) {
      throw new Error('Для Mesh-отправки нужен получатель (откройте личный чат).');
    }

    await outboxAdd(envelope);

    if (!this.running || this.relayOptOut) {
      throw new Error('Нет интернета. Откройте Denmushi — Mesh-ретрансляция включится автоматически.');
    }

    const sent = await this.dispatchOutbox([envelope]);
    if (sent > 0) {
      await outboxUpdateState(envelope.id, 'mesh_sent');
      return { mode: 'mesh', envelope };
    }
    return { mode: 'queued', envelope };
  }

  private async sendRelay(envelopes: MeshEnvelope[], excludePeerId: string): Promise<number> {
    const neighbors = this.getNeighborUserIds(excludePeerId);
    if (neighbors.length === 0) return 0;

    const packet = buildWirePacket(this.userId, this.displayName, neighbors, envelopes);
    let total = 0;
    for (const t of this.transports) {
      total += await t.sendWire(packet);
    }
    if (total > 0) {
      this.relayedTotal += envelopes.length;
      this.lastSyncAt = Date.now();
    }
    this.notifyStatus();
    return total;
  }

  private async dispatchOutbox(envelopes: MeshEnvelope[]): Promise<number> {
    const neighbors = this.getNeighborUserIds();
    if (neighbors.length === 0) {
      await this.bleBackgroundExchange(envelopes);
      return 0;
    }

    const packet = this.buildExchangePacket(envelopes);
    let total = 0;
    try {
      for (const t of this.transports) {
        total += await t.sendWire(packet);
      }
      await this.ble.exchangeWithKnownDevices(packet);
      this.lastSyncAt = Date.now();
      this.lastError = null;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Ошибка синхронизации';
    }
    this.notifyStatus();
    return total;
  }

  private async bleBackgroundExchange(extraEnvelopes: MeshEnvelope[] = []): Promise<void> {
    if (!this.running || !this.ble.isAvailable()) return;

    const pending = await outboxPending();
    const relay = await relayQueueList();
    const envelopes = [
      ...extraEnvelopes,
      ...pending.map((p) => p.envelope),
      ...relay.map((r) => r.envelope),
    ];
    if (envelopes.length === 0) return;

    const packet = this.buildExchangePacket(envelopes);
    try {
      await this.ble.exchangeWithKnownDevices(packet);
      this.lastSyncAt = Date.now();
    } catch {
      /* out of range */
    }
    this.notifyStatus();
  }

  async sync(): Promise<void> {
    if (!this.running || this.relayOptOut) return;

    const pending = await outboxPending();
    if (pending.length > 0) {
      await this.dispatchOutbox(pending.map((p) => p.envelope));
    }

    const relay = await relayQueueList();
    for (const item of relay) {
      await this.sendRelay([item.envelope], item.excludePeerId);
    }

    await this.bleBackgroundExchange();
  }

  async syncWithNearbyDevice(): Promise<number> {
    const pending = await outboxPending();
    const relay = await relayQueueList();
    const envelopes = [
      ...pending.map((p) => p.envelope),
      ...relay.map((r) => r.envelope),
    ];
    if (envelopes.length === 0) {
      throw new Error('Нет сообщений для синхронизации');
    }

    const packet = this.buildExchangePacket(envelopes);
    try {
      const count = await this.ble.connectAndSyncWire(packet);
      this.lastSyncAt = Date.now();
      this.lastError = null;
      for (const item of pending) {
        await outboxUpdateState(item.envelope.id, 'mesh_sent');
      }
      this.notifyStatus();
      return count;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : 'Не удалось подключиться';
      this.notifyStatus();
      throw err;
    }
  }

  async flushOutboxToServer(): Promise<void> {
    if (!navigator.onLine) return;
    const pending = await outboxPending();
    for (const item of pending) {
      try {
        await api.sendMessage(item.envelope.chat_id, item.envelope.content, {
          type: item.envelope.type,
        });
        await outboxRemove(item.envelope.id);
      } catch {
        break;
      }
    }
    this.notifyStatus();
  }
}

export const meshService = new MeshService();
