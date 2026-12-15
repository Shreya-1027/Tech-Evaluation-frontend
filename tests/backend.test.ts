import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';

process.env.TECH_EVAL_DB_PATH = ':memory:';

import { createApp } from '../server/app.ts';
import { closeDb, getDb } from '../server/db/connection.ts';
import { runMigrations, seedInitialData } from '../server/db/migrate.ts';
import { buildEvaluationSheetXlsxBytes, isEvaluationSheetComplete } from '../src/utils/evaluationSheet.ts';
<<<<<<< Updated upstream
import { prepareCandidateDocument } from '../src/pages/candidates/candidateDocumentStorage.ts';
=======
>>>>>>> Stashed changes
import {
  buildCandidateResumePdfBytes,
  buildEvaluationSheetPdfBytes,
  buildEvaluatorHistoryPdfBytes,
  buildJobDescriptionPdfBytes,
} from '../src/utils/pdfExport.ts';

let server: http.Server;
let baseUrl = '';
let adminToken = '';
let eval1Token = '';
let eval2Token = '';

async function api<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; token?: string; body?: unknown; raw?: boolean } = {}
): Promise<{ status: number; data: T; buffer?: Buffer; contentType?: string; contentDisposition?: string }> {
  const headers: Record<string, string> = {};
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (options.raw) {
    const ab = await res.arrayBuffer();
    return {
      status: res.status,
      data: {} as T,
      buffer: Buffer.from(ab),
      contentType: res.headers.get('content-type') || '',
      contentDisposition: res.headers.get('content-disposition') || '',
    };
  }

  const data = (await res.json()) as T;
  return { status: res.status, data };
}

before(async () => {
  runMigrations();
  seedInitialData();
  const app = createApp();
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });

  // Authenticate Admin, Evaluator 1 (EV-01), Evaluator 2 (EV-02)
  const adminLogin = await api<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: { identifier: 'evaladmin', password: 'demo1234' },
  });
  assert.equal(adminLogin.status, 200);
  adminToken = adminLogin.data.token;

  const ev1Login = await api<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: { identifier: 'evaluator', password: 'demo1234' },
  });
  assert.equal(ev1Login.status, 200);
  eval1Token = ev1Login.data.token;

  const ev2Login = await api<{ token: string }>('/api/v1/auth/login', {
    method: 'POST',
    body: { identifier: 'priya.evaluator', password: 'demo1234' },
  });
  assert.equal(ev2Login.status, 200);
  eval2Token = ev2Login.data.token;
});

after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDb();
});

describe('1. Evaluator Profile, Skillsets, Experience & Preference Ranking', () => {
  let addedSkillId = '';

  it('adds multiple skillsets with independent experience and preferences', async () => {
    const addRes = await api<{ skillId: string; evaluator: { skillsets: Array<{ id: string; skillName: string; experienceYears: number; preferenceRank: number }> } }>(
      '/api/v1/evaluators/EV-01/skillsets',
      {
        method: 'POST',
        token: eval1Token,
        body: {
          skillName: 'Kubernetes',
          category: 'Cloud & DevOps',
          experienceYears: 2.5,
          expertiseLevel: 'Intermediate',
          isPrimary: false,
        },
      }
    );
    assert.equal(addRes.status, 201);
    addedSkillId = addRes.data.skillId;
    const added = addRes.data.evaluator.skillsets.find((s) => s.id === addedSkillId);
    assert.ok(added);
    assert.equal(added.experienceYears, 2.5);
  });

  it('updates individual skillset experience without affecting overall career experience', async () => {
    const patchRes = await api<{ evaluator: { overallExperienceYears: number; skillsets: Array<{ id: string; experienceYears: number; expertiseLevel: string }> } }>(
      `/api/v1/evaluators/EV-01/skillsets/${addedSkillId}`,
      {
        method: 'PATCH',
        token: eval1Token,
        body: { experienceYears: 4, expertiseLevel: 'Advanced' },
      }
    );
    assert.equal(patchRes.status, 200);
    const updated = patchRes.data.evaluator.skillsets.find((s) => s.id === addedSkillId);
    assert.equal(updated?.experienceYears, 4);
    assert.equal(updated?.expertiseLevel, 'Advanced');
    assert.equal(patchRes.data.evaluator.overallExperienceYears, 11);
  });

  it('reorders skillset preferences cleanly and ranks #1 highest priority', async () => {
    const current = await api<{ evaluator: { skillsets: Array<{ id: string }> } }>('/api/v1/evaluators/EV-01', {
      token: eval1Token,
    });
    const ids = current.data.evaluator.skillsets.map((s) => s.id);
    const reordered = [addedSkillId, ...ids.filter((id) => id !== addedSkillId)];

    const reorderRes = await api<{ evaluator: { skillsets: Array<{ id: string; preferenceRank: number }> } }>(
      '/api/v1/evaluators/EV-01/skillsets/preferences',
      {
        method: 'PUT',
        token: eval1Token,
        body: { orderedSkillsetIds: reordered },
      }
    );
    assert.equal(reorderRes.status, 200);
    assert.equal(reorderRes.data.evaluator.skillsets[0].id, addedSkillId);
    assert.equal(reorderRes.data.evaluator.skillsets[0].preferenceRank, 1);

    // Restore Python (ES-01) back to #1 before matching tests
    const restored = ['ES-01', ...reordered.filter((id) => id !== 'ES-01')];
    await api('/api/v1/evaluators/EV-01/skillsets/preferences', {
      method: 'PUT',
      token: eval1Token,
      body: { orderedSkillsetIds: restored },
    });
  });

  it('removes a skillset and compacts remaining preference ranks', async () => {
    const delRes = await api<{ evaluator: { skillsets: Array<{ id: string; preferenceRank: number }> } }>(
      `/api/v1/evaluators/EV-01/skillsets/${addedSkillId}`,
      { method: 'DELETE', token: eval1Token }
    );
    assert.equal(delRes.status, 200);
    assert.ok(!delRes.data.evaluator.skillsets.some((s) => s.id === addedSkillId));
    const ranks = delRes.data.evaluator.skillsets.map((s) => s.preferenceRank);
    assert.deepEqual(
      ranks,
      ranks.map((_, i) => i + 1)
    );
  });
});

describe('2. Intelligent Evaluator Recommendation & Manual Override', () => {
  it('recommends evaluators ranked by per-skill expertise, individual experience, preference & availability, and excludes unavailable evaluators', async () => {
    // Request on a Saturday morning (2026-12-12 06:00 UTC) where EV-01 has explicit AV-02 window (04:00-12:00 UTC)
    const recRes = await api<{
      recommendations: Array<{
        evaluatorId: string;
        totalScore: number;
        skillMatchScore: number;
        experienceScore: number;
        preferenceScore: number;
        availabilityScore: number;
        isEligible: boolean;
      }>;
    }>('/api/v1/matching/recommendations/CND-2026-001?startIso=2026-12-12T06:00:00.000Z&durationMins=60', {
      token: adminToken,
    });
    assert.equal(recRes.status, 200);
    assert.ok(recRes.data.recommendations.length >= 1);
    assert.equal(recRes.data.recommendations[0].evaluatorId, 'EV-01');
    assert.ok(recRes.data.recommendations[0].totalScore >= 85);

    // Ensure Unavailable EV-05 is excluded from default recommendations
    assert.ok(!recRes.data.recommendations.some((r) => r.evaluatorId === 'EV-05'));

    // With includeUnavailable=true, EV-05 appears with isEligible=false
    const allRecRes = await api<{ recommendations: Array<{ evaluatorId: string; isEligible: boolean }> }>(
      '/api/v1/matching/recommendations/CND-2026-001?startIso=2026-12-12T06:00:00.000Z&durationMins=60&includeUnavailable=true',
      { token: adminToken }
    );
    const ev5 = allRecRes.data.recommendations.find((r) => r.evaluatorId === 'EV-05');
    assert.ok(ev5);
    assert.equal(ev5.isEligible, false);
  });

  it('does not recommend an evaluator with high overall experience in unrelated skills', async () => {
    const db = getDb();
    // Create candidate requiring Machine Learning & Deep Learning
    const candRes = await api<{ candidate: { id: string } }>('/api/v1/candidates', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'ML Candidate',
        email: 'ml.cand@example.org',
        appliedPosition: 'AI Engineer',
        clientId: 'CL-01',
        primarySkills: ['Machine Learning', 'Deep Learning'],
        secondarySkills: [],
        requiredExperienceYears: 5,
        interviewDurationMins: 60,
      },
    });
    assert.equal(candRes.status, 201);

    const recRes = await api<{ recommendations: Array<{ evaluatorId: string; skillMatchScore: number; experienceScore: number }> }>(
      `/api/v1/matching/recommendations/${candRes.data.candidate.id}?startIso=2026-12-12T06:00:00.000Z`,
      { token: adminToken }
    );
    const ev1 = recRes.data.recommendations.find((r) => r.evaluatorId === 'EV-01');
    // EV-01 has 11 yrs overall experience but 0 in ML/DL -> skillMatchScore & experienceScore must be 0
    assert.ok(ev1);
    assert.equal(ev1.skillMatchScore, 0);
    assert.equal(ev1.experienceScore, 0);
    assert.ok(db);
  });

  it('allows Admin manual assignment override and records it in audit logs', async () => {
    const res = await api<{ interview: { id: string; evaluatorId: string; meetingPlatform: string; meetingLink: string | null } }>(
      '/api/v1/interviews/INT-2026-001/assign',
      {
        method: 'POST',
        token: adminToken,
        body: {
          evaluatorId: 'EV-01',
          startIso: '2026-12-12T06:00:00.000Z',
          endIso: '2026-12-12T07:00:00.000Z',
          timezone: 'Asia/Kolkata',
          meetingPlatform: 'Zoom',
          isManualOverride: true,
          overrideReason: 'Panel lead preference for Infosys account',
        },
      }
    );
    assert.equal(res.status, 200);
    assert.equal(res.data.interview.evaluatorId, 'EV-01');
    assert.equal(res.data.interview.meetingPlatform, 'Zoom');
    // No fake Zoom URLs generated when OAuth credentials are missing
    assert.equal(res.data.interview.meetingLink, null);

    const logs = await api<{ auditLogs: Array<{ action: string; recordReference: string; details: string }> }>(
      '/api/v1/admin/audit-logs?module=Scheduling',
      { token: adminToken }
    );
    assert.ok(
      logs.data.auditLogs.some(
        (l) => l.recordReference === 'INT-2026-001' && l.action.includes('Manual Evaluator Override')
      )
    );
  });
});

