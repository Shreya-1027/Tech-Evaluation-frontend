export const PASSWORD_POLICY_MESSAGE =
  'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a special character.';

export const PASSWORD_POLICY_HINT =
  'At least 8 characters with uppercase, lowercase, number, and special character.';

export function isValidPassword(password: string): boolean {
  return (
    Array.from(password).length >= 8 &&
    /\p{Uppercase}/u.test(password) &&
    /\p{Lowercase}/u.test(password) &&
    /[0-9]/.test(password) &&
    /[^\p{L}\p{N}\s]/u.test(password)
  );
}
