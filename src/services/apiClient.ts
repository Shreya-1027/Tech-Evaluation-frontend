/**
 * API Client abstraction ready for Python FastAPI + PostgreSQL 18 integration.
 * Currently operates against centralized in-memory/stateful mock handlers.
 * Replace base fetch calls with `VITE_API_BASE_URL` REST endpoints when backend is connected.
 */

export interface ApiResponse<T> {
  data: T;
  status: number;
  timestamp: string;
}

export const API_CONFIG = {
  baseUrl: import.meta.env.VITE_API_BASE_URL || '/api/v1',
  timeoutMs: 10000,
  withCredentials: true, // Ready for HTTP-only cookie authentication
};

export async function simulateApiCall<T>(payload: T, delayMs = 120): Promise<ApiResponse<T>> {
  await new Promise((resolve) => setTimeout(resolve, delayMs));
  return {
    data: payload,
    status: 200,
    timestamp: new Date().toISOString(),
  };
}
