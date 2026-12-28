import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '../types';
import { EditableProfile, getUserWithSavedProfile } from '../services/profileStorage';
import {
  authApi,
  getStoredToken,
  SessionUserDto,
  setStoredRefreshToken,
  setStoredToken,
} from '../services/apiClient';
import { getRememberedApiAccountId, setActiveApiAccount } from '../services/accountDataStore';

interface AuthContextValue {
  currentUser: User | null;
  evaluatorId: string | null;
  isInitializing: boolean;
  isAuthenticated: boolean;
  sessionExpired: boolean;
  pendingMfaUser: User | null;
  updateCurrentUserProfile: (profile: EditableProfile) => void;
  login: (identifier: string, password: string, keepSignedIn?: boolean) => Promise<{ ok: boolean; requiresMfa?: boolean; error?: string }>;
  verifyMfa: (code: string) => Promise<{ ok: boolean; error?: string }>;
  cancelMfa: () => void;
  logout: () => void;
  triggerSessionExpired: () => void;
  clearSessionExpired: () => void;
  hasPermission: (module: string, action?: 'view' | 'create' | 'edit' | 'approve' | 'exportData') => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapSessionUser(dto: SessionUserDto): User {
  return {
    ...dto,
    role: dto.role as UserRole,
    lastActive: dto.lastActive || new Date().toISOString(),
    permissions: Array.isArray(dto.permissions) ? dto.permissions : [],
    assignedMarkets: (dto.assignedMarkets ?? []) as User['assignedMarkets'],
    assignedDepartments: dto.assignedDepartments ?? [],
    assignedTeams: dto.assignedTeams ?? [],
    assignedClients: dto.assignedClients ?? [],
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);

  const [evaluatorId, setEvaluatorId] = useState<string | null>(null);

  const [pendingMfaUser, setPendingMfaUser] = useState<User | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [isInitializing, setIsInitializing] = useState(true);

  // Restore the selected demo account
  useEffect(() => {
    let active = true;
    const syncSession = async () => {
      try {
        const token = getStoredToken();
        if (token) {
          try {
            const { user } = await authApi.me();
            if (!active) return;
            setActiveApiAccount(user.id, user.name);
            setCurrentUser(mapSessionUser(user));
            setEvaluatorId(user.evaluatorId);
          } catch {
            if (!active) return;
            setStoredToken(null, true, getRememberedApiAccountId());
            setStoredRefreshToken(null, true, getRememberedApiAccountId());
            setActiveApiAccount(null);
            setCurrentUser(null);
            setEvaluatorId(null);
            try {
              localStorage.removeItem('sylvaeval_user_id');
              localStorage.removeItem('sylvaeval_evaluator_id');
            } catch {
              // ignore storage errors
            }
          }
        } else {
          setActiveApiAccount(null);
          setCurrentUser(null);
          setEvaluatorId(null);
        }
      } finally {
        if (active) setIsInitializing(false);
      }
    };
    void syncSession();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (identifier: string, password: string, keepSignedIn = true) => {
    const trimmed = identifier.trim().toLowerCase();
    if (!trimmed || !password.trim()) {
      return { ok: false, error: 'Please enter both your email/username and password.' };
    }

    try {
      const res = await authApi.login(trimmed, password);
      const mapped = mapSessionUser(res.user);
      setActiveApiAccount(mapped.id, mapped.name);
      setStoredToken(res.token, keepSignedIn, mapped.id);
      setStoredRefreshToken(res.refreshToken || null, keepSignedIn, mapped.id);
      setCurrentUser(mapped);
      setEvaluatorId(res.user.evaluatorId);
      setSessionExpired(false);
      if (keepSignedIn) {
        try {
          localStorage.setItem('sylvaeval_user_id', mapped.id);
          if (res.user.evaluatorId) {
            localStorage.setItem('sylvaeval_evaluator_id', res.user.evaluatorId);
          } else {
            localStorage.removeItem('sylvaeval_evaluator_id');
          }
        } catch {
          // ignore
        }
      } else {
        try {
          localStorage.removeItem('sylvaeval_user_id');
          localStorage.removeItem('sylvaeval_evaluator_id');
        } catch {
          // ignore
        }
      }
      return { ok: true, requiresMfa: false };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'Authentication failed.' };
    }
  }, []);

  const verifyMfa = useCallback(
    async (code: string) => {
      if (!pendingMfaUser) {
        return { ok: false, error: 'No pending MFA session.' };
      }
      if (!/^\d{6}$/.test(code.trim())) {
        return { ok: false, error: 'Enter a valid 6-digit verification code.' };
      }
      setCurrentUser(getUserWithSavedProfile(pendingMfaUser));
      setSessionExpired(false);
      try {
        localStorage.setItem('sylvaeval_user_id', pendingMfaUser.id);
      } catch {
        // ignore
      }
      setPendingMfaUser(null);
      return { ok: true };
    },
    [pendingMfaUser]
  );

  const cancelMfa = useCallback(() => {
    setPendingMfaUser(null);
  }, []);

  const logout = useCallback(() => {
    void authApi.logout().catch(() => {});
    setStoredToken(null, true, currentUser?.id || getRememberedApiAccountId());
    setStoredRefreshToken(null, true, currentUser?.id || getRememberedApiAccountId());
    setActiveApiAccount(null);
    setCurrentUser(null);
    setEvaluatorId(null);
    setPendingMfaUser(null);
    setSessionExpired(false);
    try {
      localStorage.removeItem('sylvaeval_user_id');
      localStorage.removeItem('sylvaeval_evaluator_id');
    } catch {
      // ignore
    }
  }, [currentUser?.id]);

  const triggerSessionExpired = useCallback(() => {
    setSessionExpired(true);
    setStoredToken(null, true, currentUser?.id || getRememberedApiAccountId());
    setStoredRefreshToken(null, true, currentUser?.id || getRememberedApiAccountId());
    setActiveApiAccount(null);
    setCurrentUser(null);
  }, [currentUser?.id]);

  useEffect(() => {
    const onSessionRefreshed = (event: Event) => {
      const dto = (event as CustomEvent<SessionUserDto>).detail;
      if (!dto) return;
      setCurrentUser((previous) => previous?.id === dto.id ? mapSessionUser(dto) : previous);
      if (dto.id === currentUser?.id) setEvaluatorId(dto.evaluatorId);
    };
    const onSessionExpired = () => {
      setSessionExpired(true);
      setCurrentUser(null);
      setEvaluatorId(null);
      setActiveApiAccount(null);
    };
    window.addEventListener('auth-session-refreshed', onSessionRefreshed);
    window.addEventListener('auth-session-expired', onSessionExpired);
    return () => {
      window.removeEventListener('auth-session-refreshed', onSessionRefreshed);
      window.removeEventListener('auth-session-expired', onSessionExpired);
    };
  }, [currentUser?.id]);

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const updateCurrentUserProfile = useCallback((profile: EditableProfile) => {
    setCurrentUser((user) => (user ? { ...user, ...profile } : user));
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    let active = true;
    const refresh = async () => {
      const token = getStoredToken();
      if (!token) return;
      try {
        const { user } = await authApi.me();
        if (!active || token !== getStoredToken()) return;
        setCurrentUser(previous => {
          if (previous?.id !== user.id) return previous;
          const next = mapSessionUser(user);
          return JSON.stringify(previous) === JSON.stringify(next) ? previous : next;
        });
        setEvaluatorId(user.evaluatorId);
      } catch {
        if (active && token === getStoredToken()) setCurrentUser(null);
      }
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('rbac-changed', refresh);
    return () => {
      active = false;
      window.removeEventListener('focus', refresh);
      window.removeEventListener('rbac-changed', refresh);
    };
  }, [currentUser?.id]);

  const hasPermission = useCallback(
    (module: string, action: 'view' | 'create' | 'edit' | 'approve' | 'exportData' = 'view') => {
      // Authorization is available only after the server has authenticated and loaded the user.
      if (isInitializing || sessionExpired || !currentUser) return false;
      const entry = currentUser.permissions.find((p) => p.module === module);
      return Boolean(entry && entry[action]);
    },
    [currentUser, isInitializing, sessionExpired]
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        evaluatorId,
        isInitializing,
        isAuthenticated: Boolean(currentUser),
        sessionExpired,
        pendingMfaUser,
        updateCurrentUserProfile,
        login,
        verifyMfa,
        cancelMfa,
        logout,
        triggerSessionExpired,
        clearSessionExpired,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
