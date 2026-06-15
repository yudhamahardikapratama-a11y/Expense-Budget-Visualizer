/**
 * Expense & Budget Visualizer
 * Vanilla JavaScript — no frameworks, no external libraries
 * All data stored in localStorage
 */

/* ============================================================
   STORAGE — read/write localStorage
   ============================================================ */
const Storage = {
  KEYS: {
    expenses:   'ebv_expenses',
    budget:     'ebv_budget',
    categories: 'ebv_custom_categories',
  },

  load() {
    return {
      expenses:         JSON.parse(localStorage.getItem(this.KEYS.expenses)   || '[]'),
      budget:           parseFloat(localStorage.getItem(this.KEYS.budget)     || '0'),
      customCategories: JSON.parse(localStorage.getItem(this.KEYS.categories) || '[]'),
    };
  },

  save() {
    localStorage.setItem(this.KEYS.expenses,   JSON.stringify(state.expenses));
    localStorage.setItem(this.KEYS.budget,     String(state.budget));
    localStorage.setItem(this.KEYS.categories, JSON.stringify(state.customCategories));
  },

  clear() {
    Object.values(this.KEYS).forEach(k => localStorage.removeItem(k));
  },
};

/* ============================================================
   STATE — single source of truth
   ============================================================ */
const state = {
  expenses:         [],
  budget:           0,
  customCategories: [],
  activeView:       'dashboard',
  filter: {
    category: 'all',
    search:   '',
    sort:     'date-desc',
  },
};

/* ============================================================
   CONSTANTS
   ============================================================ */
const DEFAULT_CATEGORIES = [
  'Food', 'Transport', 'Shopping', 'Entertainment',
  'Health', 'Education', 'Others',
];

const CATEGORY_COLORS = {
  Food:          '#FF6B6B',
  Transport:     '#4ECDC4',
  Shopping:      '#45B7D1',
  Entertainment: '#96CEB4',
  Health:        '#FFEAA7',
  Education:     '#DDA0DD',
  Others:        '#98D8C8',
};

const CUSTOM_PALETTE = [
  '#F7B731','#FC5C65','#45AAF2','#26DE81','#FD9644',
  '#A55EEA','#2BCBBA','#EB3B5A','#20BF6B','#0FB9B1',
];

/* ============================================================
   HELPERS
   ============================================================ */
