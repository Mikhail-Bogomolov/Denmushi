/// <reference types="vite/client" />

interface BluetoothLEScan {
  stop(): void;
}

interface BluetoothLEScanOptions {
  filters?: BluetoothLEScanFilter[];
  keepAlive?: boolean;
}

interface BluetoothLEScanFilter {
  services?: BluetoothServiceUUID[];
  name?: string;
  namePrefix?: string;
}

interface BluetoothAdvertisingEvent extends Event {
  device: BluetoothDevice;
  uuids?: string[];
  rssi?: number;
}

interface Bluetooth {
  getAvailability(): Promise<boolean>;
  requestDevice(options?: RequestDeviceOptions): Promise<BluetoothDevice>;
  getDevices(): Promise<BluetoothDevice[]>;
  requestLEScan?(options?: BluetoothLEScanOptions): Promise<BluetoothLEScan>;
  addEventListener(
    type: 'advertisementreceived',
    listener: (ev: BluetoothAdvertisingEvent) => void,
  ): void;
  removeEventListener(
    type: 'advertisementreceived',
    listener: (ev: BluetoothAdvertisingEvent) => void,
  ): void;
}

interface RequestDeviceOptions {
  filters?: BluetoothLEScanFilter[];
  optionalServices?: BluetoothServiceUUID[];
}

type BluetoothServiceUUID = number | string;
type BluetoothCharacteristicUUID = number | string;

interface BluetoothDevice {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServer;
}

interface BluetoothRemoteGATTServer {
  connect(): Promise<BluetoothRemoteGATTServer>;
  disconnect(): void;
  getPrimaryService(service: BluetoothServiceUUID): Promise<BluetoothRemoteGATTService>;
}

interface BluetoothRemoteGATTService {
  getCharacteristic(characteristic: BluetoothCharacteristicUUID): Promise<BluetoothRemoteGATTCharacteristic>;
}

interface BluetoothRemoteGATTCharacteristic extends EventTarget {
  value?: DataView;
  writeValue(data: BufferSource): Promise<void>;
  startNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
  stopNotifications(): Promise<BluetoothRemoteGATTCharacteristic>;
  addEventListener(type: 'characteristicvaluechanged', listener: (ev: Event) => void): void;
  removeEventListener(type: 'characteristicvaluechanged', listener: (ev: Event) => void): void;
}

interface Navigator {
  bluetooth?: Bluetooth;
}
