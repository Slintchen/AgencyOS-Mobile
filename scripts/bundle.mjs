// Run with Node 22.18+ (native TypeScript loading) and the Web workspace's installed dependencies.
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { loadExtensions, mobile } from "./extensions.mjs";

const shared = path.resolve(fileURLToPath(new URL("../", import.meta.url)));
const android = path.resolve(shared, "../AgencyOS-Android");
const harmony = path.resolve(shared, "../AgencyOS-HarmonyOS");
const platform = process.env.AGENCYOS_PLATFORM || "android";
if (platform !== "android" && platform !== "harmony") {
  throw new Error("AGENCYOS_PLATFORM must be android or harmony");
}
const save = path.join(platform === "harmony" ? harmony : android, "mobile/export/save.ts");
const classes = platform === "harmony" ? "agency-android agency-harmony" : "agency-android";

// Vite empties outDir. Only accept the fixed Web destination in one of the three repos.
const requested = path.resolve(shared, process.env.AGENCYOS_HOST_ROOT || ".");
const host = [shared, android, harmony].find((root) => path.relative(root, requested) === "");
if (!host) throw new Error("AGENCYOS_HOST_ROOT must be AgencyOS-Mobile or its Android or HarmonyOS sibling");
const runtime = path.join(host, ".runtime");
const outDir = path.join(runtime, "assets", "web");
if (process.env.AGENCYOS_BUNDLE_OUT && path.relative(outDir, path.resolve(host, process.env.AGENCYOS_BUNDLE_OUT))) {
  throw new Error("AGENCYOS_BUNDLE_OUT must be .runtime/assets/web under AGENCYOS_HOST_ROOT");
}
for (const parent of [host, runtime, path.dirname(outDir), outDir]) {
  if (lstatSync(parent, { throwIfNoEntry: false })?.isSymbolicLink()) {
    throw new Error(`Refusing to empty a linked output path: ${parent}`);
  }
}

if (!process.env.AGENCYOS_ROOT) throw new Error("Set AGENCYOS_ROOT to the AgencyOS checkout");
const web = path.resolve(process.env.AGENCYOS_ROOT, "apps/web");
const requireWeb = createRequire(path.join(web, "package.json"));
const { build, mergeConfig, normalizePath } = await import(
  pathToFileURL(requireWeb.resolve("vite"))
);
// Loading the config natively avoids Vite's temporary config bundle in the read-only checkout.
const { default: configure } = await import(pathToFileURL(path.join(web, "vite.config.ts")));
const upstream = await configure({ command: "build", mode: "production" });
const extend = await loadExtensions();

const publicAssets = [
  /^(?:agencyos-\d+\.png|favicon\.svg|manifest\.webmanifest|module\.json)$/,
  /^downloads\/[^/]+\.zip$/,
  /^licenses\/[^/]+\.txt$/,
  /^fonts\/.+\.(?:ttf|woff2?|txt|md)$/,
  /^module-cards\/.+\.(?:webp|svg|png)$/,
];

const mobilePlugin = {
  name: `agencyos-${platform}`,
  enforce: "pre",
  transform(source, id) {
    if (id.includes("\0") || id.includes("?")) return;
    const file = normalizePath(path.relative(web, id));
    const code = extend(file, source);
    if (code !== source) return { code, map: null };
  },
  transformIndexHtml(html) {
    return html.replace(/<html\b[^>]*>/i, (tag) => {
      const attr = /(\sclass\s*=\s*)(["'])(.*?)\2/i;
      if (!attr.test(tag)) return tag.replace(/>$/, ` class="${classes}">`);
      return tag.replace(
        attr,
        (_, key, quote, value) => `${key}${quote}${value} ${classes}${quote}`,
      );
    });
  },
  generateBundle() {
    // Keep the public URL layout, but never recursively copy a checkout or hidden/local files.
    const publicDir = path.join(web, "public");
    for (const entry of readdirSync(publicDir, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const file = path.join(entry.parentPath, entry.name);
      const fileName = normalizePath(path.relative(publicDir, file));
      if (fileName.split("/").some((part) => part.startsWith("."))) continue;
      if (!publicAssets.some((pattern) => pattern.test(fileName))) continue;
      this.emitFile({ type: "asset", fileName, source: readFileSync(file) });
    }
  },
};

// Pass the pre-plugin first: plugin-react also uses enforce: 'pre'.
const config = mergeConfig({ plugins: [mobilePlugin] }, upstream);
await build(
  mergeConfig(config, {
    root: web,
    configFile: false,
    envFile: false,
    cacheDir: path.join(runtime, "vite"),
    resolve: {
      alias: [
        { find: /^@android\/export\/save$/, replacement: normalizePath(save) },
        { find: "@android", replacement: normalizePath(mobile) },
        { find: "@web", replacement: normalizePath(path.join(web, "src")) },
      ],
      dedupe: [...Object.keys(requireWeb("./package.json").dependencies), "react-router"],
    },
    build: { outDir, emptyOutDir: true, copyPublicDir: false, sourcemap: false },
  }),
);
