/**
 * 纳指100场外额度监控 - 前台看板交互逻辑
 */

// DOM 元素引用
const overviewDirectTotal = document.getElementById("overviewDirectTotal");
const overviewProxyTotal = document.getElementById("overviewProxyTotal");
const overviewOpenCount = document.getElementById("overviewOpenCount");
const overviewOpenSub = document.getElementById("overviewOpenSub");
const overviewRadarStatus = document.getElementById("overviewRadarStatus");
const overviewRadarSub = document.getElementById("overviewRadarSub");
const overviewProxySub = document.getElementById("overviewProxySub");

const tabDirect = document.getElementById("tabDirect");
const tabProxy = document.getElementById("tabProxy");
const tabMarket = document.getElementById("tabMarket");
const directBadge = document.getElementById("directBadge");
const proxyBadge = document.getElementById("proxyBadge");
const marketBadge = document.getElementById("marketBadge");

const filterBar = document.getElementById("filterBar");
const searchInput = document.getElementById("searchInput");
const directFilterPills = document.getElementById("directFilterPills");
const proxyFilterPills = document.getElementById("proxyFilterPills");
const listEl = document.getElementById("list");
const marketContainer = document.getElementById("marketContainer");

// 纳指行情视图元素
const marketStatusPill = document.getElementById("marketStatusPill");
const marketCurrentPrice = document.getElementById("marketCurrentPrice");
const marketChangeBadge = document.getElementById("marketChangeBadge");
const marketOpen = document.getElementById("marketOpen");
const marketPrevClose = document.getElementById("marketPrevClose");
const marketHigh = document.getElementById("marketHigh");
const marketLow = document.getElementById("marketLow");
const market52Week = document.getElementById("market52Week");
const marketAmplitude = document.getElementById("marketAmplitude");
const marketTime = document.getElementById("marketTime");

const btnPeriod30 = document.getElementById("btnPeriod30");
const btnPeriod60 = document.getElementById("btnPeriod60");
const chartRangeText = document.getElementById("chartRangeText");
const chartSvgWrap = document.getElementById("chartSvgWrap");
const chartTooltip = document.getElementById("chartTooltip");
const trendSvg = document.getElementById("trendSvg");

const refreshBtn = document.getElementById("refreshBtn");
const refreshIcon = document.getElementById("refreshIcon");
const refreshText = document.getElementById("refreshText");

const settingsBtn = document.getElementById("settingsBtn");
const settingsPanel = document.getElementById("settingsPanel");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const settingNotify = document.getElementById("settingNotify");
const settingBadge = document.getElementById("settingBadge");
const testNotifyBtn = document.getElementById("testNotifyBtn");

const editModal = document.getElementById("editModal");
const modalFundName = document.getElementById("modalFundName");
const modalBaseInfo = document.getElementById("modalBaseInfo");
const modalInput = document.getElementById("modalInput");
const modalResetBtn = document.getElementById("modalResetBtn");
const modalCancelBtn = document.getElementById("modalCancelBtn");
const modalSaveBtn = document.getElementById("modalSaveBtn");

const toast = document.getElementById("toast");
const toastText = document.getElementById("toastText");

// 运行态状态
let currentTab = "DIRECT"; // "DIRECT" | "PROXY" | "MARKET"
let cachedData = null;
let customQuotas = {};
let searchKeyword = "";
let directFilter = "ALL"; // "ALL" | "RECENT"
let proxyFilter = "ALL"; // "ALL" | "OPEN" | "A" | "C"

// 行情相关状态
let marketQuote = null;
let klineData = [];
let chartDaysCount = 30;
let activeEditingItem = null;
let toastTimer = null;

// 显示轻量 Toast 提示
function showToast(msg) {
  if (toastTimer) clearTimeout(toastTimer);
  toastText.textContent = msg;
  toast.classList.add("show");
  toastTimer = setTimeout(() => {
    toast.classList.remove("show");
  }, 1800);
}

