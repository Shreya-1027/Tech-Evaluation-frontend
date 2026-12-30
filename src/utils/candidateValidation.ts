const SYMBOL_SPAM_RE = /([$%@#!*?~^`])\1{2,}|[^A-Za-z0-9\s]{4,}/;
const HAS_LETTER_RE = /[A-Za-z]/;
const NAME_ALLOWED_RE = /^[A-Za-z\s.'-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const CANDIDATE_PHONE_ERROR = 'Enter a valid 10-digit Indian mobile number.';
const INDIAN_MOBILE_RE = /^[6-9]\d{9}$/;
const POSITION_ALLOWED_RE = /^[A-Za-z0-9\s+#./&()-]+$/;
const LOCATION_ALLOWED_RE = /^[A-Za-z0-9\s,.\-()/]+$/;
const SKILL_ALLOWED_RE = /^[A-Za-z0-9\s+#./&-]+$/;

export function validateCandidateName(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Full Name is required.';
  if (trimmed.length < 2 || trimmed.length > 100) {
    return 'Full Name must be between 2 and 100 characters.';
  }
  if (!HAS_LETTER_RE.test(trimmed)) {
    return 'Full Name cannot be numbers or symbols only.';
  }
  if (!NAME_ALLOWED_RE.test(trimmed) || SYMBOL_SPAM_RE.test(trimmed)) {
    return 'Full Name may only contain letters, spaces, periods, apostrophes, and hyphens.';
  }
  return '';
}

export function validateCandidateEmail(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Email Address is required.';
  if (!EMAIL_RE.test(trimmed)) {
    return 'Enter a valid email address.';
  }
  return '';
}

export function validateCandidatePhone(value: string): string {
  if (!value) return '';
  return INDIAN_MOBILE_RE.test(value) ? '' : CANDIDATE_PHONE_ERROR;
}

export function normalizeIndianMobileNumber(rawPhone: string): string {
  if (!/^[+0-9\s().-]+$/.test(rawPhone)) return '';
  const compact = rawPhone.replace(/[\s().-]+/g, '');
  const match = compact.match(/^(?:\+?91([6-9]\d{9})|0([6-9]\d{9})|([6-9]\d{9}))$/);
  return match?.[1] || match?.[2] || match?.[3] || '';
}

export function validateCandidateExperience(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < 0 || num > 50) {
    return 'Experience must be a valid number between 0 and 50.';
  }
  return '';
}

export function validateAppliedPosition(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Applied Position is required.';
  if (trimmed.length < 2 || trimmed.length > 120) {
    return 'Applied Position must be between 2 and 120 characters.';
  }
  if (!HAS_LETTER_RE.test(trimmed)) {
    return 'Applied Position cannot be numbers or symbols only.';
  }
  if (!POSITION_ALLOWED_RE.test(trimmed) || SYMBOL_SPAM_RE.test(trimmed)) {
    return 'Applied Position contains invalid or excessive special characters.';
  }
  return '';
}

export function validateCandidateClient(value: string): string {
  if (!value.trim()) return 'Client is required.';
  return '';
}

export function validateCandidateLocation(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length < 2 || trimmed.length > 120) {
    return 'Location must be between 2 and 120 characters.';
  }
  if (!HAS_LETTER_RE.test(trimmed)) {
    return 'Location cannot be numbers or symbols only.';
  }
  if (!LOCATION_ALLOWED_RE.test(trimmed) || SYMBOL_SPAM_RE.test(trimmed)) {
    return 'Location contains invalid or excessive special characters.';
  }
  return '';
}

export function validateCandidateTimezone(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    Intl.DateTimeFormat(undefined, { timeZone: trimmed });
    return '';
  } catch {
    return 'Enter a valid IANA timezone (e.g. Asia/Kolkata).';
  }
}

export function normalizeCandidateSkills(value: string): string[] {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function validateCandidateSkills(value: string, required: boolean): string {
  const parts = value.split(',').map((s) => s.trim());
  const nonEmpty = parts.filter(Boolean);
  if (nonEmpty.length === 0) {
    return required ? 'Technical Skills is required (comma-separated).' : '';
  }
  if (parts.some((p) => !p)) {
    return 'Remove empty skill entries between commas.';
  }
  for (const skill of nonEmpty) {
    if (!HAS_LETTER_RE.test(skill) || !SKILL_ALLOWED_RE.test(skill) || SYMBOL_SPAM_RE.test(skill)) {
      return `Invalid skill entry: "${skill}".`;
    }
  }
  return '';
}
