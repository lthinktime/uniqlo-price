# HK CN Price Fix Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Make HK and CN region queries stop misreporting or hiding prices when the live site returns error shells, and add a safer fallback path that only reports prices from valid product content.

**Architecture:** Tighten the parser so it rejects Chrome/network error pages and only accepts search-snippet matches that are clearly tied to the requested product. Add regression tests for the current HK failure mode and for CN app-shell/error-shell inputs so the UI shows accurate state instead of false prices. If a stable CN fallback endpoint is discovered during implementation, wire it in behind the existing region fetch flow without changing the frontend contract.

**Tech Stack:** Node.js, built-in `node:test`, plain browser JS frontend, custom HTML parsing in `scripts/uniqlo-compare-lib.js`

---

### Task 1: Capture the current failure as tests

**Files:**
- Modify: `tests/uniqlo-compare.test.js`
- Test: `tests/uniqlo-compare.test.js`

**Step 1: Write the failing test**

Add a test that feeds the HK Chrome network error page into the parser and asserts it does not return `found: true` or a bogus numeric price. Add a CN test that feeds the current search app shell or AccessDeny page into the parser and asserts it resolves as not found.

**Step 2: Run test to verify it fails**

Run: `node --test tests/uniqlo-compare.test.js`
Expected: FAIL because the current HK parser can promote an error page into a fake price match.

**Step 3: Commit**

Skip commit during this session.

### Task 2: Harden the HTML parsing pipeline

**Files:**
- Modify: `scripts/uniqlo-compare-lib.js`
- Test: `tests/uniqlo-compare.test.js`

**Step 1: Write the minimal implementation**

Add guards that detect obvious non-product documents such as Chrome error pages and provider AccessDeny pages. Make search-snippet parsing require stronger evidence that the snippet belongs to the requested product before accepting a price. Prefer explicit product links/titles over any nearby numeric match.

**Step 2: Run tests to verify the parser fix**

Run: `node --test tests/uniqlo-compare.test.js`
Expected: PASS for the new regression coverage and existing parser tests.

**Step 3: Commit**

Skip commit during this session.

### Task 3: Try a CN fallback fetch path if a stable endpoint is available

**Files:**
- Modify: `scripts/uniqlo-compare-lib.js`
- Test: `tests/uniqlo-compare.test.js`

**Step 1: Add a failing test for the fallback shape**

If a CN JSON endpoint is discovered, add a unit test for its response parsing using a fixture embedded in the test file.

**Step 2: Implement the fallback**

Request the fallback endpoint from `fetchRegionProduct` before returning `found: false` for CN, then normalize the response into the existing `{ found, price, currency, url, title, debug }` shape.

**Step 3: Run tests**

Run: `node --test tests/uniqlo-compare.test.js`
Expected: PASS, including new fallback coverage.

**Step 4: Commit**

Skip commit during this session.

### Task 4: Verify end-to-end behavior with the compare script

**Files:**
- Modify: `scripts/uniqlo-compare-lib.js`
- Test: `scripts/compare-by-code.js`

**Step 1: Run the live comparison check**

Run: `node scripts/compare-by-code.js --regions jp,hk,cn --format json --verbose 484610`
Expected: HK no longer reports a bogus giant price from an error page, and CN either returns a real price through a fallback or a truthful debug reason explaining the site restriction.

**Step 2: Summarize residual risk**

Document whether CN remains blocked by upstream anti-bot controls so the user understands any remaining limitation is upstream, not a display bug.
