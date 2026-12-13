import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { getSession, onSessionChange, setSession, type Session } from './api/client';
import { authApi } from './api/endpoints';

interface SessionValue {
  session: Session | null;
  signIn: (s: Session) => void;
  signOut: () => Promise<void>;
}

const SessionContext = createContext<SessionValue>({
  session: null,
  signIn: () => {},
  signOut: async () => {},
});

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setState] = useState<Session | null>(getSession());
  useEffect(() => onSessionChange(setState), []);

  const value: SessionValue = {
    session,
    signIn: (s) => setSession(s),
    signOut: async () => {
      const current = getSession();
      if (current) {
        await authApi.logout(current).catch(() => undefined);
      }
      setSession(null);
    },
  };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);
