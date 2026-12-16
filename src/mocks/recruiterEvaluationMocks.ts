import type { TechEvaluationSheetRecord } from '../types';

export type RecruiterDemoSheet = TechEvaluationSheetRecord & {
  appliedPosition: string;
  isDemo: true;
};

const makeCriteria = (rows: Array<[string, number, string]>) => rows.map(([criterion, rating, remarks], index) => ({
  id: `demo-criterion-${index + 1}`,
  criterion,
  rating,
  remarks,
}));

export const recruiterDemoSheets: RecruiterDemoSheet[] = [
  {
    id: 'DEMO-SHEET-101', evaluationId: 'DEMO-EV-101', candidateId: 'DEMO-CAND-101', candidateName: 'Aarav Mehta',
    evaluatorId: 'DEMO-EVAL-01', evaluatorName: 'Priya Nair', department: 'Backend Engineering', market: 'Domestic',
    clientName: 'Northstar Fintech', appliedPosition: 'Senior Backend Engineer', skills: ['Java', 'Spring Boot', 'PostgreSQL', 'System Design'],
    evaluationDate: '2026-11-18', criteria: makeCriteria([
      ['Java and Spring Boot', 5, 'Strong command of concurrency, dependency injection, and service design.'],
      ['Database design', 4, 'Explained normalized schemas and indexing trade-offs clearly.'],
      ['Problem solving', 5, 'Structured approach and careful validation of edge cases.'],
      ['System design', 4, 'Good scalability discussion; observability could be more detailed.'],
    ]), images: [], overallRating: 4.5, status: 'Submitted', updatedAt: '2026-11-20T10:30:00Z', submittedAt: '2026-11-19T15:20:00Z',
    finalRecommendation: 'Recommended', strengths: 'Excellent backend fundamentals and clear reasoning.', areasOfImprovement: 'Expand production observability examples.',
    additionalComments: 'DEMO DATA — Simulated as approved and forwarded by Technical Evaluator Admin.', reportStatus: 'Approved', isDemo: true,
  },
  {
    id: 'DEMO-SHEET-102', evaluationId: 'DEMO-EV-102', candidateId: 'DEMO-CAND-102', candidateName: 'Maya Iyer',
    evaluatorId: 'DEMO-EVAL-02', evaluatorName: 'Rohan Desai', department: 'Frontend Engineering', market: 'US',
    clientName: 'Aster Health', appliedPosition: 'Frontend Engineer (React)', skills: ['React', 'TypeScript', 'Accessibility', 'Testing'],
    evaluationDate: '2026-11-21', criteria: makeCriteria([
      ['React component architecture', 4, 'Reusable component boundaries were sensible.'],
      ['TypeScript', 5, 'Used discriminated unions and safe API types effectively.'],
      ['Accessibility', 4, 'Covered keyboard navigation and semantic markup.'],
      ['Testing strategy', 4, 'Good unit coverage; add more integration scenarios.'],
    ]), images: [], overallRating: 4.25, status: 'Submitted', updatedAt: '2026-11-23T09:00:00Z', submittedAt: '2026-11-22T12:05:00Z',
    finalRecommendation: 'Recommended', strengths: 'Strong React and TypeScript skills with thoughtful accessibility practices.', areasOfImprovement: 'Broaden integration testing coverage.',
    additionalComments: 'DEMO DATA — Simulated as approved and forwarded by Technical Evaluator Admin.', reportStatus: 'Approved', isDemo: true,
  },
  {
    id: 'DEMO-SHEET-103', evaluationId: 'DEMO-EV-103', candidateId: 'DEMO-CAND-103', candidateName: 'Daniel Okafor',
    evaluatorId: 'DEMO-EVAL-03', evaluatorName: 'Leah Morgan', department: 'Cloud Platform', market: 'UK',
    clientName: 'Meridian Retail', appliedPosition: 'Cloud Platform Engineer', skills: ['AWS', 'Kubernetes', 'Terraform', 'Observability'],
    evaluationDate: '2026-11-25', criteria: makeCriteria([
      ['Cloud architecture', 4, 'Balanced reliability and cost in the proposed design.'],
      ['Kubernetes', 4, 'Explained probes, resource limits, and rollout strategies.'],
      ['Infrastructure as code', 3, 'Terraform basics are solid; module lifecycle needs depth.'],
      ['Incident response', 4, 'Clear triage and post-incident learning process.'],
    ]), images: [], overallRating: 3.75, status: 'Submitted', updatedAt: '2026-11-27T14:10:00Z', submittedAt: '2026-11-26T11:45:00Z',
    finalRecommendation: 'Recommended with Conditions', strengths: 'Practical cloud operations and incident management experience.', areasOfImprovement: 'Deepen Terraform module and state management knowledge.',
    additionalComments: 'DEMO DATA — Simulated as approved and forwarded by Technical Evaluator Admin.', reportStatus: 'Approved', isDemo: true,
  },
  {
    id: 'DEMO-SHEET-104', evaluationId: 'DEMO-EV-104', candidateId: 'DEMO-CAND-104', candidateName: 'Sofia Alvarez',
    evaluatorId: 'DEMO-EVAL-04', evaluatorName: 'Arjun Kapoor', department: 'Data Engineering', market: 'US',
    clientName: 'Bluepeak Analytics', appliedPosition: 'Senior Data Engineer', skills: ['Python', 'Spark', 'Airflow', 'Data Modeling'],
    evaluationDate: '2026-12-02', criteria: makeCriteria([
      ['Python and data processing', 5, 'Readable, efficient transformations with good validation.'],
      ['Distributed processing', 4, 'Strong Spark concepts and partition sizing discussion.'],
      ['Pipeline orchestration', 4, 'Handled retries and idempotency thoughtfully.'],
      ['Data modeling', 4, 'Clear dimensional modeling and quality checks.'],
    ]), images: [], overallRating: 4.25, status: 'Submitted', updatedAt: '2026-12-04T10:15:00Z', submittedAt: '2026-12-03T16:30:00Z',
    finalRecommendation: 'Recommended', strengths: 'Strong end-to-end data pipeline experience and careful quality practices.', areasOfImprovement: 'Discuss Spark performance tuning metrics in greater depth.',
    additionalComments: 'DEMO DATA — Simulated as approved and forwarded by Technical Evaluator Admin.', reportStatus: 'Approved', isDemo: true,
  },
  {
    id: 'DEMO-SHEET-105', evaluationId: 'DEMO-EV-105', candidateId: 'DEMO-CAND-105', candidateName: 'Nikhil Rao',
    evaluatorId: 'DEMO-EVAL-05', evaluatorName: 'Emma Wilson', department: 'Quality Engineering', market: 'Domestic',
    clientName: 'Cedar Mobility', appliedPosition: 'Automation Test Lead', skills: ['Playwright', 'API Testing', 'CI/CD', 'Test Strategy'],
    evaluationDate: '2026-12-08', criteria: makeCriteria([
      ['Automation architecture', 4, 'Designed maintainable fixtures and page abstractions.'],
      ['API testing', 5, 'Excellent contract, negative-path, and data setup coverage.'],
      ['CI/CD integration', 4, 'Good parallelization and failure reporting approach.'],
      ['Test leadership', 4, 'Prioritized risk and communicated trade-offs clearly.'],
    ]), images: [], overallRating: 4.25, status: 'Submitted', updatedAt: '2026-12-10T13:25:00Z', submittedAt: '2026-12-09T09:40:00Z',
    finalRecommendation: 'Recommended', strengths: 'Strong automation fundamentals and pragmatic quality leadership.', areasOfImprovement: 'Share more examples of test strategy metrics at scale.',
    additionalComments: 'DEMO DATA — Simulated as approved and forwarded by Technical Evaluator Admin.', reportStatus: 'Approved', isDemo: true,
  },
];

