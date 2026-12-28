"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { SYNTHETIC_USERS } from "@/lib/mock-data";
import type { AuthUser, UserRole } from "@/types/insurance";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  setSessionUser: (user: AuthUser | null) => void;
  switchDemoRole: (role: UserRole) => void;
  logout: () => void;
}

const STORAGE_KEY = "insurecore_session_user";

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({
  children,
  initialUser = null,
}: {
  children: React.ReactNode;
  initialUser?: AuthUser | null;
}) {
  const [user, setUser] = useState<AuthUser | null>(initialUser);
  const [isLoading, setIsLoading] = useState<boolean>(initialUser === null);

  useEffect(() => {
    if (initialUser !== null) {
      setIsLoading(false);
      return;
    }
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as AuthUser;
        if (parsed && parsed.id && parsed.role) {
          setUser(parsed);
        }
      }
    } catch {
      // Ignore malformed storage state
    } finally {
      setIsLoading(false);
    }
  }, [initialUser]);

  const setSessionUser = useCallback((nextUser: AuthUser | null) => {
    setUser(nextUser);
    try {
      if (nextUser) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextUser));
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const switchDemoRole = useCallback(
    (role: UserRole) => {
      setSessionUser(SYNTHETIC_USERS[role]);
    },
    [setSessionUser]
  );

  const logout = useCallback(() => {
    setSessionUser(null);
  }, [setSessionUser]);

  return (
    <AuthContext.Provider value={{ user, isLoading, setSessionUser, switchDemoRole, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
