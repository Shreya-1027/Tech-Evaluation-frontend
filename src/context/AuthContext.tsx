import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { User, UserRole } from '../types';
import { SEED_USERS } from '../mock-data/seedData';
import { EditableProfile, getUserWithSavedProfile } from '../services/profileStorage';
import { authApi, getStoredToken, SessionUserDto, setStoredToken } from '../services/apiClient';

interface AuthContextValue {
  currentUser: User | null;
  evaluatorId: string | null;
  isAuthenticated: boolean;
  sessionExpired: boolean;
  pendingMfaUser: User | null;
  updateCurrentUserProfile: (profile: EditableProfile) => void;
  login: (identifier: string, password: string, keepSignedIn?: boolean) => Promise<{ ok: boolean; requiresMfa?: boolean; error?: string }>;
  verifyMfa: (code: string) => Promise<{ ok: boolean; error?: string }>;
  cancelMfa: () => void;
  switchRoleDemo: (role: UserRole, username?: string) => Promise<void>;
  logout: () => void;
  triggerSessionExpired: () => void;
  clearSessionExpired: () => void;
  hasPermission: (module: string, action?: 'view' | 'create' | 'edit' | 'approve' | 'exportData') => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEMO_USERS_BY_ROLE: Record<UserRole, User> = {
  [UserRole.MAIN_ADMIN]: SEED_USERS.find((u) => u.role === UserRole.MAIN_ADMIN)!,
  [UserRole.RECRUITER]: SEED_USERS.find((u) => u.role === UserRole.RECRUITER)!,
  [UserRole.EVALUATOR_ADMIN]: SEED_USERS.find((u) => u.role === UserRole.EVALUATOR_ADMIN)!,
  [UserRole.EVALUATOR]: SEED_USERS.find((u) => u.role === UserRole.EVALUATOR)!,
  [UserRole.FINANCE_AUDITOR]: SEED_USERS.find((u) => u.role === UserRole.FINANCE_AUDITOR)!,
};

function mapSessionUser(dto: SessionUserDto): User {
  const role = (dto.role as UserRole) || UserRole.EVALUATOR;
  const template = SEED_USERS.find((u) => u.id === dto.id || u.role === role) || DEMO_USERS_BY_ROLE[role];
  return {
    ...template,
    id: dto.id,
    name: dto.name,
    email: dto.email,
    username: dto.username,
    role,
    active: dto.active,
    avatarInitials: dto.avatarInitials,
    phone: dto.phone,
    timezone: dto.timezone,
    mfaEnabled: dto.mfaEnabled,
  };
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem('sylvaeval_user_id');
      if (saved) {
        const user = SEED_USERS.find((u) => u.id === saved);
        return user ? getUserWithSavedProfile(user) : null;
      }
    } catch {
      // ignore storage errors
    }
    return null;
  });

  const [evaluatorId, setEvaluatorId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('sylvaeval_evaluator_id');
    } catch {
      return null;
    }
  });

  const [pendingMfaUser, setPendingMfaUser] = useState<User | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  // Sync backend session on mount if token or user exists
  useEffect(() => {
    let active = true;
    const syncSession = async () => {
      const token = getStoredToken();
      if (token) {
        try {
          const { user } = await authApi.me();
          if (!active) return;
          setCurrentUser(mapSessionUser(user));
          setEvaluatorId(user.evaluatorId);
          return;
        } catch {
          // Token expired or invalid; if user ID was cached from earlier session, refresh demo token
        }
      }
      if (currentUser) {
        try {
          const res = await authApi.demoSwitch({ username: currentUser.username, role: currentUser.role });
          if (!active) return;
          setStoredToken(res.token);
          setCurrentUser(mapSessionUser(res.user));
          setEvaluatorId(res.user.evaluatorId);
          localStorage.setItem('sylvaeval_user_id', res.user.id);
          if (res.user.evaluatorId) localStorage.setItem('sylvaeval_evaluator_id', res.user.evaluatorId);
        } catch {
          // Backend might not be running during isolated static preview
        }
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
      setStoredToken(res.token);
      const mapped = mapSessionUser(res.user);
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
      try {
        const res = await authApi.demoSwitch({ username: pendingMfaUser.username, role: pendingMfaUser.role });
        setStoredToken(res.token);
        setCurrentUser(mapSessionUser(res.user));
        setEvaluatorId(res.user.evaluatorId);
      } catch {
        setCurrentUser(getUserWithSavedProfile(pendingMfaUser));
      }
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

  const switchRoleDemo = useCallback(async (role: UserRole, username?: string) => {
    try {
      const res = await authApi.demoSwitch({ username, role });
      setStoredToken(res.token);
      const mapped = mapSessionUser(res.user);
      setCurrentUser(mapped);
      setEvaluatorId(res.user.evaluatorId);
      setPendingMfaUser(null);
      setSessionExpired(false);
      localStorage.setItem('sylvaeval_user_id', mapped.id);
      if (res.user.evaluatorId) {
        localStorage.setItem('sylvaeval_evaluator_id', res.user.evaluatorId);
      } else {
        localStorage.removeItem('sylvaeval_evaluator_id');
      }
    } catch {
      const user = getUserWithSavedProfile(DEMO_USERS_BY_ROLE[role]);
      setCurrentUser(user);
      setPendingMfaUser(null);
      setSessionExpired(false);
      try {
        localStorage.setItem('sylvaeval_user_id', user.id);
      } catch {
        // ignore
      }
    }
  }, []);

  const logout = useCallback(() => {
    void authApi.logout().catch(() => {});
    setStoredToken(null);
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
  }, []);

  const triggerSessionExpired = useCallback(() => {
    setSessionExpired(true);
    setCurrentUser(null);
  }, []);

  const clearSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const updateCurrentUserProfile = useCallback((profile: EditableProfile) => {
    setCurrentUser((user) => (user ? { ...user, ...profile } : user));
  }, []);

  const hasPermission = useCallback(
    (module: string, action: 'view' | 'create' | 'edit' | 'approve' | 'exportData' = 'view') => {
      if (!currentUser) return false;
      if (currentUser.role === UserRole.MAIN_ADMIN || currentUser.role === UserRole.EVALUATOR_ADMIN) return true;
      const entry = currentUser.permissions.find((p) => p.module === module);
      return Boolean(entry && entry[action]);
    },
    [currentUser]
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        evaluatorId,
        isAuthenticated: Boolean(currentUser),
        sessionExpired,
        pendingMfaUser,
        updateCurrentUserProfile,
        login,
        verifyMfa,
        cancelMfa,
        switchRoleDemo,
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
