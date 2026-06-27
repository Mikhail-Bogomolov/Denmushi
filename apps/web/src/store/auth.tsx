import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from 'react';
import { api, User } from '@/api/client';

interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  profileSetupPending: boolean;
  login: (phone: string, code: string) => Promise<boolean>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  updateUser: (user: User) => void;
  completeProfileSetup: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [profileSetupPending, setProfileSetupPending] = useState(false);

  useEffect(() => {
    if (!api.hasToken()) {
      setIsLoading(false);
      return;
    }
    api.getMe()
      .then(setUser)
      .catch(() => api.clearToken())
      .finally(() => setIsLoading(false));
  }, []);

  const login = useCallback(async (phone: string, code: string) => {
    const res = await api.verifyCode(phone, code);
    setUser(res.user);
    if (res.is_new_user) setProfileSetupPending(true);
    return res.is_new_user;
  }, []);

  const completeProfileSetup = useCallback(() => {
    setProfileSetupPending(false);
  }, []);

  const logout = useCallback(() => {
    api.clearToken();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const me = await api.getMe();
    setUser(me);
  }, []);

  const updateUser = useCallback((u: User) => {
    setUser(u);
  }, []);

  return (
    <AuthContext.Provider value={{
      user,
      isAuthenticated: !!user,
      isLoading,
      profileSetupPending,
      login,
      logout,
      refreshUser,
      updateUser,
      completeProfileSetup,
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
