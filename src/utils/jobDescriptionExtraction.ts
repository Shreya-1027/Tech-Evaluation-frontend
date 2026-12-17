export type JobShiftType = 'General' | 'Day' | 'Night' | 'Rotational' | 'Flexible' | 'Other';
export type WorkArrangement = '' | 'On-site' | 'Remote' | 'Hybrid';

export function normalizeWorkArrangement(value: unknown): WorkArrangement {
  const text = String(value || '').trim().toLowerCase();
  if (!text) return '';
  if (/hybrid/.test(text)) return 'Hybrid';
  if (/remote|work\s*from\s*home|wfh|fully\s*remote/.test(text)) return 'Remote';
  if (/on[\s-]?site|work\s*(?:from|at)\s*office|office[\s-]?based|on[\s-]?premises|onsite|in[\s-]?office/.test(text)) return 'On-site';
  return '';
}

export interface ExtractedJobDetails {
  jobTitle: string;
  clientName: string;
  jobLocation: string;
  workingLocationType: WorkArrangement;
  officeLocationName: string;
  jobShift: JobShiftType | '';
  shiftStartTime: string;
  shiftEndTime: string;
  timeZone: string;
  workingDays: string;
  weeklyOff: string;
  experience: string;
  employmentType: string;
  vacancies: number | null;
  requiredSkills: string;
  text: string;
}

