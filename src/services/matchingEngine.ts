/**
 * Demo/backend matching engine — scores evaluators from candidate requirements
 * and evaluator profiles. Used by mockBackend + account-local recommendation paths.
 * Does not invent fixed percentages; scores are derived from skill overlap,
 * experience fit, preference ranks, and availability.
 */

export type MatchingWeights = {
  skillWeight: number;
  experienceWeight: number;
  preferenceWeight: number;
  availabilityWeight: number;
  bufferMinutes?: number;
};

export type BuiltRecommendation = {
  evaluatorId: string;
  evaluatorName: string;
  employeeId: string;
  department: string;
  timezone: string;
  availabilityStatus: string;
  overallExperienceYears: number;
  expertiseLevel: string;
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
};

const DEFAULT_WEIGHTS: MatchingWeights = {
  skillWeight: 40,
  experienceWeight: 25,
  preferenceWeight: 15,
  availabilityWeight: 20,
  bufferMinutes: 15,
};

function asSkillList(candidate: Record<string, unknown>): string[] {
  if (Array.isArray(candidate.primarySkills) && candidate.primarySkills.length) {
    return candidate.primarySkills.map(String);
  }
  if (Array.isArray(candidate.requiredSkills) && candidate.requiredSkills.length) {
    return candidate.requiredSkills.map(String);
  }
  if (Array.isArray(candidate.requiredSkillsets)) {
    return (candidate.requiredSkillsets as Array<Record<string, unknown>>)
      .map((row) => String(row.skillName || ''))
      .filter(Boolean);
  }
  return [];
}

function preferenceFromRank(rank: number): number {
  if (!Number.isFinite(rank) || rank <= 0) return 60;
  return Math.max(20, Math.min(100, Math.round(120 - rank * 20)));
}

function buildReason(params: {
  matchedCount: number;
  requiredCount: number;
  experienceYears: number;
  requiredExperience: number;
  available: boolean;
  missing: string[];
  expertiseLevel: string;
}): string {
  const parts: string[] = [];
  if (params.requiredCount === 0) {
    parts.push('No specific skill requirements; scored on experience and availability.');
  } else if (params.missing.length === 0) {
    parts.push(`Full coverage of ${params.requiredCount} required skill${params.requiredCount === 1 ? '' : 's'}.`);
  } else {
    parts.push(`Matched ${params.matchedCount} of ${params.requiredCount} required skills.`);
  }
  if (params.requiredExperience > 0) {
    parts.push(
      params.experienceYears >= params.requiredExperience
        ? `${params.experienceYears}y experience meets the ${params.requiredExperience}y requirement.`
        : `${params.experienceYears}y experience is below the ${params.requiredExperience}y requirement.`
    );
  } else if (params.experienceYears > 0) {
    parts.push(`${params.experienceYears}y overall experience · ${params.expertiseLevel} expertise.`);
  }
  if (!params.available) {
    parts.push('Currently marked unavailable for the selected window.');
  }
  return parts.join(' ');
}

