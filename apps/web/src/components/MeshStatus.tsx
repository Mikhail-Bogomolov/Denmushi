import { useMesh } from '@/store/mesh';
import { Tooltip } from '@/components/Tooltip';
import { Icon } from '@/components/Icon';
import './MeshStatus.css';

export function MeshStatus() {
  const { status } = useMesh();

  if (status.relayOptOut || !status.relayActive) return null;

  const offline = !status.online;
  const label = offline
    ? 'Mesh-узел активен — пересылка без интернета'
    : status.peers.length > 0
      ? `Mesh: ${status.peers.length} устройств, переслано ${status.relayedTotal}`
      : 'Mesh-узел активен — ждём соседей по Bluetooth';

  return (
    <Tooltip label={label} placement="bottom" align="end">
      <div
        className={`mesh-status ${offline ? 'mesh-status--offline' : ''} ${status.peers.length > 0 ? 'mesh-status--peers' : ''}`}
        aria-label={label}
      >
        <Icon name="bluetooth" size={14} />
        {(offline || status.relayQueueCount > 0) && <span className="mesh-status-dot" />}
        {status.outboxCount > 0 && (
          <span className="mesh-status-queue">{status.outboxCount}</span>
        )}
      </div>
    </Tooltip>
  );
}
