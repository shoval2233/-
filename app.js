/* יומן מסחר — trading journal (vanilla JS, localStorage) */
(() => {
  "use strict";

  const STORE_KEY = "trading-journal:trades";
  const THEME_KEY = "trading-journal:theme";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  // ---------- state ----------
  let trades = load();

  function load() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; }
    catch { return []; }
  }
  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(trades));
  }

  // ---------- helpers ----------
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

  function pnl(t) {
    if (t.exit == null || t.exit === "") return null; // open trade
    const gross = (t.exit - t.entry) * t.qty * (t.direction === "short" ? -1 : 1);
    return gross - (Number(t.fees) || 0);
  }
  function isOpen(t) { return pnl(t) === null; }

  const fmtMoney = (n) => {
    const v = Number(n) || 0;
    return (v < 0 ? "-" : "") + "₪" + Math.abs(v).toLocaleString("he-IL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
  const fmtNum = (n) => Number(n).toLocaleString("he-IL", { maximumFractionDigits: 4 });
  const fmtDate = (d) => {
    if (!d) return "";
    const dt = new Date(d);
    return dt.toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit", year: "numeric" });
  };
  const cls = (n) => (n > 0 ? "pos" : n < 0 ? "neg" : "");

  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2200);
  }

  // ---------- stats ----------
  function computeStats() {
    const closed = trades.filter((t) => !isOpen(t));
    const pnls = closed.map(pnl);
    const wins = pnls.filter((p) => p > 0);
    const losses = pnls.filter((p) => p < 0);
    const total = pnls.reduce((a, b) => a + b, 0);
    const grossWin = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    return {
      total,
      count: closed.length,
      open: trades.length - closed.length,
      winRate: closed.length ? (wins.length / closed.length) * 100 : 0,
      avgWin: wins.length ? grossWin / wins.length : 0,
      avgLoss: losses.length ? grossLoss / losses.length : 0,
      profitFactor: grossLoss ? grossWin / grossLoss : (grossWin ? Infinity : 0),
      best: pnls.length ? Math.max(...pnls) : 0,
      worst: pnls.length ? Math.min(...pnls) : 0,
    };
  }

  // ---------- render: dashboard ----------
  function renderDashboard() {
    const s = computeStats();
    const pf = s.profitFactor === Infinity ? "∞" : s.profitFactor.toFixed(2);
    const kpis = [
      { label: "רווח/הפסד כולל", value: fmtMoney(s.total), cls: cls(s.total), sub: `${s.count} עסקאות סגורות` },
      { label: "אחוז הצלחה", value: s.winRate.toFixed(0) + "%", sub: `${s.open} עסקאות פתוחות` },
      { label: "יחס רווח (PF)", value: pf, sub: "רווח גולמי / הפסד גולמי" },
      { label: "רווח ממוצע", value: fmtMoney(s.avgWin), cls: "pos", sub: "לעסקה מרוויחה" },
      { label: "הפסד ממוצע", value: fmtMoney(-s.avgLoss), cls: "neg", sub: "לעסקה מפסידה" },
      { label: "העסקה הטובה ביותר", value: fmtMoney(s.best), cls: cls(s.best), sub: "שיא רווח" },
    ];
    $("#kpi-grid").innerHTML = kpis.map((k) => `
      <div class="kpi">
        <div class="kpi-label">${k.label}</div>
        <div class="kpi-value ${k.cls || ""}">${k.value}</div>
        <div class="kpi-sub">${k.sub}</div>
      </div>`).join("");

    drawEquity();
    renderRecent();
  }

  function renderRecent() {
    const wrap = $("#recent-trades");
    const recent = [...trades].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);
    if (!recent.length) {
      wrap.innerHTML = `<p class="muted">אין עסקאות עדיין.</p>`;
      return;
    }
    wrap.innerHTML = recent.map((t) => {
      const p = pnl(t);
      const badge = isOpen(t) ? `<span class="tag tag-open">פתוחה</span>`
        : `<strong class="${cls(p)}">${fmtMoney(p)}</strong>`;
      return `
        <div class="recent-item" data-id="${t.id}">
          <span class="tag tag-${t.direction}">${t.direction === "long" ? "לונג" : "שורט"}</span>
          <span class="sym">${esc(t.symbol)}</span>
          <span class="recent-date">${fmtDate(t.date)}</span>
          ${badge}
        </div>`;
    }).join("");
    $$(".recent-item", wrap).forEach((el) => el.addEventListener("click", () => openModal(el.dataset.id)));
  }

  // ---------- render: trades ----------
  function renderTrades() {
    const q = $("#search").value.trim().toLowerCase();
    const filter = $("#filter-result").value;
    let list = [...trades].sort((a, b) => new Date(b.date) - new Date(a.date));

    list = list.filter((t) => {
      if (q && !(t.symbol.toLowerCase().includes(q) || (t.strategy || "").toLowerCase().includes(q))) return false;
      const p = pnl(t);
      if (filter === "win") return p != null && p > 0;
      if (filter === "loss") return p != null && p < 0;
      if (filter === "open") return isOpen(t);
      return true;
    });

    const body = $("#trades-body");
    const empty = $("#trades-empty");
    if (!list.length) {
      body.innerHTML = "";
      empty.classList.remove("hidden");
      $(".table-wrap").classList.add("hidden");
      return;
    }
    empty.classList.add("hidden");
    $(".table-wrap").classList.remove("hidden");

    body.innerHTML = list.map((t) => {
      const p = pnl(t);
      const pcell = isOpen(t) ? `<span class="tag tag-open">פתוחה</span>`
        : `<strong class="${cls(p)}">${fmtMoney(p)}</strong>`;
      return `
        <tr data-id="${t.id}">
          <td>${fmtDate(t.date)}</td>
          <td class="sym">${esc(t.symbol)}</td>
          <td><span class="tag tag-${t.direction}">${t.direction === "long" ? "לונג" : "שורט"}</span></td>
          <td>${fmtNum(t.entry)}</td>
          <td>${t.exit == null || t.exit === "" ? "—" : fmtNum(t.exit)}</td>
          <td>${fmtNum(t.qty)}</td>
          <td>${pcell}</td>
          <td>${esc(t.strategy || "—")}</td>
          <td>✎</td>
        </tr>`;
    }).join("");
    $$("tr", body).forEach((el) => el.addEventListener("click", () => openModal(el.dataset.id)));
  }

  // ---------- render: analytics ----------
  function renderAnalytics() {
    const bySymbol = groupPnl("symbol");
    const byStrategy = groupPnl("strategy");
    $("#by-symbol").innerHTML = barList(bySymbol);
    $("#by-strategy").innerHTML = barList(byStrategy);
    drawDistribution();
  }

  function groupPnl(key) {
    const map = {};
    trades.filter((t) => !isOpen(t)).forEach((t) => {
      const k = (t[key] || "ללא").toString();
      map[k] = (map[k] || 0) + pnl(t);
    });
    return Object.entries(map).sort((a, b) => b[1] - a[1]);
  }

  function barList(entries) {
    if (!entries.length) return `<p class="muted">אין נתונים להצגה.</p>`;
    const max = Math.max(...entries.map(([, v]) => Math.abs(v)), 1);
    return entries.map(([k, v]) => `
      <div class="bar-row">
        <div class="bar-label">${esc(k)}</div>
        <div class="bar-track"><div class="bar-fill ${cls(v)}" style="width:${(Math.abs(v) / max) * 100}%"></div></div>
        <div class="bar-val ${cls(v)}">${fmtMoney(v)}</div>
      </div>`).join("");
  }

  // ---------- charts (canvas) ----------
  function setupCanvas(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    return { ctx, w: rect.width, h: rect.height };
  }
  const themeColor = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

  function drawEquity() {
    const canvas = $("#equity-chart");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);

    const closed = [...trades].filter((t) => !isOpen(t)).sort((a, b) => new Date(a.date) - new Date(b.date));
    if (closed.length < 1) {
      ctx.fillStyle = themeColor("--muted"); ctx.font = "14px Heebo, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("אין מספיק נתונים לעקומת הון", w / 2, h / 2);
      return;
    }
    let cum = 0;
    const pts = [{ x: 0, v: 0 }];
    closed.forEach((t, i) => { cum += pnl(t); pts.push({ x: i + 1, v: cum }); });

    const pad = { t: 16, r: 16, b: 26, l: 56 };
    const cw = w - pad.l - pad.r, ch = h - pad.t - pad.b;
    const vals = pts.map((p) => p.v);
    let min = Math.min(...vals, 0), max = Math.max(...vals, 0);
    if (min === max) { max += 1; min -= 1; }
    const X = (i) => pad.l + (cw * i) / (pts.length - 1 || 1);
    const Y = (v) => pad.t + ch - (ch * (v - min)) / (max - min);

    // grid
    ctx.strokeStyle = themeColor("--border"); ctx.lineWidth = 1;
    ctx.fillStyle = themeColor("--muted"); ctx.font = "11px Heebo, sans-serif"; ctx.textAlign = "right";
    for (let g = 0; g <= 4; g++) {
      const v = min + ((max - min) * g) / 4;
      const y = Y(v);
      ctx.beginPath(); ctx.moveTo(pad.l, y); ctx.lineTo(w - pad.r, y); ctx.stroke();
      ctx.fillText("₪" + Math.round(v).toLocaleString("he-IL"), pad.l - 8, y + 4);
    }
    // zero line
    ctx.strokeStyle = themeColor("--muted"); ctx.setLineDash([4, 4]);
    const yz = Y(0); ctx.beginPath(); ctx.moveTo(pad.l, yz); ctx.lineTo(w - pad.r, yz); ctx.stroke();
    ctx.setLineDash([]);

    // area
    const grad = ctx.createLinearGradient(0, pad.t, 0, pad.t + ch);
    const primary = themeColor("--primary");
    grad.addColorStop(0, hexA(primary, .28));
    grad.addColorStop(1, hexA(primary, 0));
    ctx.beginPath();
    ctx.moveTo(X(0), Y(pts[0].v));
    pts.forEach((p, i) => ctx.lineTo(X(i), Y(p.v)));
    ctx.lineTo(X(pts.length - 1), Y(min));
    ctx.lineTo(X(0), Y(min));
    ctx.closePath(); ctx.fillStyle = grad; ctx.fill();

    // line
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(X(i), Y(p.v)) : ctx.moveTo(X(i), Y(p.v))));
    ctx.strokeStyle = primary; ctx.lineWidth = 2.5; ctx.lineJoin = "round"; ctx.stroke();

    // end dot
    const last = pts[pts.length - 1];
    ctx.beginPath(); ctx.arc(X(pts.length - 1), Y(last.v), 4, 0, Math.PI * 2);
    ctx.fillStyle = primary; ctx.fill();
  }

  function drawDistribution() {
    const canvas = $("#dist-chart");
    const { ctx, w, h } = setupCanvas(canvas);
    ctx.clearRect(0, 0, w, h);
    const pnls = trades.filter((t) => !isOpen(t)).map(pnl);
    if (!pnls.length) {
      ctx.fillStyle = themeColor("--muted"); ctx.font = "14px Heebo, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("אין נתונים", w / 2, h / 2);
      return;
    }
    // buckets
    const nb = 9;
    const min = Math.min(...pnls), max = Math.max(...pnls);
    const span = (max - min) || 1;
    const step = span / nb;
    const buckets = Array(nb).fill(0);
    pnls.forEach((p) => {
      let i = Math.floor((p - min) / step); if (i >= nb) i = nb - 1; if (i < 0) i = 0;
      buckets[i]++;
    });
    const pad = { t: 14, r: 12, b: 22, l: 12 };
    const cw = w - pad.l - pad.r, ch = h - pad.t - pad.b;
    const maxC = Math.max(...buckets, 1);
    const bw = cw / nb;
    buckets.forEach((c, i) => {
      const bh = (ch * c) / maxC;
      const mid = min + step * (i + 0.5);
      const x = pad.l + i * bw + 3;
      const y = pad.t + ch - bh;
      ctx.fillStyle = mid >= 0 ? themeColor("--green") : themeColor("--red");
      roundRect(ctx, x, y, bw - 6, bh, 4); ctx.fill();
      if (c) { ctx.fillStyle = themeColor("--muted"); ctx.font = "11px Heebo, sans-serif"; ctx.textAlign = "center"; ctx.fillText(c, x + (bw - 6) / 2, y - 4); }
    });
    ctx.fillStyle = themeColor("--muted"); ctx.font = "11px Heebo, sans-serif"; ctx.textAlign = "center";
    ctx.fillText("הפסד ←", pad.l + cw * 0.15, h - 6);
    ctx.fillText("→ רווח", pad.l + cw * 0.85, h - 6);
  }

  function roundRect(ctx, x, y, w, h, r) {
    if (h < r) r = h < 0 ? 0 : h;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function hexA(hex, a) {
    hex = hex.replace("#", "");
    if (hex.length === 3) hex = hex.split("").map((c) => c + c).join("");
    const n = parseInt(hex, 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

  // ---------- modal ----------
  function openModal(id) {
    const t = id ? trades.find((x) => x.id === id) : null;
    $("#modal-title").textContent = t ? "עריכת עסקה" : "עסקה חדשה";
    $("#f-id").value = t?.id || "";
    $("#f-symbol").value = t?.symbol || "";
    $("#f-direction").value = t?.direction || "long";
    $("#f-entry").value = t?.entry ?? "";
    $("#f-exit").value = t?.exit ?? "";
    $("#f-qty").value = t?.qty ?? "";
    $("#f-date").value = t?.date || new Date().toISOString().slice(0, 10);
    $("#f-strategy").value = t?.strategy || "";
    $("#f-fees").value = t?.fees ?? "";
    $("#f-notes").value = t?.notes || "";
    $("#btn-delete").style.display = t ? "inline-block" : "none";
    $("#modal").classList.remove("hidden");
    $("#f-symbol").focus();
  }
  function closeModal() { $("#modal").classList.add("hidden"); }

  function submitForm(e) {
    e.preventDefault();
    const id = $("#f-id").value;
    const exitRaw = $("#f-exit").value;
    const t = {
      id: id || uid(),
      symbol: $("#f-symbol").value.trim().toUpperCase(),
      direction: $("#f-direction").value,
      entry: parseFloat($("#f-entry").value),
      exit: exitRaw === "" ? null : parseFloat(exitRaw),
      qty: parseFloat($("#f-qty").value),
      date: $("#f-date").value,
      strategy: $("#f-strategy").value.trim(),
      fees: $("#f-fees").value === "" ? 0 : parseFloat($("#f-fees").value),
      notes: $("#f-notes").value.trim(),
    };
    if (!t.symbol || isNaN(t.entry) || isNaN(t.qty)) { toast("נא למלא סימבול, מחיר כניסה וכמות"); return; }
    if (id) { const i = trades.findIndex((x) => x.id === id); trades[i] = t; toast("העסקה עודכנה"); }
    else { trades.push(t); toast("העסקה נוספה"); }
    save(); closeModal(); refresh();
  }

  function deleteTrade() {
    const id = $("#f-id").value;
    if (!id) return;
    if (!confirm("למחוק את העסקה?")) return;
    trades = trades.filter((t) => t.id !== id);
    save(); closeModal(); refresh(); toast("העסקה נמחקה");
  }

  // ---------- import / export ----------
  function exportData() {
    const blob = new Blob([JSON.stringify(trades, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `trading-journal-${new Date().toISOString().slice(0, 10)}.json`;
    a.click(); URL.revokeObjectURL(url);
    toast("הנתונים יוצאו");
  }
  function importData(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data)) throw new Error();
        // basic sanitation + ensure ids
        trades = data.map((t) => ({ ...t, id: t.id || uid() }));
        save(); refresh(); toast(`${trades.length} עסקאות יובאו`);
      } catch { toast("קובץ לא תקין"); }
    };
    reader.readAsText(file);
  }

  // ---------- navigation ----------
  let current = "dashboard";
  function switchView(view) {
    current = view;
    $$(".nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
    $$(".view").forEach((v) => v.classList.add("hidden"));
    $("#view-" + view).classList.remove("hidden");
    refresh();
  }
  function refresh() {
    if (current === "dashboard") renderDashboard();
    else if (current === "trades") renderTrades();
    else if (current === "analytics") renderAnalytics();
  }

  // ---------- theme ----------
  function applyTheme(mode) {
    document.documentElement.setAttribute("data-theme", mode);
    localStorage.setItem(THEME_KEY, mode);
    $("#btn-theme").textContent = mode === "dark" ? "☀️ מצב בהיר" : "🌙 מצב כהה";
    if (current === "dashboard") drawEquity();
    if (current === "analytics") drawDistribution();
  }

  // ---------- seed (first run demo) ----------
  function seedIfEmpty() {
    if (trades.length) return;
    const today = new Date();
    const d = (n) => new Date(today.getTime() - n * 864e5).toISOString().slice(0, 10);
    trades = [
      { id: uid(), symbol: "AAPL", direction: "long", entry: 182.5, exit: 189.2, qty: 50, date: d(28), strategy: "מגמה", fees: 5, notes: "פריצה מעל התנגדות" },
      { id: uid(), symbol: "TSLA", direction: "short", entry: 245, exit: 238.4, qty: 30, date: d(24), strategy: "היפוך", fees: 4, notes: "" },
      { id: uid(), symbol: "NVDA", direction: "long", entry: 118, exit: 112.3, qty: 40, date: d(19), strategy: "פריצה", fees: 4, notes: "עצירת הפסד נפגעה" },
      { id: uid(), symbol: "MSFT", direction: "long", entry: 410, exit: 425.6, qty: 20, date: d(14), strategy: "מגמה", fees: 3, notes: "" },
      { id: uid(), symbol: "AMD", direction: "short", entry: 165, exit: 171.2, qty: 25, date: d(9), strategy: "היפוך", fees: 3, notes: "טעות בכיוון" },
      { id: uid(), symbol: "SPY", direction: "long", entry: 540, exit: 548.3, qty: 15, date: d(4), strategy: "מגמה", fees: 2, notes: "" },
      { id: uid(), symbol: "META", direction: "long", entry: 505, exit: null, qty: 10, date: d(1), strategy: "פריצה", fees: 2, notes: "פוזיציה פתוחה" },
    ];
    save();
  }

  // ---------- events ----------
  function init() {
    applyTheme(localStorage.getItem(THEME_KEY) || "light");
    seedIfEmpty();

    $$(".nav-btn, .link-btn[data-view]").forEach((b) =>
      b.addEventListener("click", () => switchView(b.dataset.view)));

    $("#btn-add").addEventListener("click", () => openModal());
    $("#modal-close").addEventListener("click", closeModal);
    $("#btn-cancel").addEventListener("click", closeModal);
    $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
    $("#trade-form").addEventListener("submit", submitForm);
    $("#btn-delete").addEventListener("click", deleteTrade);

    $("#search").addEventListener("input", renderTrades);
    $("#filter-result").addEventListener("change", renderTrades);

    $("#btn-export").addEventListener("click", exportData);
    $("#btn-import").addEventListener("click", () => $("#file-import").click());
    $("#file-import").addEventListener("change", (e) => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ""; });

    $("#btn-theme").addEventListener("click", () =>
      applyTheme(document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark"));

    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
    window.addEventListener("resize", () => { if (current === "dashboard") drawEquity(); if (current === "analytics") drawDistribution(); });

    switchView("dashboard");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
