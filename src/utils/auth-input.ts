/**
 * Email normalisation for the auth flows.
 *
 * Firebase treats `"A@b.com "` as a different identifier from `"a@b.com"`, so a
 * stray space (mobile keyboards love to append one) produced "wrong password"
 * or, on sign-up, a silent second account. Forgot-password already trimmed;
 * sign-in and sign-up did not. Normalise once, at the context boundary, so every
 * caller gets the same behaviour.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
