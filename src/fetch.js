const { fetch } = require("./http");
const cheerio = require("cheerio");
const TurndownService = require("turndown");
const path = require("path");
const fs = require("fs");
const os = require("os");

const ARXIV_HTML_BASE = "https://arxiv.org/html/";
const CACHE_DIR = path.join(os.tmpdir(), "arxiv-cli-cache");

const mathStore = new Map();
let mathStoreIdx = 0;

function setupTurndown() {
  const td = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
  });
  const images = [];
  let imgIdx = 0;

  td.addRule("figure", {
    filter: "figure",
    replacement: function (_content, node) {
      const img = node.querySelector("img");
      if (!img) return "";
      const src = img.getAttribute("src");
      if (!src) return "";
      const capEl =
        node.querySelector("figcaption") || node.querySelector(".ltx_caption");
      let caption = capEl
        ? capEl.textContent.trim()
        : img.getAttribute("alt") || "";
      caption = caption.replace(/^Figure\s*\d+\s*:\s*/i, "");
      caption = caption.replace(/^Table\s*\d+\s*:\s*/i, "");
      const idx = imgIdx++;
      images.push({ src, alt: caption, idx });
      return "\n\n![{FIG_ALT_" + idx + "}]({IMG_PLACEHOLDER_" + idx + "})\n\n";
    },
  });

  td.addRule("table", {
    filter: function (node) {
      if (node.nodeName !== "TABLE") return false;
      const cls = node.className || "";
      return !cls.includes("ltx_equation");
    },
    replacement: function (content, node) {
      try {
        const rows = Array.from(node.querySelectorAll("tr"));
        if (rows.length === 0) return content;
        const data = rows.map(function (row) {
          return Array.from(row.querySelectorAll("th, td")).map(function (c) {
            return c.textContent.replace(/\n/g, " ").replace(/\|/g, "\\|").trim();
          });
        });
        if (data.length === 0 || data[0].length === 0) return content;
        const header = data[0];
        const body = data.slice(1);
        const sep = header.map(function () { return "---"; });
        const lines = ["| " + header.join(" | ") + " |", "| " + sep.join(" | ") + " |"];
        for (let i = 0; i < body.length; i++) lines.push("| " + body[i].join(" | ") + " |");
        return "\n\n" + lines.join("\n") + "\n\n";
      } catch (_e) { return content; }
    },
  });

  return { td, images };
}

function unescapeMathTex(tex) {
  return tex
    .replace(/\\\\/g, "\\")
    .replace(/\\_/g, "_")
    .replace(/\\\*/g, "*")
    .replace(/(?<!\\)%[ \t]*\n?[ \t]*/g, "");
}

function resolveMathKeys(text) {
  const replacements = [];
  mathStore.forEach(function (val, key) {
    if (!text.includes(key)) return;
    const tex = unescapeMathTex(val.tex).trim();
    if (val.display === "BLOCK") {
      replacements.push({ key, value: "\n\n$$" + tex + "$$\n\n" });
    } else {
      replacements.push({ key, value: "$" + tex + "$" });
    }
  });
  replacements.sort(function (a, b) { return b.key.length - a.key.length; });
  for (const r of replacements) {
    text = text.split(r.key).join(r.value);
  }
  return text;
}

function cleanCitations(md) {
  md = md.replace(/\[(\d+)\]\([^)]*\)/g, "[$1]");
  md = md.replace(/\\\[([\d,\s]+?)\\\]/g, function (_m, inner) {
    return "[" + inner.replace(/\s/g, "") + "]";
  });
  md = md.replace(/\[(\d+)\],\s*\[(\d+)\]/g, "[$1,$2]");
  md = md.replace(/\[(\d+(?:,\d+)*)\],\s*\[(\d+)\]/g, "[$1,$2]");
  md = md.replace(/\[\[([\d,]+)\]\]/g, "[$1]");
  md = md.replace(/\\\]/g, "]");
  md = md.replace(/\\\[/g, "[");
  return md;
}

function cleanNoise(md) {
  md = md.replace(/Report issue for preceding element/gi, "");
  md = md.replace(/\\titlefont\b/g, "");
  md = md.replace(/\\abscontent\b/g, "");
  md = md.replace(/\d*footnotetext:\s*/g, "");
  md = md.replace(/\\[a-zA-Z]+font(?:family)?\b/g, "");
  md = md.replace(/\\normalfont\b/g, "");
  md = md.replace(/\\textbf\{([^}]*)\}/g, "**$1**");
  md = md.replace(/\\textit\{([^}]*)\}/g, "*$1*");
  md = md.replace(/\\emph\{([^}]*)\}/g, "*$1*");
  return md;
}

