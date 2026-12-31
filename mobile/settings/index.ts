import './options.css';
import { startupWarning } from '../compat';

const prefix = 'agencyos.mobile.';
export const android = !document.documentElement.classList.contains('agency-harmony');
export function option(key: string, fallback = '0') {
  try { return localStorage.getItem(prefix + key) ?? fallback; }
  catch { return fallback; }
}

let native: MessagePort | undefined;
let last = '';
const root = document.documentElement;
function sync() {
  root.dataset.agencySaveData = option('saveData');
  root.dataset.agencyMotion = option('reduceMotion');
  if (!native) return;
  const room = document.body?.classList.contains('m2-active') && !document.hidden;
  const orientation = option('orientation', 'system');
  const font = option('font', '100');
  const state = [room && option('awake') === '1' ? 'awake' : 'release',
    room && (orientation === 'portrait' || orientation === 'landscape') ? orientation : 'system',
    'font:' + (font === '110' || font === '120' ? font : '100')];
  const current = state.join('/');
  if (last === current) return;
  last = current;
  for (const command of state) native.postMessage(command);
}

export function setOption(key: string, value: string) {
  localStorage.setItem(prefix + key, value);
  if (key === 'keepDrafts' && value === '0') window.dispatchEvent(new Event('agency:drafts-disabled'));
  sync();
}

if ((root.classList.contains('agency-android') || root.classList.contains('agency-harmony')) && window.top === window) {
  sync();
  void startupWarning().then(text => {
    if (!text) return;
    const warning = document.createElement('aside');
    warning.className = 'ao-warning';
    warning.setAttribute('role', 'status');
    const close = document.createElement('button');
    close.textContent = '知道了';
    close.onclick = () => warning.remove();
    warning.append(text, close);
    document.body.append(warning);
  });
  window.addEventListener('message', event => {
    if (event.source || event.ports.length !== 1 || event.data !== 'agency:preferences') return;
    native?.close();
    native = event.ports[0];
    last = '';
    sync();
  });
  window.addEventListener('agency:roll', event => {
    const detail = (event as CustomEvent).detail;
    if (option('haptics') === '1' && !document.hidden && (detail === 'success' || detail === 'failure'))
      native?.postMessage(detail);
  });
  new MutationObserver(sync).observe(document.body, {attributes: true, attributeFilter: ['class']});
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('agency:resume', sync);
}
