import type { MeshEnvelope } from './types';
import { MESH_DEFAULT_TTL } from './constants';

export interface RelayItem {
  envelope: MeshEnvelope;
  excludePeerId: string;
  addedAt: number;
}

const RELAY_KEY = 'denmushi_mesh_relay';

function loadRelay(): RelayItem[] {
  try {
    const raw = localStorage.getItem(RELAY_KEY);
    return raw ? (JSON.parse(raw) as RelayItem[]) : [];
  } catch {
    return [];
  }
}

function saveRelay(items: RelayItem[]): void {
  localStorage.setItem(RELAY_KEY, JSON.stringify(items));
}

export async function relayQueueList(): Promise<RelayItem[]> {
  return loadRelay();
}

export async function relayQueueAdd(envelope: MeshEnvelope, excludePeerId: string): Promise<void> {
  const items = loadRelay();
  if (items.some((i) => i.envelope.id === envelope.id)) return;
  items.push({ envelope, excludePeerId, addedAt: Date.now() });
  saveRelay(items);
}

export async function relayQueueRemove(messageId: string): Promise<void> {
  saveRelay(loadRelay().filter((i) => i.envelope.id !== messageId));
}

export function buildRelayEnvelope(envelope: MeshEnvelope, relayUserId: string): MeshEnvelope {
  const route = envelope.route_path ?? [];
  return {
    ...envelope,
    ttl_hops: envelope.ttl_hops - 1,
    route_path: route.includes(relayUserId) ? route : [...route, relayUserId],
  };
}

export function defaultTtl(): number {
  return MESH_DEFAULT_TTL;
}
