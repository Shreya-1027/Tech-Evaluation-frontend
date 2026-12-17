/**
 * TE Admin / demo Job Master — realistic Job IDs mapped to roles used in mock candidates.
 * Used by Evaluator Daily Workload Job ID filter and related frontend-only demos.
 */
export type JobMasterRecord = {
  id: string;
  title: string;
  clientId: string;
  clientName: string;
  department: string;
  market: 'Domestic' | 'US' | 'UK';
  location: string;
  employmentType: 'Full-Time' | 'Contract';
  experienceYears: number;
  primarySkills: string[];
  status: 'Open' | 'On Hold' | 'Closed';
};

export const JOB_MASTER: JobMasterRecord[] = [
  {
    id: 'JOB-2026-0142',
    title: 'Senior Django & AWS Platform Engineer',
    clientId: 'CL-01',
    clientName: 'Infosys',
    department: 'Backend Engineering',
    market: 'Domestic',
    location: 'Pune, IN',
    employmentType: 'Full-Time',
    experienceYears: 6,
    primarySkills: ['Python', 'Django', 'AWS'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0188',
    title: 'Staff FastAPI & Distributed Systems Engineer',
    clientId: 'CL-02',
    clientName: 'JPMorgan Chase (JPMC)',
    department: 'Backend Engineering',
    market: 'US',
    location: 'Hyderabad, IN',
    employmentType: 'Full-Time',
    experienceYears: 8,
    primarySkills: ['Python', 'FastAPI', 'Kafka'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0215',
    title: 'Senior Cloud & Kubernetes Engineer',
    clientId: 'CL-03',
    clientName: 'Accenture',
    department: 'Cloud Platform',
    market: 'Domestic',
    location: 'Bengaluru, IN',
    employmentType: 'Full-Time',
    experienceYears: 7,
    primarySkills: ['Kubernetes', 'AWS', 'Terraform'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0240',
    title: 'Senior Python & FastAPI Engineer',
    clientId: 'CL-01',
    clientName: 'Infosys',
    department: 'Backend Engineering',
    market: 'Domestic',
    location: 'Chennai, IN',
    employmentType: 'Full-Time',
    experienceYears: 5,
    primarySkills: ['Python', 'FastAPI', 'PostgreSQL'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0277',
    title: 'Lead React & Node.js Engineer',
    clientId: 'CL-02',
    clientName: 'JPMorgan Chase (JPMC)',
    department: 'Frontend Engineering',
    market: 'US',
    location: 'Mumbai, IN',
    employmentType: 'Full-Time',
    experienceYears: 8,
    primarySkills: ['React', 'Node.js', 'TypeScript'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0310',
    title: 'Principal Cloud & Kubernetes Architect',
    clientId: 'CL-04',
    clientName: 'TCS',
    department: 'Cloud Architecture',
    market: 'Domestic',
    location: 'Bengaluru, IN',
    employmentType: 'Full-Time',
    experienceYears: 10,
    primarySkills: ['Kubernetes', 'AWS', 'Architecture'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0334',
    title: 'Staff Python Backend Engineer',
    clientId: 'CL-03',
    clientName: 'Accenture',
    department: 'Backend Engineering',
    market: 'Domestic',
    location: 'Pune, IN',
    employmentType: 'Full-Time',
    experienceYears: 8,
    primarySkills: ['Python', 'Microservices', 'SQL'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0361',
    title: 'Staff Frontend Engineer',
    clientId: 'CL-05',
    clientName: 'Wipro',
    department: 'Frontend Engineering',
    market: 'Domestic',
    location: 'Hyderabad, IN',
    employmentType: 'Full-Time',
    experienceYears: 7,
    primarySkills: ['React', 'TypeScript', 'CSS'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0398',
    title: 'DevOps Lead',
    clientId: 'CL-04',
    clientName: 'TCS',
    department: 'DevOps',
    market: 'Domestic',
    location: 'Noida, IN',
    employmentType: 'Full-Time',
    experienceYears: 9,
    primarySkills: ['CI/CD', 'Kubernetes', 'AWS'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0422',
    title: 'Senior React Engineer',
    clientId: 'CL-05',
    clientName: 'Wipro',
    department: 'Frontend Engineering',
    market: 'Domestic',
    location: 'Bengaluru, IN',
    employmentType: 'Full-Time',
    experienceYears: 5,
    primarySkills: ['React', 'JavaScript', 'Redux'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0455',
    title: 'Analytics Engineer',
    clientId: 'CL-01',
    clientName: 'Infosys',
    department: 'Data Engineering',
    market: 'Domestic',
    location: 'Pune, IN',
    employmentType: 'Full-Time',
    experienceYears: 4,
    primarySkills: ['SQL', 'dbt', 'Python'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0489',
    title: 'Backend Microservices Lead',
    clientId: 'CL-02',
    clientName: 'JPMorgan Chase (JPMC)',
    department: 'Backend Engineering',
    market: 'US',
    location: 'Hyderabad, IN',
    employmentType: 'Full-Time',
    experienceYears: 9,
    primarySkills: ['Java', 'Spring Boot', 'Kafka'],
    status: 'Open',
  },
  {
    id: 'JOB-2026-0512',
    title: 'Cloud Security Architect',
    clientId: 'CL-03',
    clientName: 'Accenture',
    department: 'Security',
    market: 'Domestic',
    location: 'Bengaluru, IN',
    employmentType: 'Full-Time',
    experienceYears: 10,
    primarySkills: ['AWS', 'Security', 'IAM'],
    status: 'Open',
  },
];

export function findJobById(jobId: string): JobMasterRecord | undefined {
  const needle = jobId.trim().toLowerCase();
  if (!needle) return undefined;
  return JOB_MASTER.find((job) => job.id.toLowerCase() === needle);
}

export function resolveJobIdForRole(appliedPosition: string | null | undefined, explicitJobId?: string | null): string {
  if (explicitJobId && String(explicitJobId).trim()) return String(explicitJobId).trim();
  const title = String(appliedPosition || '').trim().toLowerCase();
  if (!title) return '';
  const match = JOB_MASTER.find((job) => job.title.toLowerCase() === title);
  return match?.id || '';
}

export function jobMatchesFilter(
  filterJobId: string,
  opts: { jobId?: string | null; appliedPosition?: string | null }
): boolean {
  const needle = filterJobId.trim().toLowerCase();
  if (!needle) return true;
  const resolved = resolveJobIdForRole(opts.appliedPosition, opts.jobId).toLowerCase();
  if (resolved && (resolved === needle || resolved.includes(needle))) return true;
  const job = findJobById(filterJobId);
  if (job && String(opts.appliedPosition || '').trim().toLowerCase() === job.title.toLowerCase()) return true;
  return false;
}
