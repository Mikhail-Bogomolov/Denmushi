import {
  BLE_CHUNK_SIZE,
  MESH_DEVICE_NAME_PREFIX,
  MESH_RX_CHAR_UUID,
  MESH_SERVICE_UUID,
  MESH_TX_CHAR_UUID,
} from './constants';
import type { MeshPeer, MeshWirePacket } from './types';
import { chunkString, decodePacket, type MeshTransport } from './transport';

/** Web Bluetooth central — hop-by-hop sync with physically adjacent devices. */
export class WebBleTransport implements MeshTransport {
  readonly name = 'ble';
  private wireListener: ((packet: MeshWirePacket) => void) | null = null;
  private peers = new Map<string, MeshPeer>();
  private scanActive = false;
  private scanController: BluetoothLEScan | null = null;
  private needsGesture = false;

  isAvailable(): boolean {
    return typeof navigator !== 'undefined' && !!navigator.bluetooth;
  }

  async start(_userId: string, _displayName: string): Promise<void> {
    await this.tryStartScan();
  }

  stop(): void {
    this.stopScan();
    this.peers.clear();
  }

  getPeers(): MeshPeer[] {
    return [...this.peers.values()];
  }

  getNeighborUserIds(): string[] {
    return [...this.peers.values()].map((p) => p.id);
  }

  isScanning(): boolean {
    return this.scanActive;
  }

  needsUserGesture(): boolean {
    return this.needsGesture;
  }

  /** Call after user tap — unlocks BLE scan (browser requirement). */
  async activateScan(): Promise<boolean> {
    return this.tryStartScan();
  }

  /** Reconnect to previously paired Denmushi devices (no extra prompt). */
  async exchangeWithKnownDevices(packet: MeshWirePacket): Promise<number> {
    if (!navigator.bluetooth?.getDevices) return 0;
    let total = 0;
    try {
      const devices = await navigator.bluetooth.getDevices();
      for (const device of devices) {
        try {
          total += await this.syncWireWithDevice(device, packet);
        } catch {
          /* device out of range */
        }
      }
    } catch {
      /* ignore */
    }
    return total;
  }

  private async tryStartScan(): Promise<boolean> {
    if (!navigator.bluetooth?.requestLEScan) {
      this.needsGesture = !this.scanActive;
      return false;
    }
    if (this.scanActive) return true;
    try {
      this.scanController = await navigator.bluetooth.requestLEScan({
        filters: [{ services: [MESH_SERVICE_UUID] }],
        keepAlive: true,
      });
      this.scanActive = true;
      this.needsGesture = false;
      navigator.bluetooth.addEventListener('advertisementreceived', this.onAdvertisement);
      return true;
    } catch {
      this.scanActive = false;
      this.needsGesture = true;
      return false;
    }
  }

  private stopScan(): void {
    if (this.scanController) {
      this.scanController.stop();
      this.scanController = null;
    }
    navigator.bluetooth?.removeEventListener('advertisementreceived', this.onAdvertisement);
    this.scanActive = false;
  }

  private onAdvertisement = (event: Event): void => {
    const adv = event as BluetoothAdvertisingEvent;
    const name = adv.device.name || MESH_DEVICE_NAME_PREFIX;
    if (!name.startsWith(MESH_DEVICE_NAME_PREFIX) && !adv.uuids?.includes(MESH_SERVICE_UUID)) {
      return;
    }
    this.peers.set(adv.device.id, {
      id: adv.device.id,
      name,
      source: 'ble',
      rssi: adv.rssi,
      lastSeen: Date.now(),
    });
  };

  async connectAndSyncWire(packet: MeshWirePacket): Promise<number> {
    if (!navigator.bluetooth) throw new Error('Web Bluetooth недоступен');
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: [MESH_SERVICE_UUID] }],
      optionalServices: [MESH_SERVICE_UUID],
    });
    return this.syncWireWithDevice(device, packet);
  }

  async sendWire(packet: MeshWirePacket): Promise<number> {
    if (!navigator.bluetooth) return 0;
    let sent = 0;
    for (const peer of this.getPeers()) {
      try {
        const device = await navigator.bluetooth.getDevices().then((devices: BluetoothDevice[]) =>
          devices.find((d: BluetoothDevice) => d.id === peer.id),
        );
        if (device) sent += await this.syncWireWithDevice(device, packet);
      } catch {
        /* skip */
      }
    }
    return sent;
  }

  private async syncWireWithDevice(device: BluetoothDevice, packet: MeshWirePacket): Promise<number> {
    const peer: MeshPeer = {
      id: device.id,
      name: device.name || MESH_DEVICE_NAME_PREFIX,
      source: 'ble',
      lastSeen: Date.now(),
    };
    this.peers.set(peer.id, peer);

    const server = await device.gatt!.connect();
    try {
      const service = await server.getPrimaryService(MESH_SERVICE_UUID);
      const txChar = await service.getCharacteristic(MESH_TX_CHAR_UUID);
      const rxChar = await service.getCharacteristic(MESH_RX_CHAR_UUID);

      await rxChar.startNotifications();
      let receivedWire: MeshWirePacket | null = null;
      const onNotify = (ev: Event) => {
        const value = (ev.target as BluetoothRemoteGATTCharacteristic).value;
        if (!value) return;
        try {
          receivedWire = JSON.parse(new TextDecoder().decode(value)) as MeshWirePacket;
        } catch {
          /* legacy plain packet */
          receivedWire = {
            v: 1,
            relay_user_id: peer.id,
            relay_user_name: peer.name,
            next_hop_user_ids: [],
            payload: new TextDecoder().decode(value),
          };
        }
      };
      rxChar.addEventListener('characteristicvaluechanged', onNotify);

      const wireJson = JSON.stringify(packet);
      for (const chunk of chunkString(wireJson, BLE_CHUNK_SIZE)) {
        await txChar.writeValue(new TextEncoder().encode(chunk));
      }

      await new Promise((r) => setTimeout(r, 300));

      rxChar.removeEventListener('characteristicvaluechanged', onNotify);
      await rxChar.stopNotifications();

      if (receivedWire) this.wireListener?.(receivedWire);

      return decodePacket(packet.payload).length;
    } finally {
      server.disconnect();
    }
  }

  onWire(cb: (packet: MeshWirePacket) => void): () => void {
    this.wireListener = cb;
    return () => {
      if (this.wireListener === cb) this.wireListener = null;
    };
  }
}

export async function checkBleAvailability(): Promise<boolean> {
  if (!navigator.bluetooth) return false;
  try {
    return await navigator.bluetooth.getAvailability();
  } catch {
    return false;
  }
}
