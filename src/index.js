#!/usr/bin/env node

const { program } = require("commander");
const path = require("path");
const fs = require("fs");
const { search } = require("./search");
const { fetchPaper } = require("./fetch");
const { validateMd } = require("./validate");
const { generatePreviewHtml } = require("./html");

program
  .name("arxiv-cli")
  .description("Fetch arXiv papers as Markdown with LaTeX math, images & tables")
  .version("1.0.0");

program
  .command("search")
  .description("Search arXiv papers (API with web scrape fallback)")
  .argument("<query>", "Search keywords")
  .option("-n, --limit <number>", "Max results", "10")
  .option("-f, --format <fmt>", "Output format: json, table, md", "table")
  .action(async (query, opts) => {
    try {
      const results = await search(query, parseInt(opts.limit));
      outputResults(results, opts.format);
    } catch (e) {
      console.error("Error:", e.message);
      process.exit(1);
    }
  });

program
  .command("fetch")
  .description("Fetch an arXiv paper as Markdown (requires HTML version)")
  .argument("<id>", "arXiv paper ID, e.g. 1706.03762 or full URL")
  .option("-o, --output <file>", "Save Markdown to file")
  .option("--no-images", "Skip downloading images (use remote URLs instead)")
  .option("--cache", "Use cached HTML (faster, for testing)")
  .option("--validate", "Validate output integrity")
  .option("--html <file>", "Generate KaTeX-rendered HTML preview")
  .action(async (id, opts) => {
    try {
      const paperId = extractId(id);
      const md = await fetchPaper(paperId, {
        downloadImages: opts.images,
        outputDir: opts.output ? path.dirname(opts.output) : null,
        useCache: opts.cache || false,
      });

      if (opts.output) {
        fs.writeFileSync(opts.output, md, "utf-8");
        console.error("Saved to " + opts.output);
      } else if (!opts.html) {
        console.log(md);
      }

      if (opts.validate) {
        const report = validateMd(md);
        if (report.ok) {
          console.error(
            "Validation OK: " +
              report.mathInline + " inline math, " +
              report.mathBlock + " block math, " +
              report.tables + " tables, " +
              report.images + " images, " +
              report.headings + " headings"
          );
        } else {
          console.error("Validation ISSUES: " + report.issues.join("; "));
          process.exit(2);
        }
      }

      if (opts.html) {
        const html = generatePreviewHtml(md, paperId);
        fs.writeFileSync(opts.html, html, "utf-8");
        console.error("HTML preview saved to " + opts.html);
      }
    } catch (e) {
      console.error("Error:", e.message);
      process.exit(1);
    }
  });

program.parse();

function extractId(input) {
  if (input.includes("arxiv.org")) {
    const m = input.match(/(\d{4}\.\d{4,5}(v\d+)?)/);
    if (m) return m[1];
  }
  return input;
}

function outputResults(results, fmt) {
  if (fmt === "json") {
    console.log(JSON.stringify(results, null, 2));
    return;
  }
  if (fmt === "md") {
    console.log("# arXiv Search Results (" + results.length + " papers)\n");
    for (const r of results) {
      console.log("## [" + r.title + "](https://arxiv.org/abs/" + r.id + ")");
      console.log("- **ID**: " + r.id);
      console.log("- **Authors**: " + r.authors);
      console.log("- **Published**: " + r.published);
      if (r.abstract) console.log("- **Abstract**: " + r.abstract.slice(0, 200) + "...");
      console.log();
    }
    return;
  }
  for (const r of results) {
    console.log(r.id + "  " + r.title);
    console.log("  Authors: " + r.authors);
    console.log("  Published: " + r.published);
    if (r.abstract) console.log("  Abstract: " + r.abstract.slice(0, 150) + "...");
    console.log();
  }
}
