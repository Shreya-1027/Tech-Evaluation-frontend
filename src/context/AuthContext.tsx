import React, { createContext, useCallback, useContext, useState } from 'react';
import { User, UserRole } from '../types';
import { SEED_USERS } from '../mock-data/seedData';
import { EditableProfile, getUserWithSavedProfile } from '../services/profileStorage';

interface AuthContextValue {
  currentUser: User | null;
  isAuthenticated: boolean;
  sessionExpired: boolean;
  pendingMfaUser: User | null;
  updateCurrentUserProfile: (profile: EditableProfile) => void;
  login: (identifier: string, password: string, keepSignedIn?: boolean) => Promise<{ ok: boolean; requiresMfa?: boolean; error?: string }>;
  verifyMfa: (code: string) => Promise<{ ok: boolean; error?: string }>;
  cancelMfa: () => void;
  switchRoleDemo: (role: UserRole) => void;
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

  const [pendingMfaUser, setPendingMfaUser] = useState<User | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);

  const login = useCallback(async (identifier: string, password: string, keepSignedIn = true) => {
    await new Promise((r) => setTimeout(r, 250));
    const trimmed = identifier.trim().toLowerCase();
    if (!trimmed || !password.trim()) {
      return { ok: false, error: 'Please enter both your email/username and password.' };
    }
    if (password.trim().length < 4) {
      return { ok: false, error: 'Password must be at least 4 characters.' };
    }

    const matchedUser = SEED_USERS.find(
      (u) => u.email.toLowerCase() === trimmed || u.username.toLowerCase() === trimmed
    );

    if (!matchedUser) {
      return { ok: false, error: 'Invalid credentials. Try one of the 5 demo portal accounts below.' };
    }
    const matched = getUserWithSavedProfile(matchedUser);
    if (!matched.active) {
      return { ok: false, error: 'This account is currently deactivated. Contact Main Admin.' };
    }

    if (matched.mfaEnabled) {
      setPendingMfaUser(matched);
      return { ok: true, requiresMfa: true };
    }

    setCurrentUser(matched);
    setSessionExpired(false);
    if (keepSignedIn) {
      try {
        localStorage.setItem('sylvaeval_user_id', matched.id);
      } catch {
        // ignore
      }
    }
    return { ok: true, requiresMfa: false };
  }, []);

  const verifyMfa = useCallback(async (code: string) => {
    await new Promise((r) => setTimeout(r, 200));
    if (!pendingMfaUser) {
      return { ok: false, error: 'No pending MFA session.' };
    }
    if (!/^\d{6}$/.test(code.trim())) {
      return { ok: false, error: 'Enter a valid 6-digit verification code (e.g., 245810).' };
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
  }, [pendingMfaUser]);

  const cancelMfa = useCallback(() => {
    setPendingMfaUser(null);
  }, []);

  const switchRoleDemo = useCallback((role: UserRole) => {
    const user = getUserWithSavedProfile(DEMO_USERS_BY_ROLE[role]);
    setCurrentUser(user);
    setPendingMfaUser(null);
    setSessionExpired(false);
    try {
      localStorage.setItem('sylvaeval_user_id', user.id);
    } catch {
      // ignore
    }
  }, []);

  const logout = useCallback(() => {
    setCurrentUser(null);
    setPendingMfaUser(null);
    setSessionExpired(false);
    try {
      localStorage.removeItem('sylvaeval_user_id');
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
      if (currentUser.role === UserRole.MAIN_ADMIN) return true;
      const entry = currentUser.permissions.find((p) => p.module === module);
      return Boolean(entry && entry[action]);
    },
    [currentUser]
  );

  return (
    <AuthContext.Provider
      value={{
        currentUser,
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