describe('3. Availability, Conflict Detection, Buffer Rule & Concurrency', () => {
  let secondInterviewId = '';
  let thirdInterviewId = '';

  it('prevents overlapping interviews and back-to-back buffer violations, allows post-buffer slots, and releases on cancel', async () => {
    // Create two extra candidates/interviews to test scheduling against EV-01 on 2026-12-12 (already booked 06:00-07:00 + 15m buffer until 07:15)
    const c2 = await api<{ candidate: { interviewId: string } }>('/api/v1/candidates', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Buffer Test Cand 1',
        email: 'buf1@example.org',
        appliedPosition: 'Python Dev',
        clientId: 'CL-02',
        primarySkills: ['Python'],
        requiredExperienceYears: 4,
      },
    });
    secondInterviewId = c2.data.candidate.interviewId;

    const c3 = await api<{ candidate: { interviewId: string } }>('/api/v1/candidates', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Buffer Test Cand 2',
        email: 'buf2@example.org',
        appliedPosition: 'Python Dev',
        clientId: 'CL-03',
        primarySkills: ['Python'],
        requiredExperienceYears: 4,
      },
    });
    thirdInterviewId = c3.data.candidate.interviewId;

    // 1. Direct overlap (06:30-07:30) -> 409
    const overlapRes = await api('/api/v1/interviews/' + secondInterviewId + '/assign', {
      method: 'POST',
      token: adminToken,
      body: {
        evaluatorId: 'EV-01',
        startIso: '2026-12-12T06:30:00.000Z',
        endIso: '2026-12-12T07:30:00.000Z',
        timezone: 'UTC',
        meetingPlatform: 'Microsoft Teams',
      },
    });
    assert.equal(overlapRes.status, 409);

    // 2. Back-to-back at 07:00-08:00 (violates 15m buffer 07:00-07:15) -> 409
    const backToBackRes = await api<{ error: string }>('/api/v1/interviews/' + secondInterviewId + '/assign', {
      method: 'POST',
      token: adminToken,
      body: {
        evaluatorId: 'EV-01',
        startIso: '2026-12-12T07:00:00.000Z',
        endIso: '2026-12-12T08:00:00.000Z',
        timezone: 'UTC',
        meetingPlatform: 'Microsoft Teams',
      },
    });
    assert.equal(backToBackRes.status, 409);
    assert.match(backToBackRes.data.error, /buffer/i);

    // 3. Slot starting right after 15m buffer (07:15-08:15) -> 200
    const okRes = await api('/api/v1/interviews/' + secondInterviewId + '/assign', {
      method: 'POST',
      token: adminToken,
      body: {
        evaluatorId: 'EV-01',
        startIso: '2026-12-12T07:15:00.000Z',
        endIso: '2026-12-12T08:15:00.000Z',
        timezone: 'UTC',
        meetingPlatform: 'Google Meet',
        manualMeetingLink: 'https://meet.google.com/abc-defg-hij',
      },
    });
    assert.equal(okRes.status, 200);

    // 4. Cancel secondInterviewId -> releases 07:15-08:30 slot
    const cancelRes = await api(`/api/v1/interviews/${secondInterviewId}/cancel`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Candidate rescheduled' },
    });
    assert.equal(cancelRes.status, 200);

    // 5. Now thirdInterviewId can book 07:15-08:15 cleanly
    const rebookRes = await api(`/api/v1/interviews/${thirdInterviewId}/assign`, {
      method: 'POST',
      token: adminToken,
      body: {
        evaluatorId: 'EV-01',
        startIso: '2026-12-12T07:15:00.000Z',
        endIso: '2026-12-12T08:15:00.000Z',
        timezone: 'UTC',
        meetingPlatform: 'Zoom',
      },
    });
    assert.equal(rebookRes.status, 200);
  });

  it('prevents double-booking under simultaneous assignment requests', async () => {
    const a = await api<{ candidate: { interviewId: string } }>('/api/v1/candidates', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Race Cand A',
        email: 'raceA@example.org',
        appliedPosition: 'Python Dev',
        clientId: 'CL-01',
        primarySkills: ['Python'],
        requiredExperienceYears: 4,
      },
    });
    const b = await api<{ candidate: { interviewId: string } }>('/api/v1/candidates', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Race Cand B',
        email: 'raceB@example.org',
        appliedPosition: 'Python Dev',
        clientId: 'CL-01',
        primarySkills: ['Python'],
        requiredExperienceYears: 4,
      },
    });

    const [r1, r2] = await Promise.all([
      api(`/api/v1/interviews/${a.data.candidate.interviewId}/assign`, {
        method: 'POST',
        token: adminToken,
        body: {
          evaluatorId: 'EV-01',
          startIso: '2026-12-12T09:00:00.000Z',
          endIso: '2026-12-12T10:00:00.000Z',
          timezone: 'UTC',
          meetingPlatform: 'Zoom',
        },
      }),
      api(`/api/v1/interviews/${b.data.candidate.interviewId}/assign`, {
        method: 'POST',
        token: adminToken,
        body: {
          evaluatorId: 'EV-01',
          startIso: '2026-12-12T09:00:00.000Z',
          endIso: '2026-12-12T10:00:00.000Z',
          timezone: 'UTC',
          meetingPlatform: 'Zoom',
        },
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 409]);
  });

  it('supports manual meeting link fallback and prevents blocking over booked interviews', async () => {
    const linkRes = await api<{ interview: { meetingLink: string } }>('/api/v1/interviews/INT-2026-001/meeting-link', {
      method: 'PUT',
      token: adminToken,
      body: {
        meetingPlatform: 'Zoom',
        meetingLink: 'https://zoom.us/j/9988776655',
      },
    });
    assert.equal(linkRes.status, 200);
    assert.equal(linkRes.data.interview.meetingLink, 'https://zoom.us/j/9988776655');

    // Attempt to block time overlapping INT-2026-001 (06:00-07:00) -> 409
    const blockConflict = await api('/api/v1/evaluators/EV-01/availability/slots', {
      method: 'POST',
      token: eval1Token,
      body: {
        title: 'Dentist',
        slotType: 'unavailable',
        start: '2026-12-12T06:15:00.000Z',
        end: '2026-12-12T06:45:00.000Z',
      },
    });
    assert.equal(blockConflict.status, 409);
  });
});

