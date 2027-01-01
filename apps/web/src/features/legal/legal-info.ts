export const LEGAL_NAME = 'Pnz Enterprise';
export const LEGAL_UPDATED_AT = '1º de janeiro de 2027';

/** Public contact for privacy requests; null until VITE_PRIVACY_EMAIL is configured. */
export function getPrivacyEmail(): string | null {
  return import.meta.env.VITE_PRIVACY_EMAIL?.trim() || null;
}
