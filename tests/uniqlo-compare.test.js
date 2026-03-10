"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildRegionConfigs,
  convertToCny,
  fetchChinaApiProduct,
  extractRegionCardByRegex,
  extractSearchSnippetCandidate,
  fetchHongKongApiProduct,
  normalizeCode,
  parseProductPage,
  parseArgs,
  renderJson,
  renderTable,
  shouldUseRenderedDom,
  summarizeProduct,
} = require("../scripts/uniqlo-compare-lib");

test("normalizeCode extracts six-digit product codes", () => {
  assert.equal(normalizeCode("商品番号 483835"), "483835");
  assert.equal(normalizeCode("abc"), null);
});

test("parseArgs keeps regions and format options", () => {
  const options = parseArgs(["--regions", "jp,hk", "--format", "json", "483835"]);
  assert.deepEqual(options.regions, ["jp", "hk"]);
  assert.equal(options.format, "json");
  assert.deepEqual(options.codes, ["483835"]);
});

test("buildRegionConfigs respects selected region ids", () => {
  const regions = buildRegionConfigs(["jp", "cn"]);
  assert.deepEqual(
    regions.map((region) => region.id),
    ["jp", "cn"]
  );
  assert.match(regions[0].urlTemplates[0], /queryRelaxationFlag=true/);
  assert.match(regions[1].urlTemplates[0], /search\.html\?description=/);
});

test("convertToCny applies FX rules", () => {
  const fx = { JPY_CNY: 0.05, HKD_CNY: 0.9 };
  assert.equal(convertToCny(100, "JPY", fx), 5);
  assert.equal(convertToCny(20, "HKD", fx), 18);
  assert.equal(convertToCny(99, "CNY", fx), 99);
});

test("summarizeProduct picks the lowest CNY region", () => {
  const summary = summarizeProduct(
    "483835",
    [
      { region: "jp", price: 1990, currency: "JPY" },
      { region: "hk", price: 149, currency: "HKD" },
      { region: "cn", price: 99, currency: "CNY" },
    ],
    { JPY_CNY: 0.048, HKD_CNY: 0.92 }
  );

  assert.equal(summary.lowestRegion, "JP");
  assert.equal(summary.lowestPriceCny, 95.52);
});

test("renderTable prints region columns", () => {
  const output = renderTable(
    [
      {
        productCode: "483835",
        regions: {
          jp: { price: 1990, currency: "JPY", priceCny: 95.52 },
          cn: { price: 99, currency: "CNY", priceCny: 99 },
        },
        lowestRegion: "JP",
      },
    ],
    ["jp", "cn"]
  );

  assert.match(output, /JP Price/);
  assert.match(output, /483835/);
  assert.match(output, /JP/);
});

test("renderJson returns stable JSON output", () => {
  const output = renderJson([{ productCode: "483835" }]);
  assert.match(output, /483835/);
});

test("extractSearchSnippetCandidate parses China search cards", () => {
  const html = `
    <div class="h-product">
      <a href="https://www.uniqlo.cn/product-detail.html?productCode=u0000000067702&amp;searchFlag=true">
        <p class="product-name">哈灵顿茄克/外套夹克 484610</p>
        <span class="h-currency h-cny bold">¥449.00</span>
      </a>
    </div>
  `;

  const result = extractSearchSnippetCandidate(html, "484610", { id: "cn", label: "China Mainland", currency: "CNY" }, "https://www.uniqlo.cn/search.html");
  assert.equal(result.price, 449);
  assert.match(result.url, /product-detail/);
});

test("extractSearchSnippetCandidate parses Hong Kong search cards", () => {
  const html = `
    <li class="product-li">
      <a class="h-a-label a-enable" href="https://www.uniqlo.com.hk/zh_HK/product-detail.html?productCode=u0000000054831">
        <div class="ec-font-sub-title mt-4">哈靈頓外套 484610</div>
        <div class="product-price mt-4"><span class="h-currency bold font-reg">HK$399.00</span></div>
      </a>
    </li>
  `;

  const result = extractSearchSnippetCandidate(html, "484610", { id: "hk", label: "Hong Kong", currency: "HKD" }, "https://www.uniqlo.com.hk/zh_HK/search.html");
  assert.equal(result.price, 399);
  assert.match(result.url, /product-detail/);
});

test("fetchHongKongApiProduct posts description query and normalizes response", async () => {
  const region = buildRegionConfigs(["hk"])[0];
  let requestUrl = null;
  let requestInit = null;
  const fetchImpl = async (url, init) => {
    requestUrl = url;
    requestInit = init;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          success: true,
          resp: [
            {
              productList: [
                {
                  code: "484610",
                  masterSpuCode: "484610",
                  minPrice: 399,
                  originPrice: 399,
                  shortName: "哈靈頓外套",
                  productCode: "u0000000054831",
                },
              ],
            },
          ],
        };
      },
    };
  };

  const result = await fetchHongKongApiProduct("484610", region, fetchImpl);

  assert.equal(requestUrl, "https://d.uniqlo.com.hk/p/search/products/by-description");
  assert.equal(requestInit.method, "POST");
  assert.equal(JSON.parse(requestInit.body).description, "484610");
  assert.equal(result.price, 399);
  assert.equal(result.title, "哈靈頓外套");
  assert.match(result.url, /product-detail\.html\?productCode=u0000000054831/);
  assert.equal(result.debug.source, "hk-api");
});

