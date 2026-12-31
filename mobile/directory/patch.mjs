// These routes otherwise render anonymous divs with the same children as unrelated pages.
const pages = new Map([
  ["src/platform/TableList.tsx", "tables"],
  ["src/platform/sheets/SheetList.tsx", "sheets"],
  ["src/platform/sheets/SheetPage.tsx", "sheet"],
]);

export function transform(id, code) {
  const page = pages.get(id);
  const extracted = id === "src/platform/GenericJoinForm.tsx";
  const room = id === "src/platform/TableRoom.tsx";
  if (!page && !room && !extracted) return code;

  // Both invitation and regular joins use one upstream marker. Never tag an
  // unrelated form in TableRoom just because it has an onSubmit handler.
  if (room && /<GenericJoinForm\b/.test(code)) return code;
  if (!page && code.includes("data-android-directory")) {
    // A JSX callback before the marker can contain an arrow, not a closing tag.
    if (
      code.match(/\bdata-android-directory\b/g)?.length !== 1 ||
      !/<form\b[^>]*\bdata-android-directory\s*=\s*(["'])join\1/.test(code.replaceAll("=>", ""))
    ) {
      throw new Error(`[android/directory] ${id}: expected one join form marker`);
    }
    return code;
  }

  // Legacy: the initial SOC-01 form, or the pre-SOC inline handleJoin form.
  const anchor = extracted ? /<form(?=\s+onSubmit=)/g
    : room ? /<form(?=\s+onSubmit=\{handleJoin\})/g : /<div(?=>\s*<div className="p-head">)/g;
  if (code.match(anchor)?.length !== 1) {
    throw new Error(`[android/directory] ${id}: expected one ${page ?? "join"} root`);
  }
  return code.replace(anchor, `$& data-android-directory="${page ?? "join"}"`);
}
