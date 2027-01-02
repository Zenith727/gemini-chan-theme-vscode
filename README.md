# Gemini-chan Elements — Antigravity IDE / VS Code Extension

IDE support of [OrangeOrcaDraws/gemini-chan-theme: Gemini-chan Elements — Carbon, Neon & Helium animated UI theme trilogy for Google Antigravity](https://github.com/OrangeOrcaDraws/gemini-chan-theme) — adds animated SVG wallpapers and matching color themes for **Carbon**, **Neon**, **Helium**, and **Hydrogen**, plus automatic 0 ms hot-swap theme switching when you change models in Antigravity IDE.

---

## Included Themes

| Element | Theme Name | Model Mapping | Style |
| --- | --- | --- | --- |
| `06 C` | `Gemini · Carbon` | Gemini Carbon, Gemini Argon, Orchestrator (Carbon) | Dark · Graphene & warm gold |
| `10 Ne` | `Gemini · Neon` | Gemini Neon, Orchestrator (Neon) | Dark · 640 nm crimson-coral & violet |
| `02 He` | `Gemini · Helium` | Gemini Helium | Light · Ice-blue & 587.6 nm gold |
| `01 H` | `Gemini · Hydrogen` | Gemini Hydrogen | Dark · Deep teal-aqua |

---

## Installation

### Option 1: Install from `.vsix` (Recommended)

1. Download `gemini-chan-theme-vscode-2.0.3.vsix` from [Releases](https://github.com/Zenith727/gemini-chan-theme-vscode/releases).
2. Open Antigravity IDE (or VS Code).
3. Open the **Extensions** view (`Ctrl+Shift+X`).
4. Click the **`...`** menu at the top-right of the Extensions panel → **Install from VSIX...**
5. Select `gemini-chan-theme-vscode-2.0.3.vsix`.
6. Open the Command Palette (`Ctrl+Shift+P`), run **`Gemini-chan: Enable Live Background`**, and click **Reload Window**.

### Option 2: Manual Local Folder Install

1. Copy the `gemini-chan-theme-vscode` folder to:
   ```text
   %USERPROFILE%\.antigravity-ide\extensions\local-fork.gemini-chan-theme-vscode-2.0.3
   ```
2. Reload Antigravity IDE (`Ctrl+Shift+P` → **Developer: Reload Window**).
3. Run **`Gemini-chan: Enable Live Background`** (`Ctrl+Shift+P`) and click **Reload Window**.

---

## Usage & Commands (`Ctrl+Shift+P`)

- **`Gemini-chan: Enable Live Background`** — Patches the workbench stylesheet, copies the animated SVG wallpapers into the IDE workbench directory, and enables 0 ms hot-swapping across all 4 themes. Reload Window once after running.
- **`Gemini-chan: Disable Live Background`** — Cleanly removes the workbench CSS patch and deletes the copied `gemini-chan` workbench assets.
- **`Gemini-chan: Switch Element`** *(also clickable on the bottom-right status bar)* — Manually switch between Carbon, Neon, Helium, and Hydrogen.
- **`Gemini-chan: Toggle Auto-Sync with Active Gemini Model`** — Turns automatic model-to-theme syncing ON or OFF (`⚡` indicator in the status bar).
- **`Gemini-chan: Disable Auto-Sync (Stop Auto-Switch)`** — Explicitly turns automatic theme switching OFF so the current theme stays locked.
- **`Gemini-chan: Open Animated Wallpaper Preview`** — Opens a preview tab for any element's Home or Chat wallpaper.

---

## Automatic Model Sync

When Auto-Sync (`⚡`) is enabled, the extension detects model changes automatically from:

1. **`~/.gemini/antigravity/antigravity_state.pbtxt`** (`last_selected_agent_model`) — switches themes immediately when you pick a model in the dropdown.
2. **`~/.gemini/config/config.json`** (`userSettings.orchestratorModel`) — switches themes when you change the Orchestrator planner model in settings.
3. **Optional CDP DOM Hook** *(for distinguishing `Orchestrator (Carbon)` vs `Orchestrator (Neon)` when `pbtxt` writes `M537` for both)*:
   - Add `--remote-debugging-port=9222` to your Antigravity IDE shortcut Target:
     ```text
     "%LOCALAPPDATA%\Programs\Antigravity IDE\Antigravity IDE.exe" --remote-debugging-port=9222
     ```
   - Restart Antigravity IDE. You can customize the port via `"geminiChan.cdpPort"` in `settings.json` (default: `9222`).
   - *Note:* `--remote-debugging-port` exposes local Chrome DevTools access on `127.0.0.1` to other local processes; only enable it if you need Orchestrator Carbon vs Neon detection.

---

## File Locations

- **Installed extension:** `%USERPROFILE%\.antigravity-ide\extensions\local-fork.gemini-chan-theme-vscode-2.0.3\`
- **Runtime workbench assets:** `%LOCALAPPDATA%\Programs\Antigravity IDE\resources\app\out\vs\workbench\gemini-chan\`

---

## Troubleshooting & Uninstall

- **Wallpaper disappeared after an Antigravity IDE update:** IDE updates overwrite `workbench.desktop.main.css`. Run **`Gemini-chan: Enable Live Background`** and click **Reload Window**.
- **"Installation appears to be corrupt" banner:** Expected when patching workbench CSS; you can dismiss it with the gear icon → *Don't Show Again*.
- **Clean uninstall:** Run **`Gemini-chan: Disable Live Background`** first, reload the window, then uninstall the extension from the Extensions view.
- **Run self-tests (from source folder):** `node test.js`
