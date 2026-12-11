import { DatabaseSync } from 'node:sqlite';
import { getDb } from '../db/connection.ts';
import { generateId } from '../utils/crypto.ts';

export interface AuditInput {
  userId?: string | null;
  userName: string;
  userRole: string;
  action: string;
  module: string;
  recordReference: string;
  previousValue?: string;
  updatedValue?: string;
  details: string;
  ipAddress?: string;
}

export function recordAudit(input: AuditInput, dbOverride?: DatabaseSync): void {
  const db = dbOverride || getDb();
  db.prepare(`
    INSERT INTO audit_logs (
      id, user_id, user_name, user_role, action, module, record_reference,
      previous_value, updated_value, details, ip_address, timestamp
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    generateId('AUD'),
    input.userId || null,
    input.userName,
    input.userRole,
    input.action,
    input.module,
    input.recordReference,
    input.previousValue ?? '—',
    input.updatedValue ?? '—',
    input.details,
    input.ipAddress || '127.0.0.1',
    new Date().toISOString()
  );
}

export interface NotificationInput {
  title: string;
  message: string;
  category: string;
  targetRoles: string[];
  targetUserId?: string | null;
  relatedPath?: string;
  relatedRecordId?: string;
  emailStatus?: 'Delivered' | 'Queued' | 'Skipped';
}

export function createNotification(input: NotificationInput, dbOverride?: DatabaseSync): string {
  const db = dbOverride || getDb();
  const id = generateId('NTF');
  db.prepare(`
    INSERT INTO notifications (
      id, title, message, category, target_roles_json, target_user_id,
      related_path, related_record_id, is_read, email_status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
  `).run(
    id,
    input.title,
    input.message,
    input.category,
    JSON.stringify(input.targetRoles),
    input.targetUserId || null,
    input.relatedPath || '/dashboard',
    input.relatedRecordId || '',
    input.emailStatus || 'Delivered',
    new Date().toISOString()
  );
  return id;
}
