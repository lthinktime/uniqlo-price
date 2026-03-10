"use strict";

const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const DEFAULT_REGION_CONFIGS = {
  jp: {
    id: "jp",
    label: "Japan",
    currency: "JPY",
    urlTemplates: [
      "https://www.uniqlo.com/jp/ja/search?q={code}&queryRelaxationFlag=true",
      "https://www.uniqlo.com/jp/ja/products/E{code}-000/00",
    ],
  },
  hk: {
    id: "hk",
    label: "Hong Kong",
    currency: "HKD",
    urlTemplates: [
      "https://www.uniqlo.com.hk/zh_HK/search.html?description={code}",
    ],
  },
  cn: {
    id: "cn",
    label: "China Mainland",
    currency: "CNY",
    urlTemplates: [
      "https://www.uniqlo.cn/search.html?description={code}&searchType=1",
    ],
  },
};

const DEFAULT_FX_ENDPOINT = "https://api.frankfurter.app/latest";
const HK_SEARCH_API_ENDPOINT = "https://d.uniqlo.com.hk/p/search/products/by-description";
const CN_SEARCH_API_ENDPOINT = "https://d.uniqlo.cn/p/hmall-sc-service/search/searchWithDescriptionAndConditions/zh_CN";
const DEFAULT_BROWSER_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
const FX_FALLBACKS = {
  JPY_CNY: 0.048,
  HKD_CNY: 0.92,
};
const DEFAULT_RENDER_TIMEOUT_MS = 15000;
const CHROME_CANDIDATES = [
  process.env.CHROME_BIN,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
  "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
].filter(Boolean);

function parseArgs(argv) {
  const options = {
    codes: [],
    regions: ["jp", "hk", "cn"],
    format: "table",
    out: null,
    file: null,
    verbose: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--file") {
      options.file = argv[index + 1];
      index += 1;
      continue;
    }
    if (token === "--out") {
      options.out = argv[index + 1];
      index += 1;
      continue;
    }
    if (token === "--format") {
      options.format = argv[index + 1] || "table";
      index += 1;
      continue;
    }
    if (token === "--regions") {
      options.regions = String(argv[index + 1] || "")
        .split(",")
        .map((value) => value.trim().toLowerCase())
        .filter(Boolean);
      index += 1;
      continue;
    }
    if (token === "--verbose") {
      options.verbose = true;
      continue;
    }
    options.codes.push(token);
  }

  return options;
}

function normalizeCode(value) {
  const digits = String(value || "").match(/\d{6}/);
  return digits ? digits[0] : null;
}

function loadCodes(options) {
  const candidates = [];

  if (options.file) {
    const raw = fs.readFileSync(path.resolve(options.file), "utf8");
    raw.split(/\r?\n/).forEach((line) => {
      const code = normalizeCode(line);
      if (code) candidates.push(code);
    });
  }

  options.codes.forEach((token) => {
    const code = normalizeCode(token);
    if (code) candidates.push(code);
  });

  return Array.from(new Set(candidates));
}

function buildRegionConfigs(regionIds) {
  return regionIds
    .map((id) => DEFAULT_REGION_CONFIGS[id])
    .filter(Boolean)
    .map((config) => ({
      ...config,
      urlTemplates: loadOverrideTemplates(config.id, config.urlTemplates),
    }));
}

function loadOverrideTemplates(regionId, defaults) {
  const override = process.env[`UNIQLO_${regionId.toUpperCase()}_URLS`];
  if (!override) return defaults;
  return override
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
}

function candidateUrls(region, code) {
  return region.urlTemplates.map((template) => template.replaceAll("{code}", code));
}

function resolveChromeBinary() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate && fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function shouldUseRenderedDom(regionId) {
  return regionId === "hk" || regionId === "cn";
}

async function renderDom(url, options) {
  const chromeBinary = options.chromeBinary || resolveChromeBinary();
  if (!chromeBinary) {
    throw new Error("Chrome binary not found. Set CHROME_BIN to an installed browser.");
  }

  const args = [
    "--headless=new",
    "--disable-gpu",
    "--disable-background-networking",
    "--disable-default-apps",
    "--disable-extensions",
    "--disable-sync",
    "--metrics-recording-only",
    "--no-first-run",
    "--run-all-compositor-stages-before-draw",
    "--virtual-time-budget=6000",
    "--dump-dom",
    url,
  ];

  return new Promise((resolve, reject) => {
    const child = spawn(chromeBinary, args, {
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timeoutMs = options.renderTimeoutMs || DEFAULT_RENDER_TIMEOUT_MS;
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      reject(new Error(`Chrome render timeout after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on("data", (chunk) => {
      stdout += String(chunk);
    });
    child.stderr.on("data", (chunk) => {
      stderr += String(chunk);
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Chrome exited with code ${code}`));
        return;
      }
      resolve({
        html: stdout,
        stderr: stderr.trim(),
        url,
        renderer: path.basename(chromeBinary),
      });
    });
  });
}

