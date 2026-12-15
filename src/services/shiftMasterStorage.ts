import { Dispatch, SetStateAction, useEffect, useState } from 'react';
import { ShiftMasterRecord } from '../types';

const STORAGE_KEY = 'sylvaeval_shift_master_v1';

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

export function useShiftMasterStore(): [ShiftMasterRecord[], Dispatch<SetStateAction<ShiftMasterRecord[]>>] {
  const [shifts, setShiftsState] = useState<ShiftMasterRecord[]>(readShiftMaster);

  useEffect(() => {
    const refresh = () => setShiftsState(readShiftMaster());
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('storage', refresh);
    };
  }, []);

  useEffect(() => writeShiftMaster(shifts), [shifts]);
  const setShifts: Dispatch<SetStateAction<ShiftMasterRecord[]>> = (action) => {
    setShiftsState(action);
  };
  return [shifts, setShifts];
}
