# Structured practice content

This generator uses the project’s HSK 1–4 vocabulary and reading staging files.
It creates five questions per level for each of four formats. Each listening
sentence has one synthetic Mandarin WAV shared by its fill and ordering
questions. No external speech service is called.

## Reproduce

Run from the repository root with Node.js 20 or later.

```powershell
npm.cmd ci --prefix scripts/practice-content --ignore-scripts --no-audit --no-fund
node scripts/practice-content/generate.mjs --dry-run
node scripts/practice-content/generate.mjs --write
npm.cmd test --prefix scripts/practice-content
node scripts/practice-content/generate.mjs --check
```

The pinned eSpeak NG WASM package is used only during generation. Its package
license is GPL-3.0-or-later. The package itself is not bundled with the app.
Review the source content rights and synthetic pronunciation before publishing.

## Import and review

In the question bank import dialog, select **Tải bộ bài HSK 1–4 có sẵn**.
Alternatively, upload `data/practice-generated/v1/import.json`. Preview and validate the items, then
import them as drafts through the authenticated content-management workflow.
Review each question and its audio before publishing. Reimporting uses the
question bank’s duplicate detection.

`questions.json` records source file indices, transcripts, synthesis settings
and WAV hashes. The audio files live in
`Fontend/public/audio/generated-practice/v1`. The staging materials include
AI-assisted content and do not constitute human academic approval. Importing
does not grant approval or publish content automatically.
