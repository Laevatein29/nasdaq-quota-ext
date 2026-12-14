/**
 * 纳指100场外额度监控 - 后台服务工作线程 (Manifest V3 Service Worker)
 */

// 1. 官方直销监控列表（重点抓取大额限购/申购调整公告）
const DIRECT_LIST = [
  { code: "021000", noticeCode: "016452", name: "南方纳指100 I(直销)", baseQuota: 200, appName: "南方基金App" },
  { code: "021778", noticeCode: "270042", name: "广发纳指100 F(直销)", baseQuota: 200, appName: "广发基金App" },
  { code: "539001", noticeCode: "539001", name: "建信纳指100 A/C(直销)", baseQuota: 110, appName: "建信基金App" },
  { code: "000834", noticeCode: "000834", name: "大成纳指100 A/C(直销)", baseQuota: 100, appName: "大成基金App" },
  { code: "018043", noticeCode: "018043", name: "天弘纳指100 A/C(直销)", baseQuota: 100, appName: "天弘基金App" },
  { code: "019441", noticeCode: "019441", name: "万家纳指100 A/C(直销)", baseQuota: 200, appName: "万家基金App" },
  { code: "040046", noticeCode: "040046", name: "华安纳指100 A(直销)", baseQuota: 100, appName: "华安基金App" },
  { code: "003722", noticeCode: "003722", name: "易方达纳指100 A(直销)", baseQuota: 100, appName: "易方达App" },
  { code: "001630", noticeCode: "001630", name: "嘉实纳指100 A(直销)", baseQuota: 100, appName: "嘉实理财App" }
];

// 2. 第三方代销实时限额监控（全市场主流 QDII 纳指100）
const PROXY_LIST = [
  { code: "019172", name: "摩根纳指100 A" },
  { code: "019173", name: "摩根纳指100 C" },
  { code: "016452", name: "南方纳指100 A" },
  { code: "016453", name: "南方纳指100 C" },
  { code: "019736", name: "宝盈纳指100 A" },
  { code: "019737", name: "宝盈纳指100 C" },
  { code: "160213", name: "国泰纳指100 A" },
  { code: "016204", name: "国泰纳指100 C" },
  { code: "019441", name: "万家纳指100 A" },
  { code: "019442", name: "万家纳指100 C" },
  { code: "270042", name: "广发纳指100 A" },
  { code: "006479", name: "广发纳指100 C" },
  { code: "000834", name: "大成纳指100 A" },
  { code: "008971", name: "大成纳指100 C" },
  { code: "539001", name: "建信纳指100 A" },
  { code: "012752", name: "建信纳指100 C" },
  { code: "019524", name: "华泰柏瑞纳指 A" },
  { code: "019525", name: "华泰柏瑞纳指 C" },
  { code: "040046", name: "华安纳指100 A" },
  { code: "014978", name: "华安纳指100 C" },
  { code: "003722", name: "易方达纳指100 A" },
  { code: "012724", name: "易方达纳指100 C" },
  { code: "018059", name: "景顺长城纳指 A" },
  { code: "018060", name: "景顺长城纳指 C" },
  { code: "017056", name: "汇添富纳指100 A" },
  { code: "017057", name: "汇添富纳指100 C" },
  { code: "018043", name: "天弘纳斯达克 A" },
  { code: "018044", name: "天弘纳斯达克 C" },
  { code: "019011", name: "招商纳斯达克 A" },
  { code: "019012", name: "招商纳斯达克 C" }
];

const NOTICE_KEYWORDS = ["限购", "大额申购", "暂停申购", "恢复申购", "申购金额", "额度", "业务规则", "定期定额"];

// 带超时的安全 fetch
async function fetchWithTimeout(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "Accept": "application/json, text/plain, */*"
      }
    });
    clearTimeout(id);
    return res;
  } catch (err) {
    clearTimeout(id);
    throw err;
  }
}

// 限制并发运行任务
async function mapConcurrent(items, limit, fn) {
  const results = new Array(items.length);
  let currentIndex = 0;

  async function worker() {
    while (currentIndex < items.length) {
      const idx = currentIndex++;
      try {
        results[idx] = await fn(items[idx], idx);
      } catch (err) {
        results[idx] = null;
      }
    }
  }

  const workers = Array.from({ length: Math.min(limit, items.length) }, () => worker());
  await Promise.all(workers);
  return results;
}

// 格式化相对时间
function formatDaysAgo(pubDateStr) {
  if (!pubDateStr || pubDateStr === "-") return "-";
  const now = new Date();
  const date = new Date(pubDateStr);
  const diffDays = Math.floor((now.getTime() - date.getTime()) / (1000 * 3600 * 24));
  if (diffDays === 0) return "今天";
  if (diffDays === 1) return "昨天";
  if (diffDays <= 7) return `${diffDays}天前`;
  if (diffDays <= 30) return `${Math.ceil(diffDays / 7)}周前`;
  return pubDateStr;
}

