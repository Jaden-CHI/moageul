<p align="center"><img src="rhwp-studio/public/moageul.svg" width="96" alt="moageul icon"></p>

# moageul (모아글)

**Write HWP documents without Hancom Office — open, edit and save HWP/HWPX in your browser.**

moageul is a browser editor for Korean HWP and HWPX documents, for when you need to write one and have no Hancom Office — on a Mac, or a PC without it. It opens and edits HWP/HWPX, starts new documents from blank or from report, minutes and letter forms, and saves as HWP. It also summarizes documents you receive and drafts text with an on-device AI. Parsing, editing, saving and AI drafting all run inside the browser; no document is sent to a server. Built on [rhwp](https://github.com/edwardkim/rhwp), MIT licensed.

I built it because I had to write an HWP document and had nothing to write it with.

**[Try it → moonyth.app/tools/moageul](https://moonyth.app/tools/moageul)** · no install, no sign-up · desktop Chrome or Edge recommended · or install it as an app for offline use and .hwp file opening

[한국어](README.md) · **English**

![Opening a received letter, finding its requests and deadline, and opening the reply as a new document](docs/demo.gif)

*Open a received letter → find requests and the deadline → reply draft → new document. The demo runs without WebGPU, so it uses the built-in reply form, on a made-up practice letter.*

The interface and the generated text are in Korean.

## What it does

| Feature | What it does |
|---|---|
| Open, edit, save | Open HWP/HWPX, edit text, paragraphs, tables and pictures, save a copy as HWP or HWPX. Before download it re-opens the copy and compares text, objects and page layout |
| New documents and forms | Start from a blank page or a work report, meeting minutes, event plan or official letter form. Styles, official-letter numbering, find and replace with preview |
| Summarize what you receive | Lists requests, deadlines and required documents from up to 300 pages, each with its source page |
| AI draft | Drafts reports, minutes and letters with an on-device model (Qwen3-1.7B on WebGPU). The first run downloads about 1 GB |
| Reply draft | Finds the title, dates and requests in a received letter and starts the reply. Nothing is sent automatically |
| Writing review | Suggests fixes for the selected paragraph with reasons; you apply only the ones you pick |
| Navigation and fields | Jump by page, heading or bookmark; list only the empty form fields |
| Install as an app (PWA) | In Chrome or Edge, install it as an app: it opens without a network connection and opens .hwp/.hwpx files directly |

Details: [usage (Korean)](docs/usage.md) · [what works and what doesn't (Korean)](docs/supported-features.md) · [roadmap (Korean)](docs/roadmap.md)

## Relationship to rhwp

moageul is a distribution of [rhwp](https://github.com/edwardkim/rhwp) v0.9.2 (Edward Kim, MIT): it uses rhwp's engine and Studio editor and adds document-writing and office-work features on top. The document engine carries the changes in [engine/rhwp-0.9.2.patch](engine/rhwp-0.9.2.patch); bug fixes will be offered back upstream. If you only need an HWP viewer or editor, a browser extension or a VS Code extension, start with rhwp.

## Run it on your computer

Needs Node.js 22 or later.

```sh
git clone https://github.com/Jaden-CHI/moageul.git
cd moageul
npm run setup   # downloads the engine (WASM) from GitHub Releases, checks SHA-256, installs dependencies
npm run build
npm start       # http://127.0.0.1:7810
```

On macOS, `node scripts/launch.mjs` starts the server and opens the browser. The server binds to 127.0.0.1 only and answers GET/HEAD only. For development, use `npm run dev`.

To build the engine yourself, install Rust (wasm32 target) and wasm-bindgen 0.2.127, then run `scripts/build-engine.sh`. It fetches rhwp at a pinned commit and applies the patch.

## Scope and limits (0.2.0)

- Open HWP/HWPX, new documents, text editing, the existing formatting and table tools, download copies as HWP/HWPX.
- Input files up to 100 MB. That limit is not a speed guarantee for every 100 MB document.
- Saving password-protected documents is blocked, so no copy loses its password by accident.
- External AI, the hwpctrl plug-in, external web fonts and opening documents from a URL are turned off. The editor page blocks outside connections; only the draft/reply/summary worker may download model files from Hugging Face and its CDN, and it never sends your input out.
- Full compatibility with Hancom Office Hangul is not guaranteed for complex public-sector forms, nested tables, equations, objects, fonts or print layout. A loss report of zero does not mean the copy looks identical.
- Basic macOS Korean input was checked; the Windows IME has not been verified yet. On narrow screens the document page needs zooming or horizontal scrolling.

## Tests

```sh
npm test          # save failure, cancel and change-race checks
npm start         # keep running in another terminal
npm run test:e2e  # open, edit, download and re-open on the real build
npm run test:pwa  # installability, service worker, start with the server stopped (starts and stops its own server)
```

Browser tests take the Chrome location from `CHROME_PATH`. The compatibility run over 56 public documents is `npm run corpus:fetch` then `npm run test:corpus`. Reports for each verification stage are in [docs/reports/](docs/reports/) (Korean). The demo GIF is rebuilt with `scripts/make-demo.mjs` and `scripts/make-demo-gif.sh`.

## License

MIT, keeping rhwp's copyright notice. Fonts (OFL and others), the AI model (Apache-2.0) and other components follow their own licenses: [NOTICE.md](NOTICE.md) · [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

This product was developed with reference to Hancom's published HWP document format ([terms](https://www.hancom.com/support/downloadCenter/hwpOwpml)). moageul is an independent project with no affiliation to Hancom Inc.

---

Made by [Lunafrost](https://moonyth.app) · More document tools: [DocuBom](https://docubom.com) · [Lunafrost AI tools](https://moonyth.app/tools)
