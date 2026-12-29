// CocShell also wraps rooms and character sheets. Mark only the lobby routes.
export function transform(id, code) {
  if (id !== "src/coc7/CocApp.tsx") return code;

  function replaceOnce(anchor, replacement) {
    if (code.split(anchor).length !== 2) {
      throw new Error(`[cocLobby] ${id}: expected one occurrence of ${anchor}`);
    }
    code = code.replace(anchor, replacement);
  }

  const location = "const location = useLocation();";
  replaceOnce(location, `${location}
  const androidLobby = /^\\/coc(?:\\/scenarios(?:\\/[^/]+)?)?\\/?$/i.test(location.pathname)
    && document.documentElement.classList.contains("agency-android");`);
  replaceOnce('<div className="abyss-app"', '<div className="abyss-app" data-coc-lobby={androidLobby || undefined}');
  const brand = "<span>直面深渊</span>";
  replaceOnce(brand, `${brand}
          {androidLobby && (
            <nav className="coc-lobby-links" aria-label="调查导航">
              <NavLink to="/coc/scenarios" onClick={() => setMenu(false)}>
                {user?.role === "gm" ? "剧本管理" : "招募启事"}
              </NavLink>
              <Link to="/mobile/modules"><ArrowLeft size={16} />回到手机版</Link>
            </nav>
          )}`);
  return code;
}
