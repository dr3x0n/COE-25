
import { el } from '../js/utils/dom.js';
import { authService } from '../js/services/auth.service.js';
import { refreshSession, getSession } from '../js/auth/session.js';
import { homeFor } from '../js/auth/permissions.js';
import { createForm } from '../components/form.js';
import { button, link, row } from '../components/ui.js';
import { toastError } from '../components/toast.js';
import {
  emptyState,
  errorState,
  loadingState,
} from '../components/states.js';

const links = (...pairs) =>
  el(`<p>${pairs.map(([p, t]) => `<a href="#${p}">${t}</a>`).join(' · ')}</p>`);

export const safeNext = (next) =>
  next && /^\/(?![/\\])/.test(next) ? next : null;

const email = {
  name: 'email',
  label: 'Email',
  type: 'email',
  autocomplete: 'email',
};

const password = (name, label, extra = {}) => ({
  name,
  label,
  type: 'password',
  autocomplete: 'new-password',
  ...extra,
});

export const login = ({ query }) => [
  createForm({
    submitLabel: 'Log in',
    fields: [
      email,
      password('password', 'Password', {
        autocomplete: 'current-password',
      }),
    ],
    onSubmit: async (v) => {
      await authService.signIn(v);
      await refreshSession();

      const session = getSession();

      if (!session) {
        throw new Error(
          'Login succeeded, but your profile could not be loaded. Please try again.'
        );
      }

      if (!session.emailVerified) {
        await authService.signOut();
        await refreshSession();
        location.hash = '/verify-email';
        return;
      }

      location.hash =
        safeNext(query.get('next')) || homeFor(session);
    },
    extra: [
      button(
        'Continue with Google',
        () => authService.signInWithGoogle().catch(toastError),
        'alt'
      ),
      links(
        ['/forgot-password', 'Forgot password?'],
        ['/register', 'Register']
      ),
    ],
  }),
];

export const register = () => [
  createForm({
    submitLabel: 'Create account',
    fields: [
      {
        name: 'full_name',
        label: 'Full name',
        autocomplete: 'name',
      },
      {
        name: 'registration_number',
        label: 'Registration number',
      },
      email,
      password('password', 'Password', { minLength: 8 }),
      password('confirm', 'Confirm password', {
        match: 'password',
      }),
    ],
    onSubmit: async ({ confirm, ...v }) => {
      await authService.signUp(v);
      location.hash = '/verify-email';
    },
    extra: [links(['/login', 'I have an account'])],
  }),
];

export const forgot = () => [
  createForm({
    submitLabel: 'Send reset link',
    fields: [email],
    success: 'If that address has an account, a reset link is on its way.',
    onSubmit: (v) => authService.sendPasswordReset(v),
    extra: [links(['/login', 'Back to log in'])],
  }),
];

export const reset = () => [
  createForm({
    submitLabel: 'Reset password',
    success: 'Password updated.',
    reset: true,
    fields: [
      password('password', 'New password', { minLength: 8 }),
      password('confirm', 'Confirm password', {
        match: 'password',
      }),
    ],
    onSubmit: ({ password: p }) =>
      authService.updatePassword({ password: p }),
    extra: [links(['/login', 'Back to log in'])],
  }),
];

export const verifyEmail = () => [
  emptyState({
    title: 'Check your email',
    text: 'Open the confirmation link sent to your email address.',
    iconName: 'mailcheck',
  }),
  createForm({
    submitLabel: 'Resend email',
    fields: [email],
    success: 'Verification email requested. Check your inbox.',
    onSubmit: (v) => authService.resendVerification(v),
    extra: [link('/login', 'Back to log in', 'alt')],
  }),
];

export const oauthCallback = () => {
  const box = el('<div></div>');

  const params = new URLSearchParams(location.search);
  const hashParams = new URLSearchParams(location.hash.split('?')[1] || '');

  const flow =
    params.get('flow') ||
    hashParams.get('flow');

  const fail = (message) => {
    box.replaceChildren(
      errorState(message),
      row(link('/login', 'Back to log in'))
    );
  };

  box.replaceChildren(loadingState('Verifying your account…'));

  authService.handleCallback(location.href)
    .then(async () => {
      history.replaceState(
        null,
        '',
        location.pathname + '#/auth/callback'
      );

      await refreshSession();

      const session = getSession();

      if (!session) {
        throw new Error(
          'Verification completed, but your profile could not be loaded. Please log in.'
        );
      }

      if (flow === 'recovery') {
        location.hash = '/reset-password';
        return;
      }

      if (flow === 'signup' || !session.emailVerified) {
        location.hash = '/login';
        return;
      }

      location.hash = homeFor(session);
    })
    .catch((e) => {
      fail(e.message || 'Authentication could not be completed.');
    });

  return [box];
};
