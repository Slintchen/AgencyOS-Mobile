// Run with Node and AGENCYOS_ROOT pointing at a built AgencyOS checkout. No Web server or
// device driver. Local MongoDB and Python 3 (override with PYTHON) must already be available.
// Wait for .runtime/fixture/ready.json; create .runtime/fixture/stop to finish early.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { link, mkdir, mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { isAbsolute, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = process.env.AGENCYOS_ROOT;
assert(root && isAbsolute(root), "Set AGENCYOS_ROOT to an absolute AgencyOS checkout path");
const entry = pathToFileURL(join(root, "apps/server/dist/app.js"));
const { MongoClient } = createRequire(entry)("mongodb");
const host = "127.0.0.1";
const port = 5378;
const origin = `http://${host}:${port}`;
const mongoUri = process.env.TEST_MONGODB_URI ?? "mongodb://127.0.0.1:27017";
if (!/^mongodb:\/\/127\.0\.0\.1:\d{1,5}\/?$/.test(mongoUri)) {
  throw new Error("Expected a loopback-only TEST_MONGODB_URI with a port and no database");
}
const dbName = `android_fixture_${randomUUID().replaceAll("-", "")}`;
const dir = fileURLToPath(new URL("../.runtime/fixture/", import.meta.url));
const ready = join(dir, "ready.json");
const stop = join(dir, "stop");

function loadStory() {
  const source = join(root, "scripts/handbook/story.py");
  // Execute just the shared Python data factory, without importing browser automation or
  // creating __pycache__ in the checkout. JSON's ASCII escaping works on Windows too.
  const code = 'import json,runpy,sys; print(json.dumps(runpy.run_path(sys.argv[1])["project"]()))';
  const story = JSON.parse(execFileSync(process.env.PYTHON || "python", ["-I", "-B", "-c", code, source], {
    encoding: "utf8", timeout: 15000,
  }));
  assert.equal(story.chapters.length, 3);
  return story;
}

async function register(app, displayName) {
  // Lowercase ASCII (including the password) makes these usable with direct device text input.
  const login = {
    email: `${randomBytes(8).toString("hex")}@studio.test`,
    password: randomBytes(12).toString("hex"),
  };
  let token;
  async function api(path, payload) {
    const method = payload === undefined ? "GET" : "POST";
    const response = await app.inject({
      method, url: `/api/v1${path}`, payload,
      headers: { origin, ...(token && { authorization: `Bearer ${token}` }) },
    });
    // Never log response bodies, auth headers, or request payloads, even on setup errors.
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw new Error(`${method} ${path}: HTTP ${response.statusCode}`);
    }
    return response.json().data;
  }
  const session = await api("/auth/register", { ...login, displayName });
  token = session.token;
  return { id: session.user.id, login, api };
}

async function seed(app, story) {
  const kp = await register(app, "雾港守密人");
  const peer = await register(app, "阿岚");
  const other = await register(app, "伊莎贝拉");
  const draft = await kp.api("/scenario-studio", { module: "coc7", ...story });
  const release = await kp.api(`/scenario-studio/${draft.id}/releases`, { revision: 1 });
  const table = await kp.api("/coc7/scenarios", {
    title: "雾港 · 逆潮值夜簿", capacity: 2, scenarioReleaseId: release.id, operationId: randomUUID(),
  });
  const room = `/coc7/scenarios/${table.id}`;
  const tactical = `/tables/${table.id}/tactical`;
  const players = [peer, other];
  for (const [index, player] of players.entries()) {
    const batch = await player.api("/coc7/generation-batches", {});
    const card = await player.api("/coc7/characters", {
      batchId: batch.id, choice: 0, method: "random",
      profile: { name: ["阿岚", "伊莎贝拉"][index], age: 25, occupationId: "occ-2" },
    });
    await player.api(`${room}/join`, { characterId: card.id });
    await kp.api(`${room}/reviews/${player.id}`, {
      characterId: card.id, cardVersion: card.version, decision: "approved",
    });
    player.pawn = `investigator:${card.id}`;
  }

  let board = await kp.api(tactical);
  async function act(action) {
    board = await kp.api(tactical, { version: board.version, action });
  }
  await act({ op: "settings", settings: { ...board.settings, enabled: true, turn: "shared" } });
  const layer = () => Array(8 * 6).fill(0);
  await act({ op: "publish", scenes: [{
    id: "pier", name: "雾港码头", width: 8, height: 6,
    ground: layer(), objects: layer(), rugs: layer(), props: layer(), blocked: layer(),
  }] });
  for (const [i, player] of players.entries()) {
    await act({ op: "deploy", scene: "pier", id: player.pawn, x: 3 + i, y: 2 });
  }
  await kp.api(`${room}/start`, {});
  // Starting the scenario alone leaves both shared-turn pawns locked at round zero.
  board = await kp.api(tactical);
  await act({ op: "round" });
  const messages = [
    [kp, "夜雾笼住了码头。铁窗外，一只纸船正逆水而行。"],
    [peer, "我把湿信凑近灯光，看看蜡封。"],
    [other, "我靠近铁窗，留意纸船从哪里来。"],
    [kp, "纸船停在窗下。远处传来一声短哨。"],
  ];
  for (const [actor, content] of messages) await actor.api(`${room}/messages`, { content });
  for (const player of players) {
    await player.api(`${room}/room`);
    const { items } = await player.api(`${room}/messages`);
    assert(messages.every(([, text]) => items.some((m) => m.content === text)), "Missing table chat");
    const { scenes } = await player.api(tactical);
    const pawns = scenes.find((s) => s.id === "pier")?.pawns ?? [];
    assert.equal(pawns.length, 2);
    assert.equal(pawns.filter((p) => p.controls).length, 1);
    assert(pawns.some((p) => p.id === player.pawn && p.controls && p.player && !p.locked),
      "Investigator cannot move their own pawn");
  }
  for (const actor of [kp, ...players]) await actor.api("/auth/logout", {});
  return { roomPath: `/coc/rooms/${table.id}`, kp: kp.login, peer: peer.login, other: other.login };
}

