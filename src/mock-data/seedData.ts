import {
  AppNotification,
  AuditLogEntry,
  BillingRecord,
  Candidate,
  ClientOrg,
  Department,
  EvaluationRecord,
  EvaluationRoundMaster,
  EvaluationStatus,
  Evaluator,
  EvaluatorAvailabilitySlot,
  FeedbackRecord,
  MarketType,
  ReportRecord,
  SkillMasterItem,
  SystemWorkflowConfig,
  UserRole,
} from '../types';

export const SEED_DEPARTMENTS: Department[] = [
  {
    id: 'DEPT-01',
    name: 'Backend Engineering',
    code: 'BE',
    headName: 'Vikram Deshmukh',
    teams: ['Core APIs', 'Distributed Systems', 'Payments Engine'],
    activeEvaluations: 11,
  },
  {
    id: 'DEPT-02',
    name: 'Cloud Infrastructure',
    code: 'CLD',
    headName: 'Hannah Gallagher',
    teams: ['Kubernetes & SRE', 'Platform Security', 'DevOps Automation'],
    activeEvaluations: 8,
  },
  {
    id: 'DEPT-03',
    name: 'Frontend & Design Systems',
    code: 'FE',
    headName: 'Claire Sterling',
    teams: ['Enterprise Web', 'Design System', 'Mobile Web'],
    activeEvaluations: 6,
  },
  {
    id: 'DEPT-04',
    name: 'Data & Analytics',
    code: 'DAT',
    headName: 'Rohan Kulkarni',
    teams: ['Data Warehousing', 'Streaming Pipelines', 'BI Engineering'],
    activeEvaluations: 5,
  },
  {
    id: 'DEPT-05',
    name: 'Quality & Security',
    code: 'QA',
    headName: 'Oliver Bennett',
    teams: ['Test Automation', 'AppSec', 'Performance Testing'],
    activeEvaluations: 4,
  },
];

export const SEED_CLIENTS: ClientOrg[] = [
  { id: 'CL-01', name: 'Veridian Financial', market: 'US', industry: 'FinTech', accountManager: 'Rachel Brooks', activeRoles: 9 },
  { id: 'CL-02', name: 'Oakridge Health', market: 'US', industry: 'HealthTech', accountManager: 'David Wallace', activeRoles: 6 },
  { id: 'CL-03', name: 'Northbridge Retail', market: 'UK', industry: 'Commerce', accountManager: 'Emily Chambers', activeRoles: 7 },
  { id: 'CL-04', name: 'Harbormark Media', market: 'UK', industry: 'Media Tech', accountManager: 'Emily Chambers', activeRoles: 4 },
  { id: 'CL-05', name: 'Solis Energy Grid', market: 'Domestic', industry: 'CleanTech', accountManager: 'Ananya Sharma', activeRoles: 8 },
  { id: 'CL-06', name: 'Crestline Logistics', market: 'Domestic', industry: 'Supply Chain', accountManager: 'Karthik Rao', activeRoles: 5 },
];

