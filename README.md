# 📝 Markdown to PDF Resume Generator

A premium, high-fidelity, client-side Markdown resume generator. Design and write your resume using simple Markdown and customize its layout, typography, and color schemes in real-time. Export vector-perfect, ATS-friendly A4 PDFs with zero server-side dependencies.

🚀 **Live Site:** [victor-go.github.io](https://victor-go.github.io/)

---

## ✨ Features

- 🖋️ **Interactive Markdown Editor:** Real-time side-by-side editing and rendering using split panel resizers.
- **LaTeX formulas:** Use `$E = mc^2$` inline or `$$ ... $$` for display equations (also supports multiline blocks). KaTeX styles and fonts are bundled for preview and PDF printing. Invalid formulas remain visible without breaking the rest of the document. Supported syntax follows [KaTeX](https://katex.org/docs/supported.html).
- 🎨 **Deep Customization Sidebar:**
  - Font choices (Outfit, Roboto, Lora, Merriweather, Open Sans, JetBrains Mono, Source Code Pro, and system defaults).
  - Component-specific sizing sliders (H1, H2, H3, H4, H5, H6, Body/Paragraph).
  - Tri-state toggle controllers for font weights (Bold) and styles (Italic).
  - Pre-selected color theme swatches (Royal Sapphire, Emerald Forest, Sunset Bronze, Slate Steel, etc.) plus custom hex overrides.
- 🖨️ **100% Vector Native Printing (`window.print()`):**
  - Fully ATS-friendly selectable text rendering.
  - Absolute CJK character rendering accuracy on all system decoders.
- 💾 **Local Storage Backup & Auto-Save:**
  - Configuration settings and resume markups save automatically as you type.
  - Infinite slot backups using `localStorage` API, with name overwrite checking and recovery controls.
  - Custom filename exports for Markdown (`.md`).
- ☁️ **Google Drive Sync:**
  - Optional, user-authorized backups of saved resume slots to Google Drive's private `appDataFolder`.
  - Saving, overwriting, or deleting a resume automatically synchronizes changes, including deletion tombstones, across connected devices.
  - OAuth tokens are cached locally with an expiry timestamp and silently refreshed five minutes before Google expiry when possible.
- 🌐 **12-Language Multilingual UI:** Fully localized in English, Simplified Chinese, Traditional Chinese (`zh-tw`), French, German, Italian, Spanish, Portuguese, Japanese, Korean, Russian, and Ukrainian.
- 🔒 **Privacy First:** No advertising trackers or proprietary backend. Resume data remains in browser storage by default; Google Drive backup is optional, user-authorized, and stored only in the user's private Drive application-data area. We use Google Analytics for aggregate usage measurement; see the privacy policy for details.

---

- **Framework:** React 19 + TypeScript 6
- **State Management:** Zustand (decoupled stores and persistence layers)
- **Build Tool:** Vite 8 (Ultra-fast Hot Module Replacement)
- **Markdown Compiler:** Marked.js (Speed-oriented parser)
- **PDF Engine:** Browser-native print engine (100% vector, ATS-friendly A4 PDFs)
- **Icons:** Lucide React
- **Testing:** Vitest + React Testing Library (30+ automated tests verifying editor find/replace, custom styles, language fallback logic, and happy-path integration)
- **Formatting & Verification:** Husky + Lint-staged + Oxlint (extremely fast static analyzer)

---

## 💻 Local Setup & Development

### 1. Prerequisites
Ensure you have [Node.js](https://nodejs.org/) installed (LTS version recommended).

### 2. Installation
Clone the repository and install all required packages:
```bash
git clone https://github.com/Victor-Go/Victor-Go.github.io.git
cd Victor-Go.github.io
npm install
```

### 3. Start Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

### 4. Running Tests
Run tests in watch mode:
```bash
npm run test
```
Or run the full test suite once:
```bash
npm run test:run
```

### 5. Build Production Bundle
```bash
npm run build
```
Vite will compile and compress static assets into the `dist/` directory.

---

## 🖨️ PDF Printing Guide

To export the cleanest A4 PDF from your browser:
1. Click the **Print PDF** action button.
2. In the browser print dialog:
   - **Destination:** Set to **Save as PDF** or **Microsoft Print to PDF**.
   - **Layout:** **Portrait**.
   - **Paper Size:** **A4** (highly recommended).
   - **Margins:** Set to **None** (the page's print media queries automatically inject custom 12mm bounds).
   - **Options:** Enable **Background graphics** to preserve the custom theme colors.
3. Click **Save**.

---

## ☁️ Google Drive Sync

1. Open **Manage Saved Resumes** and select **Connect Google Drive**.
2. Complete the Google authorization flow. Resume backups are stored in Google Drive's private application-data area and are not visible as ordinary Drive files.
3. Save, overwrite, or delete a resume slot to synchronize the change automatically. The app reuses a valid cached token or attempts a silent refresh before Google expiry; you can also select **Sync** to run a manual backup.
4. Select **Disconnect** to remove the local connection and cached authorization token.

The app is local-first: local backups remain available offline and Google Drive sync is optional. If Google cannot renew authorization silently, the app does not open a popup automatically; use **Sync** to authorize again.

---

## 🔐 /cipher Encryption Tool

`/cipher/` is a standalone page (same origin, separate code, storage and analytics) for encrypting text:

- **Password:** Argon2id (64 MiB, 3 passes, run in a Web Worker) → AES-256-GCM.
- **Key exchange:** X-Wing hybrid post-quantum KEM (X25519 + ML-KEM-768) → HKDF-SHA256 → AES-256-GCM. Tabs: generate keys, encrypt, decrypt.
- **Files:** one or several files per `.efile`. Several are first packed into a stored zip (marked `application/x-efile-bundle` inside the encrypted metadata), and that single archive is encrypted. On decrypt every previewable image, video and PDF is listed with its own download button, the other files are counted ("another n files can't be previewed") and listed, and "Download all" at the top saves the whole set as a zip.

The page does not store or upload your content, and closing it clears everything. It writes no cookies and uses no browser storage, does not upload plaintext or keys, and clears its state on page hide, bfcache restore, ten minutes of inactivity (a switch, on by default, can turn this off), or via the clear button. Copying is manual only; the page writes to the clipboard but never reads it, and does not clear it afterwards. A same-origin worker script may load on first password use. Clipboard history, browser extensions, AI side panels and screen recorders are outside its control; use a private window. See [ARCHITECTURE.md](ARCHITECTURE.md#-cipher-encryption-tool) for the threat model.

## 🔎 /scan Bitcoin Lookup

`/scan/` looks up a transaction hash, a public key (compressed or uncompressed) or a mainnet address. A public key is turned into its standard addresses locally (P2PKH, P2SH-P2WPKH, P2WPKH, key-path Taproot) and each is looked up.

A lookup cannot be fully private: the hash or derived addresses go to the third-party Esplora API at `mempool.space` (`blockstream.info` if it is down), which sees the query and your IP. The page itself sends nothing to this site, writes no cookies and uses no browser storage, sends requests without cookies or referrer, caches nothing, validates every response before rendering it, and clears its state on page hide, bfcache restore, five minutes of inactivity, or via the clear button. Its CSP allows connections to those two hosts only; `src/scan/__tests__/build.guard.test.ts` enforces this. Use Tor Browser or a trusted VPN to hide your IP, or run your own node for no leakage at all.

## #️⃣ /hash Hash Calculator

`/hash/` hashes typed text (UTF-8) or a chosen file (up to 200 MB) entirely in the browser, with the same strict no-network CSP as `/btc/`. Algorithms: MD5, SHA-1, SHA-224/256/384/512, SHA-512/256, SHA3-224/256/384/512, Keccak-256, RIPEMD-160, BLAKE2b, BLAKE2s and BLAKE3 (all from `@noble/hashes`). MD5 and SHA-1 are broken for security purposes; use them only for integrity checks or legacy comparison.

## 🎲 /random Random Generator

`/random/` generates random values entirely in the browser with `crypto.getRandomValues`, with the same strict no-network CSP as `/btc/`: random bytes of 64–512 bits (or any multiple of 8 up to 8192) as hex, Base64, Base64URL, Base32 or Base58; UUID v4; and passwords from selectable character sets (drawn without modulo bias). Up to 100 at a time. Nothing is stored; results are cleared by the same triggers as `/hash/`.

## 🗜️ /pack Pack and Encrypt

`/pack/` compresses files into a zip, optionally with AES-256 encryption (WinZip AES, AE-2), entirely in the browser, with the same strict no-network CSP as `/btc/`. An encrypted zip opens with the password in 7-Zip, WinZip and Keka (not in the Windows Explorer or the macOS Finder); without encryption the result is an ordinary zip any system opens. Files can be chosen, dropped or pasted, and the list shows what will be packed. Compression level: store only, fast, normal or maximum (deflate through `fflate`); a file that does not get smaller is stored. The unpack tab opens AES-encrypted zips and plain zips made by Windows or macOS (folders and `__MACOSX` copies are skipped; names in GBK are read) and offers the files one by one, never as another archive. File names are not encrypted (a limit of the zip format); rar cannot be created. Up to 512 MB per run, because everything is handled in memory.

## 📄 /pdf PDF Tools

`/pdf/` works on PDF files entirely in the browser; files are never uploaded. Its CSP is the `/hash/` one except `connect-src 'self'`, which lets pdf.js load its CMaps (CJK text), standard fonts, JPEG 2000 decoder and ICC profile from `public/pdf/pdfjs/` (copied from `node_modules/pdfjs-dist`; refresh them when upgrading `pdfjs-dist`). The first tool converts a PDF to PNG or JPG images (1×–3× resolution, optional page range, password-protected PDFs supported; drop a file anywhere on the page, as in /cipher). One image downloads directly; several are bundled into a stored (uncompressed) `.zip` built in the page. PDFs exported from the main page's Print PDF embed their fonts (Playfair Display, Lora, Merriweather, Inter, Outfit, Roboto, Open Sans, Fira Code, JetBrains Mono, Source Code Pro, KaTeX, CJK), so they render as printed.

### Dependencies and licenses (pinned, no `^`)

| Package | Version | License |
| --- | --- | --- |
| `@noble/post-quantum` | 0.7.1 | MIT |
| `@noble/hashes` | 2.4.0 | MIT |
| `pdfjs-dist` (/pdf rendering) | 5.4.149 | Apache-2.0 |
| `@scure/bip39` | 2.4.0 | MIT |
| `@noble/ciphers` (/pack AES) | 2.4.0 | MIT |
| `fflate` (/pack deflate) | 0.8.4 | MIT |
| `dompurify` (main site Markdown sanitizing) | 3.4.17 | MPL-2.0 OR Apache-2.0 (dual; used under Apache-2.0, compatible with MIT) |

`@noble/post-quantum` ships X-Wing as `ml_kem768_x25519`; the crypto layer is validated against the official X-Wing test vectors.

---

## 📝 License

Distributed under the MIT License. See [LICENSE](LICENSE) for more details.
Created with 💜 by [Victor-Go](https://github.com/Victor-Go).
