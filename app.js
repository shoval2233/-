/* ============================================================
   יומן מסחר — Trading Journal
   Vanilla JS · localStorage · no dependencies
   ============================================================ */
(function () {
  "use strict";

  const STORE_KEY = "tj.trades.v1";
  const CFG_KEY = "tj.config.v1";

  /* ---------- State ---------- */
  let trades = load(STORE_KEY, []);
  let config = load(CFG_KEY, { theme: "dark", capital: 10000 });

  /* ---------- Helpers ---------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  function load(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) { return fallback; }
  }
  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(trades));
    localStorage.setItem(CFG_KEY, JSON.stringify(config));
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  const nf = new Intl.NumberFormat("he-IL", { maximumFractionDigits: 2 });
  const money = (n) => (n < 0 ? "-" : "") + "$" + nf.format(Math.abs(n));
  const pct = (n) => (n > 0 ? "+" : "") + nf.format(n) + "%";
  function fmtDate(d) {
    if (!d) return "—";
    const dt = new Date(d);
    return dt.toLocaleDateString("he-IL", { day: "2-digit", month: "2-digit", year: "2-digit" });
  }
  function cls(n) { return n > 0 ? "pos" : n < 0 ? "neg" : ""; }
  function sign(n) { return (n > 0 ? "+" : "") + money(n); }

  /* ---------- Trade math ---------- */
  function isOpen(t) { return t.exit == null || t.exit === "" || isNaN(t.exit); }
  function pnl(t) {
    if (isOpen(t)) return 0;
    const dir = t.side === "short" ? -1 : 1;
    const gross = (t.exit - t.entry) * dir * t.qty;
    return gross - (t.fees || 0);
  }
  function pnlPct(t) {
    if (isOpen(t) || !t.entry) return 0;
    const dir = t.side === "short" ? -1 : 1;
    return ((t.exit - t.entry) * dir / t.entry) * 100;
  }
  function riskValue(t) { return Math.abs(t.entry * t.qty); }

  /* ---------- Filtering ---------- */
  function inRange(t, days) {
    if (days === "all") return true;
    const cutoff = Date.now() - Number(days) * 86400000;
    return new Date(t.date).getTime() >= cutoff;
  }
  function currentRange() { return $("#rangeFilter").value; }
  function rangedTrades() { return trades.filter((t) => inRange(t, currentRange())); }
  function closedOf(list) { return list.filter((t) => !isOpen(t)); }

  /* ---------- Statistics ---------- */
  function stats(list) {
    const closed = closedOf(list);
    const pnls = closed.map(pnl);
    const total = pnls.reduce((a, b) => a + b, 0);
    const wins = pnls.filter((p) => p > 0);
    const losses = pnls.filter((p) => p < 0);
    const grossWin = wins.reduce((a, b) => a + b, 0);
    const grossLoss = Math.abs(losses.reduce((a, b) => a + b, 0));
    const winRate = closed.length ? (wins.length / closed.length) * 100 : 0;
    const avgWin = wins.length ? grossWin / wins.length : 0;
    const avgLoss = losses.length ? grossLoss / losses.length : 0;
    const profitFactor = grossLoss ? grossWin / grossLoss : (grossWin ? Infinity : 0);
    const expectancy = closed.length ? total / closed.length : 0;
    return {
      total, count: list.length, closedCount: closed.length,
      openCount: list.length - closed.length,
      wins: wins.length, losses: losses.length, winRate,
      avgWin, avgLoss, profitFactor, expectancy,
      best: pnls.length ? Math.max(...pnls) : 0,
      worst: pnls.length ? Math.min(...pnls) : 0,
      rr: avgLoss ? avgWin / avgLoss : 0,
    };
  }

  /* ============================================================
     Rendering
     ============================================================ */
  function renderAll() {
    renderDashboard();
    renderTrades();
    renderAnalytics();
    renderStrategyList();
  }

  /* ---------- Dashboard ---------- */
  function renderDashboard() {
    const list = rangedTrades();
    const s = stats(list);
    const pfTxt = s.profitFactor === Infinity ? "∞" : nf.format(s.profitFactor);

    $("#statGrid").innerHTML = [
      card("רווח והפסד כולל", sign(s.total), cls(s.total),
        `${s.closedCount} עסקאות סגורות`),
      card("אחוז הצלחה", nf.format(s.winRate) + "%", "",
        `${s.wins}W · ${s.losses}L`),
      card("Profit Factor", pfTxt, s.profitFactor >= 1 ? "pos" : "neg",
        "רווח גולמי / הפסד גולמי"),
      card("תוחלת לעסקה", sign(s.expectancy), cls(s.expectancy),
        `יחס R:R ${nf.format(s.rr)}`),
    ].join("");

    // Equity curve
    drawEquity(list);
    // Donut
    drawDonut(s);
    // Recent
    renderRecent(list);
  }

  function card(label, value, klass, sub) {
    return `<div class="stat-card">
      <div class="stat-label">${label}</div>
      <div class="stat-value ${klass}">${value}</div>
      <div class="stat-sub">${sub || ""}</div>
    </div>`;
  }

  function renderRecent(list) {
    const sorted = [...list].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 6);
    const wrap = $("#recentTrades");
    if (!sorted.length) { wrap.innerHTML = `<p class="muted">אין עסקאות עדיין. לחץ "עסקה חדשה" כדי להתחיל.</p>`; return; }
    wrap.innerHTML = sorted.map((t) => {
      const open = isOpen(t);
      const p = pnl(t);
      const pill = open ? `<span class="pill pill-open">פתוחה</span>`
        : t.side === "short" ? `<span class="pill pill-short">שורט</span>`
        : `<span class="pill pill-long">לונג</span>`;
      return `<div class="recent-item">
        <div class="recent-main">
          <div class="sym">${esc(t.symbol)} ${pill}</div>
          <div class="recent-meta">${fmtDate(t.date)} · ${esc(t.strategy || "—")}</div>
        </div>
        <div class="recent-pnl ${open ? "" : cls(p)}">${open ? "—" : sign(p)}</div>
      </div>`;
    }).join("");
  }

  /* ---------- Equity curve (SVG) ---------- */
  function drawEquity(list) {
    const svg = $("#equityChart");
    const closed = closedOf(list).sort((a, b) => new Date(a.exitDate || a.date) - new Date(b.exitDate || b.date));
    const W = svg.clientWidth || 600, H = svg.clientHeight || 240;
    const padX = 44, padY = 22;

    if (!closed.length) {
      svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="chart-axis">אין נתונים סגורים בטווח זה</text>`;
      $("#equitySub").textContent = "";
      return;
    }

    let bal = config.capital;
    const pts = [{ x: 0, v: bal }];
    closed.forEach((t, i) => { bal += pnl(t); pts.push({ x: i + 1, v: bal }); });

    const vals = pts.map((p) => p.v);
    let min = Math.min(...vals), max = Math.max(...vals);
    if (min === max) { min -= 1; max += 1; }
    const range = max - min;
    const n = pts.length - 1;

    const sx = (x) => padX + (x / Math.max(n, 1)) * (W - padX - padX / 2);
    const sy = (v) => padY + (1 - (v - min) / range) * (H - padY * 2);

    let grid = "";
    for (let i = 0; i <= 4; i++) {
      const gv = min + (range * i) / 4;
      const y = sy(gv);
      grid += `<line class="chart-grid" x1="${padX}" y1="${y}" x2="${W - padX / 2}" y2="${y}" />`;
      grid += `<text class="chart-axis" x="${padX - 6}" y="${y + 3}" text-anchor="end">${shortMoney(gv)}</text>`;
    }

    const linePts = pts.map((p) => `${sx(p.x)},${sy(p.v)}`).join(" ");
    const areaPts = `${sx(0)},${sy(min)} ${linePts} ${sx(n)},${sy(min)}`;
    const up = bal >= config.capital;
    const color = up ? "var(--green)" : "var(--red)";

    svg.innerHTML = `
      <defs>
        <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="${color}" stop-opacity="0.35"/>
          <stop offset="100%" stop-color="${color}" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${grid}
      <polygon points="${areaPts}" fill="url(#eqGrad)" />
      <polyline points="${linePts}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
      <circle cx="${sx(n)}" cy="${sy(bal)}" r="4" fill="${color}" />
    `;
    const change = bal - config.capital;
    $("#equitySub").innerHTML = `הון נוכחי: <b>${money(bal)}</b> · <span class="${cls(change)}">${sign(change)} (${pct((change / config.capital) * 100)})</span>`;
  }

  function shortMoney(n) {
    const a = Math.abs(n);
    if (a >= 1e6) return (n / 1e6).toFixed(1) + "M";
    if (a >= 1e3) return (n / 1e3).toFixed(1) + "k";
    return Math.round(n).toString();
  }

  /* ---------- Donut (win/loss) ---------- */
  function drawDonut(s) {
    const svg = $("#winDonut");
    const total = s.wins + s.losses;
    const r = 45, c = 2 * Math.PI * r, cx = 60, cy = 60;
    if (!total) {
      svg.innerHTML = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--border)" stroke-width="14"/>`;
      $("#donutCenter").innerHTML = `<b>—</b><span>אין עסקאות</span>`;
      $("#donutLegend").innerHTML = "";
      return;
    }
    const winFrac = s.wins / total;
    const winLen = c * winFrac;
    svg.innerHTML = `
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--red)" stroke-width="14"/>
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--green)" stroke-width="14"
        stroke-dasharray="${winLen} ${c}" stroke-linecap="round"/>
    `;
    $("#donutCenter").innerHTML = `<b>${nf.format(s.winRate)}%</b><span>הצלחה</span>`;
    $("#donutLegend").innerHTML = `
      <span><span class="dot" style="background:var(--green)"></span>רווח ${s.wins}</span>
      <span><span class="dot" style="background:var(--red)"></span>הפסד ${s.losses}</span>`;
  }

  /* ---------- Trades table ---------- */
  function renderTrades() {
    const q = ($("#searchInput").value || "").trim().toLowerCase();
    const rf = $("#resultFilter").value;
    const sf = $("#sideFilter").value;

    let list = rangedTrades();
    list = list.filter((t) => {
      if (sf !== "all" && t.side !== sf) return false;
      const open = isOpen(t);
      if (rf === "open" && !open) return false;
      if (rf === "win" && (open || pnl(t) <= 0)) return false;
      if (rf === "loss" && (open || pnl(t) >= 0)) return false;
      if (q) {
        const hay = `${t.symbol} ${t.strategy || ""} ${t.notes || ""} ${t.mood || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    list.sort((a, b) => new Date(b.date) - new Date(a.date));

    const body = $("#tradesBody");
    const empty = $("#tradesEmpty");
    const table = $("#tradesTable");

    if (!list.length) {
      table.hidden = true; empty.hidden = false; body.innerHTML = "";
      return;
    }
    table.hidden = false; empty.hidden = true;

    body.innerHTML = list.map((t) => {
      const open = isOpen(t);
      const p = pnl(t), pp = pnlPct(t);
      const sidePill = t.side === "short"
        ? `<span class="pill pill-short">שורט</span>`
        : `<span class="pill pill-long">לונג</span>`;
      return `<tr>
        <td>${fmtDate(t.date)}</td>
        <td class="sym">${esc(t.symbol)}</td>
        <td>${sidePill}</td>
        <td>${nf.format(t.entry)}</td>
        <td>${open ? `<span class="pill pill-open">פתוחה</span>` : nf.format(t.exit)}</td>
        <td>${nf.format(t.qty)}</td>
        <td>${esc(t.strategy || "—")}</td>
        <td class="${open ? "" : cls(p)}"><b>${open ? "—" : sign(p)}</b></td>
        <td class="${open ? "" : cls(pp)}">${open ? "—" : pct(pp)}</td>
        <td>
          <div class="row-actions">
            <button class="mini-btn" data-edit="${t.id}" title="עריכה">✎</button>
            <button class="mini-btn del" data-del="${t.id}" title="מחיקה">🗑</button>
          </div>
        </td>
      </tr>`;
    }).join("");
  }

  /* ---------- Analytics ---------- */
  function renderAnalytics() {
    const list = rangedTrades();
    const s = stats(list);
    const pfTxt = s.profitFactor === Infinity ? "∞" : nf.format(s.profitFactor);
    $("#analyticsStats").innerHTML = [
      card("עסקאות", String(s.count), "", `${s.openCount} פתוחות`),
      card("רווח ממוצע", money(s.avgWin), "pos", `${s.wins} עסקאות`),
      card("הפסד ממוצע", money(-s.avgLoss), "neg", `${s.losses} עסקאות`),
      card("Profit Factor", pfTxt, s.profitFactor >= 1 ? "pos" : "neg", ""),
      card("עסקה מנצחת", sign(s.best), "pos", ""),
      card("עסקה מפסידה", sign(s.worst), "neg", ""),
    ].join("");

    drawMonthChart(list);
    drawGroupBars("#strategyBars", groupBy(list, (t) => t.strategy || "ללא"));
    drawGroupBars("#symbolBars", groupBy(list, (t) => t.symbol));
    drawGroupBars("#weekdayBars", groupBy(list, (t) => weekday(t.date)), true);
  }

  const WD = ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"];
  function weekday(d) { return WD[new Date(d).getDay()]; }

  function groupBy(list, keyFn) {
    const map = new Map();
    closedOf(list).forEach((t) => {
      const k = keyFn(t);
      if (!map.has(k)) map.set(k, { key: k, pnl: 0, wins: 0, count: 0 });
      const g = map.get(k);
      const p = pnl(t);
      g.pnl += p; g.count++; if (p > 0) g.wins++;
    });
    return Array.from(map.values()).sort((a, b) => b.pnl - a.pnl);
  }

  function drawGroupBars(sel, groups, keepOrder) {
    const el = $(sel);
    if (!groups.length) { el.innerHTML = `<p class="muted">אין נתונים סגורים בטווח זה.</p>`; return; }
    const maxAbs = Math.max(...groups.map((g) => Math.abs(g.pnl)), 1);
    const rows = keepOrder ? groups.slice().sort((a, b) => WD.indexOf(a.key) - WD.indexOf(b.key)) : groups.slice(0, 8);
    el.innerHTML = rows.map((g) => {
      const w = (Math.abs(g.pnl) / maxAbs) * 100;
      const color = g.pnl >= 0 ? "var(--green)" : "var(--red)";
      const wr = g.count ? Math.round((g.wins / g.count) * 100) : 0;
      return `<div class="hbar">
        <div class="hbar-head"><b>${esc(g.key)}</b>
          <span class="${cls(g.pnl)}">${sign(g.pnl)} · ${wr}% <span class="muted">(${g.count})</span></span>
        </div>
        <div class="hbar-track"><div class="hbar-fill" style="width:${w}%;background:${color}"></div></div>
      </div>`;
    }).join("");
  }

  function drawMonthChart(list) {
    const svg = $("#monthChart");
    const map = new Map();
    closedOf(list).forEach((t) => {
      const d = new Date(t.exitDate || t.date);
      const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      map.set(k, (map.get(k) || 0) + pnl(t));
    });
    const months = Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-8);
    const W = svg.clientWidth || 600, H = svg.clientHeight || 240;
    const padX = 40, padTop = 16, padBot = 30;
    if (!months.length) {
      svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="chart-axis">אין נתונים סגורים בטווח זה</text>`;
      return;
    }
    const vals = months.map((m) => m[1]);
    const max = Math.max(...vals, 0), min = Math.min(...vals, 0);
    const range = (max - min) || 1;
    const zeroY = padTop + (max / range) * (H - padTop - padBot);
    const bw = (W - padX - 10) / months.length;
    const barW = Math.min(bw * 0.6, 46);

    let bars = `<line class="chart-grid" x1="${padX}" y1="${zeroY}" x2="${W - 6}" y2="${zeroY}"/>`;
    months.forEach((m, i) => {
      const [k, v] = m;
      const cx = padX + bw * i + bw / 2;
      const h = (Math.abs(v) / range) * (H - padTop - padBot);
      const y = v >= 0 ? zeroY - h : zeroY;
      const cls2 = v >= 0 ? "chart-bar-pos" : "chart-bar-neg";
      const label = k.slice(2).replace("-", "/");
      bars += `<rect class="${cls2}" x="${cx - barW / 2}" y="${y}" width="${barW}" height="${Math.max(h, 1)}" rx="4"/>`;
      bars += `<text class="chart-axis" x="${cx}" y="${H - 10}" text-anchor="middle">${label}</text>`;
      bars += `<text class="chart-tip" x="${cx}" y="${(v >= 0 ? y - 5 : y + h + 12)}" text-anchor="middle">${shortMoney(v)}</text>`;
    });
    svg.innerHTML = bars;
  }

  /* ---------- Strategy datalist ---------- */
  function renderStrategyList() {
    const set = new Set(trades.map((t) => t.strategy).filter(Boolean));
    $("#strategyList").innerHTML = Array.from(set).map((s) => `<option value="${esc(s)}">`).join("");
  }

  /* ============================================================
     Modal / Form
     ============================================================ */
  const modal = $("#tradeModal");
  const form = $("#tradeForm");

  function openModal(trade) {
    form.reset();
    $("#tradeId").value = trade ? trade.id : "";
    $("#modalTitle").textContent = trade ? "עריכת עסקה" : "עסקה חדשה";
    if (trade) {
      $("#f_symbol").value = trade.symbol || "";
      $("#f_side").value = trade.side || "long";
      $("#f_date").value = trade.date || "";
      $("#f_exitDate").value = trade.exitDate || "";
      $("#f_entry").value = trade.entry ?? "";
      $("#f_exit").value = (trade.exit ?? "") === "" ? "" : trade.exit;
      $("#f_qty").value = trade.qty ?? "";
      $("#f_fees").value = trade.fees ?? "";
      $("#f_strategy").value = trade.strategy || "";
      $("#f_mood").value = trade.mood || "";
      $("#f_notes").value = trade.notes || "";
    } else {
      $("#f_date").value = new Date().toISOString().slice(0, 10);
    }
    updatePnlPreview();
    modal.hidden = false;
    setTimeout(() => $("#f_symbol").focus(), 40);
  }
  function closeModal() { modal.hidden = true; }

  function readForm() {
    const exitRaw = $("#f_exit").value;
    return {
      symbol: $("#f_symbol").value.trim().toUpperCase(),
      side: $("#f_side").value,
      date: $("#f_date").value,
      exitDate: $("#f_exitDate").value || "",
      entry: parseFloat($("#f_entry").value),
      exit: exitRaw === "" ? "" : parseFloat(exitRaw),
      qty: parseFloat($("#f_qty").value),
      fees: parseFloat($("#f_fees").value) || 0,
      strategy: $("#f_strategy").value.trim(),
      mood: $("#f_mood").value,
      notes: $("#f_notes").value.trim(),
    };
  }

  function updatePnlPreview() {
    const t = readForm();
    const el = $("#pnlPreview");
    if (!t.entry || !t.qty || t.exit === "" || isNaN(t.exit)) {
      el.innerHTML = t.entry && t.qty ? `<span class="muted">עסקה פתוחה · שווי חשיפה ${money(riskValue(t))}</span>` : "";
      return;
    }
    const p = pnl(t), pp = pnlPct(t);
    el.innerHTML = `רווח/הפסד צפוי: <span class="${cls(p)}">${sign(p)} (${pct(pp)})</span>`;
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const data = readForm();
    if (!data.symbol || isNaN(data.entry) || isNaN(data.qty)) {
      toast("נא למלא סימבול, מחיר כניסה וכמות");
      return;
    }
    const id = $("#tradeId").value;
    if (id) {
      const idx = trades.findIndex((t) => t.id === id);
      if (idx > -1) trades[idx] = { ...trades[idx], ...data };
      toast("העסקה עודכנה");
    } else {
      trades.push({ id: uid(), createdAt: Date.now(), ...data });
      toast("העסקה נוספה");
    }
    save();
    renderAll();
    closeModal();
  });

  ["f_entry", "f_exit", "f_qty", "f_fees", "f_side"].forEach((id) =>
    $("#" + id).addEventListener("input", updatePnlPreview));

  /* ============================================================
     Events
     ============================================================ */
  function switchView(name) {
    $$(".nav-item").forEach((b) => b.classList.toggle("is-active", b.dataset.view === name));
    $$(".view").forEach((v) => v.classList.toggle("is-active", v.id === "view-" + name));
    const titles = { dashboard: "לוח בקרה", trades: "עסקאות", analytics: "ניתוח", settings: "הגדרות" };
    $("#pageTitle").textContent = titles[name] || "";
    document.body.classList.remove("nav-open");
  }

  $$(".nav-item").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.view)));
  $$("[data-jump]").forEach((b) => b.addEventListener("click", () => switchView(b.dataset.jump)));

  $("#quickAddBtn").addEventListener("click", () => openModal(null));
  $("#addTradeBtn").addEventListener("click", () => openModal(null));
  $("#emptyAddBtn").addEventListener("click", () => openModal(null));

  $$("[data-close]").forEach((el) => el.addEventListener("click", closeModal));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !modal.hidden) closeModal(); });

  $("#tradesBody").addEventListener("click", (e) => {
    const edit = e.target.closest("[data-edit]");
    const del = e.target.closest("[data-del]");
    if (edit) {
      const t = trades.find((x) => x.id === edit.dataset.edit);
      if (t) openModal(t);
    } else if (del) {
      const t = trades.find((x) => x.id === del.dataset.del);
      if (t && confirm(`למחוק את העסקה ${t.symbol}?`)) {
        trades = trades.filter((x) => x.id !== del.dataset.del);
        save(); renderAll(); toast("העסקה נמחקה");
      }
    }
  });

  ["searchInput", "resultFilter", "sideFilter"].forEach((id) =>
    $("#" + id).addEventListener("input", renderTrades));
  $("#rangeFilter").addEventListener("change", renderAll);

  /* ---------- Theme ---------- */
  function applyTheme() {
    document.body.dataset.theme = config.theme;
    $("#themeToggle").textContent = config.theme === "dark" ? "☀️" : "🌙";
  }
  $("#themeToggle").addEventListener("click", () => {
    config.theme = config.theme === "dark" ? "light" : "dark";
    save(); applyTheme(); renderAll();
  });

  /* ---------- Mobile nav ---------- */
  $("#menuToggle").addEventListener("click", () => document.body.classList.toggle("nav-open"));

  /* ---------- Settings: capital ---------- */
  $("#startingCapital").value = config.capital;
  $("#saveCapitalBtn").addEventListener("click", () => {
    const v = parseFloat($("#startingCapital").value);
    if (!isNaN(v) && v >= 0) { config.capital = v; save(); renderAll(); toast("ההון עודכן"); }
  });

  /* ---------- Export / Import ---------- */
  $("#exportJsonBtn").addEventListener("click", () => {
    download("trading-journal.json", JSON.stringify({ trades, config }, null, 2), "application/json");
  });
  $("#exportCsvBtn").addEventListener("click", () => {
    const head = ["date", "exitDate", "symbol", "side", "entry", "exit", "qty", "fees", "strategy", "mood", "pnl", "pnl_pct", "notes"];
    const rows = trades.map((t) => [
      t.date, t.exitDate || "", t.symbol, t.side, t.entry, isOpen(t) ? "" : t.exit,
      t.qty, t.fees || 0, t.strategy || "", t.mood || "",
      isOpen(t) ? "" : pnl(t).toFixed(2), isOpen(t) ? "" : pnlPct(t).toFixed(2),
      (t.notes || "").replace(/"/g, '""'),
    ].map((c) => `"${c}"`).join(","));
    download("trading-journal.csv", "﻿" + [head.join(","), ...rows].join("\n"), "text/csv");
  });
  $("#importBtn").addEventListener("click", () => $("#importFile").click());
  $("#importFile").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        const incoming = Array.isArray(data) ? data : data.trades;
        if (!Array.isArray(incoming)) throw new Error("bad");
        incoming.forEach((t) => { if (!t.id) t.id = uid(); });
        trades = incoming;
        if (data.config && typeof data.config.capital === "number") config.capital = data.config.capital;
        $("#startingCapital").value = config.capital;
        save(); renderAll(); toast(`יובאו ${incoming.length} עסקאות`);
      } catch (_) { toast("קובץ לא תקין"); }
    };
    reader.readAsText(file);
    e.target.value = "";
  });

  $("#clearBtn").addEventListener("click", () => {
    if (confirm("למחוק לצמיתות את כל העסקאות? פעולה זו אינה הפיכה.")) {
      trades = []; save(); renderAll(); toast("כל הנתונים נמחקו");
    }
  });
  $("#seedBtn").addEventListener("click", () => {
    if (trades.length && !confirm("פעולה זו תוסיף נתוני דמו לעסקאות הקיימות. להמשיך?")) return;
    trades = trades.concat(demoTrades());
    save(); renderAll(); toast("נתוני דמו נטענו");
  });

  function download(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* ---------- Toast ---------- */
  let toastTimer;
  function toast(msg) {
    const el = $("#toast");
    el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 2400);
  }

  /* ---------- Utils ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  /* ---------- Demo data ---------- */
  function demoTrades() {
    const today = new Date();
    const day = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
    const strat = ["Breakout", "Pullback", "Reversal", "Trend", "Scalp"];
    const syms = ["AAPL", "TSLA", "NVDA", "BTC", "ETH", "MSFT", "AMD", "SPY"];
    const out = [];
    for (let i = 0; i < 26; i++) {
      const entry = +(50 + Math.random() * 250).toFixed(2);
      const side = Math.random() > 0.42 ? "long" : "short";
      const win = Math.random() > 0.4;
      const moveP = (Math.random() * 6 + 0.5) / 100;
      const dir = side === "short" ? -1 : 1;
      const exit = +(entry * (1 + dir * (win ? moveP : -moveP))).toFixed(2);
      const qty = Math.ceil(Math.random() * 40) + 5;
      out.push({
        id: uid(), createdAt: Date.now() - i * 1e6,
        symbol: syms[Math.floor(Math.random() * syms.length)],
        side, date: day(i + 2), exitDate: day(i),
        entry, exit, qty, fees: +(qty * 0.02).toFixed(2),
        strategy: strat[Math.floor(Math.random() * strat.length)],
        mood: ["disciplined", "confident", "neutral", "fomo"][Math.floor(Math.random() * 4)],
        notes: "",
      });
    }
    // one open trade
    out.push({ id: uid(), createdAt: Date.now(), symbol: "GOOGL", side: "long",
      date: day(1), exitDate: "", entry: 142.5, exit: "", qty: 15, fees: 0.3,
      strategy: "Trend", mood: "confident", notes: "מחזיק לטווח בינוני" });
    return out;
  }

  /* ---------- Init ---------- */
  applyTheme();
  renderAll();
})();
