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
const controls = [
  '.abyss-overlay > .abyss-modal > header > button[type="button"][aria-label="关闭窗口"]',
  '.modal-backdrop > .modal > header > button.icon-button[aria-label="关闭"]',
  'dialog.quick-rules-dialog > header > button.icon-button[aria-label="关闭规则速查"]',
  'dialog.table-books > .platform-modal-head > button[aria-label="关闭桌内规则书"]',
  '.platform-modal:is(.cb-modal, .rb-modal, [tabindex="-1"]) > .platform-modal-head > button[type="button"][aria-label="关闭"]',
  '.trp-modal-backdrop > .trp-modal > .trp-modal-head > .p-actions > button[aria-label="关闭预览"]',
  '.tw dialog:is(.tm-editor-dialog, .tm-design) > .tm-row > button[title="关闭"]',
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

const edited = new WeakSet<Element>();
function rememberEdit(event: Event) {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const layer = target.closest(modal);
  if (
    !layer ||
    layer.matches(".quick-rules-dialog") ||
    target.matches('input[type="search"]')
  )
    return;
  // React controlled fields can update defaultValue; comparing values at Back
  // time misses changes. Colour/preset pickers also edit by button, not input.
  if (
    event.type === "click" &&
    !target.closest(
      ".cb-modal form button, .tm-design button, .abyss-emoji-picker button",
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
    button.matches(':disabled, [aria-disabled="true"]') ||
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
      !edited.has(layer) &&
      !layer.querySelector('[aria-busy="true"]')
    ) {
      const close = layer.querySelector<HTMLButtonElement>(controls);
      if (close?.closest(modal) === layer) dismiss(close);
    }
    return true;
  }
  for (const [selector, control] of panels) {
    const panel = Array.from(document.querySelectorAll(selector)).find(visible);
    if (panel) {
      dismiss(panel.querySelector<HTMLButtonElement>(control));
      return true;
    }
  }
  const menu = Array.from(
    document.querySelectorAll<HTMLButtonElement>(
      'button.platform-scrim[aria-label="关闭侧边菜单"], button.sidebar-scrim[aria-label="关闭菜单"], .m2-room .chat-toolbar > button.ta-kit-toggle[type="button"][aria-expanded="true"]',
    ),
  ).find(visible);
  if (!menu) return false;
  dismiss(menu);
  return true;
}

function install() {
  window.__agencyAndroidBack = back;
  for (const type of ["input", "change", "click"])
    document.addEventListener(type, rememberEdit, true);
  document.addEventListener(
    "close",
    (event) => {
      if (event.target instanceof HTMLDialogElement)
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
