# Open Source Docs Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Prepare this project for public release with a clear README and a few supporting publication documents.

**Architecture:** Keep runtime code unchanged and focus on documentation. Add a top-level README for users, a CONTRIBUTING guide for collaborators, and a short copy deck for GitHub/Gitee repository descriptions.

**Tech Stack:** Markdown, Node.js project structure, existing local docs

---

### Task 1: Write the public README

**Files:**
- Create: `README.md`
- Reference: `docs/uniqlo-poc.md`

**Step 1: Cover user-facing essentials**

Document:
- what the project does
- supported regions
- CLI and web usage
- configuration
- testing
- limitations and disclaimer

**Step 2: Verify commands match the actual repo**

Check the README commands against `server.js`, `scripts/compare-by-code.js`, and the test commands already used in this repo.

### Task 2: Add contributor-facing docs

**Files:**
- Create: `CONTRIBUTING.md`

**Step 1: Keep contribution guidance short and practical**

Document:
- local prerequisites
- how to run tests
- how to add/adjust region parsers and API adapters
- expectations for small, test-backed changes

### Task 3: Add publication copy

**Files:**
- Create: `docs/open-source-copy.md`

**Step 1: Provide reusable publishing text**

Add:
- a one-line repo description
- a short project summary
- suggested topics / tags
- a release blurb for the first public version
