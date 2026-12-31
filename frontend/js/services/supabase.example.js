
import { config } from '../config.js';

export function createSupabaseProvider(createClient) {
  if (typeof createClient !== 'function') {
    throw new TypeError('Supabase createClient is required.');
  }

  if (!config.supabaseUrl || !config.supabaseAnonKey) {
    throw new Error('Supabase URL or anon key is missing in config.js.');
  }

  const sb = createClient(
    config.supabaseUrl,
    config.supabaseAnonKey,
    {
      auth: {
        flowType: 'pkce',
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false
      }
    }
  );

  const home = `${window.location.origin}${window.location.pathname}`;

  async function unwrap(promise) {
    const { data, error } = await promise;

    if (error) {
      throw new Error(error.message || 'Supabase authentication failed.');
    }

    return data;
  }

  function requireValue(value, name) {
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error(`${name} is required.`);
    }

    return value.trim();
  }

  return {
    signIn: async ({ email, password } = {}) => {
      return unwrap(
        sb.auth.signInWithPassword({
          email: requireValue(email, 'Email'),
          password: requireValue(password, 'Password')
        })
      );
    },

    signUp: async ({
      email,
      password,
      full_name,
      registration_number
    } = {}) => {
      return unwrap(
        sb.auth.signUp({
          email: requireValue(email, 'Email'),
          password: requireValue(password, 'Password'),
          options: {
            data: {
              full_name: full_name?.trim() || '',
              registration_number:
                registration_number?.trim() || ''
            },
            emailRedirectTo: home
          }
        })
      );
    },

    signInWithGoogle: async () => {
      return unwrap(
        sb.auth.signInWithOAuth({
          provider: 'google',
          options: {
            redirectTo: home,
            queryParams: {
              access_type: 'offline',
              prompt: 'consent'
            }
          }
        })
      );
    },

    sendPasswordReset: async ({ email } = {}) => {
      return unwrap(
        sb.auth.resetPasswordForEmail(
          requireValue(email, 'Email'),
          {
            redirectTo: `${home}?flow=recovery`
          }
        )
      );
    },

    updatePassword: async ({ password } = {}) => {
      return unwrap(
        sb.auth.updateUser({
          password: requireValue(password, 'New password')
        })
      );
    },

    resendVerification: async ({ email } = {}) => {
      return unwrap(
        sb.auth.resend({
          type: 'signup',
          email: requireValue(email, 'Email')
        })
      );
    },

    handleCallback: async (url) => {
      if (!url) {
        throw new Error('Authentication callback URL is missing.');
      }

      const callbackUrl = new URL(url);

      const code = callbackUrl.searchParams.get('code');

      if (!code) {
        throw new Error('Authentication callback code is missing.');
      }

      return unwrap(
        sb.auth.exchangeCodeForSession(code)
      );
    },

    signOut: async () => {
      return unwrap(sb.auth.signOut());
    },

    getAccessToken: async () => {
      const { data, error } = await sb.auth.getSession();

      if (error) {
        throw new Error(error.message);
      }

      return data.session?.access_token || null;
    }
  };
}
