import { useEffect, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { CheckSquare, Home, Inbox, LogOut, Users } from 'react-feather';
import { adminApi, authApi } from '../api/endpoints';
import { useSession } from '../session';
import { displayPhone } from './ui';

export function BrandMark() {
  return (
    <div className="brand-mark" aria-hidden>
      <svg width="18" height="18" viewBox="0 0 32 32">
        <path d="M8 15.5 16 9l8 6.5V24a1 1 0 0 1-1 1h-4.5v-5h-5v5H9a1 1 0 0 1-1-1z" fill="#fff" />
      </svg>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { session, signOut } = useSession();
  const isAdmin = session?.kind === 'admin';
  const [name, setName] = useState<string | null>(null);
  const [pending, setPending] = useState(0);

  useEffect(() => {
    if (session?.kind === 'owner') {
      authApi.ownerMe().then((o) => setName(o.displayName), () => undefined);
    }
    if (isAdmin) {
      adminApi.changeRequests('PENDING').then((p) => setPending(p.totalElements), () => undefined);
    }
  }, [session?.kind, isAdmin]);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <BrandMark />
          <div>
            FindMyPG
            <small>{isAdmin ? 'Admin' : 'For owners'}</small>
          </div>
        </div>
        {isAdmin ? (
          <>
            <NavLink to="/admin/owners" className="nav-link">
              <Users size={18} /> Owners
            </NavLink>
            <NavLink to="/admin/approvals" className="nav-link">
              <CheckSquare size={18} /> Approvals
              {pending > 0 && <span className="count">{pending}</span>}
            </NavLink>
          </>
        ) : (
          <>
            <NavLink to="/" end className="nav-link">
              <Home size={18} /> My PGs
            </NavLink>
            <NavLink to="/requests" className="nav-link">
              <Inbox size={18} /> Requests
            </NavLink>
          </>
        )}
        <div className="sidebar-foot">
          <div className="who">
            <strong>{name ?? (isAdmin ? 'Admin' : 'Owner')}</strong>
            {session && displayPhone(`+91${session.phone}`)}
          </div>
          <button className="btn inverse sm" onClick={() => void signOut()} aria-label="Sign out">
            <LogOut size={14} /> <span className="hide-xs">Sign out</span>
          </button>
        </div>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
