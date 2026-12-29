const target = "src/platform/PlatformShell.tsx";

export function transform(id, code) {
  if (id !== target) return code;
  function insertAfter(anchor, addition) {
    const start = code.indexOf(anchor);
    if (start < 0 || start !== code.lastIndexOf(anchor)) {
      throw new Error(`[android/workspace] ${target}: expected one ${anchor}`);
    }
    const end = start + anchor.length;
    code = code.slice(0, end) + addition + code.slice(end);
  }

  insertAfter('data-on-hall={onHall || undefined}', ' data-android-workspace=""');
  insertAfter('<div className="platform-topbar-right">', `
            <Link to="/mobile" className="workspace-mobile-home" replace>
              <Smartphone size={17} aria-hidden="true" /> 返回手机首页
            </Link>`);
  return code;
}