test("fetchChinaApiProduct posts description query and normalizes response", async () => {
  const region = buildRegionConfigs(["cn"])[0];
  let requestUrl = null;
  let requestInit = null;
  const fetchImpl = async (url, init) => {
    requestUrl = url;
    requestInit = init;
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          success: true,
          resp: [
            [],
            [
              {
                code: "484610",
                minPrice: 449,
                originPrice: 449,
                name: "哈灵顿茄克/外套夹克",
                productCode: "u0000000067702",
              },
            ],
            { productSum: 1, pageSize: 20 },
            [],
          ],
        };
      },
    };
  };

  const result = await fetchChinaApiProduct("484610", region, fetchImpl);

  assert.equal(requestUrl, "https://d.uniqlo.cn/p/hmall-sc-service/search/searchWithDescriptionAndConditions/zh_CN");
  assert.equal(requestInit.method, "POST");
  assert.equal(JSON.parse(requestInit.body).description, "484610");
  assert.match(JSON.parse(requestInit.body).url, /description=484610/);
  assert.equal(result.price, 449);
  assert.equal(result.title, "哈灵顿茄克/外套夹克");
  assert.match(result.url, /product-detail\.html\?productCode=u0000000067702/);
  assert.equal(result.debug.source, "cn-api");
});

test("extractSearchSnippetCandidate ignores browser error fragments for Hong Kong", () => {
  const html = `
    <div class="interstitial-wrapper">
      <p>网址为 <strong>https://www.uniqlo.com.hk/zh_HK/search.html?description=484610</strong> 的网页可能暂时无法连接。</p>
      <!--?lit$665238744$-->
      <div class="error-code">ERR_HTTP2_PROTOCOL_ERROR</div>
    </div>
  `;

  const result = extractSearchSnippetCandidate(
    html,
    "484610",
    { id: "hk", label: "Hong Kong", currency: "HKD" },
    "https://www.uniqlo.com.hk/zh_HK/search.html?description=484610"
  );

  assert.equal(result, null);
});

test("extractSearchSnippetCandidate parses Japan search cards", () => {
  const html = `
    <a href="https://www.uniqlo.com/jp/ja/products/E484610-000/00" target="_self">
      <img alt="ハリントンジャケット" src="./goods_32_484610_3x4.jpg">
      <div class="fr-ec-product-tile__price-group">
        <span>¥2,990</span>
      </div>
    </a>
  `;

  const result = extractSearchSnippetCandidate(html, "484610", { id: "jp", label: "Japan", currency: "JPY" }, "https://www.uniqlo.com/jp/ja/search");
  assert.equal(result.price, 2990);
  assert.match(result.url, /E484610-000\/00/);
});

test("extractRegionCardByRegex parses China card from full html", () => {
  const html = `
    <div class="search-results">
      <div class="h-product">
        <a href="https://www.uniqlo.cn/product-detail.html?productCode=u0000000067702&amp;searchFlag=true">
          <p class="product-name">哈灵顿茄克/外套夹克 484610</p>
          <span class="h-currency h-cny bold" style="color: black;">¥449.00</span>
        </a>
      </div>
    </div>
  `;
  const result = extractRegionCardByRegex(html, "484610", { id: "cn", label: "China Mainland", currency: "CNY" }, "https://www.uniqlo.cn/search.html");
  assert.equal(result.price, 449);
});

test("extractRegionCardByRegex parses Hong Kong card from full html", () => {
  const html = `
    <ul class="product-ul">
      <li class="product-li">
        <a class="h-a-label a-enable" href="https://www.uniqlo.com.hk/zh_HK/product-detail.html?productCode=u0000000054831">
          <div class="ec-font-sub-title mt-4">哈靈頓外套 484610</div>
          <div class="product-price mt-4"><span class="h-currency bold font-reg">HK$399.00</span></div>
        </a>
      </li>
    </ul>
  `;
  const result = extractRegionCardByRegex(html, "484610", { id: "hk", label: "Hong Kong", currency: "HKD" }, "https://www.uniqlo.com.hk/zh_HK/search.html");
  assert.equal(result.price, 399);
});

test("parseProductPage marks AccessDeny pages as not found", () => {
  const html = `
    <!DOCTYPE html>
    <html>
      <head><title>AccessDeny</title></head>
      <body>
        <h1>访问受限</h1>
        <p>您的请求已被该站点的安全策略拦截。</p>
        <p>由 Tencent Cloud EdgeOne 提供防护</p>
      </body>
    </html>
  `;

  const result = parseProductPage(
    html,
    "484610",
    { id: "cn", label: "China Mainland", currency: "CNY" },
    "https://www.uniqlo.cn/search.html?description=484610&searchType=1"
  );

  assert.equal(result.found, false);
  assert.equal(result.debug.documentIssue, "access-denied");
});

test("parseProductPage marks browser network error pages as not found", () => {
  const html = `
    <!DOCTYPE html>
    <html>
      <head><title>www.uniqlo.com.hk</title></head>
      <body class="neterror">
        <div id="main-frame-error">
          <p>网址为 <strong>https://www.uniqlo.com.hk/zh_HK/search.html?description=484610</strong> 的网页可能暂时无法连接。</p>
          <div class="error-code">ERR_HTTP2_PROTOCOL_ERROR</div>
        </div>
      </body>
    </html>
  `;

  const result = parseProductPage(
    html,
    "484610",
    { id: "hk", label: "Hong Kong", currency: "HKD" },
    "https://www.uniqlo.com.hk/zh_HK/search.html?description=484610"
  );

  assert.equal(result.found, false);
  assert.equal(result.debug.documentIssue, "browser-error");
});

test("shouldUseRenderedDom is enabled for HK and CN only", () => {
  assert.equal(shouldUseRenderedDom("hk"), true);
  assert.equal(shouldUseRenderedDom("cn"), true);
  assert.equal(shouldUseRenderedDom("jp"), false);
});
