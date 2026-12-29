import { FirebaseError } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import {
  isValidUserRole,
  type LoginInput,
  type RegisterCitizenInput,
  type RoleSource,
  type UserProfile,
  type UserRole,
} from './types';

const USERS_COLLECTION = 'users';

export class RegistrationProfileSaveError extends Error {
  readonly code: string;

  constructor(message: string, code = 'profile-save-failed') {
    super(message);
    this.name = 'RegistrationProfileSaveError';
    this.code = code;
  }
}

export type UserProfileFetchResult =
  | { status: 'found'; profile: UserProfile }
  | { status: 'missing' }
  | { status: 'error'; message: string };

export async function loginWithEmail({ email, password }: LoginInput): Promise<User> {
  const credential = await signInWithEmailAndPassword(
    auth,
    email.trim(),
    password,
  );
  return credential.user;
}

function buildGoogleProfileName(user: User, fallbackEmail: string): string {
  const displayName = user.displayName?.trim() ?? '';
  if (displayName.length >= 2) {
    return displayName.slice(0, 120);
  }
  const emailPrefix = (fallbackEmail.split('@')[0] ?? '').trim();
  if (emailPrefix.length >= 2) {
    return emailPrefix.slice(0, 120);
  }
  return 'CityPulse Citizen';
}

function buildGoogleProfilePhone(user: User): string {
  const rawPhone = user.phoneNumber?.trim() ?? '';
  if (rawPhone.length >= 7) {
    return rawPhone.slice(0, 20);
  }
  return 'Not provided';
}

export async function loginWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const credential = await signInWithPopup(auth, provider);
  const userRef = doc(db, USERS_COLLECTION, credential.user.uid);

  try {
    const existingSnapshot = await getDoc(userRef);

    if (existingSnapshot.exists()) {
      const existingData = existingSnapshot.data();
      if (existingData.isActive !== true) {
        await signOut(auth);
        throw new Error(
          'This CityPulse account is inactive. Contact CityPulse administration to restore access.',
        );
      }
      // Preserve existing role, departmentId, and profile fields; never overwrite.
      return credential.user;
    }

    const tokenResult = await credential.user.getIdTokenResult();
    const tokenEmail =
      typeof tokenResult.claims.email === 'string' &&
      tokenResult.claims.email.trim().length > 0
        ? tokenResult.claims.email
        : (credential.user.email ?? '');

    if (!tokenEmail) {
      await signOut(auth);
      throw new Error(
        'Your Google account did not provide a verified email address required for CityPulse registration.',
      );
    }

    await setDoc(userRef, {
      uid: credential.user.uid,
      fullName: buildGoogleProfileName(credential.user, tokenEmail),
      email: tokenEmail,
      phone: buildGoogleProfilePhone(credential.user),
      role: 'citizen',
      departmentId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      isActive: true,
    });

    return credential.user;
  } catch (error) {
    if (auth.currentUser) {
      await signOut(auth).catch(() => undefined);
    }
    if (error instanceof FirebaseError) {
      const code = error.code;
      const detail =
        code === 'permission-denied'
          ? 'Firestore security rules rejected saving your citizen profile.'
          : error.message;
      throw new RegistrationProfileSaveError(
        `Unable to complete Google sign-in profile setup (${detail}). You have been signed out for security.`,
        code,
      );
    }
    throw error;
  }
}

