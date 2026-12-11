import express from 'express';
import { getDb } from '../db/connection.ts';
import { requireAuth, requireRole } from '../middleware/auth.ts';
import { recordAudit } from '../services/auditService.ts';
import { recommendEvaluatorsForCandidate } from '../services/matchingService.ts';
import { getSchedulingConfig } from '../services/schedulingService.ts';

export const matchingRouter = express.Router();

matchingRouter.get('/recommendations/:candidateId', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const candidateId = String(req.params.candidateId);
  const startIso = typeof req.query.startIso === 'string' ? req.query.startIso : undefined;
  const endIso = typeof req.query.endIso === 'string' ? req.query.endIso : undefined;
  const durationMins = req.query.durationMins ? Number(req.query.durationMins) : undefined;
  const includeUnavailable = req.query.includeUnavailable === 'true';
  const interviewId = typeof req.query.interviewId === 'string' ? req.query.interviewId : undefined;

  try {
    const result = recommendEvaluatorsForCandidate({
      candidateId,
      interviewId,
      requestedStartIso: startIso,
      requestedEndIso: endIso,
      durationMins,
      includeUnavailable,
    });
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'Unable to generate recommendations.' });
  }
});

matchingRouter.get('/weights', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (_req, res) => {
  const config = getSchedulingConfig();
  res.json({
    skillWeight: config.skillWeight,
    experienceWeight: config.experienceWeight,
    preferenceWeight: config.preferenceWeight,
    availabilityWeight: config.availabilityWeight,
    bufferMinutes: config.bufferMinutes,
    defaultInterviewDurationMins: config.defaultInterviewDurationMins,
    defaultMeetingPlatform: config.defaultMeetingPlatform,
  });
});

matchingRouter.put('/weights', requireAuth, requireRole('EVALUATOR_ADMIN', 'MAIN_ADMIN'), (req, res) => {
  const { skillWeight, experienceWeight, preferenceWeight, availabilityWeight } = req.body as {
    skillWeight?: number;
    experienceWeight?: number;
    preferenceWeight?: number;
    availabilityWeight?: number;
  };

  const s = Number(skillWeight);
  const e = Number(experienceWeight);
  const p = Number(preferenceWeight);
  const a = Number(availabilityWeight);

  if ([s, e, p, a].some((n) => Number.isNaN(n) || n < 0 || n > 100) || s + e + p + a !== 100) {
    res.status(400).json({ error: 'Matching weights must be non-negative integers summing to 100%.' });
    return;
  }

  const db = getDb();
  const prev = getSchedulingConfig(db);
  const now = new Date().toISOString();

  db.prepare(`
    UPDATE scheduling_configurations
    SET skill_weight = ?, experience_weight = ?, preference_weight = ?, availability_weight = ?,
        updated_by = ?, updated_at = ?
  `).run(s, e, p, a, req.authUser!.name, now);

  recordAudit({
    userId: req.authUser!.id,
    userName: req.authUser!.name,
    userRole: req.authUser!.role,
    action: 'Matching Weights Updated',
    module: 'Settings & RBAC',
    recordReference: 'CFG-DEFAULT',
    previousValue: `${prev.skillWeight}/${prev.experienceWeight}/${prev.preferenceWeight}/${prev.availabilityWeight}`,
    updatedValue: `${s}/${e}/${p}/${a}`,
    details: `Updated matching weights to Skill ${s}%, Experience ${e}%, Preference ${p}%, Availability ${a}%`,
  });

  res.json({
    skillWeight: s,
    experienceWeight: e,
    preferenceWeight: p,
    availabilityWeight: a,
  });
});
