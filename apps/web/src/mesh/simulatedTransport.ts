import { MESH_BROADCAST_CHANNEL } from './constants';
import type { MeshPeer, MeshWirePacket } from './types';
import { decodePacket, type MeshTransport } from './transport';

/**
 * Same-machine mesh relay: tab processes packet only if next_hop includes its user id.
 * Enables A → B → C without direct A–C link.
 */
export class SimulatedTransport implements MeshTransport {
  readonly name = 'simulated';
  private channel: BroadcastChannel | null = null;
  private wireListener: ((packet: MeshWirePacket) => void) | null = null;
  private userId = '';
  private displayName = '';
  private peers = new Map<string, MeshPeer>();
  private presenceTimer: ReturnType<typeof setInterval> | null = null;

  isAvailable(): boolean {
    return typeof BroadcastChannel !== 'undefined';
  }

  async start(userId: string, displayName: string): Promise<void> {
    this.userId = userId;
    this.displayName = displayName;
    this.channel = new BroadcastChannel(MESH_BROADCAST_CHANNEL);
    this.channel.onmessage = (ev) => {
      const data = ev.data as MeshWirePacket & { type?: string; sender_id?: string; sender_name?: string };

      if (data.type === 'presence' && data.sender_id && data.sender_id !== this.userId) {
        this.peers.set(data.sender_id, {
          id: data.sender_id,
          name: data.sender_name || 'Denmushi',
          source: 'simulated',
          lastSeen: Date.now(),
        });
        return;
      }

      if (!data.payload || !data.relay_user_id) return;
      if (data.relay_user_id === this.userId) return;

      if (data.next_hop_user_ids?.length && !data.next_hop_user_ids.includes(this.userId)) {
        return;
      }

      const peer: MeshPeer = {
        id: data.relay_user_id,
        name: data.relay_user_name,
        source: 'simulated',
        lastSeen: Date.now(),
      };
      this.peers.set(peer.id, peer);
      this.wireListener?.(data);
    };
    this.announcePresence();
    this.presenceTimer = setInterval(() => this.announcePresence(), 5000);
  }

  stop(): void {
    if (this.presenceTimer) clearInterval(this.presenceTimer);
    this.channel?.close();
    this.channel = null;
    this.peers.clear();
  }

  getPeers(): MeshPeer[] {
    return [...this.peers.values()];
  }

  getNeighborUserIds(): string[] {
    return [...this.peers.keys()];
  }

  private announcePresence(): void {
    this.channel?.postMessage({
      type: 'presence',
      sender_id: this.userId,
      sender_name: this.displayName,
    });
  }

  async sendWire(packet: MeshWirePacket): Promise<number> {
    if (!this.channel) return 0;
    const envelopes = decodePacket(packet.payload);
    if (envelopes.length === 0) return 0;
    this.channel.postMessage(packet);
    return envelopes.length;
  }

  onWire(cb: (packet: MeshWirePacket) => void): () => void {
    this.wireListener = cb;
    return () => {
      if (this.wireListener === cb) this.wireListener = null;
    };
  }
}
