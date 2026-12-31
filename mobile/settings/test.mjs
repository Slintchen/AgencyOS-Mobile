// Offline, no device or Web build required: node --test mobile/settings/test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import test from 'node:test';
import vm from 'node:vm';

function source(path) {
  return stripTypeScriptTypes(readFileSync(new URL(path, import.meta.url), 'utf8'))
    .replace(/^import .*;$/gm, '').replace(/^export /gm, '');
}
const settings = source('./index.ts');
const maintenance = source('../maintenance/maintenance.ts');

function page(harmony, frame = false) {
  const window = new EventTarget();
  window.top = frame ? {} : window;
  const document = new EventTarget();
  const classes = new Set(['agency-android']);
  if (harmony) classes.add('agency-harmony');
  document.documentElement = { classList: { contains: name => classes.has(name) }, dataset: {} };
  document.body = { classList: { contains: name => name === 'm2-active' && document.inRoom } };
  const store = new Map();
  const localStorage = { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) };
  const navigator = { userAgent: '', onLine: true };
  const api = vm.runInNewContext(`${settings}\n${maintenance}\n({setOption, diagnostics})`, {
    window, document, navigator, localStorage, harmonyVersion: '9.8.7', startupWarning: async () => '',
    MutationObserver: class {
      constructor(sync) { this.sync = sync; }
      observe() { document.addEventListener('class-change', this.sync); }
    },
  });
  const attach = (port, source = null, data = 'agency:preferences') =>
    window.dispatchEvent(Object.assign(new Event('message'), { data, ports: [port], source }));
  const roll = detail => window.dispatchEvent(new CustomEvent('agency:roll', { detail }));
  return { ...api, attach, roll, document, navigator };
}

for (const harmony of [false, true]) {
  test(`${harmony ? 'HarmonyOS' : 'Android'}: top-frame preferences, foreground and replacement port`, () => {
    const { attach, document, setOption, roll } = page(harmony);
    const messages = [];
    const port = { postMessage: cmd => messages.push(cmd), close: () => messages.push('closed') };
    page(harmony, true).attach(port);
    attach(port, {});
    attach(port, null, 'other');
    assert.deepEqual(messages, []);
    setOption('awake', '1');
    setOption('orientation', 'landscape');
    setOption('font', '110');
    attach(port);
    assert.deepEqual(messages.splice(0), ['release', 'system', 'font:110']);
    document.inRoom = true;
    document.dispatchEvent(new Event('class-change'));
    roll('success');
    setOption('haptics', '1');
    roll('invalid');
    roll('success');
    roll('failure');
    assert.deepEqual(messages.splice(0), ['awake', 'landscape', 'font:110', 'success', 'failure']);
    document.hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    roll('failure');
    assert.deepEqual(messages.splice(0), ['release', 'system', 'font:110']);
    document.hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    const next = [];
    attach({ postMessage: cmd => next.push(cmd) });
    assert.deepEqual(messages, ['awake', 'landscape', 'font:110', 'closed']);
    assert.deepEqual(next.splice(0), ['awake', 'landscape', 'font:110']);
    setOption('orientation', 'success');
    setOption('font', 'invalid');
    assert.deepEqual(next.splice(0), ['awake', 'system', 'font:110', 'awake', 'system', 'font:100']);
    document.inRoom = false;
    document.dispatchEvent(new Event('class-change'));
    assert.deepEqual(next, ['release', 'system', 'font:100']);
  });
}

test('diagnostics respect the host marker and omit private UA fields and compatibility versions', async () => {
  const ua = '(Android 14; private) Chrome/120.2.3.4 ArkWeb/132.5.6 AgencyOSAndroid/1.2.3 https://private.example';
  const harmony = page(true);
  harmony.navigator.userAgent = ua;
  const report = await harmony.diagnostics();
  assert.match(report, /版本：9\.8\.7\n系统：HarmonyOS\n内核：ArkWeb 132\n/);
  assert.doesNotMatch(report, /private|Android|Chrome|132\.5/);
  harmony.navigator.userAgent = 'Chrome/120.1';
  assert.match(await harmony.diagnostics(), /ArkWeb（Chrome 兼容标记 120）/);
  harmony.navigator.userAgent = '';
  assert.match(await harmony.diagnostics(), /ArkWeb（版本未知）/);
  const android = page(false);
  android.navigator.userAgent = ua;
  const legacy = await android.diagnostics();
  assert.match(legacy, /版本：1\.2\.3\n系统：Android 14\n内核：Chromium 120\n/);
  assert.doesNotMatch(legacy, /private|HarmonyOS|ArkWeb/);
});
