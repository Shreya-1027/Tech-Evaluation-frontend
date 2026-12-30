import { normalizeIndianMobileNumber } from './candidateValidation';

export interface ExtractedResumeDetails {
  name: string;
  appliedPosition: string;
  email: string;
  phone: string;
  phoneAmbiguous: boolean;
  location: string;
  experienceYears: number | null;
  currentCompany: string;
  primarySkills: string[];
  secondarySkills: string[];
  suggestedTimezone: string;
  text: string;
}

const timezoneOptions = [
  'UTC',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'Australia/Sydney',
  'Pacific/Auckland',
];

export const CANDIDATE_TIMEZONES = timezoneOptions;

const skillStopWords = new Set([
  'and', 'or', 'the', 'with', 'for', 'of', 'to', 'in', 'on', 'at', 'a', 'an',
  'strong', 'good', 'excellent', 'knowledge', 'experience', 'working', 'work',
  'years', 'year', 'projects', 'project', 'development', 'developer', 'engineer',
  'software', 'solution', 'solutions', 'technical', 'professional', 'summary',
  'skills', 'tools', 'technologies', 'technology', 'framework', 'frameworks',
  'programming', 'languages', 'language', 'database', 'databases', 'cloud',
]);

function normalizeText(text: string): string {
  return text
    .replace(/\u00a0/g, ' ')
    .replace(/[|•●▪◦]+/g, ',')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeSkill(value: string): string {
  const cleaned = value
    .replace(/^[\s\-*:,]+|[\s\-*:,]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const map: Record<string, string> = {
    javascript: 'JavaScript',
    typescript: 'TypeScript',
    python: 'Python',
    java: 'Java',
    react: 'React',
    reactjs: 'React',
    angular: 'Angular',
    nodejs: 'Node.js',
    'node js': 'Node.js',
    fastapi: 'FastAPI',
    django: 'Django',
    sql: 'SQL',
    postgresql: 'PostgreSQL',
    postgres: 'PostgreSQL',
    mongodb: 'MongoDB',
    aws: 'AWS',
    docker: 'Docker',
    kubernetes: 'Kubernetes',
    powerbi: 'Power BI',
    'power bi': 'Power BI',
    tensorflow: 'TensorFlow',
    pytorch: 'PyTorch',
  };
  const key = cleaned.toLowerCase();
  return map[key] || (cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : '');
}

function splitSkillText(text: string): string[] {
  const parts = text
    .split(/[,;|/•·\n]+|\s{2,}|\b(?:and|&)\b/i)
    .map((part) => part.replace(/^[^A-Za-z0-9+#.]+|[^A-Za-z0-9+#.]+$/g, '').trim())
    .filter(Boolean);
  const normalized: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const candidates = part.match(/[A-Z][A-Za-z0-9+#.]*(?:[ /.-][A-Za-z0-9+#.]+){0,3}/g) || [part];
    for (const candidate of candidates) {
      const skill = normalizeSkill(candidate);
      const key = skill.toLowerCase();
      if (
        skill.length < 2 ||
        skillStopWords.has(key) ||
        /^(male|female|address|phone|email|linkedin|github|summary|objective|experience|education|certification|reference)/i.test(skill)
      ) continue;
      if (!seen.has(key)) {
        seen.add(key);
        normalized.push(skill);
      }
    }
  }
  return normalized;
}

function inferName(lines: string[], email: string, phone: string): string {
  const emailPrefix = email.split('@')[0]?.replace(/[._-]+/g, ' ').trim() || '';
  const blacklisted = /^(resume|curriculum|vitae|cv|profile|summary|objective|experience|education|skills|technical|professional|address|phone|email|linkedin|github)/i;
  const excluded = new Set(emailPrefix.toLowerCase().split(/\s+/).filter(Boolean));

  for (const line of lines.slice(0, 12)) {
    const cleaned = line
      .replace(/^(name|candidate|full name)\s*[:\-]\s*/i, '')
      .replace(/\b(?:phone|email|mobile|linkedin|github)\b.*$/i, '')
      .replace(/[^A-Za-z\s.'’-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned || cleaned.length < 3 || cleaned.length > 60 || blacklisted.test(cleaned)) continue;
    if (/\b\d{4,}\b/.test(cleaned)) continue;
    const words = cleaned.split(/\s+/);
    if (words.length < 2 || words.length > 5) continue;
    if (words.every((word) => excluded.has(word.toLowerCase()))) continue;
    return words.map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()).join(' ');
  }
  return '';
}

function safeText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    for (const key of ['text', 'name', 'value', 'label', 'city', 'location']) {
      if (typeof record[key] === 'string') return record[key].trim();
    }
  }
  return '';
}

function inferLocation(text: unknown): string {
  const normalized = safeText(text);
  const locationMatch = normalized.match(/(?:current\s*location|location|address|based\s+in)\s*[:\-]\s*([A-Za-z][A-Za-z .,'’-]{2,80})/i);
  if (locationMatch) return locationMatch[1].split(/\n|[|•]/)[0].trim();

  const cityMatch = normalized.match(/\b(Bangalore|Bengaluru|Mumbai|Pune|Hyderabad|Chennai|Delhi|Noida|Gurgaon|Gurugram|London|Manchester|Birmingham|New York|San Francisco|Los Angeles|Chicago|Seattle|Dubai|Abu Dhabi|Toronto|Sydney|Melbourne)\b/i);
  return cityMatch?.[1] || '';
}

function extractIndianPhone(text: string): { phone: string; phoneAmbiguous: boolean } {
  const lines = text.split('\n');
  const candidates = new Map<string, number>();
  const phonePattern = /(?<!\d)(?:\+?91[ \t().-]*)?(?:0[ \t().-]*)?[6-9](?:[ \t().-]*\d){9}(?!\d)/g;
  const phoneLabel = /\b(?:phone|mobile|telephone|tel|contact(?:\s+(?:number|no\.?))?|whatsapp)\b/i;

  lines.forEach((line, index) => {
    for (const match of line.matchAll(phonePattern)) {
      const rawPhone = match[0];
      const phone = normalizeIndianMobileNumber(rawPhone);
      if (!phone) continue;

      const before = line.slice(0, match.index || 0);
      if (/\+\s*\d{1,3}[ \t().-]*$/.test(before) && !/\+?91[ \t().-]*$/.test(before)) continue;
      if (/\b(?:pin(?:\s*code)?|postal\s*code|zip(?:\s*code)?|date|dob|experience|years?|(?:employee|candidate|job|reference|application|account)\s*(?:id|no\.?|number)|id)\s*[:#-]?\s*$/i.test(before)) {
        continue;
      }

      const hasLineContext = phoneLabel.test(line);
      const hasNearbyContext = phoneLabel.test(lines[index - 1] || '') || phoneLabel.test(lines[index + 1] || '');
      const compact = rawPhone.replace(/[\s().-]+/g, '');
      const hasInternationalPrefix = /^\+91/.test(compact);
      const confidence = hasLineContext ? 3
        : hasNearbyContext ? 2
          : hasInternationalPrefix ? 1
            : 0;
      if (confidence > 0) {
        candidates.set(phone, Math.max(candidates.get(phone) || 0, confidence));
      }
    }
  });

  if (candidates.size === 0) return { phone: '', phoneAmbiguous: false };
  const strongestConfidence = Math.max(...candidates.values());
  const strongestCandidates = [...candidates.entries()]
    .filter(([, confidence]) => confidence === strongestConfidence)
    .map(([phone]) => phone);
  if (strongestCandidates.length !== 1) return { phone: '', phoneAmbiguous: true };
  return { phone: strongestCandidates[0], phoneAmbiguous: false };
}

function inferTimezone(location: unknown, text: unknown): string {
  const locationText = safeText(location);
  const textValue = safeText(text);
  const value = `${locationText} ${textValue}`.toLowerCase();
  if (/india|bengaluru|bangalore|mumbai|pune|hyderabad|chennai|delhi|noida|gurgaon/i.test(value)) return 'Asia/Kolkata';
  if (/dubai|abu dhabi|united arab emirates|\buae\b/i.test(value)) return 'Asia/Dubai';
  if (/london|united kingdom|\buk\b|england|manchester|birmingham/i.test(value)) return 'Europe/London';
  if (/los angeles|california|san francisco|seattle/i.test(value)) return 'America/Los_Angeles';
  if (/new york|new jersey|boston|chicago|toronto|washington/i.test(value)) {
    return /chicago|toronto/i.test(value) ? 'America/Chicago' : 'America/New_York';
  }
  if (/sydney|melbourne|australia/i.test(value)) return 'Australia/Sydney';
  return '';
}

function extractSection(text: string, headings: string[]): string {
  const escaped = headings.map((heading) => heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const regex = new RegExp(`(?:^|\\n)\\s*(?:${escaped})\\s*:?[\\t ]*(\\n?[\\s\\S]*?)(?=\\n\\s*[A-Z][A-Za-z &()/]{2,35}\\s*:?\\s*$|$)`, 'gi');
  const matches = [...text.matchAll(regex)].map((match) => match[1] || '').filter(Boolean);
  return matches.join('\n');
}

export function extractResumeDetails(text: string): ExtractedResumeDetails {
  const normalized = normalizeText(text);
  const emailMatch = normalized.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
  const email = emailMatch?.[0] || '';
  const { phone, phoneAmbiguous } = extractIndianPhone(normalized);

  const experienceMatch = normalized.match(/(?:total\s*)?(?:experience|exp\.?)\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:years?|yrs?)?/i)
    || normalized.match(/(\d+(?:\.\d+)?)\s*(?:\+)?\s*(?:years?|yrs?)\s*(?:of\s*)?(?:total\s*)?experience/i);
  const experienceYears = experienceMatch ? Number(experienceMatch[1]) : null;

  let location = '';
  try {
    location = inferLocation(normalized);
  } catch {
    location = '';
  }
  const lines = normalized.split(/\n/).map((line) => line.trim()).filter(Boolean);
  const name = inferName(lines, email, phone);

  const companyMatch = normalized.match(/(?:current\s*(?:company|employer)|company)\s*[:\-]\s*([A-Za-z0-9][A-Za-z0-9 &.,'-]{2,60})/i);
  const currentCompany = companyMatch?.[1]?.split(/\n|[|•]/)[0].trim() || '';

  const technicalSection = extractSection(normalized, [
    'technical skills', 'core skills', 'skills', 'technologies', 'programming languages',
    'tools and frameworks', 'technical expertise', 'professional summary', 'project experience',
  ]);
  const primary = splitSkillText(technicalSection);
  const summary = primary.slice(0, Math.ceil(primary.length * 0.6));
  const secondary = primary.slice(summary.length);
  const titleMatch = normalized.match(/(?:current\s*role|job\s*title|target\s*role|role|position)\s*[:\-]\s*([A-Za-z][A-Za-z0-9 .,&/-]{2,100})/i);
  const appliedPosition = titleMatch?.[1]?.split(/\n|[|•]/)[0].trim() || '';

  let suggestedTimezone = '';
  try {
    suggestedTimezone = inferTimezone(location, normalized);
  } catch {
    suggestedTimezone = '';
  }

  return {
    name,
    appliedPosition,
    email,
    phone,
    phoneAmbiguous,
    location,
    experienceYears,
    currentCompany,
    primarySkills: summary,
    secondarySkills: secondary,
    suggestedTimezone,
    text: normalized,
  };
}
