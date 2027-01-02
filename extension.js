const vscode = require('vscode');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { ELEMENT_MAP, STATIC_ENUM_LABELS } = require('./model-map');

const MARK_START = '/* GEMINI-CHAN-BG-START */';
const MARK_END = '/* GEMINI-CHAN-BG-END */';
const MARK_RE = /\n?\/\* GEMINI-CHAN-BG-START \*\/[\s\S]*?\/\* GEMINI-CHAN-BG-END \*\/\n?/g;
const GEMINI_DIR = path.join(os.homedir(), '.gemini');
const USER_CONFIG_FILE = path.join(GEMINI_DIR, 'config', 'config.json');
const AGY_DIR = path.join(GEMINI_DIR, 'antigravity');
const AGY_STATE_FILE = path.join(AGY_DIR, 'antigravity_state.pbtxt');
const AGY_DAEMON_DIR = path.join(AGY_DIR, 'daemon');
const dynamicEnumLabels = new Map();
let refreshInFlight = null;

const ELEMENTS = [
  {
    id: 'carbon', symbol: '06 C', label: 'Gemini · Carbon', bg: '#1B1C20', fg: '#C6C8CE',
    homeOp: 0.92, chatOp: 0.32, lineTint: 'rgba(255, 255, 255, 0.06)',
    themeCls: 'local-fork-gemini-chan-theme-vscode-themes-gemini-carbon-color-theme-json',
    desc: 'Dark · Graphene & warm gold'
  },
  {
    id: 'neon', symbol: '10 Ne', label: 'Gemini · Neon', bg: '#1A1C25', fg: '#C6C8D2',
    homeOp: 0.92, chatOp: 0.32, lineTint: 'rgba(255, 255, 255, 0.06)',
    themeCls: 'local-fork-gemini-chan-theme-vscode-themes-gemini-neon-color-theme-json',
    desc: 'Dark · 640 nm crimson-coral & violet'
  },
  {
    id: 'helium', symbol: '02 He', label: 'Gemini · Helium', bg: '#B6C1D4', fg: '#262D40',
    homeOp: 0.92, chatOp: 0.32, lineTint: 'rgba(38, 45, 64, 0.07)',
    themeCls: 'local-fork-gemini-chan-theme-vscode-themes-gemini-helium-color-theme-json',
    desc: 'Light · Ice-blue & 587.6 nm gold'
  },
  {
    id: 'hydrogen', symbol: '01 H', label: 'Gemini · Hydrogen', bg: '#132229', fg: '#C8D8DC',
    homeOp: 0.92, chatOp: 0.34, lineTint: 'rgba(122, 208, 206, 0.08)',
    themeCls: 'local-fork-gemini-chan-theme-vscode-themes-gemini-hydrogen-color-theme-json',
    desc: 'Dark · Deep teal-aqua animated wallpaper'
  }
];

function matchElement() {
  const theme = (vscode.workspace.getConfiguration('workbench').get('colorTheme') || '').toLowerCase();
  return ELEMENTS.find((e) => theme.includes(e.id)) || null;
}

function getActiveElement() {
  return matchElement() || ELEMENTS[0];
}

function getWorkbenchDir() {
  return path.join(vscode.env.appRoot, 'out', 'vs', 'workbench');
}

function getWorkbenchCssPath() {
  return path.join(getWorkbenchDir(), 'workbench.desktop.main.css');
}

function getWorkbenchHtmlPath() {
  return path.join(vscode.env.appRoot, 'out', 'vs', 'code', 'electron-browser', 'workbench', 'workbench.html');
}

function readPbtxtSelectedModel(pbtxtPath = AGY_STATE_FILE) {
  try {
    if (!fs.existsSync(pbtxtPath)) return null;
    const raw = fs.readFileSync(pbtxtPath, 'utf8');
    const m = raw.match(/last_selected_agent_model:\s*(\S+)/);
    return m ? m[1].trim() : null;
  } catch {
    return null;
  }
}

function readConfigOrchestratorModel(cfgPath = USER_CONFIG_FILE) {
  try {
    if (!fs.existsSync(cfgPath)) return null;
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    return (cfg && cfg.userSettings && cfg.userSettings.orchestratorModel) || null;
  } catch {
    return null;
  }
}

