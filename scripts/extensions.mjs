// One ordered transform chain for both the TypeScript compiler host and Vite.
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const mobile = fileURLToPath(new URL("../mobile", import.meta.url));

export async function loadExtensions() {
  const directories = readdirSync(mobile, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  const imports = [];
  const patches = [];
  for (const dir of directories) {
    if (existsSync(path.join(mobile, dir, "index.ts"))) {
      imports.push(`import ${JSON.stringify(`@android/${dir}/index.ts`)};`);
    }
    const patch = path.join(mobile, dir, "patch.mjs");
    if (existsSync(patch)) {
      const { transform } = await import(pathToFileURL(patch));
      if (typeof transform !== "function") throw new TypeError(`${patch} must export transform`);
      patches.push({ patch, transform });
    }
  }
  return (file, source) => {
    if (!file.startsWith("src/")) return source;
    let code = source;
    for (const { patch, transform } of patches) {
      code = transform(file, code);
      if (typeof code !== "string") throw new TypeError(`${patch}: expected a string for ${file}`);
    }
    if (file === "src/main.tsx") code += `\n${imports.join("\n")}\n`;
    return code;
  };
}
