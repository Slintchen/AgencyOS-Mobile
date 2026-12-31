import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { transform as directory } from "../mobile/directory/patch.mjs";
import { transform as generic } from "../mobile/generic/patch.mjs";
import { loadExtensions } from "../scripts/extensions.mjs";

const room = "src/platform/TableRoom.tsx";
const join = "src/platform/GenericJoinForm.tsx";
const marker = 'data-android-directory="join"';
const slot = "/* mobile:generic-tools */";
const legacy = `const { mobile, toggle } = useMobileRoom();
const focused = mobile && table.access.viewer && (tab === "chat" || tab === "rolls");
<div className={focused ? "m2-room m2-generic" : undefined}>
  <RoomBar></RoomBar><BoardDrawer board={hasBoard} />
</div>`;

function once(code, token) {
  assert.equal(code.split(token).length - 1, 1, `expected one ${token}`);
}

test("current forms use their own marker; no dependency on submit handler or adjacent forms", () => {
  const code = `<form name="other" onSubmit={other} /><form onSubmit={() => submit()} aria-label="seat" ${marker} method="post" />`;
  assert.equal(directory(join, code), code);
  assert.throws(() => directory(join, code + code), /one join form marker/);
  assert.throws(() => directory(join, `<div ${marker} />`), /one join form marker/);
});

test("the new tool slot does not match or edit Web logic and rejects double injection", () => {
  const source = `const roomExtensions = { ${slot} };\nconst focused = rearranged();`;
  const result = generic(room, source);
  once(result, "Tools: GenericTools");
  once(result, "const focused = rearranged();");
  assert.throws(() => generic(room, result), /already injected/);
  assert.throws(() => generic(room, source + slot), /expected one/);
  assert.throws(() => generic(room, source.replace(slot, "")), /missing/);
  assert.equal(generic(join, source), source);
});

test("pre-SOC inline and SOC extracted joins coexist with the legacy generic adapter", () => {
  const inline = legacy + '<form onSubmit={handleJoin} /><form onSubmit={other} />';
  const old = generic(room, directory(room, inline));
  once(old, marker);
  once(old, "<GenericTools ");
  once(old, "drawerTarget=");
  once(old, "<form onSubmit={other} />");
  assert.throws(() => generic(room, old), /already injected/);
  assert.throws(() => generic(room, legacy + "<BoardDrawer />"), /expected one/);
  const soc = legacy + "<GenericJoinForm /><form onSubmit={other} />";
  assert.equal(directory(room, soc), soc);
  once(generic(room, soc), "<GenericTools ");
  const extracted = "<form\n  onSubmit={submit} />";
  once(directory(join, extracted), marker);
  assert.throws(() => directory(join, extracted + extracted), /one join root/);
});

test("shared entry injects settings once and ignores external files", async () => {
  const extend = await loadExtensions();
  once(extend("src/main.tsx", ""), "@android/settings/index.ts");
  assert.equal(extend("../src/main.tsx", "unchanged"), "unchanged");
});

test("current checkout declares both extensions and the full patch chain consumes them", {
  skip: !process.env.AGENCYOS_ROOT && "set AGENCYOS_ROOT for the live Web source check",
}, async () => {
  const read = (file) => readFileSync(path.resolve(process.env.AGENCYOS_ROOT, "apps/web", file), "utf8");
  const extend = await loadExtensions();
  const form = read(join);
  once(form, marker);
  assert.equal(extend(join, form), form);
  const source = read(room);
  once(source, slot);
  const patched = extend(room, source);
  once(patched, "Tools: GenericTools");
  once(patched, "@android/generic/GenericTools");
  once(patched, "drawerTarget=");
  assert.ok(!patched.includes(slot));
  once(extend("src/main.tsx", read("src/main.tsx")), "@android/settings/index.ts");
});
