export {};

declare global {
  interface Window {
    __agencyAndroidBack?: () => boolean;
  }
}

// A document-wide Escape would run *every* mounted room's listener. Only use
// known, local controls. In particular, neither dialog.close() nor history.back()
// can take the place of the owning component's close callback.
const modal =
  'dialog[open], [role="dialog"], [role="alertdialog"], [aria-modal="true"]';
const companionDialog =
  "dialog.companion-picker[open], dialog.companion-receive[open], dialog.clue-reader[open]";
const controls = [
  '.abyss-overlay > .abyss-modal > header > button[type="button"][aria-label="关闭窗口"]',
  '.modal-backdrop > .modal > header > button.icon-button[aria-label="关闭"]',
  'dialog.quick-rules-dialog > header > button.icon-button[aria-label="关闭规则速查"]',
  'dialog.android-options > header > button[type="button"][aria-label="关闭"]',
  'dialog.shelf-dialog > .shelf-row > button.p-btn.ghost[aria-label="关闭"]',
  'dialog.table-books > .platform-modal-head > button[aria-label="关闭桌内规则书"]',
  'dialog.platform-modal:is(.p-forge, .workshop-review) > .platform-modal-head > button[aria-label="关闭"]',
  '.platform-overlay > .platform-modal:is([aria-label="发起新桌"], [aria-label="发放主持授权"]) > .platform-modal-head > button[type="button"][aria-label="关闭"]',
  '.platform-modal:is(.cb-modal, .rb-modal, [tabindex="-1"]) > .platform-modal-head > button[type="button"][aria-label="关闭"]',
  '.trp-modal-backdrop > .trp-modal > .trp-modal-head > .p-actions > button[aria-label="关闭预览"]',
  ':is(.tw, .tm) dialog:is(.tm-editor-dialog, .tm-design, .tm-fitting, .tm-notices) > .tm-row > button[title="关闭"]',
  '.tm dialog.tm-map-import[data-loaded="false"] > .tm-row > button[type="button"][aria-label="关闭"]',
  'dialog.ev-step-menu > .ev-step-heading > button[type="button"][aria-label="关闭"]',
  'dialog.ev-map-menu > .ev-map-menu-title > button[aria-label="关闭菜单"]',
].join(",");

// The drawers stay mounted when closed. Only the open state belongs to the back stack.
const panels = [
  [".cb-drawer.is-open", '.cb-head-actions > button[aria-label="收起线索板"]'],
  [
    '.tw .tw-chat[data-state="open"]',
    '.tw-chat-row > button.tw-chat-close[aria-label="收起聊天框"]',
  ],
  [
    ".tm.tw:is(.drawer, .float)",
    ':scope > .tw-top > button:is([title="收起调查沙盘"], [title="收起沙盘"], [title="收起战棋"])',
  ],
  [
    ".abyss-field-sidebar.m35-pane",
    '.m35-tabs > button[aria-label="关闭桌内工具"]',
  ],
  ["aside.m3-rail", ':scope > header > button[aria-label="收起侧栏"]'],
  [
    '.m2-generic[data-android-panel="true"]',
    '.ag-table-tools > button.ag-tools-back[type="button"]',
  ],
  [".p-chat-box .px-cmd-reply", ':scope > button[aria-label="关闭指令提示"]'],
] as const;

// Several controls have no accessible label. Match exact local actions, never
// button order or a substring such as "返回" (which may save and leave).
function action(root: Element, selector: string, text: string) {
  return Array.from(root.querySelectorAll<HTMLButtonElement>(selector)).find(
    (b) => b.textContent?.trim() === text,
  );
}

