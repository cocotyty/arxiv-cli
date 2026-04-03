const nodeFetch = require("node-fetch");
const { HttpsProxyAgent } = require("https-proxy-agent");

const PROXY_URL =
  process.env.HTTPS_PROXY ||
  process.env.https_proxy ||
  process.env.HTTP_PROXY ||
  process.env.http_proxy ||
  null;

const agent = PROXY_URL ? new HttpsProxyAgent(PROXY_URL) : null;

function fetch(url, opts) {
  if (!opts) opts = {};
  if (agent) opts.agent = agent;
  return nodeFetch(url, opts);
}

module.exports = { fetch };
