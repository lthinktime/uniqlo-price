"use strict";

const form = document.getElementById("search-form");
const codesInput = document.getElementById("codes");
const submitBtn = document.getElementById("submit-btn");
const sampleBtn = document.getElementById("sample-btn");
const statusEl = document.getElementById("status");
const metricTotalEl = document.getElementById("metric-total");
const metricFoundEl = document.getElementById("metric-found");
const metricFxEl = document.getElementById("metric-fx");
const summaryEl = document.getElementById("summary");
const resultBodyEl = document.getElementById("result-body");
const capturedAtEl = document.getElementById("captured-at");

const SAMPLE_CODES = ["483835", "484150", "470549"];

sampleBtn.addEventListener("click", () => {
  codesInput.value = SAMPLE_CODES.join("\n");
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const codes = parseCodes(codesInput.value);
  const regions = Array.from(form.querySelectorAll("input[name='regions']:checked")).map((input) => input.value);

  if (codes.length === 0) {
    setStatus("请先输入至少一个 6 位商品番号。", true);
    return;
  }

  if (regions.length === 0) {
    setStatus("请至少选择一个地区。", true);
    return;
  }

  submitBtn.disabled = true;
  setStatus("正在抓取价格，请稍候...");
  renderLoadingState();

  try {
    const response = await fetch("/api/compare", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({ codes, regions }),
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error || "查询失败");
    }

    renderResults(payload.results, regions);
    setStatus(`查询完成，共 ${payload.results.length} 个商品。`);
  } catch (error) {
    renderErrorState(error.message || "查询失败");
    setStatus(error.message || "查询失败", true);
  } finally {
    submitBtn.disabled = false;
  }
});

function parseCodes(raw) {
  const matches = String(raw || "").match(/\d{6}/g) || [];
  return Array.from(new Set(matches));
}

function setStatus(message, isError) {
  statusEl.textContent = message;
  statusEl.dataset.tone = isError ? "error" : "default";
}

function renderLoadingState() {
  metricTotalEl.textContent = "-";
  metricFoundEl.textContent = "-";
  metricFxEl.textContent = "-";
  capturedAtEl.textContent = "查询中";
  summaryEl.innerHTML = "";
  resultBodyEl.innerHTML = '<tr><td colspan="5" class="empty">查询中...</td></tr>';
}

function renderErrorState(message) {
  metricTotalEl.textContent = "0";
  metricFoundEl.textContent = "0";
  metricFxEl.textContent = "-";
  capturedAtEl.textContent = "请求失败";
  summaryEl.innerHTML = "";
  resultBodyEl.innerHTML = `<tr><td colspan="5" class="empty">${escapeHtml(message)}</td></tr>`;
}

function renderResults(results, regions) {
  const totalFound = results.reduce((count, result) => {
    return count + regions.filter((region) => result.regions[region] && result.regions[region].found).length;
  }, 0);
  const fxSource = results[0] && results[0].fx ? results[0].fx.source : "-";
  const capturedAt = results[0] ? formatDate(results[0].capturedAt) : "暂无结果";

  metricTotalEl.textContent = String(results.length);
  metricFoundEl.textContent = String(totalFound);
  metricFxEl.textContent = fxSource;
  capturedAtEl.textContent = capturedAt;

  summaryEl.innerHTML = results.map(renderSummaryCard).join("");
  resultBodyEl.innerHTML = results.length ? results.map(renderTableRow).join("") : '<tr><td colspan="5" class="empty">暂无结果</td></tr>';
}

function renderSummaryCard(result) {
  const lowest = result.lowestRegion ? `${result.lowestRegion} / RMB ${result.lowestPriceCny}` : "未找到";
  return `
    <article class="card summary-card">
      <div class="summary-code">${escapeHtml(result.productCode)}</div>
      <div class="summary-lowest">${escapeHtml(lowest)}</div>
      <div class="summary-links">${renderRegionPills(result)}</div>
    </article>
  `;
}

function renderRegionPills(result) {
  return ["jp", "hk", "cn"]
    .map((region) => {
      const item = result.regions[region];
      if (!item || !item.found) {
        return `<span class="pill muted-pill">${region.toUpperCase()} ${escapeHtml(getRegionFailureLabel(item))}</span>`;
      }
      return `<a class="pill" href="${escapeAttr(item.url || "#")}" target="_blank" rel="noreferrer">${region.toUpperCase()} ${escapeHtml(item.currency)} ${escapeHtml(String(item.price))}</a>`;
    })
    .join("");
}

function renderTableRow(result) {
  return `
    <tr>
      <td>
        <div class="code-cell">${escapeHtml(result.productCode)}</div>
      </td>
      ${renderRegionCell(result.regions.jp)}
      ${renderRegionCell(result.regions.hk)}
      ${renderRegionCell(result.regions.cn)}
      <td>${result.lowestRegion ? `<span class="badge">${escapeHtml(result.lowestRegion)}</span><div class="sub">RMB ${escapeHtml(String(result.lowestPriceCny))}</div>` : '<span class="sub">未找到</span>'}</td>
    </tr>
  `;
}

function renderRegionCell(item) {
  if (!item || !item.found) {
    const label = getRegionFailureLabel(item);
    const debug = item && item.debug && item.debug.errors ? `<details class="debug"><summary>查看调试</summary><pre>${escapeHtml(item.debug.errors.join("\n"))}</pre></details>` : "";
    return `<td><span class="sub">${escapeHtml(label)}</span>${debug}</td>`;
  }

  const title = item.title ? `<div class="title">${escapeHtml(item.title)}</div>` : "";
  const link = item.url ? `<a class="link" href="${escapeAttr(item.url)}" target="_blank" rel="noreferrer">打开商品页</a>` : "";
  const debug =
    item.debug && (item.debug.source || item.debug.score || item.debug.usedSearchSnippet)
      ? `<details class="debug"><summary>查看调试</summary><pre>${escapeHtml(JSON.stringify(item.debug, null, 2))}</pre></details>`
      : "";

  return `
    <td>
      <div class="price">${escapeHtml(item.currency)} ${escapeHtml(String(item.price))}</div>
      <div class="sub">RMB ${escapeHtml(String(item.priceCny ?? "-"))}</div>
      ${title}
      ${link}
      ${debug}
    </td>
  `;
}

function getRegionFailureLabel(item) {
  const errors = item && item.debug && Array.isArray(item.debug.errors) ? item.debug.errors.join("\n") : "";
  if (/AccessDeny|访问受限|Restricted Access|Tencent Cloud EdgeOne|security policy/i.test(errors)) {
    return "访问受限";
  }
  if (/ERR_[A-Z0-9_]+|render-failed|连接|无法访问此网站/i.test(errors)) {
    return "连接失败";
  }
  return "未找到";
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "暂无结果";
  return new Intl.DateTimeFormat("zh-CN", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function escapeAttr(value) {
  return escapeHtml(value);
}
