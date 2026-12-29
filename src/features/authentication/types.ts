import type { Timestamp } from 'firebase/firestore';

export type UserRole =
  | 'citizen'
  | 'field_worker'
  | 'department_officer'
  | 'super_admin';

export type RoleSource = 'custom_claim' | 'default_citizen';

export type AccountStatus =
  | 'unauthenticated'
  | 'loading'
  | 'active'
  | 'deactivated'
  | 'missing_profile'
  | 'profile_error';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  departmentId: string | null;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
  isActive: boolean;
}

export interface RegisterCitizenInput {
  fullName: string;
  email: string;
  phone: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export const VALID_USER_ROLES: readonly UserRole[] = [
  'citizen',
  'field_worker',
  'department_officer',
  'super_admin',
];

export const ROLE_LABELS: Record<UserRole, string> = {
  citizen: 'Citizen',
  field_worker: 'Field Worker',
  department_officer: 'Department Officer',
  super_admin: 'Super Admin',
};

export function isValidUserRole(value: unknown): value is UserRole {
  return (
    typeof value === 'string' &&
    (VALID_USER_ROLES as readonly string[]).includes(value)
  );
}
