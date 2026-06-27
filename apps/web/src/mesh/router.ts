import type { MeshEnvelope, MeshPeer } from './types';
import { seenHas, seenMark } from './seenStore';
import { buildRelayEnvelope, relayQueueAdd, relayQueueRemove } from './relayQueue';

export type DeliverCallback = (envelope: MeshEnvelope, peer: MeshPeer) => void | Promise<void>;
export type ScheduleRelayCallback = (envelope: MeshEnvelope, excludePeerId: string) => void;

export class MeshRouter {
  constructor(
    private userId: string,
    private onDeliver: DeliverCallback,
    private onScheduleRelay: ScheduleRelayCallback,
  ) {}

  isForMe(envelope: MeshEnvelope): boolean {
    if (envelope.recipient_id) {
      return envelope.recipient_id === this.userId;
    }
    return envelope.sender_id !== this.userId;
  }

  alreadyRouted(envelope: MeshEnvelope): boolean {
    return (envelope.route_path ?? []).includes(this.userId);
  }

  async processIncoming(envelope: MeshEnvelope, peer: MeshPeer): Promise<void> {
    if (envelope.sender_id === this.userId) return;
    if (this.alreadyRouted(envelope)) return;
    if (await seenHas(envelope.id)) return;

    await seenMark(envelope.id);

    const forMe = this.isForMe(envelope);

    if (forMe) {
      await this.onDeliver(envelope, peer);
      await relayQueueRemove(envelope.id);
    }

    const shouldRelay = !forMe && envelope.ttl_hops > 0;
    if (shouldRelay) {
      const relayEnv = buildRelayEnvelope(envelope, this.userId);
      await relayQueueAdd(relayEnv, peer.id);
      this.onScheduleRelay(relayEnv, peer.id);
    }
  }
}
