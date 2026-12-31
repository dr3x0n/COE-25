
import { NotConnectedError } from './http.js';

let provider = null;

export function setAuthProvider(authProvider) {
  if (
    !authProvider ||
    typeof authProvider !== 'object'
  ) {
    throw new TypeError('Invalid authentication provider.');
  }

  const requiredMethods = [
    'signIn',
    'signUp',
    'signInWithGoogle',
    'sendPasswordReset',
    'updatePassword',
    'resendVerification',
    'handleCallback',
    'signOut',
    'getAccessToken'
  ];

  for (const method of requiredMethods) {
    if (typeof authProvider[method] !== 'function') {
      throw new TypeError(
        `Authentication provider is missing ${method}().`
      );
    }
  }

  provider = authProvider;
}

export function clearAuthProvider() {
  provider = null;
}

function use() {
  if (!provider) {
    throw new NotConnectedError(
      'Authentication provider is not connected.'
    );
  }

  return provider;
}

export const authService = {
  signIn(data) {
    return use().signIn(data);
  },

  signUp(data) {
    return use().signUp(data);
  },

  signInWithGoogle() {
    return use().signInWithGoogle();
  },

  sendPasswordReset(data) {
    return use().sendPasswordReset(data);
  },

  updatePassword(data) {
    return use().updatePassword(data);
  },

  resendVerification(data) {
    return use().resendVerification(data);
  },

  handleCallback(url) {
    return use().handleCallback(url);
  },

  signOut() {
    return use().signOut();
  },

  getAccessToken() {
    return provider
      ? provider.getAccessToken()
      : Promise.resolve(null);
  }
};
