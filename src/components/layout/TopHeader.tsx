import {
  BarChart3,
  Bell,
  CheckCheck,
  ChevronDown,
  Clock,
  LogOut,
  MapPin,
  Menu,
  Radio,
  Settings,
  User,
} from 'lucide-react';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BRAND_ICON } from '../../data/navigation';
import { INITIAL_NOTIFICATIONS } from '../../data/vijayawadaData';
import { ROLE_LABELS } from '../../features/authentication/types';
import { useAuth } from '../../features/authentication/useAuth';
import { useIstClock } from '../../hooks/useIstClock';
import type { NotificationAlert } from '../../types/citypulse';
import { SeverityBadge } from '../ui/PanelCard';

interface TopHeaderProps {
  onOpenMobileMenu: () => void;
  menuButtonRef?: RefObject<HTMLButtonElement | null>;
}

export function TopHeader({ onOpenMobileMenu, menuButtonRef }: TopHeaderProps) {
  const navigate = useNavigate();
  const currentTime = useIstClock();
  const { user, profile, role, logout } = useAuth();
  const [notifications, setNotifications] =
    useState<NotificationAlert[]>(INITIAL_NOTIFICATIONS);
  const [openMenu, setOpenMenu] = useState<'notifications' | 'profile' | null>(
    null,
  );
  const [signingOut, setSigningOut] = useState(false);
  const headerActionsRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((item) => !item.read).length;
  const BrandIcon = BRAND_ICON;
  const displayName =
    profile?.fullName || user?.displayName || user?.email || 'CityPulse User';

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      if (
        headerActionsRef.current &&
        !headerActionsRef.current.contains(event.target as Node)
      ) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpenMenu(null);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      setOpenMenu(null);
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-xs">
      <div className="flex min-h-16 flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 lg:hidden"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="flex items-center gap-2.5 lg:hidden">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <BrandIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold text-slate-900">
              CityPulse
            </span>
          </div>

          <div className="hidden items-center gap-2 lg:flex">
            <span className="text-sm font-semibold text-slate-900">
              CityPulse Command Center
            </span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700">
            <MapPin className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            <span>Vijayawada, Andhra Pradesh</span>
          </div>
        </div>

        <div
          ref={headerActionsRef}
          className="flex flex-wrap items-center gap-2 sm:gap-3"
        >
          <div className="hidden items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 md:flex">
            <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            <span className="font-mono text-[11px] font-medium">
              {currentTime}
            </span>
          </div>

          <div
            className="flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-medium text-indigo-800"
            title="Live Firebase database and external Open-Meteo/Overpass APIs paired with simulated municipal telemetry"
          >
            <Radio className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
            <span className="hidden sm:inline">Feeds:</span>
            <span>Hybrid Live &amp; Demo</span>
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((prev) =>
                  prev === 'notifications' ? null : 'notifications',
                )
              }
              aria-expanded={openMenu === 'notifications'}
              aria-controls="header-notifications-panel"
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <Bell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-600 px-1 text-[10px] font-semibold text-white">
                  {unreadCount}
                </span>
              ) : null}
            </button>

            {openMenu === 'notifications' ? (
              <div
                id="header-notifications-panel"
                className="absolute right-0 z-40 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 bg-white shadow-lg"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      Command Alerts
                    </p>
                    <p className="text-[11px] text-slate-500">
                      DEMO DATA · Simulated telemetry stream
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
                  >
                    <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Mark read
                  </button>
                </div>
                <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                  {notifications.map((alert) => (
                    <li
                      key={alert.id}
                      className={`px-4 py-3 text-xs ${
                        alert.read ? 'bg-white' : 'bg-indigo-50/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <SeverityBadge level={alert.severity} />
                        <span className="text-[11px] text-slate-400">
                          {alert.timeAgo}
                        </span>
                      </div>
                      <p className="mt-1.5 font-semibold text-slate-900">
                        {alert.title}
                      </p>
                      <p className="mt-0.5 text-slate-600">{alert.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenMenu((prev) => (prev === 'profile' ? null : 'profile'))
              }
              aria-expanded={openMenu === 'profile'}
              aria-controls="header-profile-panel"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-indigo-100 text-indigo-700">
                <User className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
              <span className="hidden max-w-36 truncate sm:inline">
                {displayName}
              </span>
              <span className="hidden rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 md:inline">
                {ROLE_LABELS[role]}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            </button>

            {openMenu === 'profile' ? (
              <div
                id="header-profile-panel"
                className="absolute right-0 z-40 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-2 shadow-lg"
              >
                <div className="border-b border-slate-100 px-3 py-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    {displayName}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {user?.email}
                  </p>
                  <span className="mt-1.5 inline-flex rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                    Role: {ROLE_LABELS[role]}
                  </span>
                </div>
                <div className="mt-1 space-y-1">
                  {role === 'department_officer' || role === 'super_admin' ? (
                    <Link
                      to="/reports"
                      onClick={() => setOpenMenu(null)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <BarChart3 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      Reports &amp; Analytics
                    </Link>
                  ) : null}
                  {role === 'super_admin' ? (
                    <Link
                      to="/admin"
                      onClick={() => setOpenMenu(null)}
                      className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Settings className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      Administration &amp; Status
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    disabled={signingOut}
                    onClick={() => void handleLogout()}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    {signingOut ? 'Signing out...' : 'Sign out'}
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
