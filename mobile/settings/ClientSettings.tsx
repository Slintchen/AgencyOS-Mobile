import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Settings, X } from 'lucide-react';
import { checkClient } from '../compat';
import { saveToDevice } from '@android/export/save';
import { inspectCaches, clearCaches, diagnostics } from '../maintenance/maintenance';
import { android, option, setOption } from './index';

function Options({ close }: {close: () => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [{ message, diagnostic }, setResult] = useState({ message: '', diagnostic: false });
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [, refresh] = useState(0);
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  function change(key: string, value: string) {
    try {
      setOption(key, value);
      refresh(n => n + 1);
    } catch { setResult({ message: '此设备无法保存偏好，请检查可用空间。', diagnostic: false }); }
  }
  function toggle(key: string, label: string, extra?: string) {
    return <label><span>{label}{extra && <small>{extra}</small>}</span>
      <input type="checkbox" checked={option(key) === '1'} onChange={e => change(key, e.target.checked ? '1' : '0')} />
    </label>;
  }
  async function run(action: () => Promise<string>) {
    if (busy) return;
    setBusy(true);
    setConfirm(false);
    setResult({ message: '正在检查…', diagnostic: false });
    try { setResult({ message: await action(), diagnostic: action === diagnostics }); }
    catch { setResult({ message: '操作未完成，请稍后重试。', diagnostic: false }); }
    finally { setBusy(false); }
  }
  return <dialog ref={dialog} className="android-options" aria-label="客户端设置" onCancel={close}>
    <header><h2>客户端设置</h2><button type="button" aria-label="关闭" onClick={close}><X size={20}/></button></header>
    <div className="ao-scroll">
      <p>{android ? 'Android' : 'HarmonyOS'} · 偏好仅用于本机当前站点，修改后立即生效。</p>
      <h3>阅读与跑团</h3>
      <label>文字大小<select value={option('font','100')} onChange={e => change('font',e.target.value)}>
        <option value="100">标准</option><option value="110">大 · 110%</option><option value="120">更大 · 120%</option>
      </select></label>
      <label>手机团桌方向<select value={option('orientation','system')} onChange={e => change('orientation',e.target.value)}>
        <option value="system">跟随系统</option><option value="portrait">竖屏</option><option value="landscape">横屏</option>
      </select></label>
      {toggle('awake','团桌内常亮','仅手机团桌前台有效，会增加耗电。')}
      {toggle('haptics','掷骰触感','遵循系统触感设置。')}
      {toggle('reduceMotion','减少动效')}
      {toggle('saveData','节省流量','商店只显示已缓存的封面。')}
      {toggle('keepDrafts','保留公开聊天草稿','本机保留 24 小时，关闭或退出登录时清除。请勿输入敏感信息。')}
      <h3>存储与支持</h3>
      <div className="ao-grid" aria-busy={busy}>
        <button type="button" disabled={busy} onClick={() => void run(inspectCaches)}>查看缓存</button>
        <button type="button" disabled={busy} onClick={() => setConfirm(!confirm)}>{confirm?'取消清理':'清理缓存'}</button>
        <button type="button" disabled={busy} onClick={() => void run(checkClient)}>检查版本</button>
        <button type="button" disabled={busy} onClick={() => void run(diagnostics)}>生成诊断</button>
      </div>
      {confirm && <div className="ao-confirm"><p>将清除本站可重新下载的封面与规则书缓存。不会删除账号、角色或草稿。</p>
        <button type="button" onClick={() => void run(clearCaches)}>确认清理</button></div>}
      <output aria-live="polite">{message}</output>
      {diagnostic && <button type="button" onClick={async () => {
        const file = document.createElement('a');
        file.download = 'AgencyOS-diagnostics.txt';
        file.href = URL.createObjectURL(new Blob([message], {type:'text/plain;charset=utf-8'}));
        try { await saveToDevice(file); } finally { URL.revokeObjectURL(file.href); }
      }}>保存诊断文本</button>}
      {message && !busy && <button type="button" onClick={async e => {
        const btn = e.currentTarget;
        try { await navigator.clipboard.writeText(message); btn.textContent = '已复制'; }
        catch { btn.textContent = '请长按上方文字复制'; }
      }} key={message}>复制结果</button>}
    </div>
  </dialog>;
}

export default function ClientSettings() {
  const [open,setOpen] = useState(false);
  return <><button className="mob-link" type="button" onClick={() => setOpen(true)}>
    <Settings/>客户端设置<ChevronRight/>
  </button>{open && <Options close={() => setOpen(false)} />}</>;
}
