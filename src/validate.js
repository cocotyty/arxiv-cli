const { marked } = require("marked");

function validateMd(md) {
  const report = {
    ok: true,
    issues: [],
    mathInline: 0,
    mathBlock: 0,
    tables: 0,
    images: 0,
    headings: 0,
  };

  const map = new Map();
  let mid = 0;
  let processed = md;

  processed = processed.replace(/\$\$([\s\S]+?)\$\$/g, function (_m, tex) {
    const key = "MATHBLOCK" + mid++ + "END";
    map.set(key, { tex: tex.trim(), type: "block" });
    return key;
  });

  processed = processed.replace(/\$([^\$\n]+?)\$/g, function (_m, tex) {
    const key = "MATHINLINE" + mid++ + "END";
    map.set(key, { tex: tex.trim(), type: "inline" });
    return key;
  });

  const html = marked.parse(processed);

  let failCount = 0;
  map.forEach(function (_val, key) {
    if (html.includes(key)) {
      if (_val.type === "block") report.mathBlock++;
      else report.mathInline++;
    } else {
      failCount++;
    }
  });

  if (failCount > 0) {
    report.issues.push(
      failCount + "/" + map.size + " math expressions lost during HTML conversion"
    );
    report.ok = false;
  }

  const markers = html.match(/%%MTH[A-Z]+%%/g);
  if (markers) {
    report.issues.push("Unresolved math markers: " + markers.length);
    report.ok = false;
  }

  const imgPH = html.match(/\{IMG_PLACEHOLDER_\d+\}/g);
  if (imgPH) {
    report.issues.push("Unresolved image placeholders: " + imgPH.length);
    report.ok = false;
  }

  const altPH = html.match(/\{FIG_ALT_\d+\}/g);
  if (altPH) {
    report.issues.push("Unresolved alt placeholders: " + altPH.length);
    report.ok = false;
  }

  report.tables = (html.match(/<table/g) || []).length;
  report.images = (html.match(/<img /g) || []).length;
  report.headings = (html.match(/<h[1-6]/g) || []).length;

  return report;
}

module.exports = { validateMd };
