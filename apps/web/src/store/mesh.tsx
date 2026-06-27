import { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { meshService, type MeshStatus, type MeshEnvelope, type MeshPeer } from '@/mesh';
import { useAuth } from '@/store/auth';

interface MeshState {
  status: MeshStatus;
  setRelayOptOut: (optOut: boolean) => Promise<void>;
  setEnabled: (enabled: boolean) => Promise<void>;
  syncNow: () => Promise<void>;
  syncWithDevice: () => Promise<void>;
  activateBluetooth: () => Promise<boolean>;
}

const MeshContext = createContext<MeshState | null>(null);

export function MeshProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAuth();
  const [status, setStatus] = useState<MeshStatus>(meshService.getStatus());

  useEffect(() => {
    if (!isAuthenticated || !user) {
      meshService.stopRelay();
      return;
    }
    meshService.ensureRelay(user.id, user.display_name).catch(() => {});
    return meshService.onStatus(setStatus);
  }, [isAuthenticated, user?.id, user?.display_name]);

  const setRelayOptOut = useCallback(async (optOut: boolean) => {
    await meshService.setRelayOptOut(optOut);
  }, []);

  const setEnabled = useCallback(async (enabled: boolean) => {
    await meshService.setRelayOptOut(!enabled);
  }, []);

  const syncNow = useCallback(async () => {
    await meshService.sync();
    if (navigator.onLine) await meshService.flushOutboxToServer();
  }, []);

  const syncWithDevice = useCallback(async () => {
    await meshService.syncWithNearbyDevice();
  }, []);

  const activateBluetooth = useCallback(async () => {
    return meshService.activateBluetooth();
  }, []);

  return (
    <MeshContext.Provider value={{
      status,
      setRelayOptOut,
      setEnabled,
      syncNow,
      syncWithDevice,
      activateBluetooth,
    }}>
      {children}
    </MeshContext.Provider>
  );
}

export function useMesh() {
  const ctx = useContext(MeshContext);
  if (!ctx) throw new Error('useMesh must be used within MeshProvider');
  return ctx;
}

export function useMeshMessages(onMessage: (env: MeshEnvelope, peer: MeshPeer) => void) {
  useEffect(() => meshService.onMessage(onMessage), [onMessage]);
}
