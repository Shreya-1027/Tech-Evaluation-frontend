import { TechEvaluationSheetCriterion } from '../types';
import { exportToExcelXML } from './formatters';

export function createDefaultEvaluationSheetRows(): TechEvaluationSheetCriterion[] {
  return Array.from({ length: 8 }, (_, index) => ({
    id: `criterion-${index + 1}`,
    criterion: '',
    rating: null,
    remarks: '',
  }));
}

export function exportEvaluationSheetToExcel({
  candidateName,
  evaluationId,
  skills,
  evaluationDate,
  rows,
}: {
  candidateName: string;
  evaluationId: string;
  skills: string;
  evaluationDate: string;
  rows: TechEvaluationSheetCriterion[];
}): void {
  const safeName = candidateName.trim().replace(/[^a-z0-9_-]+/gi, '_') || 'candidate';
  exportToExcelXML(
    `${safeName}_${evaluationId}_evaluation_sheet.xls`,
    'Technical Evaluation',
    ['Candidate Name', 'Evaluation ID', 'Skill', 'Evaluation Date', 'Criteria', "Evaluator's Rating", 'Remarks / Notes / Observation'],
    [
      [candidateName, evaluationId, skills, evaluationDate, '', '', ''],
      ...rows.map((row) => ['', '', '', '', row.criterion, row.rating ?? '', row.remarks]),
    ]
  );
}