export const SEED_EVALUATORS: Evaluator[] = [
  {
    id: 'EV-01',
    userId: 'USR-04',
    name: 'Siddharth Verma',
    email: 'siddharth.verma@sylvaeval.com',
    phone: '+91 99001 77210',
    department: 'Backend Engineering',
    team: 'Distributed Systems',
    market: 'Domestic',
    timezone: 'Asia/Kolkata',
    skills: ['Java', 'Spring Boot', 'Kafka', 'PostgreSQL', 'Microservices', 'System Design'],
    experienceYears: 11,
    maxWeeklyLoad: 8,
    currentLoad: 4,
    ratePerEvaluation: 3500,
    currency: 'INR',
    employmentType: 'Freelance',
    workMode: 'Remote',
    payrollType: 'Per Evaluation',
    clientRates: { 'Crestline Logistics': 3500, 'Solis Energy Grid': 3700 },
    rating: 4.9,
    completedCount: 64,
    availableToday: true,
    bio: 'Principal backend architect specializing in high-throughput distributed payment platforms and event-driven systems.',
    timesheetAccess: 'write',
    timesheetAccessUpdatedBy: 'Meera Nair',
    timesheetAccessUpdatedAt: '2026-12-08T10:00:00Z',
  },
  {
    id: 'EV-02',
    userId: 'USR-EV02',
    name: 'Priya Subramanian',
    email: 'priya.subramanian@sylvaeval.com',
    phone: '+91 98451 60921',
    department: 'Frontend & Design Systems',
    team: 'Enterprise Web',
    market: 'Domestic',
    timezone: 'Asia/Kolkata',
    skills: ['React', 'TypeScript', 'Next.js', 'Design Systems', 'GraphQL', 'Accessibility'],
    experienceYears: 9,
    maxWeeklyLoad: 7,
    currentLoad: 3,
    ratePerEvaluation: 3200,
    currency: 'INR',
    employmentType: 'Full-Time',
    workMode: 'In-office',
    payrollType: 'Monthly Fixed',
    monthlySalary: 145000,
    rating: 4.8,
    completedCount: 52,
    availableToday: true,
    bio: 'Staff frontend engineer focused on enterprise design systems, state management, and web performance.',
    timesheetAccess: 'read',
    timesheetAccessUpdatedBy: 'Meera Nair',
    timesheetAccessUpdatedAt: '2026-12-08T10:05:00Z',
  },
  {
    id: 'EV-03',
    userId: 'USR-EV03',
    name: 'Marcus Vance',
    email: 'marcus.vance@sylvaeval.com',
    phone: '+1 415 555 0192',
    department: 'Cloud Infrastructure',
    team: 'Kubernetes & SRE',
    market: 'US',
    timezone: 'America/Los_Angeles',
    skills: ['Kubernetes', 'Terraform', 'AWS', 'Go', 'Prometheus', 'CI/CD'],
    experienceYears: 13,
    maxWeeklyLoad: 6,
    currentLoad: 4,
    ratePerEvaluation: 135,
    currency: 'USD',
    employmentType: 'Freelance',
    workMode: 'Remote',
    payrollType: 'Per Evaluation',
    clientRates: { 'Veridian Financial': 145, 'Oakridge Health': 135 },
    rating: 4.9,
    completedCount: 47,
    availableToday: true,
    bio: 'Former staff SRE leading multi-region Kubernetes control planes and zero-downtime deployment architectures.',
    timesheetAccess: 'write',
    timesheetAccessUpdatedBy: 'Meera Nair',
    timesheetAccessUpdatedAt: '2026-12-08T10:10:00Z',
  },
  {
    id: 'EV-04',
    userId: 'USR-EV04',
    name: 'Elena Rostova',
    email: 'elena.rostova@sylvaeval.com',
    phone: '+1 212 555 0134',
    department: 'Backend Engineering',
    team: 'Core APIs',
    market: 'US',
    timezone: 'America/New_York',
    skills: ['Python', 'FastAPI', 'PostgreSQL', 'Redis', 'Docker', 'System Design'],
    experienceYears: 10,
    maxWeeklyLoad: 6,
    currentLoad: 2,
    ratePerEvaluation: 125,
    currency: 'USD',
    employmentType: 'Full-Time',
    workMode: 'Hybrid',
    payrollType: 'Monthly Fixed',
    monthlySalary: 12500,
    rating: 4.7,
    completedCount: 39,
    availableToday: true,
    bio: 'Senior principal engineer experienced in Python API platforms, relational modeling, and financial compliance.',
    timesheetAccess: 'read',
    timesheetAccessUpdatedBy: 'Meera Nair',
    timesheetAccessUpdatedAt: '2026-12-08T10:15:00Z',
  },
  {
    id: 'EV-05',
    userId: 'USR-EV05',
    name: 'Alistair Finch',
    email: 'alistair.finch@sylvaeval.com',
    phone: '+44 20 7946 0334',
    department: 'Quality & Security',
    team: 'AppSec',
    market: 'UK',
    timezone: 'Europe/London',
    skills: ['OWASP', 'Penetration Testing', 'IAM', 'OAuth 2.0', 'Cloud Security', 'Python'],
    experienceYears: 12,
    maxWeeklyLoad: 5,
    currentLoad: 3,
    ratePerEvaluation: 110,
    currency: 'GBP',
    employmentType: 'Freelance',
    workMode: 'Remote',
    payrollType: 'Per Evaluation',
    rating: 4.9,
    completedCount: 41,
    availableToday: false,
    bio: 'Application security lead with deep expertise in UK financial regulation, threat modeling, and zero-trust IAM.',
    timesheetAccess: 'write',
    timesheetAccessUpdatedBy: 'Arjun Menon',
    timesheetAccessUpdatedAt: '2026-12-08T10:20:00Z',
  },
  {
    id: 'EV-06',
    userId: 'USR-EV06',
    name: 'Nikhil Chatterjee',
    email: 'nikhil.chatterjee@sylvaeval.com',
    phone: '+91 98112 99034',
    department: 'Data & Analytics',
    team: 'Streaming Pipelines',
    market: 'Domestic',
    timezone: 'Asia/Kolkata',
    skills: ['Apache Spark', 'Kafka', 'Snowflake', 'Python', 'dbt', 'SQL'],
    experienceYears: 8,
    maxWeeklyLoad: 7,
    currentLoad: 5,
    ratePerEvaluation: 3400,
    currency: 'INR',
    employmentType: 'Freelance',
    workMode: 'Remote',
    payrollType: 'Per Evaluation',
    rating: 4.6,
    completedCount: 38,
    availableToday: true,
    bio: 'Lead data engineer designing real-time streaming pipelines and lakehouse architectures.',
    timesheetAccess: 'read',
    timesheetAccessUpdatedBy: 'Meera Nair',
    timesheetAccessUpdatedAt: '2026-12-08T10:25:00Z',
  },
  {
    id: 'EV-07',
    userId: 'USR-EV07',
    name: 'Chloe Mercer',
    email: 'chloe.mercer@sylvaeval.com',
    phone: '+44 20 7946 0945',
    department: 'Frontend & Design Systems',
    team: 'Design System',
    market: 'UK',
    timezone: 'Europe/London',
    skills: ['TypeScript', 'React', 'CSS Architecture', 'Playwright', 'Storybook', 'Web Performance'],
    experienceYears: 8,
    maxWeeklyLoad: 6,
    currentLoad: 2,
    ratePerEvaluation: 95,
    currency: 'GBP',
    employmentType: 'Full-Time',
    workMode: 'In-office',
    payrollType: 'Monthly Fixed',
    monthlySalary: 6800,
    rating: 4.8,
    completedCount: 31,
    availableToday: true,
    bio: 'Design engineering lead focused on accessible retail commerce interfaces and automated visual testing.',
    timesheetAccess: 'write',
    timesheetAccessUpdatedBy: 'Arjun Menon',
    timesheetAccessUpdatedAt: '2026-12-08T10:30:00Z',
  },
  {
    id: 'EV-08',
    userId: 'USR-EV08',
    name: 'Daniel Park',
    email: 'daniel.park@sylvaeval.com',
    phone: '+1 312 555 0171',
    department: 'Data & Analytics',
    team: 'Data Warehousing',
    market: 'US',
    timezone: 'America/Chicago',
    skills: ['BigQuery', 'Snowflake', 'Airflow', 'Python', 'Data Modeling', 'SQL'],
    experienceYears: 9,
    maxWeeklyLoad: 6,
    currentLoad: 3,
    ratePerEvaluation: 120,
    currency: 'USD',
    rating: 4.7,
    completedCount: 29,
    availableToday: false,
    bio: 'Healthcare data architect focused on HIPAA-compliant data warehouses and clinical analytics.',
    timesheetAccess: 'read',
    timesheetAccessUpdatedBy: 'Meera Nair',
    timesheetAccessUpdatedAt: '2026-12-08T10:35:00Z',
  },
  {
    id: 'EV-09',
    userId: 'USR-EV09',
    name: 'Kavita Iyer',
    email: 'kavita.iyer@sylvaeval.com',
    phone: '+91 98220 55412',
    department: 'Cloud Infrastructure',
    team: 'DevOps Automation',
    market: 'Domestic',
    timezone: 'Asia/Kolkata',
    skills: ['AWS', 'Terraform', 'GitHub Actions', 'Linux', 'Docker', 'Ansible'],
    experienceYears: 10,
    maxWeeklyLoad: 8,
    currentLoad: 4,
    ratePerEvaluation: 3300,
    currency: 'INR',
    rating: 4.8,
    completedCount: 55,
    availableToday: true,
    bio: 'Cloud infrastructure consultant specializing in IaC governance and automated deployment pipelines.',
    timesheetAccess: 'write',
    timesheetAccessUpdatedBy: 'Meera Nair',
    timesheetAccessUpdatedAt: '2026-12-08T10:40:00Z',
  },
  {
    id: 'EV-10',
    userId: 'USR-EV10',
    name: 'Gareth Pritchard',
    email: 'gareth.pritchard@sylvaeval.com',
    phone: '+44 20 7946 0719',
    department: 'Backend Engineering',
    team: 'Payments Engine',
    market: 'UK',
    timezone: 'Europe/London',
    skills: ['Go', 'Node.js', 'PostgreSQL', 'gRPC', 'Redis', 'Microservices'],
    experienceYears: 11,
    maxWeeklyLoad: 6,
    currentLoad: 3,
    ratePerEvaluation: 105,
    currency: 'GBP',
    rating: 4.9,
    completedCount: 44,
    availableToday: true,
    bio: 'Staff backend specialist building low-latency ledger microservices and Open Banking integrations.',
    timesheetAccess: 'read',
    timesheetAccessUpdatedBy: 'Arjun Menon',
    timesheetAccessUpdatedAt: '2026-12-08T10:45:00Z',
  },
];

