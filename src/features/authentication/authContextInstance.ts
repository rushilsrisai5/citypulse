import type { User } from 'firebase/auth';
import { createContext } from 'react';
import type { AccountStatus, RoleSource, UserProfile, UserRole } from './types';

export interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  departmentId: string | null;
  roleSource: RoleSource;
  accountStatus: AccountStatus;
  initialized: boolean;
  isDeactivated: boolean;
  loading: boolean;
  profileError: string | null;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  refreshAuthSession: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
