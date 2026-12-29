import { Lock, X } from 'lucide-react';
import { useEffect, useRef, type RefObject } from 'react';
import { NavLink } from 'react-router-dom';
import { BRAND_ICON, NAVIGATION_ITEMS } from '../../data/navigation';
import { ROLE_LABELS } from '../../features/authentication/types';
import { useAuth } from '../../features/authentication/useAuth';

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
  returnFocusRef?: RefObject<HTMLButtonElement | null>;
}

const SECTION_LABELS: Record<'core' | 'operations' | 'governance', string> = {
  core: 'Command Twin',
  operations: 'Urban Operations',
  governance: 'Intelligence & Admin',
};

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function Sidebar({
  mobileOpen,
  onCloseMobile,
  returnFocusRef,
}: SidebarProps) {
  const { role } = useAuth();
  const mobileDrawerRef = useRef<HTMLElement>(null);
  const wasMobileOpenRef = useRef(false);

  useEffect(() => {
    if (!mobileOpen) {
      if (wasMobileOpenRef.current) {
        wasMobileOpenRef.current = false;
        requestAnimationFrame(() => {
          returnFocusRef?.current?.focus();
        });
      }
      return;
    }

    wasMobileOpenRef.current = true;
    const rafId = requestAnimationFrame(() => {
      const drawerEl = mobileDrawerRef.current;
      if (!drawerEl) return;
      const focusables = drawerEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
      focusables[0]?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseMobile();
        return;
      }

      if (event.key !== 'Tab') {
        return;
      }

      const drawerEl = mobileDrawerRef.current;
      if (!drawerEl) return;

      const focusables = Array.from(
        drawerEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null);

      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (!active || !drawerEl.contains(active)) {
        event.preventDefault();
        first.focus();
        return;
      }

      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileOpen, onCloseMobile, returnFocusRef]);

  const BrandIcon = BRAND_ICON;
  const sections: Array<'core' | 'operations' | 'governance'> = [
    'core',
    'operations',
    'governance',
  ];

  const navContent = (
    <div className="flex h-full flex-col bg-slate-950 text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-slate-800/80 px-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-xs">
            <BrandIcon className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-white">
              CityPulse
            </p>
            <p className="text-[11px] font-medium text-slate-400">
              Vijayawada Digital Twin
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 lg:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label="Primary"
        className="flex-1 space-y-5 overflow-y-auto px-3 py-4"
      >
        {sections.map((section) => {
          const items = NAVIGATION_ITEMS.filter(
            (item) => item.section === section,
          );
          return (
            <div key={section}>
              <p className="mb-2 px-3 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                {SECTION_LABELS[section]}
              </p>
              <ul className="space-y-1">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isRestricted =
                    item.allowedRoles !== undefined &&
                    !item.allowedRoles.includes(role);

                  return (
                    <li key={item.path}>
                      <NavLink
                        to={item.path}
                        end={item.path === '/'}
                        onClick={onCloseMobile}
                        className={({ isActive }) =>
                          `group relative flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400 ${
                            isActive
                              ? 'bg-indigo-600/20 text-white'
                              : isRestricted
                                ? 'text-slate-500 hover:bg-slate-900 hover:text-slate-300'
                                : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                          }`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <span
                              aria-hidden="true"
                              className={`absolute inset-y-1.5 left-0 w-1 rounded-r ${
                                isActive ? 'bg-indigo-400' : 'bg-transparent'
                              }`}
                            />
                            <span className="flex min-w-0 items-center gap-3">
                              <Icon
                                className={`h-4 w-4 shrink-0 ${
                                  isActive
                                    ? 'text-indigo-300'
                                    : isRestricted
                                      ? 'text-slate-500'
                                      : 'text-slate-400 group-hover:text-slate-200'
                                }`}
                                aria-hidden="true"
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {isRestricted ? (
                              <Lock
                                className="h-3.5 w-3.5 shrink-0 text-slate-500"
                                aria-label="Restricted role access"
                              />
                            ) : null}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-3">
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-300">Active Role</span>
            <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-300">
              {ROLE_LABELS[role]}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Live Firestore &amp; external APIs + simulated telemetry · RBAC
            active.
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-64 shrink-0 border-r border-slate-800 lg:block">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen ? (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="CityPulse navigation drawer"
        >
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            ref={mobileDrawerRef}
            className="relative z-10 h-full w-72 max-w-[85vw] border-r border-slate-800 shadow-xl"
          >
            {navContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
