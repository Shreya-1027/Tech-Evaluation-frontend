import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from 'react';
import { MarketType, ShiftDayName, ShiftDayTiming, ShiftMasterRecord, WorkingShiftDto } from '../types';
import { useAuth } from '../context/AuthContext';

const STORAGE_PREFIX = 'sylvaeval_shift_master_v1_';
const LEGACY_STORAGE_KEY = 'sylvaeval_shift_master_v1';
const ALL_DAYS: ShiftDayName[] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function workingShiftToMasterRecord(s: WorkingShiftDto): ShiftMasterRecord {
  const days = Object.fromEntries(
    ALL_DAYS.map((day) => {
      const dt = s.dayTimings?.[day];
      if (dt) {
        return [day, { enabled: Boolean(dt.enabled), start: dt.start, end: dt.end, type: dt.type === 'Half Day' ? 'Half Day' : 'Full Day' }];
      }
      return [
        day,
        {
          enabled: s.workingDays.includes(day),
          start: s.startTime || '09:30',
          end: s.endTime || '18:30',
          type: 'Full Day' as const,
        },
      ];
    })
  ) as Record<ShiftDayName, ShiftDayTiming>;

  return {
    id: s.id,
    code: s.code || s.id,
    name: s.name,
    market: (s.market as MarketType) || 'Domestic',
    timezone: s.timezone || 'Asia/Kolkata',
    active: s.active !== false,
    days,
    breaks: (s.breakTimes || []).map((b, idx) => ({
      id: b.id || `BRK-${idx + 1}`,
      name: b.name || b.label || `Break ${idx + 1}`,
      start: b.startTime || '13:00',
      end: b.endTime || '13:30',
      type: b.type || 'Other',
      days: (b.days?.length ? b.days : s.workingDays) as ShiftDayName[],
    })),
  };
}

function storageKey(userId?: string): string {
  return `${STORAGE_PREFIX}${encodeURIComponent(userId || 'guest')}`;
}

export function readShiftMaster(userId?: string): ShiftMasterRecord[] {
  try {
    const saved = localStorage.getItem(storageKey(userId));
    const parsed = JSON.parse(saved || localStorage.getItem(LEGACY_STORAGE_KEY) || '[]') as ShiftMasterRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeShiftMaster(userId: string | undefined, shifts: ShiftMasterRecord[]) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(shifts));
  } catch {
    // Keep the current UI usable if browser storage is unavailable.
  }
}

export function useShiftMasterStore(): [ShiftMasterRecord[], Dispatch<SetStateAction<ShiftMasterRecord[]>>] {
  const { currentUser } = useAuth();
  const accountId = currentUser?.id;
  const [accountState, setAccountState] = useState(() => ({ accountId, shifts: readShiftMaster(accountId) }));
  const shifts = accountState.accountId === accountId ? accountState.shifts : readShiftMaster(accountId);
  const latest = useRef(accountState);

  useEffect(() => {
    const expectedKey = storageKey(accountId);
    const refresh = (event?: Event) => {
      if (event?.type === 'storage' && (event as StorageEvent).key !== expectedKey) return;
      const detail = (event as CustomEvent | undefined)?.detail;
      if (detail && detail.accountId !== accountId) return;
      latest.current = { accountId, shifts: detail?.shifts ?? readShiftMaster(accountId) };
      setAccountState(latest.current);
    };
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener('sylvaeval-shifts-updated', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener('sylvaeval-shifts-updated', refresh);
    };
  }, [accountId]);

  const setShifts = useCallback<Dispatch<SetStateAction<ShiftMasterRecord[]>>>((action) => {
    if (latest.current.accountId !== accountId) return;
    const next = typeof action === 'function' ? action(latest.current.shifts) : action;
    writeShiftMaster(accountId, next);
    window.dispatchEvent(new CustomEvent('sylvaeval-shifts-updated', {
      detail: { accountId, shifts: next },
    }));
  }, [accountId]);

  return [shifts, setShifts];
}