function preprocessHtml(html) {
  const $ = cheerio.load(html);
  const article = $("article.ltx_document");
  if (article.length === 0) return null;

  mathStore.clear();
  mathStoreIdx = 0;

  const mathReplacements = [];
  article.find("math").each(function () {
    const m = $(this);
    let tex = m.attr("alttext") || "";
    if (!tex) {
      const ann = m.find('annotation[encoding="application/x-tex"]');
      tex = ann.length ? ann.text() : m.text();
    }
    tex = tex.trim();
    if (!tex) return;
    const isBlock = m.attr("display") === "block";
    const parentEq =
      m.closest(".ltx_equation.ltx_eqn_block").length > 0 ||
      m.closest(".ltx_equationgroup").length > 0;
    const display = (isBlock || parentEq) ? "BLOCK" : "INLINE";
    const key = "ARXMATH" + (mathStoreIdx++) + "X";
    mathStore.set(key, { tex, display });
    mathReplacements.push({ el: m, key });
  });

  for (const item of mathReplacements) {
    item.el.replaceWith(item.key);
  }

  [".ltx_authors", ".ltx_bibliography", ".ltx_pagination", ".ltx_page_footer", ".ltx_dates", "button"]
    .forEach(function (sel) { article.find(sel).remove(); });

  article.find(".ltx_abstract h6, .ltx_abstract .ltx_title_abstract").remove();
  article.find("h1.ltx_title_document, h1.ltx_title").remove();

  article.find(".ltx_eqn_cell").each(function () {
    const el = $(this);
    const cls = el.attr("class") || "";
    if (!cls.includes("ltx_align")) el.remove();
  });

  return article.html() || $.html(article);
}

async function fetchPaper(paperId, opts) {
  if (!opts) opts = {};
  const htmlUrl = ARXIV_HTML_BASE + paperId;
  const cacheFile = path.join(CACHE_DIR, paperId.replace(/[\/\\]/g, "_") + ".html");
  let rawHtml;

  if (opts.useCache && fs.existsSync(cacheFile)) {
    rawHtml = fs.readFileSync(cacheFile, "utf-8");
  } else {
    const resp = await fetch(htmlUrl, {
      headers: { "User-Agent": "arxiv-cli/1.0.0" },
      timeout: 30000,
    });
    if (resp.status === 404) {
      throw new Error("No HTML version available for " + paperId + ". Not all arXiv papers have HTML versions.");
    }
    if (!resp.ok) {
      throw new Error("HTTP " + resp.status + " fetching " + htmlUrl);
    }
    rawHtml = await resp.text();
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(cacheFile, rawHtml, "utf-8");
  }

  const $ = cheerio.load(rawHtml);
  const pageTitle = $("title").text().trim();
  if (pageTitle.includes("404") || pageTitle.includes("Not Found")) {
    throw new Error("No HTML version available for " + paperId + ".");
  }

  const cleanedHtml = preprocessHtml(rawHtml);
  if (!cleanedHtml) throw new Error("Could not extract article content from page.");

  const converter = setupTurndown();
  let md = converter.td.turndown(cleanedHtml);

  md = resolveMathKeys(md);
  md = md.replace(/^(#{1,4})\s+[IVX]+\s+/gm, "$1 ");
  md = md.replace(/^(#{1,4})\s+\d+(\.\d+)*\s+/gm, "$1 ");
  md = cleanCitations(md);
  md = cleanNoise(md);
  md = md.replace(/\n{3,}/g, "\n\n").trim();
  md = "# " + pageTitle + "\n\n" + md;

  md = await resolveImages(md, converter.images, paperId, opts);

  for (let k = 0; k < converter.images.length; k++) {
    const placeholder = "{FIG_ALT_" + converter.images[k].idx + "}";
    if (!md.includes(placeholder)) continue;
    const alt = resolveMathKeys(converter.images[k].alt);
    md = md.split(placeholder).join(alt);
  }

  md = resolveMathKeys(md);
  return md;
}

async function resolveImages(md, images, paperId, opts) {
  if (opts.downloadImages && images.length > 0) {
    const dir = opts.outputDir || ".";
    const imgDir = path.join(dir, "images");
    fs.mkdirSync(imgDir, { recursive: true });
    for (let k = 0; k < images.length; k++) {
      try {
        let src = images[k].src;
        if (!src.startsWith("http")) src = ARXIV_HTML_BASE + paperId + "/" + src;
        const r = await fetch(src, { headers: { "User-Agent": "arxiv-cli/1.0.0" }, timeout: 10000 });
        if (r.ok) {
          const buf = Buffer.from(await r.arrayBuffer());
          const ext = src.endsWith(".svg") ? ".svg" : ".png";
          const filename = "fig-" + images[k].idx + ext;
          fs.writeFileSync(path.join(imgDir, filename), buf);
          md = md.replace("{IMG_PLACEHOLDER_" + images[k].idx + "}", "images/" + filename);
        }
      } catch (_) {}
    }
    return md;
  }
  for (let k = 0; k < images.length; k++) {
    let src = images[k].src;
    if (src && !src.startsWith("http")) src = ARXIV_HTML_BASE + paperId + "/" + src;
    md = md.replace("{IMG_PLACEHOLDER_" + images[k].idx + "}", src);
  }
  return md;
}

module.exports = { fetchPaper };
