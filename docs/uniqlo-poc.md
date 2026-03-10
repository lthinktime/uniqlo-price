# UNIQLO Cross-Region Price PoC

This PoC accepts one or more six-digit product codes such as `483835` or `484150`, then tries to fetch price data for:

- `JP` (`JPY`)
- `HK` (`HKD`)
- `CN` (`CNY`)

It converts all prices to `CNY` and prints either a terminal table or JSON.

## Run

Start the local server:

```bash
node server.js
```

Then open:

```txt
http://localhost:3000
```

The browser page submits to the local `/api/compare` endpoint, and the server performs the cross-region fetches.

## CLI
```bash
node scripts/compare-by-code.js 483835 484150
```

Read codes from a file:

```bash
node scripts/compare-by-code.js --file codes.txt
```

JSON output:

```bash
node scripts/compare-by-code.js --file codes.txt --format json --out result.json
```

Verbose mode keeps failed URL attempts in the JSON debug fields:

```bash
node scripts/compare-by-code.js --file codes.txt --format json --verbose
```

## Notes

- The script uses Node's built-in `fetch`, so Node `18+` is required.
- `HK` and `CN` now prefer a full rendered DOM via local Chrome headless before falling back to plain `fetch`.
- If Chrome is not in the default macOS app path, set `CHROME_BIN` to your browser binary.
- Default region URLs are currently pinned to the verified search pages below. If a region route changes, override it with env vars:
- Current defaults are aligned to known search routes:
  - `JP`: `https://www.uniqlo.com/jp/ja/search?q={code}&queryRelaxationFlag=true`
  - `HK`: `https://www.uniqlo.com.hk/zh_HK/search.html?description={code}`
  - `CN`: `https://www.uniqlo.cn/search.html?description={code}&searchType=1`

```bash
export UNIQLO_JP_URLS="https://www.uniqlo.com/jp/ja/search?q={code}&queryRelaxationFlag=true"
export UNIQLO_HK_URLS="https://www.uniqlo.com.hk/zh_HK/search.html?description={code}"
export UNIQLO_CN_URLS="https://www.uniqlo.cn/search.html?description={code}&searchType=1"
export CHROME_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

- FX defaults to `frankfurter.app`. You can pin rates manually:

```bash
export FX_JPY_CNY=0.048
export FX_HKD_CNY=0.92
```

## Expected Output Fields

- `productCode`
- `regions.jp/hk/cn`
- `price`
- `currency`
- `priceCny`
- `url`
- `lowestRegion`
- `capturedAt`

## Manual Validation

1. Run with 2 known JP product codes and confirm JP prices resolve.
2. Confirm `HK` and `CN` either resolve a price or return `found: false`.
3. Open returned URLs and verify the displayed price matches the script output.
4. Re-run with fixed FX env vars and verify `priceCny` changes accordingly.