// Generate 30 realistic fictional candidates
const CANDIDATE_SPECS: {
  name: string;
  position: string;
  dept: string;
  team: string;
  client: string;
  clientId: string;
  market: MarketType;
  recruiterId: string;
  recruiterName: string;
  skills: string[];
  exp: number;
  status: EvaluationStatus;
  location: string;
  company: string;
}[] = [
  { name: 'Aarav Kulkarni', position: 'Senior Backend Engineer', dept: 'Backend Engineering', team: 'Distributed Systems', client: 'Solis Energy Grid', clientId: 'CL-05', market: 'Domestic', recruiterId: 'USR-02', recruiterName: 'Ananya Sharma', skills: ['Java', 'Spring Boot', 'Kafka', 'PostgreSQL'], exp: 7, status: 'Scheduled', location: 'Bengaluru, IN', company: 'GridPulse Labs' },
  { name: 'Neha Deshpande', position: 'Staff Frontend Engineer', dept: 'Frontend & Design Systems', team: 'Enterprise Web', client: 'Veridian Financial', clientId: 'CL-01', market: 'US', recruiterId: 'USR-02', recruiterName: 'Ananya Sharma', skills: ['React', 'TypeScript', 'Design Systems', 'GraphQL'], exp: 8, status: 'Feedback Submitted', location: 'Pune, IN', company: 'FinStack Technologies' },
  { name: 'Liam Henderson', position: 'Principal SRE', dept: 'Cloud Infrastructure', team: 'Kubernetes & SRE', client: 'Veridian Financial', clientId: 'CL-01', market: 'US', recruiterId: 'USR-06', recruiterName: 'Rachel Brooks', skills: ['Kubernetes', 'Terraform', 'AWS', 'Go'], exp: 10, status: 'Under Review', location: 'Austin, US', company: 'ClearBridge Cloud' },
  { name: 'Sophia Alvarez', position: 'Lead Python Engineer', dept: 'Backend Engineering', team: 'Core APIs', client: 'Oakridge Health', clientId: 'CL-02', market: 'US', recruiterId: 'USR-06', recruiterName: 'Rachel Brooks', skills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker'], exp: 8, status: 'Evaluation Requested', location: 'Boston, US', company: 'MedCore Systems' },
  { name: 'Freya Kensington', position: 'Senior UI Architect', dept: 'Frontend & Design Systems', team: 'Design System', client: 'Northbridge Retail', clientId: 'CL-03', market: 'UK', recruiterId: 'USR-07', recruiterName: 'Emily Chambers', skills: ['TypeScript', 'React', 'Storybook', 'Playwright'], exp: 7, status: 'Approved', location: 'London, UK', company: 'Thames Digital' },
  { name: 'Rohan Malhotra', position: 'Data Platform Lead', dept: 'Data & Analytics', team: 'Streaming Pipelines', client: 'Crestline Logistics', clientId: 'CL-06', market: 'Domestic', recruiterId: 'USR-08', recruiterName: 'Karthik Rao', skills: ['Apache Spark', 'Kafka', 'Snowflake', 'Python'], exp: 9, status: 'Report Generated', location: 'Hyderabad, IN', company: 'RouteIQ' },
  { name: 'Ethan Morales', position: 'Cloud Security Architect', dept: 'Quality & Security', team: 'AppSec', client: 'Oakridge Health', clientId: 'CL-02', market: 'US', recruiterId: 'USR-09', recruiterName: 'David Wallace', skills: ['Cloud Security', 'IAM', 'OWASP', 'Python'], exp: 11, status: 'Pending Assignment', location: 'Chicago, US', company: 'Vanguard Care' },
  { name: 'Ishita Sengupta', position: 'DevOps Lead', dept: 'Cloud Infrastructure', team: 'DevOps Automation', client: 'Solis Energy Grid', clientId: 'CL-05', market: 'Domestic', recruiterId: 'USR-08', recruiterName: 'Karthik Rao', skills: ['AWS', 'Terraform', 'GitHub Actions', 'Ansible'], exp: 7, status: 'Awaiting Feedback', location: 'Mumbai, IN', company: 'VoltGrid India' },
  { name: 'Callum MacLeod', position: 'Senior Go Developer', dept: 'Backend Engineering', team: 'Payments Engine', client: 'Northbridge Retail', clientId: 'CL-03', market: 'UK', recruiterId: 'USR-07', recruiterName: 'Emily Chambers', skills: ['Go', 'PostgreSQL', 'gRPC', 'Redis'], exp: 6, status: 'Pending Assignment', location: 'Edinburgh, UK', company: 'Clyde Commerce' },
  { name: 'Maya Srinivasan', position: 'Senior React Engineer', dept: 'Frontend & Design Systems', team: 'Enterprise Web', client: 'Solis Energy Grid', clientId: 'CL-05', market: 'Domestic', recruiterId: 'USR-02', recruiterName: 'Ananya Sharma', skills: ['React', 'TypeScript', 'Next.js', 'Accessibility'], exp: 6, status: 'Assigned', location: 'Chennai, IN', company: 'Solaris Soft' },
  { name: 'Noah Whitaker', position: 'Senior Data Engineer', dept: 'Data & Analytics', team: 'Data Warehousing', client: 'Veridian Financial', clientId: 'CL-01', market: 'US', recruiterId: 'USR-06', recruiterName: 'Rachel Brooks', skills: ['Snowflake', 'Airflow', 'Python', 'SQL'], exp: 7, status: 'Scheduled', location: 'New York, US', company: 'Metro Ledger' },
  { name: 'Zara Khan', position: 'AppSec Specialist', dept: 'Quality & Security', team: 'AppSec', client: 'Harbormark Media', clientId: 'CL-04', market: 'UK', recruiterId: 'USR-07', recruiterName: 'Emily Chambers', skills: ['OWASP', 'Penetration Testing', 'OAuth 2.0'], exp: 8, status: 'Correction Required', location: 'Manchester, UK', company: 'Beacon Cyber' },
  { name: 'Devansh Joshi', position: 'Backend Microservices Lead', dept: 'Backend Engineering', team: 'Distributed Systems', client: 'Crestline Logistics', clientId: 'CL-06', market: 'Domestic', recruiterId: 'USR-02', recruiterName: 'Ananya Sharma', skills: ['Java', 'Kafka', 'Microservices', 'Redis'], exp: 9, status: 'Evaluation Requested', location: 'Bengaluru, IN', company: 'SwiftFreight' },
  { name: 'Clara Lindqvist', position: 'Platform SRE', dept: 'Cloud Infrastructure', team: 'Kubernetes & SRE', client: 'Oakridge Health', clientId: 'CL-02', market: 'US', recruiterId: 'USR-09', recruiterName: 'David Wallace', skills: ['Kubernetes', 'Prometheus', 'Terraform', 'AWS'], exp: 6, status: 'Draft', location: 'Seattle, US', company: 'Cascade Cloud' },
  { name: 'Tariq Mahmood', position: 'Senior Backend Engineer', dept: 'Backend Engineering', team: 'Payments Engine', client: 'Harbormark Media', clientId: 'CL-04', market: 'UK', recruiterId: 'USR-07', recruiterName: 'Emily Chambers', skills: ['Node.js', 'PostgreSQL', 'Microservices', 'Redis'], exp: 7, status: 'Evaluation Requested', location: 'Birmingham, UK', company: 'Midland Tech' },
  { name: 'Anjali Krishnan', position: 'Analytics Engineer', dept: 'Data & Analytics', team: 'Streaming Pipelines', client: 'Solis Energy Grid', clientId: 'CL-05', market: 'Domestic', recruiterId: 'USR-08', recruiterName: 'Karthik Rao', skills: ['dbt', 'Snowflake', 'Python', 'SQL'], exp: 5, status: 'Scheduled', location: 'Kochi, IN', company: 'GreenPulse Data' },
  { name: 'Owen Gallagher', position: 'Principal API Engineer', dept: 'Backend Engineering', team: 'Core APIs', client: 'Veridian Financial', clientId: 'CL-01', market: 'US', recruiterId: 'USR-06', recruiterName: 'Rachel Brooks', skills: ['Python', 'FastAPI', 'PostgreSQL', 'System Design'], exp: 10, status: 'Approved', location: 'Denver, US', company: 'Summit FinTech' },
  { name: 'Rhea Kapoor', position: 'Frontend Tech Lead', dept: 'Frontend & Design Systems', team: 'Enterprise Web', client: 'Northbridge Retail', clientId: 'CL-03', market: 'UK', recruiterId: 'USR-02', recruiterName: 'Ananya Sharma', skills: ['React', 'TypeScript', 'GraphQL', 'Web Performance'], exp: 8, status: 'Report Generated', location: 'London, UK', company: 'Regent Digital' },
  { name: 'Julian Mercer', position: 'Infrastructure Architect', dept: 'Cloud Infrastructure', team: 'Platform Security', client: 'Oakridge Health', clientId: 'CL-02', market: 'US', recruiterId: 'USR-09', recruiterName: 'David Wallace', skills: ['AWS', 'Terraform', 'Kubernetes', 'IAM'], exp: 12, status: 'Pending Assignment', location: 'San Diego, US', company: 'Pacific BioTech' },
  { name: 'Pranav Gokhale', position: 'Senior DevOps Engineer', dept: 'Cloud Infrastructure', team: 'DevOps Automation', client: 'Crestline Logistics', clientId: 'CL-06', market: 'Domestic', recruiterId: 'USR-08', recruiterName: 'Karthik Rao', skills: ['Docker', 'Terraform', 'GitHub Actions', 'Linux'], exp: 6, status: 'Awaiting Feedback', location: 'Pune, IN', company: 'LogiCloud' },
  { name: 'Charlotte Hughes', position: 'Design System Engineer', dept: 'Frontend & Design Systems', team: 'Design System', client: 'Northbridge Retail', clientId: 'CL-03', market: 'UK', recruiterId: 'USR-07', recruiterName: 'Emily Chambers', skills: ['React', 'CSS Architecture', 'Storybook', 'Accessibility'], exp: 6, status: 'Scheduled', location: 'Bristol, UK', company: 'Severn Digital' },
  { name: 'Vivek Bansal', position: 'Distributed Systems Engineer', dept: 'Backend Engineering', team: 'Distributed Systems', client: 'Solis Energy Grid', clientId: 'CL-05', market: 'Domestic', recruiterId: 'USR-02', recruiterName: 'Ananya Sharma', skills: ['Java', 'Spring Boot', 'Kafka', 'System Design'], exp: 8, status: 'Pending Assignment', location: 'Gurugram, IN', company: 'Noida Systems' },
  { name: 'Hannah Kim', position: 'Staff Data Architect', dept: 'Data & Analytics', team: 'Data Warehousing', client: 'Oakridge Health', clientId: 'CL-02', market: 'US', recruiterId: 'USR-06', recruiterName: 'Rachel Brooks', skills: ['BigQuery', 'Airflow', 'Data Modeling', 'Python'], exp: 10, status: 'Feedback Submitted', location: 'San Jose, US', company: 'Helix Analytics' },
  { name: 'Suresh Pillai', position: 'QA Automation Lead', dept: 'Quality & Security', team: 'Test Automation', client: 'Crestline Logistics', clientId: 'CL-06', market: 'Domestic', recruiterId: 'USR-08', recruiterName: 'Karthik Rao', skills: ['Playwright', 'TypeScript', 'CI/CD', 'Python'], exp: 7, status: 'Evaluation Requested', location: 'Bengaluru, IN', company: 'MetroSoft' },
  { name: 'Sebastian Wright', position: 'Lead Backend Engineer', dept: 'Backend Engineering', team: 'Payments Engine', client: 'Northbridge Retail', clientId: 'CL-03', market: 'UK', recruiterId: 'USR-07', recruiterName: 'Emily Chambers', skills: ['Go', 'gRPC', 'PostgreSQL', 'Microservices'], exp: 9, status: 'Assigned', location: 'Leeds, UK', company: 'Yorkshire Pay' },
  { name: 'Tanvi Deshmukh', position: 'Senior Frontend Developer', dept: 'Frontend & Design Systems', team: 'Mobile Web', client: 'Solis Energy Grid', clientId: 'CL-05', market: 'Domestic', recruiterId: 'USR-02', recruiterName: 'Ananya Sharma', skills: ['React', 'TypeScript', 'Next.js', 'Web Performance'], exp: 5, status: 'Cancelled', location: 'Pune, IN', company: 'Apex Mobility' },
  { name: 'Lucas Bennett', position: 'Cloud Platform Engineer', dept: 'Cloud Infrastructure', team: 'Kubernetes & SRE', client: 'Veridian Financial', clientId: 'CL-01', market: 'US', recruiterId: 'USR-09', recruiterName: 'David Wallace', skills: ['Kubernetes', 'AWS', 'Go', 'Terraform'], exp: 7, status: 'Under Review', location: 'Charlotte, US', company: 'Piedmont Cloud' },
  { name: 'Aishwarya Hegde', position: 'Senior Data Engineer', dept: 'Data & Analytics', team: 'BI Engineering', client: 'Crestline Logistics', clientId: 'CL-06', market: 'Domestic', recruiterId: 'USR-08', recruiterName: 'Karthik Rao', skills: ['Snowflake', 'Spark', 'SQL', 'Python'], exp: 6, status: 'Approved', location: 'Bengaluru, IN', company: 'Kaveri Analytics' },
  { name: 'Oliver Grant', position: 'Principal Security Engineer', dept: 'Quality & Security', team: 'AppSec', client: 'Harbormark Media', clientId: 'CL-04', market: 'UK', recruiterId: 'USR-07', recruiterName: 'Emily Chambers', skills: ['Cloud Security', 'OAuth 2.0', 'IAM', 'OWASP'], exp: 11, status: 'Report Generated', location: 'London, UK', company: 'Albion Security' },
  { name: 'Meghna Reddy', position: 'Staff Backend Engineer', dept: 'Backend Engineering', team: 'Core APIs', client: 'Veridian Financial', clientId: 'CL-01', market: 'US', recruiterId: 'USR-06', recruiterName: 'Rachel Brooks', skills: ['Python', 'FastAPI', 'Redis', 'PostgreSQL'], exp: 9, status: 'Scheduled', location: 'New York, US', company: 'Hudson Core' },
];

export const SEED_CANDIDATES: Candidate[] = CANDIDATE_SPECS.map((spec, idx) => {
  const idNum = String(idx + 1).padStart(3, '0');
  const slug = spec.name.toLowerCase().replace(/\s+/g, '.');
  const createdDay = String((idx % 25) + 1).padStart(2, '0');
  return {
    id: `CND-2026-${idNum}`,
    name: spec.name,
    email: `${slug}@example-candidate.org`,
    phone:
      spec.market === 'Domestic'
        ? `+91 98${String(10000000 + idx * 123456).slice(0, 8)}`
        : spec.market === 'US'
        ? `+1 415 555 ${String(1000 + idx * 13).slice(0, 4)}`
        : `+44 7700 900${String(100 + idx * 7).slice(0, 3)}`,
    skills: spec.skills,
    experienceYears: spec.exp,
    appliedPosition: spec.position,
    clientId: spec.clientId,
    clientName: spec.client,
    department: spec.dept,
    team: spec.team,
    market: spec.market,
    recruiterId: spec.recruiterId,
    recruiterName: spec.recruiterName,
    evaluationStatus: spec.status,
    createdDate: `2026-11-${createdDay}T10:00:00Z`,
    currentCompany: spec.company,
    noticePeriod: spec.market === 'US' ? '2 Weeks' : spec.market === 'UK' ? '1 Month' : '30 Days',
    location: spec.location,
    summary: `${spec.exp}+ years of hands-on engineering experience across ${spec.skills.join(', ')}. Currently at ${spec.company} leading technical delivery.`,
    documents: [
      {
        id: `DOC-${idNum}-1`,
        name: `${spec.name.replace(/\s+/g, '_')}_Resume.pdf`,
        type: 'Resume',
        size: '428 KB',
        uploadedAt: `2026-11-${createdDay}T10:15:00Z`,
        uploadedBy: spec.recruiterName,
      },
      ...(spec.status === 'Report Generated' || spec.status === 'Completed'
        ? [
            {
              id: `DOC-${idNum}-2`,
              name: `${spec.name.replace(/\s+/g, '_')}_Evaluation_Report.pdf`,
              type: 'Report' as const,
              size: '612 KB',
              uploadedAt: '2026-12-06T16:30:00Z',
              uploadedBy: 'System Report Engine',
            },
          ]
        : []),
    ],
  };
});

function statusToStepIndex(status: EvaluationStatus): number {
  switch (status) {
    case 'Draft':
      return 0;
    case 'Evaluation Requested':
      return 1;
    case 'Pending Assignment':
      return 2;
    case 'Assigned':
      return 3;
    case 'Scheduled':
      return 4;
    case 'Awaiting Feedback':
      return 5;
    case 'Feedback Submitted':
      return 6;
    case 'Under Review':
    case 'Correction Required':
      return 7;
    case 'Approved':
      return 8;
    case 'Report Generated':
      return 9;
    case 'Completed':
      return 12;
    case 'Cancelled':
    default:
      return 2;
  }
}

function matchEvaluatorForCandidate(dept: string, market: MarketType): Evaluator {
  return (
    SEED_EVALUATORS.find((e) => e.department === dept && e.market === market) ||
    SEED_EVALUATORS.find((e) => e.department === dept) ||
    SEED_EVALUATORS[0]
  );
}

export const SEED_EVALUATIONS: EvaluationRecord[] = SEED_CANDIDATES.filter(
  (c) => c.evaluationStatus !== 'Draft'
).map((c, idx) => {
  const needsEvaluator = ![
    'Evaluation Requested',
    'Pending Assignment',
  ].includes(c.evaluationStatus);
  const ev = needsEvaluator ? matchEvaluatorForCandidate(c.department, c.market) : undefined;
  const dayOffset = 9 + (idx % 10);
  const hour = 9 + (idx % 6);
  const isPast = [
    'Awaiting Feedback',
    'Feedback Submitted',
    'Under Review',
    'Correction Required',
    'Approved',
    'Report Generated',
    'Completed',
  ].includes(c.evaluationStatus);
  const dateDay = isPast ? String(1 + (idx % 7)).padStart(2, '0') : String(dayOffset).padStart(2, '0');
  const startIso = `2026-12-${dateDay}T${String(hour).padStart(2, '0')}:00:00Z`;
  const endIso = `2026-12-${dateDay}T${String(hour + 1).padStart(2, '0')}:00:00Z`;

  return {
    id: `EVAL-2026-${String(idx + 1).padStart(3, '0')}`,
    candidateId: c.id,
    candidateName: c.name,
    appliedPosition: c.appliedPosition,
    clientId: c.clientId,
    clientName: c.clientName,
    department: c.department,
    team: c.team,
    market: c.market,
    recruiterId: c.recruiterId,
    recruiterName: c.recruiterName,
    evaluatorId: ev?.id,
    evaluatorName: ev?.name,
    requiredSkills: c.skills,
    status: c.evaluationStatus,
    requestedAt: c.createdDate,
    scheduledStart: ['Scheduled', 'Awaiting Feedback', 'Feedback Submitted', 'Under Review', 'Correction Required', 'Approved', 'Report Generated', 'Completed'].includes(
      c.evaluationStatus
    )
      ? startIso
      : undefined,
    scheduledEnd: ['Scheduled', 'Awaiting Feedback', 'Feedback Submitted', 'Under Review', 'Correction Required', 'Approved', 'Report Generated', 'Completed'].includes(
      c.evaluationStatus
    )
      ? endIso
      : undefined,
    timezone:
      c.market === 'Domestic'
        ? 'Asia/Kolkata'
        : c.market === 'US'
        ? 'America/New_York'
        : 'Europe/London',
    meetingPlatform: 'External Video Bridge (Zoom / Teams)',
    meetingLink: `https://meet.external-bridge.example/eval-${idx + 101}`,
    instructions: `Assess production depth in ${c.skills.slice(0, 3).join(', ')}, architecture tradeoffs, and problem-solving clarity for ${c.clientName}.`,
    cancellationReason: c.evaluationStatus === 'Cancelled' ? 'Candidate accepted competing offer prior to evaluation.' : undefined,
    priority: idx % 5 === 0 ? 'Urgent' : idx % 3 === 0 ? 'Priority' : 'Standard',
    workflowStepIndex: statusToStepIndex(c.evaluationStatus),
  };
});

export const SEED_AVAILABILITY_SLOTS: EvaluatorAvailabilitySlot[] = [
  { id: 'AV-01', evaluatorId: 'EV-01', title: 'Available Slot (Morning)', start: '2026-12-09T09:00:00Z', end: '2026-12-09T12:00:00Z', type: 'available', recurring: 'weekly', timezone: 'Asia/Kolkata' },
  { id: 'AV-02', evaluatorId: 'EV-01', title: 'Available Slot (Afternoon)', start: '2026-12-10T10:00:00Z', end: '2026-12-10T13:30:00Z', type: 'available', recurring: 'none', timezone: 'Asia/Kolkata' },
  { id: 'AV-03', evaluatorId: 'EV-01', title: 'Unavailable — Sprint Release', start: '2026-12-11T09:00:00Z', end: '2026-12-11T17:00:00Z', type: 'unavailable', recurring: 'none', timezone: 'Asia/Kolkata' },
  { id: 'AV-04', evaluatorId: 'EV-02', title: 'Available Slot', start: '2026-12-09T11:00:00Z', end: '2026-12-09T15:00:00Z', type: 'available', recurring: 'weekly', timezone: 'Asia/Kolkata' },
  { id: 'AV-05', evaluatorId: 'EV-03', title: 'US West Available', start: '2026-12-10T16:00:00Z', end: '2026-12-10T20:00:00Z', type: 'available', recurring: 'weekly', timezone: 'America/Los_Angeles' },
  { id: 'AV-06', evaluatorId: 'EV-04', title: 'US East Available', start: '2026-12-12T14:00:00Z', end: '2026-12-12T18:00:00Z', type: 'available', recurring: 'none', timezone: 'America/New_York' },
  { id: 'AV-07', evaluatorId: 'EV-07', title: 'UK Available Window', start: '2026-12-11T09:30:00Z', end: '2026-12-11T13:00:00Z', type: 'available', recurring: 'weekly', timezone: 'Europe/London' },
  { id: 'AV-08', evaluatorId: 'EV-09', title: 'Available Slot', start: '2026-12-12T08:00:00Z', end: '2026-12-12T11:30:00Z', type: 'available', recurring: 'none', timezone: 'Asia/Kolkata' },
  { id: 'AV-09', evaluatorId: 'EV-10', title: 'UK Payments Window', start: '2026-12-14T10:00:00Z', end: '2026-12-14T14:00:00Z', type: 'available', recurring: 'weekly', timezone: 'Europe/London' },
];

export const SEED_FEEDBACK: FeedbackRecord[] = SEED_EVALUATIONS.filter((e) =>
  [
    'Feedback Submitted',
    'Under Review',
    'Correction Required',
    'Approved',
    'Report Generated',
    'Completed',
  ].includes(e.status)
).map((ev, idx) => {
  const fbStatus: FeedbackRecord['status'] =
    ev.status === 'Report Generated'
      ? 'Approved'
      : ev.status === 'Completed'
      ? 'Feedback Submitted'
      : (ev.status as FeedbackRecord['status']);
  const isLocked = fbStatus === 'Approved';
  const hasCorrection = fbStatus === 'Correction Required';
  const candidateOverride =
    ev.candidateName === 'Neha Deshpande'
      ? { evaluatorId: 'EV-02', evaluatorName: 'Priya Subramanian', clientName: 'Veridian Financial', position: 'Staff Frontend Engineer' }
      : ev.candidateName === 'Rohan Malhotra'
        ? { evaluatorId: 'EV-01', evaluatorName: 'Siddharth Verma', clientName: 'Infosys', position: 'Staff Python Backend Engineer' }
        : ev.candidateName === 'Liam Henderson'
          ? { evaluatorId: 'EV-03', evaluatorName: 'Marcus Vance', clientName: 'Morgan Stanley', position: 'Principal Cloud & Kubernetes Architect' }
          : null;
  return {
    id: `FB-2026-${String(idx + 1).padStart(3, '0')}`,
    evaluationId: ev.id,
    candidateId: ev.candidateId,
    candidateName: ev.candidateName,
    evaluatorId: candidateOverride?.evaluatorId || ev.evaluatorId || 'EV-01',
    evaluatorName: candidateOverride?.evaluatorName || ev.evaluatorName || 'Siddharth Verma',
    department: ev.department,
    market: ev.market,
    clientName: candidateOverride?.clientName || ev.clientName,
    status: fbStatus,
    currentVersion: hasCorrection ? 2 : 1,
    isLocked,
    updatedAt: '2026-12-07T14:30:00Z',
    versions: [
      {
        version: 1,
        submittedAt: '2026-12-06T12:15:00Z',
        submittedBy: ev.evaluatorName || 'Siddharth Verma',
        ratings: {
          technicalSkills: 4.5,
          problemSolving: 4.2,
          communication: 4.4,
          relevantExperience: 4.6,
          technicalKnowledge: 4.3,
        },
        overallRating: 4.4,
        recommendation: idx % 4 === 0 ? 'Recommended with Conditions' : 'Recommended',
        strengths: `Strong command over ${ev.requiredSkills.slice(0, 2).join(' and ')}. Articulated production failure recovery strategies clearly.`,
        areasOfImprovement: 'Could deepen familiarity with multi-region observability and automated chaos testing.',
        additionalComments: 'Candidate handled live architecture whiteboard prompts methodically.',
        reviewAction: isLocked ? 'Approved' : hasCorrection ? 'Returned for Correction' : undefined,
        reviewerName: isLocked || hasCorrection ? 'Meera Nair' : undefined,
        reviewComments: isLocked
          ? 'Comprehensive rubric scoring verified. Cleared for report generation.'
          : hasCorrection
          ? 'Please elaborate on OAuth token rotation and IAM policy edge cases.'
          : undefined,
        reviewedAt: isLocked || hasCorrection ? '2026-12-07T14:30:00Z' : undefined,
      },
      ...(hasCorrection
        ? [
            {
              version: 2,
              submittedAt: '2026-12-07T17:10:00Z',
              submittedBy: ev.evaluatorName || 'Alistair Finch',
              ratings: {
                technicalSkills: 4.3,
                problemSolving: 4.1,
                communication: 4.5,
                relevantExperience: 4.4,
                technicalKnowledge: 4.2,
              },
              overallRating: 4.3,
              recommendation: 'Recommended with Conditions' as const,
              strengths: 'Solid defensive coding and threat modeling experience.',
              areasOfImprovement: 'Needs deeper hands-on exposure to OAuth2 PKCE & zero-trust service meshes.',
              additionalComments: 'Updated per reviewer request with security rubric breakdown.',
            },
          ]
        : []),
    ],
  };
});

export const SEED_REPORTS: ReportRecord[] = [
  {
    id: 'RPT-2026-001',
    title: 'Candidate Evaluation Report — Freya Kensington',
    reportType: 'Candidate Evaluation Report',
    evaluationId: 'EVAL-2026-005',
    candidateName: 'Freya Kensington',
    department: 'Frontend & Design Systems',
    market: 'UK',
    clientName: 'Northbridge Retail',
    evaluatorName: 'Chloe Mercer',
    generatedBy: 'Meera Nair',
    generatedAt: '2026-12-07T15:10:00Z',
    status: 'Completed',
    version: 1,
    fileSize: '612 KB',
    summaryMetrics: [
      { label: 'Overall Score', value: '4.6 / 5.0' },
      { label: 'Recommendation', value: 'Recommended' },
      { label: 'Technical Depth', value: '92%' },
    ],
    notes: 'Approved final report ready for client delivery.',
  },
  {
    id: 'RPT-2026-002',
    title: 'Candidate Evaluation Report — Rohan Malhotra',
    reportType: 'Candidate Evaluation Report',
    evaluationId: 'EVAL-2026-006',
    candidateName: 'Rohan Malhotra',
    department: 'Data & Analytics',
    market: 'Domestic',
    clientName: 'Crestline Logistics',
    evaluatorName: 'Nikhil Chatterjee',
    generatedBy: 'Arjun Menon',
    generatedAt: '2026-12-07T16:40:00Z',
    status: 'Completed',
    version: 2,
    fileSize: '684 KB',
    summaryMetrics: [
      { label: 'Overall Score', value: '4.4 / 5.0' },
      { label: 'Recommendation', value: 'Recommended' },
      { label: 'Streaming Architecture', value: '89%' },
    ],
    notes: 'Version 2 includes updated Snowflake benchmark notes.',
  },
  {
    id: 'RPT-2026-003',
    title: 'Monthly Evaluation Report — November 2026',
    reportType: 'Monthly Evaluation Report',
    department: 'All Departments',
    market: 'All',
    clientName: 'All Clients',
    generatedBy: 'Arjun Menon',
    generatedAt: '2026-12-02T09:00:00Z',
    status: 'Completed',
    version: 1,
    fileSize: '1.4 MB',
    summaryMetrics: [
      { label: 'Total Evaluations', value: '48' },
      { label: 'Approval Rate', value: '83.3%' },
      { label: 'Avg Turnaround', value: '28 hrs' },
    ],
    notes: 'Monthly executive summary covering Domestic, US, and UK operations.',
  },
  {
    id: 'RPT-2026-004',
    title: 'Freelancer Billing Report — November 2026',
    reportType: 'Freelancer Billing Report',
    department: 'All Departments',
    market: 'All',
    clientName: 'All Clients',
    generatedBy: 'Catherine Reed',
    generatedAt: '2026-12-03T11:20:00Z',
    status: 'Completed',
    version: 1,
    fileSize: '890 KB',
    summaryMetrics: [
      { label: 'INR Payable', value: '₹1,21,800' },
      { label: 'USD Payable', value: '$4,230' },
      { label: 'GBP Payable', value: '£2,415' },
    ],
    notes: 'Separated by currency with zero cross-currency aggregation.',
  },
  {
    id: 'RPT-2026-005',
    title: 'Market-wise Report — US Recruitment Q4',
    reportType: 'Market-wise Report',
    department: 'Backend Engineering',
    market: 'US',
    clientName: 'Veridian Financial',
    generatedBy: 'Meera Nair',
    generatedAt: '2026-12-08T18:10:00Z',
    status: 'Processing',
    version: 1,
    fileSize: '—',
    summaryMetrics: [
      { label: 'Queue Worker', value: 'Celery-Worker-02' },
      { label: 'Progress', value: '68%' },
    ],
    notes: 'Aggregating US East/West interview metrics.',
  },
  {
    id: 'RPT-2026-006',
    title: 'Evaluator Performance Report — Q4 2026',
    reportType: 'Evaluator Performance Report',
    department: 'Cloud Infrastructure',
    market: 'All',
    clientName: 'All Clients',
    generatedBy: 'Arjun Menon',
    generatedAt: '2026-12-08T19:05:00Z',
    status: 'Failed',
    version: 1,
    fileSize: '—',
    summaryMetrics: [
      { label: 'Error Code', value: 'PDF_RENDER_TIMEOUT' },
    ],
    notes: 'Timed out during chart rasterization. Use Retry to regenerate.',
  },
];

export const SEED_BILLING: BillingRecord[] = [
  {
    id: 'BIL-2026-11-01',
    evaluatorId: 'EV-01',
    evaluatorName: 'Siddharth Verma',
    clientName: 'Crestline Logistics, Solis Energy Grid',
    market: 'Domestic',
    billingMonth: '2026-11',
    completedEvaluations: 12,
    billableEvaluations: 12,
    ratePerEvaluation: 3500,
    currency: 'INR',
    totalPayable: 42000,
    billingStatus: 'Approved',
    paymentStatus: 'Paid',
    verifiedBy: 'Catherine Reed',
    approvedBy: 'Catherine Reed',
    paidAt: '2026-12-05T10:30:00Z',
    discrepancyCount: 0,
    lineItems: [
      { evaluationId: 'EVAL-2026-013', candidateName: 'Devansh Joshi', completedDate: '2026-11-18', rate: 3500, eligible: true },
      { evaluationId: 'EVAL-2026-022', candidateName: 'Vivek Bansal', completedDate: '2026-11-24', rate: 3500, eligible: true },
    ],
    auditNotes: ['Verified against approved feedback records. Paid via NEFT batch #114.'],
  },
  {
    id: 'BIL-2026-11-02',
    evaluatorId: 'EV-02',
    evaluatorName: 'Priya Subramanian',
    clientName: 'Solis Energy Grid',
    market: 'Domestic',
    billingMonth: '2026-11',
    completedEvaluations: 10,
    billableEvaluations: 9,
    ratePerEvaluation: 3200,
    currency: 'INR',
    totalPayable: 28800,
    billingStatus: 'Verified',
    paymentStatus: 'Processing',
    verifiedBy: 'Catherine Reed',
    discrepancyCount: 1,
    lineItems: [
      { evaluationId: 'EVAL-2026-010', candidateName: 'Maya Srinivasan', completedDate: '2026-11-19', rate: 3200, eligible: true },
      { evaluationId: 'EVAL-2026-026', candidateName: 'Tanvi Deshmukh', completedDate: '2026-11-22', rate: 3200, eligible: false, discrepancyNote: 'Cancelled prior to evaluation; excluded from billable count.' },
    ],
    auditNotes: ['1 cancelled evaluation excluded per billing policy.'],
  },
  {
    id: 'BIL-2026-11-03',
    evaluatorId: 'EV-03',
    evaluatorName: 'Marcus Vance',
    clientName: 'Veridian Financial',
    market: 'US',
    billingMonth: '2026-11',
    completedEvaluations: 11,
    billableEvaluations: 11,
    ratePerEvaluation: 135,
    currency: 'USD',
    totalPayable: 1485,
    billingStatus: 'Pending Verification',
    paymentStatus: 'Pending',
    discrepancyCount: 0,
    lineItems: [
      { evaluationId: 'EVAL-2026-003', candidateName: 'Liam Henderson', completedDate: '2026-11-26', rate: 135, eligible: true },
    ],
    auditNotes: ['Awaiting final auditor sign-off.'],
  },
  {
    id: 'BIL-2026-11-04',
    evaluatorId: 'EV-04',
    evaluatorName: 'Elena Rostova',
    clientName: 'Veridian Financial',
    market: 'US',
    billingMonth: '2026-11',
    completedEvaluations: 9,
    billableEvaluations: 9,
    ratePerEvaluation: 125,
    currency: 'USD',
    totalPayable: 1125,
    billingStatus: 'Approved',
    paymentStatus: 'Paid',
    verifiedBy: 'Catherine Reed',
    approvedBy: 'Catherine Reed',
    paidAt: '2026-12-04T15:00:00Z',
    discrepancyCount: 0,
    lineItems: [
      { evaluationId: 'EVAL-2026-017', candidateName: 'Owen Gallagher', completedDate: '2026-11-21', rate: 125, eligible: true },
    ],
    auditNotes: ['ACH settlement completed.'],
  },
  {
    id: 'BIL-2026-11-05',
    evaluatorId: 'EV-05',
    evaluatorName: 'Alistair Finch',
    clientName: 'Harbormark Media',
    market: 'UK',
    billingMonth: '2026-11',
    completedEvaluations: 8,
    billableEvaluations: 7,
    ratePerEvaluation: 110,
    currency: 'GBP',
    totalPayable: 770,
    billingStatus: 'Returned',
    paymentStatus: 'Pending',
    discrepancyCount: 1,
    lineItems: [
      { evaluationId: 'EVAL-2026-012', candidateName: 'Zara Khan', completedDate: '2026-11-29', rate: 110, eligible: false, discrepancyNote: 'Feedback in Correction Required state.' },
    ],
    auditNotes: ['Returned to Evaluator Admin pending feedback approval for Zara Khan.'],
  },
  {
    id: 'BIL-2026-11-06',
    evaluatorId: 'EV-07',
    evaluatorName: 'Chloe Mercer',
    clientName: 'Northbridge Retail',
    market: 'UK',
    billingMonth: '2026-11',
    completedEvaluations: 10,
    billableEvaluations: 10,
    ratePerEvaluation: 95,
    currency: 'GBP',
    totalPayable: 950,
    billingStatus: 'Approved',
    paymentStatus: 'Paid',
    verifiedBy: 'Catherine Reed',
    approvedBy: 'Catherine Reed',
    paidAt: '2026-12-04T16:10:00Z',
    discrepancyCount: 0,
    lineItems: [
      { evaluationId: 'EVAL-2026-005', candidateName: 'Freya Kensington', completedDate: '2026-11-27', rate: 95, eligible: true },
    ],
    auditNotes: ['BACS transfer confirmed.'],
  },
  {
    id: 'BIL-2026-11-07',
    evaluatorId: 'EV-06',
    evaluatorName: 'Nikhil Chatterjee',
    clientName: 'Crestline Logistics',
    market: 'Domestic',
    billingMonth: '2026-11',
    completedEvaluations: 15,
    billableEvaluations: 15,
    ratePerEvaluation: 3400,
    currency: 'INR',
    totalPayable: 51000,
    billingStatus: 'Pending Verification',
    paymentStatus: 'Pending',
    discrepancyCount: 0,
    lineItems: [
      { evaluationId: 'EVAL-2026-006', candidateName: 'Rohan Malhotra', completedDate: '2026-11-25', rate: 3400, eligible: true },
    ],
    auditNotes: ['Generated automatically at month close.'],
  },
  {
    id: 'BIL-2026-11-08',
    evaluatorId: 'EV-10',
    evaluatorName: 'Gareth Pritchard',
    clientName: 'Northbridge Retail',
    market: 'UK',
    billingMonth: '2026-11',
    completedEvaluations: 7,
    billableEvaluations: 7,
    ratePerEvaluation: 105,
    currency: 'GBP',
    totalPayable: 735,
    billingStatus: 'Verified',
    paymentStatus: 'Processing',
    verifiedBy: 'Catherine Reed',
    discrepancyCount: 0,
    lineItems: [
      { evaluationId: 'EVAL-2026-009', candidateName: 'Callum MacLeod', completedDate: '2026-11-20', rate: 105, eligible: true },
    ],
    auditNotes: ['Queued for UK BACS disbursement.'],
  },
];

export const SEED_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'NOTIF-01',
    title: 'New Evaluation Request',
    message: 'Sophia Alvarez (Lead Python Engineer) requested by Rachel Brooks for Oakridge Health.',
    category: 'Evaluation Request',
    targetRoles: [UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN],
    relatedPath: '/assignments',
    relatedRecordId: 'EVAL-2026-004',
    createdAt: '2026-12-09T08:40:00Z',
    read: false,
    emailSimulatedStatus: 'Delivered',
  },
  {
    id: 'NOTIF-02',
    title: 'Upcoming Evaluation Reminder',
    message: 'Aarav Kulkarni evaluation starts today with Siddharth Verma (Domestic · IST).',
    category: 'Reminder',
    targetRoles: [UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR, UserRole.EVALUATOR_ADMIN],
    relatedPath: '/calendar',
    relatedRecordId: 'EVAL-2026-001',
    createdAt: '2026-12-09T07:30:00Z',
    read: false,
    emailSimulatedStatus: 'Delivered',
  },
  {
    id: 'NOTIF-03',
    title: 'Feedback Submitted for Review',
    message: 'Priya Subramanian submitted feedback for Neha Deshpande (Staff Frontend Engineer).',
    category: 'Feedback',
    targetRoles: [UserRole.MAIN_ADMIN, UserRole.EVALUATOR_ADMIN],
    relatedPath: '/feedback-review',
    relatedRecordId: 'FB-2026-001',
    createdAt: '2026-12-08T17:15:00Z',
    read: false,
    emailSimulatedStatus: 'Delivered',
  },
  {
    id: 'NOTIF-04',
    title: 'Feedback Correction Requested',
    message: 'Meera Nair requested clarifications on Zara Khan security feedback (Version 2 submitted).',
    category: 'Correction',
    targetRoles: [UserRole.EVALUATOR, UserRole.EVALUATOR_ADMIN, UserRole.MAIN_ADMIN],
    relatedPath: '/feedback-review',
    relatedRecordId: 'FB-2026-005',
    createdAt: '2026-12-07T14:35:00Z',
    read: true,
    emailSimulatedStatus: 'Delivered',
  },
  {
    id: 'NOTIF-05',
    title: 'Report Generation Completed',
    message: 'Candidate Evaluation Report for Rohan Malhotra (v2) is ready to download.',
    category: 'Report',
    targetRoles: [UserRole.MAIN_ADMIN, UserRole.RECRUITER, UserRole.EVALUATOR_ADMIN],
    relatedPath: '/reports',
    relatedRecordId: 'RPT-2026-002',
    createdAt: '2026-12-07T16:42:00Z',
    read: true,
    emailSimulatedStatus: 'Delivered',
  },
  {
    id: 'NOTIF-06',
    title: 'Billing Verification Pending',
    message: 'November billing statement for Marcus Vance ($1,485 USD) awaits auditor verification.',
    category: 'Billing',
    targetRoles: [UserRole.MAIN_ADMIN, UserRole.FINANCE_AUDITOR],
    relatedPath: '/billing',
    relatedRecordId: 'BIL-2026-11-03',
    createdAt: '2026-12-06T09:10:00Z',
    read: false,
    emailSimulatedStatus: 'Delivered',
  },
];

