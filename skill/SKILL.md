---
name: arxiv-cli
description: Fetch arXiv papers as Markdown with LaTeX math, images and tables using arxiv-cli. Use when the user wants to read, fetch, or convert arXiv papers to Markdown. Triggers include "arxiv paper", "fetch paper", "read paper", "arxiv markdown", "convert arxiv", or URLs containing "arxiv.org". Also use when searching for research papers on arXiv.
allowed-tools: Bash(arxiv-cli:*), Bash(node src/index.js:*), Read, Write, Edit
---

# arXiv Paper Fetcher (arxiv-cli)

Fetch arXiv papers as clean Markdown with LaTeX math (`$...$`, `$$...$$`), images, and tables.

## Commands

### Fetch a Paper

```bash
# In the project directory:
node src/index.js fetch <paper-id> -o <output.md>

# Or if installed globally:
arxiv-cli fetch <paper-id> -o <output.md>
```

**Arguments:**
- `paper-id` — arXiv ID like `2602.15763v2`, `1706.03762`, or full URL `https://arxiv.org/abs/2602.15763`

**Options:**
- `-o, --output <file>` — Save Markdown to file (default: stdout)
- `--no-images` — Skip image download, use remote URLs instead
- `--validate` — Check math/images/tables survived conversion
- `--html <file>` — Generate KaTeX-rendered HTML preview

**Examples:**

```bash
# Save paper as Markdown
node src/index.js fetch 2602.15763v2 -o paper.md

# Generate HTML preview with rendered math
node src/index.js fetch 2602.15763v2 --html paper.html -o paper.md

# Validate output integrity
node src/index.js fetch 2602.15763v2 -o paper.md --validate

# Use remote image URLs (no download)
node src/index.js fetch 2602.15763v2 -o paper.md --no-images
```

### Search Papers

```bash
node src/index.js search "<query>" --limit <N> --format <fmt>
```

- `--limit N` — Max results (default 10)
- `--format <fmt>` — `table` (default), `json`, `md`

```bash
node src/index.js search "large language models" -n 5 -f json
```

## Workflow Patterns

### Read a specific paper

1. Fetch the paper: `node src/index.js fetch <id> -o paper.md`
2. Read the Markdown file
3. Optionally generate HTML for visual verification: `node src/index.js fetch <id> --html paper.html`

### Search and explore a topic

1. Search: `node src/index.js search "<topic>" -n 10 -f json`
2. Present titles to user
3. Fetch selected papers

### Extract ID from URL

arXiv URLs: `https://arxiv.org/abs/<ID>` — extract the ID portion. The tool handles this automatically.

## Notes

- Only papers with arXiv HTML versions are supported (most recent papers have them)
- Math is extracted from MathML `<math alttext="...">` elements
- Images are downloaded to `./images/` by default (alongside the output file)
- The tool uses Playwright headless browser internally

## Error Handling

| Error | Cause | Fix |
|-------|-------|-----|
| "No HTML version available" | Paper has no HTML version | This paper cannot be fetched |
| Timeout | Slow network or arXiv down | Retry |
| Empty output | Page structure changed | May need code update |