function normalizeTime(value: string): string {
  const match = value.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return '';
  let hour = Number(match[1]);
  const minute = Number(match[2] || '0');
  const meridiem = match[3]?.toUpperCase();
  if (meridiem) {
    if (hour === 12) hour = meridiem === 'AM' ? 0 : 12;
    else if (meridiem === 'PM') hour += 12;
  }
  if (hour > 23 || minute > 59) return '';
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function extractJobDetails(text: string): ExtractedJobDetails {
  const compact = text.replace(/\r/g, ' ').replace(/\n+/g, ' ').replace(/\s+/g, ' ').trim();
  const lower = compact.toLowerCase();

  let jobShift: JobShiftType | '' = '';
  if (/night\s*shift|overnight|graveyard/i.test(compact)) jobShift = 'Night';
  else if (/rotational\s*shift|rotating\s*shift/i.test(compact)) jobShift = 'Rotational';
  else if (/flexible\s*shift|flexi\s*timings/i.test(compact)) jobShift = 'Flexible';
  else if (/day\s*shift/i.test(compact)) jobShift = 'Day';
  else if (/general\s*shift/i.test(compact)) jobShift = 'General';

  const timeRange = compact.match(/(?:\b(?:shift|timings?|working\s*hours?)\b\s*[:\-]?\s*)?(\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?)[\s]*(?:to|\-|–|—)[\s]*(\d{1,2}(?::\d{2})?\s*(?:AM|PM|am|pm)?)/i);
  let shiftStartTime = '';
  let shiftEndTime = '';
  if (timeRange) {
    shiftStartTime = normalizeTime(timeRange[1]);
    shiftEndTime = normalizeTime(timeRange[2]);
  }

  let timeZone = '';
  const iana = compact.match(/\b(?:Asia\/[A-Za-z_+-]+|America\/[A-Za-z_+-]+|Europe\/[A-Za-z_+-]+|Australia\/[A-Za-z_+-]+|Pacific\/[A-Za-z_+-]+|UTC|GMT)\b/i);
  if (iana) timeZone = iana[0].toUpperCase() === 'UTC' ? 'UTC' : iana[0];
  else {
    const timezoneMatch = compact.match(/(?:time\s*zone|timezone)\s*[:\-]\s*(UTC(?:[+-]\d{1,2}(?::\d{2})?)?|GMT(?:[+-]\d{1,2}(?::\d{2})?)?|IST|EST|PST|CST|[A-Z]{3,5})/i);
    if (timezoneMatch) timeZone = timezoneMatch[1].trim();
  }

  let workingDays = '';
  const daysMatch = compact.match(/(?:working\s*days?|work\s*week)\s*[:\-]?\s*([^.;,\n]{3,80})/i);
  if (daysMatch) workingDays = daysMatch[1].trim();

  let weeklyOff = '';
  const offMatch = compact.match(/(?:weekly\s*off|week\s*off|off\s*day|weekly\s*holiday)\s*[:\-]?\s*([^.;,\n]{2,60})/i);
  if (offMatch) weeklyOff = offMatch[1].trim();

  let jobLocation = '';
  const locationMatch = compact.match(/(?:job\s*location|location|work\s*location|base\s*location)\s*[:\-]\s*([^.;,\n]{2,100})/i);
  if (locationMatch) jobLocation = locationMatch[1].trim();

  const workingLocationType = normalizeWorkArrangement(
    /hybrid\s*(?:working|work\s*model|work)|hybrid/i.test(compact) ? 'Hybrid'
      : /fully\s*remote|work\s*from\s*home|\bwfh\b|remote/i.test(compact) ? 'Remote'
        : /work\s*(?:from|at)\s*office|office[\s-]?based|on[\s-]?premises|on[\s-]?site|in[\s-]?office/i.test(compact) ? 'On-site'
          : ''
  );

  let officeLocationName = '';
  const officeMatch = compact.match(/(?:office\s*(?:location|address|name)?|workplace|work\s*location)\s*[:\-]\s*([^.;,\n]{2,100})/i);
  if (officeMatch) officeLocationName = officeMatch[1].trim();

  let experience = '';
  const experienceMatch = compact.match(/(?:experience|required\s*experience)\s*[:\-]?\s*(\d+(?:\.\d+)?(?:\s*[-–]\s*\d+(?:\.\d+)?)?\s*(?:\+)?\s*(?:years?|yrs?))/i);
  if (experienceMatch) experience = experienceMatch[1].trim();

  let employmentType = '';
  const employmentMatch = compact.match(/(?:employment\s*type|job\s*type)\s*[:\-]\s*(full[- ]?time|part[- ]?time|contract|internship|freelance)/i);
  if (employmentMatch) {
    const raw = employmentMatch[1].toLowerCase();
    if (raw.includes('full')) employmentType = 'Full-Time';
    else if (raw.includes('part')) employmentType = 'Part-Time';
    else if (raw.includes('contract')) employmentType = 'Contract';
    else if (raw.includes('intern')) employmentType = 'Internship';
  }

  let vacancies: number | null = null;
  const vacancyMatch = compact.match(/(?:vacancies|openings?|positions?\s*available)\s*[:\-]?\s*(\d+)/i);
  if (vacancyMatch) vacancies = Number(vacancyMatch[1]);

  let requiredSkills = '';
  const skillsMatch = compact.match(/(?:required\s*skills?|skills?\s*required|technical\s*skills?)\s*[:\-]\s*([^.;,\n]{2,180})/i);
  if (skillsMatch) requiredSkills = skillsMatch[1].trim();

  let jobTitle = '';
  const titleMatch = compact.match(/(?:job\s*title|position|role)\s*[:\-]\s*([^.;,\n]{2,100})/i);
  if (titleMatch) jobTitle = titleMatch[1].trim();
  if (!jobTitle) {
    const firstLine = text.split(/\r?\n/).map((line) => line.trim()).find((line) => line.length >= 3 && line.length <= 100);
    if (firstLine && !/^(job description|jd|client|company|location|role|position)\b/i.test(firstLine)) jobTitle = firstLine.replace(/\s{2,}/g, ' ').trim();
  }

  let clientName = '';
  const clientMatch = compact.match(/(?:client\s*name|client|company\s*name|company|organization)\s*[:\-]\s*([^.;,\n]{2,100})/i);
  if (clientMatch) clientName = clientMatch[1].trim();

  return {
    jobTitle,
    clientName,
    jobLocation,
    workingLocationType,
    officeLocationName,
    jobShift: jobShift as JobShiftType,
    shiftStartTime,
    shiftEndTime,
    timeZone,
    workingDays,
    weeklyOff,
    experience,
    employmentType,
    vacancies,
    requiredSkills,
    text: compact,
  };
}