// 复制到剪贴板
async function copyToClipboard(text, label = "") {
  try {
    await navigator.clipboard.writeText(text);
    showToast(`已复制 ${label || text}`);
  } catch (err) {
    const input = document.createElement("input");
    input.value = text;
    document.body.appendChild(input);
    input.select();
    document.execCommand("copy");
    document.body.removeChild(input);
    showToast(`已复制 ${label || text}`);
  }
}

// 获取直销项的当前额度
function getDirectQuota(item) {
  const officialQuota = item.realtimeQuota !== undefined ? item.realtimeQuota : item.baseQuota;
  return customQuotas[item.code] !== undefined ? customQuotas[item.code] : officialQuota;
}

// 渲染全局概览看板
function renderOverview() {
  if (!cachedData) {
    overviewDirectTotal.textContent = "--";
    overviewProxyTotal.textContent = "--";
    overviewRadarStatus.textContent = "--";
    if (overviewOpenCount) overviewOpenCount.textContent = "--";
    return;
  }

  const directList = cachedData.directList || [];
  const proxyList = cachedData.proxyList || [];

  const directTotal = directList.reduce((sum, item) => sum + Number(getDirectQuota(item) || 0), 0);
  const openLimited = proxyList.filter(x => x.amount > 0 && !x.isUnlimited);
  const openUnlimited = proxyList.filter(x => x.isUnlimited);
  const proxyTotal = openLimited.reduce((sum, item) => sum + Number(item.amount || 0), 0);
  const totalOpenCount = openLimited.length + openUnlimited.length;
  const recentDirect = directList.filter(x => x.isRecent);

  overviewDirectTotal.textContent = `¥${directTotal}`;
  overviewProxyTotal.textContent = `¥${proxyTotal}`;
  overviewProxySub.textContent = `${openLimited.length} 只限额渠道`;

  if (overviewOpenCount) {
    overviewOpenCount.textContent = `${totalOpenCount} 只`;
    overviewOpenSub.textContent = `包含 ${openUnlimited.length} 只不限额`;
  }

  if (recentDirect.length > 0) {
    overviewRadarStatus.textContent = `${recentDirect.length} 只变动`;
    overviewRadarStatus.style.color = "var(--warning)";
    overviewRadarSub.textContent = "7日内有新公告";
    directBadge.textContent = `${recentDirect.length} 变动`;
    directBadge.className = "segment-badge alert";
  } else {
    overviewRadarStatus.textContent = "平稳";
    overviewRadarStatus.style.color = "var(--text-primary)";
    overviewRadarSub.textContent = "近期无调整";
    directBadge.textContent = `${directList.length}`;
    directBadge.className = "segment-badge";
  }

  proxyBadge.textContent = `${totalOpenCount} 开放`;
}