export async function registerCitizen({
  fullName,
  email,
  phone,
  password,
}: RegisterCitizenInput): Promise<User> {
  const cleanName = fullName.trim();
  const cleanEmail = email.trim().toLowerCase();
  const cleanPhone = phone.trim();

  const credential = await createUserWithEmailAndPassword(
    auth,
    cleanEmail,
    password,
  );

  await updateProfile(credential.user, {
    displayName: cleanName,
  });

  // Public registration always creates a citizen profile; privileged roles
  // require server-side Firebase Admin SDK custom claim assignment.
  try {
    await setDoc(doc(db, USERS_COLLECTION, credential.user.uid), {
      uid: credential.user.uid,
      fullName: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      role: 'citizen',
      departmentId: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      isActive: true,
    });
  } catch (profileError) {
    const code =
      profileError instanceof FirebaseError ? profileError.code : 'unknown';
    const detail =
      code === 'permission-denied'
        ? 'Firestore security rules rejected the profile write (verify the latest rules are published and your details match the profile policy).'
        : 'A network or Firestore error interrupted saving your profile.';

    throw new RegistrationProfileSaveError(
      `Your authentication account was created, but saving your CityPulse citizen profile failed (${detail}). Sign in with your registered email to continue or contact CityPulse administration if this persists.`,
      code,
    );
  }

  return credential.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function fetchUserProfileResult(
  uid: string,
): Promise<UserProfileFetchResult> {
  try {
    const snapshot = await getDoc(doc(db, USERS_COLLECTION, uid));
    if (!snapshot.exists()) {
      return { status: 'missing' };
    }

    const data = snapshot.data();
    if (typeof data.isActive !== 'boolean') {
      return {
        status: 'error',
        message:
          'User profile is missing a valid activation status. Contact CityPulse administration.',
      };
    }

    const role: UserRole = isValidUserRole(data.role) ? data.role : 'citizen';

    return {
      status: 'found',
      profile: {
        uid: typeof data.uid === 'string' ? data.uid : uid,
        fullName: typeof data.fullName === 'string' ? data.fullName : '',
        email: typeof data.email === 'string' ? data.email : '',
        phone: typeof data.phone === 'string' ? data.phone : '',
        role,
        departmentId:
          typeof data.departmentId === 'string' ? data.departmentId : null,
        createdAt: data.createdAt ?? null,
        updatedAt: data.updatedAt ?? null,
        isActive: data.isActive,
      },
    };
  } catch (error) {
    return {
      status: 'error',
      message: getFirebaseAuthErrorMessage(error),
    };
  }
}

export async function resolveAuthClaims(
  user: User,
  forceRefresh = false,
): Promise<{
  role: UserRole;
  departmentId: string | null;
  source: RoleSource;
}> {
  const tokenResult = await user.getIdTokenResult(forceRefresh);
  const claimRole = tokenResult.claims.role;
  const claimDepartmentId = tokenResult.claims.departmentId;

  const departmentId =
    typeof claimDepartmentId === 'string' && claimDepartmentId.trim().length > 0
      ? claimDepartmentId.trim()
      : null;

  if (isValidUserRole(claimRole)) {
    return {
      role: claimRole,
      departmentId,
      source: 'custom_claim',
    };
  }

  // Never trust Firestore profile.role for privileged elevation; missing
  // custom claims always default strictly to citizen.
  return {
    role: 'citizen',
    departmentId: null,
    source: 'default_citizen',
  };
}

export function getFirebaseAuthErrorMessage(error: unknown): string {
  if (error instanceof RegistrationProfileSaveError) {
    return error.message;
  }

  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Invalid email address or password. Please verify your credentials and try again.';
      case 'auth/email-already-in-use':
        return 'An account with this email address already exists. Sign in instead.';
      case 'auth/invalid-email':
        return 'Please enter a valid email address.';
      case 'auth/weak-password':
        return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, a number, and a symbol.';
      case 'auth/too-many-requests':
        return 'Too many failed attempts. Please wait a few minutes before trying again.';
      case 'auth/user-disabled':
        return 'This account has been deactivated. Contact CityPulse administration.';
      case 'auth/popup-closed-by-user':
        return 'Google sign-in was cancelled before completing authentication.';
      case 'auth/cancelled-popup-request':
        return 'A sign-in popup is already open. Complete or close it and try again.';
      case 'auth/popup-blocked':
        return 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.';
      case 'auth/account-exists-with-different-credential':
        return 'An account already exists with this email using a different sign-in method. Sign in with your email and password instead.';
      case 'auth/unauthorized-domain':
        return 'This domain is not authorized for Google Sign-In in Firebase Authentication settings.';
      case 'auth/network-request-failed':
        return 'Network error while contacting Firebase Authentication. Check your connection and retry.';
      case 'permission-denied':
        return 'Firestore permission denied while verifying your user profile. Ensure Firestore rules are deployed.';
      default:
        return error.message || 'Authentication failed. Please try again.';
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'An unexpected authentication error occurred.';
}