// 抓取直销最新限购相关公告及实时限额
async function fetchDirectNotice(item) {
  // 1. 公告接口使用天天基金 F10 官方全量公告接口
  const noticeUrl = `https://api.fund.eastmoney.com/f10/JJGG?fundcode=${item.noticeCode}&pageIndex=1&pageSize=35&type=0`;
  // 2. 实时费率与限额接口（直接抓取天天基金单日限购上限 MAXSG）
  const rateUrl = `https://fundmobapi.eastmoney.com/FundMApi/FundRateInfo.ashx?FCODE=${item.code}&deviceid=Wap&plat=Wap&product=EFund&version=2.0.0`;

  try {
    const [noticeRes, rateRes] = await Promise.all([
      fetchWithTimeout(noticeUrl).then(r => r.json()).catch(() => ({})),
      fetchWithTimeout(rateUrl).then(r => r.json()).catch(() => ({}))
    ]);

    let hit = null;
    let pubDate = "-";
    const notices = noticeRes.Data || noticeRes.Datas || [];

    if (Array.isArray(notices) && notices.length > 0) {
      hit = notices.find((n) =>
        NOTICE_KEYWORDS.some((kw) => (n.TITLE || "").includes(kw))
      );
      if (hit) {
        pubDate = (hit.PUBLISHDATEDesc || hit.PUBLISHDATE || "").slice(0, 10);
      }
    }

    // 双保险兜底：如果 F10 接口受防盗链影响返回空，自动回退到东财官方公告中心免 Referer 页面抓取
    if (!hit) {
      try {
        const gubaUrl = `https://guba.eastmoney.com/list,of${item.noticeCode}.html`;
        const gubaHtml = await fetchWithTimeout(gubaUrl, 5000).then(r => r.text());
        const regex = /<em class="hinfo">公告<\/em>\s*<a href="([^"]+)"\s+title="([^"]+)"/g;
        let m;
        while ((m = regex.exec(gubaHtml)) !== null) {
          const title = m[2];
          if (NOTICE_KEYWORDS.some((kw) => title.includes(kw))) {
            hit = {
              TITLE: title,
              ID: m[1].replace(/[^0-9]/g, ""),
              customUrl: `https://guba.eastmoney.com${m[1]}`
            };
            const dateMatch = gubaHtml.slice(m.index, m.index + 500).match(/<span class="l5">(\d{2}-\d{2})[\s\S]*?<\/span>/);
            if (dateMatch) {
              const year = new Date().getFullYear();
              pubDate = `${year}-${dateMatch[1]}`;
            } else {
              pubDate = new Date().toISOString().slice(0, 10);
            }
            break;
          }
        }
      } catch (gubaErr) {
        // ignore
      }
    }

    const baseQuota = item.baseQuota;

    if (!hit) {
      return {
        ...item,
        baseQuota,
        latestTitle: "近期无限购调整公告",
        publishDate: "-",
        daysAgoText: "-",
        noticeUrl: `https://fund.eastmoney.com/${item.code}.html`,
        isRecent: false,
        tag: "NORMAL"
      };
    }

    const diffDays = pubDate !== "-" ? Math.floor((Date.now() - new Date(pubDate).getTime()) / (1000 * 3600 * 24)) : 99;
    const isRecent = diffDays <= 7;

    let tag = "LIMIT";
    if (hit.TITLE.includes("恢复")) tag = "RESUME";
    else if (hit.TITLE.includes("暂停")) tag = "STOP";

    const finalNoticeUrl = hit.customUrl || `https://fund.eastmoney.com/gonggao/${item.noticeCode},${hit.ID}.html`;

    return {
      ...item,
      baseQuota,
      latestTitle: hit.TITLE,
      publishDate: pubDate,
      daysAgoText: formatDaysAgo(pubDate),
      noticeUrl: finalNoticeUrl,
      isRecent,
      tag
    };
  } catch (err) {
    return {
      ...item,
      realtimeQuota: item.baseQuota,
      latestTitle: "公告抓取超时或网络波动",
      publishDate: "-",
      daysAgoText: "-",
      noticeUrl: `https://fund.eastmoney.com/${item.code}.html`,
      isRecent: false,
      tag: "ERROR"
    };
  }
}

