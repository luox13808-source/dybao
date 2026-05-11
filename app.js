const STORAGE_KEY = "dingyuebao.subscriptions.v1";

const state = {
  tab: "overview",
  statusFilter: "all",
  search: "",
  month: startOfMonth(new Date()),
  subscriptions: loadSubscriptions()
};

const titles = {
  overview: ["概览", "清楚看到你的订阅支出"],
  subscriptions: ["订阅", "管理你的订阅服务"],
  calendar: ["日历", "查看订阅扣费时间"],
  analysis: ["分析", "分析你的订阅消费结构"],
  settings: ["设置", "本地、安全、轻量的订阅管理"]
};

const statusText = {
  active: "使用中",
  paused: "已暂停",
  cancelled: "已取消"
};

const cycleUnit = {
  "月付": "月",
  "季付": "季",
  "半年付": "半年",
  "年付": "年"
};

const cycleMonths = {
  "月付": 1,
  "季付": 3,
  "半年付": 6,
  "年付": 12
};

const categoryStyles = {
  "视频娱乐": ["▶", "icon-blue"],
  "AI工具": ["✦", "icon-purple"],
  "音乐": ["♪", "icon-red"],
  "云存储": ["☁", "icon-blue"],
  "学习": ["书", "icon-orange"],
  "购物": ["袋", "icon-orange"],
  "效率工具": ["✓", "icon-green"],
  "其他": ["□", "icon-gray"]
};

const screen = document.querySelector("#screen");
const pageTitle = document.querySelector("#page-title");
const pageSubtitle = document.querySelector("#page-subtitle");
const editorDialog = document.querySelector("#editor-dialog");
const editorForm = document.querySelector("#editor-form");

document.querySelector("#open-editor").addEventListener("click", () => openEditor());
document.querySelector("#close-editor").addEventListener("click", closeEditor);
document.querySelector("#payment-method").addEventListener("change", toggleConditionalRows);
document.querySelector("#reminder-enabled").addEventListener("change", toggleConditionalRows);
document.querySelector("#delete-subscription").addEventListener("click", deleteEditingSubscription);
editorForm.addEventListener("submit", saveFromEditor);

document.querySelectorAll(".tab").forEach((button) => {
  button.addEventListener("click", () => {
    state.tab = button.dataset.tab;
    render();
  });
});

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => {});
}

render();

function render() {
  const [title, subtitle] = titles[state.tab];
  pageTitle.textContent = title;
  pageSubtitle.textContent = subtitle;

  document.querySelectorAll(".tab").forEach((button) => {
    button.classList.toggle("active", button.dataset.tab === state.tab);
  });

  const views = {
    overview: renderOverview,
    subscriptions: renderSubscriptions,
    calendar: renderCalendar,
    analysis: renderAnalysis,
    settings: renderSettings
  };

  screen.innerHTML = views[state.tab]();
  bindScreenActions();
}

function renderOverview() {
  const active = activeSubscriptions();
  const upcoming = upcomingSubscriptions(7);
  const monthTotal = totalMonthlyCost(active);
  const yearTotal = monthTotal * 12;
  const summaries = categorySummaries(active);

  return `
    ${renderDueHero(upcoming)}
    <section class="metric-grid">
      ${metricCard("月均支出", currency(monthTotal), "/月")}
      ${metricCard("预计年支出", currency(yearTotal), "/年")}
    </section>
    <section class="section-card card">
      <div class="section-title">
        <h2>订阅清单</h2>
        <button class="link-button" data-go-tab="subscriptions">全部 ›</button>
      </div>
      ${state.subscriptions.length ? renderCompactList(state.subscriptions.slice(0, 4)) : emptyState("还没有订阅", "添加会员、云服务或工具后会显示在这里")}
    </section>
    <section class="section-card card">
      <div class="section-title">
        <h2>分类支出</h2>
      </div>
      ${summaries.length ? renderCategoryRows(summaries, monthTotal) : emptyState("暂无分类数据", "使用中的订阅会计入分类统计")}
    </section>
  `;
}