function generateId() {
  return (typeof crypto !== 'undefined' && crypto.randomUUID)
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function formatCurrency(amount) {
  return Number(amount).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
}

function formatDate(isoString) {
  if (!isoString) return '';
  const [y, m, d] = isoString.split('-');
  const date = new Date(Number(y), Number(m) - 1, Number(d));
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

function todayISO() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function getMonthKey(isoDate) {
  return isoDate ? isoDate.slice(0, 7) : '';
}

function formatMonthLabel(key) {
  if (!key) return '';
  const [y, m] = key.split('-');
  const date = new Date(Number(y), Number(m) - 1, 1);
  return date.toLocaleDateString(undefined, { month: 'short', year: '2-digit' });
}

function getCategoryColor(category) {
  if (CATEGORY_COLORS[category]) return CATEGORY_COLORS[category];
  // deterministic color for custom categories
  const all = getAllCategories();
  const idx = all.indexOf(category);
  return CUSTOM_PALETTE[((idx < 0 ? 0 : idx)) % CUSTOM_PALETTE.length];
}

function getAllCategories() {
  return [...DEFAULT_CATEGORIES, ...state.customCategories];
}

function el(id) { return document.getElementById(id); }

/* ============================================================
   VALIDATION
   ============================================================ */
function validateExpenseForm(data) {
  const errors = {};
  if (!data.name || !data.name.trim()) errors.name = 'Name is required.';
  const amt = parseFloat(data.amount);
  if (isNaN(amt) || amt <= 0) errors.amount = 'Enter a positive amount.';
  if (!data.category || !getAllCategories().includes(data.category)) errors.category = 'Select a category.';
  if (!data.date || !/^\d{4}-\d{2}-\d{2}$/.test(data.date)) errors.date = 'Select a valid date.';
  return { valid: Object.keys(errors).length === 0, errors };
}

/* ============================================================
   MODALS
   ============================================================ */
let _confirmCallback = null;
let _lastFocused = null;

function openModal(id) {
  _lastFocused = document.activeElement;
  const overlay = el(id);
  overlay.classList.remove('hidden');
  overlay.removeAttribute('aria-hidden');
  // focus first focusable element
  const focusable = overlay.querySelectorAll('input, select, button, textarea');
  if (focusable.length) focusable[0].focus();
}

function closeModal(id) {
  const overlay = el(id);
  overlay.classList.add('hidden');
  overlay.setAttribute('aria-hidden', 'true');
  if (_lastFocused) { _lastFocused.focus(); _lastFocused = null; }
}

function showConfirm(message, onConfirm) {
  el('confirm-message').textContent = message;
  _confirmCallback = onConfirm;
  openModal('modal-confirm');
}

function openExpenseModal(expenseId = null) {
  const form   = el('expense-form');
  const title  = el('modal-expense-title');
  clearExpenseFormErrors();

  // Populate category select
  const catSel = el('expense-category');
  catSel.innerHTML = getAllCategories()
    .map(c => `<option value="${c}">${c}</option>`)
    .join('');

  if (expenseId) {
    const exp = state.expenses.find(e => e.id === expenseId);
    if (!exp) return;
    title.textContent         = 'Edit Expense';
    el('expense-id').value    = exp.id;
    el('expense-name').value  = exp.name;
    el('expense-amount').value= exp.amount;
    catSel.value              = exp.category;
    el('expense-date').value  = exp.date;
  } else {
    title.textContent         = 'Add Expense';
    el('expense-id').value    = '';
    form.reset();
    el('expense-date').value  = todayISO();
  }
  openModal('modal-expense');
}

function clearExpenseFormErrors() {
  ['name','amount','category','date'].forEach(f => {
    el(`error-${f}`).textContent = '';
    el(`error-${f}`).classList.add('hidden');
    const input = el(`expense-${f}`);
    if (input) input.classList.remove('invalid');
  });
}

function showExpenseFormErrors(errors) {
  Object.entries(errors).forEach(([f, msg]) => {
    const errEl = el(`error-${f}`);
    errEl.textContent = msg;
    errEl.classList.remove('hidden');
    const input = el(`expense-${f}`);
    if (input) input.classList.add('invalid');
  });
}

/* ============================================================
   EXPENSE CRUD
   ============================================================ */
function addExpense(data) {
  const expense = {
    id:       generateId(),
    name:     data.name.trim(),
    amount:   parseFloat(data.amount),
    category: data.category,
    date:     data.date,
  };
  state.expenses.push(expense);
  Storage.save();
  renderAll();
}

function editExpense(id, data) {
  const idx = state.expenses.findIndex(e => e.id === id);
  if (idx === -1) return;
  state.expenses[idx] = {
    ...state.expenses[idx],
    name:     data.name.trim(),
    amount:   parseFloat(data.amount),
    category: data.category,
    date:     data.date,
  };
  Storage.save();
  renderAll();
}

function deleteExpense(id) {
  state.expenses = state.expenses.filter(e => e.id !== id);
  Storage.save();
  renderAll();
}

/* ============================================================
   CATEGORY CRUD
   ============================================================ */
function addCategory(name) {
  const trimmed = name.trim();
  if (!trimmed) return 'Category name cannot be empty.';
  if (getAllCategories().map(c => c.toLowerCase()).includes(trimmed.toLowerCase())) {
    return 'Category already exists.';
  }
  state.customCategories.push(trimmed);
  Storage.save();
  renderCategoryManager();
  return null;
}

function deleteCategory(name) {
  const inUse = state.expenses.some(e => e.category === name);
  const doDelete = () => {
    state.customCategories = state.customCategories.filter(c => c !== name);
    Storage.save();
    renderCategoryManager();
  };
  if (inUse) {
    showConfirm(
      `"${name}" is used by existing expenses. Delete anyway?`,
      doDelete
    );
  } else {
    showConfirm(`Delete category "${name}"?`, doDelete);
  }
}

/* ============================================================
   FILTER & SORT
   ============================================================ */
function getFilteredExpenses() {
  let list = [...state.expenses];

  // category filter
  if (state.filter.category !== 'all') {
    list = list.filter(e => e.category === state.filter.category);
  }

  // search
  if (state.filter.search.trim()) {
    const q = state.filter.search.trim().toLowerCase();
    list = list.filter(e => e.name.toLowerCase().includes(q));
  }

  // sort
  switch (state.filter.sort) {
    case 'date-desc':     list.sort((a,b) => b.date.localeCompare(a.date)); break;
    case 'date-asc':      list.sort((a,b) => a.date.localeCompare(b.date)); break;
    case 'amount-desc':   list.sort((a,b) => b.amount - a.amount); break;
    case 'amount-asc':    list.sort((a,b) => a.amount - b.amount); break;
    case 'category-asc':  list.sort((a,b) => a.category.localeCompare(b.category)); break;
  }

  return list;
}

/* ============================================================
   RENDER — Dashboard
   ============================================================ */
function renderDashboard() {
  const totalSpent = state.expenses.reduce((s, e) => s + e.amount, 0);
  const remaining  = state.budget - totalSpent;
  const pct        = state.budget > 0 ? Math.min((totalSpent / state.budget) * 100, 100) : 0;
  const isOver     = totalSpent > state.budget && state.budget > 0;

  el('display-budget').textContent    = formatCurrency(state.budget);
  el('display-spent').textContent     = formatCurrency(totalSpent);
  el('display-remaining').textContent = formatCurrency(Math.abs(remaining));
  el('display-count').textContent     = state.expenses.length;

  const remEl = el('display-remaining');
  remEl.classList.toggle('over', isOver);
  remEl.classList.toggle('ok',   !isOver && state.budget > 0);

  const bar = el('budget-progress-bar');
  bar.style.width = pct + '%';
  bar.classList.toggle('over', isOver);

  const overMsg = el('budget-over-msg');
  overMsg.classList.toggle('hidden', !isOver);

  // Recent 5 transactions
  const recent = [...state.expenses]
    .sort((a,b) => b.date.localeCompare(a.date))
    .slice(0, 5);
  const recentList = el('recent-list');
  const recentEmpty = el('recent-empty');

  if (recent.length === 0) {
    recentList.innerHTML = '';
    recentEmpty.classList.remove('hidden');
  } else {
    recentEmpty.classList.add('hidden');
    recentList.innerHTML = recent.map(e => renderTransactionItem(e, false)).join('');
  }
}

/* ============================================================
   RENDER — Transactions
   ============================================================ */
function renderTransactions() {
  const filtered = getFilteredExpenses();
  const total    = filtered.reduce((s, e) => s + e.amount, 0);
  const list     = el('transaction-list');
  const empty    = el('transaction-empty');

  el('total-display').textContent = formatCurrency(total);

  // Re-populate category filter dropdown
  const catSel = el('filter-category');
  const curVal = catSel.value;
  catSel.innerHTML = `<option value="all">All Categories</option>` +
    getAllCategories().map(c => `<option value="${c}">${c}</option>`).join('');
  catSel.value = curVal;

  if (filtered.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
  } else {
    empty.classList.add('hidden');
    list.innerHTML = filtered.map(e => renderTransactionItem(e, true)).join('');
  }

  renderCategoryManager();
}

function renderTransactionItem(exp, showActions) {
  const color = getCategoryColor(exp.category);
  const actions = showActions ? `
    <div class="tx-actions">
      <button class="icon-btn" onclick="openExpenseModal('${exp.id}')" aria-label="Edit ${exp.name}">✏️</button>
      <button class="icon-btn delete" onclick="confirmDelete('${exp.id}')" aria-label="Delete ${exp.name}">🗑️</button>
    </div>` : '';
  return `
    <li class="transaction-item">
      <span class="tx-category-dot" style="background:${color}"></span>
      <div class="tx-info">
        <div class="tx-name">${escapeHtml(exp.name)}</div>
        <div class="tx-meta">
          <span>${escapeHtml(exp.category)}</span>
          <span>·</span>
          <span>${formatDate(exp.date)}</span>
        </div>
      </div>
      <span class="tx-amount">${formatCurrency(exp.amount)}</span>
      ${actions}
    </li>`;
}

function confirmDelete(id) {
  const exp = state.expenses.find(e => e.id === id);
  if (!exp) return;
  showConfirm(`Delete "${exp.name}"?`, () => deleteExpense(id));
}

/* ============================================================
   RENDER — Category Manager
   ============================================================ */
function renderCategoryManager() {
  const list  = el('custom-category-list');
  const empty = el('category-empty');

  if (state.customCategories.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');
  list.innerHTML = state.customCategories.map(c => {
    const color = getCategoryColor(c);
    return `
      <li class="category-item">
        <div class="category-dot-name">
          <span class="tx-category-dot" style="background:${color}"></span>
          <span>${escapeHtml(c)}</span>
        </div>
        <button class="icon-btn delete" onclick="deleteCategory('${escapeHtml(c)}')" aria-label="Delete category ${escapeHtml(c)}">🗑️</button>
      </li>`;
  }).join('');
}

/* ============================================================
   RENDER — Monthly Summary
   ============================================================ */
function renderMonthlySummary() {
  const list  = el('monthly-list');
  const empty = el('monthly-empty');

  if (state.expenses.length === 0) {
    list.innerHTML = '';
    empty.classList.remove('hidden');
    return;
  }
  empty.classList.add('hidden');

  // Group by month
  const groups = {};
  state.expenses.forEach(e => {
    const key = getMonthKey(e.date);
    if (!groups[key]) groups[key] = [];
    groups[key].push(e);
  });

  // Sort months newest first
  const sortedKeys = Object.keys(groups).sort((a,b) => b.localeCompare(a));

  list.innerHTML = sortedKeys.map(key => {
    const items     = groups[key];
    const total     = items.reduce((s,e) => s + e.amount, 0);
    const count     = items.length;
    const topCat    = getTopCategory(items);
    const label     = formatMonthLabel(key);
    const txHtml    = items
      .sort((a,b) => b.date.localeCompare(a.date))
      .map(e => renderTransactionItem(e, false)).join('');
    return `
      <li class="month-item" id="month-${key}">
        <div class="month-header" onclick="toggleMonth('${key}')" role="button" tabindex="0"
             aria-expanded="false" aria-controls="month-tx-${key}">
          <div>
            <div class="month-title">${label}</div>
            <div class="month-meta">${count} transaction${count !== 1 ? 's' : ''} · Top: ${escapeHtml(topCat)}</div>
          </div>
          <div style="display:flex;align-items:center;gap:.5rem;">
            <span class="month-amount">${formatCurrency(total)}</span>
            <span class="month-chevron">▼</span>
          </div>
        </div>
        <ul class="month-transactions transaction-list hidden" id="month-tx-${key}">${txHtml}</ul>
      </li>`;
  }).join('');
}

function toggleMonth(key) {
  const item    = el(`month-${key}`);
  const txList  = el(`month-tx-${key}`);
  const header  = item.querySelector('.month-header');
  const isOpen  = item.classList.contains('open');
  item.classList.toggle('open', !isOpen);
  txList.classList.toggle('hidden', isOpen);
  header.setAttribute('aria-expanded', String(!isOpen));
}

function getTopCategory(items) {
  const totals = {};
  items.forEach(e => { totals[e.category] = (totals[e.category] || 0) + e.amount; });
  return Object.entries(totals).sort((a,b) => b[1]-a[1])[0]?.[0] || '—';
}

/* ============================================================
   RENDER — Charts (Canvas API)
   ============================================================ */
function buildDonutData() {
  const totals = {};
  state.expenses.forEach(e => {
    totals[e.category] = (totals[e.category] || 0) + e.amount;
  });
  return Object.entries(totals)
    .filter(([,v]) => v > 0)
    .map(([label, value]) => ({ label, value, color: getCategoryColor(label) }));
}

function buildBarData() {
  const totals = {};
  state.expenses.forEach(e => {
    const key = getMonthKey(e.date);
    totals[key] = (totals[key] || 0) + e.amount;
  });
  return Object.entries(totals)
    .sort(([a],[b]) => a.localeCompare(b))
    .map(([key, value]) => ({ label: formatMonthLabel(key), value }));
}

function drawDonutChart(canvas, data) {
  const dpr = window.devicePixelRatio || 1;
  const w   = canvas.offsetWidth;
  const h   = 220;
  canvas.width  = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width  = w + 'px';
  canvas.style.height = h + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  if (!data || data.length === 0) {
    ctx.fillStyle = '#bbb';
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('No data yet', w / 2, h / 2);
    return;
  }

  const total  = data.reduce((s,d) => s + d.value, 0);
  const cx     = w / 2;
  const cy     = h / 2;
  const radius = Math.min(cx, cy) - 10;
  const hole   = radius * 0.55;
  let   start  = -Math.PI / 2;

  data.forEach(item => {
    const slice = (item.value / total) * 2 * Math.PI;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, start, start + slice);
    ctx.closePath();
    ctx.fillStyle = item.color;
    ctx.fill();
    start += slice;
  });

  // Donut hole
  ctx.beginPath();
  ctx.arc(cx, cy, hole, 0, 2 * Math.PI);
  ctx.fillStyle = '#fff';
  ctx.fill();

  // Center text
  ctx.fillStyle = '#212121';
  ctx.font = 'bold 13px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText('Total', cx, cy - 6);
  ctx.font = 'bold 15px system-ui';
  ctx.fillText(formatCurrency(total), cx, cy + 14);
}

function drawBarChart(canvas, data) {
  const dpr = window.devicePixelRatio || 1;
  const w   = canvas.offsetWidth;
  const h   = 220;
  canvas.width  = w * dpr;
  canvas.height = h * dpr;
  canvas.style.width  = w + 'px';
  canvas.style.height = h + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, w, h);

  if (!data || data.length === 0) {
    ctx.fillStyle = '#bbb';
    ctx.font = '14px system-ui';
    ctx.textAlign = 'center';
    ctx.fillText('No data yet', w / 2, h / 2);
    return;
  }

  const padL = 10, padR = 10, padT = 30, padB = 35;
  const chartW = w - padL - padR;
  const chartH = h - padT - padB;
  const maxVal = Math.max(...data.map(d => d.value));
  const barW   = Math.max(8, Math.floor((chartW / data.length) * 0.6));
  const gap    = chartW / data.length;

  ctx.strokeStyle = '#E0E0E0';
  ctx.lineWidth = 1;

  // Y-axis guide lines (4 levels)
  for (let i = 0; i <= 4; i++) {
    const y = padT + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padL, y);
    ctx.lineTo(w - padR, y);
    ctx.stroke();
  }

  data.forEach((item, i) => {
    const barH = maxVal > 0 ? (item.value / maxVal) * chartH : 0;
    const x    = padL + gap * i + gap / 2 - barW / 2;
    const y    = padT + chartH - barH;

    // Bar
    ctx.fillStyle = '#6C63FF';
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(x, y, barW, barH, [4, 4, 0, 0])
      : ctx.rect(x, y, barW, barH);
    ctx.fill();

    // Amount above bar
    ctx.fillStyle = '#212121';
    ctx.font = '9px system-ui';
    ctx.textAlign = 'center';
    const shortAmt = item.value >= 1000000
      ? (item.value / 1000000).toFixed(1) + 'M'
      : item.value >= 1000
        ? (item.value / 1000).toFixed(0) + 'k'
        : String(Math.round(item.value));
    ctx.fillText(shortAmt, x + barW / 2, y - 4);

    // Month label below
    ctx.fillStyle = '#757575';
    ctx.font = '9px system-ui';
    ctx.fillText(item.label, x + barW / 2, h - padB + 14);
  });
}

