import { validateEmail } from './validate.mjs';

/**
 * Deep link: /portal/?paso=codigo&email=<urlencoded>
 * Opens the invite code screen without sending a new OTP.
 */
export function parseCodeDeepLink(params) {
  if (params.get('paso') !== 'codigo') {
    return { ok: false, strip: false };
  }
  const validated = validateEmail(params.get('email'));
  if (!validated.ok) {
    return { ok: false, strip: true, invalidEmail: true };
  }
  return { ok: true, email: validated.email, strip: true };
}

export function stripCodeDeepLinkFromHistory() {
  if (typeof window === 'undefined' || !window.history?.replaceState) return;
  const clean = `${window.location.pathname}${window.location.hash}`;
  window.history.replaceState(null, '', clean);
}