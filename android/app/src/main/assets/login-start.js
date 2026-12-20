// FitBro's host serves the SPA from / and redirects direct /login requests.
// A fragment is not sent to the hosting server. Rewrite only the marked startup
// document before React Router initializes; on older WebViews, notify the router
// if it has already initialized. Existing session restore remains website-owned.
(function () {
  if (window.top !== window ||
      window.location.origin !== 'https://fitbro-gym-management.chandra2001ks.chatgpt.site' ||
      window.location.pathname !== '/' ||
      window.location.hash !== '#fitbro-app-login') return;
  window.history.replaceState(window.history.state, '', '/login');
  window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
})();
