const { chromium } = require("playwright");
const TurndownService = require("turndown");
const path = require("path");
const fs = require("fs");

const ARXIV_HTML_BASE = "https://arxiv.org/html/";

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
      return (
        "\n\n![{FIG_ALT_" + idx + "}]({IMG_PLACEHOLDER_" + idx + "})\n\n"
      );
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
            return c.textContent
              .replace(/\n/g, " ")
              .replace(/\|/g, "\\|")
              .trim();
          });
        });
        if (data.length === 0 || data[0].length === 0) return content;
        const header = data[0];
        const body = data.slice(1);
        const sep = header.map(function () { return "---"; });
        const lines = [
          "| " + header.join(" | ") + " |",
          "| " + sep.join(" | ") + " |",
        ];
        for (let i = 0; i < body.length; i++) {
          lines.push("| " + body[i].join(" | ") + " |");
        }
        return "\n\n" + lines.join("\n") + "\n\n";
      } catch (_e) {
        return content;
      }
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

function resolveMathMarkers(md) {
  md = md.replace(/%%MTHINLINE%%([\s\S]*?)%%MTHE%%/g, function (_m, tex) {
    return "$" + unescapeMathTex(tex).trim() + "$";
  });
  md = md.replace(/%%MTHBLOCK%%([\s\S]*?)%%MTHE%%/g, function (_m, tex) {
    return "\n\n$$" + unescapeMathTex(tex).trim() + "$$\n\n";
  });
  return md;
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

function resolveImages(md, images, paperId, opts) {
  if (opts.downloadImages && images.length > 0) {
    return downloadImages(md, images, paperId, opts);
  }
  for (let k = 0; k < images.length; k++) {
    let src = images[k].src;
    if (src && !src.startsWith("http")) {
      src = ARXIV_HTML_BASE + paperId + "/" + src;
    }
    md = md.replace("{IMG_PLACEHOLDER_" + images[k].idx + "}", src);
  }
  return md;
}

async function downloadImages(md, images, paperId, opts) {
  const dir = opts.outputDir || ".";
  const imgDir = path.join(dir, "images");
  fs.mkdirSync(imgDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  for (let k = 0; k < images.length; k++) {
    try {
      let src = images[k].src;
      if (!src.startsWith("http")) {
        src = ARXIV_HTML_BASE + paperId + "/" + src;
      }
      const r = await page.goto(src, { timeout: 10000 });
      if (r && r.ok()) {
        const buf = await r.body();
        const ext = src.endsWith(".svg") ? ".svg" : ".png";
        const filename = "fig-" + images[k].idx + ext;
        fs.writeFileSync(path.join(imgDir, filename), buf);
        md = md.replace("{IMG_PLACEHOLDER_" + images[k].idx + "}", "images/" + filename);
      }
    } catch (_) {}
  }
  await browser.close();
  return md;
}

function resolveAltText(md, images) {
  for (let k = 0; k < images.length; k++) {
    let alt = images[k].alt;
    alt = resolveMathMarkers(alt);
    md = md.replace("{FIG_ALT_" + images[k].idx + "}", alt);
  }
  return md;
}

async function fetchPaper(paperId, opts) {
  if (!opts) opts = {};
  const htmlUrl = ARXIV_HTML_BASE + paperId;
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  try {
    const resp = await page.goto(htmlUrl, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });

    if (resp && resp.status() === 404) {
      await browser.close();
      throw new Error(
        "No HTML version available for " + paperId +
        ". Not all arXiv papers have HTML versions."
      );
    }

    const pageTitle = await page.title();
    if (pageTitle.includes("404") || pageTitle.includes("Not Found")) {
      await browser.close();
      throw new Error("No HTML version available for " + paperId + ".");
    }

    const html = await page.evaluate(function () {
      const article = document.querySelector("article.ltx_document");
      if (!article) return "";

      const maths = article.querySelectorAll("math");
      for (let i = 0; i < maths.length; i++) {
        const m = maths[i];
        let tex = m.getAttribute("alttext") || "";
        if (!tex) {
          const ann = m.querySelector('annotation[encoding="application/x-tex"]');
          tex = ann ? ann.textContent : m.textContent;
        }
        tex = tex.trim();
        if (!tex) continue;
        const isBlock = m.getAttribute("display") === "block";
        const parentEq = m.closest(".ltx_equation.ltx_eqn_block")
          || m.closest(".ltx_equationgroup");
        const display = (isBlock || parentEq) ? "BLOCK" : "INLINE";
        const marker = "%%MTH" + display + "%%" + tex + "%%MTHE%%";
        m.parentNode.replaceChild(document.createTextNode(marker), m);
      }

      const removeSelectors = [
        ".ltx_authors",
        ".ltx_bibliography",
        ".ltx_pagination",
        ".ltx_page_footer",
        ".ltx_dates",
        "button",
      ];
      for (let s = 0; s < removeSelectors.length; s++) {
        article.querySelectorAll(removeSelectors[s]).forEach(function (el) {
          el.remove();
        });
      }

      const absH = article.querySelector(
        ".ltx_abstract h6, .ltx_abstract .ltx_title_abstract"
      );
      if (absH) absH.remove();

      const docH1 = article.querySelector(
        "h1.ltx_title_document, h1.ltx_title"
      );
      if (docH1) docH1.remove();

      article.querySelectorAll(".ltx_eqn_cell").forEach(function (el) {
        if (!el.className.includes("ltx_align")) el.remove();
      });

      return article.outerHTML;
    });

    await browser.close();

    if (!html) {
      throw new Error("Could not extract article content from page.");
    }

    const converter = setupTurndown();
    let md = converter.td.turndown(html);

    md = resolveMathMarkers(md);
    md = md.replace(/^(#{1,4})\s+[IVX]+\s+/gm, "$1 ");
    md = md.replace(/^(#{1,4})\s+\d+(\.\d+)*\s+/gm, "$1 ");
    md = cleanCitations(md);
    md = cleanNoise(md);
    md = md.replace(/\n{3,}/g, "\n\n").trim();
    md = "# " + pageTitle + "\n\n" + md;

    md = await resolveImages(md, converter.images, paperId, opts);
    md = resolveAltText(md, converter.images);
    md = resolveMathMarkers(md);

    return md;
  } catch (e) {
    try { await browser.close(); } catch (_) {}
    throw e;
  }
}

module.exports = { fetchPaper };