export const SEED_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'AUD-9001',
    userName: 'Arjun Menon',
    userRole: UserRole.MAIN_ADMIN,
    action: 'User Sign-In',
    module: 'Authentication',
    recordReference: 'USR-01',
    previousValue: 'Signed Out',
    updatedValue: 'Authenticated (MFA Verified)',
    timestamp: '2026-12-09T09:15:00Z',
    ipAddress: '10.42.18.24',
    details: 'Superadmin signed in from corporate VPN.',
  },
  {
    id: 'AUD-9002',
    userName: 'Meera Nair',
    userRole: UserRole.EVALUATOR_ADMIN,
    action: 'Feedback Returned for Correction',
    module: 'Feedback',
    recordReference: 'FB-2026-005',
    previousValue: 'Under Review',
    updatedValue: 'Correction Required',
    timestamp: '2026-12-07T14:30:00Z',
    ipAddress: '10.42.19.88',
    details: 'Requested expanded IAM & OAuth token rotation evaluation notes.',
  },
  {
    id: 'AUD-9003',
    userName: 'Catherine Reed',
    userRole: UserRole.FINANCE_AUDITOR,
    action: 'Billing Approved',
    module: 'Billing',
    recordReference: 'BIL-2026-11-01',
    previousValue: 'Verified',
    updatedValue: 'Approved (₹42,000)',
    timestamp: '2026-12-05T10:15:00Z',
    ipAddress: '172.16.4.19',
    details: 'Approved November 2026 settlement for Siddharth Verma.',
  },
  {
    id: 'AUD-9004',
    userName: 'Ananya Sharma',
    userRole: UserRole.RECRUITER,
    action: 'Evaluation Requested',
    module: 'Evaluations',
    recordReference: 'EVAL-2026-001',
    previousValue: 'Draft',
    updatedValue: 'Evaluation Requested',
    timestamp: '2026-12-04T11:00:00Z',
    ipAddress: '10.42.22.11',
    details: 'Submitted technical evaluation request for Aarav Kulkarni.',
  },
  {
    id: 'AUD-9005',
    userName: 'Meera Nair',
    userRole: UserRole.EVALUATOR_ADMIN,
    action: 'Evaluator Assigned & Scheduled',
    module: 'Scheduling',
    recordReference: 'EVAL-2026-001',
    previousValue: 'Pending Assignment',
    updatedValue: 'Scheduled (Siddharth Verma)',
    timestamp: '2026-12-05T09:45:00Z',
    ipAddress: '10.42.19.88',
    details: 'Assigned Siddharth Verma for 2026-12-09 09:00 UTC.',
  },
  {
    id: 'AUD-9006',
    userName: 'Catherine Reed',
    userRole: UserRole.FINANCE_AUDITOR,
    action: 'Excel Billing Export',
    module: 'Billing',
    recordReference: 'BIL-2026-11',
    previousValue: '—',
    updatedValue: 'Exported .xls Statement',
    timestamp: '2026-12-06T16:20:00Z',
    ipAddress: '172.16.4.19',
    details: 'Downloaded multi-market November 2026 billing ledger.',
  },
];

