import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase.ts';

export interface AppUserProfile {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: 'farmer' | 'distributor' | 'admin';
  language: 'en' | 'te';
  isVerified: boolean;
  isSuspended: boolean;
}

export interface ToastNotification {
  id: string;
  title: string;
  body: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  appUser: AppUserProfile | null;
  farmerProfile: Record<string, unknown> | null;
  distributorProfile: Record<string, unknown> | null;
  unreadNotifications: number;
  loading: boolean;
  authError: string | null;
  needsOnboarding: boolean;
  toasts: ToastNotification[];
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  dismissToast: (id: string) => void;
  setUnreadNotifications: (count: number) => void;
  clearNeedsOnboarding: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [appUser, setAppUser] = useState<AppUserProfile | null>(null);
  const [farmerProfile, setFarmerProfile] = useState<Record<string, unknown> | null>(null);
  const [distributorProfile, setDistributorProfile] = useState<Record<string, unknown> | null>(null);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const wsRef = useRef<WebSocket | null>(null);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) {
      setAppUser(null);
      setFarmerProfile(null);
      setDistributorProfile(null);
      setUnreadNotifications(0);
      return;
    }
    try {
      const res = await authFetch('/api/v1/auth/me');
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setAuthError(body.error || 'Could not load user profile.');
        return;
      }
      const data = await res.json();
      setAppUser(data.user);
      setFarmerProfile(data.farmerProfile);
      setDistributorProfile(data.distributorProfile);
      setUnreadNotifications(Number(data.unreadNotifications ?? 0));
      setAuthError(null);
      const hasCompletedProfile =
        data.user.role === 'admin' ||
        Boolean(data.farmerProfile?.district) ||
        Boolean(data.distributorProfile?.district);
      setNeedsOnboarding(!hasCompletedProfile);
    } catch {
      setAuthError('Network error loading account details.');
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await refreshProfile();
      } else {
        setAppUser(null);
        setFarmerProfile(null);
        setDistributorProfile(null);
        setUnreadNotifications(0);
        setNeedsOnboarding(false);
      }
      setLoading(false);
    });
    return unsub;
  }, [refreshProfile]);

  // Connect authenticated WebSocket for instant notification delivery
  useEffect(() => {
    if (!firebaseUser || !appUser) {
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;

    (async () => {
      try {
        const token = await firebaseUser.getIdToken();
        if (cancelled) return;
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        socket = new WebSocket(`${proto}//${window.location.host}/ws`);
        wsRef.current = socket;

        socket.onopen = () => {
          socket?.send(JSON.stringify({ type: 'auth', token }));
        };
        socket.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (msg?.type === 'notification' && msg?.data) {
              setUnreadNotifications((c) => c + 1);
              const toastId = String(msg.data.id || Date.now());
              setToasts((prev) => [
                { id: toastId, title: String(msg.data.title), body: String(msg.data.body) },
                ...prev.slice(0, 2),
              ]);
              setTimeout(() => dismissToast(toastId), 6000);
            }
          } catch {
            // ignore malformed socket payloads
          }
        };
      } catch {
        // graceful fallback to polling
      }
    })();

    return () => {
      cancelled = true;
      socket?.close();
    };
  }, [firebaseUser, appUser, dismissToast]);

  const signIn = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setAuthError(message);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    await logOut();
    setAppUser(null);
    setFarmerProfile(null);
    setDistributorProfile(null);
    setNeedsOnboarding(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        appUser,
        farmerProfile,
        distributorProfile,
        unreadNotifications,
        loading,
        authError,
        needsOnboarding,
        toasts,
        signIn,
        signOutUser,
        refreshProfile,
        dismissToast,
        setUnreadNotifications,
        clearNeedsOnboarding: () => setNeedsOnboarding(false),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
