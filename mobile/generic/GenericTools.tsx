import { ArrowLeft, BookOpen, FileSpreadsheet, Puzzle } from "lucide-react";

type RoomTab = "chat" | "rolls" | "sheets" | "template" | "rules";

export function GenericTools({
  tab,
  tabs,
  setTab,
  dock,
}: {
  tab: RoomTab;
  tabs: Record<RoomTab, boolean>;
  setTab: (tab: RoomTab) => void;
  dock: (node: HTMLDivElement | null) => void;
}) {
  return (
    <nav className="ag-table-tools" aria-label="团桌快捷工具">
      {tab !== "chat" && tab !== "rolls" && (
        <button
          type="button"
          className="ag-tools-back"
          onClick={() => setTab(tabs.chat ? "chat" : "rolls")}
        >
          <ArrowLeft size={16} />
          {tabs.chat ? "聊天" : "骰子"}
        </button>
      )}
      {tabs.sheets && (
        <button type="button" aria-pressed={tab === "sheets"} onClick={() => setTab("sheets")}>
          <FileSpreadsheet size={16} />角色卡
        </button>
      )}
      <div ref={dock} />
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
  );
}