describe('4. Question-Based Transcript Generation, Follow-ups, Edits & PDF/DOCX Export', () => {
  it('extracts structured Q&A, ignores fillers, links follow-ups, handles multiple & unanswered questions, preserves edit history, and exports PDF/DOCX', async () => {
    const utterances = [
      { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'Hello, welcome to the technical interview.', startTime: '00:00:05', endTime: '00:00:09' },
      { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'Explain the difference between Python lists and tuples.', startTime: '00:01:00', endTime: '00:01:08' },
      { speakerRole: 'candidate', speakerName: 'Aarav Kulkarni', text: 'Lists are mutable sequences while tuples are immutable.', startTime: '00:01:10', endTime: '00:01:30' },
      { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'Okay, got it.', startTime: '00:01:31', endTime: '00:01:33' },
      { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'What is a REST API?', startTime: '00:02:00', endTime: '00:02:05' },
      { speakerRole: 'candidate', speakerName: 'Aarav Kulkarni', text: 'It is an architectural style over HTTP for stateless services.', startTime: '00:02:06', endTime: '00:02:28' },
      { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'What HTTP methods are commonly used in REST APIs?', startTime: '00:02:35', endTime: '00:02:42', isFollowUp: true },
      { speakerRole: 'candidate', speakerName: 'Aarav Kulkarni', text: 'GET, POST, PUT, PATCH, and DELETE.', startTime: '00:02:43', endTime: '00:03:00' },
      { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'How do you tune PostgreSQL indexes? Also, how do you handle deadlocks?', startTime: '00:04:00', endTime: '00:04:12' },
      { speakerRole: 'candidate', speakerName: 'Aarav Kulkarni', text: 'Using EXPLAIN ANALYZE and consistent lock ordering.', startTime: '00:04:13', endTime: '00:04:40' },
      { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'Explain Kubernetes PodDisruptionBudgets.', startTime: '00:05:00', endTime: '00:05:06' },
      { speakerRole: 'evaluator', speakerName: 'Siddharth Verma', text: 'What is FastAPI dependency injection?', startTime: '00:05:20', endTime: '00:05:26' },
      { speakerRole: 'candidate', speakerName: 'Aarav Kulkarni', text: 'Depends() resolves shared resources per request.', startTime: '00:05:27', endTime: '00:05:50' },
    ];

    const procRes = await api<{
      transcript: {
        questions: Array<{
          id: string;
          parentQuestionId: string | null;
          questionNumber: string;
          questionText: string;
          status: string;
          answer: { answerText: string } | null;
        }>;
      };
    }>('/api/v1/transcripts/INT-2026-001/process', {
      method: 'POST',
      token: eval1Token,
      body: { utterances, provider: 'diarized-engine', consentObtained: true, finalize: false },
    });

    assert.equal(procRes.status, 200);
    const qs = procRes.data.transcript.questions;
    // Filler ("Hello...", "Okay, got it.") must NOT become questions
    assert.ok(!qs.some((q) => q.questionText.includes('Okay, got it')));

    // Follow-up linked to Q2 ("What is a REST API?")
    const q2 = qs.find((q) => q.questionText.includes('REST API?'));
    const followUp = qs.find((q) => q.questionText.includes('HTTP methods'));
    assert.ok(q2 && followUp);
    assert.equal(followUp.parentQuestionId, q2.id);
    assert.equal(followUp.questionNumber, '2.1');

    // Unanswered question detected
    const unanswered = qs.find((q) => q.questionText.includes('PodDisruptionBudgets'));
    assert.ok(unanswered);
    assert.equal(unanswered.status, 'Unanswered');

    // Edit question & answer and verify edit history preserved
    const editRes = await api<{ transcript: { editHistory: Array<{ previousText: string; newText: string }>; questions: Array<{ id: string; originalText: string; isEdited: boolean }> } }>(
      `/api/v1/transcripts/INT-2026-001/questions/${q2.id}`,
      {
        method: 'PATCH',
        token: eval1Token,
        body: { questionText: 'What is a RESTful API architecture?' },
      }
    );
    assert.equal(editRes.status, 200);
    const editedQ = editRes.data.transcript.questions.find((q) => q.id === q2.id);
    assert.equal(editedQ?.isEdited, true);
    assert.equal(editedQ?.originalText, 'What is a REST API?');
    assert.ok(editRes.data.transcript.editHistory.length >= 1);

    // Finalize transcript
    const finRes = await api<{ transcript: { status: string } }>('/api/v1/transcripts/INT-2026-001/finalize', {
      method: 'POST',
      token: eval1Token,
      body: { summaryNotes: 'Strong Python & FastAPI answers.' },
    });
    assert.equal(finRes.status, 200);
    assert.equal(finRes.data.transcript.status, 'Finalized');

    // Download PDF and DOCX
    const pdfRes = await api('/api/v1/transcripts/INT-2026-001/export?format=pdf', { token: eval1Token, raw: true });
    assert.equal(pdfRes.status, 200);
    assert.match(pdfRes.contentType || '', /application\/pdf/);
    assert.equal(pdfRes.buffer?.subarray(0, 8).toString('utf8'), '%PDF-1.4');

    const docxRes = await api('/api/v1/transcripts/INT-2026-001/export?format=docx', { token: eval1Token, raw: true });
    assert.equal(docxRes.status, 200);
    assert.match(docxRes.contentType || '', /wordprocessingml\.document/);
    assert.equal(docxRes.buffer?.subarray(0, 2).toString('utf8'), 'PK');
  });
});

describe('5. Role-Based Calendar Access & Backend Security', () => {
  it('allows evaluator to view only their own calendar with client names and buffer events, and blocks access to other evaluators', async () => {
    // EV-01 sees only EV-01 events
    const ownCal = await api<{ scope: string; events: Array<{ evaluatorId: string; eventType: string; clientName: string }> }>(
      '/api/v1/calendar',
      { token: eval1Token }
    );
    assert.equal(ownCal.status, 200);
    assert.equal(ownCal.data.scope, 'self');
    assert.ok(ownCal.data.events.every((e) => e.evaluatorId === 'EV-01'));
    assert.ok(ownCal.data.events.some((e) => e.eventType === 'buffer'));
    assert.ok(ownCal.data.events.some((e) => e.clientName === 'Infosys'));

    // EV-01 attempting to view EV-02 calendar -> 403 Forbidden
    const otherCal = await api('/api/v1/calendar?evaluatorId=EV-02', { token: eval1Token });
    assert.equal(otherCal.status, 403);

    // EV-01 attempting to view EV-02 profile or availability -> 403 Forbidden
    const otherProfile = await api('/api/v1/evaluators/EV-02', { token: eval1Token });
    assert.equal(otherProfile.status, 403);

    // EV-01 attempting to view EV-02 transcript (INT-2026-002 belongs to EV-02) -> 403 Forbidden
    const otherTranscript = await api('/api/v1/transcripts/INT-2026-002', { token: eval1Token });
    assert.equal(otherTranscript.status, 403);

    // EV-01 attempting Admin endpoints -> 403 Forbidden
    const adminDash = await api('/api/v1/admin/dashboard', { token: eval1Token });
    assert.equal(adminDash.status, 403);

    // EV-02 sees only EV-02 events
    const ev2Cal = await api<{ events: Array<{ evaluatorId: string; clientName: string }> }>('/api/v1/calendar', {
      token: eval2Token,
    });
    assert.equal(ev2Cal.status, 200);
    assert.ok(ev2Cal.data.events.every((e) => e.evaluatorId === 'EV-02'));
    assert.ok(ev2Cal.data.events.some((e) => e.clientName === 'JPMorgan Chase (JPMC)'));

    // Admin sees consolidated calendar with both EV-01 and EV-02
    const adminCal = await api<{ scope: string; events: Array<{ evaluatorId: string }> }>('/api/v1/calendar', {
      token: adminToken,
    });
    assert.equal(adminCal.status, 200);
    assert.equal(adminCal.data.scope, 'admin');
    const evalIds = new Set(adminCal.data.events.map((e) => e.evaluatorId));
    assert.ok(evalIds.has('EV-01') && evalIds.has('EV-02'));
  });
});

