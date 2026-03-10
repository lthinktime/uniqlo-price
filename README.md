# UNIQLO Cross-Region Price Compare

一个基于 Node.js 的优衣库跨地区比价工具，支持通过 6 位商品编号查询日本、香港和中国大陆价格，并统一折算为人民币做横向比较。

它提供：

- 本地 Web 页面，适合批量查询
- CLI 命令行入口，适合终端和 JSON 输出
- 按地区定制的抓取策略
  - `HK`、`CN` 当前为 API-first
- `JP` 当前为页面解析
- 统一的结果结构和最低价地区计算

## 页面预览

![UNIQLO cross-region price compare demo](docs/images/readme-demo.png)

## 功能特性

- 同时比较 `JP`（`JPY`）、`HK`（`HKD`）、`CN`（`CNY`）
- 支持一次输入一个或多个 6 位商品编号，例如 `483835`、`484610`
- 展示原币价格、折算人民币价格、当前最低价地区
- 查询失败时保留调试信息，便于后续修规则
- 无需安装 npm 依赖，Node.js `18+` 即可运行

## 快速开始

### 1. 启动本地 Web 页面

```bash
node server.js
```

打开：

```text
http://localhost:3000
```

### 2. 使用 CLI

```bash
node scripts/compare-by-code.js 483835 484150
```

从文件读取商品编号：

```bash
node scripts/compare-by-code.js --file codes.txt
```

输出为 JSON：

```bash
node scripts/compare-by-code.js --file codes.txt --format json --out result.json
```

保留失败详情到 `debug.errors`：

```bash
node scripts/compare-by-code.js --file codes.txt --format json --verbose
```

显式指定地区：

```bash
node scripts/compare-by-code.js --regions jp,hk,cn 484610
```

## 运行要求

- Node.js `18+`
- 当前仓库在 macOS 下验证最多
- 本地 Chrome 或兼容浏览器为可选项
  - 仅在 HTML 回退解析时使用
  - 如果不在默认 macOS 路径下，请设置 `CHROME_BIN`

## 工作方式

当前按地区使用不同策略：

- `JP`：搜索页 / 商品页 HTML 解析
- `HK`：优先调用 `https://d.uniqlo.com.hk/p/search/products/by-description`
- `CN`：优先调用 `https://d.uniqlo.cn/p/hmall-sc-service/search/searchWithDescriptionAndConditions/zh_CN`

所有地区最终都会归一成统一结果结构：

- `productCode`
- `regions.jp/hk/cn`
- `price`
- `currency`
- `priceCny`
- `url`
- `lowestRegion`
- `lowestPriceCny`
- `capturedAt`

## 配置项

### 地区页面地址覆盖

如果优衣库调整了搜索页路径，可以覆盖默认页面地址：

```bash
export UNIQLO_JP_URLS="https://www.uniqlo.com/jp/ja/search?q={code}&queryRelaxationFlag=true"
export UNIQLO_HK_URLS="https://www.uniqlo.com.hk/zh_HK/search.html?description={code}"
export UNIQLO_CN_URLS="https://www.uniqlo.cn/search.html?description={code}&searchType=1"
```

### 浏览器回退路径

```bash
export CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

### 汇率覆盖

默认会从 `frankfurter.app` 获取汇率，也可以手动固定：

```bash
export FX_JPY_CNY=0.048
export FX_HKD_CNY=0.92
```

## 测试

核心比价测试：

```bash
node --test tests/uniqlo-compare.test.js
```

网络夹具测试：

```bash
node scripts/network/run-all-tests.js
```

## 项目结构

```text
.
├── .github/
│   ├── ISSUE_TEMPLATE/
│   └── PULL_REQUEST_TEMPLATE.md
├── CODE_OF_CONDUCT.md
├── CONTRIBUTING.md
├── app.js
├── index.html
├── server.js
├── style.css
├── scripts/
│   ├── compare-by-code.js
│   ├── uniqlo-compare-lib.js
│   └── network/
├── tests/
│   ├── uniqlo-compare.test.js
│   └── network/
└── docs/
    ├── images/
    │   └── readme-demo.png
    ├── release-checklist.md
    ├── uniqlo-poc.md
    └── open-source-copy.md
```

## 说明与限制

- 这是一个面向研究和个人使用场景的比价工具，不是官方接入方案。
- 上游接口、页面结构、风控策略和 payload 都可能随时变化。
- 不同地区的页面或 API 可能独立失效。
- 比价结果只代表抓取当时的页面 / 接口状态与汇率。

## 免责声明

- 本仓库仅用于研究、调试和个人工具用途。
- 它与 UNIQLO / Fast Retailing 没有关联，也不代表官方立场。
- 若你准备公开发布，请自行评估目标站点的使用条款、频率限制和法律风险。

## 更多文档

- 技术 PoC 说明：[`docs/uniqlo-poc.md`](docs/uniqlo-poc.md)
- 贡献说明：[`CONTRIBUTING.md`](CONTRIBUTING.md)
- 行为准则：[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md)
- 发布检查清单：[`docs/release-checklist.md`](docs/release-checklist.md)
- 发布文案建议：[`docs/open-source-copy.md`](docs/open-source-copy.md)
