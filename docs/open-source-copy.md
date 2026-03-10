# Open Source Copy

可复用的开源发布文案，适合 GitHub、Gitee、Release 说明或项目列表页。

## 仓库名称建议

- `uniqlo-cross-region-price-compare`
- `uniqlo-price-compare`

## 中文一句话描述

基于 6 位商品编号对比优衣库日本、香港和中国大陆价格的轻量工具。

## 中文短描述

一个轻量的 Node.js 优衣库跨地区比价工具，包含本地 Web UI 和 CLI。支持抓取日本、香港和中国大陆价格，统一折算为人民币，并标出最低价地区。

## 中文长描述

这个项目用于根据 6 位商品编号，对比优衣库在日本、香港和中国大陆三个地区的价格。它同时提供本地浏览器页面和命令行入口，把不同地区的抓取结果归一成统一结构，并折算成人民币，方便直接做横向比较。

当前实现对香港和中国大陆采用 API-first，对日本保留页面解析方案，并在需要时使用 HTML 兜底。这个仓库更适合作为调试、个人工具和研究型自动化项目，而不是官方商城接入。

## English One-Line Description

Compare UNIQLO prices across Japan, Hong Kong, and mainland China by six-digit product code.

## English Short Description

A lightweight Node.js project with both web UI and CLI for UNIQLO cross-region price comparison, including CNY conversion and lowest-region highlighting.

## English Longer Description

This project compares UNIQLO prices across Japan, Hong Kong, and mainland China using a six-digit product code. It provides both a local browser UI and a CLI, normalizes region-specific responses into a shared output format, and converts prices into CNY for easier cross-region comparison.

The current implementation uses API-first integrations for Hong Kong and mainland China, while retaining HTML parsing where needed as fallback behavior. The repository is intended for personal tooling, debugging, and research-oriented automation rather than as an official commerce integration.

## 建议 Topics / Tags

- `nodejs`
- `price-comparison`
- `web-scraping`
- `cli-tool`
- `frontend`
- `uniqlo`
- `cross-region`
- `automation`

## 首次发布文案

首个公开版本，包含：

- 本地 Web UI
- CLI 命令行入口
- `JP / HK / CN` 三地区支持
- 人民币折算
- `HK` / `CN` 的 API-first 适配
- 解析规则与地区接入的回归测试

## 发布前检查

建议在真正公开前检查：

- 选择并补上许可证
- 评估 `docs/plans/` 是否要继续公开
- 再次确认上游站点的频率限制、风控和法律风险
- 更完整的发布检查项见 `docs/release-checklist.md`
