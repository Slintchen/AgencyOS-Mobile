// Keep these aligned with the Android host and bundled Web protocol, respectively.
const clientVersion = '0.3.1';
const clientContract = '1.62.0';
const protocolPath = '/api/v1/protocol';
const updatePath = '/android-version.json';

function stable(value: unknown): value is string {
  return typeof value === 'string' && /^(?:0|[1-9]\d{0,8})(?:\.(?:0|[1-9]\d{0,8})){2}$/.test(value);
}

function compare(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  return left[0] - right[0] || left[1] - right[1] || left[2] - right[2];
}

function webViewStatus(): string {
  const major = /(?:^|\s)(?:Chrome|Chromium)\/(\d{1,4})(?=\.|\s|$)/.exec(navigator.userAgent)?.[1];
  // Vite 6's default modules target starts at Chrome 87. This is a warning, not a gate.
  if (typeof fetch !== 'function' || typeof AbortController !== 'function' || (major && Number(major) < 87)) {
    return `WebView${major ? ` ${major}` : ''} 过旧或缺少必要功能，请更新 Android System WebView 或 Chrome 后重试。`;
  }
  return major ? `WebView 内核：Chromium ${major}` : '无法识别 WebView 版本，请保持系统 WebView 为最新版。';
}

type Metadata = Record<string, unknown>;

// Never use the authenticated API client, follow redirects, or resolve a URL from metadata.
async function publicData(path: typeof protocolPath | typeof updatePath): Promise<Metadata | undefined> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(location.origin + path, {
      mode: 'same-origin', credentials: 'omit', redirect: 'error', cache: 'no-store',
      referrerPolicy: 'no-referrer', signal: controller.signal,
    });
    if (response.status === 404 || response.status === 204) return;
    if (!response.ok) throw new Error('Metadata unavailable');
    if (!/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type') ?? '')) return;
    const body = response.body?.getReader();
    if (!body) return;
    const decoder = new TextDecoder();
    let text = '';
    let remaining = 64 * 1024;
    while (true) {
      const { value, done } = await body.read();
      if (done) break;
      remaining -= value.byteLength;
      if (remaining < 0) {
        controller.abort();
        return;
      }
      text += decoder.decode(value, { stream: true });
    }
    const data: unknown = JSON.parse(text + decoder.decode())?.data;
    if (data && typeof data === 'object' && !Array.isArray(data)) return data as Metadata;
  } finally {
    clearTimeout(timer);
  }
}

async function serverStatus(warningsOnly = false): Promise<string> {
  try {
    const data = await publicData(protocolPath);
    if (!data) return '服务器未提供有效协议信息，请核对服务器地址。';
    const { apiVersion, contractVersion, minimumClientContract, capabilities } = data;
    if (apiVersion !== 'v1') return '服务器未声明支持 API v1，请核对服务器地址或版本。';
    if (!stable(contractVersion) || !stable(minimumClientContract)) return '服务器契约版本信息不完整，无法判断兼容性。';
    const lines = [`服务端版本：API v1 · 契约 ${contractVersion}（最低要求 ${minimumClientContract}）`];
    if (compare(minimumClientContract, clientContract) > 0 || !contractVersion.startsWith('1.')) {
      lines.push(`本机契约 ${clientContract} 与服务器不兼容，请更新客户端或切换服务器。`);
    }
    if (!Array.isArray(capabilities) || !capabilities.every(item => typeof item === 'string')) {
      lines.push('服务器能力信息不完整。');
    } else {
      const features = [
        ['tables.generic-v1', '通用桌'], ['tables.chat-v1', '团桌聊天'],
        ['social.invitations-v1', '好友邀请'], ['auth.registration-email-v1', '注册邮箱验证'],
      ];
      lines.push(features.map(([key, name]) => `${name}：${capabilities.includes(key) ? '支持' : '未声明'}`).join(' · '));
    }
    if (warningsOnly && lines.length === 2 && !lines[1].includes('未声明') && Array.isArray(capabilities)) return '';
    return lines.join('\n');
  } catch {
    return '无法读取服务器协议，请检查网络或服务器地址后重试。';
  }
}

async function updateStatus(): Promise<string> {
  try {
    const version = (await publicData(updatePath))?.version;
    if (!stable(version)) return '客户端更新：当前服务器暂无版本信息。';
    const difference = compare(version, clientVersion);
    if (difference > 0) return `当前服务器报告新版本 ${version}，请通过原安装渠道核实并手动更新。`;
    if (difference < 0) return `当前服务器公布的版本 ${version} 低于本机，无需降级。`;
    return '本机版本与当前服务器公布的版本一致。';
  } catch {
    return '客户端更新：检查失败，暂无版本信息，请稍后重试。';
  }
}

/** No update check or authenticated request at startup. */
export async function startupWarning() {
  return serverStatus(true);
}

/** Explicit Settings action only. Importing this module never sends a request. */
export async function checkClient(): Promise<string> {
  if (document.documentElement.classList.contains('agency-harmony')) return '此检查仅适用于 Android。';
  const local = `Android ${clientVersion}\n${webViewStatus()}`;
  if (location.protocol !== 'https:' && location.origin !== 'http://127.0.0.1:5378') {
    return `${local}\n请先选择 HTTPS 服务器。`;
  }
  const [server, update] = await Promise.all([serverStatus(), updateStatus()]);
  return [local, server, update].join('\n');
}