it('shows recruiter-submitted candidate details and resume to admins', async () => {
  const recruiterLogin = await api<{ token: string; user: { name: string } }>('/api/v1/auth/demo-switch', {
    method: 'POST',
    body: { role: 'RECRUITER' },
  });
  assert.equal(recruiterLogin.status, 200);

  const resume = Buffer.from('%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\nstartxref\n0\n%%EOF\n');
  const created = await api<{ candidate: { id: string } }>('/api/v1/candidates', {
    method: 'POST',
    token: recruiterLogin.data.token,
    body: {
      name: 'Resume Flow Candidate',
      email: 'resume-flow@example.test',
      appliedPosition: 'Backend Engineer',
      clientName: 'Infosys',
      location: 'Pune',
      jobDescription: 'Build and maintain backend services.',
      primarySkills: ['Python'],
      resumeName: 'candidate.pdf',
      resumeBase64: resume.toString('base64'),
      createInterviewRequest: false,
    },
  });
  assert.equal(created.status, 201);

  const listed = await api<{ candidates: Array<Record<string, unknown>> }>('/api/v1/candidates', { token: adminToken });
  assert.equal(listed.status, 200);
  const candidate = listed.data.candidates.find(({ id }) => id === created.data.candidate.id);
  assert.ok(candidate);
  assert.equal(candidate.clientName, 'Infosys');
  assert.equal(candidate.location, 'Pune');
  assert.equal(candidate.recruiterName, recruiterLogin.data.user.name);
  assert.equal(candidate.jobDescription, 'Build and maintain backend services.');
  assert.equal(candidate.resumeName, 'candidate.pdf');
  assert.equal(candidate.hasResumeFile, true);

  const submittedRequest = await api<{ interview: { id: string; candidateId: string; status: string; scheduledStart: string | null } }>(
    '/api/v1/interviews',
    {
      method: 'POST',
      token: recruiterLogin.data.token,
      body: {
        candidateId: created.data.candidate.id,
        instructions: 'Review Python service design.',
        scheduledStart: '2026-12-18T10:00:00.000Z',
        timezone: 'Asia/Kolkata',
      },
    }
  );
  assert.equal(submittedRequest.status, 201);
  assert.equal(submittedRequest.data.interview.candidateId, created.data.candidate.id);
  assert.equal(submittedRequest.data.interview.status, 'Evaluation Requested');
  assert.equal(submittedRequest.data.interview.scheduledStart, '2026-12-18T10:00:00.000Z');

  const duplicateRequest = await api<{ interview: { id: string } }>('/api/v1/interviews', {
    method: 'POST',
    token: recruiterLogin.data.token,
    body: { candidateId: created.data.candidate.id },
  });
  assert.equal(duplicateRequest.status, 201);
  assert.equal(duplicateRequest.data.interview.id, submittedRequest.data.interview.id);

  const refreshedCandidates = await api<{ candidates: Array<Record<string, unknown>> }>('/api/v1/candidates', { token: adminToken });
  const refreshedCandidate = refreshedCandidates.data.candidates.find(({ id }) => id === created.data.candidate.id);
  assert.ok(refreshedCandidate);
  assert.equal(refreshedCandidate.interviewId, submittedRequest.data.interview.id);
  assert.equal(refreshedCandidate.evaluationStatus, 'Evaluation Requested');
  assert.equal(refreshedCandidate.scheduledStart, '2026-12-18T10:00:00.000Z');

  const slotCandidate = await api<{ candidate: { id: string } }>('/api/v1/candidates', {
    method: 'POST',
    token: recruiterLogin.data.token,
    body: {
      name: 'Availability Booking Candidate',
      email: 'availability-booking@example.test',
      appliedPosition: 'Platform Engineer',
      clientName: 'Infosys',
      location: 'Pune',
      jobDescription: 'Operate cloud infrastructure.',
      primarySkills: ['AWS'],
      createInterviewRequest: false,
    },
  });
  assert.equal(slotCandidate.status, 201);
  const slotRequest = await api<{ interview: { id: string; candidateId: string; evaluatorId: string; status: string; scheduledStart: string; scheduledEnd: string; timezone: string } }>(
    '/api/v1/interviews',
    {
      method: 'POST',
      token: recruiterLogin.data.token,
      body: {
        candidateId: slotCandidate.data.candidate.id,
        evaluatorId: 'EV-01',
        scheduledStart: '2030-01-15T15:00:00.000Z',
        scheduledEnd: '2030-01-15T16:00:00.000Z',
        timezone: 'America/New_York',
        meetingLink: 'https://meet.example.test/availability-booking',
      },
    }
  );
  assert.equal(slotRequest.status, 201);
  assert.equal(slotRequest.data.interview.candidateId, slotCandidate.data.candidate.id);
  assert.equal(slotRequest.data.interview.evaluatorId, 'EV-01');
  assert.equal(slotRequest.data.interview.status, 'Scheduled');
  assert.equal(slotRequest.data.interview.scheduledStart, '2030-01-15T15:00:00.000Z');
  assert.equal(slotRequest.data.interview.scheduledEnd, '2030-01-15T16:00:00.000Z');
  assert.equal(slotRequest.data.interview.timezone, 'America/New_York');

  const duplicateSlotCandidate = await api<{ candidate: { id: string } }>('/api/v1/candidates', {
    method: 'POST',
    token: recruiterLogin.data.token,
    body: {
      name: 'Second Availability Booking Candidate',
      email: 'availability-booking-second@example.test',
      appliedPosition: 'Platform Engineer',
      clientName: 'Infosys',
      location: 'Pune',
      jobDescription: 'Operate cloud infrastructure.',
      primarySkills: ['AWS'],
      createInterviewRequest: false,
    },
  });
  const duplicateSlot = await api<{ error: string }>('/api/v1/interviews', {
    method: 'POST',
    token: recruiterLogin.data.token,
    body: {
      candidateId: duplicateSlotCandidate.data.candidate.id,
      evaluatorId: 'EV-01',
      scheduledStart: '2030-01-15T15:00:00.000Z',
      scheduledEnd: '2030-01-15T16:00:00.000Z',
      timezone: 'America/New_York',
      meetingLink: 'https://meet.example.test/availability-booking-duplicate',
    },
  });
  assert.equal(duplicateSlot.status, 409);

  const resumePath = '/api/v1/candidates/' + created.data.candidate.id + '/resume';
  const download = await api(resumePath, { token: adminToken, raw: true });
  assert.equal(download.status, 200);
  assert.deepEqual(download.buffer, resume);
  assert.match(download.contentType || '', /^application\/pdf\b/);
  assert.match(download.contentDisposition || '', /inline/);
  assert.match(download.contentDisposition || '', /filename="candidate\.pdf"/);
  assert.match(download.contentDisposition || '', /filename\*=UTF-8''candidate\.pdf/);
  assert.equal((await api(resumePath)).status, 401);
  assert.equal((await api(resumePath, { token: eval1Token, raw: true })).status, 403);

  const secondResume = Buffer.from('%PDF-1.7\n2 0 obj\n<< /Type /Catalog >>\nendobj\nstartxref\n0\n%%EOF\n');
  const updated = await api(`/api/v1/candidates/${created.data.candidate.id}`, {
    method: 'PATCH',
    token: recruiterLogin.data.token,
    body: {
      resumeName: 'candidate alternate.pdf',
      resumeBase64: secondResume.toString('base64'),
    },
  });
  assert.equal(updated.status, 200);
  const secondDownload = await api(resumePath, { token: recruiterLogin.data.token, raw: true });
  assert.equal(secondDownload.status, 200);
  assert.deepEqual(secondDownload.buffer, secondResume);
  assert.match(secondDownload.contentType || '', /^application\/pdf\b/);
  assert.match(secondDownload.contentDisposition || '', /filename="candidate alternate\.pdf"/);
});

it('validates resume and JD PDF blobs and retains their original filenames', async () => {
  const makePdf = (title: string) => new Blob([
    `%PDF-1.7\n1 0 obj\n<< /Type /Catalog /Title (${title}) >>\nendobj\nstartxref\n0\n%%EOF\n`,
  ], { type: 'application/octet-stream' });

  const resume = await prepareCandidateDocument(makePdf('Resume'), 'Original_Resume.pdf', 'application/octet-stream');
  const jd = await prepareCandidateDocument(makePdf('Job Description'), 'Backend_Job_Description.pdf', 'application/pdf');

  assert.equal(resume.name, 'Original_Resume.pdf');
  assert.equal(jd.name, 'Backend_Job_Description.pdf');
  assert.equal(resume.blob.type, 'application/pdf');
  assert.equal(jd.blob.type, 'application/pdf');
  assert.match(await resume.blob.text(), /Resume/);
  assert.match(await jd.blob.text(), /Job Description/);
  await assert.rejects(
    prepareCandidateDocument(new Blob(['not a PDF']), 'corrupt.pdf', 'application/pdf'),
    /invalid or incomplete/
  );
  await assert.rejects(
    prepareCandidateDocument(new Blob(['unsupported']), 'unknown.txt', 'text/plain'),
    /Unsupported file type/
  );
});

it('only allows admins to deactivate evaluator accounts and supports reactivation', async () => {
  const profilePath = '/api/v1/evaluators/EV-01';
  const statusPath = profilePath + '/active';
  const updateStatus = (token: string, active: boolean) => api<{ evaluator: { active: boolean } }>(
    statusPath, { method: 'PATCH', token, body: { active } },
  );
  assert.equal((await updateStatus(eval1Token, false)).status, 403);

  const deactivated = await updateStatus(adminToken, false);
  assert.equal(deactivated.status, 200);
  assert.equal(deactivated.data.evaluator.active, false);
  assert.equal((await api('/api/v1/auth/me', { token: eval1Token })).status, 401);

  const reactivated = await updateStatus(adminToken, true);
  assert.equal(reactivated.status, 200);
  assert.equal(reactivated.data.evaluator.active, true);
  assert.equal((await api('/api/v1/auth/me', { token: eval1Token })).status, 200);
});

