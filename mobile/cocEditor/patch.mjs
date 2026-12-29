export function transform(id, code) {
  if (id !== "src/coc7/Characters.tsx") return code;
  const replace = (anchor, text) => {
    const parts = code.split(anchor);
    if (parts.length !== 2) {
      throw new Error(`[cocEditor] ${id}: expected one match for ${anchor}, got ${parts.length - 1}`);
    }
    code = parts.join(text);
  };
  const form = '<form onSubmit={save} className="abyss-character-form">';
  replace(form, `${form}<SheetTabs />`);
  replace('<td key={k}>{set.stats[k]}</td>', '<td key={k} data-stat={catalog.statNames[k]}>{set.stats[k]}</td>');
  // Reuse the original onChange verbatim, including its template and specialty locks.
  const start = /<label>\s*职业（计算技能点）\s*<select(?=\s+value=\{profile\.occupationId\})/;
  const end = />\s*<OccupationOptions catalog=\{catalog\} \/>\s*<\/select>\s*<\/label>/;
  for (const [pattern, text] of [[start, '<OccupationPicker catalog={catalog}'], [end, '/>']]) {
    const anchor = code.match(pattern)?.[0];
    if (!anchor) throw new Error(`[cocEditor] ${id}: missing occupation selector ${pattern}`);
    replace(anchor, text);
  }
  return 'import { SheetTabs, OccupationPicker } from "@android/cocEditor/SheetTools";\n' + code;
}