// 渲染直销列表项
function renderDirectList(directList) {
  let list = directList;

  // 1. 过滤：近期变动
  if (directFilter === "RECENT") {
    list = list.filter(item => item.isRecent);
  }

  // 2. 搜索过滤
  if (searchKeyword.trim()) {
    const kw = searchKeyword.trim().toLowerCase();
    list = list.filter(item =>
      item.code.toLowerCase().includes(kw) ||
      item.name.toLowerCase().includes(kw) ||
      (item.appName && item.appName.toLowerCase().includes(kw))
    );
  }

  if (list.length === 0) {
    listEl.innerHTML = `<div class="empty-state">没有找到符合条件的直销基金</div>`;
    return;
  }

  listEl.innerHTML = list.map(item => {
    const quota = getDirectQuota(item);
    const isCustom = customQuotas[item.code] !== undefined && customQuotas[item.code] !== item.baseQuota;
    const noticeUrl = item.noticeUrl || `https://fund.eastmoney.com/${item.code}.html`;
    const hasNoticeConflict = item.isRecent && isCustom;

    return `
      <div class="card-item">
        <div class="item-header">
          <div class="fund-name">
            <span>${item.name}</span>
            ${item.appName ? `<span class="company-tag">${item.appName}</span>` : ""}
          </div>
          <div class="quota-badge open direct-editable" data-edit-code="${item.code}" title="点击调整额度">
            <span>¥${quota} /日</span>
            ${isCustom ? `<span class="edit-hint">(自定)</span>` : ""}
          </div>
        </div>

        <div class="item-meta">
          <span class="code-btn" data-copy-code="${item.code}" title="点击复制代码">
            <code>${item.code}</code>
          </span>
          <span class="status-text ${item.isRecent ? 'alert' : ''}">
            <span class="dot-indicator ${item.isRecent ? 'active' : ''}"></span>
            <span>${item.isRecent ? `${item.daysAgoText || "近期"}新公告` : (item.publishDate !== "-" ? item.publishDate : "近期无调整")}</span>
          </span>
        </div>

        ${hasNoticeConflict ? `
          <div style="margin-top: 6px; padding: 4px 8px; background: var(--warning-dim); border: 1px dashed rgba(245, 158, 11, 0.35); border-radius: 4px; font-size: 11px; color: var(--warning); display: flex; justify-content: space-between; align-items: center;">
            <span>官方最新限额为 ¥${item.baseQuota}（当前仍为你锁定的 ¥${quota}）</span>
            <button class="pill active btn-sync-direct" data-sync-code="${item.code}" style="padding: 1px 7px; font-size: 10px; cursor: pointer;">同步 ¥${item.baseQuota}</button>
          </div>
        ` : ""}

        <div class="notice-box">
          <a class="notice-link" href="${noticeUrl}" target="_blank" title="${item.latestTitle}">
            ${item.latestTitle}
          </a>
          <span class="notice-date">${item.daysAgoText || item.publishDate || ""}</span>
        </div>
      </div>
    `;
  }).join("");

  // 绑定事件：一键同步官方最新限额
  listEl.querySelectorAll(".btn-sync-direct").forEach(btn => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const code = btn.dataset.syncCode;
      delete customQuotas[code];
      chrome.storage.local.set({ customQuotas }, () => {
        showToast("已同步为官方最新限额");
        render();
      });
    });
  });

  // 绑定事件：复制代码
  listEl.querySelectorAll("[data-copy-code]").forEach(el => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      copyToClipboard(el.dataset.copyCode, el.dataset.copyCode);
    });
  });

  // 绑定事件：点击修改直销额度
  listEl.querySelectorAll("[data-edit-code]").forEach(el => {
    el.addEventListener("click", () => {
      const code = el.dataset.editCode;
      const targetItem = directList.find(x => x.code === code);
      if (targetItem) openEditModal(targetItem);
    });
  });
}