describe('7. Recruiter->Admin->Evaluator Invite Link Propagation & Swap Requests', () => {
  it('propagates recruiter invite links through admin assignment into evaluator interviews and calendar, and processes swap requests securely', async () => {
    const recLogin = await api<{ token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'recruiter', password: 'demo1234' },
    });
    assert.equal(recLogin.status, 200);
    const recToken = recLogin.data.token;

    const candRes = await api<{ candidate: { id: string; interviewId: string; recruiterInviteLink: string } }>(
      '/api/v1/candidates',
      {
        method: 'POST',
        token: recToken,
        body: {
          name: 'Invite Flow Candidate',
          email: 'invite.flow@example.org',
          appliedPosition: 'Senior Python Architect',
          clientId: 'CL-01',
          primarySkills: ['Python', 'FastAPI'],
          requiredExperienceYears: 5,
          jobDescription: 'Lead Python APIs and cloud migration.',
          resumeName: 'InviteFlow_Resume.pdf',
          resumeText: '6 years Python, 4 years FastAPI.',
          recruiterInviteLink: 'https://zoom.us/j/7766554433?pwd=recruiterinvite',
          recruiterInvitePlatform: 'Zoom',
        },
      }
    );
    assert.equal(candRes.status, 201);
    assert.equal(candRes.data.candidate.recruiterInviteLink, 'https://zoom.us/j/7766554433?pwd=recruiterinvite');
    const interviewId = candRes.data.candidate.interviewId;

    // Admin assigns to EV-01 on 2026-12-15 (clean date) without entering manual link
    const assignRes = await api<{
      interview: { meetingLink: string; recruiterInviteLink: string; inviteSentBy: string; inviteForwardedBy: string };
    }>(`/api/v1/interviews/${interviewId}/assign`, {
      method: 'POST',
      token: adminToken,
      body: {
        evaluatorId: 'EV-01',
        startIso: '2026-12-15T06:00:00.000Z',
        endIso: '2026-12-15T07:00:00.000Z',
        timezone: 'Asia/Kolkata',
        meetingPlatform: 'Zoom',
      },
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.data.interview.meetingLink, 'https://zoom.us/j/7766554433?pwd=recruiterinvite');
    assert.ok(assignRes.data.interview.inviteSentBy.includes('Ananya Sharma'));
    assert.ok(assignRes.data.interview.inviteForwardedBy.includes('Meera Nair'));

    // Evaluator sees the same invite link, jobDescription, and resumeText in calendar
    const calRes = await api<{
      events: Array<{ interviewId: string | null; meetingLink: string | null; jobDescription: string; resumeText: string }>;
    }>('/api/v1/calendar', { token: eval1Token });
    assert.equal(calRes.status, 200);
    const calEvent = calRes.data.events.find((e) => e.interviewId === interviewId);
    assert.ok(calEvent);
    assert.equal(calEvent.meetingLink, 'https://zoom.us/j/7766554433?pwd=recruiterinvite');
    assert.equal(calEvent.jobDescription, 'Lead Python APIs and cloud migration.');
    assert.equal(calEvent.resumeText, '6 years Python, 4 years FastAPI.');

    // Other evaluator cannot request swap on EV-01's interview -> 403
    const forbiddenSwap = await api(`/api/v1/interviews/${interviewId}/request-swap`, {
      method: 'POST',
      token: eval2Token,
      body: { reason: 'Unauthorized attempt' },
    });
    assert.equal(forbiddenSwap.status, 403);

    // Assigned evaluator requests swap -> 201
    const swapRes = await api<{
      interview: { swapRequest: { status: string; reason: string } | null };
      swapRequest: { id: string; status: string };
    }>(`/api/v1/interviews/${interviewId}/request-swap`, {
      method: 'POST',
      token: eval1Token,
      body: { reason: 'Client production release overlap at requested hour' },
    });
    assert.equal(swapRes.status, 201);
    assert.equal(swapRes.data.swapRequest.status, 'Pending Admin Review');
    assert.equal(swapRes.data.interview.swapRequest?.status, 'Pending Admin Review');

    // Duplicate open swap request rejected -> 409
    const dupSwap = await api(`/api/v1/interviews/${interviewId}/request-swap`, {
      method: 'POST',
      token: eval1Token,
      body: { reason: 'Duplicate' },
    });
    assert.equal(dupSwap.status, 409);

    // Admin notifications include the swap request
    const notifs = await api<{ notifications: Array<{ title: string; relatedRecordId: string }> }>(
      '/api/v1/admin/notifications',
      { token: adminToken }
    );
    assert.equal(notifs.status, 200);
    assert.ok(
      notifs.data.notifications.some(
        (n) => n.title === 'Evaluator Swap Requested' && n.relatedRecordId === interviewId
      )
    );
  });

  it('builds valid %PDF-1.4 files for Candidate Resume and Technical Evaluation Sheet downloads', () => {
    const resumePdf = buildCandidateResumePdfBytes({
      candidateName: 'Rohan Malhotra',
      appliedPosition: 'Staff Python Backend Engineer',
      clientName: 'Infosys',
      email: 'rohan@example.org',
      phone: '+91 98202 88321',
      requiredSkills: ['Python', 'FastAPI', 'PostgreSQL'],
      resumeText: '7 years Python backend engineering.',
    });
    const resumeText = Buffer.from(resumePdf).toString('utf8');
    assert.equal(resumeText.slice(0, 8), '%PDF-1.4');
    assert.ok(resumeText.includes('Rohan Malhotra'));
    assert.ok(resumeText.includes('Infosys'));

    const sheetPdf = buildEvaluationSheetPdfBytes({
      candidateName: 'Rohan Malhotra',
      evaluationId: 'EVAL-2026-004',
      skills: 'Python, FastAPI, PostgreSQL',
      evaluationDate: '11 Dec 2026',
      overallRating: 4.5,
      rows: [
        { id: '1', criterion: 'Python Internals', rating: 4.5, remarks: 'Strong concurrency knowledge.' },
      ],
    });
    const sheetText = Buffer.from(sheetPdf).toString('utf8');
    assert.equal(sheetText.slice(0, 8), '%PDF-1.4');
    assert.ok(sheetText.includes('TECHNICAL EVALUATION SHEET'));
    assert.ok(sheetText.includes('Python Internals'));
    assert.ok(sheetText.includes('Calculated Overall Rating: 4.5 / 5.0'));

    const jdPdf = buildJobDescriptionPdfBytes({
      candidateName: 'Neha Deshmukh',
      appliedPosition: 'Staff FastAPI Engineer',
      clientName: 'JPMorgan Chase (JPMC)',
      requiredSkills: ['Python', 'FastAPI', 'PostgreSQL'],
      jobDescription: 'Architect resilient FastAPI payment gateways.',
      instructions: 'Assess async concurrency.',
    });
    const jdText = Buffer.from(jdPdf).toString('utf8');
    assert.equal(jdText.slice(0, 8), '%PDF-1.4');
    assert.ok(jdText.includes('JOB DESCRIPTION'));
    assert.ok(jdText.includes('Staff FastAPI Engineer'));

    const historyPdf = buildEvaluatorHistoryPdfBytes({
      evaluatorName: 'Siddharth Verma',
      employeeId: 'EMP-TE-101',
      department: 'Backend Engineering',
      periodTitle: 'Yearly Report (2026)',
      generatedAt: '14 Dec 2026',
      totals: { total: 3, completed: 2, selected: 1, rejected: 1, incomplete: 1, avgRating: '4.5 / 5.0' },
      periodSummaries: [{ periodLabel: '2026-12', total: 3, completed: 2, selected: 1, rejected: 1, incomplete: 1, avgRating: '4.5 / 5.0' }],
      records: [
        { candidateName: 'Neha Deshmukh', appliedPosition: 'Staff FastAPI Engineer', clientName: 'JPMorgan Chase (JPMC)', dateLabel: '14 Dec 2026', outcomeLabel: 'Completed · Selected', ratingLabel: '4.5 / 5.0' },
      ],
    });
    const histText = Buffer.from(historyPdf).toString('utf8');
    assert.equal(histText.slice(0, 8), '%PDF-1.4');
    assert.ok(histText.includes('APPRAISAL REPORT'));
    assert.ok(histText.includes('Siddharth Verma'));
  });

  it('requires reason when completing an interview as Incomplete and persists completion outcome & candidateDecision', async () => {
    const missingReason = await api('/api/v1/interviews/INT-2026-105/complete', {
      method: 'POST',
      token: eval1Token,
      body: { completionOutcome: 'Incomplete' },
    });
    assert.equal(missingReason.status, 400);

    const incompleteRes = await api<{
      interview: { status: string; completionOutcome: string; candidateDecision: string | null; incompleteReason: string | null };
    }>('/api/v1/interviews/INT-2026-105/complete', {
      method: 'POST',
      token: eval1Token,
      body: {
        completionOutcome: 'Incomplete',
        incompleteReason: 'Candidate Technical / Network Issue',
      },
    });
    assert.equal(incompleteRes.status, 200);
    assert.equal(incompleteRes.data.interview.status, 'Completed');
    assert.equal(incompleteRes.data.interview.completionOutcome, 'Incomplete');
    assert.equal(incompleteRes.data.interview.candidateDecision, null);
    assert.equal(incompleteRes.data.interview.incompleteReason, 'Candidate Technical / Network Issue');

    const successRes = await api<{
      interview: { status: string; completionOutcome: string; candidateDecision: string | null; incompleteReason: string | null };
    }>('/api/v1/interviews/INT-2026-106/complete', {
      method: 'POST',
      token: eval1Token,
      body: { completionOutcome: 'Completed Successfully', candidateDecision: 'Selected' },
    });
    assert.equal(successRes.status, 200);
    assert.equal(successRes.data.interview.status, 'Completed');
    assert.equal(successRes.data.interview.completionOutcome, 'Completed Successfully');
    assert.equal(successRes.data.interview.candidateDecision, 'Selected');
    assert.equal(successRes.data.interview.incompleteReason, null);

    // Evaluator requests reschedule for incomplete interview -> 200 and notifies Admin; cross-evaluator -> 403
    const forbiddenResched = await api('/api/v1/interviews/INT-2026-105/request-reschedule', {
      method: 'POST',
      token: eval2Token,
      body: { reason: 'Unauthorized' },
    });
    assert.equal(forbiddenResched.status, 403);

    const reschedRes = await api<{ ok: boolean }>('/api/v1/interviews/INT-2026-105/request-reschedule', {
      method: 'POST',
      token: eval1Token,
      body: { reason: 'Candidate Technical / Network Issue' },
    });
    assert.equal(reschedRes.status, 200);
    assert.equal(reschedRes.data.ok, true);
  });
});