async function fetchText(url, fetchImpl) {
  const response = await fetchImpl(url, {
    headers: {
      "user-agent": DEFAULT_BROWSER_USER_AGENT,
      accept: "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
      "accept-language": "zh-CN,zh-HK,zh;q=0.9,en;q=0.8",
    },
    redirect: "follow",
  });

  const text = await response.text();
  return {
    ok: response.ok,
    status: response.status,
    url: response.url,
    text,
    contentType: response.headers.get("content-type") || "",
  };
}

function buildHongKongSearchPayload(code) {
  return {
    pageInfo: {
      page: 1,
      pageSize: 24,
    },
    belongTo: "pc",
    rank: "overall",
    priceRange: {
      low: 0,
      high: 0,
    },
    color: [],
    size: [],
    identity: [],
    exist: [],
    searchFlag: true,
    description: code,
    stockFilter: "warehouse",
  };
}

function buildChinaSearchPayload(code) {
  return {
    url: `/search.html?description=${code}&searchType=1%20-%3E%20https://www.uniqlo.cn/search.html?description=${code}&searchType=1`,
    pageInfo: {
      page: 1,
      pageSize: 20,
      withSideBar: "Y",
    },
    belongTo: "pc",
    rank: "overall",
    priceRange: {
      low: 0,
      high: 0,
    },
    color: [],
    size: [],
    season: [],
    material: [],
    sex: [],
    categoryFilter: {},
    identity: [],
    insiteDescription: "",
    exist: [],
    searchFlag: true,
    description: code,
  };
}

function pickHongKongApiPrice(product) {
  const direct = [
    toNumber(product.minPrice),
    toNumber(product.originPrice),
    toNumber(product.maxPrice),
    toNumber(product.salePrice),
  ].find((value) => value !== null);
  if (direct !== undefined) return direct;

  if (Array.isArray(product.prices)) {
    for (const value of product.prices) {
      const parsed = toNumber(value);
      if (parsed !== null) return parsed;
    }
  }

  return null;
}

function productMatchesRequestedCode(product, code) {
  const candidates = [
    product.code,
    product.masterSpuCode,
    product.omsProductCode,
    product.productName,
    product.productName4enGB,
    product.productName4zhCN,
    product.name,
    product.name4zhCN,
    product.shortName,
  ]
    .map((value) => normalizeCode(value))
    .filter(Boolean);

  return candidates.includes(code);
}

function parseHongKongApiProduct(payload, code, region) {
  const groups = Array.isArray(payload && payload.resp) ? payload.resp : [];
  const products = groups.flatMap((group) => (Array.isArray(group && group.productList) ? group.productList : []));
  let best = null;

  for (const product of products) {
    const price = pickHongKongApiPrice(product);
    if (price === null) continue;

    const exactCodeMatch = productMatchesRequestedCode(product, code);
    const serialized = JSON.stringify(product);
    const score = (exactCodeMatch ? 30 : 0) + (serialized.includes(code) ? 5 : 0) + (product.productCode ? 2 : 0);
    if (!exactCodeMatch && !serialized.includes(code)) continue;

    const candidate = {
      score,
      price,
      title: product.shortName || product.name || product.productName || null,
      productCode: product.productCode || null,
    };

    if (!best || candidate.score > best.score) best = candidate;
  }

  if (!best) return null;

  return {
    found: true,
    region: region.id,
    regionLabel: region.label,
    code,
    title: best.title,
    price: best.price,
    currency: region.currency,
    url: best.productCode
      ? `https://www.uniqlo.com.hk/zh_HK/product-detail.html?productCode=${encodeURIComponent(best.productCode)}`
      : null,
    debug: {
      source: "hk-api",
      apiProductCode: best.productCode,
    },
  };
}