function resolveModelToElement(rawStr, depth = 0) {
  if (!rawStr || depth > 2) return null;
  const key = String(rawStr).trim();
  const label = dynamicEnumLabels.get(key) || STATIC_ENUM_LABELS[key] || key;
  const m = label.match(/\b(carbon|neon|helium|hydrogen|argon)\b/i);
  if (m) return ELEMENT_MAP[m[1].toLowerCase()] || null;
  if (/orchestrator/i.test(label)) {
    const stateEnum = readPbtxtSelectedModel();
    if (stateEnum && stateEnum !== key) {
      const fromState = resolveModelToElement(stateEnum, depth + 1);
      if (fromState) return fromState;
    }
    const orchEnum = readConfigOrchestratorModel();
    if (orchEnum && orchEnum !== key) return resolveModelToElement(orchEnum, depth + 1);
  }
  return null;
}

function refreshDynamicEnumLabels() {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      if (!fs.existsSync(AGY_DAEMON_DIR)) return false;
      const files = fs.readdirSync(AGY_DAEMON_DIR)
        .filter((f) => /^hub_\d+\.json$/.test(f))
        .map((f) => {
          const full = path.join(AGY_DAEMON_DIR, f);
          return { full, mtime: fs.statSync(full).mtimeMs };
        })
        .sort((a, b) => b.mtime - a.mtime);

      const alive = [];
      for (const f of files) {
        let info;
        try { info = JSON.parse(fs.readFileSync(f.full, 'utf8')); } catch { continue; }
        if (!info || !info.httpPort || !info.pid) continue;
        try { process.kill(info.pid, 0); } catch { continue; }
        alive.push(info);
        if (alive.length >= 5) break;
      }

      for (const info of alive) {
        try {
          const res = await fetch(`http://127.0.0.1:${info.httpPort}/exa.language_server_pb.LanguageServerService/GetUserStatus`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Connect-Protocol-Version': '1',
              'x-antigravity-csrf-token': info.csrfToken || '',
              'x-codeium-csrf-token': info.csrfToken || ''
            },
            body: JSON.stringify({ metadata: { ideName: 'antigravity', extensionName: 'antigravity' } }),
            signal: AbortSignal.timeout(1500)
          });
          if (!res.ok) continue;
          const data = await res.json();
          const configs = (data && data.userStatus && data.userStatus.cascadeModelConfigData && data.userStatus.cascadeModelConfigData.clientModelConfigs) || [];
          for (const c of configs) {
            const enumKey = c && c.modelOrAlias && c.modelOrAlias.model;
            if (enumKey && c.label) dynamicEnumLabels.set(enumKey, c.label);
          }
          if (configs.length > 0) return true;
        } catch {
          continue;
        }
      }
    } catch {}
    return false;
  })().finally(() => { refreshInFlight = null; });
  return refreshInFlight;
}

const CDP_DOM_OBSERVER_JS = `(() => {
  if (window.__gcDomHooked) return;
  window.__gcDomHooked = true;
  const SEL = 'button[data-testid="model-selector-trigger"], button[aria-label^="Select model"]';
  let last = '';
  const emit = (btn) => {
    if (!btn || typeof window.__gcModelSync !== 'function') return;
    const txt = ((btn.getAttribute('aria-label') || '') + ' ' + (btn.textContent || '')).trim();
    if (!txt || txt === last) return;
    last = txt;
    window.__gcModelSync(txt);
  };
  const scan = () => {
    const btns = document.querySelectorAll(SEL);
    for (let i = btns.length - 1; i >= 0; i--) {
      if (btns[i].getClientRects().length > 0) { emit(btns[i]); break; }
    }
  };
  let raf = 0;
  new MutationObserver((recs) => {
    let need = false;
    for (const m of recs) {
      if (m.type === 'attributes' && m.target && m.target.matches && m.target.matches(SEL)) emit(m.target);
      else if (m.type === 'childList') need = true;
    }
    if (need && !raf) raf = requestAnimationFrame(() => { raf = 0; scan(); });
  }).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-label'] });
  const onFocus = (e) => {
    let n = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
    for (let d = 0; d < 8 && n && n !== document.body; d++, n = n.parentElement) {
      const b = n.querySelector && n.querySelector(SEL);
      if (b && b.getClientRects().length > 0) { emit(b); return; }
    }
  };
  document.addEventListener('focusin', onFocus, { passive: true, capture: true });
  document.addEventListener('pointerdown', onFocus, { passive: true, capture: true });
  scan();
})();`;

