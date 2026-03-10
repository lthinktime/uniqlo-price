# HK API Integration Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Use the discovered HK product search API to return a stable Hong Kong price before falling back to fragile HTML parsing.

**Architecture:** Add an HK-specific API helper that POSTs the search payload to `d.uniqlo.com.hk`, normalizes the best matching `productList` item into the existing region result shape, and runs ahead of rendered DOM / HTML scraping. Keep the current page parsing path as a fallback so the external contract to the frontend stays unchanged.

**Tech Stack:** Node.js, built-in `node:test`, plain browser JS frontend, custom comparison library in `scripts/uniqlo-compare-lib.js`

---

### Task 1: Capture the HK API response shape in tests

**Files:**
- Modify: `tests/uniqlo-compare.test.js`
- Test: `tests/uniqlo-compare.test.js`

**Step 1: Write the failing test**

Add a unit test for the HK API normalization helper using the live response shape: `resp[0].productList[0]`, `code`, `masterSpuCode`, `minPrice`, `originPrice`, `shortName`, and `productCode`.

**Step 2: Run test to verify it fails**

Run: `node --test tests/uniqlo-compare.test.js`
Expected: FAIL because the HK API helper does not exist yet.

**Step 3: Commit**

Skip commit during this session.

### Task 2: Implement the HK API-first path

**Files:**
- Modify: `scripts/uniqlo-compare-lib.js`
- Test: `tests/uniqlo-compare.test.js`

**Step 1: Write minimal implementation**

Add:
- a POST helper for `https://d.uniqlo.com.hk/p/search/products/by-description`
- a parser that chooses the best matching product for the requested six-digit code
- a stable product-detail URL built from `productCode`
- an API-first branch in `fetchRegionProduct` for `hk`

**Step 2: Run tests**

Run: `node --test tests/uniqlo-compare.test.js`
Expected: PASS for the new HK API coverage and existing parser tests.

**Step 3: Commit**

Skip commit during this session.

### Task 3: Verify live HK behavior

**Files:**
- Modify: `scripts/uniqlo-compare-lib.js`
- Test: `scripts/compare-by-code.js`

**Step 1: Run live verification**

Run: `node scripts/compare-by-code.js --regions hk --format json --verbose 484610`
Expected: HK returns a real price from the API instead of a browser error / page-snippet fallback.

**Step 2: Re-run the full three-region check**

Run: `node scripts/compare-by-code.js --regions jp,hk,cn --format json --verbose 484610`
Expected: JP and HK return real prices, CN remains unchanged until a CN endpoint is added.

**Step 3: Summarize residual scope**

Document that CN still needs its own stable data source.
