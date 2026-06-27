const PREFIX = '+7';
const MAX_DIGITS = 10;

/** Нормализует ввод: только +7 и до 10 цифр после кода страны */
export function normalizePhoneInput(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('7') || digits.startsWith('8')) {
    digits = digits.slice(1);
  }
  return PREFIX + digits.slice(0, MAX_DIGITS);
}

/** Форматирует для отображения: +7 (999) 123-45-67 */
export function formatPhoneDisplay(phone: string): string {
  const digits = phone.replace(/\D/g, '').slice(1);
  if (digits.length === 0) return PREFIX;
  if (digits.length <= 3) return `${PREFIX} (${digits}`;
  if (digits.length <= 6) return `${PREFIX} (${digits.slice(0, 3)}) ${digits.slice(3)}`;
  if (digits.length <= 8) {
    return `${PREFIX} (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return `${PREFIX} (${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6, 8)}-${digits.slice(8)}`;
}

export function isPhoneComplete(phone: string): boolean {
  const digits = phone.replace(/\D/g, '');
  return digits.length === 11 && digits.startsWith('7');
}

/** Для API: +79991234567 */
export function phoneForApi(phone: string): string {
  return normalizePhoneInput(phone);
}

export const PHONE_PREFIX = PREFIX;
