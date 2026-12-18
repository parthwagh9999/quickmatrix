# QuickMatrix — Offline Tab, Wi-Fi & Timestamp QR Studio

> Turns your active tab, custom text, or Guest Wi-Fi into a crisp, scannable QR code in 1 click—100% offline with zero external APIs.

**Manifest V3 (`v1.0.0`)** · Local-First · Zero Login · Zero Tracking

![QuickMatrix Preview](docs/preview.png)

## What It Can Do (Screenshots)

| 1. URL Clean & Live QR Matrix | 2. Custom Link & PNG/SVG Export |
| :---: | :---: |
| ![1. URL Clean & Live QR Matrix](docs/01-overview.png)<br>_Strips tracking params automatically and builds sharp offline QR codes._ | ![2. Custom Link & PNG/SVG Export](docs/02-action.png)<br>_Zero-dependency encoder supporting long UTF-8 URLs & instant downloads._ |

| 3. Wi-Fi Credentials QR Mode | 4. Epoch Timestamp Utility |
| :---: | :---: |
| ![3. Wi-Fi Credentials QR Mode](docs/03-controls.png)<br>_Generate scannable WPA/WEP guest Wi-Fi join QR codes completely offline._ | ![4. Epoch Timestamp Utility](docs/04-result.png)<br>_Convert Unix timestamps to ISO/local dates alongside Reset controls._ |

## Overview
100% offline scannable QR codes for your current tab, custom text, or Guest Wi-Fi. Built using `Toolbar Action Popup` with `chrome.storage.local` persistence and zero external dependencies.

## Features
- Pure bundled ISO/IEC 18004 Byte-mode QR encoder (Versions 1–20, ECC L/M/Q/H, full 8-mask penalty evaluation, explicit capacity guard)
- Custom Foreground & Background colors with guaranteed quiet-zone stage
- Active Tab URL auto-fill + 1-click Strip Tracking Params (with Undo Strip) + Reset to Active Tab
- Dedicated Guest Wi-Fi QR generator (`WPA/WPA2`, `WEP`, `Open`, `Hidden SSID`, Show/Hide password) & Timestamp QR mode (`ISO`, `Local`, `Unix`)
- 1-click Copy PNG, Download PNG, and Download Vector SVG

## Reset & Data Controls
Dedicated recovery and reset actions are built into the UI so you can clear state cleanly at any point:

- `Reset`
- `Undo Strip`
- `Clear`

## Permissions & Privacy
**Permissions declared in `manifest.json`:** `activeTab, clipboardWrite`

- **`activeTab`**: Grants temporary access to the currently active tab solely upon explicit toolbar or shortcut invocation.
- **`clipboardWrite`**: Copies formatted text, citations, markdown, or images cleanly to the system clipboard.

All data stays inside your browser profile. See [PRIVACY.md](PRIVACY.md).

## Install Locally (Developer Mode)
1. Clone or download this repository:
   ```bash
   git clone https://github.com/parthwagh9999/quickmatrix.git
   ```
2. Open Chrome and go to `chrome://extensions`.
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the cloned `quickmatrix` folder.

## Project Structure
```text
quickmatrix/
.gitignore
LICENSE.md
PRIVACY.md
README.md
manifest.json
docs/
  preview.png
  01-overview.png
  02-action.png
  03-controls.png
  04-result.png
icons/
  icon128.png
  icon16.png
  icon48.png
popup/
  popup.css
  popup.html
  popup.js
utils/
  qr_matrix.js
```

## License
Source-Available for **Personal, Non-Commercial Use Only**. See [LICENSE.md](LICENSE.md).
