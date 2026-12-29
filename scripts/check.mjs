// Typecheck the same patched sources Vite sees, without writing to the Web tree.
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const mobile = path.join(root, 'mobile');
const platform = process.env.AGENCYOS_PLATFORM || 'android';
if (platform !== 'android' && platform !== 'harmony') {
  throw new Error('AGENCYOS_PLATFORM must be android or harmony');
}
const repo = platform === 'harmony' ? 'AgencyOS-HarmonyOS' : 'AgencyOS-Android';
const save = path.resolve(root, '..', repo, 'mobile/export/save.ts');
if (!process.env.AGENCYOS_ROOT) throw new Error('Set AGENCYOS_ROOT to the AgencyOS checkout');
const web = path.resolve(process.env.AGENCYOS_ROOT, 'apps/web');
const load = createRequire(path.join(web, 'package.json'));
const ts = load('typescript');
const { config } = ts.readConfigFile(path.join(web, 'tsconfig.json'), ts.sys.readFile);
const dirs = fs.readdirSync(mobile, {withFileTypes:true}).filter(e => e.isDirectory()).map(e => e.name).sort();
const patches = [];
for(const dir of dirs) if(fs.existsSync(path.join(mobile, dir, 'patch.mjs'))) patches.push((await import(`../mobile/${dir}/patch.mjs`)).transform);
const lib = path.dirname(path.dirname(path.dirname(load.resolve('typescript'))));
const configFile = ts.parseJsonConfigFileContent(config,ts.sys,web);
const options = {...configFile.options, paths:{...configFile.options.paths,
  '@android/export/save':[save], '@android/*':[mobile+'/*'], '@web/*':[web+'/src/*'],
  'react':[lib+'/@types/react/index.d.ts'], 'react/*':[lib+'/@types/react/*'], 'lucide-react':[lib+'/lucide-react'],
  'react-router-dom':[lib+'/react-router-dom']}};
const host = ts.createCompilerHost(options);
const read = host.readFile;
host.readFile = file => {
  const id = path.relative(web, file).replaceAll('\\','/');
  const code = read(file);
  if (!id.startsWith('src/') || !code) return code;
  return patches.reduce((text, transform) => transform(id,text),code);
};
// Do not bring the legacy shared copy of save.ts into the platform-specific check.
const sources = ts.sys.readDirectory(mobile, ['.tsx', '.ts'], ['export/save.ts']);
const program = ts.createProgram([...configFile.fileNames, ...sources, save],options,host);
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) { console.error(ts.formatDiagnostics(diagnostics, host)); process.exitCode = 1; }
else console.log(`Patched Web + ${platform} TypeScript passed`);
