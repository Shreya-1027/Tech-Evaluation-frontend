import { CurrencyType, EvaluationStatus, MarketType } from '../types';

export const MARKET_TIMEZONES: Record<MarketType, { label: string; iana: string }[]> = {
  Domestic: [
    { label: 'IST (Asia/Kolkata)', iana: 'Asia/Kolkata' },
  ],
  US: [
    { label: 'EST/EDT (America/New_York)', iana: 'America/New_York' },
    { label: 'CST/CDT (America/Chicago)', iana: 'America/Chicago' },
    { label: 'PST/PDT (America/Los_Angeles)', iana: 'America/Los_Angeles' },
  ],
  UK: [
    { label: 'GMT/BST (Europe/London)', iana: 'Europe/London' },
  ],
};

export const ALL_TIMEZONES = [
  { label: 'UTC', iana: 'UTC' },
  { label: 'IST — India (Asia/Kolkata)', iana: 'Asia/Kolkata' },
  { label: 'GMT/BST — UK (Europe/London)', iana: 'Europe/London' },
  { label: 'EST/EDT — US East (America/New_York)', iana: 'America/New_York' },
  { label: 'CST/CDT — US Central (America/Chicago)', iana: 'America/Chicago' },
  { label: 'PST/PDT — US West (America/Los_Angeles)', iana: 'America/Los_Angeles' },
];

export function formatCurrency(amount: number, currency: CurrencyType): string {
  const localeMap: Record<CurrencyType, string> = {
    INR: 'en-IN',
    USD: 'en-US',
    GBP: 'en-GB',
  };
  return new Intl.NumberFormat(localeMap[currency], {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'INR' ? 0 : 2,
  }).format(amount);
}

export function getLocalDateKey(isoString?: string | null, timeZone = 'Asia/Kolkata'): string {
  if (!isoString) return '';
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(isoString));
  } catch {
    return isoString.slice(0, 10);
  }
}

export function formatDateTime(isoString?: string, timeZone = 'UTC'): string {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone,
    }).format(date);
  } catch {
    return isoString;
  }
}

export function formatDateOnly(isoString?: string): string {
  if (!isoString) return '—';
  try {
    const date = new Date(isoString);
    return new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  } catch {
    return isoString;
  }
}

/** TE Admin Evaluation Request — simplified workflow labels only. */
export type TeAdminCandidateStatus = 'Pending' | 'Assigned' | 'Completed';

const TE_ADMIN_COMPLETED_STATUSES = new Set([
  'Completed',
  'Approved',
  'Report Generated',
]);

const TE_ADMIN_ASSIGNED_STATUSES = new Set([
  'Assigned',
  'Scheduled',
  'In Progress',
  'Awaiting Feedback',
  'Feedback Submitted',
  'Under Review',
  'Correction Required',
  'Additional Information Requested',
  'Rescheduled',
  'Reschedule Requested',
  'Swap Requested',
]);

/**
 * Maps underlying evaluation/interview workflow statuses to the three TE Admin
 * Evaluation Request labels: Pending → Assigned → Completed.
 */
export function toTeAdminCandidateStatus(candidate: {
  evaluationStatus?: string | null;
  assignedEvaluatorId?: string | null;
}): TeAdminCandidateStatus {
  const status = String(candidate.evaluationStatus || '').trim();
  if (
    TE_ADMIN_COMPLETED_STATUSES.has(status) ||
    status === 'Forwarded to Recruiter' ||
    status === 'Selected' ||
    status === 'Rejected'
  ) {
    return 'Completed';
  }
  if (candidate.assignedEvaluatorId || TE_ADMIN_ASSIGNED_STATUSES.has(status)) return 'Assigned';
  return 'Pending';
}

