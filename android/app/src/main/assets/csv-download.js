// FitBro's web app clicks a detached <a download> and immediately revokes
// its object URL. Intercept only its same-origin CSV blob, before revocation.
// No session, cookie or credential values are accessed by this script.
(() => {
  if (window.top !== window || !window.fitbroCsvSave) return;
  const nativeClick = HTMLAnchorElement.prototype.click;
  const LIMIT = 8 * 1024 * 1024;
  HTMLAnchorElement.prototype.click = function (...args) {
    const name = this.download;
    const url = this.href;
    if (!name || !/\.csv$/i.test(name) || !url.startsWith('blob:')) {
      return nativeClick.apply(this, args);
    }
    try {
      if (new URL(url).origin !== location.origin) return;
      // fetch is initiated synchronously while the object URL is still valid.
      fetch(url).then(response => response.blob()).then(blob => {
        if (blob.size > LIMIT) {
          window.fitbroCsvSave.postMessage(JSON.stringify({error: 'CSV exceeds the 8 MB limit.'}));
          return;
        }
        if (!/^text\/csv(?:;|$)/i.test(blob.type)) throw new Error('Not CSV');
        const reader = new FileReader();
        reader.onload = () => {
          const data = String(reader.result).split(',')[1] || '';
          window.fitbroCsvSave.postMessage(JSON.stringify({name, data}));
        };
        reader.onerror = () => window.fitbroCsvSave.postMessage(JSON.stringify({error:'CSV could not be read.'}));
        reader.readAsDataURL(blob);
      }).catch(() => window.fitbroCsvSave.postMessage(JSON.stringify({error:'CSV could not be exported.'})));
    } catch (_) {
      window.fitbroCsvSave.postMessage(JSON.stringify({error:'CSV could not be exported.'}));
    }
  };
})();