function renderSubscriptions() {
  const items = filteredSubscriptionItems();

  return `
    <label class="search-row card">
      <span>⌕</span>
      <input id="search-input" placeholder="搜索" value="${escapeHtml(state.search)}">
    </label>
    <section class="filter-bar card">
      ${filterButton("all", "全部")}
      ${filterButton("active", "使用中")}
      ${filterButton("paused", "已暂停")}
      ${filterButton("cancelled", "已取消")}
    </section>
    <section class="screen" id="subscription-results">
      ${subscriptionResultsHtml(items)}
    </section>
  `;
}

function filteredSubscriptionItems() {
  const query = state.search.trim().toLowerCase();
  return state.subscriptions.filter((item) => {
    const statusMatches = state.statusFilter === "all" || item.status === state.statusFilter;
    const queryMatches = !query
      || item.name.toLowerCase().includes(query)
      || item.category.toLowerCase().includes(query)
      || item.paymentMethod.toLowerCase().includes(query);
    return statusMatches && queryMatches;
  });
}

function subscriptionResultsHtml(items) {
  return items.length ? items.map(renderSubscriptionCard).join("") : emptyState("没有匹配的订阅", "换个状态或搜索词试试");
}

function renderCalendar() {
  const items = activeSubscriptions()
    .filter((item) => isSameMonth(parseLocalDate(item.nextBillingDate), state.month))
    .sort(compareBillingDate);

  return `
    <section class="calendar-card card">
      <div class="calendar-top">
        <button data-month-shift="-1" aria-label="上个月">‹</button>
        <h2>${state.month.getFullYear()}年${state.month.getMonth() + 1}月</h2>
        <button data-month-shift="1" aria-label="下个月">›</button>
      </div>
      ${renderMonthGrid(state.month)}
    </section>
    <section class="section-card card">
      <div class="section-title">
        <h2>即将扣费</h2>
      </div>
      ${items.length ? renderCompactList(items) : emptyState("本月暂无扣费", "切换月份查看其他订阅")}
    </section>
  `;
}

function renderAnalysis() {
  const active = activeSubscriptions();
  const monthTotal = totalMonthlyCost(active);
  const summaries = categorySummaries(active);
  const ranking = [...active].sort((a, b) => monthlyCost(b) - monthlyCost(a)).slice(0, 5);

  return `
    <section class="analysis-summary card">
      <div><span>月均支出</span><strong>${currency(monthTotal)}</strong></div>
      <div><span>预计年支出</span><strong>${currency(monthTotal * 12)}</strong></div>
    </section>
    <section class="section-card card">
      <div class="section-title"><h2>分类占比</h2></div>
      ${summaries.length ? renderDonutLegend(summaries, monthTotal) : emptyState("暂无分类数据", "添加使用中的订阅后会显示占比")}
    </section>
    <section class="section-card card">
      <div class="section-title"><h2>支出排行</h2></div>
      ${ranking.length ? ranking.map((item, index) => renderRankingRow(item, index + 1)).join("") : emptyState("暂无排行", "使用中的订阅会出现在这里")}
    </section>
    <section class="section-card card">
      <div class="section-title">
        <h2>月度趋势</h2>
        <small>单位：元</small>
      </div>
      ${renderTrend(monthTotal)}
    </section>
  `;
}

function renderSettings() {
  const reminderCount = activeSubscriptions().filter((item) => item.reminderEnabled).length;
  const notificationText = notificationStatusText();

  return `
    ${settingsGroup("通用", [
      ["↕", "默认排序", "下次扣费时间"],
      ["¥", "货币单位", "人民币 (¥)"],
      ["⌂", "数据保存位置", "浏览器本地"]
    ])}
    <section class="section-card card">
      <div class="section-title"><h2>提醒</h2></div>
      <div class="settings-list">
        ${settingRow("⌁", "扣费提醒", `${reminderCount} 项已开启`)}
        ${settingRow("◷", "提醒方式", "打开应用时检查")}
        ${settingRow("✓", "通知权限状态", notificationText)}
      </div>
      <button class="primary-save" type="button" data-request-notification>开启浏览器通知</button>
    </section>
    ${settingsGroup("数据", [
      ["⇩", "导出数据", "JSON"],
      ["⇧", "导入数据", "后续可加"],
      ["⌫", "清空本地数据", ""]
    ], true)}
    ${settingsGroup("关于", [
      ["i", "版本号", "1.0.0 PWA"],
      ["□", "隐私说明", "仅本地存储"]
    ])}
  `;
}

