// EXAMPLE ONLY, not imported by the app. To use it:
//  1. Vendor @supabase/supabase-js as an ES module into js/vendor/ (keeps the CSP strict).
//  2. Fill supabaseUrl / supabaseAnonKey / apiBaseUrl in js/config.js.
//  3. In js/app.js, before start(): setAuthProvider(createSupabaseProvider(createClient))
import { config } from '../config.js';

export function createSupabaseProvider(createClient) {
  const sb = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { flowType: 'pkce', detectSessionInUrl: false } });
  const home = location.origin + location.pathname;
  const unwrap = ({ data, error }) => { if (error) throw new Error(error.message); return data; };
  return {
    signIn: async ({ email, password }) => unwrap(await sb.auth.signInWithPassword({ email, password })),
    signUp: async ({ email, password, full_name, registration_number }) => unwrap(await sb.auth.signUp({
      email, password, options: { data: { full_name, registration_number }, emailRedirectTo: home } })),
    signInWithGoogle: async () => unwrap(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home } })),
    sendPasswordReset: async ({ email }) => unwrap(await sb.auth.resetPasswordForEmail(email, { redirectTo: `${home}?flow=recovery` })),
    updatePassword: async ({ password }) => unwrap(await sb.auth.updateUser({ password })),
    resendVerification: async ({ email }) => unwrap(await sb.auth.resend({ type: 'signup', email })),
    handleCallback: async (url) => unwrap(await sb.auth.exchangeCodeForSession(new URL(url).searchParams.get('code'))),
    signOut: async () => unwrap(await sb.auth.signOut()),
    getAccessToken: async () => (await sb.auth.getSession()).data.session?.access_token || null,
  };
}
