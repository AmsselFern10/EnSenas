import { Linking } from 'react-native';

export const PRIVACY_POLICY_URL =
  'https://sparkly-ghost-ad9.notion.site/EnSe-as-Pol-tica-de-Privacidad-43a544d0866380ae8c88f73520cc18fb';

export function isValidHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.trim().length === 0) return false;
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.includes('.') &&
      !/\s/.test(raw)
    );
  } catch {
    return false;
  }
}

export async function openValidatedHttpsUrl(raw: string): Promise<boolean> {
  if (!isValidHttpsUrl(raw)) return false;
  try {
    await Linking.openURL(raw);
    return true;
  } catch {
    return false;
  }
}