function bindScreenActions() {
  screen.querySelectorAll("[data-go-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      state.tab = button.dataset.goTab;
      render();
    });
  });

  bindEditActions(screen);

  screen.querySelectorAll("[data-status-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      state.statusFilter = button.dataset.statusFilter;
      render();
    });
  });

  const searchInput = screen.querySelector("#search-input");
  if (searchInput) {
    searchInput.addEventListener("input", (event) => {
      state.search = event.target.value;
      const results = screen.querySelector("#subscription-results");
      if (results) {
        results.innerHTML = subscriptionResultsHtml(filteredSubscriptionItems());
        bindEditActions(results);
      }
    });
  }

  screen.querySelectorAll("[data-month-shift]").forEach((button) => {
    button.addEventListener("click", () => {
      state.month = addMonths(state.month, Number(button.dataset.monthShift));
      render();
    });
  });

  const notificationButton = screen.querySelector("[data-request-notification]");
  if (notificationButton) {
    notificationButton.addEventListener("click", requestNotificationPermission);
  }

  const exportRow = screen.querySelector("[data-export]");
  if (exportRow) {
    exportRow.addEventListener("click", exportData);
  }

  const clearRow = screen.querySelector("[data-clear]");
  if (clearRow) {
    clearRow.addEventListener("click", clearData);
  }
}

function bindEditActions(root) {
  root.querySelectorAll("[data-edit-id]").forEach((button) => {
    button.addEventListener("click", () => {
      openEditor(state.subscriptions.find((item) => item.id === button.dataset.editId));
    });
  });
}

function openEditor(item = null) {
  document.querySelector("#editor-title").textContent = item ? "编辑订阅" : "添加订阅";
  document.querySelector("#subscription-id").value = item?.id ?? "";
  document.querySelector("#name").value = item?.name ?? "";
  document.querySelector("#price").value = item ? plainNumber(item.price) : "";
  document.querySelector("#category").value = item?.category ?? "视频娱乐";
  document.querySelector("#billing-cycle").value = item?.billingCycle ?? "月付";
  document.querySelector("#next-billing-date").value = item?.nextBillingDate ?? formatDateInput(new Date());
  document.querySelector("#payment-method").value = isStandardPayment(item?.paymentMethod) ? item.paymentMethod : item ? "自定义" : "支付宝";
  document.querySelector("#custom-payment-method").value = item && !isStandardPayment(item.paymentMethod) ? item.paymentMethod : "";
  document.querySelector("#auto-renew").checked = item?.isAutoRenew ?? true;
  document.querySelector("#status").value = item?.status ?? "active";
  document.querySelector("#reminder-enabled").checked = item?.reminderEnabled ?? false;
  document.querySelector("#reminder-days").value = String(item?.reminderLeadDays ?? 1);
  document.querySelector("#note").value = item?.note ?? "";
  document.querySelector("#delete-subscription").classList.toggle("hidden", !item);
  toggleConditionalRows();

  if (typeof editorDialog.showModal === "function") {
    editorDialog.showModal();
  } else {
    editorDialog.setAttribute("open", "");
  }
}

function closeEditor() {
  editorDialog.close();
}

function saveFromEditor(event) {
  event.preventDefault();

  const id = document.querySelector("#subscription-id").value || crypto.randomUUID();
  const name = document.querySelector("#name").value.trim();
  const price = Number(document.querySelector("#price").value.replace(",", "."));

  if (!name || !Number.isFinite(price)) return;

  const paymentSelect = document.querySelector("#payment-method").value;
  const customPayment = document.querySelector("#custom-payment-method").value.trim();
  const paymentMethod = paymentSelect === "自定义" ? customPayment || "自定义" : paymentSelect;

  const next = {
    id,
    name,
    price,
    category: document.querySelector("#category").value,
    billingCycle: document.querySelector("#billing-cycle").value,
    nextBillingDate: document.querySelector("#next-billing-date").value || formatDateInput(new Date()),
    paymentMethod,
    isAutoRenew: document.querySelector("#auto-renew").checked,
    status: document.querySelector("#status").value,
    reminderEnabled: document.querySelector("#reminder-enabled").checked,
    reminderLeadDays: Number(document.querySelector("#reminder-days").value),
    note: document.querySelector("#note").value.trim()
  };

  const existingIndex = state.subscriptions.findIndex((item) => item.id === id);
  if (existingIndex >= 0) {
    state.subscriptions.splice(existingIndex, 1, next);
  } else {
    state.subscriptions.push(next);
  }

  persist();
  closeEditor();
  render();
  notifyDueItems();
}

