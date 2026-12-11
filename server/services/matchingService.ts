import { getDb } from '../db/connection.ts';
import { generateId } from '../utils/crypto.ts';
import { getSchedulingConfig, validateEvaluatorSlot } from './schedulingService.ts';

function normalizeSkill(skill: string): string {
  const s = skill.trim().toLowerCase().replace(/\.js$/i, '').replace(/\s+/g, ' ');
  const aliases: Record<string, string> = {
    postgres: 'postgresql',
    postgresql: 'postgresql',
    react: 'react',
    reactjs: 'react',
    node: 'node',
    nodejs: 'node',
    k8s: 'kubernetes',
    genai: 'generative ai',
    ml: 'machine learning',
    dl: 'deep learning',
  };
  return aliases[s] || s;
}

const EXPERTISE_FACTOR: Record<string, number> = {
  Expert: 1.0,
  Advanced: 0.9,
  Intermediate: 0.75,
  Beginner: 0.55,
};

function preferenceRankToScore(rank: number): number {
  if (rank <= 1) return 100;
  if (rank === 2) return 90;
  if (rank === 3) return 80;
  if (rank === 4) return 70;
  if (rank === 5) return 60;
  return Math.max(35, 100 - (rank - 1) * 10);
}

function findNextAvailableSlot(evaluatorId: string, fromIso: string, durationMins: number): string | null {
  const baseMs = Math.max(Date.now(), new Date(fromIso).getTime());
  // Round up to nearest 30 minutes
  const stepMs = 30 * 60 * 1000;
  const startScanMs = Math.ceil(baseMs / stepMs) * stepMs;
  const durationMs = durationMins * 60 * 1000;
  const maxSteps = 7 * 48; // 7 days in 30-min increments

  for (let i = 0; i < maxSteps; i++) {
    const candidateStart = new Date(startScanMs + i * stepMs).toISOString();
    const candidateEnd = new Date(startScanMs + i * stepMs + durationMs).toISOString();
    const check = validateEvaluatorSlot({
      evaluatorId,
      startIso: candidateStart,
      endIso: candidateEnd,
    });
    if (check.valid) {
      return candidateStart;
    }
  }
  return null;
}

export interface EvaluatorRecommendationItem {
  evaluatorId: string;
  evaluatorName: string;
  employeeId: string;
  department: string;
  timezone: string;
  availabilityStatus: string;
  totalScore: number;
  skillMatchScore: number;
  experienceScore: number;
  preferenceScore: number;
  availabilityScore: number;
  matchedSkills: Array<{
    skillName: string;
    isPrimary: boolean;
    evaluatorExperienceYears: number;
    expertiseLevel: string;
    preferenceRank: number;
  }>;
  missingSkills: string[];
  nextAvailableSlot: string | null;
  reason: string;
  isEligible: boolean;
  disqualifierReason: string | null;
}

