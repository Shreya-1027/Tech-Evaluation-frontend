import { Dispatch, SetStateAction, useCallback, useEffect, useState } from 'react';
import { MarketType, ShiftDayName, ShiftDayTiming, ShiftMasterRecord, WorkingShiftDto } from '../types';
import { evaluatorsApi } from './apiClient';

const STORAGE_KEY = 'sylvaeval_shift_master_v1';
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

export function readShiftMaster(): ShiftMasterRecord[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]') as ShiftMasterRecord[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeShiftMaster(shifts: ShiftMasterRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(shifts));
  } catch {
    // Keep the current UI usable if browser storage is unavailable.
  }
}

export function useShiftMasterStore(options?: {
  includeInactive?: boolean;
}): [ShiftMasterRecord[], Dispatch<SetStateAction<ShiftMasterRecord[]>>, () => Promise<void>] {
  const includeInactive = options?.includeInactive ?? true;
  const [shifts, setShiftsState] = useState<ShiftMasterRecord[]>(readShiftMaster);

  const refreshFromBackend = useCallback(async () => {
    try {
      const res = await evaluatorsApi.listShifts({ includeInactive });
      const mapped = res.shifts.map(workingShiftToMasterRecord);
      setShiftsState(mapped);
      writeShiftMaster(mapped);
    } catch {
      // Fall back to cached store if API is unavailable
    }
  }, [includeInactive]);

  useEffect(() => {
    void refreshFromBackend();
    const handleSync = () => {
      void refreshFromBackend();
    };
    window.addEventListener('storage', handleSync);
    window.addEventListener('sylvaeval-shifts-updated', handleSync);
    return () => {
      window.removeEventListener('storage', handleSync);
      window.removeEventListener('sylvaeval-shifts-updated', handleSync);
    };
  }, [refreshFromBackend]);

  const setShifts: Dispatch<SetStateAction<ShiftMasterRecord[]>> = useCallback((action) => {
    setShiftsState((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      writeShiftMaster(next);
      return next;
    });
  }, []);

  return [shifts, setShifts, refreshFromBackend];
}
