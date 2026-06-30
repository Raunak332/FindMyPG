import { create } from 'zustand';
import type { PendingDeepLink, UserRole } from '@/types';

interface AuthState {
  accessToken: string | null;
  userId: string | null;
  role: UserRole;
  phone: string | null;
  sessionId: string | null;
  isAuthenticated: boolean;
  setAuth: (params: {
    accessToken: string;
    userId?: string;
    role?: UserRole;
    phone?: string;
    sessionId?: string;
  }) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  accessToken: null,
  userId: null,
  role: 'CUSTOMER',
  phone: null,
  sessionId: null,
  isAuthenticated: false,
  setAuth: (params) =>
    set({
      accessToken: params.accessToken,
      userId: params.userId ?? null,
      role: params.role ?? 'CUSTOMER',
      phone: params.phone ?? null,
      sessionId: params.sessionId ?? null,
      isAuthenticated: true,
    }),
  clearAuth: () =>
    set({
      accessToken: null,
      userId: null,
      role: 'CUSTOMER',
      phone: null,
      sessionId: null,
      isAuthenticated: false,
    }),
}));

interface NetworkState {
  isConnected: boolean;
  isInternetReachable: boolean;
  setNetwork: (connected: boolean, reachable: boolean) => void;
}

export const useNetworkStore = create<NetworkState>((set) => ({
  isConnected: true,
  isInternetReachable: true,
  setNetwork: (isConnected, isInternetReachable) => set({ isConnected, isInternetReachable }),
}));

interface DeepLinkState {
  pending: PendingDeepLink | null;
  setPending: (link: PendingDeepLink | null) => void;
}

export const useDeepLinkStore = create<DeepLinkState>((set) => ({
  pending: null,
  setPending: (pending) => set({ pending }),
}));