export function scoreEvaluatorAgainstCandidate(
  candidate: Record<string, unknown>,
  evaluator: Record<string, unknown>,
  weights: MatchingWeights = DEFAULT_WEIGHTS
): BuiltRecommendation {
  const requiredSkills = asSkillList(candidate);
  const evaluatorSkills = Array.isArray(evaluator.skillsets)
    ? (evaluator.skillsets as Array<Record<string, unknown>>)
    : [];

  const matchedSkills = requiredSkills
    .map((skillName) => {
      const hit = evaluatorSkills.find(
        (item) => String(item.skillName || item.name || '').toLowerCase() === skillName.toLowerCase()
      );
      if (!hit) return null;
      return {
        skillName,
        isPrimary: Boolean(hit.isPrimary ?? true),
        evaluatorExperienceYears: Number(hit.experienceYears ?? evaluator.overallExperienceYears ?? 0),
        expertiseLevel: String(hit.expertiseLevel || evaluator.expertiseLevel || 'Advanced'),
        preferenceRank: Number(hit.preferenceRank || 1),
      };
    })
    .filter((row): row is NonNullable<typeof row> => Boolean(row));

  const missingSkills = requiredSkills.filter(
    (skill) => !matchedSkills.some((row) => row.skillName.toLowerCase() === skill.toLowerCase())
  );

  const skillMatchScore = requiredSkills.length
    ? Math.round((matchedSkills.length / requiredSkills.length) * 100)
    : 100;

  const experienceYears = Number(evaluator.overallExperienceYears || 0);
  const requiredExperience = Number(candidate.requiredExperienceYears || 0);
  const experienceScore = requiredExperience
    ? Math.min(100, Math.round((experienceYears / requiredExperience) * 100))
    : experienceYears > 0
      ? Math.min(100, 60 + experienceYears * 3)
      : 50;

  const basePreferenceScore = matchedSkills.length
    ? Math.round(
        matchedSkills.reduce((sum, skill) => sum + preferenceFromRank(skill.preferenceRank), 0) /
          matchedSkills.length
      )
    : requiredSkills.length
      ? 35
      : 70;

  // Prefer evaluators with deeper prior experience on the candidate's primary skills.
  const primaryRequired = Array.isArray(candidate.primarySkills) && candidate.primarySkills.length
    ? (candidate.primarySkills as unknown[]).map(String)
    : requiredSkills.slice(0, 1);
  const primaryMatched = matchedSkills.filter((skill) =>
    primaryRequired.some((name) => name.toLowerCase() === skill.skillName.toLowerCase())
  );
  const priorSkillExperienceYears = primaryMatched.reduce(
    (sum, skill) => sum + Math.max(0, Number(skill.evaluatorExperienceYears || 0)),
    0
  );
  const priorSkillBoost = Math.min(35, Math.round(priorSkillExperienceYears * 4));
  const preferenceScore = Math.min(100, basePreferenceScore + priorSkillBoost);

  const available =
    String(evaluator.availabilityStatus || 'Available') === 'Available' &&
    evaluator.active !== false &&
    String(evaluator.profileStatus || 'Active') !== 'Inactive';
  const availabilityScore = available ? 100 : String(evaluator.availabilityStatus || '') === 'Busy' ? 35 : 0;

  const skillW = weights.skillWeight || DEFAULT_WEIGHTS.skillWeight;
  const expW = weights.experienceWeight || DEFAULT_WEIGHTS.experienceWeight;
  const prefW = weights.preferenceWeight || DEFAULT_WEIGHTS.preferenceWeight;
  const availW = weights.availabilityWeight || DEFAULT_WEIGHTS.availabilityWeight;
  const weightSum = skillW + expW + prefW + availW || 1;

  const totalScore = Math.round(
    (skillMatchScore * skillW +
      experienceScore * expW +
      preferenceScore * prefW +
      availabilityScore * availW) /
      weightSum
  );

  const expertiseLevel = String(evaluator.expertiseLevel || 'Advanced');
  const slots = Array.isArray(evaluator.slots) ? (evaluator.slots as Array<Record<string, unknown>>) : [];
  const nextAvailableSlot =
    (slots.find((slot) => slot.start)?.start as string | undefined) ||
    (available ? null : null);

  const isEligible = available && missingSkills.length === 0;
  const disqualifierReason = !available
    ? 'Evaluator is not available.'
    : missingSkills.length
      ? `Missing required skills: ${missingSkills.join(', ')}.`
      : null;

  return {
    evaluatorId: String(evaluator.id || ''),
    evaluatorName: String(evaluator.name || ''),
    employeeId: String(evaluator.employeeId || ''),
    department: String(evaluator.department || ''),
    timezone: String(evaluator.timezone || 'Asia/Kolkata'),
    availabilityStatus: String(evaluator.availabilityStatus || 'Available'),
    overallExperienceYears: experienceYears,
    expertiseLevel,
    totalScore,
    skillMatchScore,
    experienceScore,
    preferenceScore,
    availabilityScore,
    matchedSkills,
    missingSkills,
    nextAvailableSlot,
    reason: buildReason({
      matchedCount: matchedSkills.length,
      requiredCount: requiredSkills.length,
      experienceYears,
      requiredExperience,
      available,
      missing: missingSkills,
      expertiseLevel,
    }),
    isEligible,
    disqualifierReason,
  };
}

export function buildMatchingRecommendationsPayload(params: {
  candidate: Record<string, unknown>;
  evaluators: Array<Record<string, unknown>>;
  weights?: Partial<MatchingWeights>;
  includeUnavailable?: boolean;
  bufferMinutes?: number;
}) {
  const weights: MatchingWeights = {
    ...DEFAULT_WEIGHTS,
    ...params.weights,
  };
  const recommendations = params.evaluators
    .map((evaluator) => scoreEvaluatorAgainstCandidate(params.candidate, evaluator, weights))
    .sort((a, b) => {
      if (a.isEligible !== b.isEligible) return a.isEligible ? -1 : 1;
      // Prefer available evaluators when scores are close.
      if (a.availabilityScore !== b.availabilityScore) return b.availabilityScore - a.availabilityScore;
      // Prefer more prior experience on matched / primary skills.
      const aSkillExp = a.matchedSkills.reduce((sum, skill) => sum + skill.evaluatorExperienceYears, 0);
      const bSkillExp = b.matchedSkills.reduce((sum, skill) => sum + skill.evaluatorExperienceYears, 0);
      if (aSkillExp !== bSkillExp) return bSkillExp - aSkillExp;
      return b.totalScore - a.totalScore;
    });

  return {
    candidate: params.candidate,
    weights: {
      skillWeight: weights.skillWeight,
      experienceWeight: weights.experienceWeight,
      preferenceWeight: weights.preferenceWeight,
      availabilityWeight: weights.availabilityWeight,
    },
    bufferMinutes: params.bufferMinutes ?? weights.bufferMinutes ?? 15,
    recommendations: params.includeUnavailable
      ? recommendations
      : recommendations.filter((item) => item.isEligible),
  };
}
