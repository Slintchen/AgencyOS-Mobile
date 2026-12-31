// Validate both embedded Web clients. The native APK/HAP builds remain host-owned.
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const shared = fileURLToPath(new URL("../", import.meta.url));
if (!process.env.AGENCYOS_ROOT) throw new Error("Set AGENCYOS_ROOT to the AgencyOS checkout");
const upstream = path.resolve(process.env.AGENCYOS_ROOT);
const targets = [
  ["android", "AgencyOS-Android"],
  ["harmony", "AgencyOS-HarmonyOS"],
];

// Fail before replacing either Web output if a required checkout is missing.
for (const [, repo] of targets) {
  const adapter = path.resolve(shared, "..", repo, "mobile/export/save.ts");
  if (!statSync(adapter, { throwIfNoEntry: false })?.isFile()) {
    throw new Error(`Missing host adapter: ${adapter}`);
  }
}
const env = { ...process.env, AGENCYOS_ROOT: upstream };
delete env.AGENCYOS_BUNDLE_OUT;
execFileSync(process.execPath, ["--test", "tests/mobile-extensions.test.mjs"], {
  cwd: shared, env, stdio: "inherit",
});
for (const [platform, repo] of targets) {
  const host = path.resolve(shared, "..", repo);
  const hostEnv = { ...env, AGENCYOS_PLATFORM: platform, AGENCYOS_HOST_ROOT: host };
  for (const step of ["check", "bundle"]) {
    console.log(`[${platform}] ${step}`);
    execFileSync(process.execPath, [`scripts/${step}.mjs`], {
      cwd: shared, env: hostEnv, stdio: "inherit",
    });
  }
  const html = readFileSync(path.join(host, ".runtime/assets/web/index.html"), "utf8");
  const classes = html.match(/<html\b[^>]*?\sclass\s*=\s*(["'])(.*?)\1/i)?.[2].split(/\s+/);
  if (!classes?.includes("agency-android") || classes.includes("agency-harmony") !== (platform === "harmony")) {
    throw new Error(`[${platform}] unexpected packaged HTML classes: ${classes}`);
  }
  console.log(`[${platform}] embedded Web checks passed`);
}
