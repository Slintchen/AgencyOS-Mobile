// Only Android's packaged copy receives the server selector; no JS-to-native bridge.
export function transform(id, code) {
  if (id !== 'src/mobile/MobilePage.tsx') return code;
  const anchor = '{document.fullscreenEnabled && (';
  if (code.split(anchor).length !== 2) throw new Error('Mobile header changed: check server selector');
  return code.replace(anchor, `<a className="android-server" href="/__android__/server" aria-label="切换服务器"><Boxes size={20}/></a>\n        ${anchor}`);
}
