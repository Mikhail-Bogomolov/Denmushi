import { BeetleIcon } from '@/components/BeetleIcon';
import './TrustDashboard.css';

interface Props {
  onBack: () => void;
}

type CardStatus = 'ok' | 'warn' | 'off';

function StatusDot({ status }: { status: CardStatus }) {
  return <span className={`trust-status-dot trust-status-dot--${status}`} aria-hidden />;
}

export function TrustDashboard({ onBack }: Props) {
  const trustPercent = 75;
  const twoFaEnabled = false;
  const activeSessions = 1;

  return (
    <div className="trust-dashboard">
      <header className="trust-header">
        <button className="btn btn-ghost" onClick={onBack}>← Назад</button>
        <h2>Панель доверия</h2>
      </header>

      <div className="trust-content">
        <section className="trust-card trust-card--hero">
          <h3>
            <span className="trust-card-icon">🛡️</span>
            Уровень доверия
            <StatusDot status="ok" />
          </h3>
          <div className="trust-level-track">
            <div className="trust-level-bar" style={{ width: `${trustPercent}%` }} />
            <div className="trust-level-beetle" style={{ left: `calc(${trustPercent}% - 16px)` }}>
              <BeetleIcon variant="gold" size={28} pulse />
            </div>
          </div>
          <p className="trust-level-label">Высокий — телефон подтверждён</p>
        </section>

        <section className="trust-card">
          <h3>
            <span className="trust-card-icon trust-card-icon--muted">🔐</span>
            Двухфакторная аутентификация
            <StatusDot status={twoFaEnabled ? 'ok' : 'off'} />
          </h3>
          <p className="trust-hint">Дополнительный уровень защиты при входе в аккаунт.</p>
          <p className={`trust-status ${twoFaEnabled ? '' : 'trust-status--inactive'}`}>
            {twoFaEnabled ? 'Подключена' : 'Не подключена'}
          </p>
          <button className="btn btn-trust-secondary">Настроить 2FA</button>
        </section>

        <section className="trust-card">
          <h3>
            <span className="trust-card-icon">📱</span>
            Активные устройства
            <StatusDot status={activeSessions > 1 ? 'warn' : 'ok'} />
          </h3>
          <p className="trust-hint">Список устройств, с которых выполнен вход в ваш аккаунт.</p>
          <p className="trust-status">{activeSessions} активная сессия</p>
          <button className="btn btn-trust-secondary">Просмотреть сессии</button>
        </section>

        <section className="trust-card">
          <h3>
            <span className="trust-card-icon">📊</span>
            Прозрачность
            <StatusDot status="ok" />
          </h3>
          <div className="trust-stat">
            <span>Запросы от уполномоченных органов (2025)</span>
            <strong>0</strong>
          </div>
          <div className="trust-stat">
            <span>Последний аудит безопасности</span>
            <strong className="trust-stat-planned">Планируется</strong>
          </div>
        </section>

        <section className="trust-card">
          <h3>
            <span className="trust-card-icon trust-card-icon--muted">🔒</span>
            Доверенные круги
            <StatusDot status="off" />
          </h3>
          <p className="trust-hint">
            Создайте верифицированную группу с E2EE-шифрованием для семьи или бизнеса.
          </p>
          <button className="btn btn-trust-accent">Создать доверенный круг</button>
        </section>

        <section className="trust-card">
          <h3>
            <span className="trust-card-icon trust-card-icon--muted">✍️</span>
            Электронная подпись
            <StatusDot status="off" />
          </h3>
          <p className="trust-hint">
            Отправляйте юридически значимые сообщения с ЭЦП.
          </p>
          <button className="btn btn-premium">Подключить ЭЦП</button>
        </section>
      </div>

      <div className="trust-watermark" aria-hidden>
        <BeetleIcon variant="shadow" size={160} />
      </div>
    </div>
  );
}