describe('8. Main Admin-Assigned Working Shifts, Break Times & Evaluator Payroll', () => {
  it('allows Main Admin to manage Shift Master, assign shift/payroll at creation, propagate shift updates, block non-Main-Admin overrides, and enforce shift breaks', async () => {
    const mainAdminLogin = await api<{ token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'admin', password: 'demo1234' },
    });
    assert.equal(mainAdminLogin.status, 200);
    const mainAdminToken = mainAdminLogin.data.token;

    const shiftsRes = await api<{ shifts: Array<{ id: string; name: string; breakTimes: Array<{ label: string }> }> }>(
      '/api/v1/evaluators/shifts',
      { token: mainAdminToken }
    );
    assert.equal(shiftsRes.status, 200);
    assert.ok(shiftsRes.data.shifts.some((s) => s.id === 'SHF-AFTERNOON'));

    // Main Admin creates a new Shift Master record in backend DB
    const customShiftRes = await api<{ shift: { id: string; code: string; name: string; startTime: string; endTime: string } }>(
      '/api/v1/evaluators/shifts',
      {
        method: 'POST',
        token: mainAdminToken,
        body: {
          code: 'NIGHT-US',
          name: 'US Night Shift',
          market: 'US',
          timezone: 'America/New_York',
          workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
          startTime: '18:00',
          endTime: '03:00',
          breakTimes: [{ label: 'Midnight Break', startTime: '21:30', endTime: '22:00', type: 'Other' }],
        },
      }
    );
    assert.equal(customShiftRes.status, 201);
    const createdShiftId = customShiftRes.data.shift.id;

    // Main Admin creates evaluator with Afternoon/EMEA Shift & Hybrid Payroll
    const createdRes = await api<{
      evaluator: {
        id: string;
        shiftId: string;
        shiftName: string;
        workingHoursStart: string;
        workingHoursEnd: string;
        breakTimes: Array<{ label: string; startTime: string; endTime: string }>;
        payrollType: string;
        monthlySalary: number;
        ratePerEvaluation: number;
        currency: string;
      };
    }>('/api/v1/evaluators', {
      method: 'POST',
      token: mainAdminToken,
      body: {
        name: 'Shift Test Evaluator',
        email: 'shift.eval@sylvaeval.com',
        shiftId: createdShiftId,
        payrollType: 'Hybrid',
        monthlySalary: 95000,
        ratePerEvaluation: 2500,
        currency: 'INR',
      },
    });
    assert.equal(createdRes.status, 201);
    const newEval = createdRes.data.evaluator;
    assert.equal(newEval.shiftId, createdShiftId);
    assert.equal(newEval.workingHoursStart, '18:00');
    assert.equal(newEval.workingHoursEnd, '03:00');
    assert.ok(newEval.breakTimes.some((b) => b.label === 'Midnight Break'));
    assert.equal(newEval.payrollType, 'Hybrid');
    assert.equal(newEval.monthlySalary, 95000);
    assert.equal(newEval.ratePerEvaluation, 2500);

    // Main Admin updates the Shift Master record -> propagates live to assigned evaluator
    const shiftUpdateRes = await api<{ shift: { startTime: string; endTime: string } }>(
      `/api/v1/evaluators/shifts/${createdShiftId}`,
      {
        method: 'PUT',
        token: mainAdminToken,
        body: {
          code: 'NIGHT-US',
          name: 'US Night Shift Updated',
          market: 'US',
          timezone: 'America/New_York',
          workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
          startTime: '19:00',
          endTime: '04:00',
          breakTimes: [{ label: 'Midnight Break', startTime: '22:00', endTime: '22:30', type: 'Other' }],
        },
      }
    );
    assert.equal(shiftUpdateRes.status, 200);

    const fetchedEvalRes = await api<{ evaluator: { shiftName: string; workingHoursStart: string; workingHoursEnd: string } }>(
      `/api/v1/evaluators/${newEval.id}`,
      { token: mainAdminToken }
    );
    assert.equal(fetchedEvalRes.status, 200);
    assert.equal(fetchedEvalRes.data.evaluator.shiftName, 'US Night Shift Updated');
    assert.equal(fetchedEvalRes.data.evaluator.workingHoursStart, '19:00');
    assert.equal(fetchedEvalRes.data.evaluator.workingHoursEnd, '04:00');

    // Evaluator and Evaluator Admin cannot alter shifts or payroll -> 403 Forbidden
    const evalAttempt = await api('/api/v1/evaluators/EV-01', {
      method: 'PATCH',
      token: eval1Token,
      body: { shiftId: 'SHF-MORNING', payrollType: 'Monthly Fixed', monthlySalary: 500000 },
    });
    assert.equal(evalAttempt.status, 403);

    const evalAdminAttempt = await api(`/api/v1/evaluators/${newEval.id}`, {
      method: 'PATCH',
      token: adminToken,
      body: { shiftId: 'SHF-MORNING', payrollType: 'Monthly Fixed', monthlySalary: 200000 },
    });
    assert.equal(evalAdminAttempt.status, 403);

    // Main Admin reassigns evaluator to Day Shift & Monthly Fixed payroll
    const reassigned = await api<{
      evaluator: {
        shiftId: string;
        shiftName: string;
        workingHoursStart: string;
        workingHoursEnd: string;
        breakTimes: Array<{ label: string; startTime: string; endTime: string }>;
        payrollType: string;
        monthlySalary: number;
      };
    }>(`/api/v1/evaluators/${newEval.id}`, {
      method: 'PATCH',
      token: mainAdminToken,
      body: {
        shiftId: 'SHF-DAY',
        payrollType: 'Monthly Fixed',
        monthlySalary: 140000,
        currency: 'INR',
      },
    });
    assert.equal(reassigned.status, 200);
    assert.equal(reassigned.data.evaluator.shiftId, 'SHF-DAY');
    assert.equal(reassigned.data.evaluator.workingHoursStart, '09:30');
    assert.equal(reassigned.data.evaluator.workingHoursEnd, '18:30');
    assert.ok(reassigned.data.evaluator.breakTimes.some((b) => b.label === 'Lunch Break'));
    assert.equal(reassigned.data.evaluator.payrollType, 'Monthly Fixed');
    assert.equal(reassigned.data.evaluator.monthlySalary, 140000);

    // Scheduling an interview during SHF-DAY Lunch Break (13:45-14:30 IST = 08:15-09:00 UTC) must be blocked
    const candRes = await api<{ candidate: { id: string } }>('/api/v1/candidates', {
      method: 'POST',
      token: adminToken,
      body: {
        name: 'Break Check Candidate',
        email: 'breakcheck@example.org',
        clientId: 'CL-01',
        appliedPosition: 'Backend Engineer',
        primarySkills: ['Python'],
        requiredExperienceYears: 4,
      },
    });
    assert.equal(candRes.status, 201);

    const reqRes = await api<{ interview: { id: string } }>('/api/v1/interviews', {
      method: 'POST',
      token: adminToken,
      body: {
        candidateId: candRes.data.candidate.id,
        appliedPosition: 'Backend Engineer',
        requiredSkills: ['Python'],
      },
    });
    assert.equal(reqRes.status, 201);

    const breakConflict = await api<{ error: string }>(`/api/v1/interviews/${reqRes.data.interview.id}/assign`, {
      method: 'POST',
      token: adminToken,
      body: {
        evaluatorId: newEval.id,
        startIso: '2026-12-17T08:15:00.000Z',
        endIso: '2026-12-17T09:15:00.000Z',
        timezone: 'Asia/Kolkata',
        meetingPlatform: 'Zoom',
        manualMeetingLink: 'https://zoom.us/j/break-test',
      },
    });
    assert.equal(breakConflict.status, 409);
    assert.match(breakConflict.data.error, /shift break/i);

    // Calendar reflects evaluator shift & breakTimes
    const calRes = await api<{
      evaluators: Array<{ id: string; shiftName?: string; breakTimes?: Array<{ label: string }> }>;
    }>('/api/v1/calendar', { token: eval1Token });
    assert.equal(calRes.status, 200);
    assert.ok(calRes.data.evaluators[0].shiftName);
    assert.ok((calRes.data.evaluators[0].breakTimes || []).length > 0);
  });
});

