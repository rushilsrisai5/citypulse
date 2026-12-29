import { onIdTokenChanged, type User } from 'firebase/auth';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { auth } from '../../services/firebase';
import { AuthContext, type AuthContextValue } from './authContextInstance';
import {
  fetchUserProfileResult,
  getFirebaseAuthErrorMessage,
  logoutUser,
  resolveAuthClaims,
} from './authService';
import type {
  AccountStatus,
  RoleSource,
  UserProfile,
  UserRole,
} from './types';

interface AuthProviderProps {
  children: ReactNode;
}

export function AuthProvider({ children }: AuthProviderProps) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [role, setRole] = useState<UserRole>('citizen');
  const [departmentId, setDepartmentId] = useState<string | null>(null);
  const [roleSource, setRoleSource] = useState<RoleSource>('default_citizen');
  const [accountStatus, setAccountStatus] = useState<AccountStatus>('loading');
  const [initialized, setInitialized] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  const activeRequestIdRef = useRef(0);
  const currentUidRef = useRef<string | null>(null);

  const loadUserContext = useCallback(
    async (firebaseUser: User | null, forceTokenRefresh = false) => {
      const requestId = ++activeRequestIdRef.current;

      if (!firebaseUser) {
        currentUidRef.current = null;
        setUser(null);
        setProfile(null);
        setRole('citizen');
        setDepartmentId(null);
        setRoleSource('default_citizen');
        setProfileError(null);
        setAccountStatus('unauthenticated');
        setInitialized(true);
        return;
      }

      const isUserSwitch = currentUidRef.current !== firebaseUser.uid;
      currentUidRef.current = firebaseUser.uid;
      setUser(firebaseUser);
      if (isUserSwitch || forceTokenRefresh) {
        setAccountStatus('loading');
      }
      setProfileError(null);

      try {
        const [claims, profileResult] = await Promise.all([
          resolveAuthClaims(firebaseUser, forceTokenRefresh),
          fetchUserProfileResult(firebaseUser.uid),
        ]);

        if (requestId !== activeRequestIdRef.current) {
          return;
        }

        if (profileResult.status === 'error') {
          setProfile(null);
          setRole('citizen');
          setDepartmentId(null);
          setRoleSource('default_citizen');
          setProfileError(profileResult.message);
          setAccountStatus('profile_error');
          setInitialized(true);
          return;
        }

        if (profileResult.status === 'missing') {
          setProfile(null);
          setRole('citizen');
          setDepartmentId(null);
          setRoleSource('default_citizen');
          setProfileError(
            'No CityPulse user profile was found in Firestore for this account.',
          );
          setAccountStatus('missing_profile');
          setInitialized(true);
          return;
        }

        const loadedProfile = profileResult.profile;
        setProfile(loadedProfile);

        if (!loadedProfile.isActive) {
          setRole('citizen');
          setDepartmentId(null);
          setRoleSource('default_citizen');
          setAccountStatus('deactivated');
          setInitialized(true);
          return;
        }

        setRole(claims.role);
        setDepartmentId(claims.departmentId);
        setRoleSource(claims.source);
        setAccountStatus('active');
        setInitialized(true);
      } catch (error) {
        if (requestId !== activeRequestIdRef.current) {
          return;
        }
        setProfile(null);
        setRole('citizen');
        setDepartmentId(null);
        setRoleSource('default_citizen');
        setProfileError(getFirebaseAuthErrorMessage(error));
        setAccountStatus('profile_error');
        setInitialized(true);
      }
    },
    [],
  );

  useEffect(() => {
    // Observe ID token changes without forcing token refresh inside this callback
    // to prevent infinite refresh loops.
    const unsubscribe = onIdTokenChanged(auth, (firebaseUser) => {
      void loadUserContext(firebaseUser, false);
    });

    return () => {
      unsubscribe();
    };
  }, [loadUserContext]);

  const logout = useCallback(async () => {
    await logoutUser();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserContext(auth.currentUser, false);
    }
  }, [loadUserContext]);

  const refreshAuthSession = useCallback(async () => {
    if (auth.currentUser) {
      await loadUserContext(auth.currentUser, true);
    }
  }, [loadUserContext]);

  const loading = accountStatus === 'loading';
  const isDeactivated = accountStatus === 'deactivated';

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      role,
      departmentId,
      roleSource,
      accountStatus,
      initialized,
      isDeactivated,
      loading,
      profileError,
      logout,
      refreshProfile,
      refreshAuthSession,
    }),
    [
      user,
      profile,
      role,
      departmentId,
      roleSource,
      accountStatus,
      initialized,
      isDeactivated,
      loading,
      profileError,
      logout,
      refreshProfile,
      refreshAuthSession,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