// 渲染代销列表项
function renderProxyList(proxyList) {
  let list = proxyList;

  // 1. 快捷筛选
  if (proxyFilter === "OPEN") {
    list = list.filter(item => item.isOpen || item.amount > 0 || item.isUnlimited);
  } else if (proxyFilter === "A") {
    list = list.filter(item => item.name.includes("A") || item.name.includes("I"));
  } else if (proxyFilter === "C") {
    list = list.filter(item => item.name.includes("C") || item.name.includes("F"));
  }

  // 2. 搜索过滤
  if (searchKeyword.trim()) {
    const kw = searchKeyword.trim().toLowerCase();
    list = list.filter(item =>
      item.code.toLowerCase().includes(kw) ||
      item.name.toLowerCase().includes(kw)
    );
  }

  if (list.length === 0) {
    listEl.innerHTML = `<div class="empty-state">没有找到符合条件的代销基金</div>`;
    return;
  }

  listEl.innerHTML = list.map(item => {
    const isUnlimited = item.isUnlimited;
    const isLimited = item.amount > 0 && !item.isUnlimited;
    const isOpen = isLimited || isUnlimited;

    let quotaBadgeClass = "closed";
    let quotaText = item.status || "暂停申购";

    if (isUnlimited) {
      quotaBadgeClass = "unlimited";
      quotaText = "开放 (不限额)";
    } else if (isLimited) {
      quotaBadgeClass = "open";
      quotaText = `¥${item.amount} /日`;
    }

    const isCClass = item.name.includes("C") || item.name.includes("F");
    const classBadgeText = isCClass ? "C类" : "A类";

    return `
      <div class="card-item">
        <div class="item-header">
          <div class="fund-name">
            <span>${item.name}</span>
            <span class="company-tag">${classBadgeText}</span>
          </div>
          <div class="quota-badge ${quotaBadgeClass}">
            ${quotaText}
          </div>
        </div>

        <div class="item-meta">
          <span class="code-btn" data-copy-code="${item.code}" title="点击复制代码">
            <code>${item.code}</code>
          </span>
          <span class="status-text">
            ${isUnlimited ? `起购 ¥${item.minSg || 10} · 额度充足` : (isLimited ? `起购 ¥${item.minSg || 10} · 单日限额 ¥${item.amount}` : `代销状态: ${item.status}`)}
          </span>
        </div>
      </div>
    `;
  }).join("");

  // 绑定事件：复制代码
  listEl.querySelectorAll("[data-copy-code]").forEach(el => {
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      copyToClipboard(el.dataset.copyCode, el.dataset.copyCode);
    });
  });
}

// 主渲染入口
function render() {
  renderOverview();

  if (!cachedData) {
    listEl.innerHTML = `
      <div class="empty-state">
        <p>暂无缓存数据</p>
        <p style="margin-top: 6px;">点击右上角「刷新」按钮立即获取实时额度</p>
      </div>
    `;
    return;
  }

  if (currentTab === "DIRECT") {
    directFilterPills.style.display = "flex";
    proxyFilterPills.style.display = "none";
    renderDirectList(cachedData.directList || []);
  } else {
    directFilterPills.style.display = "none";
    proxyFilterPills.style.display = "flex";
    renderProxyList(cachedData.proxyList || []);
  }
}

// 模态框：编辑直销额度
function openEditModal(item) {
  activeEditingItem = item;
  modalFundName.textContent = item.name;
  const currentVal = getDirectQuota(item);
  const isCustom = customQuotas[item.code] !== undefined;
  const statusTip = isCustom ? `当前状态: 手动设定 ¥${currentVal}` : `当前状态: 官方默认 ¥${item.baseQuota}`;
  const noticeTip = item.isRecent ? ` · ⚡️ 官方近期已发布新调整公告 (${item.publishDate})` : "";
  modalBaseInfo.textContent = `${statusTip}${noticeTip}`;
  modalInput.value = currentVal;
  editModal.classList.add("active");
  modalInput.focus();
  modalInput.select();
}

function closeEditModal() {
  editModal.classList.remove("active");
  activeEditingItem = null;
}

// 保存额度修改
function saveCustomQuota(value) {
  if (!activeEditingItem) return;
  const code = activeEditingItem.code;
  const num = Number(value);
  if (!isNaN(num) && num >= 0) {
    customQuotas[code] = num;
    chrome.storage.local.set({ customQuotas }, () => {
      showToast(`✓ 已将 ${activeEditingItem.name} 额度更新为 ¥${num}`);
      closeEditModal();
      render();
    });
  } else {
    showToast("请输入有效的正数金额");
  }
}

// 恢复默认额度
function resetCustomQuota() {
  if (!activeEditingItem) return;
  const code = activeEditingItem.code;
  delete customQuotas[code];
  chrome.storage.local.set({ customQuotas }, () => {
    showToast(`✓ 已恢复为官方默认额度 (¥${activeEditingItem.baseQuota})`);
    closeEditModal();
    render();
  });
}