export const SEED_SKILLS_MASTER: SkillMasterItem[] = [
  { id: 'SK-01', name: 'Java & Spring Boot', category: 'Backend', proficiencyLevels: ['Mid', 'Senior', 'Principal'], active: true },
  { id: 'SK-02', name: 'Python & FastAPI', category: 'Backend', proficiencyLevels: ['Mid', 'Senior', 'Staff'], active: true },
  { id: 'SK-03', name: 'Go (Golang)', category: 'Backend', proficiencyLevels: ['Senior', 'Staff'], active: true },
  { id: 'SK-04', name: 'React & TypeScript', category: 'Frontend', proficiencyLevels: ['Mid', 'Senior', 'Staff'], active: true },
  { id: 'SK-05', name: 'Design Systems & Accessibility', category: 'Frontend', proficiencyLevels: ['Senior', 'Lead'], active: true },
  { id: 'SK-06', name: 'Kubernetes & SRE', category: 'Cloud & DevOps', proficiencyLevels: ['Senior', 'Principal'], active: true },
  { id: 'SK-07', name: 'Terraform & AWS IaC', category: 'Cloud & DevOps', proficiencyLevels: ['Mid', 'Senior', 'Staff'], active: true },
  { id: 'SK-08', name: 'Apache Spark & Kafka', category: 'Data & AI', proficiencyLevels: ['Senior', 'Staff'], active: true },
  { id: 'SK-09', name: 'Snowflake & dbt Warehousing', category: 'Data & AI', proficiencyLevels: ['Mid', 'Senior'], active: true },
  { id: 'SK-10', name: 'OWASP & Zero-Trust IAM', category: 'Security & QA', proficiencyLevels: ['Senior', 'Principal'], active: true },
  { id: 'SK-11', name: 'Playwright & Test Automation', category: 'Security & QA', proficiencyLevels: ['Mid', 'Senior'], active: true },
  { id: 'SK-12', name: 'Distributed System Design', category: 'Architecture', proficiencyLevels: ['Senior', 'Staff', 'Principal'], active: true },
];

