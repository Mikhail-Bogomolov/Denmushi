export type MeshDeliveryState = 'pending' | 'mesh_sent' | 'synced' | 'failed';

export interface MeshEnvelope {
  v: number;
  id: string;
  chat_id: string;
  sender_id: string;
  sender_name: string;
  /** Target user — relay nodes forward until this user receives the packet. */
  recipient_id?: string;
  type: number;
  content: string;
  created_at: string;
  ttl_hops: number;
  /** User ids that already relayed this packet (loop prevention). */
  route_path?: string[];
}

export interface MeshWirePacket {
  v: number;
  relay_user_id: string;
  relay_user_name: string;
  /** Only these user ids should process this wire frame (adjacent hops). */
  next_hop_user_ids: string[];
  payload: string;
}

export interface MeshPeer {
  id: string;
  name: string;
  source: 'ble' | 'simulated' | 'local';
  rssi?: number;
  lastSeen: number;
}

export interface OutboxItem {
  envelope: MeshEnvelope;
  state: MeshDeliveryState;
  attempts: number;
  createdAt: number;
}

export interface MeshStatus {
  /** Relay node is running (auto on login). */
  relayActive: boolean;
  /** User opted out of forwarding others' messages. */
  relayOptOut: boolean;
  /** @deprecated use relayActive */
  enabled: boolean;
  online: boolean;
  bleAvailable: boolean;
  bleScanning: boolean;
  /** BLE scan needs one user gesture (browser policy). */
  bleNeedsGesture: boolean;
  peers: MeshPeer[];
  outboxCount: number;
  relayQueueCount: number;
  relayedTotal: number;
  lastSyncAt: number | null;
  lastError: string | null;
}

export type MeshMessageListener = (envelope: MeshEnvelope, peer: MeshPeer) => void;