// 模态框事件监听
modalCancelBtn.onclick = closeEditModal;
modalSaveBtn.onclick = () => saveCustomQuota(modalInput.value);
modalResetBtn.onclick = resetCustomQuota;
editModal.onclick = (e) => {
  if (e.target === editModal) closeEditModal();
};
modalInput.onkeydown = (e) => {
  if (e.key === "Enter") saveCustomQuota(modalInput.value);
  if (e.key === "Escape") closeEditModal();
};

document.querySelectorAll(".preset-btn").forEach(btn => {
  btn.onclick = () => {
    modalInput.value = btn.dataset.val;
  };
});

// 选项卡切换
tabDirect.onclick = () => {
  if (currentTab === "DIRECT") return;
  currentTab = "DIRECT";
  tabDirect.classList.add("active");
  tabProxy.classList.remove("active");
  tabMarket.classList.remove("active");
  listEl.style.display = "flex";
  filterBar.style.display = "flex";
  marketContainer.style.display = "none";
  render();
};

tabProxy.onclick = () => {
  if (currentTab === "PROXY") return;
  currentTab = "PROXY";
  tabProxy.classList.add("active");
  tabDirect.classList.remove("active");
  tabMarket.classList.remove("active");
  listEl.style.display = "flex";
  filterBar.style.display = "flex";
  marketContainer.style.display = "none";
  render();
};

tabMarket.onclick = () => {
  if (currentTab === "MARKET") return;
  currentTab = "MARKET";
  tabMarket.classList.add("active");
  tabDirect.classList.remove("active");
  tabProxy.classList.remove("active");
  listEl.style.display = "none";
  filterBar.style.display = "none";
  marketContainer.style.display = "flex";
  if (!marketQuote) {
    fetchMarketData();
  } else {
    renderMarketView();
  }
};

// 周期切换（近30日 / 近60日）
btnPeriod30.onclick = () => {
  if (chartDaysCount === 30) return;
  chartDaysCount = 30;
  btnPeriod30.classList.add("active");
  btnPeriod60.classList.remove("active");
  chartRangeText.textContent = "(近30个交易日)";
  drawTrendSvg();
};

btnPeriod60.onclick = () => {
  if (chartDaysCount === 60) return;
  chartDaysCount = 60;
  btnPeriod60.classList.add("active");
  btnPeriod30.classList.remove("active");
  chartRangeText.textContent = "(近60个交易日)";
  drawTrendSvg();
};

// 获取纳指100实时行情与历史K线
async function fetchMarketData() {
  try {
    const quoteUrl = "https://qt.gtimg.cn/q=us.NDX";
    const klineUrl = "https://web.ifzq.gtimg.cn/appstock/app/usfqkline/get?_var=kline_day&param=us.NDX,day,,,60,qfq";

    const [quoteBuf, klineRaw] = await Promise.all([
      fetch(quoteUrl).then(r => r.arrayBuffer()),
      fetch(klineUrl).then(r => r.text())
    ]);

    // 使用 GBK 解码腾讯财经返回内容
    const quoteText = new TextDecoder("gbk").decode(quoteBuf);
    const parts = (quoteText.split('"')[1] || "").split("~");
    if (parts.length > 34) {
      marketQuote = {
        name: parts[1] || "纳斯达克100",
        code: parts[2] || ".NDX",
        price: Number(parts[3]) || 0,
        prevClose: Number(parts[4]) || 0,
        open: Number(parts[5]) || 0,
        time: parts[30] || "-",
        change: Number(parts[31]) || 0,
        changeRate: Number(parts[32]) || 0,
        high: Number(parts[33]) || 0,
        low: Number(parts[34]) || 0,
        amplitude: parts[43] ? `${parts[43]}%` : "-",
        high52: parts[48] || "-",
        low52: parts[49] || "-"
      };
    }

    // 解析日 K 线数据
    const klineJsonStr = klineRaw.replace(/^kline_day=/, "");
    const klineObj = JSON.parse(klineJsonStr);
    const dayArr = klineObj.data?.["us.NDX"]?.day || [];
    klineData = dayArr.map(d => ({
      date: d[0],
      open: Number(d[1]),
      close: Number(d[2]),
      high: Number(d[3]),
      low: Number(d[4]),
      volume: Number(d[5])
    }));

    if (currentTab === "MARKET") {
      renderMarketView();
    }
  } catch (err) {
    console.error("获取纳指行情失败:", err);
  }
}