export interface RecruiterDemoFeedback {
  id: string;
  interviewId: string;
  candidateId: string;
  candidateName: string;
  clientName: string;
  appliedPosition: string;
  interviewDate: string;
  evaluatorName: string;
  incompleteReason: null;
  status: 'Approved';
  overallRating: number;
  recommendation: string;
  strengths: string;
  areasOfImprovement: string;
  additionalComments: string;
  submittedAt: string;
  ratings: Array<{ skillName: string; rating: number; remarks: string }>;
  isDemo: true;
}

const feedbackSeeds = [
  { name: 'Aarav Mehta', role: 'Senior Backend Engineer', client: 'Northstar Fintech', evaluator: 'Priya Nair', evaluation: '2026-11-18', submitted: '2026-11-19', overall: 4.5, recommendation: 'Recommended', strengths: 'Decomposed a payment reconciliation problem into clear, testable steps.', improvement: 'State assumptions early when requirements are ambiguous.', remarks: 'Strong fit for a high-throughput services team.', scores: [5, 5, 4, 5, 5] },
  { name: 'Maya Iyer', role: 'Frontend Engineer (React)', client: 'Aster Health', evaluator: 'Rohan Desai', evaluation: '2026-11-21', submitted: '2026-11-22', overall: 4.4, recommendation: 'Recommended', strengths: 'Explains component trade-offs clearly and prioritizes accessible UX.', improvement: 'Add detail when describing browser performance profiling.', remarks: 'Well suited to the product UI team.', scores: [5, 4, 5, 4, 5] },
  { name: 'Daniel Okafor', role: 'Cloud Platform Engineer', client: 'Meridian Retail', evaluator: 'Leah Morgan', evaluation: '2026-11-25', submitted: '2026-11-26', overall: 3.8, recommendation: 'Recommended with Conditions', strengths: 'Calm incident response and sound Kubernetes operations knowledge.', improvement: 'Build deeper confidence with Terraform state and module lifecycle.', remarks: 'Proceed with a focused infrastructure design follow-up.', scores: [4, 4, 4, 4, 3] },
  { name: 'Sofia Alvarez', role: 'Senior Data Engineer', client: 'Bluepeak Analytics', evaluator: 'Arjun Kapoor', evaluation: '2026-12-02', submitted: '2026-12-03', overall: 4.3, recommendation: 'Recommended', strengths: 'Excellent data modeling, pipeline reliability, and stakeholder communication.', improvement: 'Quantify Spark tuning outcomes with workload metrics.', remarks: 'Approved for the senior data engineering panel.', scores: [5, 4, 5, 4, 5] },
  { name: 'Nikhil Rao', role: 'Automation Test Lead', client: 'Cedar Mobility', evaluator: 'Emma Wilson', evaluation: '2026-12-08', submitted: '2026-12-09', overall: 4.2, recommendation: 'Recommended', strengths: 'Balances automation depth with practical risk-based test planning.', improvement: 'Share examples of quality metrics influencing delivery decisions.', remarks: 'Strong lead-level communication and ownership.', scores: [4, 5, 5, 4, 4] },
];

