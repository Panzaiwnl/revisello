import type { MemberRole } from '@revisello/shared';
import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { apiRequest } from '@/lib/api-client';
import { supabaseAuthClient } from '@/lib/supabase';

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  locale: string;
}

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  role: MemberRole;
  memberId: string;
}

export interface PendingInvitationSummary {
  id: string;
  role: MemberRole;
  expiresAt: string;
  organization: {
    id: string;
    name: string;
    slug: string;
  };
}

interface AuthMeResponse {
  profile: UserProfile;
  organizations: OrganizationSummary[];
  pendingInvitations: PendingInvitationSummary[];
}

interface AuthContextValue {
  session: Session | null;
  accessToken: string | null;
  profile: UserProfile | null;
  organizations: OrganizationSummary[];
  pendingInvitations: PendingInvitationSummary[];
  isLoading: boolean;
  isConfigured: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  signUp: (fullName: string, email: string, password: string) => Promise<{ needsConfirmation: boolean }>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [me, setMe] = useState<AuthMeResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const isConfigured = supabaseAuthClient !== null;

  const fetchMe = useCallback(async (token: string) => {
    try {
      const data = await apiRequest<AuthMeResponse>('/auth/me', { accessToken: token });
      setMe(data);
    } catch {
      setMe(null);
    }
  }, []);

  // Supabase reports the same session through both the call result and the auth listener, so
  // simultaneous loads for one token share a single request.
  const pendingLoad = useRef<{ token: string; request: Promise<void> } | null>(null);
  const loadMe = useCallback(
    (token: string): Promise<void> => {
      if (pendingLoad.current?.token === token) return pendingLoad.current.request;
      const request = fetchMe(token).finally(() => {
        if (pendingLoad.current?.request === request) pendingLoad.current = null;
      });
      pendingLoad.current = { token, request };
      return request;
    },
    [fetchMe],
  );

  useEffect(() => {
    if (!supabaseAuthClient) {
      setIsLoading(false);
      return;
    }

    let active = true;

    supabaseAuthClient.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session);
        if (data.session?.access_token) {
          await loadMe(data.session.access_token);
        }
        setIsLoading(false);
      })
      .catch(() => {
        if (active) setIsLoading(false);
      });

    const { data: listener } = supabaseAuthClient.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession?.access_token) {
        void loadMe(nextSession.access_token);
      } else {
        setMe(null);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [loadMe]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabaseAuthClient) {
      throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para autenticar.');
    }
    const { data, error } = await supabaseAuthClient.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) {
      throw new Error(error.message);
    }
    if (data.session?.access_token) {
      await loadMe(data.session.access_token);
    }
  }, [loadMe]);

  const signInWithGoogle = useCallback(async () => {
    if (!supabaseAuthClient) {
      throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para autenticar.');
    }
    const { error } = await supabaseAuthClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/app/dashboard`,
      },
    });
    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const signUp = useCallback(async (fullName: string, email: string, password: string) => {
    if (!supabaseAuthClient) {
      throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para criar conta.');
    }
    const { data, error } = await supabaseAuthClient.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: fullName.trim() },
      },
    });
    if (error) {
      throw new Error(error.message);
    }
    if (data.session?.access_token) {
      await loadMe(data.session.access_token);
      return { needsConfirmation: false };
    }
    return { needsConfirmation: true };
  }, [loadMe]);

  const resetPassword = useCallback(async (email: string) => {
    if (!supabaseAuthClient) {
      throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY para recuperar senha.');
    }
    const { error } = await supabaseAuthClient.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/login`,
    });
    if (error) {
      throw new Error(error.message);
    }
  }, []);

  const signOut = useCallback(async () => {
    if (supabaseAuthClient) {
      await supabaseAuthClient.auth.signOut();
    }
    setSession(null);
    setMe(null);
  }, []);

  const refreshMe = useCallback(async () => {
    if (session?.access_token) {
      await fetchMe(session.access_token);
    }
  }, [session, fetchMe]);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      accessToken: session?.access_token ?? null,
      profile: me?.profile ?? null,
      organizations: me?.organizations ?? [],
      pendingInvitations: me?.pendingInvitations ?? [],
      isLoading,
      isConfigured,
      signIn,
      signInWithGoogle,
      signUp,
      resetPassword,
      signOut,
      refreshMe,
    }),
    [session, me, isLoading, isConfigured, signIn, signInWithGoogle, signUp, resetPassword, signOut, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }
  return ctx;
}