// 渲染纳指行情面板
function renderMarketView() {
  if (!marketQuote) {
    marketCurrentPrice.textContent = "加载中...";
    return;
  }

  const q = marketQuote;
  const isUp = q.change >= 0;
  const sign = isUp ? "+" : "";

  marketCurrentPrice.textContent = q.price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  marketCurrentPrice.className = `market-price ${isUp ? "market-up" : "market-down"}`;

  marketChangeBadge.textContent = `${sign}${q.change.toFixed(2)} (${sign}${q.changeRate.toFixed(2)}%)`;
  marketChangeBadge.className = `market-change-badge ${isUp ? "market-up-badge" : "market-down-badge"}`;

  marketOpen.textContent = q.open.toFixed(2);
  marketPrevClose.textContent = q.prevClose.toFixed(2);
  marketHigh.textContent = q.high.toFixed(2);
  marketLow.textContent = q.low.toFixed(2);
  market52Week.textContent = `${q.low52} ~ ${q.high52}`;
  marketAmplitude.textContent = q.amplitude;
  marketTime.textContent = q.time.slice(5, 16);

  // 交易状态判定（美东冬令时 UTC 14:30 - 21:00 周一至周五）
  const now = new Date();
  const utcHours = now.getUTCHours();
  const isUsTrading = (utcHours >= 14 && utcHours < 21) && now.getUTCDay() >= 1 && now.getUTCDay() <= 5;

  if (isUsTrading) {
    marketStatusPill.innerHTML = `<span class="dot-indicator" style="background:var(--positive)"></span> 交易中`;
    marketStatusPill.className = "market-status-pill trading";
  } else {
    marketStatusPill.innerHTML = `<span class="dot-indicator"></span> 已收盘`;
    marketStatusPill.className = "market-status-pill";
  }

  drawTrendSvg();
}

