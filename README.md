# Knowledge bases

A local knowledge-base plugin for DeepSeek Harness.

## Installation

Requires DeepSeek Harness `^0.4.0-rc.1`.

```sh
dsh plugin --profile desktop add github:Stontar/dsh-knowledge-base
```

Or install a local checkout with **Plugins → Add plugin** in the desktop app.

## Features

- Multiple knowledge bases, each with a name, description, and any number of TXT, Markdown, HTML, DOCX, DOC, PDF, and EPUB documents.
- A **知识库 / Knowledge bases** entry in the sidebar panel list for creating, editing, and deleting bases and adding or removing documents.
- A **知识库 / Knowledge base** command in the composer `+` menu (and after typing `/`) that mounts one or more bases on the current session. A persistent bar above the composer always shows whether any base is mounted, lists every mounted base with its document count, and provides per-base remove buttons and a manage action.
- Prompt-time retrieval: a small base is injected in full; larger bases contribute the passages most relevant to the current question under a shared configurable character budget. The `knowledge_base_search` tool gives the model deeper on-demand search across all mounted bases.
- **导出全部 / Export all** writes all bases into one JSON archive; **导入知识库文件 / Import archive** merges an archive by base ID (same ID replaces, new ID adds).
- Archives are limited to 512 MB of combined text and metadata. Import uses a streaming route and confirms before replacing bases with the same ID, so a self-exported archive within that limit can be imported back.

## Data and limitations

- Data is stored locally at `.dsh/knowledge-base/store.json` in the DSH home, or under `knowledge-base/store.json` in `DSH_PROFILE_DIR` when the Host process provides that variable.
- Archives preserve extracted text and metadata, not the original binary files or embedded images.
- Scanned/image-only PDFs have no OCR. Encrypted or damaged documents fail per file and are reported in the panel.
- Each file is limited to 20 MB and 4,000,000 extracted characters. Up to 10 knowledge bases can be mounted on one session.
- Uninstalling the plugin does not delete the stored knowledge bases; reinstalling or another plugin can read the same store.

## Developer notes

The Host half (`index.js`, `lib/`) registers authenticated CRUD and streaming-archive Fetch routes, a dynamic `systemPrompt.context`, a pre-step query tracker, and an optional model tool. The Client half (`client.js`) registers only DSH slots and a client command; it does not import Harness Client packages.