// 抓取单只代销实时限额
async function fetchOneProxy(item) {
  const url = `https://fundmobapi.eastmoney.com/FundMApi/FundRateInfo.ashx?FCODE=${item.code}&deviceid=Wap&plat=Wap&product=EFund&version=2.0.0`;
  try {
    const res = await fetchWithTimeout(url);
    const json = await res.json();
    const d = json.Datas || {};
    const status = d.SGZT || "未知";
    let amount = 0;
    let isUnlimited = false;

    // 过滤掉天天基金在“开放申购”时返回的 1000 亿虚拟上限占位符
    if (!status.includes("暂停") && d.MAXSG && !isNaN(Number(d.MAXSG))) {
      const rawMax = Number(d.MAXSG);
      if (rawMax >= 1000000 || status === "开放申购") {
        isUnlimited = true;
        amount = 0; // 不将 1000 亿计入每日受限羊毛额度总和
      } else if (rawMax > 0) {
        amount = rawMax;
      }
    } else if (status === "开放申购") {
      isUnlimited = true;
    }

    const minSg = d.MINSG ? Number(d.MINSG) : 10;
    return {
      code: item.code,
      name: item.name,
      status,
      amount,
      isUnlimited,
      minSg,
      isOpen: amount > 0 || isUnlimited
    };
  } catch (err) {
    return {
      code: item.code,
      name: item.name,
      status: "网络异常",
      amount: 0,
      isUnlimited: false,
      minSg: 10,
      isOpen: false
    };
  }
}

// 更新扩展工具栏角标与提示
async function updateBadge(openCount, proxyTotal, recentDirectCount, unlimitedCount = 0) {
  try {
    const settings = (await chrome.storage.local.get("settings")).settings || {};
    if (settings.enableBadge === false) {
      chrome.action.setBadgeText({ text: "" });
      return;
    }

    if (recentDirectCount > 0) {
      chrome.action.setBadgeText({ text: `${openCount}只` });
      chrome.action.setBadgeBackgroundColor({ color: "#f59e0b" }); // 琥珀黄（提示有直销新动向）
    } else if (openCount > 0) {
      chrome.action.setBadgeText({ text: `${openCount}只` });
      chrome.action.setBadgeBackgroundColor({ color: "#10b981" }); // 翡翠绿
    } else {
      chrome.action.setBadgeText({ text: "0" });
      chrome.action.setBadgeBackgroundColor({ color: "#64748b" }); // 灰色
    }

    const unlimitedText = unlimitedCount > 0 ? ` (含 ${unlimitedCount} 只不限额)` : "";
    chrome.action.setTitle({
      title: `纳指100额度监控\n代销开放: ${openCount}只${unlimitedText} · 限额合计: ¥${proxyTotal}\n直销近7日新公告: ${recentDirectCount}只`
    });
  } catch (err) {
    console.error("更新角标失败", err);
  }
}

