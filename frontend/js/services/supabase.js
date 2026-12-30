
import { config } from '../config.js';

export function createSupabaseProvider(createClient) {
  const sb = createClient(
    config.supabaseUrl,
    config.supabaseAnonKey,
    {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true
      }
    }
  );

  // Use localhost only during local development.
  // Production always redirects to the live COE25 website.
  const home = ['localhost', '127.0.0.1'].includes(location.hostname)
    ? location.origin + location.pathname
    : 'https://coe-25.drexonkelvix.workers.dev/';

  const unwrap = ({ data, error }) => {
    if (error) throw new Error(error.message);
    return data;
  };

  return {
    signIn: async ({ email, password }) =>
      unwrap(await sb.auth.signInWithPassword({
        email,
        password
      })),

    signUp: async ({
      email,
      password,
      full_name,
      registration_number
    }) =>
      unwrap(await sb.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name,
            registration_number
          },
          emailRedirectTo: `${home}?flow=signup`
        }
      })),

    signInWithGoogle: async () =>
      unwrap(await sb.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: home
        }
      })),

    sendPasswordReset: async ({ email }) =>
      unwrap(await sb.auth.resetPasswordForEmail(email, {
        redirectTo: `${home}?flow=recovery`
      })),

    updatePassword: async ({ password }) =>
      unwrap(await sb.auth.updateUser({
        password
      })),

    resendVerification: async ({ email }) =>
      unwrap(await sb.auth.resend({
        type: 'signup',
        email,
        options: {
          emailRedirectTo: `${home}?flow=signup`
        }
      })),

    handleCallback: async (url) => {
      const code = new URL(url).searchParams.get('code');

      if (!code) {
        throw new Error('Authentication code is missing.');
      }

      return unwrap(await sb.auth.exchangeCodeForSession(code));
    },

    signOut: async () =>
      unwrap(await sb.auth.signOut()),

    getAccessToken: async () => {
      const { data, error } = await sb.auth.getSession();

      if (error) throw new Error(error.message);

      return data.session?.access_token || null;
    }
  };
}
