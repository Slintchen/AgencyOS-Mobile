import { harmonyVersion } from '../compat';

// Only server-backed copies are disposable. In particular, both the legacy
// tactical Cache and the tactical IndexedDB can contain the only copy of a draft image.
const covers = 'agencyos-store-covers-v1';
const rulebooks = 'agencyos-rulebooks';

function summary(count: number, bytes: number) {
  const size = bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
  return `${count} 份，内容 ${size}`;
}

async function coverCache(clear: boolean): Promise<string> {
  if (clear) return await caches.delete(covers) ? '已清理' : '未找到缓存';
  if (!(await caches.has(covers))) return summary(0, 0);
  const cache = await caches.open(covers);
  const keys = await cache.keys();
  let bytes = 0;
  // Stored as PNG data URLs, not the decoded image. Measure one response at a time.
  for (const key of keys) {
    const response = await cache.match(key);
    if (!response || response.type === 'opaque') return `${keys.length} 份，大小未知`;
    bytes += (await response.blob()).size;
  }
  return summary(keys.length, bytes);
}

function openRulebooks(): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    // No version argument: never upgrade a cache from another client version.
    const request = indexedDB.open(rulebooks);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject();
    };
    request.onupgradeneeded = () => {
      // The database didn't exist. Roll back creation even on older WebViews
      // without indexedDB.databases().
      request.transaction!.abort();
      resolve(null);
    };
    request.onerror = (event) => {
      event.preventDefault();
      reject();
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
  });
}

async function bookCache(clear: boolean): Promise<string> {
  const db = await openRulebooks();
  if (!db) return clear ? '未找到缓存' : summary(0, 0);
  try {
    if (db.version !== 2) return '存储版本不匹配，已跳过';
    return await new Promise<string>((resolve, reject) => {
      const tx = db.transaction(['books', 'files'], clear ? 'readwrite' : 'readonly');
      const files = tx.objectStore('files');
      tx.onabort = () => reject();
      if (clear) {
        // Metadata and blobs must disappear in a single committed transaction.
        try {
          tx.objectStore('books').clear();
          files.clear();
        } catch {
          tx.abort();
          return;
        }
        tx.oncomplete = () => resolve('已清理');
        return;
      }
      // Count the actual blobs, not stale metadata. Reading Blob.size does not
      // materialize the contents of a 50 MiB rulebook in JS memory.
      let count = 0;
      let bytes = 0;
      const request = files.openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        const data = cursor.value?.data;
        if (!(data instanceof Blob)) {
          tx.abort();
          return;
        }
        count++;
        bytes += data.size;
        cursor.continue();
      };
      tx.oncomplete = () => resolve(summary(count, bytes));
    });
  } finally {
    db.close();
  }
}

async function report(clear: boolean): Promise<string> {
  const failure = clear ? '清理失败，请重试' : '无法统计';
  const [images, books] = await Promise.all([
    coverCache(clear).catch(() => failure),
    bookCache(clear).catch(() => failure),
  ]);
  return [
    `商店封面图片：${images}`,
    `规则书：${books}`,
    '仅限本机各账号的上述缓存，不含系统网页缓存。清理后需联网重新下载。登录、密码、授权、草稿、地图底图和导出文件不受影响。',
  ].join('\n');
}

export async function inspectCaches(): Promise<string> {
  return report(false);
}

export async function clearCaches(): Promise<string> {
  return report(true);
}

export async function diagnostics(): Promise<string> {
  // Allowlist only numeric version tokens and fixed labels. Never include raw
  // UA, URLs, request/error text, session data, or cache keys.
  const ua = navigator.userAgent;
  const harmony = document.documentElement.classList.contains('agency-harmony');
  const app = harmony ? harmonyVersion : /(?:^|\s)AgencyOSAndroid\/(\d{1,3}(?:\.\d{1,4}){1,2})(?=\s|$)/.exec(ua)?.[1];
  const chromium = /(?:^|\s)(?:Chrome|Chromium)\/(\d{1,4})(?=\.|\s|$)/.exec(ua)?.[1];
  const arkWeb = /(?:^|\s)ArkWeb\/(\d{1,4})(?=\.|\s|$)/.exec(ua)?.[1];
  const android = /(?:^|[\s(])Android (\d{1,2}(?:\.\d{1,3}){0,2})(?=[;\s)]|$)/.exec(ua)?.[1];
  const system = harmony ? 'HarmonyOS' : android ? `Android ${android}` : 'Android（版本未知）';
  const engine = harmony
    ? arkWeb ? `ArkWeb ${arkWeb}` : chromium ? `ArkWeb（Chrome 兼容标记 ${chromium}）` : 'ArkWeb（版本未知）'
    : chromium ? `Chromium ${chromium}` : '未知';
  const network = navigator.onLine === true ? '在线（未验证服务连通性）'
    : navigator.onLine === false ? '离线' : '未知';
  return [
    `AgencyOS 移动端版本：${app ?? '未知'}`,
    `系统：${system}`,
    `内核：${engine}`,
    `网络：${network}`,
  ].join('\n');
}
