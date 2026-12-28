/**
 * Client-side SHA-256 PIN hashing helper so the user's 4-digit app-lock PIN
 * is never persisted in plain text in localStorage or Firestore.
 */
const PIN_SALT = 'handwritten_planner_pin_v1:';

export const DEFAULT_PIN = '1234';
export const DEFAULT_PIN_SENTINEL = '0000';
export const PIN_HASH_PATTERN = /^[a-f0-9]{64}$/;

function fallbackSha256Like(input: string): string {
  // Deterministic 64-char hex fallback only if SubtleCrypto is unavailable
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  let h3 = 0x9e3779b9 ^ input.length;
  let h4 = 0x85ebca6b ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
    h3 = Math.imul(h3 ^ ch, 2246822507);
    h4 = Math.imul(h4 ^ ch, 3266489909);
  }
  const parts = [h1, h2, h3, h4, h1 ^ h3, h2 ^ h4, h1 + h2, h3 + h4];
  return parts.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}

export async function hashPin(pin: string, saltScope = 'local'): Promise<string> {
  const material = `${PIN_SALT}${saltScope}:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const bytes = new TextEncoder().encode(material);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return fallbackSha256Like(material);
}

export function isValidPinFormat(pin: string): boolean {
  return /^[0-9]{4}$/.test(pin);
}

export function isValidPinHash(value: string): boolean {
  return PIN_HASH_PATTERN.test(value);
}

export async function verifyPinAgainstHash(
  candidatePin: string,
  storedHash: string,
  saltScope = 'local'
): Promise<boolean> {
  if (!isValidPinFormat(candidatePin)) return false;
  const computed = await hashPin(candidatePin, saltScope);
  return computed === storedHash;
}