// 绘制平滑贝塞尔 SVG 走势图表
function drawTrendSvg() {
  if (!klineData || klineData.length === 0) {
    trendSvg.innerHTML = `<text x="206" y="75" text-anchor="middle" fill="#71717a" font-size="11">暂无走势数据</text>`;
    return;
  }

  const sliceData = klineData.slice(-chartDaysCount);
  const closes = sliceData.map(d => d.close);
  const minVal = Math.min(...closes);
  const maxVal = Math.max(...closes);
  const valRange = maxVal - minVal || 1;

  const w = 412;
  const h = 145;
  const padTop = 16;
  const padBottom = 20;
  const padLeft = 8;
  const padRight = 8;
  const chartW = w - padLeft - padRight;
  const chartH = h - padTop - padBottom;

  const n = sliceData.length;
  const pts = sliceData.map((d, i) => {
    const x = padLeft + (i / (n - 1)) * chartW;
    const y = padTop + (1 - (d.close - minVal) / valRange) * chartH;
    return { x, y, data: d };
  });

  const firstClose = sliceData[0].close;
  const lastClose = sliceData[n - 1].close;
  const isPeriodUp = lastClose >= firstClose;
  const strokeColor = isPeriodUp ? "var(--positive)" : "var(--negative)";
  const stopColor = isPeriodUp ? "#22c55e" : "#f43f5e";

  let linePath = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const prev = pts[i - 1];
    const curr = pts[i];
    const cpX1 = prev.x + (curr.x - prev.x) / 2;
    const cpX2 = cpX1;
    linePath += ` C ${cpX1} ${prev.y}, ${cpX2} ${curr.y}, ${curr.x} ${curr.y}`;
  }

  const areaBottomY = h - padBottom;
  const areaPath = `${linePath} L ${pts[n - 1].x} ${areaBottomY} L ${pts[0].x} ${areaBottomY} Z`;

  const maxLineY = pts.find(p => p.data.close === maxVal)?.y || padTop;
  const minLineY = pts.find(p => p.data.close === minVal)?.y || (h - padBottom);

  trendSvg.innerHTML = `
    <defs>
      <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${stopColor}" stop-opacity="0.14" />
        <stop offset="100%" stop-color="${stopColor}" stop-opacity="0.0" />
      </linearGradient>
    </defs>

    <!-- 参考线与数值 -->
    <line x1="${padLeft}" y1="${maxLineY}" x2="${w - padRight}" y2="${maxLineY}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3,3" />
    <text x="${padLeft}" y="${maxLineY - 4}" fill="#71717a" font-size="9" font-family="monospace">高 ${maxVal.toFixed(2)}</text>

    <line x1="${padLeft}" y1="${minLineY}" x2="${w - padRight}" y2="${minLineY}" stroke="rgba(255,255,255,0.05)" stroke-dasharray="3,3" />
    <text x="${padLeft}" y="${minLineY + 11}" fill="#71717a" font-size="9" font-family="monospace">低 ${minVal.toFixed(2)}</text>

    <!-- 面积填充与折线 -->
    <path d="${areaPath}" fill="url(#trendGrad)" />
    <path d="${linePath}" fill="none" stroke="${strokeColor}" stroke-width="1.5" stroke-linecap="round" />

    <!-- 底部首尾日期 -->
    <text x="${padLeft}" y="${h - 4}" fill="#52525b" font-size="9">${sliceData[0].date}</text>
    <text x="${w - padRight}" y="${h - 4}" text-anchor="end" fill="#52525b" font-size="9">${sliceData[n - 1].date}</text>

    <!-- 十字准星与数据点 -->
    <line id="hoverLine" x1="0" y1="${padTop}" x2="0" y2="${areaBottomY}" stroke="rgba(255,255,255,0.3)" stroke-dasharray="2,2" style="display:none;" />
    <circle id="hoverDot" cx="0" cy="0" r="3.5" fill="${strokeColor}" stroke="#fff" stroke-width="1.5" style="display:none;" />
  `;

  const hoverLine = document.getElementById("hoverLine");
  const hoverDot = document.getElementById("hoverDot");

  trendSvg.onmousemove = (e) => {
    const rect = trendSvg.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * w;

    let closestPt = pts[0];
    let minDist = 9999;
    for (const pt of pts) {
      const d = Math.abs(pt.x - mouseX);
      if (d < minDist) {
        minDist = d;
        closestPt = pt;
      }
    }

    if (closestPt && hoverLine && hoverDot && chartTooltip) {
      hoverLine.setAttribute("x1", closestPt.x);
      hoverLine.setAttribute("x2", closestPt.x);
      hoverLine.style.display = "block";

      hoverDot.setAttribute("cx", closestPt.x);
      hoverDot.setAttribute("cy", closestPt.y);
      hoverDot.style.display = "block";

      const diff = closestPt.data.close - closestPt.data.open;
      const pct = (diff / closestPt.data.open) * 100;
      const s = diff >= 0 ? "+" : "";

      chartTooltip.style.display = "block";
      chartTooltip.innerHTML = `<span>${closestPt.data.date}</span> <span style="font-weight:600;margin-left:4px;">${closestPt.data.close.toFixed(2)}</span> <span style="color:${diff >= 0 ? 'var(--positive)' : 'var(--negative)'};margin-left:4px;">${s}${pct.toFixed(2)}%</span>`;
    }
  };

  trendSvg.onmouseleave = () => {
    if (hoverLine) hoverLine.style.display = "none";
    if (hoverDot) hoverDot.style.display = "none";
    if (chartTooltip) chartTooltip.style.display = "none";
  };
}