function closeControl(layer: Element) {
  if (layer.matches("dialog.chat30-menu"))
    return action(layer, ':scope > button[type="button"]', "取消");
  if (layer.matches("dialog.soc-panel")) {
    const confirm = layer.querySelector(".soc-confirm");
    if (confirm)
      return action(
        confirm,
        ':scope > button[type="button"]:not(.soc-danger)',
        "取消",
      );
    const header = ':scope > .soc-head > button[type="button"]';
    const back = layer.querySelector<HTMLButtonElement>(
      `${header}[data-social-back]`,
    );
    if (back) return back.textContent?.trim() === "返回邀请" ? back : null;
    if (layer.getAttribute("aria-label") === "查看并报名")
      return action(layer, header, "返回邀请");
    return layer.querySelector<HTMLButtonElement>(
      `${header}[aria-label="关闭"]`,
    );
  }
  if (layer.matches("dialog.p-table-music"))
    return action(layer, ':scope > header > button[type="button"]', "收起配乐");
  if (layer.matches('dialog.workshop-review[aria-label="私有原稿"]')) {
    const buttons = ":scope > .p-actions > button.p-btn";
    return (
      action(layer, buttons, "取消") ??
      action(layer, `${buttons}.ghost`, "关闭")
    );
  }
  if (layer.matches("dialog.tw-cut-confirm"))
    return action(
      layer,
      ':scope > .tw-cut-actions > button[type="button"]:not(.tm-primary)',
      "取消",
    );
  if (layer.matches("dialog.session-break"))
    return action(layer, ':scope > div > button[type="button"]', "取消");
  return layer.querySelector<HTMLButtonElement>(controls);
}

function busy(layer: Element) {
  if (layer.querySelector('[aria-busy="true"]')) return true;
  // Joining a table runs independently of the social fieldset's own lock.
  if (!layer.matches("dialog.soc-panel")) return false;
  return !!(
    layer.querySelector("fieldset.soc-body:disabled") ||
    action(layer, "button:disabled", "正在加入…") ||
    action(layer, "button:disabled", "正在报名…")
  );
}

function mapDraft(panel: Element) {
  // The chat draft survives closing the map, but an unsaved card stat in the
  // mounted piece inspector is local to that input and would be discarded.
  return Array.from(
    panel.querySelectorAll<HTMLInputElement>(
      '.tw-card form input[name="current"]',
    ),
  ).some((field) => field.value !== field.defaultValue);
}

const edited = new WeakSet<Element>();
function rememberEdit(event: Event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const layer = target.closest(modal);
  if (
    !layer ||
    layer.matches(".quick-rules-dialog, dialog.android-options") ||
    layer.matches(companionDialog) ||
    target.matches(
      'input[type="search"], .music-local input[type="range"], .soc-check input[type="checkbox"]',
    )
  )
    return;
  // A successful friend request clears its controlled input. Inspect the
  // current draft at Back time instead of permanently locking this panel.
  if (target.matches(".soc-panel form.soc-row input")) return;
  // React controlled fields can update defaultValue; comparing values at Back
  // time misses changes. Colour/preset pickers also edit by button, not input.
  if (
    event.type === "click" &&
    !target.closest(
      ".cb-modal form button, .tm-design button, .tm-fitting button, .tm-editor-dialog button[aria-pressed], .p-forge-rules button, .workshop-review fieldset button, .abyss-emoji-picker button",
    )
  )
    return;
  edited.add(layer);
}

function visible(node: Element) {
  if (node.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  const rect = node.getBoundingClientRect();
  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.right > 0 &&
    rect.bottom > 0 &&
    rect.left < innerWidth &&
    rect.top < innerHeight &&
    getComputedStyle(node).visibility === "visible"
  );
}

function dismiss(button: HTMLButtonElement | null) {
  // Implicit submit buttons outside forms are common in the older rooms.
  if (
    !button ||
    !visible(button) ||
    button.matches(
      ':disabled, [aria-disabled="true"], .soc-danger, .tm-danger',
    ) ||
    button.closest('[aria-busy="true"]') ||
    button.form ||
    (button.hasAttribute("type") && button.type !== "button")
  )
    return;
  const rect = button.getBoundingClientRect();
  // The navigation drawer covers the centre of its own scrim on narrow phones.
  const hit = document.elementFromPoint(
    button.matches(".platform-scrim, .sidebar-scrim")
      ? Math.min(rect.right, innerWidth) - 8
      : rect.left + rect.width / 2,
    rect.top + rect.height / 2,
  );
  if (hit && button.contains(hit)) button.click();
}

