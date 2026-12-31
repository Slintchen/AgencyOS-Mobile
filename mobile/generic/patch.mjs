const slot = "/* mobile:generic-tools */";
const tools = 'import { GenericTools } from "@android/generic/GenericTools";\n';

export function transform(id, code) {
  if (id !== "src/platform/TableRoom.tsx") return code;

  function replace(anchor, replacement) {
    if (code.split(anchor).length !== 2) {
      throw new Error(`[android/generic] ${id}: expected one occurrence of ${anchor}`);
    }
    code = code.replace(anchor, () => replacement);
  }

  if (code.includes("@android/generic/GenericTools") || code.includes("ag-table-tools")) {
    throw new Error(`[android/generic] ${id}: tools already injected`);
  }
  if (code.includes(slot)) {
    replace(slot, "Tools: GenericTools,");
    return tools + code;
  }

  // Only pre-slot M1–M3.5 / SOC-01 checkouts need source surgery. A partially
  // migrated room must not get a second dock or silently lose its tool panel.
  if (/\broomExtensions\b|\btoolDock\b|\bdrawerTarget\s*=|data-android-panel/.test(code)) {
    throw new Error(`[android/generic] ${id}: missing ${slot} in an extended room`);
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
              {androidRoom && tab && <GenericTools tab={tab} tabs={tabs} setTab={setTab} dock={setToolDock} />}`);
  replace("<BoardDrawer", "<BoardDrawer drawerTarget={androidRoom ? toolDock : null}");
  return tools + code;
}
