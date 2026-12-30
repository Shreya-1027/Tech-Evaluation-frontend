import { Dispatch, SetStateAction, useEffect, useState } from 'react';

const STORAGE_KEY = 'sylvaeval_employee_types_v1';
const DEFAULT_EMPLOYEE_TYPES: EmployeeTypeMasterRecord[] = [
  { id: 'EMP-TYPE-FULL-TIME', name: 'Full-Time', payModel: 'Fixed', defaultRate: 0, currency: 'INR', active: true },
  { id: 'EMP-TYPE-FREELANCE', name: 'Freelance', payModel: 'Per Completed Interview', defaultRate: 0, currency: 'INR', active: true },
];

export type EmployeePayModel = 'Fixed' | 'Per Completed Interview';

export interface EmployeeTypeMasterRecord {
  id: string;
  name: string;
  payModel: EmployeePayModel;
  defaultRate: number;
  currency: string;
  active: boolean;
}

export function readEmployeeTypes(): EmployeeTypeMasterRecord[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_EMPLOYEE_TYPES.map((type) => ({ ...type }));
    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return DEFAULT_EMPLOYEE_TYPES.map((type) => ({ ...type }));
    return parsed.flatMap((value) => {
      if (typeof value !== 'object' || value === null) return [];
      const record = value as Record<string, unknown>;
      if (
        typeof record.id !== 'string'
        || typeof record.name !== 'string'
        || typeof record.active !== 'boolean'
      ) return [];
      const payModel: EmployeePayModel = record.payModel === 'Per Completed Interview'
        ? 'Per Completed Interview'
        : (record.name.toLowerCase().includes('freelanc') ? 'Per Completed Interview' : 'Fixed');
      return [{
        id: record.id,
        name: record.name,
        payModel,
        defaultRate: typeof record.defaultRate === 'number' ? record.defaultRate : 0,
        currency: typeof record.currency === 'string' && record.currency ? record.currency : 'INR',
        active: record.active,
      }];
    });
  } catch {
    return DEFAULT_EMPLOYEE_TYPES.map((type) => ({ ...type }));
  }
}

function writeEmployeeTypes(employeeTypes: EmployeeTypeMasterRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(employeeTypes));
  } catch {
    // Keep the current UI usable if browser storage is unavailable.
  }
}

export function useEmployeeTypeStore(): [
  EmployeeTypeMasterRecord[],
  Dispatch<SetStateAction<EmployeeTypeMasterRecord[]>>,
] {
  const [employeeTypes, setEmployeeTypesState] = useState<EmployeeTypeMasterRecord[]>(readEmployeeTypes);

  useEffect(() => {
    const refresh = () => setEmployeeTypesState(readEmployeeTypes());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  useEffect(() => writeEmployeeTypes(employeeTypes), [employeeTypes]);

  const setEmployeeTypes: Dispatch<SetStateAction<EmployeeTypeMasterRecord[]>> = (action) => {
    setEmployeeTypesState(action);
  };

  return [employeeTypes, setEmployeeTypes];
}
