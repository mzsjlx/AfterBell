// Only the APK loads this script. The native channel targets this top-level origin.
(() => {
  if (window !== window.top) return;
  const chunk = 48 * 1024;
  let port;
  let transfer;

  window.addEventListener('message', event => {
    if (event.data !== 'afterbell:files:v1' || event.ports.length !== 1) return;
    // WebView.postWebMessage has no sending frame. Never accept a port from an iframe.
    if (event.source !== null && !(event.source === window && event.origin === location.origin)) return;
    if (event.origin && event.origin !== 'null' && event.origin !== location.origin) return;
    if (port) port.close();
    transfer = null;
    port = event.ports[0];
    port.onmessage = async event => {
      if (event.target !== port) return;
      if (event.data === 'end') {
        transfer = null;
        return;
      }
      const current = transfer;
      if (event.data !== 'next' || !current || !current.blob) return;
      try {
        const part = current.blob.slice(current.offset, current.offset + chunk);
        const bytes = new Uint8Array(await part.arrayBuffer());
        if (current !== transfer) return;
        // Keep the argument list small on older WebView builds.
        let binary = '';
        for (let i = 0; i < bytes.length; i += 8192) {
          binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
        }
        current.offset += bytes.byteLength;
        port.postMessage(btoa(binary));
        if (current.offset === current.blob.size) current.blob = null;
      } catch {
        if (current === transfer) port.postMessage('abort');
      }
    };
  });

  document.addEventListener('click', async event => {
    const link = event.target instanceof Element && event.target.closest('a[download]');
    if (!port || !link || event.defaultPrevented || !link.href.startsWith('blob:' + location.origin + '/')) return;
    event.preventDefault();
    if (transfer) return;
    const current = { offset: 0 };
    transfer = current;
    try {
      // Consume the existing object URL synchronously before the app revokes it.
      // No second request to the materials API, and no URI or credentials cross the channel.
      const response = await fetch(link.href);
      if (!response.ok) throw new Error();
      const blob = await response.blob();
      if (transfer !== current) return;
      current.blob = blob;
      port.postMessage(JSON.stringify({ name: link.download, size: blob.size }));
    } catch {
      if (transfer === current) port.postMessage('abort');
    }
  }, true);

  window.addEventListener('pagehide', () => {
    if (port) port.close();
    port = null;
    transfer = null;
  });
})();