function startCdpDomHook(onLabel) {
  if (typeof WebSocket !== 'function') return { isConnected: () => false, dispose() {} };
  let disposed = false;
  let sawLabel = false;
  const sockets = new Map();

  const getCdpPort = () => {
    const cfgPort = vscode.workspace.getConfiguration('geminiChan').get('cdpPort');
    if (typeof cfgPort === 'number' && cfgPort > 0) return cfgPort;
    for (const arg of [...process.execArgv, ...process.argv]) {
      const m = String(arg).match(/^--remote-debugging-port=(\d+)$/);
      if (m) return Number(m[1]);
    }
    return 9222;
  };

  const attachTarget = (target) => {
    const wsUrl = target.webSocketDebuggerUrl;
    if (!wsUrl || sockets.has(target.id)) return;
    try {
      const ws = new WebSocket(wsUrl);
      sockets.set(target.id, ws);
      let msgId = 1;
      const send = (method, params = {}) => {
        if (ws.readyState === 1) ws.send(JSON.stringify({ id: msgId++, method, params }));
      };
      ws.addEventListener('open', () => {
        send('Runtime.enable');
        send('Runtime.addBinding', { name: '__gcModelSync' });
        send('Page.enable');
        send('Page.addScriptToEvaluateOnNewDocument', { source: CDP_DOM_OBSERVER_JS });
        send('Runtime.evaluate', { expression: CDP_DOM_OBSERVER_JS });
      });
      ws.addEventListener('message', (ev) => {
        try {
          const msg = JSON.parse(String(ev.data));
          if (msg.method === 'Runtime.bindingCalled' && msg.params && msg.params.name === '__gcModelSync') {
            sawLabel = true;
            onLabel(msg.params.payload);
          } else if (msg.method === 'Page.frameNavigated') {
            send('Runtime.evaluate', { expression: CDP_DOM_OBSERVER_JS });
          }
        } catch {}
      });
      const cleanup = () => sockets.delete(target.id);
      ws.addEventListener('close', cleanup);
      ws.addEventListener('error', cleanup);
    } catch {
      sockets.delete(target.id);
    }
  };

  const pollTargets = async () => {
    if (disposed) return;
    try {
      const port = getCdpPort();
      const res = await fetch(`http://127.0.0.1:${port}/json`, { signal: AbortSignal.timeout(400) });
      if (!res.ok) return;
      const targets = await res.json();
      for (const t of targets) {
        if (t && t.webSocketDebuggerUrl && /^https?:\/\/(127\.0\.0\.1|localhost):\d+\//.test(t.url || '')) {
          attachTarget(t);
        }
      }
    } catch {}
  };

  pollTargets();
  const timer = setInterval(pollTargets, 5000);
  if (timer.unref) timer.unref();

  return {
    isConnected: () => sawLabel && [...sockets.values()].some((ws) => ws.readyState === 1),
    dispose: () => {
      disposed = true;
      sawLabel = false;
      clearInterval(timer);
      for (const ws of sockets.values()) {
        try { ws.close(); } catch {}
      }
      sockets.clear();
    }
  };
}

