// Offline: node mobile/compat/test.mjs (Node 22.18+). No server, browser or credentials.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import vm from 'node:vm';

const src = readFileSync(new URL('./index.ts', import.meta.url), 'utf8');
const origin = 'https://selected.example';
const protocol = {
  apiVersion: 'v1', contractVersion: '1.62.0', minimumClientContract: '1.0.0',
  capabilities: ['social.invitations-v1', 'tables.generic-v1'],
};
const json = data => Response.json({ data });
let server = () => json(protocol);
let update = () => json({ version: '0.10.0', url: 'https://untrusted.example' });
const requests = [];
const env = {
  location: new URL(origin), navigator: { userAgent: 'Android; wv Chrome/86.0.1' },
  document: { documentElement: { classList: { contains: () => false } } },
  AbortController, TextDecoder, setTimeout, clearTimeout,
  fetch: async (url, options) => {
    requests.push([url, options]);
    return url.endsWith('/protocol') ? server() : update();
  },
};
const check = vm.runInNewContext(stripTypeScriptTypes(src).replaceAll('export async', 'async') + '\ncheckClient', env);
assert.equal(requests.length, 0);
const first = await check();
assert.match(first, /^Android 0\.4\.0\n/);
assert.match(first, /WebView 86 过旧/);
assert.match(first, /新版本 0\.10\.0/);
assert.match(first, /服务端版本：API v1 · 契约 1\.62\.0/);
assert.match(first, /好友邀请：支持/);
assert.match(first, /注册邮箱验证：未声明/);
assert.doesNotMatch(first, /untrusted/);
assert.deepEqual(requests.map(([url]) => url), [origin + '/api/v1/protocol', origin + '/android-version.json']);
for (const [, options] of requests) {
  assert.equal(options.mode, 'same-origin');
  assert.equal(options.credentials, 'omit');
  assert.equal(options.redirect, 'error');
  assert.equal(options.referrerPolicy, 'no-referrer');
  assert.equal(options.headers, undefined);
}
server = () => json({ ...protocol, minimumClientContract: '1.63.0', contractVersion: '1.63.0' });
update = () => new Response(null, { status: 404 });
env.navigator.userAgent = 'Chrome/122.0';
const missing = await check();
assert.match(missing, /不兼容/);
assert.match(missing, /暂无版本信息/);
assert.doesNotMatch(missing, /过旧|最新版/);
server = () => { throw new Error('offline'); };
for (const [version, expected] of [['0.4.0', /一致/], ['0.3.1', /无需降级/], ['0.4.0\nhttps://untrusted.example', /暂无版本信息/]]) {
  update = () => json({ version });
  const status = await check();
  assert.match(status, /无法读取服务器协议/);
  assert.match(status, expected);
  assert.doesNotMatch(status, /untrusted/);
}
update = () => json({ version: '0.4.0', padding: 'x'.repeat(65536) });
assert.match(await check(), /暂无版本信息/);
const total = requests.length;
env.location = new URL('http://untrusted.example');
assert.match(await check(), /HTTPS/);
env.location = new URL(origin);
env.document.documentElement.classList.contains = name => name === 'agency-harmony';
assert.match(await check(), /仅适用于 Android/);
assert.equal(requests.length, total);
env.location = new URL(origin);
const startup = vm.runInNewContext('startupWarning', env);
server = () => json(protocol);
assert.match(await startup(), /未声明/);
server = () => json({ ...protocol, capabilities: [...protocol.capabilities, 'tables.chat-v1','auth.registration-email-v1'] });
assert.equal(await startup(), '');
assert.ok(requests.slice(total).every(([url]) => url.endsWith('/protocol')));
env.document.documentElement.classList.contains = () => false;
env.navigator.userAgent = 'HuaweiWebView/12.1.2.326 Chrome/92.0.4515.166 Mobile';
assert.match(await check(), /Chromium 92/);
env.navigator.userAgent = 'Chromium/87.0.4280.88';
assert.match(await check(), /Chromium 87/);
env.navigator.userAgent = 'HuaweiWebView/12.1.2.326';
assert.match(await check(), /无法识别/);
env.AbortController = undefined;
assert.match(await check(), /缺少必要功能/);
console.log('Android manual compatibility checks passed');