const competencyNames = ['Technical skills', 'Problem-solving ability', 'Communication skills', 'Relevant experience', 'Technical knowledge'];
const competencyRemarks = [
  'Applied core concepts accurately with clear examples.',
  'Used a structured approach and checked edge cases.',
  'Explained decisions clearly and invited clarification.',
  'Relevant examples aligned with the role scope.',
  'Demonstrated practical depth in the key technologies.',
];

export const recruiterDemoFeedback: RecruiterDemoFeedback[] = feedbackSeeds.map((feedback, index) => ({
  id: `DEMO-FEEDBACK-${101 + index}`,
  interviewId: `DEMO-EV-${101 + index}`,
  candidateId: `DEMO-CAND-${101 + index}`,
  candidateName: feedback.name,
  appliedPosition: feedback.role,
  clientName: feedback.client,
  evaluatorName: feedback.evaluator,
  interviewDate: feedback.evaluation,
  submittedAt: `${feedback.submitted}T15:00:00Z`,
  incompleteReason: null,
  status: 'Approved',
  overallRating: feedback.overall,
  recommendation: feedback.recommendation,
  strengths: feedback.strengths,
  areasOfImprovement: feedback.improvement,
  additionalComments: `DEMO DATA — ${feedback.remarks} Simulated as approved and forwarded by Technical Evaluator Admin.`,
  ratings: competencyNames.map((skillName, i) => ({ skillName, rating: feedback.scores[i], remarks: competencyRemarks[i] })),
  isDemo: true,
}));