// 搜索栏输入
searchInput.oninput = (e) => {
  searchKeyword = e.target.value;
  render();
};

// 代销快速筛选按钮
proxyFilterPills.querySelectorAll(".pill").forEach(pill => {
  pill.onclick = () => {
    proxyFilterPills.querySelectorAll(".pill").forEach(p => p.classList.remove("active"));
    pill.classList.add("active");
    proxyFilter = pill.dataset.filter;
    render();
  };
});

// 直销快速筛选按钮
directFilterPills.querySelectorAll(".pill").forEach(pill => {
  pill.onclick = () => {
    directFilterPills.querySelectorAll(".pill").forEach(p => p.classList.remove("active"));
    pill.classList.add("active");
    directFilter = pill.dataset.filter;
    render();
  };
});

// 设置抽屉打开与关闭
settingsBtn.onclick = () => {
  settingsPanel.classList.add("active");
};
closeSettingsBtn.onclick = () => {
  settingsPanel.classList.remove("active");
};

// 设置项持久化
settingNotify.onchange = () => {
  chrome.storage.local.get("settings", (res) => {
    const settings = res.settings || {};
    settings.enableNotification = settingNotify.checked;
    chrome.storage.local.set({ settings });
  });
};

settingBadge.onchange = () => {
  chrome.storage.local.get("settings", (res) => {
    const settings = res.settings || {};
    settings.enableBadge = settingBadge.checked;
    chrome.storage.local.set({ settings }, () => {
      chrome.runtime.sendMessage({ type: "UPDATE_BADGE" });
    });
  });
};

testNotifyBtn.onclick = () => {
  chrome.runtime.sendMessage({ type: "TEST_NOTIFY" }, (res) => {
    if (res?.ok) showToast("✓ 已触发桌面系统通知");
    else showToast("通知发送失败，请检查浏览器权限");
  });
};

// 刷新按钮交互
function setRefreshing(isRefreshing) {
  if (isRefreshing) {
    refreshBtn.disabled = true;
    refreshIcon.classList.add("spin");
    refreshText.textContent = "抓取中...";
  } else {
    refreshBtn.disabled = false;
    refreshIcon.classList.remove("spin");
    refreshText.textContent = "刷新";
  }
}

refreshBtn.onclick = () => {
  setRefreshing(true);

  const pQuota = new Promise((resolve) => {
    chrome.runtime.sendMessage({ type: "REFRESH_NOW" }, (res) => {
      if (res?.ok) {
        cachedData = res.data;
        render();
      }
      resolve(res);
    });
  });

  const pMarket = fetchMarketData();

  Promise.all([pQuota, pMarket]).then(([res]) => {
    setRefreshing(false);
    if (res?.ok) {
      showToast("✓ 额度与行情走势均已更新");
    } else {
      showToast("✓ 行情走势已刷新");
    }
  }).catch(() => {
    setRefreshing(false);
    showToast("刷新完成");
  });
};

// 初始化载入
chrome.storage.local.get(["quotaData", "customQuotas", "settings"], (res) => {
  cachedData = res.quotaData || null;
  customQuotas = res.customQuotas || {};
  if (res.settings) {
    settingNotify.checked = res.settings.enableNotification !== false;
    settingBadge.checked = res.settings.enableBadge !== false;
  }
  render();

  // 静默预加载纳指行情走势
  fetchMarketData();

  // 若无缓存或缓存超过 2 小时，自动静默刷新一次
  if (!cachedData || (cachedData.updatedTimestamp && Date.now() - cachedData.updatedTimestamp > 2 * 3600 * 1000)) {
    chrome.runtime.sendMessage({ type: "REFRESH_NOW" }, (refreshRes) => {
      if (refreshRes?.ok) {
        cachedData = refreshRes.data;
        render();
      }
    });
  }
});
