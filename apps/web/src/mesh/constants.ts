/** Denmushi Mesh — custom BLE GATT service (Bluetooth SIG base UUID style). */
export const MESH_SERVICE_UUID = '8a5fb861-9a0e-4c35-99a3-5ed0d6251b55';
export const MESH_TX_CHAR_UUID = '8a5fb862-9a0e-4c35-99a3-5ed0d6251b55';
export const MESH_RX_CHAR_UUID = '8a5fb863-9a0e-4c35-99a3-5ed0d6251b55';
export const MESH_DEVICE_NAME_PREFIX = 'Denmushi';

/** Opt-out: user disabled being a relay node (default = participate). */
export const MESH_RELAY_OPTOUT_KEY = 'denmushi_mesh_relay_optout';

/** Legacy — treated as opt-out when false; relay is on by default. */
export const MESH_STORAGE_KEY = 'denmushi_mesh_enabled';

export const MESH_DEVICE_ID_KEY = 'denmushi_mesh_device_id';
export const MESH_BROADCAST_CHANNEL = 'denmushi-mesh-v1';

export const BLE_CHUNK_SIZE = 512;
export const MESH_PROTOCOL_VERSION = 1;
export const MESH_DEFAULT_TTL = 6;
export const MESH_SEEN_TTL_MS = 86_400_000;
export const MESH_RELAY_DELAY_MS = 400;
export const MESH_WIRE_VERSION = 2;

/** Background BLE exchange with paired Denmushi devices (ms). */
export const MESH_BLE_POLL_MS = 12_000;
