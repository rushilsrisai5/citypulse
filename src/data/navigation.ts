import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  BarChart3,
  BrainCircuit,
  Car,
  ClipboardList,
  Clock,
  Droplets,
  FilePlus2,
  FileText,
  Globe,
  HardHat,
  LayoutDashboard,
  Recycle,
  Settings,
  ShieldAlert,
  Wind,
} from 'lucide-react';
import type { UserRole } from '../features/authentication/types';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  section: 'core' | 'operations' | 'governance';
  allowedRoles?: readonly UserRole[];
}

export const ALL_ROLES: readonly UserRole[] = [
  'citizen',
  'field_worker',
  'department_officer',
  'super_admin',
];

export const CITIZEN_ROLES: readonly UserRole[] = ['citizen'];

export const FIELD_STAFF_ROLES: readonly UserRole[] = [
  'field_worker',
  'department_officer',
  'super_admin',
];

export const OFFICER_ROLES: readonly UserRole[] = [
  'department_officer',
  'super_admin',
];

export const ADMIN_ROLES: readonly UserRole[] = ['super_admin'];

export const NAVIGATION_ITEMS: NavItem[] = [
  {
    label: 'City Overview',
    path: '/',
    icon: LayoutDashboard,
    section: 'core',
    allowedRoles: ALL_ROLES,
  },
  {
    label: 'Digital Twin',
    path: '/digital-twin',
    icon: Globe,
    section: 'core',
    allowedRoles: ALL_ROLES,
  },
  {
    label: 'Traffic & Mobility',
    path: '/traffic',
    icon: Car,
    section: 'operations',
    allowedRoles: ALL_ROLES,
  },
  {
    label: 'Environment',
    path: '/environment',
    icon: Wind,
    section: 'operations',
    allowedRoles: ALL_ROLES,
  },
  {
    label: 'Water Management',
    path: '/water',
    icon: Droplets,
    section: 'operations',
    allowedRoles: ALL_ROLES,
  },
  {
    label: 'Waste Management',
    path: '/waste',
    icon: Recycle,
    section: 'operations',
    allowedRoles: ALL_ROLES,
  },
  {
    label: 'Emergency Response',
    path: '/emergency',
    icon: ShieldAlert,
    section: 'operations',
    allowedRoles: ALL_ROLES,
  },
  {
    label: 'Incidents & Complaints',
    path: '/incidents',
    icon: ClipboardList,
    section: 'operations',
    allowedRoles: ALL_ROLES,
  },
  {
    label: 'Submit Complaint',
    path: '/complaints/new',
    icon: FilePlus2,
    section: 'operations',
    allowedRoles: CITIZEN_ROLES,
  },
  {
    label: 'My Complaints',
    path: '/my-complaints',
    icon: FileText,
    section: 'operations',
    allowedRoles: CITIZEN_ROLES,
  },
  {
    label: 'Field Dispatch',
    path: '/field-operations',
    icon: HardHat,
    section: 'operations',
    allowedRoles: FIELD_STAFF_ROLES,
  },
  {
    label: 'AI Intelligence',
    path: '/ai-intelligence',
    icon: BrainCircuit,
    section: 'governance',
    allowedRoles: OFFICER_ROLES,
  },
  {
    label: 'Reports & Analytics',
    path: '/reports',
    icon: BarChart3,
    section: 'governance',
    allowedRoles: OFFICER_ROLES,
  },
  {
    label: 'SLA & Escalations',
    path: '/sla-monitoring',
    icon: Clock,
    section: 'governance',
    allowedRoles: OFFICER_ROLES,
  },
  {
    label: 'Administration',
    path: '/admin',
    icon: Settings,
    section: 'governance',
    allowedRoles: ADMIN_ROLES,
  },
];

export const BRAND_ICON = Activity;