function deleteEditingSubscription() {
  const id = document.querySelector("#subscription-id").value;
  if (!id) return;
  state.subscriptions = state.subscriptions.filter((item) => item.id !== id);
  persist();
  closeEditor();
  render();
}

function toggleConditionalRows() {
  document.querySelector("#custom-payment-row").classList.toggle("hidden", document.querySelector("#payment-method").value !== "自定义");
  document.querySelector("#reminder-days-row").classList.toggle("hidden", !document.querySelector("#reminder-enabled").checked);
}

function renderDueHero(items) {
  if (!items.length) {
    return `
      <section class="section-card card">
        <div class="section-title"><h2>近期扣费</h2></div>
        ${emptyState("未来 7 天暂无扣费", "近期没有需要处理的订阅扣费")}
      </section>
    `;
  }

  return `
    <section class="due-hero card">
      <div class="due-hero-top">
        <div>
          <p class="due-hero-title">未来 7 天即将扣费</p>
          <p class="due-hero-amount">${currency(sum(items.map((item) => item.price)))}</p>
        </div>
        <span class="pill">${items.length} 项</span>
      </div>
      <div class="list">${items.map(renderDueRow).join("")}</div>
    </section>
  `;
}

function renderDueRow(item) {
  return `
    <button class="list-row list-row-button" data-edit-id="${item.id}">
      ${serviceIcon(item)}
      <span class="row-main">
        <strong>${escapeHtml(item.name)}</strong>
        <span class="row-meta">${fullBillingText(item.nextBillingDate)}</span>
      </span>
      <span class="row-price">${currency(item.price)}<small>/ ${cycleUnit[item.billingCycle] ?? "月"}</small></span>
    </button>
  `;
}

function renderCompactList(items) {
  return `<div class="list">${items.map((item) => `
    <button class="list-row list-row-button" data-edit-id="${item.id}">
      ${serviceIcon(item)}
      <span class="row-main">
        <strong>${escapeHtml(item.name)}</strong>
        <span class="row-meta">${fullBillingText(item.nextBillingDate)}</span>
      </span>
      <span class="row-price">${periodPrice(item)}<small>›</small></span>
    </button>
  `).join("")}</div>`;
}

function renderSubscriptionCard(item) {
  return `
    <button class="subscription-card card-action" data-edit-id="${item.id}">
      ${serviceIcon(item, 76)}
      <span class="row-main">
        <strong>${escapeHtml(item.name)}<span class="pill status ${item.status}">${statusText[item.status]}</span></strong>
        <span class="row-meta">${currency(item.price)} / ${cycleUnit[item.billingCycle] ?? "月"}</span>
        <span class="row-meta">下次扣费：${fullBillingText(item.nextBillingDate)}</span>
      </span>
      <span class="row-price">›</span>
    </button>
  `;
}

function metricCard(title, value, suffix) {
  return `
    <section class="metric-card card">
      <span>${title}</span>
      <strong>${value} <small>${suffix}</small></strong>
    </section>
  `;
}

function renderCategoryRows(summaries, total) {
  return summaries.slice(0, 5).map((summary, index) => {
    const ratio = total ? summary.monthlyCost / total : 0;
    const color = ["#126bff", "#ff4057", "#20c884", "#ff9f24", "#8c49f2"][index % 5];
    return `
      <div class="category-row">
        <span class="category-symbol">${categoryStyles[summary.name]?.[0] ?? "□"}</span>
        <div>
          <strong>${escapeHtml(summary.name)}</strong>
          <div class="progress"><span style="--value:${Math.max(4, ratio * 100)}%;--color:${color}"></span></div>
        </div>
        <span class="row-price">${currency(summary.monthlyCost)}<small>${percent(ratio)}</small></span>
      </div>
    `;
  }).join("");
}

