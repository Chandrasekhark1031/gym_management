// App-only behavior: injected by the Android WebView at the trusted FitBro origin.
// The normal website is not modified. Login, registration and dashboards remain
// website-owned, including their existing session handling.
(function () {
  if (window.top !== window ||
      window.location.origin !== 'https://fitbro-gym-management-new.chandraaa-6049.chatgpt.site') return;
  if (window.__fitbroAndroidAppChromeInstalled) return;
  window.__fitbroAndroidAppChromeInstalled = true;

  const styleId = 'fitbro-android-app-only-style';
  const logoData = '__FITBRO_ANDROID_LOGO_BASE64__';
  const brandCss = [
    '.fitbro-landing { display: none !important; }',
    '.fitbro-public .public-header .public-nav-actions,',
    '.fitbro-public .public-header .public-nav-links,',
    '.fitbro-public .public-header .public-mobile-navigation,',
    '.fitbro-public .public-header .public-login-options,',
    '.fitbro-public .fitbro-auth a[href="/"] { display: none !important; }',
    '.fitbro-public .public-header .public-brand { pointer-events: none !important; cursor: default !important; }'
  ];
  if (/^iVBOR[A-Za-z0-9+/=]+$/.test(logoData)) {
    // Only FitBro's product marks; never the gym club icon, avatar or menu icons.
    const marks = '.fitbro-public .public-header .public-brand > span, .gym-brand .gym-brand-mark';
    brandCss.push(marks + ' { background: #fff url("data:image/png;base64,' + logoData + '") center / contain no-repeat !important; overflow: hidden; }');
    brandCss.push('.fitbro-public .public-header .public-brand > span > svg, .gym-brand .gym-brand-mark > svg { visibility: hidden !important; }');
  }
  brandCss.push('@media(max-width:767px){ .fitbro-public .public-header { display: none !important; } .fitbro-public .fitbro-auth { min-height:100dvh !important; } }');
  const css = brandCss.join('\n');

  function installStyles() {
    const parent = document.head || document.documentElement;
    if (!parent || document.getElementById(styleId)) return;
    const style = document.createElement('style');
    style.id = styleId;
    style.textContent = css;
    parent.appendChild(style);
  }

  function redirectLanding() {
    // All root URLs (including marketing hashes and the startup fragment) go
    // to the login route. React Router restores an active user's dashboard.
    // Preserve the history state and notify the running SPA if initialized.
    if (window.location.pathname !== '/') return;
    window.history.replaceState(window.history.state, '', '/login');
    window.dispatchEvent(new PopStateEvent('popstate', { state: window.history.state }));
  }

  function updateAppMode() {
    installStyles();
    redirectLanding();
    // Keep the FitBro branding visible, but don't offer a link to the landing.
    const brand = document.querySelector('.fitbro-public .public-header .public-brand');
    if (brand) {
      if (brand.getAttribute('tabindex') !== '-1') brand.setAttribute('tabindex', '-1');
      if (brand.getAttribute('aria-label') !== 'FitBro') brand.setAttribute('aria-label', 'FitBro');
    }
  }

  // Initial load (before React starts) plus later React SPA navigation, including
  // sign-out and Android back/forward. CSS hides a landing component even when
  // it is briefly rendered before the DOM observer reacts.
  updateAppMode();
  new MutationObserver(updateAppMode).observe(document, { childList: true, subtree: true });
  window.addEventListener('popstate', updateAppMode);
  window.addEventListener('hashchange', updateAppMode);
  document.addEventListener('DOMContentLoaded', updateAppMode, { once: true });
  document.addEventListener('click', function (event) {
    const target = event.target && event.target.closest && event.target.closest('.fitbro-public .public-header .public-brand');
    if (target) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
})();