function renderCharts() {
  const donutData = buildDonutData();
  const barData   = buildBarData();

  drawDonutChart(el('donut-chart'), donutData);
  drawBarChart(el('bar-chart'), barData);

  // Donut legend
  const legend = el('donut-legend');
  if (donutData.length === 0) {
    legend.innerHTML = '<p class="empty-msg" style="padding:.5rem 0">No expenses to display.</p>';
    return;
  }
  const total = donutData.reduce((s,d) => s + d.value, 0);
  legend.innerHTML = donutData.map(item => {
    const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : 0;
    return `
      <div class="legend-item">
        <span class="legend-dot" style="background:${item.color}"></span>
        <span>${escapeHtml(item.label)}</span>
        <span style="color:#757575;font-size:.72rem">${pct}%</span>
      </div>`;
  }).join('');
}

/* ============================================================
   RENDER — ALL
   ============================================================ */
function renderAll() {
  renderDashboard();
  if (state.activeView === 'transactions') renderTransactions();
  if (state.activeView === 'monthly')      renderMonthlySummary();
  if (state.activeView === 'charts')       renderCharts();
}

/* ============================================================
   ROUTER — show/hide views
   ============================================================ */
function navigateTo(view) {
  state.activeView = view;

  document.querySelectorAll('.view').forEach(s => s.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));

  const section = el(`view-${view}`);
  if (section) section.classList.remove('hidden');

  const btn = document.querySelector(`.nav-btn[data-view="${view}"]`);
  if (btn) btn.classList.add('active');

  switch (view) {
    case 'dashboard':    renderDashboard();      break;
    case 'transactions': renderTransactions();   break;
    case 'monthly':      renderMonthlySummary(); break;
    case 'charts':       renderCharts();         break;
  }
}

