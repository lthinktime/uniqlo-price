# Contributing

感谢你考虑为这个项目提交改动。

这个仓库刻意保持得比较小。最容易 review 的变更通常具备三个特点：范围收敛、带测试、按地区拆分清楚。

## 本地环境

要求：

- Node.js `18+`
- 当前仓库在 macOS 下验证最多
- Chrome 或兼容浏览器可选，仅用于 HTML 回退渲染

启动本地页面：

```bash
node server.js
```

运行 CLI：

```bash
node scripts/compare-by-code.js 484610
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

如果你修改了解析逻辑或 API 归一化逻辑，请在同一个提交里补上或更新测试。

## 改动建议

- 尽量保持改动小而聚焦。
- 如果某个地区有稳定接口，优先走 API-first。
- 除非有充分理由，否则保留 HTML 解析作为兜底。
- 不要破坏 Web UI 和 CLI 共用的统一输出结构。
- 修 bug 时优先补回归测试，覆盖旧的失败路径。

## 地区相关改动

调整任一地区时，建议遵循下面的顺序：

- 先确认线上请求或页面的真实结构
- 再把响应样本写进测试或夹具
- 匹配逻辑优先依赖 6 位商品编号，而不是只看商品名
- 保留 `debug` 字段，保证失败时还能排查

## Pull Request 建议

一个更容易 review 的 PR，通常至少包含：

- 变更摘要
- 影响地区
- 实际跑过的测试命令
- 如果依赖线上接口，附上简短的实测说明

## 正式公开前

仓库没有替你预设许可证。正式开源前，请明确选择并补上 `LICENSE`。