function parseChinaApiProduct(payload, code, region) {
  const groups = Array.isArray(payload && payload.resp) ? payload.resp : [];
  const products = Array.isArray(groups[1]) ? groups[1] : [];
  let best = null;

  for (const product of products) {
    const price = pickHongKongApiPrice(product);
    if (price === null) continue;

    const exactCodeMatch = productMatchesRequestedCode(product, code);
    const serialized = JSON.stringify(product);
    const score = (exactCodeMatch ? 30 : 0) + (serialized.includes(code) ? 5 : 0) + (product.productCode ? 2 : 0);
    if (!exactCodeMatch && !serialized.includes(code)) continue;

    const candidate = {
      score,
      price,
      title: product.name || product.name4zhCN || product.shortName || product.productName || null,
      productCode: product.productCode || null,
    };

    if (!best || candidate.score > best.score) best = candidate;
  }

  if (!best) return null;

  return {
    found: true,
    region: region.id,
    regionLabel: region.label,
    code,
    title: best.title,
    price: best.price,
    currency: region.currency,
    url: best.productCode
      ? `https://www.uniqlo.cn/product-detail.html?productCode=${encodeURIComponent(best.productCode)}`
      : null,
    debug: {
      source: "cn-api",
      apiProductCode: best.productCode,
    },
  };
}

async function fetchHongKongApiProduct(code, region, fetchImpl) {
  const searchUrl = candidateUrls(region, code)[0] || "https://www.uniqlo.com.hk/zh_HK/search.html";
  const response = await fetchImpl(HK_SEARCH_API_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json, text/plain, */*",
      "accept-language": "zh-HK,zh;q=0.9,en;q=0.8",
      "content-type": "application/json",
      origin: "https://www.uniqlo.com.hk",
      referer: searchUrl,
      "user-agent": DEFAULT_BROWSER_USER_AGENT,
    },
    body: JSON.stringify(buildHongKongSearchPayload(code)),
  });

  if (!response.ok) {
    throw new Error(`hk-api ${response.status}`);
  }

  const payload = await response.json();
  if (payload && payload.success === false) {
    throw new Error(`hk-api ${payload.msgCode || payload.msg || "unsuccessful response"}`);
  }

  return parseHongKongApiProduct(payload, code, region);
}

async function fetchChinaApiProduct(code, region, fetchImpl) {
  const searchUrl = candidateUrls(region, code)[0] || "https://www.uniqlo.cn/search.html";
  const response = await fetchImpl(CN_SEARCH_API_ENDPOINT, {
    method: "POST",
    headers: {
      accept: "application/json, text/plain, */*",
      "accept-language": "zh-CN,zh;q=0.9,en;q=0.8",
      "content-type": "application/json",
      origin: "https://www.uniqlo.cn",
      referer: searchUrl,
      "user-agent": DEFAULT_BROWSER_USER_AGENT,
    },
    body: JSON.stringify(buildChinaSearchPayload(code)),
  });

  if (!response.ok) {
    throw new Error(`cn-api ${response.status}`);
  }

  const payload = await response.json();
  if (payload && payload.success === false) {
    throw new Error(`cn-api ${payload.msgCode || payload.msg || "unsuccessful response"}`);
  }

  return parseChinaApiProduct(payload, code, region);
}

function extractTitle(html) {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"]+)["']/i);
  if (og) return decodeHtml(og[1]).trim();
  const title = html.match(/<title>([^<]+)<\/title>/i);
  return title ? decodeHtml(title[1]).trim() : null;
}

