import type { MeshEnvelope } from './types';
import type { Message } from '@/api/client';

export function meshEnvelopeToMessage(env: MeshEnvelope): Message {
  return {
    id: env.id,
    chat_id: env.chat_id,
    sender_id: env.sender_id,
    sender_name: env.sender_name,
    type: env.type,
    content: env.content,
    created_at: env.created_at,
  };
}

export function meshDeliveryLabel(mode: 'online' | 'mesh' | 'queued'): string {
  switch (mode) {
    case 'mesh':
      return 'Отправлено через Mesh (Bluetooth)';
    case 'queued':
      return 'В очереди — синхронизируется при связи с устройством рядом';
    default:
      return '';
  }
}