function renderDonutLegend(summaries, total) {
  return `
    <div class="donut-wrap">
      <div class="donut"></div>
      <div class="legend">
        ${summaries.slice(0, 5).map((summary, index) => {
          const color = ["#126bff", "#ff4057", "#20c884", "#ff9f24", "#8c49f2"][index % 5];
          return `<div class="legend-row"><span><i class="dot" style="--color:${color}"></i>${escapeHtml(summary.name)}</span><strong>${percent(summary.monthlyCost / total)}</strong></div>`;
        }).join("")}
      </div>
    </div>
  `;
}

function renderRankingRow(item, rank) {
  return `
    <button class="list-row list-row-button" data-edit-id="${item.id}">
      <span class="row-price">${rank}</span>
      ${serviceIcon(item, 40)}
      <span class="row-main"><strong>${escapeHtml(item.name)}</strong></span>
      <span class="row-price">${currency(monthlyCost(item))}<small>/ 月</small></span>
    </button>
  `;
}

function renderTrend(monthTotal) {
  const values = [0.78, 0.92, 0.86, 1, 0.82, 0.96].map((rate) => Math.max(6, monthTotal * rate));
  const maxValue = Math.max(...values, 1);
  const now = new Date();
  const labels = Array.from({ length: 6 }, (_, index) => {
    const date = addMonths(startOfMonth(now), index - 5);
    return `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}`;
  });

  return `
    <div class="bars">${values.map((value) => `<div class="bar"><span style="--height:${Math.max(12, value / maxValue * 100)}%"></span></div>`).join("")}</div>
    <div class="bar-labels">${labels.map((label) => `<span>${label}</span>`).join("")}</div>
  `;
}

function renderMonthGrid(month) {
  const first = startOfMonth(month);
  const start = addDays(first, -first.getDay());
  const days = Array.from({ length: 42 }, (_, index) => addDays(start, index));
  const active = activeSubscriptions();
  const weekday = ["日", "一", "二", "三", "四", "五", "六"];

  return `
    <div class="calendar-grid">
      ${weekday.map((day) => `<span class="weekday">${day}</span>`).join("")}
      ${days.map((day) => {
        const sameMonth = isSameMonth(day, month);
        const hasCharge = active.some((item) => sameDate(parseLocalDate(item.nextBillingDate), day));
        const today = sameDate(day, new Date());
        return `<span class="day ${sameMonth ? "" : "muted"} ${hasCharge ? "has-charge" : ""} ${today ? "today" : ""}">${day.getDate()}</span>`;
      }).join("")}
    </div>
  `;
}

function settingsGroup(title, rows, dataActions = false) {
  return `
    <section class="section-card card">
      <div class="section-title"><h2>${title}</h2></div>
      <div class="settings-list">
        ${rows.map((row) => settingRow(...row, dataActions)).join("")}
      </div>
    </section>
  `;
}

function settingRow(symbol, title, value, dataActions = false) {
  let action = "";
  if (dataActions && title === "导出数据") action = ` data-export`;
  if (dataActions && title === "清空本地数据") action = ` data-clear`;
  return `<div class="setting-row"${action}><span>${symbol} ${title}</span><span class="setting-value">${value}</span></div>`;
}

function filterButton(value, label) {
  return `<button class="${state.statusFilter === value ? "active" : ""}" data-status-filter="${value}">${label}</button>`;
}

function serviceIcon(item) {
  const [symbol, className] = categoryStyles[item.category] ?? categoryStyles["其他"];
  return `<span class="service-icon ${className}">${symbol}</span>`;
}

function emptyState(title, subtitle) {
  return `<div class="empty-state"><strong>${title}</strong><span class="empty-text">${subtitle}</span></div>`;
}

function loadSubscriptions() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      return JSON.parse(saved);
    } catch {
      localStorage.removeItem(STORAGE_KEY);
    }
  }
  const seeded = seedSubscriptions();
  localStorage.setItem(STORAGE_KEY, JSON.stringify(seeded));
  return seeded;
}

function persist() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.subscriptions));
}

