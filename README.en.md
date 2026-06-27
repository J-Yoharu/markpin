# MarkPin

**Your Markdown, local. Your AI, under control.**

MarkPin is a local-first Markdown editor with a web/PWA interface, a floating Document Picture-in-Picture mode, and an optional Chrome companion extension.

## Highlights

- Multiple local notes, folders, tags, favorites, pinned notes, archive and trash.
- CodeMirror 6 editor and sanitized Markdown preview.
- OPFS content storage with IndexedDB fallback.
- Autosave, SHA-256 revisions, local history and restore.
- Full-text search in a Web Worker.
- Responsive interface and focus mode.
- Installable offline PWA.
- Floating editable PiP window.
- Chrome Manifest V3 extension with a large/compact side panel.
- One-note-per-conversation ChatGPT sync.
- Web clipper, daily inbox, research sessions, tab workspaces and capture recipes.
- Omnibox note search with `mp`, keyboard shortcuts and developer captures.
- MarkPin → ChatGPT → reviewable action workflow.
- AI Inbox and a strict, schema-validated action protocol.
- Sensitive notes are never available to AI actions.

## Safe setup

```bash
npm run install:safe
npm run security:scripts
npm audit --audit-level=high
```

> Safe installation skips dependency lifecycle scripts and does not trigger the audit endpoint automatically. CI runs security auditing separately.

### Installation hangs

Confirm Node.js 22.12+ and npm 10.9+, remove an incomplete installation, and retry:

```bash
rm -rf node_modules
npm cache verify
npm run install:safe
```

After installation:

```bash
npm run dev
```

## Build

```bash
npm run build
npm run package:extension
```

Outputs:

```text
dist/web/
dist/extension/
dist/markpin-companion-beta.zip
```

## GitHub Pages

Push to `main`, enable **GitHub Actions** under repository Pages settings, and the included workflow will publish `dist/web`. Only `.github/workflows/pages.yml` is enabled; other workflow examples are stored under `.github/workflows-disabled/`.

## Extension beta

Build with the final GitHub Pages match pattern before uploading to the Chrome Web Store:

```bash
MARKPIN_DEFAULT_URL="https://YOUR_USER.github.io/YOUR_REPOSITORY/" \
MARKPIN_WEB_MATCH="https://YOUR_USER.github.io/YOUR_REPOSITORY/*" npm run build:extension
npm run package:extension
```

See the Portuguese README and the `docs/` directory for the complete specification.


## Companion installation link

The extension source is included in [`apps/extension`](apps/extension). Set the unlisted Chrome Web Store URL during the web build:

```env
VITE_COMPANION_URL=https://chromewebstore.google.com/detail/markpin-companion/EXTENSION_ID
```

For GitHub Pages, add `VITE_COMPANION_URL` as an Actions repository variable. See [`apps/extension/README.md`](apps/extension/README.md) and [`docs/COMPANION_INSTALLATION.md`](docs/COMPANION_INSTALLATION.md).

The web app now includes a persistent compact icon sidebar, larger controls, light/dark themes, folder and tag autocomplete, and note search/navigation inside the floating Picture-in-Picture window.
