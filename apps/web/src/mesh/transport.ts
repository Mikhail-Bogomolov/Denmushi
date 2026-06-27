import type { MeshEnvelope, MeshPeer, MeshWirePacket } from './types';
import { MESH_WIRE_VERSION } from './constants';

export interface MeshTransport {
  readonly name: string;
  isAvailable(): boolean;
  start(userId: string, displayName: string): Promise<void>;
  stop(): void;
  getPeers(): MeshPeer[];
  getNeighborUserIds(): string[];
  sendWire(packet: MeshWirePacket): Promise<number>;
  onWire(cb: (packet: MeshWirePacket) => void): () => void;
}

export function encodePacket(envelopes: MeshEnvelope[]): string {
  return JSON.stringify({ v: 1, messages: envelopes });
}

export function decodePacket(raw: string): MeshEnvelope[] {
  try {
    const data = JSON.parse(raw) as { messages?: MeshEnvelope[] };
    if (!Array.isArray(data.messages)) return [];
    return data.messages.filter((m) => m.id && m.chat_id && m.sender_id);
  } catch {
    return [];
  }
}

export function buildWirePacket(
  relayUserId: string,
  relayUserName: string,
  nextHopUserIds: string[],
  envelopes: MeshEnvelope[],
): MeshWirePacket {
  return {
    v: MESH_WIRE_VERSION,
    relay_user_id: relayUserId,
    relay_user_name: relayUserName,
    next_hop_user_ids: nextHopUserIds,
    payload: encodePacket(envelopes),
  };
}

export function chunkString(data: string, size: number): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < data.length; i += size) {
    chunks.push(data.slice(i, i + size));
  }
  return chunks.length ? chunks : [''];
}

export function getOrCreateDeviceId(): string {
  let id = localStorage.getItem('denmushi_mesh_device_id');
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem('denmushi_mesh_device_id', id);
  }
  return id;
}
