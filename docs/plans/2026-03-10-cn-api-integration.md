# CN API Integration Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Use the discovered CN product search API so mainland queries return stable prices instead of falling back to blocked HTML pages.

**Architecture:** Add a CN-specific API helper that POSTs the provided search payload to `d.uniqlo.cn`, reads product data from `resp[1]`, normalizes the best matching product into the existing region result shape, and runs before rendered DOM / HTML parsing. Keep the existing HTML path as fallback for resilience.

**Tech Stack:** Node.js, built-in `node:test`, plain browser JS frontend, custom comparison library in `scripts/uniqlo-compare-lib.js`

---

### Task 1: Capture the CN API response shape in tests

**Files:**
- Modify: `tests/uniqlo-compare.test.js`
- Test: `tests/uniqlo-compare.test.js`

**Step 1: Write the failing test**

Add a unit test for the CN API normalization helper using the live response shape: `resp[1][0]`, `code`, `originPrice`, `minPrice`, `name`, `productCode`.

**Step 2: Run test to verify it fails**

Run: `node --test tests/uniqlo-compare.test.js`
Expected: FAIL because the CN API helper does not exist yet.

### Task 2: Implement the CN API-first path

**Files:**
- Modify: `scripts/uniqlo-compare-lib.js`
- Test: `tests/uniqlo-compare.test.js`

**Step 1: Write minimal implementation**

Add:
- a POST helper for `https://d.uniqlo.cn/p/hmall-sc-service/search/searchWithDescriptionAndConditions/zh_CN`
- a parser for `resp[1]`
- a stable CN product-detail URL from `productCode`
- an API-first branch in `fetchRegionProduct` for `cn`

**Step 2: Run tests**

Run: `node --test tests/uniqlo-compare.test.js`
Expected: PASS for the new CN API coverage and existing tests.

### Task 3: Verify live CN behavior

**Files:**
- Modify: `scripts/uniqlo-compare-lib.js`
- Test: `scripts/compare-by-code.js`

**Step 1: Run live verification**

Run: `node scripts/compare-by-code.js --regions cn --format json --verbose 484610`
Expected: CN returns a real price from the API instead of `AccessDeny`.

**Step 2: Re-run the full three-region check**

Run: `node scripts/compare-by-code.js --regions jp,hk,cn --format json --verbose 484610`
Expected: JP, HK, and CN all return prices for the sample code.
