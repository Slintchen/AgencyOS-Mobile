import { useState, type ChangeEventHandler } from "react";
import { OccupationOptions } from "@web/coc7/shared";
import type { Catalog } from "@web/coc7/types";

const onAndroid = () => document.documentElement.classList.contains("agency-android");

// Keep every panel mounted: native validation, locked sheets and live previews still work.
export function SheetTabs() {
  if (!onAndroid()) return null;
  return (
    <nav className="coc-sheet-tabs" aria-label="调查员档案分区">
      {["属性", "身份", "技能", "资产", "装备", "背景"].map((label, index) => (
        <button
          key={label}
          type="button"
          onClick={(event) => {
            const panel = event.currentTarget.form?.querySelectorAll<HTMLElement>(
              ":scope > fieldset > section.abyss-panel",
            )[index];
            if (!panel) return;
            const title = panel.querySelector("h2");
            if (title) {
              title.tabIndex = -1;
              title.focus({ preventScroll: true });
            }
            panel.scrollIntoView({ block: "start" });
          }}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}

type PickerProps = {
  catalog: Catalog;
  value: string;
  disabled: boolean;
  onChange: ChangeEventHandler<HTMLSelectElement>;
};

export function OccupationPicker({ catalog, value, disabled, onChange }: PickerProps) {
  const [query, setQuery] = useState("");
  const searchable = onAndroid() && !disabled;
  const term = searchable ? query.trim().toLowerCase() : "";
  // Retain the actual selection even if the search would hide it. Searching never applies a template.
  let count = 0;
  const options = term ? catalog.occupations.filter((o) => {
    const matches = [o.name, o.book, o.skills].some((text) => text?.toLowerCase().includes(term));
    if (matches) count++;
    return matches || o.id === value;
  }) : catalog.occupations;
  const select = (
    <label>
      职业（计算技能点）
      <select value={value} disabled={disabled} onChange={onChange}>
        <OccupationOptions catalog={{ ...catalog, occupations: options }} />
      </select>
    </label>
  );
  if (!onAndroid()) return select;
  return (
    <div className="coc-occupation">
      {searchable && (
        <label>
          筛选职业
          <input
            type="search"
            placeholder="职业、技能或来源书籍"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.nativeEvent.isComposing) e.preventDefault();
            }}
          />
          <small role="status">
            {term && `匹配 ${count} 项，保留当前选项。`}
            更换职业会重置职业点和本职勾选，保留兴趣点。
          </small>
        </label>
      )}
      {select}
    </div>
  );
}