/* ============================================================
   SECURITY HELPER
   ============================================================ */
function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/* ============================================================
   INIT — bootstrap
   ============================================================ */
function init() {
  // Load data
  const saved = Storage.load();
  state.expenses         = saved.expenses;
  state.budget           = saved.budget;
  state.customCategories = saved.customCategories;

  // ── NAV ──
  document.querySelectorAll('.nav-btn').forEach(btn => {
    btn.addEventListener('click', () => navigateTo(btn.dataset.view));
  });

  // ── MODAL CLOSE — X buttons and cancel buttons ──
  document.querySelectorAll('.modal-close, [data-modal]').forEach(btn => {
    btn.addEventListener('click', () => closeModal(btn.dataset.modal));
  });

  // Close modal on backdrop click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  // Confirm modal buttons
  el('confirm-cancel').addEventListener('click', () => closeModal('modal-confirm'));
  el('confirm-ok').addEventListener('click', () => {
    closeModal('modal-confirm');
    if (typeof _confirmCallback === 'function') { _confirmCallback(); _confirmCallback = null; }
  });

  // ── EXPENSE FORM ──
  el('add-expense-btn').addEventListener('click', () => openExpenseModal(null));

  el('expense-form').addEventListener('submit', e => {
    e.preventDefault();
    clearExpenseFormErrors();
    const data = {
      name:     el('expense-name').value,
      amount:   el('expense-amount').value,
      category: el('expense-category').value,
      date:     el('expense-date').value,
    };
    const { valid, errors } = validateExpenseForm(data);
    if (!valid) { showExpenseFormErrors(errors); return; }

    const id = el('expense-id').value;
    if (id) { editExpense(id, data); } else { addExpense(data); }
    closeModal('modal-expense');
  });

  // ── BUDGET FORM ──
  el('set-budget-btn').addEventListener('click', () => {
    el('budget-amount').value = state.budget || '';
    openModal('modal-budget');
  });

  el('budget-form').addEventListener('submit', e => {
    e.preventDefault();
    const val = parseFloat(el('budget-amount').value);
    const errEl = el('error-budget');
    if (isNaN(val) || val < 0) {
      errEl.textContent = 'Enter a valid positive number.';
      errEl.classList.remove('hidden');
      el('budget-amount').classList.add('invalid');
      return;
    }
    errEl.classList.add('hidden');
    el('budget-amount').classList.remove('invalid');
    state.budget = val;
    Storage.save();
    closeModal('modal-budget');
    renderDashboard();
  });

  // ── CATEGORY FORM ──
  el('add-category-btn').addEventListener('click', () => {
    el('category-name').value = '';
    el('error-category-name').classList.add('hidden');
    openModal('modal-category');
  });

  el('category-form').addEventListener('submit', e => {
    e.preventDefault();
    const name   = el('category-name').value;
    const errEl  = el('error-category-name');
    const errMsg = addCategory(name);
    if (errMsg) {
      errEl.textContent = errMsg;
      errEl.classList.remove('hidden');
      el('category-name').classList.add('invalid');
      return;
    }
    errEl.classList.add('hidden');
    el('category-name').classList.remove('invalid');
    closeModal('modal-category');
    if (state.activeView === 'transactions') renderTransactions();
  });

  // ── FILTERS ──
  el('search-input').addEventListener('input', e => {
    state.filter.search = e.target.value;
    renderTransactions();
  });

  el('filter-category').addEventListener('change', e => {
    state.filter.category = e.target.value;
    renderTransactions();
  });

  el('sort-select').addEventListener('change', e => {
    state.filter.sort = e.target.value;
    renderTransactions();
  });

  // ── CLEAR ALL ──
  el('clear-data-btn').addEventListener('click', () => {
    showConfirm('Clear ALL data? This cannot be undone.', () => {
      Storage.clear();
      state.expenses         = [];
      state.budget           = 0;
      state.customCategories = [];
      state.filter           = { category: 'all', search: '', sort: 'date-desc' };
      renderAll();
      renderDashboard();
    });
  });

  // ── CHART RESIZE ──
  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (state.activeView === 'charts') renderCharts();
    }, 150);
  });

  // ── KEYBOARD — close modal on Escape ──
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const open = document.querySelector('.modal-overlay:not(.hidden)');
      if (open) closeModal(open.id);
    }
  });

  // ── INITIAL RENDER ──
  navigateTo('dashboard');
}

document.addEventListener('DOMContentLoaded', init);
