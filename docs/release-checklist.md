# Release Checklist

面向首次公开发布的最小检查清单。

## 1. 仓库元信息

- [ ] 确定仓库名称、简介和 Topics
- [ ] 选择并补上 `LICENSE`
- [ ] 确认 `README.md`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md` 已可直接对外阅读
- [ ] 确认是否保留 `docs/plans/` 等内部过程文档

## 2. 合规与风险

- [ ] 再次评估目标站点的使用条款、请求频率和法律风险
- [ ] 删除不应公开的账号、Cookie、Token、抓包记录或本地路径
- [ ] 检查示例命令和截图里是否包含个人信息

## 3. 代码与运行

- [ ] 本地运行 `node server.js`，确认 Web 页面可用
- [ ] 本地运行 `node scripts/compare-by-code.js --regions jp,hk,cn 484610`
- [ ] 确认 `JP / HK / CN` 三地区仍能返回当前结果
- [ ] 如果上游结构有变，先更新解析规则或 API 归一化逻辑

## 4. 测试

- [ ] 运行 `node --test tests/uniqlo-compare.test.js`
- [ ] 运行 `node scripts/network/run-all-tests.js`
- [ ] 如本次改动依赖线上接口，补一条简短的实测记录

## 5. 发布素材

- [ ] 准备仓库首页截图或演示 GIF
- [ ] 准备首个 release 标题和说明
- [ ] 准备一段中文和一段英文仓库简介
- [ ] 确认 `docs/open-source-copy.md` 中的文案仍然准确

## 6. 发布后维护

- [ ] 预留 issue / PR 的响应方式和维护预期
- [ ] 明确哪些地区当前是 API-first，哪些仍然依赖 HTML 回退
- [ ] 准备在上游接口失效时更新 `README.md` 的限制说明