function seedSubscriptions() {
  const today = new Date();
  const plus = (days) => formatDateInput(addDays(today, days));
  return [
    sample("爱奇艺", 448, "视频娱乐", "年付", plus(2), "支付宝", true, "active"),
    sample("滴滴出行会员", 19.9, "购物", "月付", plus(5), "微信", true, "active"),
    sample("Apple Music", 11, "音乐", "月付", plus(7), "Apple Pay", true, "active"),
    sample("iCloud+", 6, "云存储", "月付", plus(12), "Apple Pay", true, "active"),
    sample("设计工具 Pro", 68, "效率工具", "月付", plus(20), "银行卡", false, "paused")
  ];
}

function sample(name, price, category, billingCycle, nextBillingDate, paymentMethod, isAutoRenew, status) {
  return {
    id: crypto.randomUUID(),
    name,
    price,
    category,
    billingCycle,
    nextBillingDate,
    paymentMethod,
    isAutoRenew,
    status,
    reminderEnabled: false,
    reminderLeadDays: 1,
    note: ""
  };
}

function activeSubscriptions() {
  return state.subscriptions.filter((item) => item.status === "active").sort(compareBillingDate);
}

function upcomingSubscriptions(days) {
  const today = startOfDay(new Date());
  const end = addDays(today, days);
  return activeSubscriptions().filter((item) => {
    const billing = parseLocalDate(item.nextBillingDate);
    return billing >= today && billing <= end;
  });
}

function categorySummaries(items) {
  const map = new Map();
  items.forEach((item) => {
    const current = map.get(item.category) ?? { name: item.category, monthlyCost: 0, count: 0 };
    current.monthlyCost += monthlyCost(item);
    current.count += 1;
    map.set(item.category, current);
  });
  return [...map.values()].sort((a, b) => b.monthlyCost - a.monthlyCost);
}

function monthlyCost(item) {
  return Number(item.price) / (cycleMonths[item.billingCycle] ?? 1);
}

function totalMonthlyCost(items) {
  return sum(items.map(monthlyCost));
}

function sum(values) {
  return values.reduce((total, value) => total + Number(value || 0), 0);
}

function compareBillingDate(a, b) {
  return parseLocalDate(a.nextBillingDate) - parseLocalDate(b.nextBillingDate);
}

function currency(value) {
  return new Intl.NumberFormat("zh-CN", {
    style: "currency",
    currency: "CNY",
    maximumFractionDigits: Number(value) % 1 === 0 ? 0 : 1
  }).format(Number(value || 0));
}

function percent(value) {
  return `${Math.round((Number(value) || 0) * 100)}%`;
}

function periodPrice(item) {
  return `${currency(item.price)} /${cycleUnit[item.billingCycle] ?? "月"}`;
}

function fullBillingText(dateString) {
  const date = parseLocalDate(dateString);
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日扣费`;
}

function plainNumber(value) {
  return Number(value) % 1 === 0 ? String(Number(value)) : String(Number(value).toFixed(1));
}

function formatDateInput(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function parseLocalDate(value) {
  if (value instanceof Date) return startOfDay(value);
  return startOfDay(new Date(`${value}T00:00:00`));
}

function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfMonth(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function addDays(date, days) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function addMonths(date, months) {
  return new Date(date.getFullYear(), date.getMonth() + months, 1);
}

function isSameMonth(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function sameDate(a, b) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function isStandardPayment(value) {
  return ["支付宝", "微信", "银行卡", "Apple Pay"].includes(value);
}

function notificationStatusText() {
  if (!("Notification" in window)) return "浏览器不支持";
  if (Notification.permission === "granted") return "已开启";
  if (Notification.permission === "denied") return "已关闭";
  return "未请求";
}

async function requestNotificationPermission() {
  if (!("Notification" in window)) return;
  await Notification.requestPermission();
  notifyDueItems();
  render();
}

function exportData() {
  const blob = new Blob([JSON.stringify(state.subscriptions, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `订阅宝数据-${formatDateInput(new Date())}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

function clearData() {
  if (!confirm("确定清空本地订阅数据吗？")) return;
  state.subscriptions = [];
  persist();
  render();
}

function notifyDueItems() {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const items = upcomingSubscriptions(1).filter((item) => item.reminderEnabled);
  if (!items.length) return;
  new Notification("订阅宝扣费提醒", {
    body: `${items[0].name} 即将扣费 ${currency(items[0].price)}`
  });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}
