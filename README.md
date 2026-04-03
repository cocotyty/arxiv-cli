# arxiv-cli

Fetch arXiv papers as clean Markdown with LaTeX math, images, and tables.

Powered by [cheerio](https://github.com/cheeriojs/cheerio) server-side HTML parsing and [turndown](https://github.com/mixmark-io/turndown) HTML-to-Markdown conversion.

## Features

- **LaTeX Math** — Inline `$...$` and block `$$...$$` math extracted from arXiv's MathML
- **Images** — Downloaded locally or resolved to absolute URLs
- **Tables** — Converted to Markdown pipe tables
- **Citations** — Cleaned from `[1](url)` to `[1]`, collapsed multi-citations
- **HTML Preview** — Generate standalone HTML with [KaTeX](https://katex.org/) rendering
- **Validation** — Verify math, images, tables survive the conversion pipeline
- **No Browser Required** — Pure server-side HTML parsing, no Puppeteer/Playwright

## Install

```bash
# Clone and install
git clone https://github.com/cocotyty/arxiv-cli.git
cd arxiv-cli
npm install

# Or use directly with npx (after publishing to npm)
npx arxiv-cli fetch 2602.15763v2 -o paper.md
```

## Usage

### Fetch a paper

```bash
# Print Markdown to stdout
node src/index.js fetch 2602.15763v2

# Save to file
node src/index.js fetch 2602.15763v2 -o paper.md

# Generate HTML preview with KaTeX rendering
node src/index.js fetch 2602.15763v2 --html paper.html

# Validate output integrity
node src/index.js fetch 2602.15763v2 -o paper.md --validate

# Use remote image URLs instead of downloading
node src/index.js fetch 2602.15763v2 -o paper.md --no-images

# Use cached HTML (faster for repeated fetches)
node src/index.js fetch 2602.15763v2 -o paper.md --cache

# Accepts full arxiv URLs too
node src/index.js fetch https://arxiv.org/abs/2602.15763v2 -o paper.md
```

### Search papers

```bash
# Search by keywords
node src/index.js search "transformer attention"

# Limit results
node src/index.js search "large language models" -n 5

# Output formats: table (default), json, md
node src/index.js search "diffusion models" -f json
node src/index.js search "graph neural network" -f md
```

## How It Works

1. Fetch the arXiv HTML version (`https://arxiv.org/html/<ID>`) via HTTP
2. **cheerio** parses the HTML server-side and replaces MathML `<math>` elements with text keys stored in a lookup table
3. **turndown** converts the cleaned HTML to Markdown
4. **Post-processing** restores math from the lookup table as `$...$` / `$$...$$` delimiters, cleans citations, resolves image URLs
5. Optional **HTML preview** uses KaTeX auto-render for beautiful math display

### Why the math key approach?

arXiv HTML stores LaTeX in `<math alttext="...">` MathML elements. Turndown's custom rules for `<math>` are unreliable — it may escape, mangle, or drop content. By replacing math with short alphanumeric keys before turndown runs, the LaTeX survives untouched in a lookup table. Post-processing then converts keys to `$...$` / `$$...$$` delimiters.

## Requirements

- Node.js >= 16
- No browser binary needed

## Disclaimer

**This project is entirely AI-generated.** It is NOT intended for production use. Use it for personal entertainment and learning only.

- **No warranty** — The software is provided "as is" without any guarantees. It may produce incorrect, incomplete, or broken output. Use at your own risk.
- **No responsibility** — The author is NOT responsible for any issues, data loss, or damage caused by this tool.
- **No Pull Requests** — This project does not accept pull requests. If you find a bug, fix it yourself in your own fork.
- **Not production-ready** — Error handling is minimal, edge cases are everywhere, and the code quality reflects the fact that an AI wrote it in an afternoon.

If you need a reliable arXiv tool for serious work, look elsewhere.

## License

[MIT](LICENSE)
