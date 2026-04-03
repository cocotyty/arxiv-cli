const { marked } = require("marked");

function generatePreviewHtml(md, paperId) {
  const mathMap = new Map();
  let mathIdx = 0;
  let processed = md;

  processed = processed.replace(/\$\$([\s\S]+?)\$\$/g, function (_m, tex) {
    const key = "MATHBLOCKHOLDER" + mathIdx++ + "XEND";
    mathMap.set(key, { tex: tex.trim(), display: true });
    return "\n\n" + key + "\n\n";
  });

  processed = processed.replace(/\$([^\$\n]+?)\$/g, function (_m, tex) {
    const key = "MATHINLINEHOLDER" + mathIdx++ + "XEND";
    mathMap.set(key, { tex: tex.trim(), display: false });
    return key;
  });

  let body = marked.parse(processed);

  mathMap.forEach(function (val, key) {
    const escaped = val.tex
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    if (val.display) {
      body = body.replace(
        key,
        '<div class="math-block">$$' + escaped + "$$</div>"
      );
    } else {
      body = body.replace(
        key,
        '<span class="math-inline">$' + escaped + "$</span>"
      );
    }
  });

  return [
    "<!DOCTYPE html>",
    "<html><head><meta charset='utf-8'>",
    "<title>arXiv:" + paperId + "</title>",
    '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.css">',
    '<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/katex.min.js"></script>',
    '<script defer src="https://cdn.jsdelivr.net/npm/katex@0.16.10/dist/contrib/auto-render.min.js"',
    '  onload="renderMathInElement(document.body,{delimiters:[',
    "    {left: '$$', right: '$$', display: true},",
    "    {left: '$', right: '$', display: false}",
    "  ]});\"></script>",
    "<style>",
    "body { max-width: 820px; margin: 0 auto; padding: 20px 30px; font-family: Georgia, 'Times New Roman', serif; line-height: 1.7; color: #222; }",
    "h1 { font-size: 1.6em; border-bottom: 1px solid #ddd; padding-bottom: 8px; }",
    "h2 { font-size: 1.3em; margin-top: 1.5em; }",
    "h3 { font-size: 1.1em; }",
    "table { border-collapse: collapse; margin: 1em 0; font-size: 0.9em; }",
    "th, td { border: 1px solid #ccc; padding: 6px 10px; text-align: left; }",
    "th { background: #f5f5f5; }",
    "img { max-width: 100%; height: auto; margin: 1em 0; }",
    ".math-block { margin: 1em 0; text-align: center; overflow-x: auto; }",
    "code { background: #f4f4f4; padding: 2px 4px; border-radius: 3px; font-size: 0.9em; }",
    "</style>",
    "</head><body>",
    body,
    "</body></html>",
  ].join("\n");
}

module.exports = { generatePreviewHtml };
