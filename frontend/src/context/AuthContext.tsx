import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setCsrfTokenMemory } from '../services/api';
import { Business, Capabilities, User } from '../types';

interface AuthState {
  user: User | null;
  business: Business | null;
  capabilities: Capabilities | null;
  loading: boolean;
}

interface AuthContextValue extends AuthState {
  refreshAuth: () => Promise<void>;
  setSession: (user: User, business: Business | null, csrfToken?: string) => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    business: null,
    capabilities: null,
    loading: true,
  });

  const refreshAuth = useCallback(async () => {
    try {
      const data = await api.get<{
        user: User;
        business: Business | null;
        csrfToken: string;
        capabilities: Capabilities;
      }>('/auth/me');
      setCsrfTokenMemory(data.csrfToken);
      setState({
        user: data.user,
        business: data.business,
        capabilities: data.capabilities,
        loading: false,
      });
    } catch {
      setState({
        user: null,
        business: null,
        capabilities: null,
        loading: false,
      });
    }
  }, []);

  useEffect(() => {
    refreshAuth();
  }, [refreshAuth]);

  const setSession = useCallback((user: User, business: Business | null, csrfToken?: string) => {
    if (csrfToken) setCsrfTokenMemory(csrfToken);
    setState((prev) => ({
      ...prev,
      user,
      business,
      loading: false,
    }));
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout');
    } finally {
      setCsrfTokenMemory(null);
      setState({
        user: null,
        business: null,
        capabilities: null,
        loading: false,
      });
    }
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, refreshAuth, setSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

