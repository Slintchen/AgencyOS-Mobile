// These routes otherwise render anonymous divs with the same children as unrelated pages.
const pages = new Map([
  ["src/platform/TableList.tsx", "tables"],
  ["src/platform/sheets/SheetList.tsx", "sheets"],
  ["src/platform/sheets/SheetPage.tsx", "sheet"],
]);

export function transform(id, code) {
  const page = pages.get(id);
  // SOC-01 shares a single extracted form between room and invitation previews.
  // Older checkouts still keep handleJoin directly in TableRoom.
  const extracted = id === "src/platform/GenericJoinForm.tsx";
  const room = id === "src/platform/TableRoom.tsx";
  if (room && /<GenericJoinForm\b/.test(code)) return code;
  if (!page && !room && !extracted) return code;

  const anchor = extracted ? /<form(?=\s+onSubmit=)/g
    : room ? /<form(?=\s+onSubmit=\{handleJoin\})/g : /<div(?=>\s*<div className="p-head">)/g;
  if (code.match(anchor)?.length !== 1) {
    throw new Error(`[android/directory] ${id}: expected one ${page ?? "join"} root`);
  }
  return code.replace(anchor, `$& data-android-directory="${page ?? "join"}"`);
}