export function getStatusVisual(status: string): {
  bg: string;
  text: string;
  border: string;
  dot: string;
} {
  switch (status as EvaluationStatus | string) {
    case 'Approved':
    case 'Completed':
    case 'Paid':
    case 'Verified':
    case 'Recommended':
    case 'Delivered':
      return {
        bg: 'var(--color-success-soft)',
        text: 'var(--color-success-text)',
        border: 'var(--color-success-border)',
        dot: 'var(--color-success)',
      };
    case 'Scheduled':
    case 'Rescheduled':
    case 'Busy':
      return {
        bg: 'var(--color-information-soft)',
        text: 'var(--color-information-text)',
        border: 'var(--color-information-border)',
        dot: 'var(--color-information)',
      };
    case 'Available':
      return {
        bg: 'var(--color-success-soft)',
        text: 'var(--color-success-text)',
        border: 'var(--color-success-border)',
        dot: 'var(--color-success)',
      };
    case 'Fully Occupied':
    case 'Unavailable':
      return {
        bg: 'var(--color-error-soft)',
        text: 'var(--color-error-text)',
        border: 'var(--color-error-border)',
        dot: 'var(--color-error)',
      };
    case 'Report Generated':
    case 'Assigned':
    case 'In Progress':
    case 'Feedback Submitted':
    case 'Submitted':
    case 'Recommended with Conditions':
    case 'Processing':
    case 'In Progress':
      return {
        bg: 'var(--color-primary-soft-bg)',
        text: 'var(--color-primary)',
        border: 'var(--color-primary-soft-border)',
        dot: 'var(--color-primary)',
      };
    case 'Forwarded to Recruiter':
    case 'Forwarded':
      return {
        bg: 'var(--color-success-soft)',
        text: 'var(--color-success-text)',
        border: 'var(--color-success-border)',
        dot: 'var(--color-success)',
      };
    case 'Evaluation Requested':
    case 'Pending Assignment':
    case 'Pending':
    case 'Waiting for Feedback':
    case 'Awaiting Feedback':
    case 'Under Review':
    case 'Pending Verification':
    case 'Pending':
    case 'Correction Requested':
    case 'Additional Information Requested':
    case 'Queued':
      return {
        bg: 'var(--color-pending-soft)',
        text: 'var(--color-pending-text)',
        border: 'var(--color-pending-border)',
        dot: 'var(--color-pending)',
      };
    case 'Correction Required':
    case 'Correction in Progress':
    case 'Returned for Correction':
    case 'Returned':
    case 'Cancelled':
    case 'Failed':
    case 'Not Recommended':
    case 'Rejected':
      return {
        bg: 'var(--color-error-soft)',
        text: 'var(--color-error-text)',
        border: 'var(--color-error-border)',
        dot: 'var(--color-error)',
      };
    case 'Recheck Pending':
    case 'Recheck':
    case 'In Review':
    case 'Pending Recruiter Approval':
      return {
        bg: 'var(--color-pending-soft)',
        text: 'var(--color-pending-text)',
        border: 'var(--color-pending-border)',
        dot: 'var(--color-pending)',
      };
    case 'Reviewed':
    case 'Accepted':
      return {
        bg: 'var(--color-success-soft)',
        text: 'var(--color-success-text)',
        border: 'var(--color-success-border)',
        dot: 'var(--color-success)',
      };
    case 'Re-interview Rejected':
      return {
        bg: 'var(--color-error-soft)',
        text: 'var(--color-error-text)',
        border: 'var(--color-error-border)',
        dot: 'var(--color-error)',
      };
    case 'Selected':
      return {
        bg: 'var(--color-success-soft)',
        text: 'var(--color-success-text)',
        border: 'var(--color-success-border)',
        dot: 'var(--color-success)',
      };
    case 'Draft':
    default:
      return {
        bg: 'var(--color-neutral-soft)',
        text: 'var(--color-text-muted)',
        border: 'var(--color-neutral-border)',
        dot: 'var(--color-text-secondary)',
      };
  }
}

export function exportToExcelXML(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: (string | number)[][]
) {
  const escapeXml = (val: string | number) =>
    String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const headerRow = `<Row>${headers
    .map((h) => `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('')}</Row>`;

  const dataRows = rows
    .map(
      (r) =>
        `<Row>${r
          .map((cell) => {
            const type = typeof cell === 'number' ? 'Number' : 'String';
            return `<Cell><Data ss:Type="${type}">${escapeXml(cell)}</Data></Cell>`;
          })
          .join('')}</Row>`
    )
    .join('');

  const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="${escapeXml(sheetName.slice(0, 30))}">
    <Table>
      ${headerRow}
      ${dataRows}
    </Table>
  </Worksheet>
</Workbook>`;

  const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.xls') ? filename : `${filename}.xls`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadTextAsPDFReadyHTML(title: string, htmlBody: string, filename: string) {
  const doc = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${title}</title>
<style>
  body { font-family: Arial, sans-serif; color: #1A2340; margin: 40px; line-height: 1.5; }
  h1 { color: #4068F0; border-bottom: 2px solid #4068F0; padding-bottom: 8px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; }
  th, td { border: 1px solid #E1E8F5; padding: 8px 10px; text-align: left; font-size: 13px; }
  th { background: #E8EEFF; color: #15224C; }
  .meta { color: #5B6B8C; font-size: 12px; margin-bottom: 20px; }
</style>
</head>
<body>
${htmlBody}
</body>
</html>`;
  const blob = new Blob([doc], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.html') ? filename : `${filename}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