function syncAssetsToWorkbench(context) {
  const dstDir = path.join(getWorkbenchDir(), 'gemini-chan');
  fs.mkdirSync(dstDir, { recursive: true });
  for (const el of ELEMENTS) {
    const name = `home-${el.id}.svg`;
    const svg = fs.readFileSync(path.join(context.extensionPath, 'assets', name), 'utf8')
      .replace(/@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
    fs.writeFileSync(path.join(dstDir, name), svg, 'utf8');
  }
}

function buildPatchCss() {
  const v = Date.now();
  const anyGemini = `:is(${ELEMENTS.map((e) => `.${e.themeCls}`).join(', ')})`;
  const perTheme = ELEMENTS.map((el) => {
    const sel = `.monaco-workbench.${el.themeCls}`;
    return `
${sel} {
  background-color: ${el.bg} !important;
  --gc-line-tint: ${el.lineTint};
}
${sel}::before {
  content: "";
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  opacity: ${el.chatOp};
  background: url("./gemini-chan/home-${el.id}.svg?v=${v}") center / cover no-repeat;
}
${sel}:has(.part.editor > .content .editor-group-container.empty):not(:has(.part.editor > .content .editor-group-container:not(.empty)))::before {
  opacity: ${el.homeOp};
}`;
  }).join('\n');

  // shortcut: patches workbench.desktop.main.css once for all 4 theme classes (0ms hot-swap, no reload on theme switch); IDE updates reset it
  return `\n${MARK_START}
/* Gemini-chan Elements — 0ms hot-swap multi-theme animated wallpapers */
${perTheme}
.monaco-workbench${anyGemini} {
  isolation: isolate;
}
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container.empty {
  position: relative;
  opacity: 1 !important;
  isolation: isolate;
}
.monaco-workbench${anyGemini} .part.sidebar,
.monaco-workbench${anyGemini} .part.auxiliarybar {
  --vscode-sideBar-background: transparent !important;
  --vscode-sideBarTitle-background: transparent !important;
  --vscode-editor-background: transparent !important;
  --vscode-panel-background: transparent !important;
  --vscode-editorWidget-background: transparent !important;
  --vscode-banner-background: transparent !important;
  --ide-task-section-background: transparent !important;
}
.monaco-workbench${anyGemini} .part.auxiliarybar .antigravity-agent-side-panel > div,
.monaco-workbench${anyGemini} .part.auxiliarybar .antigravity-agent-side-panel > div > div,
.monaco-workbench${anyGemini} .part.auxiliarybar .antigravity-agent-side-panel > div > div > div {
  background-color: transparent !important;
}
.monaco-workbench${anyGemini} .part.editor,
.monaco-workbench${anyGemini} .part.editor > .content,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container.empty .editor-group-watermark,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container.empty .antigravity-welcome-container,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .editor-container,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .editor-instance,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor-background,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .overflow-guard,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .margin,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .inputarea.ime-input,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor .settings-header,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor .settings-body,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor .settings-body .monaco-list,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor .settings-body .monaco-list-rows,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor .settings-tree-container .monaco-list,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor .settings-tree-container .monaco-list-rows,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor .setting-item-contents,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .settings-editor .settings-toc-wrapper,
.monaco-workbench${anyGemini} .part.titlebar,
.monaco-workbench${anyGemini} .part.titlebar > .titlebar-container,
.monaco-workbench${anyGemini} .part.activitybar,
.monaco-workbench${anyGemini} .part.activitybar > .content,
.monaco-workbench${anyGemini} .part.statusbar,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container > .title .tabs-and-actions-container,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container > .title,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container > .title .tabs-container > .tab:not(.active),
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container > .title .editor-actions,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container > .title .tabs-breadcrumbs,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container > .title .breadcrumbs-control,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container > .title .monaco-breadcrumbs,
.monaco-workbench${anyGemini} .part.sidebar,
.monaco-workbench${anyGemini} .part.sidebar > .content,
.monaco-workbench${anyGemini} .part.sidebar > .title,
.monaco-workbench${anyGemini} .part.sidebar .pane-body,
.monaco-workbench${anyGemini} .part.sidebar .pane-header,
.monaco-workbench${anyGemini} .part.sidebar .monaco-list,
.monaco-workbench${anyGemini} .part.sidebar .monaco-list-rows,
.monaco-workbench${anyGemini} .part.auxiliarybar,
.monaco-workbench${anyGemini} .part.auxiliarybar > .content,
.monaco-workbench${anyGemini} .part.auxiliarybar > .title,
.monaco-workbench${anyGemini} .part.auxiliarybar .pane-body,
.monaco-workbench${anyGemini} .part.auxiliarybar .antigravity-agent-side-panel {
  background-color: transparent !important;
}
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor {
  --vscode-editor-lineHighlightBackground: transparent !important;
  --vscode-editor-lineHighlightBorder: transparent !important;
  --vscode-editorStickyScroll-background: transparent !important;
  --vscode-editorStickyScrollGutter-background: transparent !important;
  --vscode-editorStickyScroll-border: transparent !important;
  --vscode-editorStickyScroll-shadow: transparent !important;
}
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .view-overlays .current-line,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .view-overlays .current-line-exact,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .margin-view-overlays .current-line,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .margin-view-overlays .current-line-margin,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .background.bordered {
  background-color: transparent !important;
  border: none !important;
  box-shadow: none !important;
}
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container > .title .tabs-container > .tab.active {
  background-color: var(--gc-line-tint) !important;
}
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .sticky-widget,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .sticky-widget-lines-scrollable,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .sticky-widget-line-numbers,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .sticky-widget-lines,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .sticky-line-content,
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container:not(.empty) .monaco-editor .sticky-line-number {
  background-color: transparent !important;
  border-bottom: none !important;
  box-shadow: none !important;
}
.monaco-workbench${anyGemini} ~ div iframe.webview,
.monaco-workbench${anyGemini} iframe.webview {
  opacity: 0.72 !important;
}
.monaco-workbench${anyGemini} .part.editor > .content .editor-group-container.empty .editor-group-letterpress {
  opacity: 0.12 !important;
}
${MARK_END}\n`;
}

function patchHtmlContent(raw, enable, ts = Date.now()) {
  return raw.replace(
    /workbench\.desktop\.main\.css(\?v=\d+)?/,
    enable ? `workbench.desktop.main.css?v=${ts}` : 'workbench.desktop.main.css'
  );
}

function patchWorkbenchHtml(enable) {
  const htmlPath = getWorkbenchHtmlPath();
  if (!fs.existsSync(htmlPath)) return;
  const raw = fs.readFileSync(htmlPath, 'utf8');
  const next = patchHtmlContent(raw, enable);
  if (next !== raw) fs.writeFileSync(htmlPath, next, 'utf8');
}

function applyPatch(context) {
  const cssPath = getWorkbenchCssPath();
  const raw = fs.readFileSync(cssPath, 'utf8');
  syncAssetsToWorkbench(context);
  const clean = raw.replace(MARK_RE, '');
  fs.writeFileSync(cssPath, clean + buildPatchCss(), 'utf8');
  try {
    patchWorkbenchHtml(true);
  } catch (err) {
    fs.writeFileSync(cssPath, raw, 'utf8');
    throw err;
  }
  return true;
}

function removePatch() {
  const cssPath = getWorkbenchCssPath();
  const raw = fs.readFileSync(cssPath, 'utf8');
  const clean = raw.replace(MARK_RE, '');
  fs.writeFileSync(cssPath, clean, 'utf8');
  try {
    patchWorkbenchHtml(false);
  } catch (err) {
    fs.writeFileSync(cssPath, raw, 'utf8');
    throw err;
  }
  fs.rmSync(path.join(getWorkbenchDir(), 'gemini-chan'), { recursive: true, force: true });
}

async function promptReload(msg) {
  const choice = await vscode.window.showInformationMessage(msg, 'Reload Window');
  if (choice === 'Reload Window') vscode.commands.executeCommand('workbench.action.reloadWindow');
}

function renderHtml(context, webview, el, mode) {
  const assetUri = (name) => webview.asWebviewUri(vscode.Uri.file(path.join(context.extensionPath, 'assets', name)));
  const hasChat = fs.existsSync(path.join(context.extensionPath, 'assets', `chat-${el.id}.svg`));
  const bodyLayer = mode === 'chat' && hasChat
    ? `<img class="layer chat" src="${assetUri(`chat-${el.id}.svg`)}" alt=""><img class="layer col" src="${assetUri(`chatcol-${el.id}.svg`)}" alt="">`
    : `<img class="layer home" src="${assetUri(`home-${el.id}.svg`)}" alt="">`;
  const elBtns = ELEMENTS.map((e) => `<button class="${e.id === el.id ? 'active' : ''}" data-el="${e.id}">${e.symbol}</button>`).join('');
  const modeBtns = ['home', 'chat'].map((m) => `<button class="${m === mode ? 'active' : ''}" data-mode="${m}">${m === 'home' ? 'Home' : 'Chat'}</button>`).join('');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  html, body { margin: 0; width: 100%; height: 100%; overflow: hidden; background: ${el.bg}; color: ${el.fg}; font-family: system-ui, sans-serif; }
  .bar { position: fixed; top: 12px; left: 12px; z-index: 10; display: flex; gap: 6px; align-items: center; }
  button { background: rgba(20,22,27,.72); color: #f3f4f6; border: 1px solid rgba(255,255,255,.2); border-radius: 6px; padding: 5px 10px; cursor: pointer; font-size: 12px; backdrop-filter: blur(8px); }
  button.active { background: rgba(61,108,212,.9); border-color: rgba(255,255,255,.45); }
  .sep { width: 1px; height: 18px; background: rgba(255,255,255,.22); margin: 0 2px; }
  .layer { position: fixed; inset: 0; pointer-events: none; }
  .layer.home { width: 100%; height: 100%; object-fit: cover; }
  .layer.chat { width: 100%; height: 100%; object-fit: cover; }
  .layer.col { left: 50%; transform: translateX(-50%); width: min(820px, 90vw); height: 100%; object-fit: contain; }
</style>
</head>
<body>
  <div class="bar">${elBtns}<span class="sep"></span>${modeBtns}</div>
  ${bodyLayer}
  <script>
    const vscode = acquireVsCodeApi();
    document.querySelectorAll('[data-el]').forEach((b) => b.addEventListener('click', () => vscode.postMessage({ type: 'el', value: b.dataset.el })));
    document.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => vscode.postMessage({ type: 'mode', value: b.dataset.mode })));
  </script>
</body>
</html>`;
}

function activate(context) {
  let panel = null;
  let currentMode = 'home';
  let autoSync = context.globalState ? context.globalState.get('autoSync', true) : true;

  const statusItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 50);
  statusItem.command = 'geminiChan.switchElement';
  const updateStatus = () => {
    const el = matchElement();
    const syncBadge = autoSync ? '⚡' : '';
    statusItem.text = el ? `$(sparkle) ${el.symbol}${syncBadge}` : `$(sparkle) Gemini${syncBadge}`;
    statusItem.tooltip = `Gemini-chan Element (Auto-sync: ${autoSync ? 'ON' : 'OFF'}) — click to switch`;
  };
  const syncPanel = () => {
    if (panel) panel.webview.html = renderHtml(context, panel.webview, getActiveElement(), currentMode);
  };
  updateStatus();
  statusItem.show();

  // Self-contained instant model sync (no external hook scripts or state files):
  // 1) Native fs.watch on ~/.gemini/antigravity/antigravity_state.pbtxt (written immediately by agy.exe on dropdown switch)
  // 2) Watch ~/.gemini/config/config.json (orchestratorModel changes)
  // 3) Optional CDP direct DOM observer on jetski-frame iframe when --remote-debugging-port is active
  let lastSeenEnum = '';
  let lastSeenOrchEnum = readConfigOrchestratorModel() || '';
  let lastCdpLabel = '';
  const applyModelId = (rawId) => {
    if (!autoSync) return;
    const id = String(rawId || '').trim().toLowerCase();
    const el = ELEMENTS.find((e) => e.id === id);
    if (!el) return;
    const cur = matchElement();
    if (!cur || cur.id !== el.id) {
      Promise.resolve(
        vscode.workspace.getConfiguration('workbench').update('colorTheme', el.label, vscode.ConfigurationTarget.Global)
      ).then(undefined, () => {});
    }
  };

  const resolveAndApply = async (raw) => {
    let elId = resolveModelToElement(raw);
    if (!elId) {
      await refreshDynamicEnumLabels();
      elId = resolveModelToElement(raw);
    }
    if (elId) applyModelId(elId);
    return elId;
  };

  let cdpHook = null;
  const syncFromAgyState = async () => {
    if (!autoSync) return;
    const modelEnum = readPbtxtSelectedModel();
    if (!modelEnum || modelEnum === lastSeenEnum) return;
    // Defer M537 to CDP only after CDP has seen a live model label so Orchestrator (Carbon) is not overwritten
    if (modelEnum === 'MODEL_PLACEHOLDER_M537' && cdpHook && cdpHook.isConnected()) {
      lastSeenEnum = modelEnum;
      if (lastCdpLabel) await resolveAndApply(lastCdpLabel);
      return;
    }
    if (await resolveAndApply(modelEnum)) lastSeenEnum = modelEnum;
  };

  const syncFromOrchConfig = async () => {
    if (!autoSync) return;
    const orchEnum = readConfigOrchestratorModel();
    if (!orchEnum || orchEnum === lastSeenOrchEnum) return;
    if (await resolveAndApply(orchEnum)) lastSeenOrchEnum = orchEnum;
  };

  syncFromAgyState();

  let agyDirWatcher = null;
  let debounceTimer = null;
  const triggerAgySync = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(syncFromAgyState, 15);
  };
  try {
    if (fs.existsSync(AGY_DIR)) {
      agyDirWatcher = fs.watch(AGY_DIR, (_, filename) => {
        if (!filename || filename === 'antigravity_state.pbtxt') triggerAgySync();
      });
    }
  } catch {}
  fs.watchFile(AGY_STATE_FILE, { interval: 300 }, syncFromAgyState);
  fs.watchFile(USER_CONFIG_FILE, { interval: 300 }, syncFromOrchConfig);

  cdpHook = startCdpDomHook(async (label) => {
    lastCdpLabel = label;
    await resolveAndApply(label);
  });

  const setAutoSync = async (next) => {
    autoSync = next;
    if (context.globalState) await context.globalState.update('autoSync', autoSync);
    updateStatus();
    if (autoSync) {
      lastSeenEnum = '';
      syncFromAgyState();
    }
    vscode.window.showInformationMessage(`Gemini-chan model auto-sync: ${autoSync ? 'ON' : 'OFF'}`);
  };

  const selectElement = async (el) => {
    await Promise.resolve(
      vscode.workspace.getConfiguration('workbench').update('colorTheme', el.label, vscode.ConfigurationTarget.Global)
    ).then(undefined, () => {});
  };

  context.subscriptions.push(
    statusItem,
    cdpHook,
    {
      dispose: () => {
        if (debounceTimer) clearTimeout(debounceTimer);
        if (agyDirWatcher) { try { agyDirWatcher.close(); } catch {} }
        fs.unwatchFile(AGY_STATE_FILE, syncFromAgyState);
        fs.unwatchFile(USER_CONFIG_FILE, syncFromOrchConfig);
      }
    },
    vscode.window.onDidChangeActiveColorTheme(() => {
      updateStatus();
      syncPanel();
      // No disk rewrite or window reload needed — CSS contains all 4 theme classes and hot-swaps in 0ms!
    }),
    vscode.commands.registerCommand('geminiChan.switchElement', async () => {
      const pick = await vscode.window.showQuickPick(
        ELEMENTS.map((e) => ({ label: e.label, description: `${e.symbol} · ${e.desc}`, el: e })),
        { placeHolder: 'Select Gemini-chan Element theme (instant 0ms hot-swap)' }
      );
      if (pick) await selectElement(pick.el);
    }),
    vscode.commands.registerCommand('geminiChan.toggleAutoSync', () => setAutoSync(!autoSync)),
    vscode.commands.registerCommand('geminiChan.disableAutoSync', () => setAutoSync(false)),
    vscode.commands.registerCommand('geminiChan.enableBg', async () => {
      try {
        applyPatch(context);
        await promptReload('Enabled Gemini-chan 0ms hot-swap animated backgrounds (Carbon, Neon, Helium & Hydrogen). Reload once to activate.');
      } catch (err) {
        vscode.window.showErrorMessage(`Failed to patch workbench CSS: ${err.message}`);
      }
    }),
    vscode.commands.registerCommand('geminiChan.disableBg', async () => {
      try {
        removePatch();
        await promptReload('Disabled Gemini-chan background. Reload window to apply.');
      } catch (err) {
        vscode.window.showErrorMessage(`Failed to restore workbench CSS: ${err.message}`);
      }
    }),
    vscode.commands.registerCommand('geminiChan.openPreview', () => {
      if (panel) return panel.reveal();
      panel = vscode.window.createWebviewPanel(
        'geminiChanPreview',
        'Gemini-chan Wallpaper',
        vscode.ViewColumn.One,
        { enableScripts: true, localResourceRoots: [vscode.Uri.file(path.join(context.extensionPath, 'assets'))] }
      );
      syncPanel();
      panel.webview.onDidReceiveMessage(async (msg) => {
        if (msg.type === 'mode') {
          currentMode = msg.value === 'chat' ? 'chat' : 'home';
          syncPanel();
        } else if (msg.type === 'el') {
          const el = ELEMENTS.find((e) => e.id === msg.value);
          if (el) await selectElement(el);
        }
      });
      panel.onDidDispose(() => { panel = null; });
    })
  );
}

function deactivate() {}

module.exports = {
  activate,
  deactivate,
  _test: { buildPatchCss, patchHtmlContent, resolveModelToElement, readPbtxtSelectedModel, CDP_DOM_OBSERVER_JS, MARK_RE, MARK_START }
};