// 获取纳指100实时行情与历史K线
async function fetchMarketData() {
  try {
    const quoteUrl = "https://qt.gtimg.cn/q=us.NDX";
    const klineUrl = "https://web.ifzq.gtimg.cn/appstock/app/usfqkline/get?_var=kline_day&param=us.NDX,day,,,60,qfq";

    const [quoteBuf, klineRaw] = await Promise.all([
      fetchWithTimeout(quoteUrl).then(r => r.arrayBuffer()),
      fetchWithTimeout(klineUrl).then(r => r.text())
    ]);

    const quoteText = new TextDecoder("gbk").decode(quoteBuf);
    const parts = (quoteText.split('"')[1] || "").split("~");
    let quote = null;
    if (parts.length > 34) {
      quote = {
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

    const klineJsonStr = klineRaw.replace(/^kline_day=/, "");
    const klineObj = JSON.parse(klineJsonStr);
    const dayArr = klineObj.data?.["us.NDX"]?.day || [];
    const kline = dayArr.map(d => ({
      date: d[0],
      open: Number(d[1]),
      close: Number(d[2]),
      high: Number(d[3]),
      low: Number(d[4]),
      volume: Number(d[5])
    }));

    const marketPayload = {
      quote,
      kline,
      updatedAt: Date.now()
    };
    await chrome.storage.local.set({ marketData: marketPayload });
    return marketPayload;
  } catch (err) {
    console.warn("fetchMarketData in background failed:", err);
    return null;
  }
}

// 核心抓取与更新调度
async function fetchAndNotify(shouldNotify = true) {
  await initRefererRule();

  // 并发抓取：直销列表（并发 3）、代销列表（并发 4）、纳指行情
  const [directResults, proxyResults] = await Promise.all([
    mapConcurrent(DIRECT_LIST, 3, fetchDirectNotice),
    mapConcurrent(PROXY_LIST, 4, fetchOneProxy),
    fetchMarketData()
  ]);

  const directList = directResults.filter(Boolean);
  const proxyList = proxyResults.filter(Boolean);

  // 代销排序：1. 限大额的按限额降序；2. 开放不限额的紧随；3. 暂停申购的排在最后
  proxyList.sort((a, b) => {
    if (a.amount > 0 && b.amount > 0) return b.amount - a.amount;
    if (a.amount > 0) return -1;
    if (b.amount > 0) return 1;
    if (a.isUnlimited && !b.isUnlimited) return -1;
    if (!a.isUnlimited && b.isUnlimited) return 1;
    return a.code.localeCompare(b.code);
  });

  const openLimited = proxyList.filter((x) => x.amount > 0);
  const openUnlimited = proxyList.filter((x) => x.isUnlimited);
  const proxyTotal = openLimited.reduce((s, x) => s + x.amount, 0);
  const totalOpenCount = openLimited.length + openUnlimited.length;
  const recentDirect = directList.filter((x) => x.isRecent);

  const payload = {
    updatedAt: new Date().toLocaleTimeString("zh-CN", { hour12: false }),
    updatedTimestamp: Date.now(),
    proxyTotal,
    openCount: totalOpenCount,
    limitedCount: openLimited.length,
    unlimitedCount: openUnlimited.length,
    totalTracked: proxyList.length,
    directList,
    proxyList
  };

  await chrome.storage.local.set({ quotaData: payload });

  // 同步更新角标
  await updateBadge(totalOpenCount, proxyTotal, recentDirect.length, openUnlimited.length);

  // 触发桌面通知（若开启）
  if (shouldNotify) {
    const settings = (await chrome.storage.local.get("settings")).settings || {};
    if (settings.enableNotification !== false) {
      const directMsg = recentDirect.length
        ? `⚡️ 直销近7日有调整：${recentDirect.map((d) => d.name.replace(/纳指100/g, "")).join("、")}`
        : "💡 直销渠道近期额度平稳";

      const openDetails = totalOpenCount > 0
        ? `代销开放 ${totalOpenCount} 只 (限额总计 ¥${proxyTotal}${openUnlimited.length ? `，另有 ${openUnlimited.length} 只开放不限额` : ""})`
        : "代销渠道目前均处于限额暂停状态";

      chrome.notifications.create({
        type: "basic",
        iconUrl: chrome.runtime.getURL("icons/icon128.png"),
        title: `纳指100额度早报 (代销开放 ${totalOpenCount} 只)`,
        message: `${openDetails}\n${directMsg}`,
        priority: 1
      });
    }
  }

  return payload;
}

// 计算下一次每日早上 9:00 定时
function getNext9AM() {
  const now = new Date();
  const next = new Date();
  next.setHours(9, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next.getTime();
}

// 配置 Referer 注入规则以解除天天基金防盗链限制
async function initRefererRule() {
  if (typeof chrome !== "undefined" && chrome.declarativeNetRequest) {
    try {
      await chrome.declarativeNetRequest.updateDynamicRules({
        removeRuleIds: [1001],
        addRules: [{
          id: 1001,
          priority: 1,
          action: {
            type: "modifyHeaders",
            requestHeaders: [
              { header: "Referer", operation: "set", value: "https://fundf10.eastmoney.com/" }
            ]
          },
          condition: {
            urlFilter: "||api.fund.eastmoney.com*",
            resourceTypes: ["main_frame", "sub_frame", "xmlhttprequest", "other"]
          }
        }]
      });
    } catch (e) {
      console.warn("DNR rule init failed:", e);
    }
  }
}
// 顶层立即执行一次
initRefererRule();

// 扩展安装与初始化
chrome.runtime.onInstalled.addListener(async () => {
  await initRefererRule();

  chrome.alarms.create("dailyQuotaCheck", {
    when: getNext9AM(),
    periodInMinutes: 24 * 60
  });

  // 默认设置
  const res = await chrome.storage.local.get("settings");
  if (!res.settings) {
    await chrome.storage.local.set({
      settings: {
        enableNotification: true,
        enableBadge: true
      }
    });
  }

  // 初始静默抓取一次更新数据与角标
  fetchAndNotify(false);
});

// 浏览器启动时同样确保 Referer 规则生效
chrome.runtime.onStartup.addListener(() => {
  initRefererRule();
});

// 定时任务调度
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "dailyQuotaCheck") {
    fetchAndNotify(true);
  }
});

// 监听前台 Popup 消息
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "REFRESH_NOW") {
    fetchAndNotify(false)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message || "请求失败" }));
    return true;
  }
  if (msg.type === "REFRESH_MARKET") {
    fetchMarketData()
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message || "行情获取失败" }));
    return true;
  }
  if (msg.type === "TEST_NOTIFY") {
    fetchAndNotify(true)
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
  if (msg.type === "UPDATE_BADGE") {
    chrome.storage.local.get("quotaData", (res) => {
      const data = res.quotaData;
      if (data) {
        updateBadge(data.openCount || 0, data.proxyTotal || 0, (data.directList || []).filter(x => x.isRecent).length);
      }
    });
  }
});