export function recommendEvaluatorsForCandidate(params: {
  candidateId: string;
  interviewId?: string;
  requestedStartIso?: string;
  requestedEndIso?: string;
  durationMins?: number;
  includeUnavailable?: boolean;
}): {
  candidate: Record<string, unknown>;
  weights: { skillWeight: number; experienceWeight: number; preferenceWeight: number; availabilityWeight: number };
  bufferMinutes: number;
  recommendations: EvaluatorRecommendationItem[];
} {
  const db = getDb();
  const candidate = db.prepare('SELECT * FROM candidates WHERE id = ?').get(params.candidateId) as
    | Record<string, unknown>
    | undefined;
  if (!candidate) {
    throw new Error('Candidate not found');
  }

  const reqSkills = db
    .prepare('SELECT skill_name, is_primary, min_experience_years FROM candidate_required_skillsets WHERE candidate_id = ?')
    .all(params.candidateId) as Array<{ skill_name: string; is_primary: number; min_experience_years: number }>;

  const config = getSchedulingConfig(db);
  const durationMins = params.durationMins || Number(candidate.interview_duration_mins) || config.defaultInterviewDurationMins;

  let slotStartIso = params.requestedStartIso;
  let slotEndIso = params.requestedEndIso;
  if (!slotStartIso && candidate.preferred_date && candidate.preferred_time) {
    const candidateStart = new Date(`${String(candidate.preferred_date)}T${String(candidate.preferred_time)}:00.000Z`);
    if (!Number.isNaN(candidateStart.getTime())) {
      slotStartIso = candidateStart.toISOString();
      slotEndIso = new Date(candidateStart.getTime() + durationMins * 60 * 1000).toISOString();
    }
  } else if (slotStartIso && !slotEndIso) {
    slotEndIso = new Date(new Date(slotStartIso).getTime() + durationMins * 60 * 1000).toISOString();
  }

  const evaluators = db.prepare('SELECT ep.* FROM evaluator_profiles ep JOIN users u ON u.id = ep.user_id WHERE u.active = 1')
    .all() as Array<Record<string, unknown>>;
  const results: EvaluatorRecommendationItem[] = [];

  for (const ev of evaluators) {
    const evaluatorId = String(ev.id);
    const evalSkills = db
      .prepare(
        `SELECT es.id, es.skill_name, es.experience_years, es.expertise_level, es.is_primary,
                COALESCE(sp.preference_rank, 99) as preference_rank
         FROM evaluator_skillsets es
         LEFT JOIN skillset_preferences sp ON sp.skillset_id = es.id
         WHERE es.evaluator_id = ?
         ORDER BY preference_rank ASC`
      )
      .all(evaluatorId) as Array<{
      id: string;
      skill_name: string;
      experience_years: number;
      expertise_level: string;
      is_primary: number;
      preference_rank: number;
    }>;

    const evalSkillMap = new Map(evalSkills.map((s) => [normalizeSkill(s.skill_name), s]));

    let totalSkillWeight = 0;
    let skillScoreWeighted = 0;
    let expScoreWeighted = 0;
    let prefScoreWeighted = 0;

    const matchedSkills: EvaluatorRecommendationItem['matchedSkills'] = [];
    const missingSkills: string[] = [];

    const reqExpDefault = Number(candidate.required_experience_years) || 3;

    for (const req of reqSkills) {
      const weight = req.is_primary ? 2.0 : 1.0;
      totalSkillWeight += weight;

      const match = evalSkillMap.get(normalizeSkill(req.skill_name));
      if (!match) {
        missingSkills.push(req.skill_name);
        continue;
      }

      const expTarget = req.min_experience_years > 0 ? req.min_experience_years : reqExpDefault;
      const expertiseMult = EXPERTISE_FACTOR[match.expertise_level] ?? 0.75;

      skillScoreWeighted += weight * 100 * expertiseMult;
      const expRatio = Math.min(1, match.experience_years / Math.max(1, expTarget));
      expScoreWeighted += weight * (expRatio * 100);
      prefScoreWeighted += weight * preferenceRankToScore(match.preference_rank);

      matchedSkills.push({
        skillName: match.skill_name,
        isPrimary: Boolean(req.is_primary),
        evaluatorExperienceYears: match.experience_years,
        expertiseLevel: match.expertise_level,
        preferenceRank: match.preference_rank,
      });
    }

    const skillMatchScore = totalSkillWeight > 0 ? Math.round(skillScoreWeighted / totalSkillWeight) : 0;
    const experienceScore = totalSkillWeight > 0 ? Math.round(expScoreWeighted / totalSkillWeight) : 0;
    const preferenceScore = totalSkillWeight > 0 ? Math.round(prefScoreWeighted / totalSkillWeight) : 0;

    // Availability & buffer check
    let availabilityScore = 0;
    let isEligible = true;
    let disqualifierReason: string | null = null;
    let nextAvailableSlot: string | null = null;

    const status = String(ev.availability_status);
    if (status === 'Unavailable') {
      isEligible = false;
      availabilityScore = 0;
      disqualifierReason = `${String(ev.name)} is marked Unavailable.`;
    } else if (slotStartIso && slotEndIso) {
      const slotCheck = validateEvaluatorSlot({
        evaluatorId,
        startIso: slotStartIso,
        endIso: slotEndIso,
        ignoreInterviewId: params.interviewId,
      });
      if (slotCheck.valid) {
        availabilityScore = 100;
        nextAvailableSlot = slotStartIso;
      } else {
        isEligible = false;
        availabilityScore = 0;
        disqualifierReason = slotCheck.reason || 'Unavailable for requested slot.';
        nextAvailableSlot = findNextAvailableSlot(evaluatorId, slotStartIso, durationMins);
      }
    } else {
      availabilityScore = status === 'Available' ? 100 : 60;
      nextAvailableSlot = findNextAvailableSlot(evaluatorId, new Date().toISOString(), durationMins);
      if (!nextAvailableSlot) {
        availabilityScore = 30;
      }
    }

    // Must have at least some skillset match unless all evaluators have 0
    if (matchedSkills.length === 0 && isEligible) {
      disqualifierReason = disqualifierReason || 'No matching required technical skillsets.';
    }

    const totalScore = Math.round(
      (skillMatchScore * config.skillWeight +
        experienceScore * config.experienceWeight +
        preferenceScore * config.preferenceWeight +
        availabilityScore * config.availabilityWeight) /
        100
    );

    const skillSummary = matchedSkills
      .slice(0, 3)
      .map((m) => `${m.skillName} (${m.evaluatorExperienceYears}y ${m.expertiseLevel}, Pref #${m.preferenceRank})`)
      .join(', ');

    const reasonParts: string[] = [];
    if (matchedSkills.length > 0) {
      reasonParts.push(`Matched ${matchedSkills.length}/${reqSkills.length} skills: ${skillSummary}`);
    } else {
      reasonParts.push(`0/${reqSkills.length} required skills matched`);
    }
    if (missingSkills.length > 0) {
      reasonParts.push(`Missing: ${missingSkills.join(', ')}`);
    }
    if (disqualifierReason) {
      reasonParts.push(disqualifierReason);
    } else {
      reasonParts.push(`Available with ${config.bufferMinutes}m buffer compliance`);
    }

    results.push({
      evaluatorId,
      evaluatorName: String(ev.name),
      employeeId: String(ev.employee_id),
      department: String(ev.department),
      timezone: String(ev.timezone),
      availabilityStatus: status,
      totalScore,
      skillMatchScore,
      experienceScore,
      preferenceScore,
      availabilityScore,
      matchedSkills,
      missingSkills,
      nextAvailableSlot,
      reason: reasonParts.join('. '),
      isEligible,
      disqualifierReason,
    });
  }

  // Sort: eligible first (descending totalScore), then ineligible (descending totalScore)
  results.sort((a, b) => {
    if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return b.skillMatchScore - a.skillMatchScore;
  });

  // Persist snapshot in evaluator_recommendations
  const now = new Date().toISOString();
  db.prepare('DELETE FROM evaluator_recommendations WHERE candidate_id = ?').run(params.candidateId);
  const insertRec = db.prepare(`
    INSERT INTO evaluator_recommendations (
      id, candidate_id, interview_id, evaluator_id, total_score, skill_match_score,
      experience_score, preference_score, availability_score, next_available_slot,
      reason, is_eligible, disqualifier_reason, calculated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const r of results) {
    insertRec.run(
      generateId('REC'),
      params.candidateId,
      params.interviewId || null,
      r.evaluatorId,
      r.totalScore,
      r.skillMatchScore,
      r.experienceScore,
      r.preferenceScore,
      r.availabilityScore,
      r.nextAvailableSlot,
      r.reason,
      r.isEligible ? 1 : 0,
      r.disqualifierReason,
      now
    );
  }

  const filtered = params.includeUnavailable ? results : results.filter((r) => r.isEligible);

  return {
    candidate,
    weights: {
      skillWeight: config.skillWeight,
      experienceWeight: config.experienceWeight,
      preferenceWeight: config.preferenceWeight,
      availabilityWeight: config.availabilityWeight,
    },
    bufferMinutes: config.bufferMinutes,
    recommendations: filtered,
  };
}
