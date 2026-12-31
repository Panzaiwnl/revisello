import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/**
 * Cliente Supabase utilizado EXCLUSIVAMENTE para fluxos de autenticação no frontend.
 * Todas as regras de negócio e operações de dados passam pela API REST do NestJS (/api/v1).
 */
export const supabaseAuthClient: SupabaseClient | null =
  supabaseUrl && supabaseAnonKey ? createClient(supabaseUrl, supabaseAnonKey) : null;
