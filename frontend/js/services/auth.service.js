// Auth goes through one provider. None is installed, so every action reports "not connected".
// See supabase.example.js for how to plug Supabase in.
import { NotConnectedError } from './http.js';

let provider = null;
export const setAuthProvider = (p) => { provider = p; };
const use = () => { if (!provider) throw new NotConnectedError(); return provider; };

export const authService = {
  signIn: async (data) => use().signIn(data),
  signUp: async (data) => use().signUp(data),
  signInWithGoogle: async () => use().signInWithGoogle(),
  sendPasswordReset: async (data) => use().sendPasswordReset(data),
  updatePassword: async (data) => use().updatePassword(data),
  resendVerification: async (data) => use().resendVerification(data),
  handleCallback: async (url) => use().handleCallback(url),
  signOut: async () => provider?.signOut(),
  getAccessToken: async () => (provider ? provider.getAccessToken() : null),
};
