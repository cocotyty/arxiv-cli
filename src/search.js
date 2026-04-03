const fetch = require("node-fetch");
const { chromium } = require("playwright");

const API_URL = "http://export.arxiv.org/api/query";

async function search(query, limit = 10) {
  try {
    return await searchAPI(query, limit);
  } catch (e) {
    console.error(`API failed (${e.message}), falling back to Playwright...`);
    return await searchPlaywright(query, limit);
  }
}

async function searchAPI(query, limit) {
  const url = `${API_URL}?search_query=all:${encodeURIComponent(query)}&max_results=${limit}&sortBy=relevance&sortOrder=descending`;
  const res = await fetch(url, { timeout: 15000 });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);

  const xml = await res.text();
  return parseAPIXML(xml);
}

function parseAPIXML(xml) {
  const results = [];
  const entries = xml.split("<entry>");
  for (let i = 1; i < entries.length; i++) {
    const entry = entries[i];
    const id = extractTag(entry, "id")
      .replace("http://arxiv.org/abs/", "")
      .split("v")[0];
    const title = extractTag(entry, "title").replace(/\s+/g, " ").trim();
    const summary = extractTag(entry, "summary").replace(/\s+/g, " ").trim();
    const published = extractTag(entry, "published").split("T")[0];

    const authors = [];
    const authorMatches = entry.matchAll(/<name>([^<]+)<\/name>/g);
    for (const m of authorMatches) authors.push(m[1].trim());

    results.push({
      id,
      title,
      authors: authors.join(", "),
      published,
      abstract: summary,
      url: `https://arxiv.org/abs/${id}`,
    });
  }
  return results;
}

function extractTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}[^>]*>([^<]*(?:<(?!\/${tag}>)[^>]*>[^<]*)*)</${tag}>`, "s"));
  return m ? m[1].trim() : "";
}

async function searchPlaywright(query, limit) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const searchUrl = `https://arxiv.org/search/?query=${encodeURIComponent(query)}&searchtype=all&order=-announced_date_first&size=50`;
  await page.goto(searchUrl, { waitUntil: "domcontentloaded", timeout: 30000 });

  const results = await page.evaluate((max) => {
    const items = document.querySelectorAll("li.arxiv-result");
    const out = [];
    for (let i = 0; i < Math.min(items.length, max); i++) {
      const item = items[i];
      const idLink = item.querySelector("p.list-title a[href*='arxiv.org/abs/']");
      const id = idLink
        ? idLink.href.replace("https://arxiv.org/abs/", "")
        : "";
      const titleEl = item.querySelector("p.title");
      const title = titleEl ? titleEl.textContent.trim() : "";
      const authorEls = item.querySelectorAll("p.authors a");
      const authors = [...authorEls].map((a) => a.textContent.trim()).join(", ");
      const abstractEl = item.querySelector("span.abstract-short");
      const abstract = abstractEl ? abstractEl.textContent.trim() : "";
      const dateEl = item.querySelector("p.is-size-7");
      const published = dateEl ? dateEl.textContent.match(/\d{4}/)?.[0] || "" : "";
      out.push({ id, title, authors, published, abstract, url: `https://arxiv.org/abs/${id}` });
    }
    return out;
  }, limit);

  await browser.close();
  return results;
}

module.exports = { search };