function decodeHtml(input) {
  return String(input || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function extractJsonBlocks(html) {
  const blocks = [];
  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match = scriptRegex.exec(html);
  while (match) {
    blocks.push(match[1]);
    match = scriptRegex.exec(html);
  }

  const nextRegex = /<script[^>]*id=["']__NEXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/gi;
  match = nextRegex.exec(html);
  while (match) {
    blocks.push(match[1]);
    match = nextRegex.exec(html);
  }

  return blocks;
}

function safeJsonParse(raw) {
  try {
    return JSON.parse(raw);
  } catch (error) {
    return null;
  }
}

function flattenObjects(value, output) {
  if (!value || typeof value !== "object") return;
  output.push(value);
  if (Array.isArray(value)) {
    value.forEach((item) => flattenObjects(item, output));
    return;
  }
  Object.values(value).forEach((child) => flattenObjects(child, output));
}

function toNumber(value) {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value !== "string") return null;
  const match = value.replace(/,/g, "").match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : null;
}

function pickCandidateFromObjects(objects, code, defaultCurrency) {
  let best = null;

  for (const object of objects) {
    const serialized = JSON.stringify(object);
    const score = serialized.includes(code) ? 10 : 0;

    let price = null;
    let currency = null;
    let title = null;
    let url = null;

    price = extractPriceLike(object);
    if (!price && object.offers && typeof object.offers === "object") {
      price = extractPriceLike(object.offers);
      currency = object.offers.priceCurrency || currency;
      url = object.offers.url || url;
    }
    if (!price && Array.isArray(object.offers)) {
      for (const offer of object.offers) {
        const maybePrice = toNumber(offer && offer.price);
        if (maybePrice) {
          price = maybePrice;
          currency = offer.priceCurrency || currency;
          url = offer.url || url;
          break;
        }
      }
    }

    currency = currency || object.priceCurrency || object.currency || defaultCurrency;
    title = object.name || object.title || object.productName || object.description || title;
    url = object.url || object.canonicalUrl || object.link || object.detailUrl || url;

    if (!price) continue;

    const candidate = {
      score: score + (title ? 2 : 0) + (url ? 1 : 0),
      price,
      currency,
      title,
      url,
    };

    if (!best || candidate.score > best.score) best = candidate;
  }

  return best;
}

function extractPriceLike(object) {
  if (!object || typeof object !== "object") return null;

  const directKeys = [
    "price",
    "salePrice",
    "finalPrice",
    "minPrice",
    "maxPrice",
    "currentPrice",
    "displayPrice",
    "priceValue",
  ];

  for (const key of directKeys) {
    const value = toNumber(object[key]);
    if (value) return value;
  }

  if (object.prices && typeof object.prices === "object") {
    const nested = extractPriceLike(object.prices);
    if (nested) return nested;
  }

  if (object.priceRange && typeof object.priceRange === "object") {
    const nested = extractPriceLike(object.priceRange);
    if (nested) return nested;
  }

  return null;
}

function extractPriceByRegex(html, currency) {
  const patterns = [
    /"price"\s*:\s*"?(?<price>\d+(?:\.\d+)?)"?/i,
    /"salePrice"\s*:\s*"?(?<price>\d+(?:\.\d+)?)"?/i,
    /data-price=["'](?<price>\d+(?:\.\d+)?)["']/i,
  ];

  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match && match.groups && match.groups.price) {
      return {
        price: Number(match.groups.price),
        currency,
      };
    }
  }

  return null;
}

function extractProductCode(html, fallbackCode) {
  const labelMatch = html.match(/(?:商品番号|商品编号|Product\s*ID|Item\s*Code)[^0-9]{0,20}(\d{6})/i);
  if (labelMatch) return labelMatch[1];
  const plainMatch = html.match(/\b\d{6}\b/);
  return plainMatch ? plainMatch[0] : fallbackCode;
}

function extractRegionCardByRegex(html, code, region, finalUrl) {
  const patterns = {
    cn: new RegExp(
      `<a\\s+href="([^"]*product-detail[^"]*)"[^>]*>[\\s\\S]*?<p class="product-name"[^>]*>([^<]*${code}[^<]*)<\\/p>[\\s\\S]*?<span class="h-currency[^"]*"[^>]*>[¥￥]\\s*([0-9][0-9,]*(?:\\.\\d+)?)<\\/span>`,
      "i"
    ),
    hk: new RegExp(
      `<a[^>]+href="([^"]*product-detail[^"]*)"[^>]*>[\\s\\S]*?<div class="ec-font-sub-title[^"]*"[^>]*>([^<]*${code}[^<]*)<\\/div>[\\s\\S]*?<span class="h-currency[^"]*"[^>]*>HK\\$\\s*([0-9][0-9,]*(?:\\.\\d+)?)<\\/span>`,
      "i"
    ),
    jp: new RegExp(
      `<a[^>]+href="([^"]*products\\/E${code}-000\\/00[^"]*)"[^>]*>[\\s\\S]*?(?:alt="([^"]+)"[\\s\\S]*?)?[¥￥]\\s*([0-9][0-9,]*(?:\\.\\d+)?)`,
      "i"
    ),
  };

  const pattern = patterns[region.id];
  if (!pattern) return null;
  const match = html.match(pattern);
  if (!match) return null;

  const [, href, titleMatch, priceMatch] = match;
  const title = titleMatch ? decodeHtml(titleMatch).trim() : null;
  const price = toNumber(priceMatch);
  if (!price) return null;

  return {
    found: true,
    region: region.id,
    regionLabel: region.label,
    code,
    title,
    price,
    currency: region.currency,
    url: normalizeMaybeUrl(decodeHtml(href), finalUrl) || finalUrl,
    debug: {
      source: "region-regex",
    },
  };
}

function extractSearchSnippetCandidate(html, code, region, finalUrl) {
  const compact = html.replace(/\s+/g, " ");
  const markers = buildSearchMarkers(code, region.id);
  const candidates = [];

  markers.forEach((marker, markerRank) => {
    let searchFrom = 0;
    while (searchFrom < compact.length) {
      const matchIndex = compact.indexOf(marker, searchFrom);
      if (matchIndex === -1) break;

      const snippet = extractCardSnippet(compact, matchIndex, region.id) || compact.slice(Math.max(0, matchIndex - 900), matchIndex + 2600);
      const markerOffset = Math.max(0, snippet.indexOf(marker));
      const parsed = parseSearchSnippet(snippet, markerOffset, region, finalUrl);
      if (parsed) {
        candidates.push({
          ...parsed,
          score:
            (markers.length - markerRank) * 10 +
            (parsed.detailUrl ? 6 : 0) +
            (parsed.title ? 2 : 0) -
            Math.min(8, Math.floor(parsed.priceDistance / 180)),
        });
      }

      searchFrom = matchIndex + marker.length;
      if (candidates.length >= 6) break;
    }
  });

  if (candidates.length === 0) return null;

  candidates.sort((left, right) => right.score - left.score);
  const best = candidates[0];

  return {
    found: true,
    region: region.id,
    regionLabel: region.label,
    code,
    title: best.title,
    price: best.price,
    currency: region.currency,
    url: best.url || finalUrl,
    debug: {
      source: "search-snippet",
      score: best.score,
    },
  };
}

function buildSearchMarkers(code, regionId) {
  if (regionId === "jp") {
    return [`E${code}-000/00`, `E${code}-000`, `/${code}_3x4.jpg`, code];
  }
  return [code];
}

function parseSearchSnippet(snippet, markerIndex, region, finalUrl) {
  if (classifyDocumentIssue(snippet)) return null;

  const prices = findPriceMatches(snippet, region.currency);
  if (prices.length === 0) return null;

  prices.sort((left, right) => {
    const leftDistance = Math.abs(left.index - markerIndex);
    const rightDistance = Math.abs(right.index - markerIndex);
    return leftDistance - rightDistance;
  });

  const price = prices[0].value;
  const priceDistance = Math.abs(prices[0].index - markerIndex);
  const detailUrl =
    extractHref(snippet) ||
    extractNamedValue(snippet, ["detailUrl", "url", "link"]) ||
    null;
  const title =
    extractCardTitle(snippet) ||
    extractNamedValue(snippet, ["name", "title", "productName", "description"]) ||
    extractMetaTitle(snippet) ||
    null;

  // A fallback snippet must still look like a product card. Error pages and
  // framework markers can contain numeric noise near the code query string.
  if (!detailUrl && !title) return null;

  return {
    price,
    priceDistance,
    title,
    detailUrl,
    url: normalizeMaybeUrl(detailUrl, finalUrl) || finalUrl,
  };
}

function extractCardSnippet(compact, matchIndex, regionId) {
  if (regionId === "cn") {
    const start = compact.lastIndexOf('<div class="h-product">', matchIndex);
    const end = compact.indexOf("</a></div></div>", matchIndex);
    if (start !== -1 && end !== -1 && end > start) {
      return compact.slice(start, end + 15);
    }
  }

  if (regionId === "hk") {
    const start = compact.lastIndexOf('<li class="product-li">', matchIndex);
    const end = compact.indexOf("</li>", matchIndex);
    if (start !== -1 && end !== -1 && end > start) {
      return compact.slice(start, end + 5);
    }
  }

  const anchorStart = compact.lastIndexOf("<a", matchIndex);
  const anchorEnd = compact.indexOf("</a>", matchIndex);
  if (anchorStart !== -1 && anchorEnd !== -1 && anchorEnd > anchorStart) {
    return compact.slice(anchorStart, anchorEnd + 4);
  }

  return null;
}

function pricePatternsForCurrency(currency) {
  if (currency === "JPY") {
    return [/(?:JPY|¥|￥)\s*([0-9][0-9,]*(?:\.\d+)?)/i];
  }
  if (currency === "HKD") {
    return [/(?:HK\$|HKD|\$)\s*([0-9][0-9,]*(?:\.\d+)?)/i];
  }
  return [/(?:CNY|RMB|¥|￥)\s*([0-9][0-9,]*(?:\.\d+)?)/i];
}

function findPriceMatches(snippet, currency) {
  const patternMap = {
    JPY: /(?:JPY|¥|￥)\s*([0-9][0-9,]*(?:\.\d+)?)/gi,
    HKD: /(?:HK\$|HKD|\$)\s*([0-9][0-9,]*(?:\.\d+)?)/gi,
    CNY: /(?:CNY|RMB|¥|￥)\s*([0-9][0-9,]*(?:\.\d+)?)/gi,
  };

  const pattern = patternMap[currency] || patternMap.CNY;
  const matches = [];
  let match = pattern.exec(snippet);
  while (match) {
    const value = toNumber(match[1]);
    if (value) {
      matches.push({ value, index: match.index });
    }
    match = pattern.exec(snippet);
  }
  return matches;
}

function extractNamedValue(snippet, keys) {
  for (const key of keys) {
    const patterns = [
      new RegExp(`"${key}"\\s*:\\s*"([^"]+)"`, "i"),
      new RegExp(`${key}\\s*=\\s*"([^"]+)"`, "i"),
    ];
    for (const pattern of patterns) {
      const match = snippet.match(pattern);
      if (match) return decodeHtml(match[1]);
    }
  }
  return null;
}

function extractMetaTitle(snippet) {
  const match = snippet.match(/alt="([^"]+)"/i);
  return match ? decodeHtml(match[1]) : null;
}

