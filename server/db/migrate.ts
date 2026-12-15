import fs from 'fs';
import path from 'path';
import { getDb } from './connection.ts';
import { hashPassword } from '../utils/crypto.ts';

const WORKING_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const ALL_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function runMigrations(): void {
  const db = getDb();
  const migrationsDir = path.resolve(process.cwd(), 'server', 'db', 'migrations');
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db.prepare('SELECT version FROM schema_migrations').all() as { version: string }[];
  const applied = new Set(appliedRows.map((r) => r.version));

  for (const file of files) {
    if (applied.has(file)) continue;
    const rawSql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
    const cleaned = rawSql
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');
    const statements = cleaned
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean);

    db.exec('BEGIN;');
    try {
      for (const stmt of statements) {
        const alterMatch = stmt.match(/^ALTER\s+TABLE\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+ADD\s+COLUMN\s+([a-zA-Z_][a-zA-Z0-9_]*)\b/i);
        if (alterMatch) {
          const [, tableName, colName] = alterMatch;
          const cols = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{ name: string }>;
          if (cols.some((c) => c.name.toLowerCase() === colName.toLowerCase())) {
            continue;
          }
        }
        db.exec(`${stmt};`);
      }
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        file,
        new Date().toISOString()
      );
      db.exec('COMMIT;');
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }
  }
}

