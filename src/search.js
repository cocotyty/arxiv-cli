const { fetch } = require("./http");
const cheerio = require("cheerio");

const API_URL = "http://export.arxiv.org/api/query";

async function search(query, limit = 10) {
  try {
    return await searchAPI(query, limit);
  } catch (e) {
    console.error("API failed (" + e.message + "), falling back to web scrape...");
    return await searchWeb(query, limit);
  }
}

async function searchAPI(query, limit) {
  const url = API_URL +
    "?search_query=all:" + encodeURIComponent(query) +
    "&max_results=" + limit +
    "&sortBy=relevance&sortOrder=descending";
  const res = await fetch(url, { timeout: 15000 });
  if (!res.ok) throw new Error("HTTP " + res.status);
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
      url: "https://arxiv.org/abs/" + id,
    });
  }
  return results;
}

function extractTag(xml, tag) {
  const m = xml.match(
    new RegExp("<" + tag + "[^>]*>([^<]*(?:<(?!\\/" + tag + ">)[^>]*>[^<]*)*)</" + tag + ">", "s")
  );
  return m ? m[1].trim() : "";
}

async function searchWeb(query, limit) {
  const url = "https://arxiv.org/search/?query=" + encodeURIComponent(query) +
    "&searchtype=all&order=-announced_date_first&size=50";
  const res = await fetch(url, {
    headers: { "User-Agent": "arxiv-cli/1.0.0" },
    timeout: 30000,
  });
  if (!res.ok) throw new Error("HTTP " + res.status);
  const html = await res.text();
  const $ = cheerio.load(html);
  const results = [];

  $("li.arxiv-result").each(function (i) {
    if (i >= limit) return false;
    const item = $(this);
    const idLink = item.find("p.list-title a[href*='arxiv.org/abs/']");
    const id = idLink.length
      ? idLink.attr("href").replace("https://arxiv.org/abs/", "")
      : "";
    const title = item.find("p.title").text().trim();
    const authors = item.find("p.authors a").map(function () {
      return $(this).text().trim();
    }).get().join(", ");
    const abstract = item.find("span.abstract-short").text().trim();
    const dateText = item.find("p.is-size-7").text();
    const year = dateText.match(/\d{4}/);
    results.push({
      id,
      title,
      authors,
      published: year ? year[0] : "",
      abstract,
      url: "https://arxiv.org/abs/" + id,
    });
  });

  return results;
}

module.exports = { search };
