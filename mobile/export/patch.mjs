const exporters = new Set([
  'api.ts', 'coc7/ArchiveDownload.tsx', 'platform/character-packs/PackPicker.tsx',
  'platform/shelf/contribution.ts', 'platform/rulebooks/PdfViewer.tsx', 'platform/studio-lab/main.tsx',
  'platform/tokens/TokenCatalogPage.tsx', 'platform/studio-lab/document/ExportPanel.tsx',
  'platform/studio-lab/MapWorkspace.tsx', 'platform/troupe/SheetTemplateBuilder.tsx',
  'platform/tactical-map/artist/files.ts', 'platform/tactical-map/projectFile.ts',
  'platform/tactical-map/Workshop.tsx',
].map(file => 'src/' + file));
export function transform(id, code) {
  if (!exporters.has(id)) return code;
  const click = /\b(a|link)\.click\(\);/g;
  if (Array.from(code.matchAll(click)).length !== 1) throw Error(`Recheck export in ${id}`);
  return `import { saveToDevice } from '@android/export/save';\n` + code.replace(click, 'void saveToDevice($1);');
}