function extractCardTitle(snippet) {
  const patterns = [
    /<p class="product-name"[^>]*>([^<]+)</i,
    /<div class="ec-font-sub-title[^"]*"[^>]*>([^<]+)</i,
    /alt="([^"]+)"/i,
    /title="([^"]+)"/i,
  ];

  for (const pattern of patterns) {
    const match = snippet.match(pattern);
    if (match) return decodeHtml(match[1]).trim();
  }

  return null;
}

function extractHref(snippet) {
  const match = snippet.match(/href="([^"]+product-detail[^"]+|[^"]+products\/E\d{6}-000\/00[^"]*)"/i);
  return match ? decodeHtml(match[1]) : null;
}

function normalizeMaybeUrl(value, baseUrl) {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith("/")) {
    const parsed = new URL(baseUrl);
    return `${parsed.protocol}//${parsed.host}${value}`;
  }
  return null;
}

function classifyDocumentIssue(html) {
  const compact = String(html || "").replace(/\s+/g, " ");

  if (
    /<title>\s*AccessDeny\s*<\/title>/i.test(compact) ||
    /Restricted Access/i.test(compact) ||
    /访问受限/.test(compact) ||
    /Tencent Cloud EdgeOne/i.test(compact) ||
    /security policy of this website has blocked/i.test(compact) ||
    /请求已被该站点的安全策略拦截/.test(compact)
  ) {
    return "access-denied";
  }

  if (
    /ERR_[A-Z0-9_]+/.test(compact) ||
    /main-frame-error/.test(compact) ||
    /class="neterror"/.test(compact) ||
    /网址为 <strong>https?:\/\//.test(compact) ||
    /This site can.t be reached/i.test(compact)
  ) {
    return "browser-error";
  }

  return null;
}

