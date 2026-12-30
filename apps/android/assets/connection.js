// Only remember the last address, never initiate a session on an unfamiliar network.
const field = document.getElementById('host');
const warning = document.getElementById('warning');
const usb = document.getElementById('usb');
try { field.value = localStorage.getItem('lastTrialHost') || ''; } catch { /* optional */ }

function connect(host) {
  if (typeof AbortSignal.any !== 'function' || typeof AbortSignal.timeout !== 'function') {
    warning.hidden = false;
    warning.textContent = '请更新 Android 系统 WebView 后再连接。';
    return;
  }
  location.assign('/start/' + host);
}
usb.onclick = () => connect('usb');
field.oninput = () => { warning.hidden = true; field.removeAttribute('aria-invalid'); };
document.querySelector('form').onsubmit = event => {
  event.preventDefault();
  const host = field.value.trim().replace(/^http:\/\//, '').replace(/(:5184)?\/?$/, '');
  if (!/^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
      || host.split('.').length !== 4
      || !host.split('.').every(p => /^(0|[1-9]\d{0,2})$/.test(p) && Number(p) < 256)) {
    field.setAttribute('aria-invalid', 'true');
    warning.textContent = '请填写电脑显示的局域网 IPv4 地址。';
    warning.hidden = false;
    field.focus();
    return;
  }
  try { localStorage.setItem('lastTrialHost', host); } catch { /* optional */ }
  connect(host);
};
