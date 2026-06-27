import { useState } from 'react';
import { useAuth } from '@/store/auth';
import { api } from '@/api/client';
import { BeetleIcon } from '@/components/BeetleIcon';
import { UserAvatar } from '@/components/UserAvatar';
import { Icon } from '@/components/Icon';
import { ConfirmModal } from '@/components/ConfirmModal';
import { MeshSettings } from '@/components/MeshSettings';
import { BEETLE_AVATARS, parseBeetleId } from '@/utils/avatars';
import './Settings.css';

interface Props {
  onBack: () => void;
  onOpenTrust?: () => void;
}

const DISPLAY_NAME_MAX = 100;
const USERNAME_MAX = 30;

export function Settings({ onBack, onOpenTrust }: Props) {
  const { user, logout, updateUser } = useAuth();
  const [displayName, setDisplayName] = useState(user?.display_name || '');
  const [username, setUsername] = useState(user?.username || '');
  const [avatar, setAvatar] = useState(user?.avatar_url || BEETLE_AVATARS[0].id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const updated = await api.updateProfile({
        display_name: displayName.trim(),
        username: username.trim() || null,
        avatar_url: avatar,
      });
      updateUser(updated);
      setSuccess('Профиль сохранён');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка сохранения');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      await api.deleteAccount();
      logout();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось удалить аккаунт');
      setDeleting(false);
    }
  };

  return (
    <div className="settings">
      <header className="settings-header">
        <button className="btn btn-ghost" onClick={onBack}>← Назад</button>
        <h2>Настройки</h2>
      </header>

      <div className="settings-content">
        <section className="settings-profile settings-profile--premium">
          <UserAvatar avatarUrl={avatar} displayName={displayName} seed={user?.id} size="lg" />
          <div>
            <h3>{displayName || 'Пользователь'}</h3>
            {username && <p className="settings-username">@{username}</p>}
            <p className="settings-phone">{user?.phone}</p>
          </div>
          <div className="settings-profile-watermark" aria-hidden>
            <BeetleIcon variant={parseBeetleId(avatar) || 'classic'} size={80} />
          </div>
        </section>

        <form
          className="settings-section"
          onSubmit={(e) => {
            e.preventDefault();
            if (!saving && displayName.trim()) handleSave();
          }}
        >
          <h4>Профиль</h4>
          <p className="settings-section-hint">
            Имя пользователя — ваш публичный ID. Другие найдут вас по <code>@имя</code> и смогут начать чат.
          </p>

          <label className="settings-field">
            <span>Отображаемое имя</span>
            <span className="settings-field-hint">Как вас видят в списке чатов</span>
            <input
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value.slice(0, DISPLAY_NAME_MAX))}
              placeholder="Иван Петров"
              maxLength={DISPLAY_NAME_MAX}
            />
            <span className="settings-char-count">{displayName.length}/{DISPLAY_NAME_MAX}</span>
          </label>

          <label className="settings-field">
            <span>Имя пользователя</span>
            <span className="settings-field-hint">Уникальный ID для поиска (латиница, 3–30 символов)</span>
            <div className="settings-username-input">
              <span>@</span>
              <input
                className="input"
                value={username}
                onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, USERNAME_MAX))}
                placeholder="ivan_petrov"
                maxLength={USERNAME_MAX}
              />
            </div>
            <span className="settings-char-count">{username.length}/{USERNAME_MAX}</span>
          </label>

          <label className="settings-field">
            <span>Аватар Denmushi</span>
            <span className="settings-field-hint">Выберите своего жука — каждый уникален</span>
            <div className="beetle-avatar-picker">
              {BEETLE_AVATARS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`beetle-avatar-option ${avatar === a.id ? 'selected' : ''}`}
                  onClick={() => setAvatar(a.id)}
                  title={a.label}
                >
                  <BeetleIcon variant={a.variant} size={36} />
                </button>
              ))}
            </div>
          </label>

          <button type="submit" className="btn btn-premium settings-save" disabled={saving || !displayName.trim()}>
            {saving ? 'Сохранение...' : 'Сохранить профиль'}
          </button>
          {success && <p className="settings-success">{success}</p>}
          {error && <p className="settings-error">{error}</p>}
        </form>

        <MeshSettings />

        <section className="settings-section">
          <h4>Приватность</h4>
          <label className="settings-item">
            <span>Последний визит</span>
            <select className="input settings-select" defaultValue="all">
              <option value="all">Все</option>
              <option value="contacts">Контакты</option>
              <option value="nobody">Никто</option>
            </select>
          </label>
          <label className="settings-item">
            <span>Статус «в сети»</span>
            <select className="input settings-select" defaultValue="all">
              <option value="all">Все</option>
              <option value="contacts">Контакты</option>
              <option value="nobody">Никто</option>
            </select>
          </label>
        </section>

        <section className="settings-section settings-trust-link">
          <h4>Безопасность</h4>
          <p className="settings-section-hint">
            Двухфакторная аутентификация, активные сессии и доверенные круги — в Панели доверия.
          </p>
          {onOpenTrust && (
            <button className="btn btn-trust-secondary settings-trust-btn" onClick={onOpenTrust}>
              <Icon name="shield" size={18} />
              Открыть панель доверия
            </button>
          )}
        </section>

        <section className="settings-section settings-danger-zone">
          <h4>Аккаунт</h4>
          <p className="settings-section-hint">
            Удаление аккаунта безвозвратно удалит профиль, чаты и все данные с сервера.
            Настройки безопасности — в <strong>Панели доверия</strong> 🛡️
          </p>
          {!showDeleteConfirm ? (
            <button type="button" className="btn btn-danger settings-delete" onClick={() => setShowDeleteConfirm(true)}>
              Удалить аккаунт
            </button>
          ) : null}
        </section>

        <ConfirmModal
          open={showDeleteConfirm}
          title="Удалить аккаунт?"
          message="Вы уверены? Это действие нельзя отменить."
          confirmLabel="Да, удалить навсегда"
          danger
          loading={deleting}
          onConfirm={handleDelete}
          onCancel={() => setShowDeleteConfirm(false)}
        />

        <button className="btn btn-ghost settings-logout" onClick={logout}>
          Выйти из аккаунта
        </button>
      </div>
    </div>
  );
}
