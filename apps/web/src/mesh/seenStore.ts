import { MESH_SEEN_TTL_MS } from './constants';

const SEEN_KEY = 'denmushi_mesh_seen';

type SeenMap = Record<string, number>;

function loadSeen(): SeenMap {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? (JSON.parse(raw) as SeenMap) : {};
  } catch {
    return {};
  }
}

function saveSeen(map: SeenMap): void {
  localStorage.setItem(SEEN_KEY, JSON.stringify(map));
}

function prune(map: SeenMap): SeenMap {
  const now = Date.now();
  const next: SeenMap = {};
  for (const [id, ts] of Object.entries(map)) {
    if (now - ts < MESH_SEEN_TTL_MS) next[id] = ts;
  }
  return next;
}

export async function seenHas(messageId: string): Promise<boolean> {
  const map = prune(loadSeen());
  return messageId in map;
}

export async function seenMark(messageId: string): Promise<void> {
  const map = prune(loadSeen());
  map[messageId] = Date.now();
  saveSeen(map);
}