function parseProductPage(html, code, region, finalUrl) {
  const documentIssue = classifyDocumentIssue(html);
  if (documentIssue) {
    return {
      found: false,
      region: region.id,
      regionLabel: region.label,
      code,
      title: null,
      price: null,
      currency: region.currency,
      url: null,
      debug: {
        documentIssue,
      },
    };
  }

  const title = extractTitle(html);
  const regionRegexMatch = extractRegionCardByRegex(html, code, region, finalUrl);
  if (regionRegexMatch) {
    return regionRegexMatch;
  }
  const blocks = extractJsonBlocks(html);
  const objects = [];

  blocks.forEach((block) => {
    const parsed = safeJsonParse(block.trim());
    if (parsed) flattenObjects(parsed, objects);
  });

  const structured = pickCandidateFromObjects(objects, code, region.currency);
  const regexPrice = extractPriceByRegex(html, region.currency);
  const searchSnippet = extractSearchSnippetCandidate(html, code, region, finalUrl);
  const foundPrice = structured ? structured.price : regexPrice && regexPrice.price;

  if (!structured && !regexPrice && searchSnippet) {
    return searchSnippet;
  }

  return {
    found: Boolean(foundPrice),
    region: region.id,
    regionLabel: region.label,
    code: extractProductCode(html, code),
    title: structured && structured.title ? structured.title : title,
    price: foundPrice || null,
    currency: (structured && structured.currency) || (regexPrice && regexPrice.currency) || region.currency,
    url: (structured && structured.url) || finalUrl,
    debug: {
      structuredMatch: Boolean(structured),
      jsonBlocks: blocks.length,
      usedSearchSnippet: Boolean(searchSnippet && !structured && !regexPrice),
    },
  };
}