export function seedInitialData(): void {
  const db = getDb();
  const now = new Date().toISOString();
  const defaultPasswordHash = hashPassword('demo1234');

  // Ensure all 5 portal demo accounts exist even if DB was initialized previously
  const corePortalUsers = [
    {
      id: 'USR-01',
      name: 'Arjun Menon',
      email: 'arjun.menon@sylvaeval.com',
      username: 'admin',
      role: 'MAIN_ADMIN',
      initials: 'AM',
      phone: '+91 98450 21401',
      timezone: 'Asia/Kolkata',
      depts: ['Backend Engineering', 'Cloud Infrastructure', 'Frontend & Design Systems', 'Data & Analytics', 'Quality & Security'],
      clients: ['Infosys', 'JPMorgan Chase (JPMC)', 'Morgan Stanley', 'Veridian Financial', 'Oakridge Health'],
      markets: ['Domestic', 'US', 'UK'],
      mfa: 1,
    },
    {
      id: 'USR-02',
      name: 'Ananya Sharma',
      email: 'ananya.sharma@sylvaeval.com',
      username: 'recruiter',
      role: 'RECRUITER',
      initials: 'AS',
      phone: '+91 98201 44512',
      timezone: 'Asia/Kolkata',
      depts: ['Backend Engineering', 'Frontend & Design Systems', 'Cloud Infrastructure'],
      clients: ['Infosys', 'JPMorgan Chase (JPMC)', 'Veridian Financial', 'Solis Energy Grid'],
      markets: ['Domestic', 'US', 'UK'],
      mfa: 0,
    },
    {
      id: 'USR-03',
      name: 'Meera Nair',
      email: 'meera.nair@sylvaeval.com',
      username: 'evaladmin',
      role: 'EVALUATOR_ADMIN',
      initials: 'MN',
      phone: '+91 97400 33190',
      timezone: 'Asia/Kolkata',
      depts: ['Backend Engineering', 'Cloud Infrastructure', 'Frontend & Design Systems', 'Data & Analytics', 'Quality & Security'],
      clients: ['Infosys', 'JPMorgan Chase (JPMC)', 'Morgan Stanley', 'Veridian Financial', 'Oakridge Health', 'Solis Energy Grid'],
      markets: ['Domestic', 'US', 'UK'],
      mfa: 0,
    },
    {
      id: 'USR-04',
      name: 'Siddharth Verma',
      email: 'siddharth.verma@sylvaeval.com',
      username: 'evaluator',
      role: 'EVALUATOR',
      initials: 'SV',
      phone: '+91 99001 77210',
      timezone: 'Asia/Kolkata',
      depts: ['Backend Engineering', 'Cloud Infrastructure'],
      clients: ['Infosys', 'JPMorgan Chase (JPMC)', 'Veridian Financial', 'Solis Energy Grid'],
      markets: ['Domestic', 'US'],
      mfa: 0,
    },
    {
      id: 'USR-05',
      name: 'Catherine Reed',
      email: 'catherine.reed@sylvaeval.com',
      username: 'finance',
      role: 'FINANCE_AUDITOR',
      initials: 'CR',
      phone: '+44 20 7946 0812',
      timezone: 'Europe/London',
      depts: ['All Departments'],
      clients: ['Infosys', 'JPMorgan Chase (JPMC)', 'Morgan Stanley', 'Veridian Financial', 'Oakridge Health'],
      markets: ['Domestic', 'US', 'UK'],
      mfa: 1,
    },
  ];

  const ensureUserStmt = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, name, email, username, password_hash, role, active, avatar_initials,
      phone, timezone, assigned_departments_json, assigned_teams_json,
      assigned_clients_json, assigned_markets_json, mfa_enabled, last_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const u of corePortalUsers) {
    ensureUserStmt.run(
      u.id,
      u.name,
      u.email,
      u.username,
      defaultPasswordHash,
      u.role,
      u.initials,
      u.phone,
      u.timezone,
      JSON.stringify(u.depts),
      JSON.stringify(['Core Team']),
      JSON.stringify(u.clients),
      JSON.stringify(u.markets),
      u.mfa,
      now,
      now,
      now
    );
  }

  const existingEvalCount = (db.prepare('SELECT COUNT(*) as cnt FROM evaluator_profiles').get() as { cnt: number }).cnt;
  if (existingEvalCount > 0) {
    ensureEvaluatorInviteAndSampleData(db);
    return;
  }

  db.exec('BEGIN IMMEDIATE;');
  try {
    // 1. Default scheduling configuration
    db.prepare(`
      INSERT INTO scheduling_configurations (
        id, buffer_minutes, default_interview_duration_mins,
        skill_weight, experience_weight, preference_weight, availability_weight,
        default_meeting_platform, stt_provider, require_recording_consent,
        conflict_lock, auto_reminder_hours, updated_by, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'CFG-DEFAULT',
      15,
      60,
      40,
      25,
      15,
      20,
      'Zoom',
      'diarized-engine',
      1,
      1,
      24,
      'System Initialization',
      now
    );

    // 2. Skills master
    const masterSkills: Array<[string, string, string]> = [
      ['SK-01', 'Python', 'Backend'],
      ['SK-02', 'Java', 'Backend'],
      ['SK-03', 'JavaScript', 'Frontend'],
      ['SK-04', 'React.js', 'Frontend'],
      ['SK-05', 'Node.js', 'Backend'],
      ['SK-06', 'FastAPI', 'Backend'],
      ['SK-07', 'Django', 'Backend'],
      ['SK-08', 'PostgreSQL', 'Data & AI'],
      ['SK-09', 'MongoDB', 'Data & AI'],
      ['SK-10', 'MySQL', 'Data & AI'],
      ['SK-11', 'AWS', 'Cloud & DevOps'],
      ['SK-12', 'Azure', 'Cloud & DevOps'],
      ['SK-13', 'Docker', 'Cloud & DevOps'],
      ['SK-14', 'Kubernetes', 'Cloud & DevOps'],
      ['SK-15', 'Machine Learning', 'Data & AI'],
      ['SK-16', 'Deep Learning', 'Data & AI'],
      ['SK-17', 'Generative AI', 'Data & AI'],
      ['SK-18', 'Data Engineering', 'Data & AI'],
      ['SK-19', 'Data Science', 'Data & AI'],
      ['SK-20', 'TypeScript', 'Frontend'],
      ['SK-21', 'Spring Boot', 'Backend'],
      ['SK-22', 'Kafka', 'Backend'],
      ['SK-23', 'Terraform', 'Cloud & DevOps'],
      ['SK-24', 'System Design', 'Architecture'],
    ];

    const insertSkillMaster = db.prepare(
      'INSERT INTO skills_master (id, name, category, proficiency_levels_json, active) VALUES (?, ?, ?, ?, 1)'
    );
    for (const [id, name, category] of masterSkills) {
      insertSkillMaster.run(id, name, category, JSON.stringify(['Beginner', 'Intermediate', 'Advanced', 'Expert']));
    }

    // 3. Additional Evaluator Users (core 5 portal users already ensured above)
    const users = [
      {
        id: 'USR-EV02',
        name: 'Priya Subramanian',
        email: 'priya.subramanian@sylvaeval.com',
        username: 'priya.evaluator',
        role: 'EVALUATOR',
        initials: 'PS',
        phone: '+91 98451 60921',
        timezone: 'Asia/Kolkata',
        depts: ['Frontend & Design Systems'],
        clients: ['Infosys', 'Morgan Stanley'],
        markets: ['Domestic', 'UK'],
        mfa: 0,
      },
      {
        id: 'USR-EV03',
        name: 'Marcus Vance',
        email: 'marcus.vance@sylvaeval.com',
        username: 'marcus.evaluator',
        role: 'EVALUATOR',
        initials: 'MV',
        phone: '+1 415 555 0192',
        timezone: 'America/Los_Angeles',
        depts: ['Cloud Infrastructure'],
        clients: ['JPMorgan Chase (JPMC)', 'Veridian Financial'],
        markets: ['US'],
        mfa: 0,
      },
      {
        id: 'USR-EV04',
        name: 'Elena Rostova',
        email: 'elena.rostova@sylvaeval.com',
        username: 'elena.evaluator',
        role: 'EVALUATOR',
        initials: 'ER',
        phone: '+1 212 555 0134',
        timezone: 'America/New_York',
        depts: ['Backend Engineering', 'Data & Analytics'],
        clients: ['JPMorgan Chase (JPMC)', 'Morgan Stanley', 'Oakridge Health'],
        markets: ['US'],
        mfa: 0,
      },
      {
        id: 'USR-EV05',
        name: 'Nikhil Chatterjee',
        email: 'nikhil.chatterjee@sylvaeval.com',
        username: 'nikhil.evaluator',
        role: 'EVALUATOR',
        initials: 'NC',
        phone: '+91 98112 99034',
        timezone: 'Asia/Kolkata',
        depts: ['Data & Analytics'],
        clients: ['Infosys', 'Morgan Stanley'],
        markets: ['Domestic'],
        mfa: 0,
      },
      {
        id: 'USR-EV06',
        name: 'Aisha Khan',
        email: 'aisha.khan@sylvaeval.com',
        username: 'aisha.evaluator',
        role: 'EVALUATOR',
        initials: 'AK',
        phone: '+971 50 555 0142',
        timezone: 'Asia/Dubai',
        depts: ['Backend Engineering'],
        clients: ['Infosys', 'Solis Energy Grid'],
        markets: ['Domestic'],
        mfa: 0,
      },
      {
        id: 'USR-EV07',
        name: 'Oliver Grant',
        email: 'oliver.grant@sylvaeval.com',
        username: 'oliver.evaluator',
        role: 'EVALUATOR',
        initials: 'OG',
        phone: '+44 20 7946 0718',
        timezone: 'Europe/London',
        depts: ['Quality & Security'],
        clients: ['Veridian Financial', 'Morgan Stanley'],
        markets: ['UK', 'US'],
        mfa: 0,
      },
      {
        id: 'USR-EV08',
        name: 'Rina Patel',
        email: 'rina.patel@sylvaeval.com',
        username: 'rina.evaluator',
        role: 'EVALUATOR',
        initials: 'RP',
        phone: '+91 99876 22145',
        timezone: 'Asia/Kolkata',
        depts: ['Data & Analytics'],
        clients: ['Solis Energy Grid', 'Infosys'],
        markets: ['Domestic'],
        mfa: 0,
      },
      {
        id: 'USR-EV09',
        name: 'Kavita Iyer',
        email: 'kavita.iyer@sylvaeval.com',
        username: 'kavita.evaluator',
        role: 'EVALUATOR',
        initials: 'KI',
        phone: '+91 98220 55412',
        timezone: 'Asia/Kolkata',
        depts: ['Cloud Infrastructure'],
        clients: ['Solis Energy Grid', 'Infosys'],
        markets: ['Domestic'],
        mfa: 0,
      },
    ];

    const insertUser = db.prepare(`
      INSERT INTO users (
        id, name, email, username, password_hash, role, active, avatar_initials,
        phone, timezone, assigned_departments_json, assigned_teams_json,
        assigned_clients_json, assigned_markets_json, mfa_enabled, last_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const u of users) {
      insertUser.run(
        u.id,
        u.name,
        u.email,
        u.username,
        defaultPasswordHash,
        u.role,
        u.initials,
        u.phone,
        u.timezone,
        JSON.stringify(u.depts),
        JSON.stringify(['Core Team']),
        JSON.stringify(u.clients),
        JSON.stringify(u.markets),
        u.mfa,
        now,
        now,
        now
      );
    }

    // 4. Evaluator Profiles & Individual Skillsets + Preferences + Weekly Availability
    const evaluatorSeeds = [
      {
        id: 'EV-01',
        userId: 'USR-04',
        employeeId: 'EMP-TE-101',
        name: 'Siddharth Verma',
        email: 'siddharth.verma@sylvaeval.com',
        contactNumber: '+91 99001 77210',
        department: 'Backend Engineering',
        team: 'Distributed Systems',
        market: 'Domestic',
        timezone: 'Asia/Kolkata',
        overallExp: 11,
        expertiseLevel: 'Expert',
        status: 'Available',
        bio: 'Principal backend evaluator specializing in Python APIs, distributed Java systems, PostgreSQL, and AWS.',
        skills: [
          { id: 'ES-01', name: 'Python', cat: 'Backend', exp: 8, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-02', name: 'FastAPI', cat: 'Backend', exp: 5, level: 'Advanced', primary: 1, rank: 2 },
          { id: 'ES-03', name: 'PostgreSQL', cat: 'Data & AI', exp: 6, level: 'Expert', primary: 1, rank: 3 },
          { id: 'ES-04', name: 'Java', cat: 'Backend', exp: 7, level: 'Expert', primary: 0, rank: 4 },
          { id: 'ES-05', name: 'AWS', cat: 'Cloud & DevOps', exp: 4, level: 'Advanced', primary: 0, rank: 5 },
          { id: 'ES-06', name: 'Docker', cat: 'Cloud & DevOps', exp: 5, level: 'Advanced', primary: 0, rank: 6 },
        ],
      },
      {
        id: 'EV-02',
        userId: 'USR-EV02',
        employeeId: 'EMP-TE-102',
        name: 'Priya Subramanian',
        email: 'priya.subramanian@sylvaeval.com',
        contactNumber: '+91 98451 60921',
        department: 'Frontend & Design Systems',
        team: 'Enterprise Web',
        market: 'Domestic',
        timezone: 'Asia/Kolkata',
        overallExp: 9,
        expertiseLevel: 'Expert',
        status: 'Available',
        bio: 'Staff frontend evaluator focused on React.js, TypeScript, JavaScript, and Node.js full-stack engineering.',
        skills: [
          { id: 'ES-07', name: 'React.js', cat: 'Frontend', exp: 7, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-08', name: 'JavaScript', cat: 'Frontend', exp: 9, level: 'Expert', primary: 1, rank: 2 },
          { id: 'ES-09', name: 'TypeScript', cat: 'Frontend', exp: 6, level: 'Expert', primary: 1, rank: 3 },
          { id: 'ES-10', name: 'Node.js', cat: 'Backend', exp: 5, level: 'Advanced', primary: 0, rank: 4 },
          { id: 'ES-11', name: 'MongoDB', cat: 'Data & AI', exp: 4, level: 'Intermediate', primary: 0, rank: 5 },
        ],
      },
      {
        id: 'EV-03',
        userId: 'USR-EV03',
        employeeId: 'EMP-TE-103',
        name: 'Marcus Vance',
        email: 'marcus.vance@sylvaeval.com',
        contactNumber: '+1 415 555 0192',
        department: 'Cloud Infrastructure',
        team: 'Kubernetes & SRE',
        market: 'US',
        timezone: 'America/Los_Angeles',
        overallExp: 13,
        expertiseLevel: 'Expert',
        status: 'Available',
        bio: 'Cloud & Kubernetes architect evaluating AWS, Azure, Docker, Kubernetes, and Terraform platforms.',
        skills: [
          { id: 'ES-12', name: 'Kubernetes', cat: 'Cloud & DevOps', exp: 7, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-13', name: 'AWS', cat: 'Cloud & DevOps', exp: 9, level: 'Expert', primary: 1, rank: 2 },
          { id: 'ES-14', name: 'Docker', cat: 'Cloud & DevOps', exp: 8, level: 'Expert', primary: 1, rank: 3 },
          { id: 'ES-15', name: 'Azure', cat: 'Cloud & DevOps', exp: 5, level: 'Advanced', primary: 0, rank: 4 },
          { id: 'ES-16', name: 'Terraform', cat: 'Cloud & DevOps', exp: 6, level: 'Expert', primary: 0, rank: 5 },
        ],
      },
      {
        id: 'EV-04',
        userId: 'USR-EV04',
        employeeId: 'EMP-TE-104',
        name: 'Elena Rostova',
        email: 'elena.rostova@sylvaeval.com',
        contactNumber: '+1 212 555 0134',
        department: 'Backend Engineering',
        team: 'Core APIs',
        market: 'US',
        timezone: 'America/New_York',
        overallExp: 10,
        expertiseLevel: 'Expert',
        status: 'Available',
        bio: 'Senior Python, FastAPI, Django, and Generative AI evaluator for enterprise financial platforms.',
        skills: [
          { id: 'ES-17', name: 'Python', cat: 'Backend', exp: 9, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-18', name: 'Django', cat: 'Backend', exp: 6, level: 'Expert', primary: 1, rank: 2 },
          { id: 'ES-19', name: 'FastAPI', cat: 'Backend', exp: 4, level: 'Advanced', primary: 1, rank: 3 },
          { id: 'ES-20', name: 'PostgreSQL', cat: 'Data & AI', exp: 7, level: 'Expert', primary: 0, rank: 4 },
          { id: 'ES-21', name: 'Generative AI', cat: 'Data & AI', exp: 3, level: 'Advanced', primary: 0, rank: 5 },
        ],
      },
      {
        id: 'EV-05',
        userId: 'USR-EV05',
        employeeId: 'EMP-TE-105',
        name: 'Nikhil Chatterjee',
        email: 'nikhil.chatterjee@sylvaeval.com',
        contactNumber: '+91 98112 99034',
        department: 'Data & Analytics',
        team: 'AI & Data Engineering',
        market: 'Domestic',
        timezone: 'Asia/Kolkata',
        overallExp: 9,
        expertiseLevel: 'Expert',
        status: 'Unavailable',
        bio: 'Machine Learning, Deep Learning, Generative AI, and Data Engineering evaluator (currently on scheduled leave).',
        skills: [
          { id: 'ES-22', name: 'Machine Learning', cat: 'Data & AI', exp: 7, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-23', name: 'Deep Learning', cat: 'Data & AI', exp: 5, level: 'Advanced', primary: 1, rank: 2 },
          { id: 'ES-24', name: 'Generative AI', cat: 'Data & AI', exp: 3, level: 'Advanced', primary: 1, rank: 3 },
          { id: 'ES-25', name: 'Python', cat: 'Backend', exp: 8, level: 'Expert', primary: 0, rank: 4 },
          { id: 'ES-26', name: 'Data Engineering', cat: 'Data & AI', exp: 6, level: 'Advanced', primary: 0, rank: 5 },
        ],
      },
      {
        id: 'EV-06',
        userId: 'USR-EV06',
        employeeId: 'EMP-TE-106',
        name: 'Aisha Khan',
        email: 'aisha.khan@sylvaeval.com',
        contactNumber: '+971 50 555 0142',
        department: 'Backend Engineering',
        team: 'Distributed Systems',
        market: 'Domestic',
        timezone: 'Asia/Dubai',
        overallExp: 12,
        expertiseLevel: 'Expert',
        status: 'Available',
        bio: 'Distributed systems architect focused on Java, Spring Boot, Kafka, microservices, and system design.',
        skills: [
          { id: 'ES-27', name: 'Java', cat: 'Backend', exp: 10, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-28', name: 'Spring Boot', cat: 'Backend', exp: 9, level: 'Expert', primary: 1, rank: 2 },
          { id: 'ES-29', name: 'Kafka', cat: 'Backend', exp: 7, level: 'Expert', primary: 1, rank: 3 },
          { id: 'ES-30', name: 'System Design', cat: 'Architecture', exp: 8, level: 'Expert', primary: 0, rank: 4 },
        ],
      },
      {
        id: 'EV-07',
        userId: 'USR-EV07',
        employeeId: 'EMP-TE-107',
        name: 'Oliver Grant',
        email: 'oliver.grant@sylvaeval.com',
        contactNumber: '+44 20 7946 0718',
        department: 'Quality & Security',
        team: 'AppSec',
        market: 'UK',
        timezone: 'Europe/London',
        overallExp: 14,
        expertiseLevel: 'Expert',
        status: 'Available',
        bio: 'Application security and cloud IAM evaluator specializing in OWASP, OAuth, penetration testing, and Python.',
        skills: [
          { id: 'ES-31', name: 'OWASP', cat: 'Security', exp: 10, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-32', name: 'OAuth 2.0', cat: 'Security', exp: 8, level: 'Expert', primary: 1, rank: 2 },
          { id: 'ES-33', name: 'Cloud Security', cat: 'Security', exp: 9, level: 'Expert', primary: 1, rank: 3 },
          { id: 'ES-34', name: 'Python', cat: 'Backend', exp: 6, level: 'Advanced', primary: 0, rank: 4 },
        ],
      },
      {
        id: 'EV-08',
        userId: 'USR-EV08',
        employeeId: 'EMP-TE-108',
        name: 'Rina Patel',
        email: 'rina.patel@sylvaeval.com',
        contactNumber: '+91 99876 22145',
        department: 'Data & Analytics',
        team: 'Data Warehousing',
        market: 'Domestic',
        timezone: 'Asia/Kolkata',
        overallExp: 10,
        expertiseLevel: 'Expert',
        status: 'Available',
        bio: 'Data engineering evaluator with expertise in Snowflake, Spark, SQL, dbt, and Python pipelines.',
        skills: [
          { id: 'ES-35', name: 'Snowflake', cat: 'Data & AI', exp: 7, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-36', name: 'Spark', cat: 'Data & AI', exp: 8, level: 'Expert', primary: 1, rank: 2 },
          { id: 'ES-37', name: 'dbt', cat: 'Data & AI', exp: 5, level: 'Advanced', primary: 1, rank: 3 },
          { id: 'ES-38', name: 'Python', cat: 'Backend', exp: 7, level: 'Expert', primary: 0, rank: 4 },
        ],
      },
      {
        id: 'EV-09',
        userId: 'USR-EV09',
        employeeId: 'EMP-TE-109',
        name: 'Kavita Iyer',
        email: 'kavita.iyer@sylvaeval.com',
        contactNumber: '+91 98220 55412',
        department: 'Cloud Infrastructure',
        team: 'DevOps Automation',
        market: 'Domestic',
        timezone: 'Asia/Kolkata',
        overallExp: 10,
        expertiseLevel: 'Expert',
        status: 'Available',
        bio: 'Cloud DevOps evaluator for AWS, Terraform, Docker, Ansible, Linux, and GitHub Actions.',
        skills: [
          { id: 'ES-39', name: 'AWS', cat: 'Cloud & DevOps', exp: 8, level: 'Expert', primary: 1, rank: 1 },
          { id: 'ES-40', name: 'Terraform', cat: 'Cloud & DevOps', exp: 7, level: 'Expert', primary: 1, rank: 2 },
          { id: 'ES-41', name: 'Docker', cat: 'Cloud & DevOps', exp: 6, level: 'Advanced', primary: 1, rank: 3 },
          { id: 'ES-42', name: 'GitHub Actions', cat: 'Cloud & DevOps', exp: 5, level: 'Advanced', primary: 0, rank: 4 },
        ],
      },
    ];

    const insertEvaluator = db.prepare(`
      INSERT INTO evaluator_profiles (
        id, user_id, employee_id, name, email, contact_number, department, team, market, timezone,
        overall_experience_years, expertise_level, working_days_json, working_hours_start, working_hours_end,
        availability_status, max_weekly_load, current_load, rate_per_evaluation, currency, rating,
        completed_count, bio, timesheet_access, timesheet_access_updated_by, timesheet_access_updated_at,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertEvalSkill = db.prepare(`
      INSERT INTO evaluator_skillsets (
        id, evaluator_id, skill_name, category, experience_years, expertise_level, is_primary, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertSkillPref = db.prepare(`
      INSERT INTO skillset_preferences (id, evaluator_id, skillset_id, preference_rank, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    const insertWeeklyAvail = db.prepare(`
      INSERT INTO evaluator_availability (id, evaluator_id, day_of_week, start_time, end_time, is_available, timezone, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const ev of evaluatorSeeds) {
      insertEvaluator.run(
        ev.id,
        ev.userId,
        ev.employeeId,
        ev.name,
        ev.email,
        ev.contactNumber,
        ev.department,
        ev.team,
        ev.market,
        ev.timezone,
        ev.overallExp,
        ev.expertiseLevel,
        JSON.stringify(WORKING_DAYS),
        '09:30',
        '18:30',
        ev.status,
        8,
        ev.id === 'EV-01' ? 2 : 1,
        ev.market === 'Domestic' ? 3500 : 125,
        ev.market === 'Domestic' ? 'INR' : 'USD',
        4.9,
        ev.id === 'EV-01' ? 64 : 40,
        ev.bio,
        'write',
        'Meera Nair',
        now,
        now,
        now
      );

      for (const sk of ev.skills) {
        insertEvalSkill.run(sk.id, ev.id, sk.name, sk.cat, sk.exp, sk.level, sk.primary, now, now);
        insertSkillPref.run(`PREF-${sk.id}`, ev.id, sk.id, sk.rank, now);
      }

      for (const day of ALL_DAYS) {
        const isWorking = WORKING_DAYS.includes(day);
        insertWeeklyAvail.run(
          `WKD-${ev.id}-${day.slice(0, 3).toUpperCase()}`,
          ev.id,
          day,
          '09:30',
          '18:30',
          isWorking ? 1 : 0,
          ev.timezone,
          now
        );
      }
    }

    // Seed explicit availability & blocked slots
    const insertSlot = db.prepare(`
      INSERT INTO evaluator_blocked_slots (
        id, evaluator_id, title, slot_type, start_iso, end_iso, recurring, timezone, evaluation_id, reason, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertSlot.run('AV-01', 'EV-01', 'Morning Evaluation Window', 'available', '2026-12-11T04:00:00.000Z', '2026-12-11T08:00:00.000Z', 'none', 'Asia/Kolkata', null, 'Open for backend interviews', 'Siddharth Verma', now);
    insertSlot.run('AV-02', 'EV-01', 'Afternoon Evaluation Window', 'available', '2026-12-12T04:00:00.000Z', '2026-12-12T12:00:00.000Z', 'none', 'Asia/Kolkata', null, 'Open for Python/FastAPI panels', 'Siddharth Verma', now);
    insertSlot.run('AV-03', 'EV-01', 'Team Architecture Sync (Blocked)', 'unavailable', '2026-12-14T09:00:00.000Z', '2026-12-14T11:00:00.000Z', 'none', 'Asia/Kolkata', null, 'Internal sprint review', 'Siddharth Verma', now);
    insertSlot.run('AV-04', 'EV-05', 'Annual Leave', 'leave', '2026-12-10T00:00:00.000Z', '2026-12-18T23:59:00.000Z', 'none', 'Asia/Kolkata', null, 'Approved annual leave', 'Nikhil Chatterjee', now);

    // 5. Clients (including Infosys, JPMorgan Chase (JPMC), Morgan Stanley)
    const clientSeeds = [
      { id: 'CL-01', name: 'Infosys', market: 'Domestic', industry: 'IT Services & Consulting', manager: 'Meera Nair', email: 'talent-ops@infosys.example', active: 1, roles: 12 },
      { id: 'CL-02', name: 'JPMorgan Chase (JPMC)', market: 'US', industry: 'Investment Banking & FinTech', manager: 'Meera Nair', email: 'tech-panels@jpmc.example', active: 1, roles: 9 },
      { id: 'CL-03', name: 'Morgan Stanley', market: 'US', industry: 'Financial Services', manager: 'Meera Nair', email: 'eng-hiring@morganstanley.example', active: 1, roles: 7 },
      { id: 'CL-04', name: 'Veridian Financial', market: 'US', industry: 'FinTech', manager: 'Meera Nair', email: 'hiring@veridian.example', active: 1, roles: 5 },
      { id: 'CL-05', name: 'Solis Energy Grid', market: 'Domestic', industry: 'CleanTech', manager: 'Meera Nair', email: 'tech@solisgrid.example', active: 1, roles: 4 },
    ];
    const insertClient = db.prepare(`
      INSERT INTO clients (id, name, market, industry, account_manager, contact_email, active, active_roles, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of clientSeeds) {
      insertClient.run(c.id, c.name, c.market, c.industry, c.manager, c.email, c.active, c.roles, now, now);
    }

    // 6. Candidates & Required Skillsets
    const candidateSeeds = [
      {
        id: 'CND-2026-001',
        name: 'Aarav Kulkarni',
        email: 'aarav.kulkarni@example-candidate.org',
        phone: '+91 98101 44512',
        position: 'Senior Python & FastAPI Engineer',
        clientId: 'CL-01',
        clientName: 'Infosys',
        dept: 'Backend Engineering',
        team: 'Core APIs',
        market: 'Domestic',
        reqExp: 5,
        duration: 60,
        prefDate: '2026-12-12',
        prefTime: '10:00',
        jd: 'Design and build low-latency Python/FastAPI microservices backed by PostgreSQL and Docker on AWS.',
        resumeName: 'Aarav_Kulkarni_Resume.pdf',
        resumeText: '6 years of Python backend development, 4 years FastAPI, 5 years PostgreSQL, Docker & AWS.',
        status: 'Evaluation Requested',
        company: 'GridPulse Labs',
        location: 'Bengaluru, IN',
        primarySkills: ['Python', 'FastAPI'],
        secondarySkills: ['PostgreSQL', 'Docker', 'AWS'],
      },
      {
        id: 'CND-2026-002',
        name: 'Sophia Alvarez',
        email: 'sophia.alvarez@example-candidate.org',
        phone: '+1 212 555 0188',
        position: 'Lead React & Node.js Engineer',
        clientId: 'CL-02',
        clientName: 'JPMorgan Chase (JPMC)',
        dept: 'Frontend & Design Systems',
        team: 'Enterprise Web',
        market: 'US',
        reqExp: 6,
        duration: 60,
        prefDate: '2026-12-12',
        prefTime: '14:00',
        jd: 'Lead modern trading portal UI in React.js and TypeScript with Node.js BFF services.',
        resumeName: 'Sophia_Alvarez_Resume.pdf',
        resumeText: '7 years React.js & JavaScript, 5 years TypeScript, 4 years Node.js.',
        status: 'Scheduled',
        company: 'MedCore Systems',
        location: 'New York, US',
        primarySkills: ['React.js', 'JavaScript'],
        secondarySkills: ['TypeScript', 'Node.js'],
      },
      {
        id: 'CND-2026-003',
        name: 'Liam Henderson',
        email: 'liam.henderson@example-candidate.org',
        phone: '+1 415 555 0175',
        position: 'Principal Cloud & Kubernetes Architect',
        clientId: 'CL-03',
        clientName: 'Morgan Stanley',
        dept: 'Cloud Infrastructure',
        team: 'Kubernetes & SRE',
        market: 'US',
        reqExp: 7,
        duration: 60,
        prefDate: '2026-12-13',
        prefTime: '17:00',
        jd: 'Architect multi-cluster Kubernetes and AWS/Azure hybrid cloud deployments with Terraform.',
        resumeName: 'Liam_Henderson_Resume.pdf',
        resumeText: '8 years AWS & Docker, 6 years Kubernetes, 4 years Azure.',
        status: 'Pending Assignment',
        company: 'ClearBridge Cloud',
        location: 'Austin, US',
        primarySkills: ['Kubernetes', 'AWS'],
        secondarySkills: ['Docker', 'Azure'],
      },
      {
        id: 'CND-2026-004',
        name: 'Rohan Malhotra',
        email: 'rohan.malhotra@example-candidate.org',
        phone: '+91 98202 88321',
        position: 'Staff Python Backend Engineer',
        clientId: 'CL-01',
        clientName: 'Infosys',
        dept: 'Backend Engineering',
        team: 'Distributed Systems',
        market: 'Domestic',
        reqExp: 6,
        duration: 60,
        prefDate: '2026-12-11',
        prefTime: '10:00',
        jd: 'High-throughput Python/FastAPI financial telemetry services and PostgreSQL optimization.',
        resumeName: 'Rohan_Malhotra_Resume.pdf',
        resumeText: '7 years Python, 5 years PostgreSQL, 4 years FastAPI.',
        status: 'Completed',
        company: 'RouteIQ',
        location: 'Hyderabad, IN',
        primarySkills: ['Python', 'PostgreSQL'],
        secondarySkills: ['FastAPI', 'AWS'],
      },
      {
        id: 'CND-2026-005',
        name: 'Neha Deshpande',
        email: 'neha.deshpande@example-candidate.org',
        phone: '+91 98765 12345',
        position: 'Staff Frontend Engineer',
        clientId: 'CL-04',
        clientName: 'Veridian Financial',
        dept: 'Frontend & Design Systems',
        team: 'Enterprise Web',
        market: 'Domestic',
        reqExp: 8,
        duration: 60,
        prefDate: '2026-12-14',
        prefTime: '11:00',
        jd: 'Build accessible enterprise React interfaces, reusable design systems, and GraphQL integrations.',
        resumeName: 'Neha_Deshpande_Resume.pdf',
        resumeText: '9 years React.js, 7 years TypeScript, 5 years GraphQL and design systems.',
        status: 'Evaluation Requested',
        company: 'FinStack Technologies',
        location: 'Pune, IN',
        primarySkills: ['React.js', 'TypeScript'],
        secondarySkills: ['JavaScript', 'GraphQL'],
      },
      {
        id: 'CND-2026-006',
        name: 'Ishita Sengupta',
        email: 'ishita.sengupta@example-candidate.org',
        phone: '+91 98980 22561',
        position: 'DevOps Lead',
        clientId: 'CL-05',
        clientName: 'Solis Energy Grid',
        dept: 'Cloud Infrastructure',
        team: 'DevOps Automation',
        market: 'Domestic',
        reqExp: 7,
        duration: 60,
        prefDate: '2026-12-15',
        prefTime: '15:00',
        jd: 'Lead AWS cloud automation with Terraform, Docker, Linux, and CI/CD governance.',
        resumeName: 'Ishita_Sengupta_Resume.pdf',
        resumeText: '8 years AWS, 6 years Terraform, 5 years Docker and GitHub Actions.',
        status: 'Pending Assignment',
        company: 'VoltGrid India',
        location: 'Mumbai, IN',
        primarySkills: ['AWS', 'Terraform'],
        secondarySkills: ['Docker', 'GitHub Actions'],
      },
      {
        id: 'CND-2026-007',
        name: 'Maya Srinivasan',
        email: 'maya.srinivasan@example-candidate.org',
        phone: '+91 98420 66152',
        position: 'Senior React Engineer',
        clientId: 'CL-05',
        clientName: 'Solis Energy Grid',
        dept: 'Frontend & Design Systems',
        team: 'Enterprise Web',
        market: 'Domestic',
        reqExp: 6,
        duration: 45,
        prefDate: '2026-12-16',
        prefTime: '10:30',
        jd: 'Implement scalable React.js and Next.js applications with accessibility and performance testing.',
        resumeName: 'Maya_Srinivasan_Resume.pdf',
        resumeText: '7 years React.js, 5 years Next.js, 4 years TypeScript.',
        status: 'Scheduled',
        company: 'Solaris Soft',
        location: 'Chennai, IN',
        primarySkills: ['React.js', 'TypeScript'],
        secondarySkills: ['JavaScript', 'Node.js'],
      },
      {
        id: 'CND-2026-008',
        name: 'Anjali Krishnan',
        email: 'anjali.krishnan@example-candidate.org',
        phone: '+91 97770 54113',
        position: 'Analytics Engineer',
        clientId: 'CL-05',
        clientName: 'Solis Energy Grid',
        dept: 'Data & Analytics',
        team: 'BI Engineering',
        market: 'Domestic',
        reqExp: 5,
        duration: 60,
        prefDate: '2026-12-17',
        prefTime: '14:00',
        jd: 'Build data models and Python pipelines using Snowflake, dbt, Spark, and SQL.',
        resumeName: 'Anjali_Krishnan_Resume.pdf',
        resumeText: '5 years SQL, 4 years Python, 3 years Snowflake and dbt.',
        status: 'Evaluation Requested',
        company: 'GreenPulse Data',
        location: 'Kochi, IN',
        primarySkills: ['Python', 'Snowflake'],
        secondarySkills: ['dbt', 'Spark'],
      },
      {
        id: 'CND-2026-009',
        name: 'Devansh Joshi',
        email: 'devansh.joshi@example-candidate.org',
        phone: '+91 98110 77644',
        position: 'Backend Microservices Lead',
        clientId: 'CL-01',
        clientName: 'Infosys',
        dept: 'Backend Engineering',
        team: 'Distributed Systems',
        market: 'Domestic',
        reqExp: 9,
        duration: 90,
        prefDate: '2026-12-18',
        prefTime: '16:00',
        jd: 'Architect resilient Java microservices using Spring Boot, Kafka, PostgreSQL, and distributed system patterns.',
        resumeName: 'Devansh_Joshi_Resume.pdf',
        resumeText: '10 years Java, 8 years Spring Boot, 7 years Kafka and microservices.',
        status: 'Pending Assignment',
        company: 'SwiftFreight',
        location: 'Bengaluru, IN',
        primarySkills: ['Java', 'Spring Boot'],
        secondarySkills: ['Kafka', 'System Design'],
      },
      {
        id: 'CND-2026-010',
        name: 'Ethan Morales',
        email: 'ethan.morales@example-candidate.org',
        phone: '+1 312 555 0199',
        position: 'Cloud Security Architect',
        clientId: 'CL-04',
        clientName: 'Veridian Financial',
        dept: 'Quality & Security',
        team: 'AppSec',
        market: 'US',
        reqExp: 11,
        duration: 60,
        prefDate: '2026-12-19',
        prefTime: '13:00',
        jd: 'Lead application security reviews, IAM threat models, OAuth implementation, and OWASP assessments.',
        resumeName: 'Ethan_Morales_Resume.pdf',
        resumeText: '12 years security engineering, 8 years IAM and OAuth 2.0, 6 years cloud security.',
        status: 'Evaluation Requested',
        company: 'Vanguard Care',
        location: 'Chicago, US',
        primarySkills: ['Cloud Security', 'OAuth 2.0'],
        secondarySkills: ['OWASP', 'Python'],
      },
    ];

    const insertCandidate = db.prepare(`
      INSERT INTO candidates (
        id, name, email, phone, applied_position, client_id, client_name, department, team, market,
        required_experience_years, interview_duration_mins, preferred_date, preferred_time,
        job_description, resume_name, resume_text, evaluation_status, current_company, notice_period,
        location, summary, recruiter_id, recruiter_name, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const insertCandSkill = db.prepare(`
      INSERT INTO candidate_required_skillsets (id, candidate_id, skill_name, is_primary, min_experience_years)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const c of candidateSeeds) {
      insertCandidate.run(
        c.id,
        c.name,
        c.email,
        c.phone,
        c.position,
        c.clientId,
        c.clientName,
        c.dept,
        c.team,
        c.market,
        c.reqExp,
        c.duration,
        c.prefDate,
        c.prefTime,
        c.jd,
        c.resumeName,
        c.resumeText,
        c.status,
        c.company,
        '30 Days',
        c.location,
        c.resumeText,
        'USR-03',
        'Meera Nair',
        now,
        now
      );
      let sIdx = 1;
      for (const s of c.primarySkills) {
        insertCandSkill.run(`CS-${c.id}-${sIdx++}`, c.id, s, 1, c.reqExp);
      }
      for (const s of c.secondarySkills) {
        insertCandSkill.run(`CS-${c.id}-${sIdx++}`, c.id, s, 0, Math.max(1, c.reqExp - 2));
      }
    }

    // 7. Interview Schedules + Calendar Events + Sample Transcript
    const insertInterview = db.prepare(`
      INSERT INTO interview_schedules (
        id, candidate_id, evaluator_id, client_id, applied_position, required_skills_json,
        required_experience_years, duration_mins, scheduled_start, scheduled_end,
        buffer_mins, buffer_end, timezone, meeting_platform, meeting_link, meeting_external_id,
        status, instructions, notes, priority, workflow_step_index, requested_at, started_at, completed_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertCalEvent = db.prepare(`
      INSERT INTO calendar_events (
        id, interview_id, evaluator_id, client_id, client_name, title, event_type,
        start_iso, end_iso, status, meeting_platform, meeting_link, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertTranscript = db.prepare(`
      INSERT INTO interview_transcripts (
        id, interview_id, candidate_id, evaluator_id, provider, status, consent_obtained,
        consent_timestamp, raw_utterances_json, summary_notes, edit_history_json, created_at, updated_at, finalized_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    // Unassigned request for Aarav Kulkarni (ready for Matching & Assignment!)
    insertInterview.run(
      'INT-2026-001',
      'CND-2026-001',
      null,
      'CL-01',
      'Senior Python & FastAPI Engineer',
      JSON.stringify(['Python', 'FastAPI', 'PostgreSQL', 'Docker', 'AWS']),
      5,
      60,
      null,
      null,
      15,
      null,
      'Asia/Kolkata',
      null,
      null,
      null,
      'Evaluation Requested',
      'Evaluate Python concurrency, FastAPI dependency injection, PostgreSQL indexing, and AWS deployment tradeoffs.',
      '',
      'Priority',
      1,
      now,
      null,
      null,
      now
    );

    // Unassigned request for Liam Henderson
    insertInterview.run(
      'INT-2026-003',
      'CND-2026-003',
      null,
      'CL-03',
      'Principal Cloud & Kubernetes Architect',
      JSON.stringify(['Kubernetes', 'AWS', 'Docker', 'Azure']),
      7,
      60,
      null,
      null,
      15,
      null,
      'America/Los_Angeles',
      null,
      null,
      null,
      'Pending Assignment',
      'Assess multi-region Kubernetes cluster security, ingress, and hybrid AWS/Azure networking.',
      '',
      'Urgent',
      2,
      now,
      null,
      null,
      now
    );

    insertInterview.run(
      'INT-2026-005',
      'CND-2026-005',
      null,
      'CL-04',
      'Staff Frontend Engineer',
      JSON.stringify(['React.js', 'TypeScript', 'JavaScript', 'GraphQL']),
      8,
      60,
      null,
      null,
      15,
      null,
      'Asia/Kolkata',
      null,
      null,
      null,
      'Evaluation Requested',
      'Evaluate React architecture, TypeScript design patterns, accessibility, and GraphQL state handling.',
      '',
      'Standard',
      1,
      now,
      null,
      null,
      now
    );

    insertInterview.run(
      'INT-2026-006',
      'CND-2026-006',
      null,
      'CL-05',
      'DevOps Lead',
      JSON.stringify(['AWS', 'Terraform', 'Docker', 'GitHub Actions']),
      7,
      60,
      null,
      null,
      15,
      null,
      'Asia/Kolkata',
      null,
      null,
      null,
      'Pending Assignment',
      'Assess AWS architecture, Terraform modules, CI/CD security, and Docker operational practices.',
      '',
      'Priority',
      2,
      now,
      null,
      null,
      now
    );

    insertInterview.run(
      'INT-2026-008',
      'CND-2026-008',
      null,
      'CL-05',
      'Analytics Engineer',
      JSON.stringify(['Python', 'Snowflake', 'dbt', 'Spark']),
      5,
      60,
      null,
      null,
      15,
      null,
      'Asia/Kolkata',
      null,
      null,
      null,
      'Evaluation Requested',
      'Evaluate analytics modeling, dbt transformations, SQL optimization, and Spark/Python pipelines.',
      '',
      'Standard',
      1,
      now,
      null,
      null,
      now
    );

    insertInterview.run(
      'INT-2026-009',
      'CND-2026-009',
      null,
      'CL-01',
      'Backend Microservices Lead',
      JSON.stringify(['Java', 'Spring Boot', 'Kafka', 'System Design']),
      9,
      90,
      null,
      null,
      15,
      null,
      'Asia/Kolkata',
      null,
      null,
      null,
      'Pending Assignment',
      'Assess distributed architecture, Spring Boot observability, Kafka delivery guarantees, and system design.',
      '',
      'Urgent',
      2,
      now,
      null,
      null,
      now
    );

    insertInterview.run(
      'INT-2026-010',
      'CND-2026-010',
      null,
      'CL-04',
      'Cloud Security Architect',
      JSON.stringify(['Cloud Security', 'OAuth 2.0', 'OWASP', 'Python']),
      11,
      60,
      null,
      null,
      15,
      null,
      'America/Chicago',
      null,
      null,
      null,
      'Evaluation Requested',
      'Assess identity architecture, OAuth/OIDC flows, threat modeling, OWASP controls, and cloud security.',
      '',
      'Priority',
      1,
      now,
      null,
      null,
      now
    );

    // Scheduled interview for Sophia Alvarez with Priya Subramanian (EV-02)
    insertInterview.run(
      'INT-2026-002',
      'CND-2026-002',
      'EV-02',
      'CL-02',
      'Lead React & Node.js Engineer',
      JSON.stringify(['React.js', 'JavaScript', 'TypeScript', 'Node.js']),
      6,
      60,
      '2026-12-12T10:00:00.000Z',
      '2026-12-12T11:00:00.000Z',
      15,
      '2026-12-12T11:15:00.000Z',
      'Asia/Kolkata',
      'Zoom',
      null,
      null,
      'Scheduled',
      'Assess React rendering optimization, TypeScript type narrowing, and Node.js event loop internals.',
      '',
      'Standard',
      4,
      now,
      null,
      null,
      now
    );

    insertInterview.run(
      'INT-2026-007',
      'CND-2026-007',
      'EV-02',
      'CL-05',
      'Senior React Engineer',
      JSON.stringify(['React.js', 'TypeScript', 'JavaScript', 'Node.js']),
      6,
      45,
      '2026-12-16T05:00:00.000Z',
      '2026-12-16T05:45:00.000Z',
      15,
      '2026-12-16T06:00:00.000Z',
      'Asia/Kolkata',
      'Microsoft Teams',
      null,
      null,
      'Scheduled',
      'Evaluate React rendering, Next.js routing, accessibility, performance, and frontend testing.',
      '',
      'Standard',
      4,
      now,
      null,
      null,
      now
    );

    db.prepare(`
      INSERT INTO meeting_integrations (
        id, interview_id, platform, provider_status, external_meeting_id, join_url, host_url,
        passcode, is_manual_fallback, error_message, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'MTG-002',
      'INT-2026-002',
      'Zoom',
      'Not Configured',
      null,
      null,
      null,
      null,
      0,
      'Zoom OAuth credentials (ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET) are not configured. Use manual meeting link fallback or configure Zoom OAuth.',
      'Meera Nair',
      now,
      now
    );

    insertCalEvent.run(
      'CAL-002-INT',
      'INT-2026-002',
      'EV-02',
      'CL-02',
      'JPMorgan Chase (JPMC)',
      'Sophia Alvarez — JPMorgan Chase (JPMC)',
      'interview',
      '2026-12-12T10:00:00.000Z',
      '2026-12-12T11:00:00.000Z',
      'Scheduled',
      'Zoom',
      null,
      now,
      now
    );
    insertCalEvent.run(
      'CAL-002-BUF',
      'INT-2026-002',
      'EV-02',
      'CL-02',
      'JPMorgan Chase (JPMC)',
      'Buffer Period (15m) — JPMorgan Chase (JPMC)',
      'buffer',
      '2026-12-12T11:00:00.000Z',
      '2026-12-12T11:15:00.000Z',
      'Buffer',
      null,
      null,
      now,
      now
    );
    insertSlot.run(
      'BK-002',
      'EV-02',
      'Booked: Sophia Alvarez (JPMorgan Chase (JPMC))',
      'booked',
      '2026-12-12T10:00:00.000Z',
      '2026-12-12T11:15:00.000Z',
      'none',
      'Asia/Kolkata',
      'INT-2026-002',
      'Interview + 15m buffer',
      'Meera Nair',
      now
    );

    insertTranscript.run(
      'TR-2026-002',
      'INT-2026-002',
      'CND-2026-002',
      'EV-02',
      'diarized-engine',
      'Draft Review',
      1,
      '2026-12-12T10:00:10.000Z',
      JSON.stringify([
        { speakerRole: 'evaluator', speakerName: 'Priya Subramanian', text: 'How would you optimize React rendering for a large trading dashboard?', startTime: '00:02:10', endTime: '00:02:18' },
        { speakerRole: 'candidate', speakerName: 'Sophia Alvarez', text: 'I would start with profiling, isolate expensive components, memoize only stable boundaries, virtualize long lists, and move derived calculations outside render where possible.', startTime: '00:02:19', endTime: '00:03:05' },
        { speakerRole: 'evaluator', speakerName: 'Priya Subramanian', text: 'How does React reconciliation handle changing component types?', startTime: '00:05:20', endTime: '00:05:28' },
        { speakerRole: 'candidate', speakerName: 'Sophia Alvarez', text: 'React treats a component type change as a replacement and tears down the old subtree before mounting the new one.', startTime: '00:05:29', endTime: '00:05:55' },
        { speakerRole: 'evaluator', speakerName: 'Priya Subramanian', text: 'Explain the tradeoffs of server-side rendering and client-side rendering.', startTime: '00:08:05', endTime: '00:08:15' },
        { speakerRole: 'candidate', speakerName: 'Sophia Alvarez', text: 'SSR improves initial content and SEO but adds server cost and hydration complexity, while CSR reduces server rendering load but may have slower first meaningful paint.', startTime: '00:08:16', endTime: '00:09:02' },
      ]),
      'Candidate demonstrated strong React profiling and rendering knowledge. Follow-up SSR tradeoff analysis was complete.',
      JSON.stringify([
        { target: 'Question', questionId: 'TQ-002-1', questionNumber: '1', previousText: 'How would you optimize React rendering?', newText: 'How would you optimize React rendering for a large trading dashboard?', editedBy: 'Priya Subramanian', editedAt: '2026-12-12T10:12:00.000Z' }
      ]),
      now,
      now,
      null
    );

    insertTranscript.run(
      'TR-2026-001',
      'INT-2026-001',
      'CND-2026-001',
      null,
      'diarized-engine',
      'Draft Review',
      1,
      '2026-12-12T10:02:10.000Z',
      JSON.stringify([
        { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'How would you design a FastAPI service for high-throughput traffic?', startTime: '00:01:30', endTime: '00:01:38' },
        { speakerRole: 'candidate', speakerName: 'Aarav Kulkarni', text: 'I would use async endpoints, connection pooling, bounded worker pools, caching for hot reads, and structured observability from the start.', startTime: '00:01:39', endTime: '00:02:30' },
        { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'Explain how you would tune a PostgreSQL query.', startTime: '00:04:10', endTime: '00:04:18' },
        { speakerRole: 'candidate', speakerName: 'Aarav Kulkarni', text: 'Use EXPLAIN ANALYZE, identify scan or join bottlenecks, validate data distribution, and add focused indexes without over-indexing writes.', startTime: '00:04:19', endTime: '00:05:05' }
      ]),
      'Candidate showed strong FastAPI concurrency and database tuning fundamentals.',
      '[]',
      now,
      now,
      null
    );

    insertTranscript.run(
      'TR-2026-005',
      'INT-2026-005',
      'CND-2026-005',
      null,
      'diarized-engine',
      'Pending',
      0,
      null,
      '[]',
      '',
      '[]',
      now,
      now,
      null
    );

    insertTranscript.run(
      'TR-2026-007',
      'INT-2026-007',
      'CND-2026-007',
      'EV-02',
      'diarized-engine',
      'In Progress',
      1,
      '2026-12-16T05:02:00.000Z',
      JSON.stringify([
        { speakerRole: 'evaluator', speakerName: 'Priya Subramanian', text: 'How do you prevent unnecessary re-renders in a React application?', startTime: '00:01:05', endTime: '00:01:14' },
        { speakerRole: 'candidate', speakerName: 'Maya Srinivasan', text: 'I profile first, then stabilize props and state boundaries, use memoization selectively, virtualize long lists, and avoid creating unstable callbacks inside render.', startTime: '00:01:15', endTime: '00:02:00' },
        { speakerRole: 'evaluator', speakerName: 'Priya Subramanian', text: 'Describe the benefits and risks of React Suspense.', startTime: '00:03:30', endTime: '00:03:38' },
        { speakerRole: 'candidate', speakerName: 'Maya Srinivasan', text: 'Suspense gives a declarative loading boundary and can coordinate resource readiness, but it requires careful fallback UX and server or data integration planning.', startTime: '00:03:39', endTime: '00:04:20' }
      ]),
      'Live interview transcript in progress.',
      '[]',
      now,
      now,
      null
    );

    // Completed interview for Rohan Malhotra with Siddharth Verma (EV-01) + Full Structured Q&A Transcript
    insertInterview.run(
      'INT-2026-004',
      'CND-2026-004',
      'EV-01',
      'CL-01',
      'Staff Python Backend Engineer',
      JSON.stringify(['Python', 'PostgreSQL', 'FastAPI', 'AWS']),
      6,
      60,
      '2026-12-11T04:30:00.000Z',
      '2026-12-11T05:30:00.000Z',
      15,
      '2026-12-11T05:45:00.000Z',
      'Asia/Kolkata',
      'Microsoft Teams',
      null,
      null,
      'Completed',
      'Deep-dive on Python internals, REST API design, concurrency, and PostgreSQL performance tuning.',
      'Strong systems fundamentals; concise explanation of Python GIL vs multiprocessing.',
      'Standard',
      12,
      now,
      '2026-12-11T04:30:00.000Z',
      '2026-12-11T05:28:00.000Z',
      now
    );

    insertCalEvent.run(
      'CAL-004-INT',
      'INT-2026-004',
      'EV-01',
      'CL-01',
      'Infosys',
      'Rohan Malhotra — Infosys',
      'interview',
      '2026-12-11T04:30:00.000Z',
      '2026-12-11T05:30:00.000Z',
      'Completed',
      'Microsoft Teams',
      null,
      now,
      now
    );

    insertTranscript.run(
      'TR-2026-004',
      'INT-2026-004',
      'CND-2026-004',
      'EV-01',
      'diarized-engine',
      'Finalized',
      1,
      '2026-12-11T04:30:10.000Z',
      JSON.stringify([
        { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'Explain the difference between Python lists and tuples.', startTime: '00:01:10', endTime: '00:01:18' },
        { speakerRole: 'candidate', speakerName: 'Rohan Malhotra', text: 'Lists are mutable sequences allowing in-place updates, whereas tuples are immutable, hashable when elements are hashable, and generally more memory-efficient.', startTime: '00:01:19', endTime: '00:01:48' },
        { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'What is a REST API?', startTime: '00:03:20', endTime: '00:03:25' },
        { speakerRole: 'candidate', speakerName: 'Rohan Malhotra', text: 'REST API is an architectural style for designing stateless networked applications over HTTP resources.', startTime: '00:03:26', endTime: '00:03:52' },
        { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'What HTTP methods are commonly used in REST APIs?', startTime: '00:04:05', endTime: '00:04:12' },
        { speakerRole: 'candidate', speakerName: 'Rohan Malhotra', text: 'GET, POST, PUT, PATCH, and DELETE, with idempotency guarantees on GET, PUT, and DELETE.', startTime: '00:04:13', endTime: '00:04:40' },
        { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'Explain the difference between multiprocessing and multithreading in Python.', startTime: '00:05:45', endTime: '00:05:54' },
        { speakerRole: 'candidate', speakerName: 'Rohan Malhotra', text: 'Multiprocessing spawns separate OS processes each with its own Python interpreter and memory space bypassing the GIL for CPU-bound work, while multithreading runs threads within one process and suits I/O-bound workloads.', startTime: '00:05:55', endTime: '00:06:35' },
      ]),
      'Candidate answered all primary and follow-up questions thoroughly.',
      '[]',
      now,
      now,
      '2026-12-11T05:32:00.000Z'
    );

    const insertQ = db.prepare(`
      INSERT INTO transcript_questions (
        id, transcript_id, parent_question_id, question_number, display_order,
        question_text, question_timestamp, speaker_name, status, original_text, is_edited, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `);
    const insertA = db.prepare(`
      INSERT INTO transcript_answers (
        id, question_id, answer_text, answer_start_timestamp, answer_end_timestamp,
        answer_duration_secs, speaker_name, original_text, is_edited, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `);

    insertQ.run('TQ-004-1', 'TR-2026-004', null, '1', 1, 'Explain the difference between Python lists and tuples.', '00:01:10', 'Siddharth Verma', 'Answered', 'Explain the difference between Python lists and tuples.', now, now);
    insertA.run('TA-004-1', 'TQ-004-1', 'Lists are mutable sequences allowing in-place updates, whereas tuples are immutable, hashable when elements are hashable, and generally more memory-efficient.', '00:01:19', '00:01:48', 29, 'Rohan Malhotra', 'Lists are mutable sequences allowing in-place updates, whereas tuples are immutable, hashable when elements are hashable, and generally more memory-efficient.', now, now);

    insertQ.run('TQ-004-2', 'TR-2026-004', null, '2', 2, 'What is a REST API?', '00:03:20', 'Siddharth Verma', 'Answered', 'What is a REST API?', now, now);
    insertA.run('TA-004-2', 'TQ-004-2', 'REST API is an architectural style for designing stateless networked applications over HTTP resources.', '00:03:26', '00:03:52', 26, 'Rohan Malhotra', 'REST API is an architectural style for designing stateless networked applications over HTTP resources.', now, now);

    insertQ.run('TQ-004-2-1', 'TR-2026-004', 'TQ-004-2', '2.1', 3, 'What HTTP methods are commonly used in REST APIs?', '00:04:05', 'Siddharth Verma', 'Answered', 'What HTTP methods are commonly used in REST APIs?', now, now);
    insertA.run('TA-004-2-1', 'TQ-004-2-1', 'GET, POST, PUT, PATCH, and DELETE, with idempotency guarantees on GET, PUT, and DELETE.', '00:04:13', '00:04:40', 27, 'Rohan Malhotra', 'GET, POST, PUT, PATCH, and DELETE, with idempotency guarantees on GET, PUT, and DELETE.', now, now);

    insertQ.run('TQ-004-3', 'TR-2026-004', null, '3', 4, 'Explain the difference between multiprocessing and multithreading in Python.', '00:05:45', 'Siddharth Verma', 'Answered', 'Explain the difference between multiprocessing and multithreading in Python.', now, now);
    insertA.run('TA-004-3', 'TQ-004-3', 'Multiprocessing spawns separate OS processes each with its own Python interpreter and memory space bypassing the GIL for CPU-bound work, while multithreading runs threads within one process and suits I/O-bound workloads.', '00:05:55', '00:06:35', 40, 'Rohan Malhotra', 'Multiprocessing spawns separate OS processes each with its own Python interpreter and memory space bypassing the GIL for CPU-bound work, while multithreading runs threads within one process and suits I/O-bound workloads.', now, now);

    db.prepare(`
      INSERT OR IGNORE INTO evaluation_feedback (
        id, interview_id, candidate_id, evaluator_id, status, overall_rating, recommendation,
        strengths, areas_of_improvement, additional_comments, conclusion, current_version,
        is_locked, submitted_at, submitted_by, updated_at, created_at
      ) VALUES (?, ?, ?, ?, 'Approved', ?, ?, ?, ?, ?, ?, 1, 1, ?, 'Siddharth Verma', ?, ?)
    `).run(
      'FDB-2026-004',
      'INT-2026-004',
      'CND-2026-004',
      'EV-01',
      4.6,
      'Fit',
      'Strong Python fundamentals, concise REST API explanations, and solid PostgreSQL reasoning.',
      'Expand production concurrency tuning examples and distributed tracing depth.',
      'Candidate is suitable for the Staff Python Backend Engineer role.',
      'Fit for the position with strong backend fundamentals.',
      '2026-12-11T05:35:00.000Z',
      now,
      now
    );
    const seedRatings = [
      ['Python', 5, 'Excellent language fundamentals and GIL understanding.'],
      ['PostgreSQL', 4, 'Strong indexing and query analysis approach.'],
      ['FastAPI', 4, 'Clear API design knowledge with practical examples.'],
      ['REST API Design', 5, 'Excellent resource and method semantics.'],
    ] as const;
    for (const [skill, rating, remarks] of seedRatings) {
      db.prepare(`
        INSERT OR IGNORE INTO evaluation_feedback_skill_ratings (
          id, feedback_id, skill_name, rating, remarks, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(`RTG-004-${skill.replace(/\s+/g, '-')}`, 'FDB-2026-004', skill, rating, remarks, now, now);
    }

    db.prepare(`
      INSERT OR IGNORE INTO tech_evaluation_sheets (
        id, evaluation_id, candidate_id, evaluator_id, status, criteria_json, images_json,
        overall_rating, submitted_at, submitted_by, updated_at, created_at
      ) VALUES (?, ?, ?, ?, 'Submitted', ?, '[]', ?, ?, ?, ?, ?)
    `).run(
      'TES-2026-004',
      'INT-2026-004',
      'CND-2026-004',
      'EV-01',
      JSON.stringify([
        { id: 'criterion-1', criterion: 'Python & Backend Engineering', rating: 5, remarks: 'Excellent Python fundamentals and strong understanding of concurrency and GIL behavior.' },
        { id: 'criterion-2', criterion: 'FastAPI & REST API Design', rating: 4, remarks: 'Clear API design, resource semantics, and practical FastAPI implementation approach.' },
        { id: 'criterion-3', criterion: 'PostgreSQL & Data Modeling', rating: 4, remarks: 'Good indexing and query analysis approach using execution plans.' },
        { id: 'criterion-4', criterion: 'AWS & Cloud Deployment', rating: 4, remarks: 'Demonstrated practical awareness of containerized AWS deployments.' },
      ]),
      4.3,
      '2026-12-11T05:40:00.000Z',
      'Siddharth Verma',
      now,
      now
    );

    const insertHistoricalSheet = db.prepare(`
      INSERT OR IGNORE INTO tech_evaluation_sheets (
        id, evaluation_id, candidate_id, evaluator_id, status, criteria_json, images_json,
        overall_rating, final_recommendation, strengths, areas_of_improvement, additional_comments,
        submitted_at, submitted_by, updated_at, created_at
      ) VALUES (?, ?, ?, ?, 'Submitted', ?, '[]', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertHistoricalSheet.run(
      'TES-2026-005', 'INT-2026-005', 'CND-2026-005', 'EV-02',
      JSON.stringify([
        { id: 'criterion-1', criterion: 'React.js Architecture', rating: 4, remarks: 'Strong component architecture, state boundaries and rendering analysis.' },
        { id: 'criterion-2', criterion: 'TypeScript', rating: 5, remarks: 'Excellent type modeling and safe generic usage.' },
        { id: 'criterion-3', criterion: 'GraphQL', rating: 4, remarks: 'Good understanding of query design and cache tradeoffs.' },
        { id: 'criterion-4', criterion: 'Accessibility', rating: 4, remarks: 'Clear keyboard and screen-reader implementation approach.' },
      ]),
      4.3, 'Recommended with Conditions',
      'Strong React.js, TypeScript and accessibility knowledge.',
      'Expand multi-region observability and automated visual testing.',
      'Candidate handled architecture discussion clearly.',
      '2026-07-15T15:10:00Z', 'Priya Subramanian', now, '2026-07-12T11:20:00Z'
    );
    insertHistoricalSheet.run(
      'TES-2026-003', 'INT-2026-003', 'CND-2026-003', 'EV-03',
      JSON.stringify([
        { id: 'criterion-1', criterion: 'Kubernetes', rating: 5, remarks: 'Excellent multi-cluster operations and PodDisruptionBudget reasoning.' },
        { id: 'criterion-2', criterion: 'AWS', rating: 4, remarks: 'Strong AWS networking and hybrid cloud design.' },
        { id: 'criterion-3', criterion: 'Docker', rating: 4, remarks: 'Clear container build, security and image lifecycle approach.' },
        { id: 'criterion-4', criterion: 'Azure', rating: 3, remarks: 'Solid fundamentals but limited hands-on hybrid Azure examples.' },
      ]),
      4.0, 'Recommended',
      'Strong Kubernetes, AWS and container platform experience.',
      'Add deeper Azure migration implementation experience.',
      'Approved after a focused Azure follow-up.',
      '2026-07-21T14:45:00Z', 'Marcus Vance', now, '2026-07-18T09:35:00Z'
    );
    insertHistoricalSheet.run(
      'TES-2026-007', 'INT-2026-007', 'CND-2026-007', 'EV-02',
      JSON.stringify([
        { id: 'criterion-1', criterion: 'React.js', rating: 5, remarks: 'Excellent rendering optimization and reconciliation explanation.' },
        { id: 'criterion-2', criterion: 'Next.js', rating: 4, remarks: 'Good SSR, routing and caching tradeoff knowledge.' },
        { id: 'criterion-3', criterion: 'Accessibility', rating: 4, remarks: 'Clear accessible component and testing approach.' },
        { id: 'criterion-4', criterion: 'TypeScript', rating: 5, remarks: 'Strong generic and strict type modeling.' },
      ]),
      4.5, 'Recommended',
      'Excellent React rendering, accessibility and TypeScript skills.',
      'Expand Next.js edge-cache implementation experience.',
      'Resubmission addressed all reviewer correction comments.',
      '2026-07-27T16:20:00Z', 'Priya Subramanian', now, '2026-07-25T10:40:00Z'
    );

    const insertSheetVersion = db.prepare(`
      INSERT OR IGNORE INTO tech_evaluation_sheet_versions (
        id, sheet_id, version, criteria_json, images_json, overall_rating,
        submitted_by_user_id, submitted_by, submitted_at, status
      ) VALUES (?, ?, ?, ?, '[]', ?, ?, ?, ?, 'Submitted')
    `);
    const insertSheetAction = db.prepare(`
      INSERT OR IGNORE INTO tech_evaluation_sheet_actions (
        id, sheet_id, version, action, comments, user_id, user_name, user_role, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertSheetVersion.run(
      'TSV-004-H1', 'TES-2026-004', 1,
      JSON.stringify([
        { id: 'criterion-1', criterion: 'Python & Backend Engineering', rating: 4, remarks: 'Good Python fundamentals; needed stronger concurrency examples.' },
        { id: 'criterion-2', criterion: 'FastAPI & REST API Design', rating: 4, remarks: 'Dependency-injection rationale was incomplete.' },
        { id: 'criterion-3', criterion: 'PostgreSQL & Data Modeling', rating: 3, remarks: 'Execution-plan analysis needed depth.' },
        { id: 'criterion-4', criterion: 'AWS & Cloud Deployment', rating: 3, remarks: 'Limited containerized deployment examples.' },
      ]),
      3.5, 'USR-04', 'Siddharth Verma', '2026-12-11T05:20:00Z'
    );
    insertSheetVersion.run(
      'TSV-004-H2', 'TES-2026-004', 2,
      JSON.stringify([
        { id: 'criterion-1', criterion: 'Python & Backend Engineering', rating: 5, remarks: 'Updated: excellent concurrency and GIL explanation.' },
        { id: 'criterion-2', criterion: 'FastAPI & REST API Design', rating: 4, remarks: 'Updated dependency-injection and lifecycle explanation.' },
        { id: 'criterion-3', criterion: 'PostgreSQL & Data Modeling', rating: 4, remarks: 'Improved execution-plan and indexing analysis.' },
        { id: 'criterion-4', criterion: 'AWS & Cloud Deployment', rating: 4, remarks: 'Added Docker and AWS deployment detail.' },
      ]),
      4.3, 'USR-04', 'Siddharth Verma', '2026-12-11T05:40:00Z'
    );
    insertSheetAction.run('SHA-004-H1', 'TES-2026-004', 1, 'Returned for Correction', 'Please provide deeper concurrency, execution-plan and AWS deployment evidence.', 'USR-03', 'Meera Nair', 'EVALUATOR_ADMIN', '2026-12-11T05:25:00Z');
    insertSheetAction.run('SHA-004-H2', 'TES-2026-004', 2, 'Resubmitted', 'Corrections submitted with expanded technical explanations.', 'USR-04', 'Siddharth Verma', 'EVALUATOR', '2026-12-11T05:40:00Z');
    insertSheetAction.run('SHA-004-H3', 'TES-2026-004', 2, 'Approved', 'Resubmitted report is complete and consistent.', 'USR-03', 'Meera Nair', 'EVALUATOR_ADMIN', '2026-12-11T05:55:00Z');

    insertSheetVersion.run('TSV-005-H1', 'TES-2026-005', 1, JSON.stringify([
      { id: 'criterion-1', criterion: 'React.js Architecture', rating: 3, remarks: 'State ownership needed clarification.' },
      { id: 'criterion-2', criterion: 'TypeScript', rating: 4, remarks: 'Good type safety and generic examples.' },
      { id: 'criterion-3', criterion: 'GraphQL', rating: 3, remarks: 'Cache behavior explanation needed more detail.' },
      { id: 'criterion-4', criterion: 'Accessibility', rating: 4, remarks: 'Good keyboard and screen-reader approach.' },
    ]), 3.5, 'USR-EV02', 'Priya Subramanian', '2026-07-12T11:20:00Z');
    insertSheetVersion.run('TSV-005-H2', 'TES-2026-005', 2, JSON.stringify([
      { id: 'criterion-1', criterion: 'React.js Architecture', rating: 4, remarks: 'Clarified state ownership and component boundaries.' },
      { id: 'criterion-2', criterion: 'TypeScript', rating: 5, remarks: 'Excellent strict typing and generic usage.' },
      { id: 'criterion-3', criterion: 'GraphQL', rating: 4, remarks: 'Improved cache and normalized-state explanation.' },
      { id: 'criterion-4', criterion: 'Accessibility', rating: 4, remarks: 'Strong implementation approach.' },
    ]), 4.3, 'USR-EV02', 'Priya Subramanian', '2026-07-15T15:10:00Z');
    insertSheetAction.run('SHA-005-H1', 'TES-2026-005', 1, 'Returned for Correction', 'Please clarify React state ownership and GraphQL cache behavior.', 'USR-03', 'Meera Nair', 'EVALUATOR_ADMIN', '2026-07-13T10:00:00Z');
    insertSheetAction.run('SHA-005-H2', 'TES-2026-005', 2, 'Resubmitted', 'Updated state ownership and GraphQL cache analysis.', 'USR-EV02', 'Priya Subramanian', 'EVALUATOR', '2026-07-15T15:10:00Z');
    insertSheetAction.run('SHA-005-H3', 'TES-2026-005', 2, 'Approved', 'Correction response is complete.', 'USR-03', 'Meera Nair', 'EVALUATOR_ADMIN', '2026-07-15T16:30:00Z');

    insertSheetVersion.run('TSV-003-H1', 'TES-2026-003', 1, JSON.stringify([
      { id: 'criterion-1', criterion: 'Kubernetes', rating: 4, remarks: 'Good cluster operations; PDB example needed follow-up.' },
      { id: 'criterion-2', criterion: 'AWS', rating: 4, remarks: 'Strong AWS networking and IAM discussion.' },
      { id: 'criterion-3', criterion: 'Docker', rating: 4, remarks: 'Clear container build approach.' },
      { id: 'criterion-4', criterion: 'Azure', rating: 3, remarks: 'Fundamentals present; migration evidence limited.' },
    ]), 3.8, 'USR-EV03', 'Marcus Vance', '2026-07-18T09:35:00Z');
    insertSheetVersion.run('TSV-003-H2', 'TES-2026-003', 2, JSON.stringify([
      { id: 'criterion-1', criterion: 'Kubernetes', rating: 5, remarks: 'Excellent PDB, HPA and multi-cluster operations.' },
      { id: 'criterion-2', criterion: 'AWS', rating: 4, remarks: 'Strong AWS networking and hybrid cloud design.' },
      { id: 'criterion-3', criterion: 'Docker', rating: 4, remarks: 'Clear container security and lifecycle approach.' },
      { id: 'criterion-4', criterion: 'Azure', rating: 3, remarks: 'Solid fundamentals with limited migration examples.' },
    ]), 4.0, 'USR-EV03', 'Marcus Vance', '2026-07-21T14:45:00Z');
    insertSheetAction.run('SHA-003-H1', 'TES-2026-003', 1, 'Additional Information Requested', 'Please provide a practical PDB and HPA example.', 'USR-03', 'Meera Nair', 'EVALUATOR_ADMIN', '2026-07-19T09:15:00Z');
    insertSheetAction.run('SHA-003-H2', 'TES-2026-003', 2, 'Resubmitted', 'Added PDB/HPA examples and hybrid Kubernetes details.', 'USR-EV03', 'Marcus Vance', 'EVALUATOR', '2026-07-21T14:45:00Z');
    insertSheetAction.run('SHA-003-H3', 'TES-2026-003', 2, 'Approved', 'Additional information is complete and approved.', 'USR-03', 'Meera Nair', 'EVALUATOR_ADMIN', '2026-07-21T16:00:00Z');

    insertQ.run('TQ-001-1', 'TR-2026-001', null, '1', 1, 'How would you design a FastAPI service for high-throughput traffic?', '00:01:30', 'Siddharth Verma', 'Answered', 'How would you design a FastAPI service for high-throughput traffic?', now, now);
    insertA.run('TA-001-1', 'TQ-001-1', 'Use async endpoints, connection pooling, bounded worker pools, caching for hot reads, and structured observability from the start.', '00:01:39', '00:02:30', 51, 'Aarav Kulkarni', 'Use async endpoints, connection pooling, bounded worker pools, caching for hot reads, and structured observability from the start.', now, now);

    insertQ.run('TQ-001-2', 'TR-2026-001', null, '2', 2, 'Explain how you would tune a PostgreSQL query.', '00:04:10', 'Siddharth Verma', 'Answered', 'Explain how you would tune a PostgreSQL query.', now, now);
    insertA.run('TA-001-2', 'TQ-001-2', 'Use EXPLAIN ANALYZE, identify scan or join bottlenecks, validate data distribution, and add focused indexes without over-indexing writes.', '00:04:19', '00:05:05', 46, 'Aarav Kulkarni', 'Use EXPLAIN ANALYZE, identify scan or join bottlenecks, validate data distribution, and add focused indexes without over-indexing writes.', now, now);

    insertQ.run('TQ-002-1', 'TR-2026-002', null, '1', 1, 'How would you optimize React rendering for a large trading dashboard?', '00:02:10', 'Priya Subramanian', 'Answered', 'How would you optimize React rendering for a large trading dashboard?', now, now);
    insertA.run('TA-002-1', 'TQ-002-1', 'Start with profiling, isolate expensive components, memoize stable boundaries, virtualize long lists, and move derived calculations outside render.', '00:02:19', '00:03:05', 46, 'Sophia Alvarez', 'Start with profiling, isolate expensive components, memoize stable boundaries, virtualize long lists, and move derived calculations outside render.', now, now);

    insertQ.run('TQ-002-2', 'TR-2026-002', null, '2', 2, 'How does React reconciliation handle changing component types?', '00:05:20', 'Priya Subramanian', 'Answered', 'How does React reconciliation handle changing component types?', now, now);
    insertA.run('TA-002-2', 'TQ-002-2', 'React treats a component type change as a replacement and tears down the old subtree before mounting the new one.', '00:05:29', '00:05:55', 26, 'Sophia Alvarez', 'React treats a component type change as a replacement and tears down the old subtree before mounting the new one.', now, now);

    insertQ.run('TQ-002-3', 'TR-2026-002', null, '3', 3, 'Explain the tradeoffs of server-side and client-side rendering.', '00:08:05', 'Priya Subramanian', 'Partial', 'Explain the tradeoffs of server-side and client-side rendering.', now, now);
    insertA.run('TA-002-3', 'TQ-002-3', 'SSR improves initial content and SEO but increases server cost and hydration complexity; CSR reduces server rendering load but may affect first meaningful paint.', '00:08:16', '00:09:02', 46, 'Sophia Alvarez', 'SSR improves initial content and SEO but increases server cost and hydration complexity; CSR reduces server rendering load but may affect first meaningful paint.', now, now);

    insertQ.run('TQ-007-1', 'TR-2026-007', null, '1', 1, 'How do you prevent unnecessary re-renders in React?', '00:01:05', 'Priya Subramanian', 'Answered', 'How do you prevent unnecessary re-renders in React?', now, now);
    insertA.run('TA-007-1', 'TQ-007-1', 'Profile first, stabilize props and state boundaries, memoize selectively, virtualize long lists, and avoid unstable callbacks created inside render.', '00:01:15', '00:02:00', 45, 'Maya Srinivasan', 'Profile first, stabilize props and state boundaries, memoize selectively, virtualize long lists, and avoid unstable callbacks created inside render.', now, now);

    insertQ.run('TQ-007-2', 'TR-2026-007', null, '2', 2, 'Describe the benefits and risks of React Suspense.', '00:03:30', 'Priya Subramanian', 'Clarification', 'Describe the benefits and risks of React Suspense.', now, now);
    insertA.run('TA-007-2', 'TQ-007-2', 'Suspense provides declarative loading boundaries and coordinated resource readiness, but fallback UX and server or data integration need careful planning.', '00:03:39', '00:04:20', 41, 'Maya Srinivasan', 'Suspense provides declarative loading boundaries and coordinated resource readiness, but fallback UX and server or data integration need careful planning.', now, now);

    // 8. Seed initial Audit Log & Notification
    db.prepare(`
      INSERT INTO audit_logs (id, user_id, user_name, user_role, action, module, record_reference, previous_value, updated_value, details, ip_address, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'AUD-INIT-01',
      'USR-03',
      'Meera Nair',
      'EVALUATOR_ADMIN',
      'Interview Scheduled',
      'Scheduling',
      'INT-2026-002',
      'Pending Assignment',
      'Scheduled (Priya Subramanian)',
      'Scheduled Sophia Alvarez (JPMorgan Chase (JPMC)) with Priya Subramanian including 15m buffer period.',
      '127.0.0.1',
      now
    );

    db.prepare(`
      INSERT INTO notifications (id, title, message, category, target_roles_json, target_user_id, related_path, related_record_id, is_read, email_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'Delivered', ?)
    `).run(
      'NOTIF-INIT-01',
      'Candidate Awaiting Evaluator Assignment',
      'Aarav Kulkarni (Infosys — Senior Python & FastAPI Engineer) is awaiting evaluator matching and assignment.',
      'Evaluation Request',
      JSON.stringify(['EVALUATOR_ADMIN', 'MAIN_ADMIN']),
      null,
      '/matching',
      'CND-2026-001',
      now
    );

    db.prepare(`
      INSERT INTO notifications (id, title, message, category, target_roles_json, target_user_id, related_path, related_record_id, is_read, email_status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 'Delivered', ?)
    `).run(
      'NOTIF-INIT-02',
      'New Interview Assignment',
      'You have been assigned Sophia Alvarez (JPMorgan Chase (JPMC) — Lead React & Node.js Engineer) on 2026-12-12.',
      'Assignment',
      JSON.stringify(['EVALUATOR']),
      'USR-EV02',
      '/my-evaluations',
      'INT-2026-002',
      now
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  ensureEvaluatorInviteAndSampleData(db);
}

/**
 * Idempotently populates recruiter->admin->evaluator invite links on seeded scheduled interviews
 * and ensures EV-01 has Today, Pending, and Completed interviews for the simplified Evaluator view
 * without interfering with 2026-12-12 test schedules.
 */
function ensureEvaluatorInviteAndSampleData(db: ReturnType<typeof getDb>): void {
  const now = new Date().toISOString();

  // Populate forwarded invite links on existing seeded scheduled/completed interviews (INT-2026-002, INT-2026-004)
  db.prepare(`
    UPDATE candidates
    SET recruiter_id = 'USR-02',
        recruiter_name = 'Ananya Sharma',
        recruiter_invite_link = COALESCE(recruiter_invite_link, 'https://teams.microsoft.com/l/meetup-join/19:rohan-malhotra-int-2026-004'),
        recruiter_invite_platform = COALESCE(recruiter_invite_platform, 'Microsoft Teams')
    WHERE id = 'CND-2026-004'
  `).run();

  db.prepare(`
    UPDATE interview_schedules
    SET meeting_link = COALESCE(meeting_link, 'https://teams.microsoft.com/l/meetup-join/19:rohan-malhotra-int-2026-004'),
        recruiter_invite_link = COALESCE(recruiter_invite_link, 'https://teams.microsoft.com/l/meetup-join/19:rohan-malhotra-int-2026-004'),
        invite_sent_by = COALESCE(invite_sent_by, 'Ananya Sharma (Recruiter)'),
        invite_forwarded_by = COALESCE(invite_forwarded_by, 'Meera Nair (Tech Evaluator Admin)'),
        invite_forwarded_at = COALESCE(invite_forwarded_at, ?)
    WHERE id = 'INT-2026-004'
  `).run(now);

  db.prepare(`
    UPDATE calendar_events
    SET meeting_link = COALESCE(meeting_link, 'https://teams.microsoft.com/l/meetup-join/19:rohan-malhotra-int-2026-004')
    WHERE interview_id = 'INT-2026-004' AND event_type = 'interview'
  `).run();

  db.prepare(`
    UPDATE candidates
    SET recruiter_id = 'USR-02',
        recruiter_name = 'Ananya Sharma',
        recruiter_invite_link = COALESCE(recruiter_invite_link, 'https://zoom.us/j/94120853102?pwd=sophia-jpmc-invite'),
        recruiter_invite_platform = COALESCE(recruiter_invite_platform, 'Zoom')
    WHERE id = 'CND-2026-002'
  `).run();

  db.prepare(`
    UPDATE interview_schedules
    SET meeting_link = COALESCE(meeting_link, 'https://zoom.us/j/94120853102?pwd=sophia-jpmc-invite'),
        recruiter_invite_link = COALESCE(recruiter_invite_link, 'https://zoom.us/j/94120853102?pwd=sophia-jpmc-invite'),
        invite_sent_by = COALESCE(invite_sent_by, 'Ananya Sharma (Recruiter)'),
        invite_forwarded_by = COALESCE(invite_forwarded_by, 'Meera Nair (Tech Evaluator Admin)'),
        invite_forwarded_at = COALESCE(invite_forwarded_at, ?)
    WHERE id = 'INT-2026-002'
  `).run(now);

  db.prepare(`
    UPDATE calendar_events
    SET meeting_link = COALESCE(meeting_link, 'https://zoom.us/j/94120853102?pwd=sophia-jpmc-invite')
    WHERE interview_id = 'INT-2026-002' AND event_type = 'interview'
  `).run();

<<<<<<< Updated upstream
  // Seed Today's Scheduled and Upcoming interviews for EV-01 without colliding with CND/INT-005..010
  const extraInterviews = [
    {
      candId: 'CND-2026-105',
=======
  // Seed Today's Scheduled (INT-2026-005 on 2026-12-11) and Upcoming Pending (INT-2026-006 on 2026-12-14) for EV-01
  const extraInterviews = [
    {
      candId: 'CND-2026-005',
>>>>>>> Stashed changes
      name: 'Vikramaditya Rao',
      email: 'vikramaditya.rao@example-candidate.org',
      phone: '+91 98204 51129',
      position: 'Senior Django & AWS Platform Engineer',
      clientId: 'CL-01',
      clientName: 'Infosys',
      dept: 'Backend Engineering',
      team: 'Core APIs',
      market: 'Domestic',
      reqExp: 6,
      duration: 60,
      prefDate: '2026-12-11',
      prefTime: '17:30',
      jd: 'Lead Django REST and Python backend services on AWS ECS/RDS with high-availability PostgreSQL clustering, async task queues, and observability.',
      resumeName: 'Vikramaditya_Rao_Resume.pdf',
      resumeText: '7 years Python, 5 years Django & DRF, 4 years PostgreSQL query tuning, 4 years AWS (ECS, RDS, S3, CloudWatch). Previously Senior Software Engineer at CloudScale FinTech.',
      skills: ['Python', 'Django', 'PostgreSQL', 'AWS'],
<<<<<<< Updated upstream
      intId: 'INT-2026-105',
=======
      intId: 'INT-2026-005',
>>>>>>> Stashed changes
      startIso: '2026-12-11T12:00:00.000Z',
      endIso: '2026-12-11T13:00:00.000Z',
      bufferEndIso: '2026-12-11T13:15:00.000Z',
      platform: 'Zoom',
      inviteLink: 'https://zoom.us/j/98412055411?pwd=vikram-infosys-panel',
      instructions: 'Focus on Django ORM optimization, database connection pooling, and AWS multi-AZ deployment patterns.',
<<<<<<< Updated upstream
      calIntId: 'CAL-105-INT',
      calBufId: 'CAL-105-BUF',
      slotId: 'BK-105',
      trId: 'TR-2026-105',
    },
    {
      candId: 'CND-2026-106',
=======
      calIntId: 'CAL-005-INT',
      calBufId: 'CAL-005-BUF',
      slotId: 'BK-005',
      trId: 'TR-2026-005',
    },
    {
      candId: 'CND-2026-006',
>>>>>>> Stashed changes
      name: 'Neha Deshmukh',
      email: 'neha.deshmukh@example-candidate.org',
      phone: '+91 98455 77109',
      position: 'Staff FastAPI & Distributed Systems Engineer',
      clientId: 'CL-02',
      clientName: 'JPMorgan Chase (JPMC)',
      dept: 'Backend Engineering',
      team: 'Core APIs',
      market: 'US',
      reqExp: 7,
      duration: 60,
      prefDate: '2026-12-14',
      prefTime: '11:30',
      jd: 'Architect resilient FastAPI event-driven payment gateways, PostgreSQL partitioning, Dockerized microservices, and zero-downtime schema migrations.',
      resumeName: 'Neha_Deshmukh_Resume.pdf',
      resumeText: '8 years Python backend architecture, 5 years FastAPI & Pydantic, 6 years PostgreSQL, Docker, Kubernetes & AWS EKS. Built real-time settlement pipelines handling 15k req/sec.',
      skills: ['Python', 'FastAPI', 'PostgreSQL', 'Docker'],
<<<<<<< Updated upstream
      intId: 'INT-2026-106',
=======
      intId: 'INT-2026-006',
>>>>>>> Stashed changes
      startIso: '2026-12-14T06:00:00.000Z',
      endIso: '2026-12-14T07:00:00.000Z',
      bufferEndIso: '2026-12-14T07:15:00.000Z',
      platform: 'Google Meet',
      inviteLink: 'https://meet.google.com/jpmc-neha-panel-2026',
      instructions: 'Assess FastAPI async concurrency, idempotent payment API design, and PostgreSQL isolation levels.',
<<<<<<< Updated upstream
      calIntId: 'CAL-106-INT',
      calBufId: 'CAL-106-BUF',
      slotId: 'BK-106',
      trId: 'TR-2026-106',
    },
    {
      candId: 'CND-2026-107',
      name: 'Kabir Mehta',
      email: 'kabir.mehta@example-candidate.org',
      phone: '+91 98210 66341',
      position: 'Senior Cloud & Kubernetes Engineer',
      clientId: 'CL-03',
      clientName: 'Morgan Stanley',
      dept: 'Cloud Infrastructure',
      team: 'Platform Reliability',
      market: 'US',
      reqExp: 6,
      duration: 60,
      prefDate: '2026-12-16',
      prefTime: '11:30',
      jd: 'Design multi-cluster Kubernetes workloads, AWS EKS autoscaling, Terraform modules, and zero-trust microservice ingress.',
      resumeName: 'Kabir_Mehta_Resume.pdf',
      resumeText: '6 years AWS & Kubernetes platform engineering, Docker, Python automation, Terraform, and Prometheus/Grafana observability.',
      skills: ['Kubernetes', 'AWS', 'Docker', 'Python'],
      intId: 'INT-2026-107',
      startIso: '2026-12-16T06:00:00.000Z',
      endIso: '2026-12-16T07:00:00.000Z',
      bufferEndIso: '2026-12-16T07:15:00.000Z',
      platform: 'Microsoft Teams',
      inviteLink: 'https://teams.microsoft.com/l/meetup-join/kabir-morganstanley-2026',
      instructions: 'Focus on Kubernetes pod scheduling, EKS IAM roles, Docker multi-stage builds, and incident recovery.',
      calIntId: 'CAL-107-INT',
      calBufId: 'CAL-107-BUF',
      slotId: 'BK-107',
      trId: 'TR-2026-107',
=======
      calIntId: 'CAL-006-INT',
      calBufId: 'CAL-006-BUF',
      slotId: 'BK-006',
      trId: 'TR-2026-006',
>>>>>>> Stashed changes
    },
  ];

  for (const item of extraInterviews) {
<<<<<<< Updated upstream
    const existingByEmail = db
      .prepare('SELECT id FROM candidates WHERE email = ? ORDER BY id ASC LIMIT 1')
      .get(item.email) as { id: string } | undefined;
    if (existingByEmail && existingByEmail.id !== item.candId) {
      // Remove duplicate sample rows if the original candidate (e.g. CND-2026-005..007) already exists
      db.prepare('DELETE FROM evaluator_blocked_slots WHERE evaluation_id = ?').run(item.intId);
      db.prepare('DELETE FROM calendar_events WHERE interview_id = ?').run(item.intId);
      db.prepare('DELETE FROM interview_schedules WHERE id = ?').run(item.intId);
      db.prepare('DELETE FROM candidates WHERE id = ?').run(item.candId);
      continue;
    }

=======
>>>>>>> Stashed changes
    db.prepare(`
      INSERT OR IGNORE INTO candidates (
        id, name, email, phone, applied_position, client_id, client_name, department, team, market,
        required_experience_years, interview_duration_mins, preferred_date, preferred_time,
        job_description, resume_name, resume_text, evaluation_status, current_company, notice_period,
        location, summary, recruiter_id, recruiter_name, recruiter_invite_link, recruiter_invite_platform,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Scheduled', 'Apex Digital', '30 Days', 'Pune, IN', ?, 'USR-02', 'Ananya Sharma', ?, ?, ?, ?)
    `).run(
      item.candId,
      item.name,
      item.email,
      item.phone,
      item.position,
      item.clientId,
      item.clientName,
      item.dept,
      item.team,
      item.market,
      item.reqExp,
      item.duration,
      item.prefDate,
      item.prefTime,
      item.jd,
      item.resumeName,
      item.resumeText,
      item.resumeText,
      item.inviteLink,
      item.platform,
      now,
      now
    );

    item.skills.forEach((sk, idx) => {
      db.prepare(`
        INSERT OR IGNORE INTO candidate_required_skillsets (id, candidate_id, skill_name, is_primary, min_experience_years)
        VALUES (?, ?, ?, ?, ?)
      `).run(`CS-${item.candId}-${idx + 1}`, item.candId, sk, idx < 2 ? 1 : 0, idx < 2 ? item.reqExp : Math.max(1, item.reqExp - 2));
    });

    db.prepare(`
      INSERT OR IGNORE INTO interview_schedules (
        id, candidate_id, evaluator_id, client_id, applied_position, required_skills_json,
        required_experience_years, duration_mins, scheduled_start, scheduled_end,
        buffer_mins, buffer_end, timezone, meeting_platform, meeting_link, meeting_external_id,
        recruiter_invite_link, invite_sent_by, invite_forwarded_by, invite_forwarded_at,
        status, instructions, notes, priority, workflow_step_index, requested_at, started_at, completed_at, updated_at
      ) VALUES (?, ?, 'EV-01', ?, ?, ?, ?, ?, ?, ?, 15, ?, 'Asia/Kolkata', ?, ?, NULL, ?, 'Ananya Sharma (Recruiter)', 'Meera Nair (Tech Evaluator Admin)', ?, 'Scheduled', ?, '', 'Standard', 4, ?, NULL, NULL, ?)
    `).run(
      item.intId,
      item.candId,
      item.clientId,
      item.position,
      JSON.stringify(item.skills),
      item.reqExp,
      item.duration,
      item.startIso,
      item.endIso,
      item.bufferEndIso,
      item.platform,
      item.inviteLink,
      item.inviteLink,
      now,
      item.instructions,
      now,
      now
    );

    db.prepare(`
      INSERT OR IGNORE INTO calendar_events (
        id, interview_id, evaluator_id, client_id, client_name, title, event_type,
        start_iso, end_iso, status, meeting_platform, meeting_link, created_at, updated_at
      ) VALUES (?, ?, 'EV-01', ?, ?, ?, 'interview', ?, ?, 'Scheduled', ?, ?, ?, ?)
    `).run(
      item.calIntId,
      item.intId,
      item.clientId,
      item.clientName,
      `${item.name} — ${item.clientName}`,
      item.startIso,
      item.endIso,
      item.platform,
      item.inviteLink,
      now,
      now
    );

    db.prepare(`
      INSERT OR IGNORE INTO calendar_events (
        id, interview_id, evaluator_id, client_id, client_name, title, event_type,
        start_iso, end_iso, status, meeting_platform, meeting_link, created_at, updated_at
      ) VALUES (?, ?, 'EV-01', ?, ?, ?, 'buffer', ?, ?, 'Buffer', NULL, NULL, ?, ?)
    `).run(
      item.calBufId,
      item.intId,
      item.clientId,
      item.clientName,
      `Buffer Period (15m) — ${item.clientName}`,
      item.endIso,
      item.bufferEndIso,
      now,
      now
    );

    db.prepare(`
      INSERT OR IGNORE INTO evaluator_blocked_slots (
        id, evaluator_id, title, slot_type, start_iso, end_iso, recurring, timezone,
        evaluation_id, reason, created_by, created_at
      ) VALUES (?, 'EV-01', ?, 'booked', ?, ?, 'none', 'Asia/Kolkata', ?, 'Interview + 15m buffer', 'Meera Nair', ?)
    `).run(
      item.slotId,
      `Booked: ${item.name} (${item.clientName})`,
      item.startIso,
      item.bufferEndIso,
      item.intId,
      now
    );

    db.prepare(`
      INSERT OR IGNORE INTO interview_transcripts (
        id, interview_id, candidate_id, evaluator_id, provider, status, consent_obtained,
        consent_timestamp, raw_utterances_json, summary_notes, edit_history_json, created_at, updated_at, finalized_at
      ) VALUES (?, ?, ?, 'EV-01', 'diarized-engine', 'Pending', 0, NULL, '[]', '', '[]', ?, ?, NULL)
    `).run(item.trId, item.intId, item.candId, now, now);
  }
<<<<<<< Updated upstream

  // Ensure evaluator availability & blocked windows are reflected on the calendar
  db.prepare(`
    INSERT OR IGNORE INTO evaluator_blocked_slots (
      id, evaluator_id, title, slot_type, start_iso, end_iso, recurring, timezone,
      evaluation_id, reason, created_by, created_at
    ) VALUES ('AV-05', 'EV-01', 'Morning Open Evaluation Slot', 'available', '2026-12-14T04:00:00.000Z', '2026-12-14T05:30:00.000Z', 'none', 'Asia/Kolkata', NULL, 'Open before scheduled interviews', 'Siddharth Verma', ?)
  `).run(now);

  const mirroredSlots = [
    { id: 'CAL-AV-01', evaluatorId: 'EV-01', title: 'Morning Evaluation Window', eventType: 'available', startIso: '2026-12-11T04:00:00.000Z', endIso: '2026-12-11T08:00:00.000Z', status: 'Available' },
    { id: 'CAL-AV-02', evaluatorId: 'EV-01', title: 'Afternoon Evaluation Window', eventType: 'available', startIso: '2026-12-12T04:00:00.000Z', endIso: '2026-12-12T12:00:00.000Z', status: 'Available' },
    { id: 'CAL-AV-03', evaluatorId: 'EV-01', title: 'Team Architecture Sync (Blocked)', eventType: 'unavailable', startIso: '2026-12-14T09:00:00.000Z', endIso: '2026-12-14T11:00:00.000Z', status: 'Unavailable' },
    { id: 'CAL-AV-05', evaluatorId: 'EV-01', title: 'Morning Open Evaluation Slot', eventType: 'available', startIso: '2026-12-14T04:00:00.000Z', endIso: '2026-12-14T05:30:00.000Z', status: 'Available' },
  ];

  for (const ms of mirroredSlots) {
    db.prepare(`
      INSERT OR IGNORE INTO calendar_events (
        id, interview_id, evaluator_id, client_id, client_name, title, event_type,
        start_iso, end_iso, status, meeting_platform, meeting_link, created_at, updated_at
      ) VALUES (?, NULL, ?, NULL, '', ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
    `).run(ms.id, ms.evaluatorId, ms.title, ms.eventType, ms.startIso, ms.endIso, ms.status, now, now);
  }

  // Seed default Working Shifts with included break times
  const defaultShifts = [
    {
      id: 'SHF-DAY',
      code: 'DAY-IST',
      name: 'Day Shift (IST Standard)',
      market: 'Domestic',
      startTime: '09:30',
      endTime: '18:30',
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      breaks: [
        { id: 'BRK-LUNCH', label: 'Lunch Break', startTime: '13:45', endTime: '14:30', type: 'Lunch', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
        { id: 'BRK-TEA', label: 'Tea Break', startTime: '16:45', endTime: '17:00', type: 'Tea', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
      ],
      timezone: 'Asia/Kolkata',
    },
    {
      id: 'SHF-MORNING',
      code: 'MORN-IST',
      name: 'Morning Shift',
      market: 'Domestic',
      startTime: '07:00',
      endTime: '16:00',
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      breaks: [
        { id: 'BRK-MORN', label: 'Breakfast Break', startTime: '09:30', endTime: '10:00', type: 'Other', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
        { id: 'BRK-M-LUNCH', label: 'Lunch Break', startTime: '12:30', endTime: '13:15', type: 'Lunch', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
      ],
      timezone: 'Asia/Kolkata',
    },
    {
      id: 'SHF-AFTERNOON',
      code: 'AFT-EMEA',
      name: 'Afternoon / EMEA Shift',
      market: 'UK',
      startTime: '13:00',
      endTime: '22:00',
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      breaks: [
        { id: 'BRK-A-TEA', label: 'Tea Break', startTime: '16:00', endTime: '16:15', type: 'Tea', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
        { id: 'BRK-A-DIN', label: 'Dinner Break', startTime: '19:00', endTime: '19:45', type: 'Other', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
      ],
      timezone: 'Asia/Kolkata',
    },
    {
      id: 'SHF-US-OVERLAP',
      code: 'US-OVL',
      name: 'Evening / US Overlap Shift',
      market: 'US',
      startTime: '14:30',
      endTime: '23:30',
      workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      breaks: [
        { id: 'BRK-U-BRK', label: 'Evening Break', startTime: '17:30', endTime: '17:45', type: 'Tea', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
        { id: 'BRK-U-DIN', label: 'Dinner Break', startTime: '20:00', endTime: '20:45', type: 'Other', days: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'] },
      ],
      timezone: 'Asia/Kolkata',
    },
  ];

  for (const sh of defaultShifts) {
    const dayTimings = Object.fromEntries(
      ALL_DAYS.map((day) => [
        day,
        {
          enabled: sh.workingDays.includes(day),
          start: sh.startTime,
          end: sh.endTime,
          type: 'Full Day',
        },
      ])
    );
    db.prepare(`
      INSERT OR IGNORE INTO working_shifts (
        id, code, name, market, start_time, end_time, working_days_json, day_timings_json, break_times_json, timezone, active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      sh.id,
      sh.code,
      sh.name,
      sh.market,
      sh.startTime,
      sh.endTime,
      JSON.stringify(sh.workingDays),
      JSON.stringify(dayTimings),
      JSON.stringify(sh.breaks),
      sh.timezone,
      now,
      now
    );

    db.prepare(`
      UPDATE working_shifts
      SET code = CASE WHEN code = '' THEN ? ELSE code END,
          market = CASE WHEN market = '' THEN ? ELSE market END,
          day_timings_json = CASE WHEN day_timings_json = '{}' THEN ? ELSE day_timings_json END
      WHERE id = ?
    `).run(sh.code, sh.market, JSON.stringify(dayTimings), sh.id);
  }

  // Backfill shift & payroll defaults only on evaluators without a shift assigned yet
  const dayBreaksJson = JSON.stringify(defaultShifts[0].breaks);
  db.prepare(`
    UPDATE evaluator_profiles
    SET shift_id = 'SHF-DAY',
        shift_name = 'Day Shift (IST Standard)',
        break_times_json = CASE WHEN break_times_json = '[]' THEN ? ELSE break_times_json END,
        payroll_type = CASE WHEN id IN ('EV-01', 'EV-03') THEN 'Hybrid' ELSE 'Per Evaluation' END,
        monthly_salary = CASE WHEN id = 'EV-01' AND monthly_salary = 0 THEN 125000
                              WHEN id = 'EV-03' AND monthly_salary = 0 THEN 9500
                              ELSE monthly_salary END,
        currency = CASE WHEN market = 'US' THEN 'USD' WHEN market = 'UK' THEN 'GBP' ELSE currency END
    WHERE shift_id IS NULL
  `).run(dayBreaksJson);
=======
>>>>>>> Stashed changes
}
