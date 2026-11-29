(() => {
  const MONTH_NAMES = [
    "Januar", "Februar", "März", "April", "Mai", "Juni",
    "Juli", "August", "September", "Oktober", "November", "Dezember"
  ];
  const MONTH_SHORT = [
    "Jan", "Feb", "Mär", "Apr", "Mai", "Jun",
    "Jul", "Aug", "Sep", "Okt", "Nov", "Dez"
  ];
  const SPORT_LABELS = {
    ride: "Rennrad",
    gravel: "Gravel",
    mtb: "MTB",
    indoor: "Indoor",
    run: "Laufen",
    other: "Sonstiges"
  };
  const SPORT_COLORS = {
    ride: "#fc4c02",
    gravel: "#d97706",
    mtb: "#16a34a",
    indoor: "#7c3aed",
    run: "#0284c7",
    other: "#64748b"
  };

  // ==========================================================================
  // DOM-REFERENZEN
  // ==========================================================================
  const navTabStats = document.getElementById("nav-tab-stats");
  const statsPanel = document.getElementById("tab-stats");

  const scopeClubBtn = document.getElementById("stats-scope-club");
  const scopePersonalBtn = document.getElementById("stats-scope-personal");
  const clubView = document.getElementById("stats-view-club");
  const personalView = document.getElementById("stats-view-personal");

  // Club-Ansicht
  const modeWeekBtn = document.getElementById("stats-mode-week");
  const modeMonthBtn = document.getElementById("stats-mode-month");
  const modeYearBtn = document.getElementById("stats-mode-year");
  const weekNavWrap = document.getElementById("stats-week-nav");
  const weekPrevBtn = document.getElementById("stats-week-prev");
  const weekLabelEl = document.getElementById("stats-week-label");
  const weekNextBtn = document.getElementById("stats-week-next");
  const weekTodayBtn = document.getElementById("stats-week-today");
  const yearSelect = document.getElementById("stats-year");
  const monthSelect = document.getElementById("stats-month");
  const sportSelect = document.getElementById("stats-sport");
  const chartMetricSelect = document.getElementById("stats-chart-metric");
  const statsStatus = document.getElementById("stats-status");
  const periodLabel = document.getElementById("stats-period-label");

  const kpiDistance = document.getElementById("kpi-distance");
  const kpiElevation = document.getElementById("kpi-elevation");
  const kpiRides = document.getElementById("kpi-rides");
  const kpiTime = document.getElementById("kpi-time");

  const chartTitle = document.getElementById("stats-chart-title");
  const chartHint = document.getElementById("stats-chart-hint");
  const chartCanvas = document.getElementById("stats-monthly-chart");
  const activeCountEl = document.getElementById("stats-active-count");
  const tableBody = document.getElementById("stats-table-body");
  const clubHighlightsEl = document.getElementById("stats-club-highlights");
  const sortButtons = document.querySelectorAll(".stats-sort-btn");

  // Persönliche Ansicht ("Mein Training")
  const personalYearSelect = document.getElementById("personal-year");
  const personalSportSelect = document.getElementById("personal-sport");
  const personalStatus = document.getElementById("personal-status");

  const pKpiDist = document.getElementById("p-kpi-distance");
  const pKpiDistDelta = document.getElementById("p-kpi-distance-delta");
  const pKpiEle = document.getElementById("p-kpi-elevation");
  const pKpiEleDelta = document.getElementById("p-kpi-elevation-delta");
  const pKpiRides = document.getElementById("p-kpi-rides");
  const pKpiRidesDelta = document.getElementById("p-kpi-rides-delta");
  const pKpiTime = document.getElementById("p-kpi-time");
  const pKpiTimeDelta = document.getElementById("p-kpi-time-delta");

  // Etappe 4: Persönliche Ziele
  const goalsEditBtn = document.getElementById("goals-edit-btn");
  const goalsForm = document.getElementById("goals-form");
  const goalWeekKmInput = document.getElementById("goal-week-km-input");
  const goalYearKmInput = document.getElementById("goal-year-km-input");
  const goalYearHmInput = document.getElementById("goal-year-hm-input");
  const goalsSaveBtn = document.getElementById("goals-save-btn");
  const goalsMsg = document.getElementById("goals-msg");
  const goalsDisplay = document.getElementById("goals-display");

  // Etappe 4: Fitness, Ermüdung & Form (PMC)
  const pmcRangeSelect = document.getElementById("pmc-range-select");
  const pmcBasisNote = document.getElementById("pmc-basis-note");
  const pmcFitnessVal = document.getElementById("pmc-fitness-val");
  const pmcFitnessTrend = document.getElementById("pmc-fitness-trend");
  const pmcFatigueVal = document.getElementById("pmc-fatigue-val");
  const pmcFormVal = document.getElementById("pmc-form-val");
  const pmcFormStatus = document.getElementById("pmc-form-status");
  const pmcCanvas = document.getElementById("personal-pmc-chart");

  const p12wAvgEl = document.getElementById("personal-12w-avg");
  const p12wMetricSelect = document.getElementById("personal-12w-metric");
  const p12wCanvas = document.getElementById("personal-12w-chart");

  const calPrevBtn = document.getElementById("cal-prev-btn");
  const calMonthLabel = document.getElementById("cal-month-label");
  const calNextBtn = document.getElementById("cal-next-btn");
  const calTodayBtn = document.getElementById("cal-today-btn");
  const calMonthSummary = document.getElementById("cal-month-summary");
  const calGrid = document.getElementById("cal-grid");
  const calDayDetail = document.getElementById("cal-day-detail");

  const pYtdTitle = document.getElementById("personal-ytd-title");
  const pYtdDeltaEl = document.getElementById("personal-ytd-delta");
  const pYtdMetricSelect = document.getElementById("personal-ytd-metric");
  const pYtdCanvas = document.getElementById("personal-ytd-chart");

  const pRecordsTitle = document.getElementById("personal-records-title");
  const pRecordsGrid = document.getElementById("personal-records-grid");

  if (!statsPanel || !tableBody) return;

  // ==========================================================================
  // DATUMS- & KALENDERWOCHEN-HELFER (DST-SICHER IN LOKALER ZEITZONE)
  // ==========================================================================
  function startOfLocalDay(d) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate());
  }

  function addDays(d, days) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  }

  function getMondayOf(d) {
    const day = startOfLocalDay(d);
    const diff = (day.getDay() + 6) % 7; // Mo=0 .. So=6
    return addDays(day, -diff);
  }

  function toDayKey(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function getIsoWeekNumber(date) {
    const tmp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
    return Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
  }

  function formatDayMonth(d) {
    return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.`;
  }

  function formatDateDe(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleDateString("de-DE", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric"
    });
  }

  function getDayOfYear(d) {
    const start = new Date(d.getFullYear(), 0, 1);
    return Math.round((startOfLocalDay(d) - start) / 86400000) + 1;
  }

  function getDaysInYear(year) {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 366 : 365;
  }

  // ==========================================================================
  // ZUSTAND
  // ==========================================================================
  const now = new Date();
  const currentMonday = getMondayOf(now);

  let scope = "club"; // "club" | "personal"
  let mode = "month"; // "week" | "month" | "year"
  let selectedYear = now.getFullYear();
  let selectedMonth = now.getMonth();
  let selectedWeekStart = new Date(currentMonday);
  let sortKey = "distance_m";
  let sortDir = "desc";

  let clubYearTours = [];
  let clubLoadedYear = null;
  let clubWeekWindowTours = [];
  let clubLoadedWeekKey = null;

  let personalTours = [];
  let personalLoaded = false;
  let personalYear = now.getFullYear();
  let calYear = now.getFullYear();
  let calMonth = now.getMonth();
  let selectedDayKey = null;

  let yearsInitialized = false;
  let clubLoadSeq = 0;
  let personalLoadSeq = 0;

  let clubChart = null;
  let personalPmcChart = null;
  let personal12wChart = null;
  let personalYtdChart = null;

  // ==========================================================================
  // FORMATIERUNG & HELFER
  // ==========================================================================
  function getMember(userId) {
    const members = window.StradaApp?.members || [];
    return (
      members.find((m) => m.id === userId) || {
        id: userId,
        display_name: "Mitglied",
        avatar_color: "#6b7280"
      }
    );
  }

  function getInitials(name) {
    const clean = (name || "?").trim();
    const parts = clean.split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase();
  }

  function formatKm(meters) {
    const km = Number(meters || 0) / 1000;
    return `${km.toLocaleString("de-DE", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1
    })} km`;
  }

  function formatHm(meters) {
    return `${Math.round(Number(meters || 0)).toLocaleString("de-DE")} m`;
  }

  function formatHours(seconds) {
    const s = Math.max(0, Math.round(Number(seconds || 0)));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h.toLocaleString("de-DE")}:${String(m).padStart(2, "0")} h`;
  }

  function showMsg(el, text, type) {
    if (!el) return;
    el.textContent = text;
    el.classList.remove("hidden", "msg-error", "msg-success");
    if (type === "error") el.classList.add("msg-error");
    if (type === "success") el.classList.add("msg-success");
  }

  function clearMsg(el) {
    if (!el) return;
    el.textContent = "";
    el.classList.add("hidden");
  }

  function destroyChartRef(chart) {
    if (!chart) return null;
    try {
      chart.destroy();
    } catch (_e) {
      // ignorieren
    }
    return null;
  }

  function destroyAllCharts() {
    clubChart = destroyChartRef(clubChart);
    personalPmcChart = destroyChartRef(personalPmcChart);
    personal12wChart = destroyChartRef(personal12wChart);
    personalYtdChart = destroyChartRef(personalYtdChart);
  }

  async function openTourAnalysisById(tourId) {
    const app = window.StradaApp;
    if (!app?.sb || !tourId || !window.StradaAnalysis?.open) return;

    const { data, error } = await app.sb
      .from("tours")
      .select("*, author:profiles!tours_user_id_fkey(id, display_name, avatar_color)")
      .eq("id", tourId)
      .single();

    if (error || !data) {
      alert("Tour-Details konnten nicht geladen werden.");
      return;
    }
    window.StradaAnalysis.open(data);
  }

  // ==========================================================================
  // DROPDOWNS & MODUS-UI
  // ==========================================================================
  function populateMonths() {
    monthSelect.textContent = "";
    MONTH_NAMES.forEach((name, idx) => {
      const opt = document.createElement("option");
      opt.value = String(idx);
      opt.textContent = name;
      monthSelect.appendChild(opt);
    });
    monthSelect.value = String(selectedMonth);
  }

  async function initYearOptions() {
    const app = window.StradaApp;
    const currentYear = new Date().getFullYear();
    let minYear = currentYear - 2;

    if (app?.sb) {
      const { data } = await app.sb
        .from("tours")
        .select("started_at")
        .order("started_at", { ascending: true })
        .limit(1);

      if (!window.StradaApp?.user) return;

      if (data && data.length > 0 && data[0].started_at) {
        const earliest = new Date(data[0].started_at).getFullYear();
        if (Number.isFinite(earliest) && earliest >= 2000 && earliest < minYear) {
          minYear = earliest;
        }
      }
    }

    [yearSelect, personalYearSelect].forEach((sel) => {
      if (!sel) return;
      sel.textContent = "";
      for (let y = currentYear; y >= minYear; y--) {
        const opt = document.createElement("option");
        opt.value = String(y);
        opt.textContent = String(y);
        sel.appendChild(opt);
      }
    });

    if (selectedYear < minYear || selectedYear > currentYear) selectedYear = currentYear;
    if (personalYear < minYear || personalYear > currentYear) personalYear = currentYear;

    yearSelect.value = String(selectedYear);
    if (personalYearSelect) personalYearSelect.value = String(personalYear);
    yearsInitialized = true;
  }

  function updateScopeUI() {
    const isClub = scope === "club";
    scopeClubBtn?.classList.toggle("active", isClub);
    scopePersonalBtn?.classList.toggle("active", !isClub);
    clubView?.classList.toggle("hidden", !isClub);
    personalView?.classList.toggle("hidden", isClub);
  }

  function updateClubModeUI() {
    modeWeekBtn?.classList.toggle("active", mode === "week");
    modeMonthBtn?.classList.toggle("active", mode === "month");
    modeYearBtn?.classList.toggle("active", mode === "year");

    weekNavWrap?.classList.toggle("hidden", mode !== "week");
    monthSelect.classList.toggle("hidden", mode !== "month");
    yearSelect.classList.toggle("hidden", mode === "week");

    if (mode === "week" && weekLabelEl) {
      const weekEnd = addDays(selectedWeekStart, 6);
      const kw = getIsoWeekNumber(selectedWeekStart);
      weekLabelEl.textContent = `KW ${kw} · ${formatDayMonth(selectedWeekStart)}–${formatDayMonth(weekEnd)}`;
      const isCurrentWeek = toDayKey(selectedWeekStart) === toDayKey(currentMonday);
      if (weekNextBtn) weekNextBtn.disabled = selectedWeekStart >= currentMonday;
      weekTodayBtn?.classList.toggle("hidden", isCurrentWeek);
    }
  }

  function updateSortIndicators() {
    sortButtons.forEach((btn) => {
      const active = btn.dataset.sort === sortKey;
      btn.classList.toggle("active", active);
      const arrow = btn.querySelector(".sort-arrow");
      if (arrow) {
        arrow.textContent = active ? (sortDir === "desc" ? "↓" : "↑") : "";
      }
    });
  }

  // ==========================================================================
  // DATENLADEN (CLUB)
  // ==========================================================================
  async function fetchClubToursInRange(rangeStartIso, rangeEndIso, seq) {
    const app = window.StradaApp;
    const allRows = [];
    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error } = await app.sb
        .from("tours")
        .select("id, user_id, title, started_at, distance_m, elevation_gain_m, moving_time_s, sport_type")
        .gte("started_at", rangeStartIso)
        .lt("started_at", rangeEndIso)
        .order("started_at", { ascending: true })
        .range(from, from + pageSize - 1);

      if (seq !== clubLoadSeq) return { cancelled: true, rows: [] };
      if (error) return { cancelled: false, error, rows: [] };
      if (!data || data.length === 0) break;

      allRows.push(...data);
      if (data.length < pageSize) break;
      from += pageSize;
    }

    return { cancelled: false, error: null, rows: allRows };
  }

  async function loadClubData() {
    const app = window.StradaApp;
    if (!app?.sb || !app.user) return;

    const mySeq = ++clubLoadSeq;

    if (mode === "week") {
      const windowStart = addDays(selectedWeekStart, -7 * 7);
      const windowEnd = addDays(selectedWeekStart, 7);
      const weekKey = toDayKey(selectedWeekStart);

      statsStatus.textContent = "Lade Wochenstatistik…";
      statsStatus.classList.remove("hidden");

      const rangeStartIso = addDays(windowStart, -1).toISOString();
      const rangeEndIso = addDays(windowEnd, 1).toISOString();
      const res = await fetchClubToursInRange(rangeStartIso, rangeEndIso, mySeq);

      if (res.cancelled) return;
      if (res.error) {
        statsStatus.textContent = `Fehler beim Laden: ${res.error.message}`;
        return;
      }

      clubWeekWindowTours = res.rows;
      clubLoadedWeekKey = weekKey;
      statsStatus.classList.add("hidden");
      renderClubStats();
      return;
    }

    statsStatus.textContent = `Lade Statistik für ${selectedYear}…`;
    statsStatus.classList.remove("hidden");

    const rangeStart = `${selectedYear - 1}-12-31T00:00:00.000Z`;
    const rangeEnd = `${selectedYear + 1}-01-02T00:00:00.000Z`;
    const res = await fetchClubToursInRange(rangeStart, rangeEnd, mySeq);

    if (res.cancelled) return;
    if (res.error) {
      statsStatus.textContent = `Fehler beim Laden: ${res.error.message}`;
      return;
    }

    clubYearTours = res.rows.filter((t) => {
      const d = new Date(t.started_at);
      return Number.isFinite(d.getTime()) && d.getFullYear() === selectedYear;
    });
    clubLoadedYear = selectedYear;

    statsStatus.classList.add("hidden");
    renderClubStats();
  }

  // ==========================================================================
  // RENDERING: CLUB-STATISTIK (WOCHE / MONAT / JAHR)
  // ==========================================================================
  function filterBySport(tours, sport) {
    if (!sport) return tours;
    return tours.filter((t) => t.sport_type === sport);
  }

  function renderClubStats() {
    const app = window.StradaApp;
    if (!app?.user) return;

    const sport = sportSelect.value;
    let periodTours = [];
    let chartSourceTours = [];

    if (mode === "week") {
      const weekStartMs = selectedWeekStart.getTime();
      const weekEndMs = addDays(selectedWeekStart, 7).getTime();
      chartSourceTours = filterBySport(clubWeekWindowTours, sport);
      periodTours = chartSourceTours.filter((t) => {
        const ms = Date.parse(t.started_at);
        return Number.isFinite(ms) && ms >= weekStartMs && ms < weekEndMs;
      });
      const weekEndDisp = addDays(selectedWeekStart, 6);
      const kw = getIsoWeekNumber(selectedWeekStart);
      periodLabel.textContent = `KW ${kw} (${formatDayMonth(selectedWeekStart)}–${formatDayMonth(weekEndDisp)})`;
    } else {
      chartSourceTours = filterBySport(clubYearTours, sport);
      periodTours =
        mode === "month"
          ? chartSourceTours.filter((t) => new Date(t.started_at).getMonth() === selectedMonth)
          : chartSourceTours;
      periodLabel.textContent =
        mode === "month"
          ? `${MONTH_NAMES[selectedMonth]} ${selectedYear}`
          : `Gesamtes Jahr ${selectedYear}`;
    }

    let totalDist = 0;
    let totalHm = 0;
    let totalTime = 0;
    let longestTour = null;
    let climbTour = null;

    const byMember = new Map();

    for (const t of periodTours) {
      const dist = Number(t.distance_m || 0);
      const hm = Number(t.elevation_gain_m || 0);
      const time = Number(t.moving_time_s || 0);

      totalDist += dist;
      totalHm += hm;
      totalTime += time;

      if (!longestTour || dist > Number(longestTour.distance_m || 0)) longestTour = t;
      if (hm > 0 && (!climbTour || hm > Number(climbTour.elevation_gain_m || 0))) climbTour = t;

      let entry = byMember.get(t.user_id);
      if (!entry) {
        const m = getMember(t.user_id);
        entry = {
          user_id: t.user_id,
          display_name: m.display_name,
          avatar_color: m.avatar_color,
          rides: 0,
          distance_m: 0,
          elevation_gain_m: 0,
          moving_time_s: 0
        };
        byMember.set(t.user_id, entry);
      }

      entry.rides += 1;
      entry.distance_m += dist;
      entry.elevation_gain_m += hm;
      entry.moving_time_s += time;
    }

    kpiDistance.textContent = formatKm(totalDist);
    kpiElevation.textContent = formatHm(totalHm);
    kpiRides.textContent = periodTours.length.toLocaleString("de-DE");
    kpiTime.textContent = formatHours(totalTime);

    const rows = Array.from(byMember.values());
    rows.sort((a, b) => {
      const diff = (a[sortKey] || 0) - (b[sortKey] || 0);
      if (diff !== 0) return sortDir === "desc" ? -diff : diff;
      return a.display_name.localeCompare(b.display_name, "de");
    });

    activeCountEl.textContent =
      rows.length === 1 ? "1 aktives Mitglied" : `${rows.length} aktive Mitglieder`;

    tableBody.textContent = "";

    if (rows.length === 0) {
      const tr = document.createElement("tr");
      const td = document.createElement("td");
      td.colSpan = 6;
      td.className = "stats-empty-cell";
      td.textContent = "Keine sichtbaren Aktivitäten in diesem Zeitraum.";
      tr.appendChild(td);
      tableBody.appendChild(tr);
    } else {
      const maxVal = Math.max(1, ...rows.map((r) => Number(r[sortKey] || 0)));

      rows.forEach((row, index) => {
        const isSelf = row.user_id === app.user.id;
        const tr = document.createElement("tr");
        if (isSelf) tr.className = "stats-row-self";

        const tdRank = document.createElement("td");
        tdRank.className = "stats-col-rank";
        tdRank.textContent = String(index + 1);
        tr.appendChild(tdRank);

        const tdMember = document.createElement("td");
        const memberWrap = document.createElement("div");
        memberWrap.className = "stats-member-cell";

        const av = document.createElement("span");
        av.className = "avatar avatar-sm";
        av.textContent = getInitials(row.display_name);
        av.style.backgroundColor = row.avatar_color;

        const nameWrap = document.createElement("div");
        nameWrap.className = "stats-member-name-wrap";

        const nameLine = document.createElement("div");
        nameLine.className = "stats-member-name";
        nameLine.textContent = row.display_name;

        const barTrack = document.createElement("div");
        barTrack.className = "stats-bar-track";
        const barFill = document.createElement("div");
        barFill.className = "stats-bar-fill";
        const pct = Math.max(4, Math.round((Number(row[sortKey] || 0) / maxVal) * 100));
        barFill.style.width = `${pct}%`;
        barTrack.appendChild(barFill);

        nameWrap.appendChild(nameLine);
        nameWrap.appendChild(barTrack);
        memberWrap.appendChild(av);
        memberWrap.appendChild(nameWrap);
        tdMember.appendChild(memberWrap);
        tr.appendChild(tdMember);

        const tdRides = document.createElement("td");
        tdRides.className = "stats-col-num";
        tdRides.textContent = String(row.rides);
        tr.appendChild(tdRides);

        const tdDist = document.createElement("td");
        tdDist.className = "stats-col-num stats-col-strong";
        tdDist.textContent = formatKm(row.distance_m);
        tr.appendChild(tdDist);

        const tdHm = document.createElement("td");
        tdHm.className = "stats-col-num";
        tdHm.textContent = formatHm(row.elevation_gain_m);
        tr.appendChild(tdHm);

        const tdTime = document.createElement("td");
        tdTime.className = "stats-col-num";
        tdTime.textContent = formatHours(row.moving_time_s);
        tr.appendChild(tdTime);

        tableBody.appendChild(tr);
      });
    }

    if (clubHighlightsEl) {
      clubHighlightsEl.textContent = "";
      if (longestTour) {
        clubHighlightsEl.classList.remove("hidden");
        const addHighlight = (badge, valText, tour) => {
          const item = document.createElement("button");
          item.type = "button";
          item.className = "club-highlight-item";
          item.addEventListener("click", () => openTourAnalysisById(tour.id));

          const lbl = document.createElement("span");
          lbl.className = "stat-label";
          lbl.textContent = badge;

          const val = document.createElement("strong");
          val.className = "club-highlight-val";
          val.textContent = valText;

          const sub = document.createElement("span");
          sub.className = "muted-inline";
          sub.textContent = `${getMember(tour.user_id).display_name} · ${tour.title || "Tour"}`;

          item.appendChild(lbl);
          item.appendChild(val);
          item.appendChild(sub);
          clubHighlightsEl.appendChild(item);
        };

        addHighlight("Längste Tour", formatKm(longestTour.distance_m), longestTour);
        if (climbTour) {
          addHighlight("Meiste Höhenmeter", formatHm(climbTour.elevation_gain_m), climbTour);
        }
      } else {
        clubHighlightsEl.classList.add("hidden");
      }
    }

    if (!statsPanel.classList.contains("hidden") && scope === "club") {
      requestAnimationFrame(() => renderClubChart(chartSourceTours));
    }
  }

  function renderClubChart(tours) {
    if (typeof window.Chart !== "function" || !chartCanvas) return;

    const metric = chartMetricSelect.value;
    const metricLabels = {
      distance: "Distanz (km)",
      elevation: "Höhenmeter (m)",
      rides: "Fahrten"
    };

    let labels = [];
    let values = [];
    let barColors = [];
    let weekStarts = [];

    if (mode === "week") {
      for (let i = 7; i >= 0; i--) {
        const ws = addDays(selectedWeekStart, -i * 7);
        weekStarts.push(ws);
        labels.push(`KW ${getIsoWeekNumber(ws)}`);
      }
      values = new Array(8).fill(0);

      for (const t of tours) {
        const d = new Date(t.started_at);
        if (!Number.isFinite(d.getTime())) continue;
        const mon = getMondayOf(d);
        const idx = weekStarts.findIndex((w) => toDayKey(w) === toDayKey(mon));
        if (idx < 0) continue;
        if (metric === "distance") values[idx] += Number(t.distance_m || 0) / 1000;
        else if (metric === "elevation") values[idx] += Number(t.elevation_gain_m || 0);
        else values[idx] += 1;
      }

      barColors = weekStarts.map((_, idx) =>
        idx === 7 ? "#fc4c02" : "rgba(252, 76, 2, 0.28)"
      );
      chartTitle.textContent = `8-Wochen-Verlauf – ${metricLabels[metric]}`;
      if (chartHint) {
        chartHint.textContent = "Tipp auf einen Balken springt direkt in diese Woche.";
      }
    } else {
      labels = MONTH_SHORT;
      values = new Array(12).fill(0);
      for (const t of tours) {
        const m = new Date(t.started_at).getMonth();
        if (m < 0 || m > 11) continue;
        if (metric === "distance") values[m] += Number(t.distance_m || 0) / 1000;
        else if (metric === "elevation") values[m] += Number(t.elevation_gain_m || 0);
        else values[m] += 1;
      }
      barColors = MONTH_SHORT.map((_, idx) => {
        if (mode === "month") {
          return idx === selectedMonth ? "#fc4c02" : "rgba(252, 76, 2, 0.25)";
        }
        return "rgba(252, 76, 2, 0.82)";
      });
      chartTitle.textContent = `Monatsverlauf ${selectedYear} – ${metricLabels[metric]}`;
      if (chartHint) {
        chartHint.textContent = "Klick auf einen Balken öffnet den jeweiligen Monat.";
      }
    }

    const rounded = values.map((v) =>
      metric === "distance" ? Math.round(v * 10) / 10 : Math.round(v)
    );

    clubChart = destroyChartRef(clubChart);

    clubChart = new window.Chart(chartCanvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            data: rounded,
            backgroundColor: barColors,
            borderRadius: 5,
            maxBarThickness: 38
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (_event, elements) => {
          if (!elements || elements.length === 0) return;
          const idx = elements[0].index;
          if (mode === "week") {
            if (weekStarts[idx]) {
              selectedWeekStart = weekStarts[idx];
              updateClubModeUI();
              loadClubData();
            }
          } else {
            selectedMonth = idx;
            mode = "month";
            monthSelect.value = String(selectedMonth);
            updateClubModeUI();
            renderClubStats();
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: (items) => {
                const idx = items[0].dataIndex;
                if (mode === "week" && weekStarts[idx]) {
                  const ws = weekStarts[idx];
                  return `KW ${getIsoWeekNumber(ws)} (${formatDayMonth(ws)}–${formatDayMonth(addDays(ws, 6))})`;
                }
                return `${MONTH_NAMES[idx]} ${selectedYear}`;
              },
              label: (item) => {
                const val = Number(item.parsed.y || 0);
                if (metric === "distance") {
                  return `${val.toLocaleString("de-DE", {
                    minimumFractionDigits: 1,
                    maximumFractionDigits: 1
                  })} km`;
                }
                if (metric === "elevation") {
                  return `${Math.round(val).toLocaleString("de-DE")} m`;
                }
                return `${Math.round(val)} ${Math.round(val) === 1 ? "Fahrt" : "Fahrten"}`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: "#6b7280", font: { size: 11 } }
          },
          y: {
            beginAtZero: true,
            grid: { color: "#eef2f6" },
            ticks: {
              maxTicksLimit: 5,
              color: "#6b7280",
              font: { size: 11 },
              precision: metric === "rides" ? 0 : undefined,
              callback: (v) => {
                if (metric === "distance") return `${v} km`;
                if (metric === "elevation") return `${v} m`;
                return String(v);
              }
            }
          }
        }
      }
    });
  }

  // ==========================================================================
  // DATENLADEN ("MEIN TRAINING" – ALLE EIGENEN TOUREN SCHLANK)
  // ==========================================================================
  async function loadPersonalTours(forceReload = false) {
    const app = window.StradaApp;
    if (!app?.sb || !app.user) return;

    if (personalLoaded && !forceReload) {
      renderPersonalDashboard();
      return;
    }

    const mySeq = ++personalLoadSeq;
    personalStatus.textContent = "Lade deine Trainingsdaten…";
    personalStatus.classList.remove("hidden");

    const allRows = [];
    const pageSize = 1000;
    let from = 0;

    while (true) {
      const { data, error } = await app.sb
        .from("tours")
        .select("id, title, started_at, distance_m, elevation_gain_m, moving_time_s, sport_type, avg_speed_kmh, avg_power_w, avg_hr_bpm")
        .eq("user_id", app.user.id)
        .order("started_at", { ascending: true })
        .range(from, from + pageSize - 1);

      if (mySeq !== personalLoadSeq) return;
      if (error) {
        personalStatus.textContent = `Fehler beim Laden: ${error.message}`;
        return;
      }
      if (!data || data.length === 0) break;
      allRows.push(...data);
      if (data.length < pageSize) break;
      from += pageSize;
    }

    if (mySeq !== personalLoadSeq) return;

    personalTours = allRows.filter((t) => Number.isFinite(Date.parse(t.started_at)));
    personalLoaded = true;
    personalStatus.classList.add("hidden");

    renderPersonalDashboard();
  }

  // ==========================================================================
  // RENDERING: "MEIN TRAINING"
  // ==========================================================================
  function renderDeltaText(el, diff, formatter, compareLabel) {
    if (!el) return;
    el.classList.remove("delta-pos", "delta-neg");
    if (diff === null) {
      el.textContent = "";
      return;
    }
    const sign = diff > 0 ? "+" : diff < 0 ? "−" : "±";
    if (diff > 0) el.classList.add("delta-pos");
    if (diff < 0) el.classList.add("delta-neg");
    el.textContent = `${sign}${formatter(Math.abs(diff))} ${compareLabel}`;
  }

  function renderPersonalDashboard() {
    const app = window.StradaApp;
    if (!app?.user) return;

    const sport = personalSportSelect?.value || "";
    const filtered = filterBySport(personalTours, sport);

    const today = startOfLocalDay(new Date());
    const currentYear = today.getFullYear();
    const isCurrentYear = personalYear === currentYear;
    const cutoffDoy = isCurrentYear ? getDayOfYear(today) : getDaysInYear(personalYear);
    const prevYear = personalYear - 1;

    const thisYearTours = [];
    const prevYearYtdTours = [];
    const prevYearAllTours = [];

    for (const t of filtered) {
      const d = new Date(t.started_at);
      const y = d.getFullYear();
      if (y === personalYear) {
        thisYearTours.push(t);
      } else if (y === prevYear) {
        prevYearAllTours.push(t);
        if (getDayOfYear(d) <= cutoffDoy) {
          prevYearYtdTours.push(t);
        }
      }
    }

    const sumMetrics = (arr) =>
      arr.reduce(
        (acc, t) => {
          acc.dist += Number(t.distance_m || 0);
          acc.ele += Number(t.elevation_gain_m || 0);
          acc.time += Number(t.moving_time_s || 0);
          acc.rides += 1;
          return acc;
        },
        { dist: 0, ele: 0, time: 0, rides: 0 }
      );

    const cur = sumMetrics(thisYearTours);
    const prev = sumMetrics(prevYearYtdTours);
    const hasPrevData = prevYearAllTours.length > 0;
    const compareLbl = isCurrentYear ? `vs. ${prevYear} (YTD)` : `vs. ${prevYear}`;

    pKpiDist.textContent = formatKm(cur.dist);
    pKpiEle.textContent = formatHm(cur.ele);
    pKpiRides.textContent = cur.rides.toLocaleString("de-DE");
    pKpiTime.textContent = formatHours(cur.time);

    renderDeltaText(pKpiDistDelta, hasPrevData ? cur.dist - prev.dist : null, formatKm, compareLbl);
    renderDeltaText(pKpiEleDelta, hasPrevData ? cur.ele - prev.ele : null, formatHm, compareLbl);
    renderDeltaText(
      pKpiRidesDelta,
      hasPrevData ? cur.rides - prev.rides : null,
      (v) => String(Math.round(v)),
      compareLbl
    );
    renderDeltaText(pKpiTimeDelta, hasPrevData ? cur.time - prev.time : null, formatHours, compareLbl);

    // Ziele, Kalender & Bestwerte sofort rendern
    renderPersonalGoals(filtered, thisYearTours, isCurrentYear, cutoffDoy);
    renderTrainingCalendar(filtered);
    renderPersonalRecords(thisYearTours);

    // Diagramme rendern, sobald Panel sichtbar ist
    if (!statsPanel.classList.contains("hidden") && scope === "personal") {
      requestAnimationFrame(() => {
        renderFitnessFormChart(filtered);
        renderPersonal12WeeksChart(filtered);
        renderPersonalYtdChart(thisYearTours, prevYearAllTours, personalYear, prevYear, isCurrentYear, cutoffDoy);
      });
    }
  }

  // --------------------------------------------------------------------------
  // ETAPPE 4A: PERSÖNLICHE WOCHEN- & JAHRESZIELE (INKL. SOLL-MARKER)
  // --------------------------------------------------------------------------
  function syncGoalsFormFromProfile() {
    const p = window.StradaApp?.profile;
    if (!p) return;
    if (goalWeekKmInput) goalWeekKmInput.value = p.goal_week_km ?? "";
    if (goalYearKmInput) goalYearKmInput.value = p.goal_year_km ?? "";
    if (goalYearHmInput) goalYearHmInput.value = p.goal_year_hm ?? "";
  }

  function renderPersonalGoals(allFilteredTours, thisYearTours, isCurrentYear, cutoffDoy) {
    if (!goalsDisplay) return;
    const p = window.StradaApp?.profile || {};
    syncGoalsFormFromProfile();

    const weekKmGoal = Number(p.goal_week_km || 0);
    const yearKmGoal = Number(p.goal_year_km || 0);
    const yearHmGoal = Number(p.goal_year_hm || 0);

    goalsDisplay.textContent = "";

    if (!weekKmGoal && !yearKmGoal && !yearHmGoal) {
      const empty = document.createElement("div");
      empty.className = "goals-empty";
      empty.textContent =
        "Noch keine Ziele hinterlegt. Tippe auf „Ziele bearbeiten ✎“, um dein Wochen- oder Jahresziel festzulegen.";
      goalsDisplay.appendChild(empty);
      return;
    }

    const today = startOfLocalDay(new Date());
    const curMon = getMondayOf(today);
    const curMonMs = curMon.getTime();
    const nextMonMs = addDays(curMon, 7).getTime();

    let curWeekKm = 0;
    for (const t of allFilteredTours) {
      const ms = Date.parse(t.started_at);
      if (ms >= curMonMs && ms < nextMonMs) {
        curWeekKm += Number(t.distance_m || 0) / 1000;
      }
    }

    let yearKm = 0;
    let yearHm = 0;
    for (const t of thisYearTours) {
      yearKm += Number(t.distance_m || 0) / 1000;
      yearHm += Number(t.elevation_gain_m || 0);
    }

    function addGoalRow({ title, currentVal, targetVal, unit, decimals, expectedFraction, showSoll }) {
      const pctRaw = targetVal > 0 ? (currentVal / targetVal) * 100 : 0;
      const pctClamped = Math.min(100, Math.max(0, pctRaw));
      const pctLabel = Math.round(pctRaw);
      const reached = currentVal >= targetVal;

      const fmt = (v) =>
        decimals > 0
          ? `${v.toLocaleString("de-DE", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })} ${unit}`
          : `${Math.round(v).toLocaleString("de-DE")} ${unit}`;

      const row = document.createElement("div");
      row.className = "goal-item";

      const head = document.createElement("div");
      head.className = "goal-head";

      const titleSpan = document.createElement("span");
      titleSpan.className = "goal-title";
      titleSpan.textContent = title;

      const valSpan = document.createElement("span");
      valSpan.className = "goal-values";
      valSpan.textContent = `${fmt(currentVal)} / ${fmt(targetVal)} (${pctLabel} %)`;

      head.appendChild(titleSpan);
      head.appendChild(valSpan);
      row.appendChild(head);

      const barWrap = document.createElement("div");
      barWrap.className = "goal-bar-wrap";

      const track = document.createElement("div");
      track.className = "goal-bar-track";

      const fill = document.createElement("div");
      fill.className = `goal-bar-fill${reached ? " goal-bar-done" : ""}`;
      fill.style.width = `${pctClamped}%`;
      track.appendChild(fill);
      barWrap.appendChild(track);

      if (showSoll && expectedFraction > 0 && expectedFraction < 1) {
        const marker = document.createElement("div");
        marker.className = "goal-soll-marker";
        marker.style.left = `${Math.round(expectedFraction * 1000) / 10}%`;
        marker.title = `Soll-Stand heute: ${fmt(targetVal * expectedFraction)}`;
        barWrap.appendChild(marker);
      }

      row.appendChild(barWrap);

      const foot = document.createElement("div");
      foot.className = "goal-foot";

      const statusSpan = document.createElement("span");
      if (reached) {
        statusSpan.className = "goal-status delta-pos";
        statusSpan.textContent = `✓ Ziel erreicht (+${fmt(currentVal - targetVal)})`;
      } else if (showSoll) {
        const expectedVal = targetVal * expectedFraction;
        const delta = currentVal - expectedVal;
        statusSpan.className = `goal-status ${delta >= 0 ? "delta-pos" : "delta-neg"}`;
        statusSpan.textContent =
          delta >= 0
            ? `+${fmt(delta)} vor Soll (Soll heute: ${fmt(expectedVal)})`
            : `−${fmt(Math.abs(delta))} hinter Soll (Soll heute: ${fmt(expectedVal)})`;
      } else {
        statusSpan.className = "muted-inline";
        statusSpan.textContent = `Noch ${fmt(targetVal - currentVal)} bis zum Ziel`;
      }

      const remSpan = document.createElement("span");
      remSpan.className = "muted-inline";
      remSpan.textContent = reached ? "100 %" : `Rest: ${fmt(Math.max(0, targetVal - currentVal))}`;

      foot.appendChild(statusSpan);
      foot.appendChild(remSpan);
      row.appendChild(foot);

      goalsDisplay.appendChild(row);
    }

    if (weekKmGoal > 0) {
      const weekdayIndex = ((today.getDay() + 6) % 7) + 1; // Mo=1 .. So=7
      addGoalRow({
        title: `Wochenziel (KW ${getIsoWeekNumber(curMon)})`,
        currentVal: curWeekKm,
        targetVal: weekKmGoal,
        unit: "km",
        decimals: 1,
        expectedFraction: weekdayIndex / 7,
        showSoll: true
      });
    }

    const daysInYear = getDaysInYear(personalYear);

    if (yearKmGoal > 0) {
      addGoalRow({
        title: `Jahresziel Distanz ${personalYear}`,
        currentVal: yearKm,
        targetVal: yearKmGoal,
        unit: "km",
        decimals: 0,
        expectedFraction: cutoffDoy / daysInYear,
        showSoll: isCurrentYear
      });
    }

    if (yearHmGoal > 0) {
      addGoalRow({
        title: `Jahresziel Höhenmeter ${personalYear}`,
        currentVal: yearHm,
        targetVal: yearHmGoal,
        unit: "m",
        decimals: 0,
        expectedFraction: cutoffDoy / daysInYear,
        showSoll: isCurrentYear
      });
    }
  }

  // --------------------------------------------------------------------------
  // ETAPPE 4B: FITNESS, ERMÜDUNG & FORM (CTL 42d / ATL 7d / TSB)
  // --------------------------------------------------------------------------
  function estimateTourLoad(tour, ftpW, maxHr, restHr) {
    const timeS = Number(tour.moving_time_s || 0);
    if (timeS <= 0) return 0;
    const hours = timeS / 3600;

    // 1. Leistung (Powermeter)
    const avgW = Number(tour.avg_power_w || 0);
    if (avgW > 20 && ftpW >= 50) {
      const intensity = Math.min(1.6, avgW / ftpW);
      return Math.min(600, hours * intensity * intensity * 100);
    }

    // 2. Herzfrequenz (Banister-TRIMP -> hrTSS)
    const avgHr = Number(tour.avg_hr_bpm || 0);
    const reserve = maxHr - restHr;
    if (avgHr > restHr && reserve >= 30) {
      const hrr = Math.min(1.05, Math.max(0.05, (avgHr - restHr) / reserve));
      const trimp = (timeS / 60) * hrr * 0.64 * Math.exp(1.92 * hrr);
      return Math.min(600, (trimp / 167) * 100);
    }

    // 3. Fallback (Zeit + Höhenmeter ohne Sensoren)
    const basePerHour = tour.sport_type === "run" ? 65 : 50;
    const eleBonus = (Number(tour.elevation_gain_m || 0) / 1000) * 15;
    return Math.min(500, hours * basePerHour + eleBonus);
  }

  function getFormLabel(tsb) {
    if (tsb > 20) return { text: "Sehr ausgeruht", cls: "delta-pos" };
    if (tsb >= 5) return { text: "Frisch · Topform", cls: "delta-pos" };
    if (tsb >= -10) return { text: "Ausgeglichen", cls: "" };
    if (tsb >= -25) return { text: "Produktiver Aufbau", cls: "" };
    return { text: "Hohe Belastung · Pause", cls: "delta-neg" };
  }

  function renderFitnessFormChart(tours) {
    if (!pmcCanvas || typeof window.Chart !== "function") return;

    const p = window.StradaApp?.profile || {};
    const ftpW = p.ftp_w >= 50 && p.ftp_w <= 600 ? Math.round(p.ftp_w) : 250;
    const maxHr = p.max_hr_bpm >= 120 && p.max_hr_bpm <= 230 ? Math.round(p.max_hr_bpm) : 185;
    const restHr =
      p.resting_hr_bpm >= 30 && p.resting_hr_bpm <= 110 && p.resting_hr_bpm < maxHr - 15
        ? Math.round(p.resting_hr_bpm)
        : 55;

    if (pmcBasisNote) {
      const sport = personalSportSelect?.value || "";
      const sportHint = sport ? ` · Filter: ${SPORT_LABELS[sport] || sport}` : "";
      pmcBasisNote.textContent = `Basis: ${ftpW} W FTP · ${restHr}–${maxHr} bpm (Watt > Puls > Zeit)${sportHint}`;
    }

    const windowDays = Number(pmcRangeSelect?.value || 90);
    const today = startOfLocalDay(new Date());
    const visibleStart = addDays(today, -(windowDays - 1));
    // 150 Tage Vorlauf, damit die 42-Tage-Fitness am linken Diagrammrand eingeschwungen ist
    const simStart = addDays(visibleStart, -150);

    const dailyLoad = new Map();
    for (const t of tours) {
      const d = startOfLocalDay(new Date(t.started_at));
      if (d < simStart || d > today) continue;
      const key = toDayKey(d);
      const load = estimateTourLoad(t, ftpW, maxHr, restHr);
      dailyLoad.set(key, (dailyLoad.get(key) || 0) + load);
    }

    const labels = [];
    const dateObjs = [];
    const ctlSeries = [];
    const atlSeries = [];
    const tsbSeries = [];
    const dayLoadSeries = [];

    let ctl = 0;
    let atl = 0;

    const totalSimDays = Math.round((today - simStart) / 86400000);
    for (let i = 0; i <= totalSimDays; i++) {
      const curDay = addDays(simStart, i);
      const key = toDayKey(curDay);
      const tss = dailyLoad.get(key) || 0;

      ctl = ctl + (tss - ctl) / 42;
      atl = atl + (tss - atl) / 7;
      const tsb = ctl - atl;

      if (curDay >= visibleStart) {
        dateObjs.push(curDay);
        labels.push(formatDayMonth(curDay));
        ctlSeries.push(Math.round(ctl * 10) / 10);
        atlSeries.push(Math.round(atl * 10) / 10);
        tsbSeries.push(Math.round(tsb * 10) / 10);
        dayLoadSeries.push(Math.round(tss));
      }
    }

    const lastIdx = ctlSeries.length - 1;
    const curCtl = lastIdx >= 0 ? ctlSeries[lastIdx] : 0;
    const prevWeekCtl = lastIdx >= 7 ? ctlSeries[lastIdx - 7] : curCtl;
    const ctlDiff = Math.round(curCtl - prevWeekCtl);
    const curAtl = lastIdx >= 0 ? atlSeries[lastIdx] : 0;
    const curTsb = lastIdx >= 0 ? tsbSeries[lastIdx] : 0;

    if (pmcFitnessVal) pmcFitnessVal.textContent = String(Math.round(curCtl));
    if (pmcFitnessTrend) {
      pmcFitnessTrend.classList.remove("delta-pos", "delta-neg");
      const sign = ctlDiff > 0 ? "+" : ctlDiff < 0 ? "−" : "±";
      if (ctlDiff > 0) pmcFitnessTrend.classList.add("delta-pos");
      if (ctlDiff < 0) pmcFitnessTrend.classList.add("delta-neg");
      pmcFitnessTrend.textContent = `${sign}${Math.abs(ctlDiff)} in 7 Tagen`;
    }

    if (pmcFatigueVal) pmcFatigueVal.textContent = String(Math.round(curAtl));

    if (pmcFormVal) {
      const tsbRounded = Math.round(curTsb);
      pmcFormVal.textContent = tsbRounded > 0 ? `+${tsbRounded}` : String(tsbRounded);
    }
    if (pmcFormStatus) {
      const info = getFormLabel(curTsb);
      pmcFormStatus.classList.remove("delta-pos", "delta-neg");
      if (info.cls) pmcFormStatus.classList.add(info.cls);
      pmcFormStatus.textContent = info.text;
    }

    personalPmcChart = destroyChartRef(personalPmcChart);
    personalPmcChart = new window.Chart(pmcCanvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Fitness (CTL)",
            data: ctlSeries,
            yAxisID: "y",
            borderColor: "#0284c7",
            backgroundColor: "rgba(2, 132, 199, 0.10)",
            borderWidth: 2.3,
            fill: true,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.2
          },
          {
            label: "Ermüdung (ATL)",
            data: atlSeries,
            yAxisID: "y",
            borderColor: "#7c3aed",
            backgroundColor: "transparent",
            borderWidth: 1.8,
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.2
          },
          {
            label: "Form (TSB)",
            data: tsbSeries,
            yAxisID: "y1",
            borderColor: "#16a34a",
            backgroundColor: "transparent",
            borderWidth: 1.8,
            borderDash: [4, 3],
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.2
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: {
            display: true,
            position: "top",
            align: "end",
            labels: { boxWidth: 12, font: { size: 11 }, color: "#4b5563" }
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const idx = items[0].dataIndex;
                const d = dateObjs[idx];
                const load = dayLoadSeries[idx];
                const dateTxt = d
                  ? d.toLocaleDateString("de-DE", {
                      weekday: "short",
                      day: "2-digit",
                      month: "2-digit",
                      year: "numeric"
                    })
                  : "";
                return load > 0 ? `${dateTxt} · Tageslast ${load} TSS` : dateTxt;
              },
              label: (item) => {
                const v = Math.round(Number(item.parsed.y || 0));
                if (item.datasetIndex === 2) {
                  return `Form (TSB): ${v > 0 ? "+" : ""}${v}`;
                }
                return `${item.dataset.label}: ${v}`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: {
              maxTicksLimit: 6,
              color: "#6b7280",
              font: { size: 11 },
              maxRotation: 0
            }
          },
          y: {
            type: "linear",
            position: "left",
            beginAtZero: true,
            grid: { color: "#eef2f6" },
            ticks: {
              maxTicksLimit: 5,
              color: "#6b7280",
              font: { size: 11 }
            }
          },
          y1: {
            type: "linear",
            position: "right",
            grid: { drawOnChartArea: false },
            ticks: {
              maxTicksLimit: 5,
              color: "#15803d",
              font: { size: 11 },
              callback: (v) => (v > 0 ? `+${v}` : String(v))
            }
          }
        }
      }
    });
  }

  // --------------------------------------------------------------------------
  // 12-WOCHEN-BALKENDIAGRAMM
  // --------------------------------------------------------------------------
  function renderPersonal12WeeksChart(tours) {
    if (typeof window.Chart !== "function" || !p12wCanvas) return;

    const metric = p12wMetricSelect?.value || "distance";
    const curMon = getMondayOf(new Date());
    const weeks = [];
    for (let i = 11; i >= 0; i--) {
      weeks.push(addDays(curMon, -i * 7));
    }

    const weekMap = new Map(weeks.map((w, i) => [toDayKey(w), i]));
    const vals = new Array(12).fill(0);

    for (const t of tours) {
      const d = new Date(t.started_at);
      const idx = weekMap.get(toDayKey(getMondayOf(d)));
      if (idx === undefined) continue;
      if (metric === "distance") vals[idx] += Number(t.distance_m || 0) / 1000;
      else if (metric === "time") vals[idx] += Number(t.moving_time_s || 0) / 3600;
      else if (metric === "elevation") vals[idx] += Number(t.elevation_gain_m || 0);
      else vals[idx] += 1;
    }

    const total = vals.reduce((a, b) => a + b, 0);
    const avg = total / 12;
    if (p12wAvgEl) {
      if (metric === "distance") {
        p12wAvgEl.textContent = `Ø ${avg.toFixed(1).replace(".", ",")} km / Woche · Gesamt ${total.toFixed(0)} km`;
      } else if (metric === "time") {
        p12wAvgEl.textContent = `Ø ${formatHours(avg * 3600)} / Woche · Gesamt ${formatHours(total * 3600)}`;
      } else if (metric === "elevation") {
        p12wAvgEl.textContent = `Ø ${Math.round(avg).toLocaleString("de-DE")} m / Woche · Gesamt ${Math.round(total).toLocaleString("de-DE")} m`;
      } else {
        p12wAvgEl.textContent = `Ø ${avg.toFixed(1).replace(".", ",")} Einheiten / Woche · Gesamt ${Math.round(total)}`;
      }
    }

    const labels = weeks.map((w) => `KW ${getIsoWeekNumber(w)}`);
    const rounded = vals.map((v) =>
      metric === "distance" || metric === "time" ? Math.round(v * 10) / 10 : Math.round(v)
    );
    const colors = weeks.map((_, idx) =>
      idx === 11 ? "#fc4c02" : "rgba(252, 76, 2, 0.55)"
    );

    personal12wChart = destroyChartRef(personal12wChart);
    personal12wChart = new window.Chart(p12wCanvas, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            data: rounded,
            backgroundColor: colors,
            borderRadius: 5,
            maxBarThickness: 32
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: (items) => {
                const ws = weeks[items[0].dataIndex];
                return `KW ${getIsoWeekNumber(ws)} (${formatDayMonth(ws)}–${formatDayMonth(addDays(ws, 6))})`;
              },
              label: (item) => {
                const v = Number(item.parsed.y || 0);
                if (metric === "distance") return `${v.toFixed(1).replace(".", ",")} km`;
                if (metric === "time") return formatHours(v * 3600);
                if (metric === "elevation") return `${Math.round(v).toLocaleString("de-DE")} m`;
                return `${Math.round(v)} ${Math.round(v) === 1 ? "Einheit" : "Einheiten"}`;
              }
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: "#6b7280", font: { size: 10 }, maxRotation: 0 }
          },
          y: {
            beginAtZero: true,
            grid: { color: "#eef2f6" },
            ticks: {
              maxTicksLimit: 5,
              color: "#6b7280",
              font: { size: 11 },
              precision: metric === "rides" ? 0 : undefined,
              callback: (v) => {
                if (metric === "distance") return `${v} km`;
                if (metric === "time") return `${v} h`;
                if (metric === "elevation") return `${v} m`;
                return String(v);
              }
            }
          }
        }
      }
    });
  }

  // --------------------------------------------------------------------------
  // TRAININGSKALENDER (MONATSRASTER MO–SO + TAGES-DETAIL)
  // --------------------------------------------------------------------------
  function renderTrainingCalendar(tours) {
    if (!calGrid || !calMonthLabel) return;

    const today = startOfLocalDay(new Date());
    const todayKey = toDayKey(today);
    const isCurrentMonth = calYear === today.getFullYear() && calMonth === today.getMonth();

    calMonthLabel.textContent = `${MONTH_NAMES[calMonth]} ${calYear}`;
    calTodayBtn?.classList.toggle("hidden", isCurrentMonth);
    if (calNextBtn) {
      calNextBtn.disabled =
        calYear > today.getFullYear() ||
        (calYear === today.getFullYear() && calMonth >= today.getMonth());
    }

    const byDay = new Map();
    let monthDist = 0;
    let monthTime = 0;
    let monthCount = 0;

    for (const t of tours) {
      const d = new Date(t.started_at);
      if (d.getFullYear() !== calYear || d.getMonth() !== calMonth) continue;
      const key = toDayKey(d);
      if (!byDay.has(key)) byDay.set(key, []);
      byDay.get(key).push(t);
      monthDist += Number(t.distance_m || 0);
      monthTime += Number(t.moving_time_s || 0);
      monthCount += 1;
    }

    if (calMonthSummary) {
      calMonthSummary.textContent =
        monthCount > 0
          ? `${byDay.size} Trainingstage · ${formatKm(monthDist)} · ${formatHours(monthTime)}`
          : "Keine Aktivitäten in diesem Monat.";
    }

    const firstDay = new Date(calYear, calMonth, 1);
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const startOffset = (firstDay.getDay() + 6) % 7;

    calGrid.textContent = "";

    for (let i = 0; i < startOffset; i++) {
      const blank = document.createElement("div");
      blank.className = "cal-cell cal-cell-empty";
      calGrid.appendChild(blank);
    }

    if (selectedDayKey && !byDay.has(selectedDayKey)) {
      selectedDayKey = null;
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateObj = new Date(calYear, calMonth, day);
      const key = toDayKey(dateObj);
      const dayTours = byDay.get(key) || [];

      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "cal-cell";
      if (key === todayKey) cell.classList.add("cal-cell-today");
      if (dayTours.length > 0) cell.classList.add("cal-cell-active");
      if (key === selectedDayKey) cell.classList.add("cal-cell-selected");

      const num = document.createElement("span");
      num.className = "cal-day-num";
      num.textContent = String(day);
      cell.appendChild(num);

      if (dayTours.length > 0) {
        let dominant = dayTours[0];
        let dayTimeS = 0;
        for (const dt of dayTours) {
          dayTimeS += Number(dt.moving_time_s || 0);
          if (Number(dt.moving_time_s || 0) > Number(dominant.moving_time_s || 0)) {
            dominant = dt;
          }
        }
        const color = SPORT_COLORS[dominant.sport_type] || SPORT_COLORS.other;
        const sizePx = Math.round(Math.min(26, Math.max(12, 10 + (dayTimeS / 3600) * 6)));

        const dot = document.createElement("span");
        dot.className = "cal-dot";
        dot.style.width = `${sizePx}px`;
        dot.style.height = `${sizePx}px`;
        dot.style.backgroundColor = color;
        if (dayTours.length > 1) {
          dot.textContent = String(dayTours.length);
        }
        cell.appendChild(dot);

        cell.addEventListener("click", () => {
          selectedDayKey = selectedDayKey === key ? null : key;
          renderTrainingCalendar(tours);
        });
      } else {
        cell.disabled = true;
      }

      calGrid.appendChild(cell);
    }

    if (!calDayDetail) return;
    calDayDetail.textContent = "";

    if (!selectedDayKey || !byDay.has(selectedDayKey)) {
      calDayDetail.classList.add("hidden");
      return;
    }

    const dayList = byDay.get(selectedDayKey);
    calDayDetail.classList.remove("hidden");

    const head = document.createElement("div");
    head.className = "cal-detail-head";
    head.textContent = `Aktivitäten am ${formatDateDe(dayList[0].started_at)}`;
    calDayDetail.appendChild(head);

    dayList.forEach((t) => {
      const row = document.createElement("button");
      row.type = "button";
      row.className = "cal-detail-row";
      row.addEventListener("click", () => openTourAnalysisById(t.id));

      const left = document.createElement("div");
      left.className = "cal-detail-left";

      const dot = document.createElement("span");
      dot.className = "cal-legend-dot";
      dot.style.backgroundColor = SPORT_COLORS[t.sport_type] || SPORT_COLORS.other;

      const textWrap = document.createElement("div");
      const titleEl = document.createElement("div");
      titleEl.className = "cal-detail-title";
      titleEl.textContent = t.title || "Tour";

      const metaEl = document.createElement("div");
      metaEl.className = "muted-inline";
      metaEl.textContent = `${SPORT_LABELS[t.sport_type] || t.sport_type} · ${formatKm(t.distance_m)} · ${formatHm(t.elevation_gain_m)} · ${formatHours(t.moving_time_s)}`;

      textWrap.appendChild(titleEl);
      textWrap.appendChild(metaEl);
      left.appendChild(dot);
      left.appendChild(textWrap);

      const arrow = document.createElement("span");
      arrow.className = "cal-detail-arrow";
      arrow.textContent = "Analyse ›";

      row.appendChild(left);
      row.appendChild(arrow);
      calDayDetail.appendChild(row);
    });
  }

  // --------------------------------------------------------------------------
  // JAHRESVERGLEICH (KUMULIERTE KURVE AB 1. JANUAR)
  // --------------------------------------------------------------------------
  function buildCumulativeSeries(tours, metric, maxDoy) {
    const daily = new Float64Array(367);
    for (const t of tours) {
      const doy = getDayOfYear(new Date(t.started_at));
      if (doy < 1 || doy > 366) continue;
      if (metric === "distance") daily[doy] += Number(t.distance_m || 0) / 1000;
      else if (metric === "elevation") daily[doy] += Number(t.elevation_gain_m || 0);
      else daily[doy] += Number(t.moving_time_s || 0) / 3600;
    }

    const pts = [];
    let running = 0;
    const limit = Math.min(366, maxDoy);
    for (let d = 1; d <= limit; d++) {
      running += daily[d];
      if (d === 1 || d % 5 === 0 || d === limit) {
        pts.push({
          x: d,
          y: metric === "elevation" ? Math.round(running) : Math.round(running * 10) / 10
        });
      }
    }
    return { pts, totalAtLimit: running };
  }

  function renderPersonalYtdChart(thisYearTours, prevYearTours, year, prevYear, isCurrentYear, cutoffDoy) {
    if (typeof window.Chart !== "function" || !pYtdCanvas) return;

    const metric = pYtdMetricSelect?.value || "distance";
    const curSeries = buildCumulativeSeries(thisYearTours, metric, cutoffDoy);
    const prevSeriesFull = buildCumulativeSeries(prevYearTours, metric, 366);
    const prevAtCutoff = buildCumulativeSeries(prevYearTours, metric, cutoffDoy).totalAtLimit;

    if (pYtdTitle) {
      pYtdTitle.textContent = `Jahresvergleich ${year} vs. ${prevYear}`;
    }

    if (pYtdDeltaEl) {
      if (prevYearTours.length === 0) {
        pYtdDeltaEl.textContent = `Für ${prevYear} liegen keine Vergleichsdaten vor.`;
      } else {
        const diff = curSeries.totalAtLimit - prevAtCutoff;
        const sign = diff >= 0 ? "+" : "−";
        const abs = Math.abs(diff);
        let formatted = "";
        if (metric === "distance") formatted = `${abs.toFixed(1).replace(".", ",")} km`;
        else if (metric === "elevation") formatted = `${Math.round(abs).toLocaleString("de-DE")} m`;
        else formatted = formatHours(abs * 3600);

        const refTxt = isCurrentYear
          ? `zum selben Tag in ${prevYear}`
          : `im Gesamtjahr gegenüber ${prevYear}`;
        pYtdDeltaEl.textContent = `${sign}${formatted} ${refTxt}`;
      }
    }

    const monthStarts = [1, 32, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];

    personalYtdChart = destroyChartRef(personalYtdChart);
    personalYtdChart = new window.Chart(pYtdCanvas, {
      type: "line",
      data: {
        datasets: [
          {
            label: String(year),
            data: curSeries.pts,
            borderColor: "#fc4c02",
            backgroundColor: "rgba(252, 76, 2, 0.12)",
            borderWidth: 2.5,
            fill: true,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.15
          },
          {
            label: String(prevYear),
            data: prevSeriesFull.pts,
            borderColor: "#94a3b8",
            backgroundColor: "transparent",
            borderWidth: 2,
            borderDash: [5, 4],
            fill: false,
            pointRadius: 0,
            pointHoverRadius: 4,
            tension: 0.15
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "nearest", axis: "x", intersect: false },
        plugins: {
          legend: {
            display: true,
            position: "top",
            align: "end",
            labels: { boxWidth: 14, font: { size: 11 }, color: "#4b5563" }
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const doy = Math.round(items[0].parsed.x);
                const dt = new Date(year, 0, doy);
                return formatDayMonth(dt);
              },
              label: (item) => {
                const v = Number(item.parsed.y || 0);
                const lbl = item.dataset.label;
                if (metric === "distance") return `${lbl}: ${v.toFixed(1).replace(".", ",")} km`;
                if (metric === "elevation") return `${lbl}: ${Math.round(v).toLocaleString("de-DE")} m`;
                return `${lbl}: ${formatHours(v * 3600)}`;
              }
            }
          }
        },
        scales: {
          x: {
            type: "linear",
            min: 1,
            max: 366,
            grid: { display: false },
            afterBuildTicks: (axis) => {
              axis.ticks = monthStarts.map((v) => ({ value: v }));
            },
            ticks: {
              color: "#6b7280",
              font: { size: 11 },
              callback: (v) => {
                const idx = monthStarts.indexOf(Number(v));
                return idx >= 0 ? MONTH_SHORT[idx] : "";
              }
            }
          },
          y: {
            beginAtZero: true,
            grid: { color: "#eef2f6" },
            ticks: {
              maxTicksLimit: 5,
              color: "#6b7280",
              font: { size: 11 },
              callback: (v) => {
                if (metric === "distance") return `${v} km`;
                if (metric === "elevation") return `${v} m`;
                return `${v} h`;
              }
            }
          }
        }
      }
    });
  }

  // --------------------------------------------------------------------------
  // PERSÖNLICHE BESTWERTE (REKORDE IM GEWÄHLTEN JAHR)
  // --------------------------------------------------------------------------
  function renderPersonalRecords(yearTours) {
    if (!pRecordsGrid) return;
    if (pRecordsTitle) pRecordsTitle.textContent = `Persönliche Bestwerte ${personalYear}`;
    pRecordsGrid.textContent = "";

    if (yearTours.length === 0) {
      const p = document.createElement("p");
      p.className = "muted";
      p.textContent = `Noch keine eigenen Aktivitäten in ${personalYear}.`;
      pRecordsGrid.appendChild(p);
      return;
    }

    let longestDist = yearTours[0];
    let mostClimb = null;
    let longestTime = yearTours[0];
    const weekDistMap = new Map();

    for (const t of yearTours) {
      if (Number(t.distance_m || 0) > Number(longestDist.distance_m || 0)) longestDist = t;
      if (
        Number(t.elevation_gain_m || 0) > 0 &&
        (!mostClimb || Number(t.elevation_gain_m || 0) > Number(mostClimb.elevation_gain_m || 0))
      ) {
        mostClimb = t;
      }
      if (Number(t.moving_time_s || 0) > Number(longestTime.moving_time_s || 0)) longestTime = t;

      const mon = getMondayOf(new Date(t.started_at));
      const wKey = toDayKey(mon);
      const cur = weekDistMap.get(wKey) || { mon, dist: 0, rides: 0 };
      cur.dist += Number(t.distance_m || 0);
      cur.rides += 1;
      weekDistMap.set(wKey, cur);
    }

    let bestWeek = null;
    for (const w of weekDistMap.values()) {
      if (!bestWeek || w.dist > bestWeek.dist) bestWeek = w;
    }

    function addRecordTile(label, value, sub, tourId = null) {
      const el = document.createElement(tourId ? "button" : "div");
      if (tourId) {
        el.type = "button";
        el.className = "record-tile record-tile-clickable";
        el.addEventListener("click", () => openTourAnalysisById(tourId));
      } else {
        el.className = "record-tile";
      }

      const l = document.createElement("span");
      l.className = "stat-label";
      l.textContent = label;

      const v = document.createElement("span");
      v.className = "record-val";
      v.textContent = value;

      const s = document.createElement("span");
      s.className = "record-sub";
      s.textContent = sub;

      el.appendChild(l);
      el.appendChild(v);
      el.appendChild(s);
      pRecordsGrid.appendChild(el);
    }

    addRecordTile(
      "Längste Tour",
      formatKm(longestDist.distance_m),
      `${longestDist.title || "Tour"} · ${formatDateDe(longestDist.started_at)}`,
      longestDist.id
    );

    if (mostClimb) {
      addRecordTile(
        "Meiste Höhenmeter",
        formatHm(mostClimb.elevation_gain_m),
        `${mostClimb.title || "Tour"} · ${formatDateDe(mostClimb.started_at)}`,
        mostClimb.id
      );
    }

    addRecordTile(
      "Längste Einheit",
      formatHours(longestTime.moving_time_s),
      `${longestTime.title || "Tour"} · ${formatDateDe(longestTime.started_at)}`,
      longestTime.id
    );

    if (bestWeek) {
      const kw = getIsoWeekNumber(bestWeek.mon);
      addRecordTile(
        "Stärkste Woche",
        formatKm(bestWeek.dist),
        `KW ${kw} (${formatDayMonth(bestWeek.mon)}–${formatDayMonth(addDays(bestWeek.mon, 6))}) · ${bestWeek.rides} ${bestWeek.rides === 1 ? "Fahrt" : "Fahrten"}`
      );
    }
  }

  // ==========================================================================
  // EVENTS
  // ==========================================================================
  scopeClubBtn?.addEventListener("click", () => {
    if (scope === "club") return;
    scope = "club";
    updateScopeUI();
    updateClubModeUI();
    if (
      (mode === "week" && clubLoadedWeekKey !== toDayKey(selectedWeekStart)) ||
      (mode !== "week" && clubLoadedYear !== selectedYear)
    ) {
      loadClubData();
    } else {
      renderClubStats();
    }
  });

  scopePersonalBtn?.addEventListener("click", () => {
    if (scope === "personal") return;
    scope = "personal";
    updateScopeUI();
    loadPersonalTours(false);
  });

  modeWeekBtn?.addEventListener("click", () => {
    mode = "week";
    updateClubModeUI();
    loadClubData();
  });

  modeMonthBtn?.addEventListener("click", () => {
    mode = "month";
    updateClubModeUI();
    if (clubLoadedYear !== selectedYear) loadClubData();
    else renderClubStats();
  });

  modeYearBtn?.addEventListener("click", () => {
    mode = "year";
    updateClubModeUI();
    if (clubLoadedYear !== selectedYear) loadClubData();
    else renderClubStats();
  });

  weekPrevBtn?.addEventListener("click", () => {
    selectedWeekStart = addDays(selectedWeekStart, -7);
    updateClubModeUI();
    loadClubData();
  });

  weekNextBtn?.addEventListener("click", () => {
    const next = addDays(selectedWeekStart, 7);
    if (next <= currentMonday) {
      selectedWeekStart = next;
      updateClubModeUI();
      loadClubData();
    }
  });

  weekTodayBtn?.addEventListener("click", () => {
    selectedWeekStart = new Date(currentMonday);
    updateClubModeUI();
    loadClubData();
  });

  yearSelect.addEventListener("change", () => {
    selectedYear = Number(yearSelect.value);
    loadClubData();
  });

  monthSelect.addEventListener("change", () => {
    selectedMonth = Number(monthSelect.value);
    renderClubStats();
  });

  sportSelect.addEventListener("change", renderClubStats);
  chartMetricSelect.addEventListener("change", renderClubStats);

  sortButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.dataset.sort;
      if (sortKey === key) {
        sortDir = sortDir === "desc" ? "asc" : "desc";
      } else {
        sortKey = key;
        sortDir = "desc";
      }
      updateSortIndicators();
      renderClubStats();
    });
  });

  // Ziele bearbeiten & in Supabase speichern
  goalsEditBtn?.addEventListener("click", () => {
    if (!goalsForm) return;
    clearMsg(goalsMsg);
    syncGoalsFormFromProfile();
    goalsForm.classList.toggle("hidden");
  });

  function parseOptionalGoal(inputEl, min, max, label) {
    if (!inputEl) return { ok: true, value: null };
    const raw = inputEl.value.trim();
    if (!raw) return { ok: true, value: null };
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) {
      return { ok: false, error: `${label} muss zwischen ${min} und ${max} liegen.` };
    }
    return { ok: true, value: n };
  }

  goalsForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearMsg(goalsMsg);

    const app = window.StradaApp;
    if (!app?.sb || !app.user) return;

    const wkRes = parseOptionalGoal(goalWeekKmInput, 5, 3000, "Wochenziel (km)");
    if (!wkRes.ok) {
      showMsg(goalsMsg, wkRes.error, "error");
      return;
    }

    const yKmRes = parseOptionalGoal(goalYearKmInput, 50, 100000, "Jahresziel (km)");
    if (!yKmRes.ok) {
      showMsg(goalsMsg, yKmRes.error, "error");
      return;
    }

    const yHmRes = parseOptionalGoal(goalYearHmInput, 100, 1000000, "Jahresziel (Höhenmeter)");
    if (!yHmRes.ok) {
      showMsg(goalsMsg, yHmRes.error, "error");
      return;
    }

    goalsSaveBtn.disabled = true;
    goalsSaveBtn.textContent = "Speichere…";

    const { data, error } = await app.sb
      .from("profiles")
      .update({
        goal_week_km: wkRes.value,
        goal_year_km: yKmRes.value,
        goal_year_hm: yHmRes.value
      })
      .eq("id", app.user.id)
      .select()
      .single();

    goalsSaveBtn.disabled = false;
    goalsSaveBtn.textContent = "Ziele speichern";

    if (error) {
      showMsg(goalsMsg, `Fehler beim Speichern: ${error.message}`, "error");
      return;
    }

    app.profile = data;
    const idx = app.members.findIndex((m) => m.id === data.id);
    if (idx >= 0) app.members[idx] = data;

    goalsForm.classList.add("hidden");
    renderPersonalDashboard();
  });

  pmcRangeSelect?.addEventListener("change", () => {
    renderFitnessFormChart(filterBySport(personalTours, personalSportSelect?.value || ""));
  });

  personalYearSelect?.addEventListener("change", () => {
    personalYear = Number(personalYearSelect.value);
    const today = new Date();
    calYear = personalYear;
    calMonth = personalYear === today.getFullYear() ? today.getMonth() : 11;
    selectedDayKey = null;
    renderPersonalDashboard();
  });

  personalSportSelect?.addEventListener("change", () => {
    selectedDayKey = null;
    renderPersonalDashboard();
  });

  p12wMetricSelect?.addEventListener("change", () => {
    renderPersonal12WeeksChart(filterBySport(personalTours, personalSportSelect?.value || ""));
  });

  pYtdMetricSelect?.addEventListener("change", () => {
    renderPersonalDashboard();
  });

  calPrevBtn?.addEventListener("click", () => {
    calMonth -= 1;
    if (calMonth < 0) {
      calMonth = 11;
      calYear -= 1;
    }
    selectedDayKey = null;
    renderTrainingCalendar(filterBySport(personalTours, personalSportSelect?.value || ""));
  });

  calNextBtn?.addEventListener("click", () => {
    const today = new Date();
    let nextM = calMonth + 1;
    let nextY = calYear;
    if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    if (nextY > today.getFullYear() || (nextY === today.getFullYear() && nextM > today.getMonth())) {
      return;
    }
    calMonth = nextM;
    calYear = nextY;
    selectedDayKey = null;
    renderTrainingCalendar(filterBySport(personalTours, personalSportSelect?.value || ""));
  });

  calTodayBtn?.addEventListener("click", () => {
    const today = new Date();
    calYear = today.getFullYear();
    calMonth = today.getMonth();
    selectedDayKey = null;
    renderTrainingCalendar(filterBySport(personalTours, personalSportSelect?.value || ""));
  });

  if (navTabStats) {
    navTabStats.addEventListener("click", async () => {
      if (!yearsInitialized) {
        await initYearOptions();
      }
      updateScopeUI();
      updateClubModeUI();
      if (scope === "club") {
        await loadClubData();
      } else {
        await loadPersonalTours(true);
      }
    });
  }

  window.addEventListener("strada:ready", async () => {
    populateMonths();
    updateScopeUI();
    updateClubModeUI();
    updateSortIndicators();
    await initYearOptions();
  });

  window.addEventListener("strada:profile-updated", () => {
    if (!statsPanel.classList.contains("hidden")) {
      if (scope === "club") renderClubStats();
      else renderPersonalDashboard();
    }
  });

  window.addEventListener("strada:logout", () => {
    clubLoadSeq++;
    personalLoadSeq++;
    destroyAllCharts();
    clubYearTours = [];
    clubLoadedYear = null;
    clubWeekWindowTours = [];
    clubLoadedWeekKey = null;
    personalTours = [];
    personalLoaded = false;
    yearsInitialized = false;
    selectedDayKey = null;
    goalsForm?.classList.add("hidden");
    clearMsg(goalsMsg);
    tableBody.textContent = "";
    statsStatus.classList.add("hidden");
    personalStatus?.classList.add("hidden");
  });
})();