async function fetchRegionProduct(code, region, fetchImpl, verbose) {
  const errors = [];

  if (region.id === "hk") {
    try {
      const apiResult = await fetchHongKongApiProduct(code, region, fetchImpl);
      if (apiResult) return apiResult;
      errors.push(`hk-api no-match ${code}`);
    } catch (error) {
      errors.push(error.message);
    }
  }

  if (region.id === "cn") {
    try {
      const apiResult = await fetchChinaApiProduct(code, region, fetchImpl);
      if (apiResult) return apiResult;
      errors.push(`cn-api no-match ${code}`);
    } catch (error) {
      errors.push(error.message);
    }
  }

  for (const url of candidateUrls(region, code)) {
    try {
      if (shouldUseRenderedDom(region.id)) {
        try {
          const rendered = await renderDom(url, {});
          const renderedParsed = parseProductPage(rendered.html, code, region, rendered.url);
          if (renderedParsed.found) {
            renderedParsed.debug = {
              ...(renderedParsed.debug || {}),
              transport: "rendered-dom",
              renderer: rendered.renderer,
            };
            return renderedParsed;
          }
          const renderedTitle = extractTitle(rendered.html) || "no-title";
          const renderedSnippet = extractDebugSnippet(rendered.html, code);
          errors.push(`no-price ${url} -> ${rendered.url} [${renderedTitle}] ${renderedSnippet}`);
          continue;
        } catch (renderError) {
          errors.push(`render-failed ${url} ${renderError.message}`);
        }
      }

      const response = await fetchText(url, fetchImpl);
      if (!response.ok) {
        errors.push(`${response.status} ${url}`);
        continue;
      }

      const parsed = parseProductPage(response.text, code, region, response.url);
      if (parsed.found) return parsed;
      const title = extractTitle(response.text) || "no-title";
      const snippet = extractDebugSnippet(response.text, code);
      errors.push(`no-price ${url} -> ${response.url} [${title}] ${snippet}`);
    } catch (error) {
      errors.push(`${url} ${error.message}`);
    }
  }

  if (verbose) {
    return {
      found: false,
      region: region.id,
      regionLabel: region.label,
      code,
      title: null,
      price: null,
      currency: region.currency,
      url: null,
      debug: { errors },
    };
  }

  return {
    found: false,
    region: region.id,
    regionLabel: region.label,
    code,
    title: null,
    price: null,
    currency: region.currency,
    url: null,
  };
}

function extractDebugSnippet(html, code) {
  const compact = String(html || "").replace(/\s+/g, " ");
  const codeIndex = compact.indexOf(code);
  if (codeIndex === -1) {
    return "[snippet:no-code-match]";
  }
  const snippet = compact.slice(Math.max(0, codeIndex - 220), Math.min(compact.length, codeIndex + 520));
  return `[snippet:${snippet}]`;
}

async function loadFxRates(fetchImpl) {
  const envJpy = toNumber(process.env.FX_JPY_CNY);
  const envHkd = toNumber(process.env.FX_HKD_CNY);

  if (envJpy && envHkd) {
    return {
      JPY_CNY: envJpy,
      HKD_CNY: envHkd,
      source: "env",
    };
  }

  try {
    const [jpyResponse, hkdResponse] = await Promise.all([
      fetchImpl(`${DEFAULT_FX_ENDPOINT}?from=JPY&to=CNY`),
      fetchImpl(`${DEFAULT_FX_ENDPOINT}?from=HKD&to=CNY`),
    ]);
    const jpyJson = await jpyResponse.json();
    const hkdJson = await hkdResponse.json();
    const jpyRate = jpyJson && jpyJson.rates ? toNumber(jpyJson.rates.CNY) : null;
    const hkdRate = hkdJson && hkdJson.rates ? toNumber(hkdJson.rates.CNY) : null;

    if (jpyRate && hkdRate) {
      return {
        JPY_CNY: jpyRate,
        HKD_CNY: hkdRate,
        source: DEFAULT_FX_ENDPOINT,
      };
    }
  } catch (error) {
    return {
      ...FX_FALLBACKS,
      source: "fallback",
      warning: error.message,
    };
  }

  return {
    ...FX_FALLBACKS,
    source: "fallback",
  };
}

