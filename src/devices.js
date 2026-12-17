/* Where each person is signed in, and "sign out of all other devices".
   Each browser keeps an id; the login keeps users/{uid}.devices = { id: { name, at, last } }. */
import { useEffect } from 'react';

const ID_KEY = 'dc_device_id';
export function deviceId() {
  try {
    let id = localStorage.getItem(ID_KEY);
    if (!id) { id = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); localStorage.setItem(ID_KEY, id); }
    return id;
  } catch { return 'nostore'; }
}
const atKey = (uid) => 'dc_signed_in_' + uid;
// when this browser signed in (kept per login)
export function signedInAt(uid) { try { return Number(localStorage.getItem(atKey(uid))) || 0; } catch { return 0; } }
export function markSignedIn(uid, at = Date.now()) { try { localStorage.setItem(atKey(uid), String(at)); } catch { /* ignore */ } }

export function deviceName() {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? 'Android phone' : /iPhone/i.test(ua) ? 'iPhone' : /iPad/i.test(ua) ? 'iPad' : /Windows/i.test(ua) ? 'Windows computer' : /Mac OS X|Macintosh/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux computer' : 'Device';
  const br = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : '';
  const app = matchMedia?.('(display-mode: standalone)').matches ? ' (installed app)' : '';
  return br ? `${br} on ${os}${app}` : os + app;
}

// Renders nothing: records this device on the login, and signs out if "sign out of all other devices" was used elsewhere
export function DeviceWatch({ user, save, logout }) {
  const id = deviceId();
  if (!signedInAt(user.id)) markSignedIn(user.id);
  const at = signedInAt(user.id);
  const mine = user.devices?.[id];
  useEffect(() => {
    if (user.signOutBefore && at < user.signOutBefore) { logout(); return; }
    // refresh "last used" at most once an hour, keep the 10 most recent devices
    if (mine && Date.now() - (mine.last || 0) < 3600000 && mine.name) return;
    const all = { ...(user.devices || {}), [id]: { name: deviceName(), at: mine?.at || at, last: Date.now() } };
    const keep = Object.fromEntries(Object.entries(all).sort((a, b) => (b[1].last || 0) - (a[1].last || 0)).slice(0, 10));
    save({ devices: keep }).catch(() => {});
  }, [user.id, user.signOutBefore]);
  return null;
}
