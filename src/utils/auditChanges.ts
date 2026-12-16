import type { AuditLogEntry } from '../types';

type Fields = Record<string, unknown>;
const object = (value: unknown): value is Fields =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export function parseAuditValue(text: string): unknown {
  if (!/^[\s]*[\[{]/.test(text)) return text;
  try { return JSON.parse(text); } catch { return text; }
}

function fields(value: unknown): Fields {
  if (!Array.isArray(value)) return object(value) ? value : { Value: value };
  if (!value.every(item => object(item) && typeof item.module === 'string')) return { Value: value };
  const result: Fields = {};
  for (const row of value) {
    for (const action of ['view', 'create', 'edit', 'approve', 'exportData']) {
      const key = action === 'create' ? 'create_access' : action === 'exportData' ? 'export_data' : action;
      const flag = row[action] ?? row[key];
      if (flag != null) result[row.module + ' / ' + action] = Boolean(flag) ? 'Allow' : 'Deny';
    }
  }
  return result;
}

function display(value: unknown): string {
  if (value == null || value === '') return '\u2014';
  if (typeof value === 'boolean') return value ? 'Enabled' : 'Disabled';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function auditChanges(log: Pick<AuditLogEntry, 'previousValue' | 'updatedValue' | 'action'>) {
  const before = fields(parseAuditValue(log.previousValue));
  const after = fields(parseAuditValue(log.updatedValue));
  const changes: Array<{ label: string; from: string; to: string }> = [];
  const compare = (left: Fields, right: Fields) => {
    for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
      // Role updates store a complete old record and only editable fields in the new record.
      if (log.action === 'Role Updated' && !(key in right) && ['id', 'code', 'isSystem'].includes(key)) continue;
      if (key === 'permissions' && Array.isArray(left[key]) && Array.isArray(right[key])) {
        compare(fields(left[key]), fields(right[key]));
        continue;
      }
      if (key === 'permissions' && (Array.isArray(left[key]) || Array.isArray(right[key]))) {
        changes.push({ label: 'Permissions', from: Array.isArray(left[key]) ? 'Configured' : '\u2014',
          to: Array.isArray(right[key]) ? 'Configured' : '\u2014' });
        continue;
      }
      const fallback = key.includes(' / ') ? 'Inherit' : '\u2014';
      const from = display(left[key] ?? fallback);
      const to = display(right[key] ?? fallback);
      if (from === to) continue;
      const label = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
      changes.push({ label, from, to });
    }
  };
  compare(before, after);
  return changes;
}

export function auditSummary(log: AuditLogEntry) {
  const changes = auditChanges(log);
  if (!changes.length) return 'No value change';
  if (changes.length > 1) return changes.length + ' fields changed';
  const { label, from, to } = changes[0];
  if ([from, to].some(value => /^[\[{]/.test(value))) return label + ' updated';
  return (label === 'Value' ? '' : label + ': ') + from + ' \u2192 ' + to;
}
