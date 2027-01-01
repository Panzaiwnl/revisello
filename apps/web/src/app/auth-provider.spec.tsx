import { act, render, screen, waitFor } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './auth-provider';

type AuthListener = (event: string, session: Session | null) => void;

const { apiRequest, auth, state } = vi.hoisted(() => {
  const state: { listener: AuthListener | null } = { listener: null };
  return {
    state,
    apiRequest: vi.fn(),
    auth: {
      getSession: vi.fn(),
      onAuthStateChange: vi.fn(),
      signInWithPassword: vi.fn(),
    },
  };
});

vi.mock('@/lib/api-client', () => ({ apiRequest }));
vi.mock('@/lib/supabase', () => ({ supabaseAuthClient: { auth } }));

const session = { access_token: 'token-1' } as Session;

function Probe() {
  const { profile, isLoading, signIn, refreshMe } = useAuth();
  return (
    <>
      <span>{isLoading ? 'carregando' : (profile?.fullName ?? 'sem perfil')}</span>
      <button onClick={() => void signIn('ana@example.com', 'test-password')}>entrar</button>
      <button onClick={() => void refreshMe()}>atualizar</button>
    </>
  );
}

function renderWithSession(initialSession: Session | null) {
  auth.getSession.mockResolvedValue({ data: { session: initialSession } });
  auth.onAuthStateChange.mockImplementation((listener: AuthListener) => {
    state.listener = listener;
    // Like supabase-js, which reports the stored session right after subscribing.
    void Promise.resolve().then(() => listener('INITIAL_SESSION', initialSession));
    return { data: { subscription: { unsubscribe: vi.fn() } } };
  });
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
}

describe('AuthProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiRequest.mockImplementation(
      async (_path: string, { accessToken }: { accessToken: string }) => {
        await new Promise((resolve) => setTimeout(resolve, 10));
        const fullName = accessToken === 'token-2' ? 'Ana Souza' : 'Ana Silva';
        return { profile: { fullName }, organizations: [], pendingInvitations: [] };
      },
    );
  });

  it('loads the account once when the app opens with a stored session', async () => {
    renderWithSession(session);

    expect(await screen.findByText('Ana Silva')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('loads the account once when signing in', async () => {
    auth.signInWithPassword.mockImplementation(async () => {
      state.listener?.('SIGNED_IN', session);
      return { data: { session }, error: null };
    });
    renderWithSession(null);
    await screen.findByText('sem perfil');

    act(() => screen.getByText('entrar').click());

    expect(await screen.findByText('Ana Silva')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledTimes(1);
  });

  it('loads the account again on refresh and when the token changes', async () => {
    renderWithSession(session);
    await screen.findByText('Ana Silva');

    act(() => screen.getByText('atualizar').click());
    await waitFor(() => expect(apiRequest).toHaveBeenCalledTimes(2));

    act(() => state.listener?.('TOKEN_REFRESHED', { access_token: 'token-2' } as Session));
    expect(await screen.findByText('Ana Souza')).toBeInTheDocument();
    expect(apiRequest).toHaveBeenCalledTimes(3);
  });
});