export const SEED_ROUNDS_MASTER: EvaluationRoundMaster[] = [
  {
    id: 'RND-01',
    name: 'L1 Technical Screening',
    code: 'L1-SCR',
    defaultDurationMins: 45,
    passingScore: 3.5,
    rubricWeights: { technicalSkills: 30, problemSolving: 25, communication: 15, relevantExperience: 15, technicalKnowledge: 15 },
    active: true,
  },
  {
    id: 'RND-02',
    name: 'Hands-On Coding Deep Dive',
    code: 'L2-COD',
    defaultDurationMins: 60,
    passingScore: 3.8,
    rubricWeights: { technicalSkills: 35, problemSolving: 30, communication: 10, relevantExperience: 10, technicalKnowledge: 15 },
    active: true,
  },
  {
    id: 'RND-03',
    name: 'System Architecture & Scale',
    code: 'L3-ARC',
    defaultDurationMins: 60,
    passingScore: 4.0,
    rubricWeights: { technicalSkills: 20, problemSolving: 25, communication: 15, relevantExperience: 20, technicalKnowledge: 20 },
    active: true,
  },
  {
    id: 'RND-04',
    name: 'Security & Compliance Review',
    code: 'SEC-REV',
    defaultDurationMins: 60,
    passingScore: 4.0,
    rubricWeights: { technicalSkills: 25, problemSolving: 20, communication: 15, relevantExperience: 20, technicalKnowledge: 20 },
    active: true,
  },
];

export const SEED_WORKFLOW_CONFIG: SystemWorkflowConfig = {
  organizationName: 'SylvaEval Enterprise',
  defaultTimezone: 'Asia/Kolkata',
  sessionTimeoutMins: 60,
  emailNotifications: true,
  conflictLock: true,
  mfaEnforced: true,
  lockFeedbackOnApproval: true,
  autoReminderHours: 4,
  reportRetryLimit: 3,
  externalBridgePlatform: 'External Video Bridge (Zoom / Teams)',
};
