import { createContext, useContext, useState, useCallback } from "react";
import type { User } from "@shared/schema";

type SafeUser = Omit<User, "password">;

interface AuthContextType {
  user: SafeUser | null;
  login: (user: SafeUser) => void;
  logout: () => void;
  hasRole: (...roles: string[]) => boolean;
  canViewProfitability: boolean;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  login: () => {},
  logout: () => {},
  hasRole: () => false,
  canViewProfitability: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SafeUser | null>(null);

  const login = useCallback((u: SafeUser) => setUser(u), []);
  const logout = useCallback(() => setUser(null), []);
  const hasRole = useCallback((...roles: string[]) => {
    if (!user) return false;
    return roles.includes(user.role);
  }, [user]);

  // Sales team cannot see profitability / cost numbers
  const canViewProfitability = user?.role === "admin" || user?.role === "warehouse";

  return (
    <AuthContext.Provider value={{ user, login, logout, hasRole, canViewProfitability }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
