import { useState } from 'react';
import { useAuth } from '@/store/auth';
import { api, BEETLE_AVATARS } from '@/api/client';
import { BeetleIcon, BeetleLogo } from '@/components/BeetleIcon';
import {
  formatPhoneDisplay,
  isPhoneComplete,
  normalizePhoneInput,
  phoneForApi,
  PHONE_PREFIX,
} from '@/utils/phone';
import './Onboarding.css';

interface Props {
  profileOnly?: boolean;
}

export function Onboarding({ profileOnly = false }: Props) {
  const { login, updateUser, completeProfileSetup, user } = useAuth();
  const [step, setStep] = useState<'phone' | 'code' | 'profile'>(profileOnly ? 'profile' : 'phone');
  const [phone, setPhone] = useState(PHONE_PREFIX);
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState('');
  const [displayName, setDisplayName] = useState(user?.display_name || 'Пользователь');
  const [username, setUsername] = useState(user?.username || '');
  const [avatar, setAvatar] = useState<string>(user?.avatar_url || BEETLE_AVATARS[0].id);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSendCode = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.sendCode(phoneForApi(phone));
      if (res.dev_code) setDevCode(res.dev_code);
      setStep('code');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось отправить код');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setLoading(true);
    setError('');
    try {
      const isNew = await login(phoneForApi(phone), code);
      if (isNew) {
        setStep('profile');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Неверный код');
    } finally {
      setLoading(false);
    }
  };

  const handleProfile = async () => {
    setLoading(true);
    setError('');
    try {
      const updated = await api.updateProfile({
        display_name: displayName.trim(),
        username: username.trim() || null,
        avatar_url: avatar,
      });
      updateUser(updated);
      completeProfileSetup();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить профиль');
    } finally {
      setLoading(false);
    }
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPhone(normalizePhoneInput(e.target.value));
  };

  const handlePhoneKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const selStart = input.selectionStart ?? 0;
    if ((e.key === 'Backspace' || e.key === 'Delete') && selStart <= PHONE_PREFIX.length) {
      e.preventDefault();
    }
  };

  const handlePhoneFocus = () => {
    if (!phone.startsWith(PHONE_PREFIX)) {
      setPhone(PHONE_PREFIX);
    }
  };

  const handlePhonePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text');
    setPhone(normalizePhoneInput(PHONE_PREFIX + pasted.replace(/\D/g, '')));
  };

  const handleSkipProfile = () => {
    completeProfileSetup();
  };

  const phoneDisplay = formatPhoneDisplay(phone);

  return (
    <div className="onboarding">
      <div className="onboarding-card">
        <div className="onboarding-logo">
          <BeetleLogo size={64} />
          <h1>Denmushi</h1>
          <p className="tagline">Мессенджер с доверием</p>
        </div>

        {step === 'phone' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!loading && isPhoneComplete(phone)) handleSendCode();
            }}
          >
            <p className="onboarding-hint">
              Введите номер телефона — только цифры, <strong>+7</strong> подставляется автоматически.
              В режиме разработки SMS не отправляется.
            </p>
            <label className="onboarding-label">Номер телефона</label>
            <input
              className="input input-phone"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="+7 (999) 123-45-67"
              value={phoneDisplay}
              onChange={handlePhoneChange}
              onKeyDown={handlePhoneKeyDown}
              onFocus={handlePhoneFocus}
              onPaste={handlePhonePaste}
            />
            <p className="onboarding-field-hint">10 цифр после +7, без пробелов и скобок при вводе</p>
            <button
              type="submit"
              className="btn btn-primary onboarding-btn"
              disabled={loading || !isPhoneComplete(phone)}
            >
              {loading ? 'Отправка...' : 'Получить код'}
            </button>
          </form>
        )}

        {step === 'code' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!loading && code.length >= 4) handleVerify();
            }}
          >
            <p className="onboarding-hint">
              Введите код подтверждения. В локальной разработке он показан ниже — это не настоящее SMS.
            </p>
            <label className="onboarding-label">Код подтверждения</label>
            <input
              className="input"
              type="text"
              placeholder="000000"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
            {devCode && <p className="dev-hint">Код для разработки: <strong>{devCode}</strong></p>}
            <button type="submit" className="btn btn-primary onboarding-btn" disabled={loading || code.length < 4}>
              {loading ? 'Проверка...' : 'Войти'}
            </button>
            <button type="button" className="btn btn-ghost onboarding-back" onClick={() => setStep('phone')}>
              Изменить номер
            </button>
          </form>
        )}

        {step === 'profile' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!loading && displayName.trim()) handleProfile();
            }}
          >
            <p className="onboarding-hint">
              Настройте профиль, чтобы вас могли найти. Имя пользователя — ваш публичный ID (например, <code>@ivan</code>).
            </p>
            <label className="onboarding-label">Отображаемое имя</label>
            <input
              className="input"
              placeholder="Как вас видят в чатах"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
            <label className="onboarding-label">Имя пользователя</label>
            <input
              className="input"
              placeholder="ivan_petrov"
              value={username}
              onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
            />
            <p className="onboarding-field-hint">Латиница, цифры и _. По нему вас найдут другие пользователи.</p>
            <label className="onboarding-label">Аватар Denmushi</label>
            <div className="beetle-avatar-picker beetle-avatar-picker--compact">
              {BEETLE_AVATARS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  className={`beetle-avatar-option ${avatar === a.id ? 'selected' : ''}`}
                  onClick={() => setAvatar(a.id)}
                  title={a.label}
                >
                  <BeetleIcon variant={a.variant} size={32} />
                </button>
              ))}
            </div>
            <button
              type="submit"
              className="btn btn-primary onboarding-btn"
              disabled={loading || !displayName.trim()}
            >
              {loading ? 'Сохранение...' : 'Начать общение'}
            </button>
            <button type="button" className="btn btn-ghost onboarding-back" onClick={handleSkipProfile}>
              Пропустить (настрою позже)
            </button>
          </form>
        )}

        {error && <p className="onboarding-error">{error}</p>}

        {!profileOnly && (
          <p className="onboarding-legal">
            Нажимая «Войти», вы соглашаетесь с условиями использования и политикой конфиденциальности
          </p>
        )}
      </div>
    </div>
  );
}
