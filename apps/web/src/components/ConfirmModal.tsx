import { ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';
import './ConfirmModal.css';

interface Props {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmModal({
  open,
  title,
  message,
  confirmLabel = 'Подтвердить',
  cancelLabel = 'Отмена',
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        e.preventDefault();
        onCancel();
      }
      if (e.key === 'Enter' && !loading) {
        const tag = (e.target as HTMLElement).tagName;
        if (tag === 'TEXTAREA' || tag === 'BUTTON') return;
        e.preventDefault();
        onConfirm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onConfirm, onCancel]);

  if (!open) return null;

  return createPortal(
    <div className="modal-overlay" onClick={() => !loading && onCancel()}>
      <div
        className="modal-card confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="confirm-modal-title">{title}</h3>
        <div className="confirm-modal-message">{message}</div>
        <div className="confirm-modal-actions">
          <button
            type="button"
            className={`btn ${danger ? 'btn-danger' : 'btn-premium'}`}
            onClick={onConfirm}
            disabled={loading}
            autoFocus
          >
            {loading ? 'Подождите...' : confirmLabel}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={loading}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function useModalKeys(
  open: boolean,
  handlers: { onEnter?: () => void; onEscape?: () => void; disabled?: boolean },
) {
  useEffect(() => {
    if (!open || handlers.disabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && handlers.onEscape) {
        e.preventDefault();
        handlers.onEscape();
      }
      if (e.key === 'Enter' && handlers.onEnter) {
        const tag = (e.target as HTMLElement).tagName;
        if (tag === 'TEXTAREA') return;
        e.preventDefault();
        handlers.onEnter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, handlers.disabled, handlers.onEnter, handlers.onEscape]);
}

export function submitOnEnter(handler: () => void, enabled = true) {
  return (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && enabled) {
      e.preventDefault();
      handler();
    }
  };
}
