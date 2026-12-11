/**
 * 纳指100场外额度监控 - 前台看板交互逻辑
 */

// DOM 元素引用
const overviewDirectTotal = document.getElementById("overviewDirectTotal");
const overviewProxyTotal = document.getElementById("overviewProxyTotal");
const overviewRadarStatus = document.getElementById("overviewRadarStatus");
const overviewRadarSub = document.getElementById("overviewRadarSub");
const overviewProxySub = document.getElementById("overviewProxySub");

const tabDirect = document.getElementById("tabDirect");
const tabProxy = document.getElementById("tabProxy");
const directBadge = document.getElementById("directBadge");
const proxyBadge = document.getElementById("proxyBadge");

const searchInput = document.getElementById("searchInput");
const directFilterPills = document.getElementById("directFilterPills");
const proxyFilterPills = document.getElementById("proxyFilterPills");
const listEl = document.getElementById("list");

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
let currentTab = "DIRECT"; // "DIRECT" | "PROXY"
let cachedData = null;
let customQuotas = {};
let searchKeyword = "";
let directFilter = "ALL"; // "ALL" | "RECENT"
let proxyFilter = "ALL"; // "ALL" | "OPEN" | "A" | "C"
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
    showToast(`✓ 已复制 ${label || text}`);
  } catch (err) {
    const input = document.createElement("input");
    input.value = text;
    document.body.appendChild(input);
    input.select();
    document.execCommand("copy");
    document.body.removeChild(input);
    showToast(`✓ 已复制 ${label || text}`);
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
  overviewProxySub.textContent = `${openLimited.length}只限额 · ${openUnlimited.length}只不限额`;

  if (recentDirect.length > 0) {
    overviewRadarStatus.textContent = `${recentDirect.length} 只变动`;
    overviewRadarStatus.style.color = "var(--amber)";
    overviewRadarSub.textContent = "7日内有新公告 ⚡️";
    directBadge.textContent = `${recentDirect.length} 新`;
    directBadge.classList.add("highlight");
  } else {
    overviewRadarStatus.textContent = "平稳";
    overviewRadarStatus.style.color = "var(--emerald)";
    overviewRadarSub.textContent = "近7日无限购调整";
    directBadge.textContent = `${directList.length}`;
    directBadge.classList.remove("highlight");
  }

  proxyBadge.textContent = totalOpenCount > 0 ? `${totalOpenCount} 开放` : "0 开放";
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
    const hotClass = item.isRecent ? "hot" : "";
    const noticeUrl = item.noticeUrl || `https://fund.eastmoney.com/${item.code}.html`;
    const hasNoticeConflict = item.isRecent && isCustom;

    return `
      <div class="card-item">
        <div class="item-header">
          <div class="fund-name">
            <span>${item.name}</span>
            ${item.appName ? `<span class="app-tag">${item.appName}</span>` : ""}
          </div>
          <div class="quota-badge open direct-editable" data-edit-code="${item.code}" title="点击修改或恢复默认">
            <span>¥${quota} /日</span>
            <span class="edit-icon">${isCustom ? "✎(自定锁定)" : "✎"}</span>
          </div>
        </div>

        <div class="item-meta">
          <span class="code-badge" data-copy-code="${item.code}" title="点击复制代码">
            #${item.code} 📋
          </span>
          <span class="status-text ${hotClass}">
            ${item.isRecent ? `⚡️ ${item.daysAgoText || "近期"}新公告` : (item.publishDate !== "-" ? item.publishDate : "近期无调整")}
          </span>
        </div>

        ${hasNoticeConflict ? `
          <div style="margin-top: 6px; padding: 4px 8px; background: rgba(245, 158, 11, 0.15); border: 1px dashed rgba(245, 158, 11, 0.4); border-radius: 4px; font-size: 11px; color: #fcd34d; display: flex; justify-content: space-between; align-items: center;">
            <span>⚠️ 官方最新实时限额为 ¥${item.baseQuota}，当前仍为您手动锁定的 ¥${quota}</span>
            <button class="pill active btn-sync-direct" data-sync-code="${item.code}" style="padding: 2px 8px; font-size: 10px; cursor: pointer;">一键同步 ¥${item.baseQuota}</button>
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
        showToast("✓ 已一键同步为官方最新实时限额");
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
      quotaBadgeClass = "open";
      quotaText = "开放 (不限额)";
    } else if (isLimited) {
      quotaBadgeClass = "open";
      quotaText = `¥${item.amount} /日`;
    }

    const isCClass = item.name.includes("C") || item.name.includes("F");
    const classBadgeText = isCClass ? "C类(免申购费)" : "A类";

    return `
      <div class="card-item">
        <div class="item-header">
          <div class="fund-name">
            <span>${item.name}</span>
            <span class="app-tag">${classBadgeText}</span>
          </div>
          <div class="quota-badge ${quotaBadgeClass}">
            ${quotaText}
          </div>
        </div>

        <div class="item-meta">
          <span class="code-badge" data-copy-code="${item.code}" title="点击复制代码">
            #${item.code} 📋
          </span>
          <span class="status-text" style="color: ${isOpen ? 'var(--emerald)' : 'var(--text-muted)'};">
            ${isUnlimited ? `起购 ¥${item.minSg || 10} · 额度充足不限大额` : (isLimited ? `起购 ¥${item.minSg || 10} · 每日限购 ¥${item.amount}` : `天天基金代销: ${item.status}`)}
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
  render();
};

tabProxy.onclick = () => {
  if (currentTab === "PROXY") return;
  currentTab = "PROXY";
  tabProxy.classList.add("active");
  tabDirect.classList.remove("active");
  render();
};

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
  chrome.runtime.sendMessage({ type: "REFRESH_NOW" }, (res) => {
    setRefreshing(false);
    if (res?.ok) {
      cachedData = res.data;
      showToast("✓ 额度与公告数据已更新");
      render();
    } else {
      showToast(`抓取失败: ${res?.error || "网络波动"}`);
    }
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