function companionBack(layer: Element): boolean {
  const active = document.activeElement;
  if (
    active instanceof HTMLElement &&
    layer.contains(active) &&
    (active.isContentEditable ||
      active.matches("input:read-write, textarea:read-write"))
  ) {
    active.blur();
    return true;
  }
  return !window.dispatchEvent(
    new Event("agency:companion-back", { cancelable: true }),
  );
}

function back(): boolean {
  // A blocked, edited or unrecognised modal must shield everything underneath,
  // including native history. Never turn Back into confirmation or discard.
  const dialogs = Array.from(document.querySelectorAll(modal)).filter(visible);
  if (dialogs.length) {
    // Hit testing accounts for portals, native top-layer dialogs and nested
    // windows whose DOM order need not match their paint order.
    const top = document
      .elementFromPoint(innerWidth / 2, innerHeight / 2)
      ?.closest(modal);
    const layer = top ?? (dialogs.length === 1 ? dialogs[0] : null);
    if (
      layer &&
      !layer.matches('[role="alertdialog"]') &&
      !dialogs.some((other) => other !== layer && layer.contains(other)) &&
      !edited.has(layer) &&
      !busy(layer)
    ) {
      if (layer.matches(companionDialog)) {
        companionBack(layer);
        return true;
      }
      if (
        layer.querySelector<HTMLInputElement>(".soc-panel form.soc-row input")
          ?.value
      )
        return true;
      const close = closeControl(layer);
      if (close?.closest(modal) === layer) dismiss(close);
    }
    return true;
  }
  for (const [selector, control] of panels) {
    const panel = Array.from(document.querySelectorAll(selector)).find(visible);
    if (panel) {
      if (busy(panel) || (panel.matches(".tw") && mapDraft(panel))) return true;
      dismiss(panel.querySelector<HTMLButtonElement>(control));
      return true;
    }
  }
  const menu = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      'button.platform-scrim[aria-label="关闭侧边菜单"], button.sidebar-scrim[aria-label="关闭菜单"], .m2-room .chat-toolbar > button.ta-kit-toggle[type="button"][aria-expanded="true"]',
    ),
  ).find(visible);
  if (menu) {
    dismiss(menu);
    return true;
  }
  const companion = Array.from(
    document.querySelectorAll("section.companion-shell"),
  ).find(visible);
  if (companion) return companionBack(companion);
  // The owner waits for the iframe's local save acknowledgement. Never use
  // history, reach into the iframe, or fall through while it is starting up.
  const workshop = Array.from(document.querySelectorAll(".card-workshop")).find(
    visible,
  );
  if (!workshop) return false;
  if (!busy(workshop))
    dismiss(
      workshop.querySelector<HTMLButtonElement>(
        ':scope > header > button[type="button"][data-workshop-back]',
      ),
    );
  return true;
}

function install() {
  window.__agencyAndroidBack = back;
  for (const type of ["input", "change", "click"])
    document.addEventListener(type, rememberEdit, true);
  document.addEventListener(
    "close",
    (event) => {
      if (event.target instanceof HTMLDialogElement && !event.target.open)
        edited.delete(event.target);
    },
    true,
  );

  // Android onResume can arrive before visibility/focus or just after both.
  // Give WebView the first chance; only fill a missing focus after a real pause.
  // No page reload, synthetic online/visibility events or second socket owner.
  let paused = document.hidden;
  let pending = false;
  let timer = 0;
  function pause() {
    window.clearTimeout(timer);
    paused = true;
    pending = false;
  }
  function focused() {
    if (document.hidden) return;
    window.clearTimeout(timer);
    paused = pending = false;
  }
  function resume() {
    if (!paused) return;
    pending = true;
    if (document.hidden) return;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      if (pending && !document.hidden) window.dispatchEvent(new Event("focus"));
    }, 250);
  }
  window.addEventListener("blur", pause);
  window.addEventListener("focus", focused);
  window.addEventListener("agency:resume", resume);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
    else if (pending) resume();
  });
}

if (
  typeof window !== "undefined" &&
  document.documentElement.classList.contains("agency-android") &&
  !window.__agencyAndroidBack
)
  install();