describe('9. Evaluator Feedback & Tech Evaluation Sheet Reflection in Tech Evaluator Admin & Recruiter', () => {
  it('hides drafts/incomplete sheets, reflects submitted sheets & feedbacks in both Tech Evaluator Admin and Recruiter logins, and enforces review RBAC', async () => {
    const recLogin = await api<{ token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'recruiter', password: 'demo1234' },
    });
    assert.equal(recLogin.status, 200);
    const recruiterToken = recLogin.data.token;

    // 1. Draft / incomplete tech sheet must NOT be shared with Admin or Recruiter
    const invalidSubmit = await api('/api/v1/feedback/sheets/submit/INT-2026-106', {
      method: 'POST',
      token: eval1Token,
      body: {
        status: 'Submitted',
        criteria: [{ id: 'c1', criterion: 'Python', rating: null, remarks: '' }],
      },
    });
    assert.equal(invalidSubmit.status, 400);

    const draftSave = await api('/api/v1/feedback/sheets/submit/INT-2026-106', {
      method: 'POST',
      token: eval1Token,
      body: {
        status: 'Draft',
        criteria: [{ id: 'c1', criterion: 'Python', rating: 4, remarks: 'Draft remark' }],
      },
    });
    assert.equal(draftSave.status, 201);

    const adminDraftCheck = await api<{ sheets: Array<{ evaluationId: string }> }>('/api/v1/feedback/sheets/list', {
      token: adminToken,
    });
    const recDraftCheck = await api<{ sheets: Array<{ evaluationId: string }> }>('/api/v1/feedback/sheets/list', {
      token: recruiterToken,
    });
    assert.ok(!adminDraftCheck.data.sheets.some((s) => s.evaluationId === 'INT-2026-106'));
    assert.ok(!recDraftCheck.data.sheets.some((s) => s.evaluationId === 'INT-2026-106'));

    // 2. Submit complete Tech Evaluation Sheet -> visible to BOTH Tech Evaluator Admin & Recruiter
    const sheetSubmit = await api<{ sheet: { id: string; status: string } }>('/api/v1/feedback/sheets/submit/INT-2026-106', {
      method: 'POST',
      token: eval1Token,
      body: {
        status: 'Submitted',
        criteria: [
          { id: 'c1', criterion: 'Python & FastAPI', rating: 5, remarks: 'Strong async design' },
          { id: 'c2', criterion: 'System Design', rating: 4, remarks: 'Clear scaling strategy' },
        ],
      },
    });
    assert.equal(sheetSubmit.status, 200);
    const sheetId = sheetSubmit.data.sheet.id;

    const adminSheets = await api<{ sheets: Array<{ id: string; evaluationId: string; reportStatus: string; overallRating: number }> }>(
      '/api/v1/feedback/sheets/list',
      { token: adminToken }
    );
    const recSheets = await api<{ sheets: Array<{ id: string; evaluationId: string; reportStatus: string; overallRating: number }> }>(
      '/api/v1/feedback/sheets/list',
      { token: recruiterToken }
    );
    assert.equal(adminSheets.status, 200);
    assert.equal(recSheets.status, 200);
    assert.ok(adminSheets.data.sheets.some((s) => s.id === sheetId && s.overallRating === 4.5));
    assert.ok(recSheets.data.sheets.some((s) => s.id === sheetId && s.overallRating === 4.5));

    // 3. Submit Evaluation Feedback (including Recommended with Conditions on incomplete/rejected flow) -> visible to BOTH Admin & Recruiter
    const fbSubmit = await api<{ feedback: { id: string; status: string; recommendation: string } }>(
      '/api/v1/feedback/submit/INT-2026-105',
      {
        method: 'POST',
        token: eval1Token,
        body: {
          overallRating: 3.4,
          recommendation: 'Recommended with Conditions',
          strengths: 'Good fundamentals when connected',
          areasOfImprovement: 'Session dropped due to candidate network issue',
          additionalComments: 'Recommend follow-up slot',
          conclusion: 'Recommended with Conditions',
          ratings: [
            { skillName: 'Technical Skills', rating: 4, remarks: '' },
            { skillName: 'Communication Skills', rating: 3, remarks: '' },
          ],
        },
      }
    );
    assert.equal(fbSubmit.status, 201);
    const feedbackId = fbSubmit.data.feedback.id;

    const adminFeedbacks = await api<{ feedback: Array<{ id: string; interviewId: string; status: string; recommendation: string }> }>(
      '/api/v1/feedback',
      { token: adminToken }
    );
    const recFeedbacks = await api<{ feedback: Array<{ id: string; interviewId: string; status: string; recommendation: string }> }>(
      '/api/v1/feedback',
      { token: recruiterToken }
    );
    assert.equal(adminFeedbacks.status, 200);
    assert.equal(recFeedbacks.status, 200);
    assert.ok(adminFeedbacks.data.feedback.some((f) => f.id === feedbackId && f.recommendation === 'Recommended with Conditions'));
    assert.ok(recFeedbacks.data.feedback.some((f) => f.id === feedbackId && f.recommendation === 'Recommended with Conditions'));

    // 4. Tech Evaluator Admin approves sheet & feedback; Recruiter sees Approved status and cannot approve
    const recApproveAttempt = await api(`/api/v1/feedback/${feedbackId}/review`, {
      method: 'POST',
      token: recruiterToken,
      body: { action: 'Approved' },
    });
    assert.equal(recApproveAttempt.status, 403);

    const adminApproveSheet = await api(`/api/v1/feedback/sheets/${sheetId}/review`, {
      method: 'POST',
      token: adminToken,
      body: { action: 'Approved', comments: 'Verified by Tech Evaluator Admin' },
    });
    assert.equal(adminApproveSheet.status, 200);

    const adminApproveFb = await api(`/api/v1/feedback/${feedbackId}/review`, {
      method: 'POST',
      token: adminToken,
      body: { action: 'Approved', comments: 'Approved for recruiter pipeline' },
    });
    assert.equal(adminApproveFb.status, 200);

    const recSheetsAfter = await api<{ sheets: Array<{ id: string; reportStatus: string }> }>('/api/v1/feedback/sheets/list', {
      token: recruiterToken,
    });
    const recFeedbacksAfter = await api<{ feedback: Array<{ id: string; status: string }> }>('/api/v1/feedback', {
      token: recruiterToken,
    });
    assert.equal(recSheetsAfter.data.sheets.find((s) => s.id === sheetId)?.reportStatus, 'Approved');
    assert.equal(recFeedbacksAfter.data.feedback.find((f) => f.id === feedbackId)?.status, 'Approved');
  });
});

