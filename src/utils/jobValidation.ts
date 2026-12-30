export interface JobFormValues {
  jobTitle: string;
  clientId: string;
  jobLocation: string;
  experience: string;
  requiredSkills: string;
  jobDescriptionText: string;
}

export type JobFieldErrors = Partial<Record<keyof JobFormValues, string>>;

const SYMBOL_SPAM_RE = /([$%@#!*?~^`])\1{2,}|[^A-Za-z0-9\s]{4,}/;
const CONTROL_CHARS_RE = /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/;
const HAS_LETTER_RE = /[A-Za-z]/;
const JOB_TITLE_ALLOWED_RE = /^[A-Za-z0-9\s+#./&()-]+$/;
const JOB_LOCATION_ALLOWED_RE = /^[A-Za-z0-9\s,.\-()/]+$/;
const SKILL_ALLOWED_RE = /^[A-Za-z0-9\s+#./&-]+$/;
const EXPERIENCE_RE = /^(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?(?:\s*(?:years?|yrs?))?$/i;

export function validateJobTitle(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Job Title is required.';
  if (trimmed.length < 2 || trimmed.length > 120) {
    return 'Job Title must be between 2 and 120 characters.';
  }
  if (!HAS_LETTER_RE.test(trimmed)) {
    return 'Job Title cannot be numbers or symbols only.';
  }
  if (!JOB_TITLE_ALLOWED_RE.test(trimmed) || SYMBOL_SPAM_RE.test(trimmed)) {
    return 'Job Title contains invalid or excessive special characters.';
  }
  return '';
}

export function validateClientId(value: string): string {
  if (!value.trim()) return 'Client Name is required.';
  return '';
}

export function validateJobLocation(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return 'Job Location is required.';
  if (trimmed.length < 2 || trimmed.length > 120) {
    return 'Job Location must be between 2 and 120 characters.';
  }
  if (!HAS_LETTER_RE.test(trimmed)) {
    return 'Job Location cannot be numbers or symbols only.';
  }
  if (!JOB_LOCATION_ALLOWED_RE.test(trimmed) || SYMBOL_SPAM_RE.test(trimmed)) {
    return 'Job Location contains invalid or excessive special characters.';
  }
  return '';
}

export function validateExperience(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  const match = trimmed.match(EXPERIENCE_RE);
  if (!match) {
    return 'Enter a valid experience (e.g. 2, 3-5 years, 5-7 years).';
  }
  const min = Number(match[1]);
  const max = match[2] !== undefined ? Number(match[2]) : min;
  if (!Number.isFinite(min) || !Number.isFinite(max) || min < 0 || max > 50 || min > max) {
    return 'Experience range must be between 0 and 50 years.';
  }
  return '';
}

export function normalizeSkills(value: string): string {
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .join(', ');
}

export function validateRequiredSkills(value: string): string {
  const parts = value.split(',').map((s) => s.trim());
  const nonEmpty = parts.filter(Boolean);
  if (nonEmpty.length === 0) {
    return 'Required Skills is required (comma-separated).';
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

export function validateJobNotes(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (trimmed.length > 5000) {
    return 'Job Notes must not exceed 5000 characters.';
  }
  if (CONTROL_CHARS_RE.test(trimmed) || SYMBOL_SPAM_RE.test(trimmed)) {
    return 'Job Notes contain invalid control characters or excessive repeated symbols.';
  }
  return '';
}

export function validateJobForm(values: JobFormValues): JobFieldErrors {
  const errors: JobFieldErrors = {};
  const titleErr = validateJobTitle(values.jobTitle);
  if (titleErr) errors.jobTitle = titleErr;
  const clientErr = validateClientId(values.clientId);
  if (clientErr) errors.clientId = clientErr;
  const locErr = validateJobLocation(values.jobLocation);
  if (locErr) errors.jobLocation = locErr;
  const expErr = validateExperience(values.experience);
  if (expErr) errors.experience = expErr;
  const skillsErr = validateRequiredSkills(values.requiredSkills);
  if (skillsErr) errors.requiredSkills = skillsErr;
  const notesErr = validateJobNotes(values.jobDescriptionText);
  if (notesErr) errors.jobDescriptionText = notesErr;
  return errors;
}