function convertToCny(price, currency, fx) {
  if (!price) return null;
  if (currency === "CNY") return round(price);
  if (currency === "JPY") return round(price * fx.JPY_CNY);
  if (currency === "HKD") return round(price * fx.HKD_CNY);
  return null;
}

function round(value) {
  return Math.round(value * 100) / 100;
}

function summarizeProduct(code, regionResults, fx) {
  const summary = {
    productCode: code,
    capturedAt: new Date().toISOString(),
    fx,
    regions: {},
    lowestRegion: null,
    lowestPriceCny: null,
  };

  for (const result of regionResults) {
    const priceCny = convertToCny(result.price, result.currency, fx);
    summary.regions[result.region] = {
      ...result,
      priceCny,
    };

    if (priceCny !== null && (summary.lowestPriceCny === null || priceCny < summary.lowestPriceCny)) {
      summary.lowestPriceCny = priceCny;
      summary.lowestRegion = result.region.toUpperCase();
    }
  }

  return summary;
}

async function compareCodes(codes, regionConfigs, options) {
  const fetchImpl = options.fetchImpl || global.fetch;
  if (typeof fetchImpl !== "function") {
    throw new Error("Global fetch is unavailable. Use Node.js 18+.");
  }

  const fx = await loadFxRates(fetchImpl);
  const results = [];

  for (const code of codes) {
    const regionResults = [];
    for (const region of regionConfigs) {
      regionResults.push(await fetchRegionProduct(code, region, fetchImpl, options.verbose));
    }
    results.push(summarizeProduct(code, regionResults, fx));
  }

  return results;
}

function renderTable(results, regionIds) {
  const headers = ["Code"];
  regionIds.forEach((regionId) => {
    headers.push(`${regionId.toUpperCase()} Price`);
    headers.push(`${regionId.toUpperCase()} CNY`);
  });
  headers.push("Lowest");

  const rows = results.map((entry) => {
    const row = [entry.productCode];
    regionIds.forEach((regionId) => {
      const result = entry.regions[regionId];
      row.push(formatMoney(result && result.price, result && result.currency));
      row.push(result && result.priceCny !== null ? String(result.priceCny) : "-");
    });
    row.push(entry.lowestRegion || "-");
    return row;
  });

  return formatTable([headers, ...rows]);
}

function formatMoney(value, currency) {
  if (value === null || typeof value === "undefined") return "-";
  return `${currency} ${value}`;
}

function formatTable(rows) {
  const widths = [];
  rows.forEach((row) => {
    row.forEach((cell, index) => {
      widths[index] = Math.max(widths[index] || 0, String(cell).length);
    });
  });

  return rows
    .map((row, rowIndex) => {
      const line = row.map((cell, index) => String(cell).padEnd(widths[index], " ")).join(" | ");
      if (rowIndex === 0) {
        const divider = widths.map((width) => "-".repeat(width)).join("-|-");
        return `${line}\n${divider}`;
      }
      return line;
    })
    .join("\n");
}

function renderJson(results) {
  return JSON.stringify(results, null, 2);
}

function writeOutput(content, outFile) {
  if (!outFile) return;
  fs.writeFileSync(path.resolve(outFile), content, "utf8");
}

module.exports = {
  DEFAULT_REGION_CONFIGS,
  buildRegionConfigs,
  compareCodes,
  convertToCny,
  formatMoney,
  formatTable,
  loadCodes,
  normalizeCode,
  parseArgs,
  renderJson,
  renderTable,
  shouldUseRenderedDom,
  summarizeProduct,
  writeOutput,
  extractSearchSnippetCandidate,
  extractRegionCardByRegex,
  fetchChinaApiProduct,
  fetchHongKongApiProduct,
  parseProductPage,
};
