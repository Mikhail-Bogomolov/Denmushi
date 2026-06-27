import { useState } from 'react';
import { useMesh } from '@/store/mesh';
import { Icon } from '@/components/Icon';
import '@/components/MeshStatus.css';

export function MeshSettings() {
  const { status, setRelayOptOut, syncNow, syncWithDevice, activateBluetooth } = useMesh();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const handleOptOut = async (optOut: boolean) => {
    setBusy(true);
    setMsg('');
    try {
      await setRelayOptOut(optOut);
      setMsg(optOut ? 'Ретрансляция отключена' : 'Вы снова участвуете в Mesh-сети');
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'Ошибка');
    } finally {
      setBusy(false);
    }
  };

  const handleBleUnlock = async () => {
    setBusy(true);
    try {
      const ok = await activateBluetooth();
      setMsg(ok ? 'Bluetooth Mesh активирован' : 'Не удалось — проверьте, что BT включён');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="settings-section mesh-settings">
      <span className="mesh-settings-badge">Фишка Denmushi</span>
      <h4>
        <Icon name="bluetooth" size={18} /> Denmushi Mesh (Bluetooth)
      </h4>
      <p className="mesh-settings-desc">
        Работает бесшовно: промежуточным устройствам достаточно <strong>включённого Bluetooth</strong> и
        открытого Denmushi — они автоматически пересылают чужие сообщения по цепочке A → B → C.
        Отправка без интернета тоже включается сама.
      </p>

      <div className="mesh-settings-stats mesh-settings-stats--always">
        <span className="mesh-settings-status-line">
          Узел ретрансляции:{' '}
          <strong className={status.relayActive ? 'mesh-status-ok' : 'mesh-status-off'}>
            {status.relayOptOut ? 'отключён вами' : status.relayActive ? 'активен' : 'запуск…'}
          </strong>
        </span>
        <span>Bluetooth: {status.bleAvailable ? (status.bleScanning ? 'сканирование' : 'включён') : 'недоступен'}</span>
        <span>Устройств рядом: {status.peers.length}</span>
        <span>Переслано пакетов: {status.relayedTotal}</span>
        <span>На ретрансляции: {status.relayQueueCount}</span>
        <span>В очереди отправки: {status.outboxCount}</span>
        {status.lastSyncAt && (
          <span>Последний обмен: {new Date(status.lastSyncAt).toLocaleTimeString('ru')}</span>
        )}
        {status.lastError && <span className="mesh-settings-error">{status.lastError}</span>}
      </div>

      {status.bleNeedsGesture && status.bleAvailable && (
        <div className="mesh-settings-ble-hint">
          <p>Для фоновой Mesh-сети один раз разрешите Bluetooth в браузере:</p>
          <button type="button" className="btn btn-premium" disabled={busy} onClick={handleBleUnlock}>
            Разрешить Bluetooth Mesh
          </button>
        </div>
      )}

      <div className="mesh-settings-row">
        <div>
          <strong>Не участвовать в Mesh</strong>
          <p className="settings-section-hint" style={{ margin: '4px 0 0' }}>
            Отключите, если не хотите пересылать чужие сообщения
          </p>
        </div>
        <label className="mesh-settings-toggle">
          <input
            type="checkbox"
            checked={status.relayOptOut}
            disabled={busy}
            onChange={(e) => handleOptOut(e.target.checked)}
          />
          <span className="mesh-settings-slider" />
        </label>
      </div>

      {status.relayActive && (
        <div className="mesh-settings-actions">
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => syncNow()}>
            Синхронизировать сейчас
          </button>
          {status.bleAvailable && (
            <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => syncWithDevice()}>
              Подключить новое устройство
            </button>
          )}
        </div>
      )}

      {msg && <p className="settings-success" style={{ marginTop: 12 }}>{msg}</p>}
    </section>
  );
}
