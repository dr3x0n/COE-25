
import { el, html, fragment } from './utils/dom.js';
import { routes } from './routes.js';
import { parseHash, matchRoute, navRoutes } from './router.js';
import { checkAccess, homeFor } from './auth/permissions.js';

import {
  getSession,
  onSessionChange,
  refreshSession,
  expireSession,
  setPreviewRole
} from './auth/session.js';

import { config } from './config.js';
import { createClient } from './vendor/supabase-js.js';
import { createSupabaseProvider } from './services/supabase.example.js';
import { setAuthProvider } from './services/auth.service.js';

import { renderNavbar } from '../components/navbar.js';
import { renderSidebar } from '../components/sidebar.js';
import { renderFooter } from '../components/footer.js';
import { initMobileNav } from '../components/mobile-nav.js';
import { closeModals } from '../components/modal.js';
import { toast } from '../components/toast.js';
import { loadingState, errorState } from '../components/states.js';
import { forbidden, notFound } from '../pages/system.js';

const $ = id => document.getElementById(id);
const main = $('main');

const closeNav = initMobileNav(
  $('sidebar'),
  $('backdrop')
);

let firstRender = true;

function isApplication(path) {
  return (
    path.startsWith('/app') ||
    path.startsWith('/class') ||
    path.startsWith('/department') ||
    path.startsWith('/club') ||
    path.startsWith('/teaching') ||
    path.startsWith('/admin')
  );
}

function render() {
  const session = getSession();
  const { path, query } = parseHash();
  const match = matchRoute(routes, path);

  let route = match?.route;

  const access = route
    ? checkAccess(route, session)
    : 'ok';

  if (access === 'login') {
    location.replace(
      `#/login?next=${encodeURIComponent(path)}`
    );
    return;
  }

  if (access === 'home') {
    location.replace(`#${homeFor(session)}`);
    return;
  }

  const application = isApplication(path);
  const authenticated = Boolean(session);

  const publicPage =
    !application && route?.section === 'Public';

  const authPage =
    route?.section === 'Authentication';

  document.body.classList.toggle(
    'public-layout',
    publicPage
  );

  document.body.classList.toggle(
    'auth-layout',
    authPage
  );

  document.body.classList.toggle(
    'app-layout',
    application
  );

  closeModals();
  closeNav();

  $('navbar').hidden = false;
  $('sidebar').hidden = !application || !authenticated;
  $('backdrop').hidden = true;

  if (application && authenticated) {
    renderNavbar(
      $('navbar'),
      session,
      { onPreview: setPreviewRole }
    );

    renderSidebar(
      $('sidebar'),
      navRoutes(routes, session),
      route?.path
    );
  } else {
    $('sidebar').replaceChildren();

    renderNavbar(
      $('navbar'),
      session,
      { onPreview: setPreviewRole }
    );
  }

  $('banner').hidden = !session?.preview;

  let page = route?.page;

  if (!route) {
    route = {
      title: 'Page not found',
      section: 'Error'
    };

    page = notFound;

  } else if (access === 'forbidden') {
    route = {
      ...route,
      title: 'Access denied',
      heading: null
    };

    page = forbidden;
  }

  document.title = `${route.title} · COE25 HUB`;

  try {
    const content = page({
      session,
      query,
      params: match?.params || {},
      route
    });

    main.replaceChildren(
      fragment(
        el(
          html`<span class="pill">${route.section}</span>`
        ),
        el(
          html`<h1>${route.heading || route.title}</h1>`
        ),
        content
      )
    );

  } catch (error) {
    console.error('Page rendering failed:', error);

    main.replaceChildren(
      errorState(
        'This page could not be displayed.',
        render
      )
    );
  }

  main.classList.remove('enter');
  void main.offsetWidth;
  main.classList.add('enter');

  renderFooter(
    $('footer'),
    Boolean(config.apiBaseUrl)
  );

  scrollTo(0, 0);

  if (!firstRender) {
    main.focus({ preventScroll: true });
  }

  firstRender = false;
}

async function start() {
  main.replaceChildren(loadingState());

  try {
    const search = new URLSearchParams(
      location.search
    );

    if (
      !location.hash &&
      (search.has('code') || search.has('error'))
    ) {
      history.replaceState(
        null,
        '',
        `${location.pathname}${location.search}#/auth/callback`
      );
    }

    if (
      !location.hash &&
      search.get('flow') === 'recovery'
    ) {
      history.replaceState(
        null,
        '',
        `${location.pathname}${location.search}#/reset-password`
      );
    }

    // Connect Supabase before loading the session.
    if (
      config.supabaseUrl &&
      config.supabaseAnonKey
    ) {
      setAuthProvider(
        createSupabaseProvider(createClient)
      );
    }

    onSessionChange(render);

    addEventListener('hashchange', render);
    addEventListener('coe:refresh', render);

    addEventListener('coe:unauthorised', () => {
      if (getSession()) {
        expireSession();

        toast(
          'Your session has ended. Log in again.',
          'error'
        );
      }
    });

    addEventListener('offline', () => {
      toast('You are offline.', 'error');
    });

    addEventListener('online', () => {
      toast('Back online.', 'success');
    });

    $('skip')?.addEventListener('click', event => {
      event.preventDefault();
      main.focus();
    });

    await refreshSession();

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js')
        .catch(console.warn);
    }

  } catch (error) {
    console.error('COE25 startup failed:', error);

    main.replaceChildren(
      errorState(
        error.message || 'Application startup failed.',
        start
      )
    );
  }
}

start();
