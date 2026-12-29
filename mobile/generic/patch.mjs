export function transform(id, code) {
  if (id !== "src/platform/TableRoom.tsx") return code;

  function replace(anchor, replacement) {
    if (code.split(anchor).length !== 2) {
      throw new Error(`[android/generic] ${id}: expected one occurrence of ${anchor}`);
    }
    code = code.replace(anchor, () => replacement);
  }

  const mode = "const { mobile, toggle } = useMobileRoom();";
  replace(mode, `${mode}
  const [toolDock, setToolDock] = useState<HTMLDivElement | null>(null);`);

  const focus = 'const focused = mobile && table.access.viewer && (tab === "chat" || tab === "rolls");';
  replace(focus, `const androidRoom = mobile && table.access.viewer && !!tab &&
    (tabs.chat || tabs.rolls) && document.documentElement.classList.contains("agency-android");
  const focused = androidRoom || (mobile && table.access.viewer && (tab === "chat" || tab === "rolls"));
  const toolPanel = androidRoom && tab !== "chat" && tab !== "rolls";`);

  const room = 'className={focused ? "m2-room m2-generic" : undefined}';
  replace(room, `${room} data-android-panel={toolPanel || undefined}`);
  replace("</RoomBar>", `</RoomBar>
              {androidRoom && (
                <nav className="ag-table-tools" aria-label="团桌快捷工具">
                  {toolPanel && (
                    <button type="button" className="ag-tools-back" onClick={() => setTab(tabs.chat ? "chat" : "rolls")}>
                      <ArrowLeft size={16} />{tabs.chat ? "聊天" : "骰子"}
                    </button>
                  )}
                  {tabs.sheets && (
                    <button type="button" aria-pressed={tab === "sheets"} onClick={() => setTab("sheets")}>
                      <FileSpreadsheet size={16} />角色卡
                    </button>
                  )}
                  <div ref={setToolDock} />
                  {tabs.rules && (
                    <button type="button" aria-pressed={tab === "rules"} onClick={() => setTab("rules")}>
                      <BookOpen size={16} />规则书
                    </button>
                  )}
                  {tabs.template && (
                    <button type="button" aria-pressed={tab === "template"} onClick={() => setTab("template")}>
                      <Puzzle size={16} />卡面样板
                    </button>
                  )}
                </nav>
              )}`);
  replace("<BoardDrawer", "<BoardDrawer drawerTarget={androidRoom ? toolDock : null}");
  return code;
}