async function main() {
  const startedAt = new Date().toISOString();
  const story = loadStory();
  await mkdir(dir, { recursive: true, mode: 0o700 });
  if (existsSync(ready)) throw new Error("Another fixture ready.json exists; refusing to replace it");
  // A separate connection can clean up even when buildApp fails halfway through startup or
  // app.close() has already closed its own client. Never use the deployment's MongoDB URI.
  const janitor = new MongoClient(mongoUri, { directConnection: true, serverSelectionTimeoutMS: 5000 });
  const db = janitor.db(dbName);
  const scratch = await mkdtemp(join(dir, "run-"));
  const staged = join(scratch, "ready.json");
  let runtime, ownsDb = false, published, poll;
  let finish;
  const done = new Promise((resolve) => { finish = resolve; });
  const timeout = setTimeout(() => finish("timeout"), 30 * 60 * 1000);
  const interrupt = () => finish("signal");
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  try {
    process.env.AGENCY_SCENARIO_STORE = join(scratch, "store");
    process.env.AGENCY_SMTP_KEY_FILE = join(scratch, "smtp.key");
    process.env.AGENCY_SOCIAL_KEY_FILE = join(scratch, "social.key");
    for (const key of ["AGENCY_MUSIC_NETEASE", "AGENCY_MUSIC_CATALOG", "COC7_NETEASE_API_URL", "COC7_MUSIC_COOKIE_KEY", "TRUST_PROXY", "AGENCY_VALIDATE_CONTRACT"]) {
      delete process.env[key];
    }
    await mkdir(join(scratch, "store/scenarios"), { recursive: true });
    const { buildApp } = await import(entry.href);
    await janitor.connect();
    assert.equal(await db.listCollections().hasNext(), false, "Fixture database already exists");
    ownsDb = true;
    runtime = await buildApp({
      mongoUri: `${mongoUri.replace(/\/$/, "")}/?directConnection=true`, dbName,
      logger: false, webOrigin: origin, openHosting: true, sessionDays: 1,
      installed: [join(root, 'examples/modules/dice-chat/index.ts')], themes: [], keepRulebooksAfterEnd: false,
    });
    assert.equal(runtime.db.databaseName, dbName);
    const accounts = await seed(runtime.app, story);
    await runtime.app.listen({ host, port });
    await writeFile(staged, JSON.stringify({ startedAt, ...accounts }), { flag: "wx", mode: 0o600 });
    // A hard link publishes complete JSON atomically and cannot overwrite another run's file.
    const identity = await stat(staged, { bigint: true });
    await link(staged, ready);
    published = identity;
    await rm(staged);
    console.log(`Fixture ready: ${origin} (API + Socket.IO, 30 minutes maximum)`);
    poll = setInterval(() => { if (existsSync(stop)) finish("stop"); }, 400);
    if ((await done) === "stop") await rm(stop, { force: true });
  } finally {
    clearTimeout(timeout);
    clearInterval(poll);
    // Keep teardown ordered, and still attempt every step if one of them fails.
    const cleanup = [
      async () => {
        if (!published || !existsSync(ready)) return;
        const current = await stat(ready, { bigint: true });
        if (current.dev === published.dev && current.ino === published.ino) {
          await rm(ready, { force: true });
        }
      },
      async () => {
        runtime?.io.disconnectSockets(true);
        runtime?.app.server.closeAllConnections();
        await runtime?.app.close();
      },
      async () => {
        if (ownsDb && db.databaseName === dbName) await db.dropDatabase();
      },
      () => janitor.close(),
      () => rm(scratch, { recursive: true, force: true }),
    ];
    const errors = [];
    for (const step of cleanup) {
      try {
        await step();
      } catch (error) {
        errors.push(error);
      }
    }
    if (errors.length) throw new AggregateError(errors, "Fixture cleanup failed");
  }
  console.log("Fixture closed; disposable database and credentials removed.");
}

await main();