describe('7. Recruiter->Admin->Evaluator Invite Link Propagation & Swap Requests', () => {
  it('propagates recruiter invite links through admin assignment into evaluator interviews and calendar, and processes swap requests securely', async () => {
    const recLogin = await api<{ token: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'recruiter', password: 'demo1234' },
    });
    assert.equal(recLogin.status, 200);
    const recToken = recLogin.data.token;

    const candRes = await api<{ candidate: { id: string; interviewId: string; recruiterInviteLink: string } }>(
      '/api/v1/candidates',
      {
        method: 'POST',
        token: recToken,
        body: {
          name: 'Invite Flow Candidate',
          email: 'invite.flow@example.org',
          appliedPosition: 'Senior Python Architect',
          clientId: 'CL-01',
          primarySkills: ['Python', 'FastAPI'],
          requiredExperienceYears: 5,
          jobDescription: 'Lead Python APIs and cloud migration.',
          resumeName: 'InviteFlow_Resume.pdf',
          resumeText: '6 years Python, 4 years FastAPI.',
          recruiterInviteLink: 'https://zoom.us/j/7766554433?pwd=recruiterinvite',
          recruiterInvitePlatform: 'Zoom',
        },
      }
    );
    assert.equal(candRes.status, 201);
    assert.equal(candRes.data.candidate.recruiterInviteLink, 'https://zoom.us/j/7766554433?pwd=recruiterinvite');
    const interviewId = candRes.data.candidate.interviewId;

    // Admin assigns to EV-01 on 2026-12-15 (clean date) without entering manual link
    const assignRes = await api<{
      interview: { meetingLink: string; recruiterInviteLink: string; inviteSentBy: string; inviteForwardedBy: string };
    }>(`/api/v1/interviews/${interviewId}/assign`, {
      method: 'POST',
      token: adminToken,
      body: {
        evaluatorId: 'EV-01',
        startIso: '2026-12-15T06:00:00.000Z',
        endIso: '2026-12-15T07:00:00.000Z',
        timezone: 'Asia/Kolkata',
        meetingPlatform: 'Zoom',
      },
    });
    assert.equal(assignRes.status, 200);
    assert.equal(assignRes.data.interview.meetingLink, 'https://zoom.us/j/7766554433?pwd=recruiterinvite');
    assert.ok(assignRes.data.interview.inviteSentBy.includes('Ananya Sharma'));
    assert.ok(assignRes.data.interview.inviteForwardedBy.includes('Meera Nair'));

    // Evaluator sees the same invite link, jobDescription, and resumeText in calendar
    const calRes = await api<{
      events: Array<{ interviewId: string | null; meetingLink: string | null; jobDescription: string; resumeText: string }>;
    }>('/api/v1/calendar', { token: eval1Token });
    assert.equal(calRes.status, 200);
    const calEvent = calRes.data.events.find((e) => e.interviewId === interviewId);
    assert.ok(calEvent);
    assert.equal(calEvent.meetingLink, 'https://zoom.us/j/7766554433?pwd=recruiterinvite');
    assert.equal(calEvent.jobDescription, 'Lead Python APIs and cloud migration.');
    assert.equal(calEvent.resumeText, '6 years Python, 4 years FastAPI.');

    // Other evaluator cannot request swap on EV-01's interview -> 403
    const forbiddenSwap = await api(`/api/v1/interviews/${interviewId}/request-swap`, {
      method: 'POST',
      token: eval2Token,
      body: { reason: 'Unauthorized attempt' },
    });
    assert.equal(forbiddenSwap.status, 403);

    // Assigned evaluator requests swap -> 201
    const swapRes = await api<{
      interview: { swapRequest: { status: string; reason: string } | null };
      swapRequest: { id: string; status: string };
    }>(`/api/v1/interviews/${interviewId}/request-swap`, {
      method: 'POST',
      token: eval1Token,
      body: { reason: 'Client production release overlap at requested hour' },
    });
    assert.equal(swapRes.status, 201);
    assert.equal(swapRes.data.swapRequest.status, 'Pending Admin Review');
    assert.equal(swapRes.data.interview.swapRequest?.status, 'Pending Admin Review');

    // Duplicate open swap request rejected -> 409
    const dupSwap = await api(`/api/v1/interviews/${interviewId}/request-swap`, {
      method: 'POST',
      token: eval1Token,
      body: { reason: 'Duplicate' },
    });
    assert.equal(dupSwap.status, 409);

    // Admin notifications include the swap request
    const notifs = await api<{ notifications: Array<{ title: string; relatedRecordId: string }> }>(
      '/api/v1/admin/notifications',
      { token: adminToken }
    );
    assert.equal(notifs.status, 200);
    assert.ok(
      notifs.data.notifications.some(
        (n) => n.title === 'Evaluator Swap Requested' && n.relatedRecordId === interviewId
      )
    );
  });

  it('builds valid %PDF-1.4 files for Candidate Resume and Technical Evaluation Sheet downloads', () => {
    const resumePdf = buildCandidateResumePdfBytes({
      candidateName: 'Rohan Malhotra',
      appliedPosition: 'Staff Python Backend Engineer',
      clientName: 'Infosys',
      email: 'rohan@example.org',
      phone: '+91 98202 88321',
      requiredSkills: ['Python', 'FastAPI', 'PostgreSQL'],
      resumeText: '7 years Python backend engineering.',
    });
    const resumeText = Buffer.from(resumePdf).toString('utf8');
    assert.equal(resumeText.slice(0, 8), '%PDF-1.4');
    assert.ok(resumeText.includes('Rohan Malhotra'));
    assert.ok(resumeText.includes('Infosys'));

    const sheetPdf = buildEvaluationSheetPdfBytes({
      candidateName: 'Rohan Malhotra',
      evaluationId: 'EVAL-2026-004',
      skills: 'Python, FastAPI, PostgreSQL',
      evaluationDate: '11 Dec 2026',
      overallRating: 4.5,
      rows: [
        { id: '1', criterion: 'Python Internals', rating: 4.5, remarks: 'Strong concurrency knowledge.' },
      ],
    });
    const sheetText = Buffer.from(sheetPdf).toString('utf8');
    assert.equal(sheetText.slice(0, 8), '%PDF-1.4');
    assert.ok(sheetText.includes('TECHNICAL EVALUATION SHEET'));
    assert.ok(sheetText.includes('Python Internals'));
    assert.ok(sheetText.includes('Calculated Overall Rating: 4.5 / 5.0'));

    const jdPdf = buildJobDescriptionPdfBytes({
      candidateName: 'Neha Deshmukh',
      appliedPosition: 'Staff FastAPI Engineer',
      clientName: 'JPMorgan Chase (JPMC)',
      requiredSkills: ['Python', 'FastAPI', 'PostgreSQL'],
      jobDescription: 'Architect resilient FastAPI payment gateways.',
      instructions: 'Assess async concurrency.',
    });
    const jdText = Buffer.from(jdPdf).toString('utf8');
    assert.equal(jdText.slice(0, 8), '%PDF-1.4');
    assert.ok(jdText.includes('JOB DESCRIPTION'));
    assert.ok(jdText.includes('Staff FastAPI Engineer'));

    const historyPdf = buildEvaluatorHistoryPdfBytes({
      evaluatorName: 'Siddharth Verma',
      employeeId: 'EMP-TE-101',
      department: 'Backend Engineering',
      periodTitle: 'Yearly Report (2026)',
      generatedAt: '14 Dec 2026',
      totals: { total: 3, completed: 2, selected: 1, rejected: 1, incomplete: 1, avgRating: '4.5 / 5.0' },
      periodSummaries: [{ periodLabel: '2026-12', total: 3, completed: 2, selected: 1, rejected: 1, incomplete: 1, avgRating: '4.5 / 5.0' }],
      records: [
        { candidateName: 'Neha Deshmukh', appliedPosition: 'Staff FastAPI Engineer', clientName: 'JPMorgan Chase (JPMC)', dateLabel: '14 Dec 2026', outcomeLabel: 'Completed · Selected', ratingLabel: '4.5 / 5.0' },
      ],
    });
    const histText = Buffer.from(historyPdf).toString('utf8');
    assert.equal(histText.slice(0, 8), '%PDF-1.4');
    assert.ok(histText.includes('APPRAISAL REPORT'));
    assert.ok(histText.includes('Siddharth Verma'));
  });

  it('requires reason when completing an interview as Incomplete and persists completion outcome & candidateDecision', async () => {
    const missingReason = await api('/api/v1/interviews/INT-2026-005/complete', {
      method: 'POST',
      token: eval1Token,
      body: { completionOutcome: 'Incomplete' },
    });
    assert.equal(missingReason.status, 400);

    const incompleteRes = await api<{
      interview: { status: string; completionOutcome: string; candidateDecision: string | null; incompleteReason: string | null };
    }>('/api/v1/interviews/INT-2026-005/complete', {
      method: 'POST',
      token: eval1Token,
      body: {
        completionOutcome: 'Incomplete',
        incompleteReason: 'Candidate Technical / Network Issue',
      },
    });
    assert.equal(incompleteRes.status, 200);
    assert.equal(incompleteRes.data.interview.status, 'Completed');
    assert.equal(incompleteRes.data.interview.completionOutcome, 'Incomplete');
    assert.equal(incompleteRes.data.interview.candidateDecision, null);
    assert.equal(incompleteRes.data.interview.incompleteReason, 'Candidate Technical / Network Issue');

    const successRes = await api<{
      interview: { status: string; completionOutcome: string; candidateDecision: string | null; incompleteReason: string | null };
    }>('/api/v1/interviews/INT-2026-006/complete', {
      method: 'POST',
      token: eval1Token,
      body: { completionOutcome: 'Completed Successfully', candidateDecision: 'Selected' },
    });
    assert.equal(successRes.status, 200);
    assert.equal(successRes.data.interview.status, 'Completed');
    assert.equal(successRes.data.interview.completionOutcome, 'Completed Successfully');
    assert.equal(successRes.data.interview.candidateDecision, 'Selected');
    assert.equal(successRes.data.interview.incompleteReason, null);

    // Evaluator requests reschedule for incomplete interview -> 200 and notifies Admin; cross-evaluator -> 403
    const forbiddenResched = await api('/api/v1/interviews/INT-2026-005/request-reschedule', {
      method: 'POST',
      token: eval2Token,
      body: { reason: 'Unauthorized' },
    });
    assert.equal(forbiddenResched.status, 403);

    const reschedRes = await api<{ ok: boolean }>('/api/v1/interviews/INT-2026-005/request-reschedule', {
      method: 'POST',
      token: eval1Token,
      body: { reason: 'Candidate Technical / Network Issue' },
    });
    assert.equal(reschedRes.status, 200);
    assert.equal(reschedRes.data.ok, true);
  });
});
