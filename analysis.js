(() => {
  const EARTH_RADIUS_M = 6371000;

  const SPORT_LABELS = {
    ride: "Rennrad",
    gravel: "Gravel",
    mtb: "MTB",
    indoor: "Indoor",
    run: "Laufen",
    other: "Sonstiges"
  };

  const POWER_ZONES = [
    { id: "Z1", name: "Aktive Erholung", min: 0, max: 0.55, color: "#94a3b8" },
    { id: "Z2", name: "Grundlagenausdauer", min: 0.55, max: 0.75, color: "#3b82f6" },
    { id: "Z3", name: "Tempo", min: 0.75, max: 0.90, color: "#10b981" },
    { id: "Z4", name: "Schwelle (FTP)", min: 0.90, max: 1.05, color: "#f59e0b" },
    { id: "Z5", name: "VO2max", min: 1.05, max: 1.20, color: "#f97316" },
    { id: "Z6", name: "Anaerob", min: 1.20, max: 1.50, color: "#ef4444" },
    { id: "Z7", name: "Neuromuskulär", min: 1.50, max: 99, color: "#a855f7" }
  ];

  // Standard % Max-HF (Fallback, wenn kein Ruhepuls eingetragen ist)
  const HR_ZONES_MAX = [
    { id: "Z1", name: "Regeneration", min: 0, max: 0.60, color: "#94a3b8" },
    { id: "Z2", name: "Grundlagen", min: 0.60, max: 0.70, color: "#3b82f6" },
    { id: "Z3", name: "Aerober Bereich", min: 0.70, max: 0.80, color: "#10b981" },
    { id: "Z4", name: "Schwelle", min: 0.80, max: 0.90, color: "#f59e0b" },
    { id: "Z5", name: "Maximum", min: 0.90, max: 99, color: "#ef4444" }
  ];

  // Karvonen % Herzfrequenzreserve (aktiv, sobald ein Ruhepuls im Profil steht)
  const HR_ZONES_HRR = [
    { id: "Z1", name: "Regeneration", min: 0, max: 0.50, color: "#94a3b8" },
    { id: "Z2", name: "Grundlagen", min: 0.50, max: 0.60, color: "#3b82f6" },
    { id: "Z3", name: "Aerober Bereich", min: 0.60, max: 0.70, color: "#10b981" },
    { id: "Z4", name: "Schwelle", min: 0.70, max: 0.85, color: "#f59e0b" },
    { id: "Z5", name: "Maximum", min: 0.85, max: 99, color: "#ef4444" }
  ];

  const analysisCache = new Map();

  let overlayEl = null;
  let activeTour = null;
  let activeData = null;
  let tempRefOverride = null;
  let analysisMap = null;
  let routePolyline = null;
  let splitPolyline = null;
  let cursorMarker = null;
  let analysisCharts = [];
  let splitStepKm = 1;
  let selectedSplitIndex = -1;
  let pushedHistory = false;
  let openSeq = 0;

  // ==========================================================================
  // PERSÖNLICHE REFERENZWERTE (FTP, MAX-HF, RUHEPULS – STRENG DATENMINIMIERT)
  // ==========================================================================
  function getRefsForTour(tour) {
    if (tempRefOverride) {
      return tempRefOverride;
    }

    const app = window.StradaApp;
    const isOwner = Boolean(tour && app?.user && tour.user_id === app.user.id);

    // Datenschutz (Art. 5 & Art. 9 DSGVO): Bei fremden Touren werden niemals
    // die privaten Gesundheits-/Leistungsdaten anderer Mitglieder ausgelesen,
    // sondern neutrale Standardwerte verwendet (temporär über ✎ anpassbar).
    if (!isOwner) {
      return { ftpW: 250, maxHr: 185, restingHr: null, isOwner: false };
    }

    const ownProfile = app?.profile || {};
    const pFtp = Number(ownProfile.ftp_w || 0);
    const pMaxHr = Number(ownProfile.max_hr_bpm || 0);
    const pRestHr = Number(ownProfile.resting_hr_bpm || 0);

    const localFtp = Number(localStorage.getItem("stradalab_ftp_w") || 0);
    const localMaxHr = Number(localStorage.getItem("stradalab_max_hr") || 0);
    const localRestHr = Number(localStorage.getItem("stradalab_rest_hr") || 0);

    const ftpW =
      pFtp >= 50 && pFtp <= 600
        ? Math.round(pFtp)
        : localFtp >= 50 && localFtp <= 600
          ? Math.round(localFtp)
          : 250;

    const maxHr =
      pMaxHr >= 120 && pMaxHr <= 230
        ? Math.round(pMaxHr)
        : localMaxHr >= 120 && localMaxHr <= 230
          ? Math.round(localMaxHr)
          : 185;

    let restingHr = null;
    if (pRestHr >= 30 && pRestHr <= 110 && pRestHr < maxHr - 15) {
      restingHr = Math.round(pRestHr);
    } else if (localRestHr >= 30 && localRestHr <= 110 && localRestHr < maxHr - 15) {
      restingHr = Math.round(localRestHr);
    }

    return { ftpW, maxHr, restingHr, isOwner: true };
  }

  async function saveOwnRefsToProfile(ftpW, maxHr, restingHr) {
    const app = window.StradaApp;
    if (!app?.sb || !app.user) {
      throw new Error("Nicht angemeldet.");
    }

    const { data, error } = await app.sb
      .from("profiles")
      .update({
        ftp_w: ftpW,
        max_hr_bpm: maxHr,
        resting_hr_bpm: restingHr
      })
      .eq("id", app.user.id)
      .select()
      .single();

    if (error) throw error;

    app.profile = data;

    // Lokale Fallbacks aktualisieren bzw. aufräumen
    localStorage.setItem("stradalab_ftp_w", String(ftpW));
    localStorage.setItem("stradalab_max_hr", String(maxHr));
    if (restingHr !== null) {
      localStorage.setItem("stradalab_rest_hr", String(restingHr));
    } else {
      localStorage.removeItem("stradalab_rest_hr");
    }

    window.dispatchEvent(new CustomEvent("strada:profile-updated"));
  }

  // ==========================================================================
  // FORMATIERUNGSHELFER
  // ==========================================================================
  function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function haversineM(lat1, lon1, lat2, lon2) {
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatKm(meters) {
    return `${(Number(meters || 0) / 1000).toFixed(1).replace(".", ",")} km`;
  }

  function formatHm(meters) {
    return `${Math.round(Number(meters || 0)).toLocaleString("de-DE")} m`;
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.round(Number(seconds || 0)));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
    return `${m}:${String(sec).padStart(2, "0")}`;
  }

  function formatDurationCompact(seconds) {
    const s = Math.max(0, Math.round(Number(seconds || 0)));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")} h`;
    return `${m}:${String(sec).padStart(2, "0")} min`;
  }

  function formatSpeed(kmh) {
    if (!Number.isFinite(kmh) || kmh <= 0) return "–";
    return `${kmh.toFixed(1).replace(".", ",")} km/h`;
  }

  function formatPaceFromSecPerKm(secPerKm) {
    if (!Number.isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) return "–";
    const total = Math.round(secPerKm);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${String(s).padStart(2, "0")} /km`;
  }

  function formatPace(distanceM, timeS, avgSpeedKmh) {
    const km = Number(distanceM || 0) / 1000;
    const s = Number(timeS || 0);
    if (km > 0 && s > 0) return formatPaceFromSecPerKm(s / km);
    if (avgSpeedKmh && avgSpeedKmh > 0) return formatPaceFromSecPerKm(3600 / avgSpeedKmh);
    return "–";
  }

  function formatDate(iso) {
    if (!iso) return "";
    return new Date(iso).toLocaleString("de-DE", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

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

  // ==========================================================================
  // GPX-DETAIL-PARSER & SPORTWISSENSCHAFTLICHE BERECHNUNGEN
  // ==========================================================================
  function extractExtensions(ptNode) {
    let power = null;
    let hr = null;
    let cad = null;

    const ext = ptNode.getElementsByTagName("extensions")[0];
    if (!ext) return { power, hr, cad };

    const descendants = ext.getElementsByTagName("*");
    for (let i = 0; i < descendants.length; i++) {
      const el = descendants[i];
      if (el.children.length > 0) continue;
      const name = (el.localName || el.nodeName || "").toLowerCase();
      const val = parseFloat(el.textContent);
      if (!Number.isFinite(val)) continue;

      if (power === null && (name === "power" || name === "watts")) {
        if (val >= 0 && val <= 2500) power = val;
      } else if (hr === null && (name === "hr" || name === "heartrate")) {
        if (val >= 30 && val <= 240) hr = val;
      } else if (cad === null && (name === "cad" || name === "cadence")) {
        if (val >= 0 && val <= 250) cad = val;
      }
    }
    return { power, hr, cad };
  }

  function parseGpxDetailed(xmlText, tour) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlText, "application/xml");
    if (xmlDoc.getElementsByTagName("parsererror").length > 0) {
      return null;
    }

    let ptNodes = Array.from(xmlDoc.getElementsByTagName("trkpt"));
    if (ptNodes.length === 0) {
      ptNodes = Array.from(xmlDoc.getElementsByTagName("rtept"));
    }
    if (ptNodes.length < 2) return null;

    const isRun = tour.sport_type === "run";
    const maxPlausibleSpeedKmh = isRun ? 32 : 105;

    const rawPoints = [];
    let cumDist = 0;
    let firstTimeMs = null;

    for (let i = 0; i < ptNodes.length; i++) {
      const node = ptNodes[i];
      const lat = parseFloat(node.getAttribute("lat"));
      const lon = parseFloat(node.getAttribute("lon"));
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

      const eleNode = node.getElementsByTagName("ele")[0];
      const ele = eleNode ? parseFloat(eleNode.textContent) : NaN;

      const timeNode = node.getElementsByTagName("time")[0];
      const timeMs = timeNode ? Date.parse(timeNode.textContent.trim()) : NaN;
      const validTime = Number.isFinite(timeMs) ? timeMs : null;
      if (firstTimeMs === null && validTime !== null) firstTimeMs = validTime;

      const ext = extractExtensions(node);

      let dt = 0;
      let segDist = 0;
      let rawSpeedKmh = null;

      if (rawPoints.length > 0) {
        const prev = rawPoints[rawPoints.length - 1];
        segDist = haversineM(prev.lat, prev.lon, lat, lon);
        cumDist += segDist;

        if (validTime !== null && prev.timeMs !== null) {
          dt = (validTime - prev.timeMs) / 1000;
          if (dt > 0 && dt <= 60) {
            const kmh = (segDist / dt) * 3.6;
            if (kmh >= 0 && kmh <= maxPlausibleSpeedKmh) {
              rawSpeedKmh = kmh;
            }
          }
        }
      }

      rawPoints.push({
        lat,
        lon,
        ele: Number.isFinite(ele) ? ele : null,
        timeMs: validTime,
        elapsedS: validTime !== null && firstTimeMs !== null ? (validTime - firstTimeMs) / 1000 : 0,
        dt,
        segDist,
        cumDist,
        rawSpeedKmh,
        speedKmh: rawSpeedKmh,
        gradePct: null,
        power: ext.power,
        hr: ext.hr,
        cad: ext.cad
      });
    }

    if (rawPoints.length < 2) return null;

    // 5-Punkt-Glättung für Geschwindigkeit
    let maxSpeedKmh = 0;
    for (let i = 0; i < rawPoints.length; i++) {
      let sum = 0;
      let cnt = 0;
      for (let k = Math.max(0, i - 2); k <= Math.min(rawPoints.length - 1, i + 2); k++) {
        const v = rawPoints[k].rawSpeedKmh;
        if (v !== null) {
          sum += v;
          cnt++;
        }
      }
      if (cnt > 0) {
        const avg = sum / cnt;
        rawPoints[i].speedKmh = Math.round(avg * 10) / 10;
        if (avg > maxSpeedKmh) maxSpeedKmh = avg;
      }
    }

    // Steigung über ~80 m Fenster glätten
    let leftIdx = 0;
    for (let i = 0; i < rawPoints.length; i++) {
      while (leftIdx < i && rawPoints[i].cumDist - rawPoints[leftIdx].cumDist > 100) {
        leftIdx++;
      }
      const distSpan = rawPoints[i].cumDist - rawPoints[leftIdx].cumDist;
      if (distSpan >= 40 && rawPoints[i].ele !== null && rawPoints[leftIdx].ele !== null) {
        const grade = ((rawPoints[i].ele - rawPoints[leftIdx].ele) / distSpan) * 100;
        if (Math.abs(grade) <= 35) {
          rawPoints[i].gradePct = Math.round(grade * 10) / 10;
        }
      }
    }

    let hasEle = false;
    let hasSpeed = false;
    let hasPower = false;
    let hasHr = false;
    let hasCad = false;

    let maxPowerW = 0;
    let maxHrBpm = 0;
    let maxCadRpm = 0;
    let workJoules = 0;
    let minEle = Infinity;
    let maxEle = -Infinity;

    const power1s = [];
    const MAX_SECONDS = 86400;

    for (let i = 0; i < rawPoints.length; i++) {
      const p = rawPoints[i];
      if (p.ele !== null) {
        hasEle = true;
        if (p.ele < minEle) minEle = p.ele;
        if (p.ele > maxEle) maxEle = p.ele;
      }
      if (p.speedKmh !== null && p.speedKmh > 0.5) hasSpeed = true;
      if (p.power !== null) {
        hasPower = true;
        if (p.power > maxPowerW) maxPowerW = p.power;
      }
      if (p.hr !== null) {
        hasHr = true;
        if (p.hr > maxHrBpm) maxHrBpm = p.hr;
      }
      if (p.cad !== null && p.cad > 0) {
        hasCad = true;
        if (p.cad > maxCadRpm) maxCadRpm = p.cad;
      }

      if (i > 0 && p.power !== null && p.dt > 0) {
        if (p.dt <= 15) {
          workJoules += p.power * p.dt;
          const steps = Math.max(1, Math.round(p.dt));
          for (let s = 0; s < steps && power1s.length < MAX_SECONDS; s++) {
            power1s.push(p.power);
          }
        } else {
          const pauseZeros = Math.min(Math.round(p.dt), 1200);
          for (let s = 0; s < pauseZeros && power1s.length < MAX_SECONDS; s++) {
            power1s.push(0);
          }
        }
      }
    }

    const normalizedPowerW = computeNormalizedPower(power1s);
    const powerBests = hasPower ? computePowerCurve(power1s) : [];
    const paceBests = computeDistanceBests(rawPoints, isRun);

    const hasRealGps =
      cumDist > 20 ||
      (Array.isArray(tour.track_preview) && tour.track_preview.length >= 2);

    return {
      points: rawPoints,
      hasRealGps,
      hasEle,
      hasSpeed,
      hasPower,
      hasHr,
      hasCad: hasCad && !isRun,
      totalDistM: cumDist,
      minEle: Number.isFinite(minEle) ? Math.round(minEle) : null,
      maxEle: Number.isFinite(maxEle) ? Math.round(maxEle) : null,
      maxSpeedKmh: maxSpeedKmh > 0 ? Math.round(maxSpeedKmh * 10) / 10 : null,
      maxPowerW: maxPowerW > 0 ? Math.round(maxPowerW) : null,
      maxHrBpm: maxHrBpm > 0 ? Math.round(maxHrBpm) : null,
      maxCadRpm: maxCadRpm > 0 ? Math.round(maxCadRpm) : null,
      workKj: workJoules > 0 ? Math.round(workJoules / 1000) : null,
      normalizedPowerW,
      powerBests,
      paceBests
    };
  }

  function computeNormalizedPower(power1s) {
    if (!power1s || power1s.length < 30) return null;
    let rollingSum = 0;
    let sumPow4 = 0;
    let count = 0;

    for (let i = 0; i < power1s.length; i++) {
      rollingSum += power1s[i];
      if (i >= 30) rollingSum -= power1s[i - 30];
      if (i >= 29) {
        const avg30 = rollingSum / 30;
        if (avg30 > 0) {
          sumPow4 += avg30 * avg30 * avg30 * avg30;
          count++;
        }
      }
    }
    if (count < 10) return null;
    return Math.round(Math.pow(sumPow4 / count, 0.25));
  }

  // Herzfrequenz-Belastung (Banister-TRIMP skaliert auf hrTSS) als Fallback ohne Powermeter
  function computeHrTss(points, restingHr, maxHr) {
    const rest = Number.isFinite(restingHr) ? restingHr : 55;
    const reserve = maxHr - rest;
    if (reserve < 30) return null;

    let trimp = 0;
    let validSec = 0;
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      if (p.hr === null || p.hr <= rest) continue;
      const dt = p.dt > 0 && p.dt <= 15 ? p.dt : 1;
      const hrr = Math.min(1.05, Math.max(0, (p.hr - rest) / reserve));
      trimp += (dt / 60) * hrr * 0.64 * Math.exp(1.92 * hrr);
      validSec += dt;
    }

    if (validSec < 60) return null;
    return Math.round((trimp / 167) * 100);
  }

  function computePowerCurve(power1s) {
    if (!power1s || power1s.length < 5) return [];
    const n = power1s.length;
    const prefix = new Float64Array(n + 1);
    for (let i = 0; i < n; i++) {
      prefix[i + 1] = prefix[i] + power1s[i];
    }

    const windows = [
      { sec: 5, label: "5 Sek." },
      { sec: 30, label: "30 Sek." },
      { sec: 60, label: "1 Min." },
      { sec: 300, label: "5 Min." },
      { sec: 1200, label: "20 Min." },
      { sec: 3600, label: "60 Min." }
    ];

    const results = [];
    for (const w of windows) {
      if (n < w.sec) continue;
      let bestSum = 0;
      for (let i = w.sec; i <= n; i++) {
        const s = prefix[i] - prefix[i - w.sec];
        if (s > bestSum) bestSum = s;
      }
      const bestW = Math.round(bestSum / w.sec);
      if (bestW > 0) {
        results.push({ sec: w.sec, label: w.label, watts: bestW });
      }
    }
    return results;
  }

  function computeDistanceBests(points, isRun) {
    if (!points || points.length < 2) return [];
    const totalDist = points[points.length - 1].cumDist;
    const targets = isRun
      ? [
          { distM: 1000, label: "Schnellster 1 km" },
          { distM: 5000, label: "Schnellste 5 km" },
          { distM: 10000, label: "Schnellste 10 km" }
        ]
      : [
          { distM: 1000, label: "Schnellster 1 km" },
          { distM: 5000, label: "Schnellste 5 km" },
          { distM: 20000, label: "Schnellste 20 km" }
        ];

    const results = [];
    for (const t of targets) {
      if (totalDist < t.distM) continue;
      let left = 0;
      let bestSec = Infinity;

      for (let right = 1; right < points.length; right++) {
        if (points[right].timeMs === null) continue;
        while (
          left < right - 1 &&
          points[right].cumDist - points[left + 1].cumDist >= t.distM
        ) {
          left++;
        }
        const spanM = points[right].cumDist - points[left].cumDist;
        if (spanM >= t.distM && points[left].timeMs !== null) {
          const spanS = (points[right].timeMs - points[left].timeMs) / 1000;
          if (spanS > 5) {
            const scaledSec = spanS * (t.distM / spanM);
            const kmh = (t.distM / 1000) / (scaledSec / 3600);
            const cap = isRun ? 30 : 85;
            if (kmh <= cap && scaledSec < bestSec) {
              bestSec = scaledSec;
            }
          }
        }
      }

      if (Number.isFinite(bestSec)) {
        const kmh = (t.distM / 1000) / (bestSec / 3600);
        results.push({
          label: t.label,
          seconds: Math.round(bestSec),
          kmh,
          secPerKm: bestSec / (t.distM / 1000)
        });
      }
    }
    return results;
  }

  function computeZoneDistribution(points, field, zoneDefs, ratioFn) {
    const totals = zoneDefs.map((z) => ({ ...z, seconds: 0 }));
    let totalValidSec = 0;

    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      const val = p[field];
      if (val === null || val <= 0) continue;
      const dt = p.dt > 0 && p.dt <= 15 ? p.dt : 1;
      const ratio = Math.max(0, ratioFn(val));
      for (let z = 0; z < totals.length; z++) {
        if (ratio >= totals[z].min && ratio < totals[z].max) {
          totals[z].seconds += dt;
          totalValidSec += dt;
          break;
        }
      }
    }

    return {
      totalValidSec,
      zones: totals.map((z) => ({
        ...z,
        pct: totalValidSec > 0 ? Math.round((z.seconds / totalValidSec) * 100) : 0
      }))
    };
  }

  function computeSplits(points, stepKm) {
    if (!points || points.length < 2) return [];
    const stepM = stepKm * 1000;
    const splits = [];

    let curIndex = 1;
    let startIdx = 0;
    let bucketDist = 0;
    let bucketTime = 0;
    let bucketAsc = 0;
    let bucketDesc = 0;
    let pSum = 0;
    let pCnt = 0;
    let hrSum = 0;
    let hrCnt = 0;

    function flushSplit(endIdx) {
      if (bucketDist < 120) return;
      const speedKmh = bucketTime > 0 ? (bucketDist / 1000) / (bucketTime / 3600) : null;
      const secPerKm = bucketDist > 0 && bucketTime > 0 ? bucketTime / (bucketDist / 1000) : null;
      splits.push({
        index: curIndex,
        label:
          stepKm === 1
            ? `km ${curIndex}`
            : `${(curIndex - 1) * stepKm}–${Math.min(
                curIndex * stepKm,
                Math.round((points[endIdx].cumDist / 1000) * 10) / 10
              )} km`,
        distM: bucketDist,
        timeS: bucketTime,
        speedKmh,
        secPerKm,
        ascentM: Math.round(bucketAsc),
        descentM: Math.round(bucketDesc),
        avgPowerW: pCnt > 0 ? Math.round(pSum / pCnt) : null,
        avgHrBpm: hrCnt > 0 ? Math.round(hrSum / hrCnt) : null,
        startIdx,
        endIdx
      });
    }

    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const p = points[i];

      bucketDist += p.segDist;
      if (p.dt > 0 && p.dt <= 60) {
        const v = p.segDist / p.dt;
        if (v >= 0.8 || (p.power !== null && p.power > 5)) {
          bucketTime += p.dt;
        }
      }
      if (prev.ele !== null && p.ele !== null) {
        const dEle = p.ele - prev.ele;
        if (dEle > 0.5) bucketAsc += dEle;
        else if (dEle < -0.5) bucketDesc += -dEle;
      }
      if (p.power !== null) {
        pSum += p.power;
        pCnt++;
      }
      if (p.hr !== null) {
        hrSum += p.hr;
        hrCnt++;
      }

      if (p.cumDist >= curIndex * stepM) {
        flushSplit(i);
        curIndex++;
        startIdx = i;
        bucketDist = 0;
        bucketTime = 0;
        bucketAsc = 0;
        bucketDesc = 0;
        pSum = 0;
        pCnt = 0;
        hrSum = 0;
        hrCnt = 0;
      }
    }

    flushSplit(points.length - 1);
    return splits;
  }

  function downsampleIndices(length, maxPoints) {
    if (length <= maxPoints) {
      return Array.from({ length }, (_, i) => i);
    }
    const res = [];
    const step = (length - 1) / (maxPoints - 1);
    for (let i = 0; i < maxPoints; i++) {
      res.push(Math.round(i * step));
    }
    return res;
  }

  // ==========================================================================
  // OVERLAY-UI AUFBAUEN (STRAVA OVERLAY-SHEET ÜBER DER KARTE)
  // ==========================================================================
  function destroyVisuals() {
    analysisCharts.forEach((c) => {
      try {
        c.destroy();
      } catch (_e) {
        // ignorieren
      }
    });
    analysisCharts = [];

    if (analysisMap) {
      try {
        analysisMap.remove();
      } catch (_e) {
        // ignorieren
      }
      analysisMap = null;
      routePolyline = null;
      splitPolyline = null;
      cursorMarker = null;
    }
  }

  function ensureOverlayDom() {
    if (overlayEl) return overlayEl;

    overlayEl = document.createElement("div");
    overlayEl.id = "tour-analysis-view";
    overlayEl.className = "analysis-overlay hidden";
    overlayEl.setAttribute("role", "dialog");
    overlayEl.setAttribute("aria-modal", "true");
    document.body.appendChild(overlayEl);

    return overlayEl;
  }

  function closeAnalysis(fromUserAction = true) {
    if (!overlayEl || overlayEl.classList.contains("hidden")) return;

    openSeq++;
    destroyVisuals();
    overlayEl.classList.add("hidden");
    overlayEl.textContent = "";
    document.body.classList.remove("analysis-open");
    activeTour = null;
    activeData = null;
    tempRefOverride = null;
    selectedSplitIndex = -1;

    if (fromUserAction && pushedHistory) {
      pushedHistory = false;
      window.history.back();
    } else {
      pushedHistory = false;
    }
  }

  window.addEventListener("popstate", () => {
    if (overlayEl && !overlayEl.classList.contains("hidden")) {
      pushedHistory = false;
      closeAnalysis(false);
    }
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && overlayEl && !overlayEl.classList.contains("hidden")) {
      closeAnalysis(true);
    }
  });

  window.addEventListener("strada:logout", () => {
    analysisCache.clear();
    closeAnalysis(false);
  });

  // ==========================================================================
  // HAUPTFUNKTION: ANALYSE ÖFFNEN
  // ==========================================================================
  async function openAnalysis(tour) {
    if (!tour) return;
    const mySeq = ++openSeq;

    destroyVisuals();
    activeTour = tour;
    activeData = null;
    tempRefOverride = null;
    selectedSplitIndex = -1;
    splitStepKm = tour.sport_type === "run" || Number(tour.distance_m || 0) <= 25000 ? 1 : 5;

    const container = ensureOverlayDom();
    container.textContent = "";
    container.classList.remove("hidden");
    container.scrollTop = 0;
    document.body.classList.add("analysis-open");

    if (!pushedHistory) {
      try {
        window.history.pushState({ stradaAnalysis: tour.id }, "");
        pushedHistory = true;
      } catch (_e) {
        pushedHistory = false;
      }
    }

    const hasPreviewTrack =
      Array.isArray(tour.track_preview) && tour.track_preview.length >= 2;

    const topbar = document.createElement("header");
    topbar.className = "analysis-topbar";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "analysis-back-btn";
    backBtn.textContent = "← Zurück";
    backBtn.addEventListener("click", () => closeAnalysis(true));

    const topTitle = document.createElement("div");
    topTitle.className = "analysis-top-title";
    topTitle.textContent = tour.title || "Tour-Analyse";

    const mapJumpBtn = document.createElement("button");
    mapJumpBtn.type = "button";
    mapJumpBtn.className = "btn btn-ghost btn-sm analysis-map-jump";
    mapJumpBtn.textContent = "Karte ↑";
    if (!hasPreviewTrack) mapJumpBtn.classList.add("hidden");
    mapJumpBtn.addEventListener("click", () => {
      container.scrollTo({ top: 0, behavior: "smooth" });
    });

    topbar.appendChild(backBtn);
    topbar.appendChild(topTitle);
    topbar.appendChild(mapJumpBtn);

    const helpBtn = document.createElement("a");
    helpBtn.href = "StradaLab_Analyse_Handbuch.pdf";
    helpBtn.target = "_blank";
    helpBtn.rel = "noopener";
    helpBtn.className = "help-icon-btn";
    helpBtn.textContent = "?";
    helpBtn.title = "Handbuch zur Analyse";
    helpBtn.setAttribute("data-tooltip", "Handbuch zur Analyse");
    helpBtn.setAttribute("aria-label", "Handbuch zur Analyse (PDF öffnen)");
    topbar.appendChild(helpBtn);

    container.appendChild(topbar);

    let mapHero = null;
    let mapCanvasEl = null;
    let mapSplitBanner = null;
    let mapResetBtn = null;

    if (hasPreviewTrack) {
      mapHero = document.createElement("div");
      mapHero.className = "analysis-map-hero";

      mapCanvasEl = document.createElement("div");
      mapCanvasEl.className = "analysis-map-canvas";
      mapHero.appendChild(mapCanvasEl);

      mapSplitBanner = document.createElement("div");
      mapSplitBanner.className = "analysis-map-banner hidden";

      mapResetBtn = document.createElement("button");
      mapResetBtn.type = "button";
      mapResetBtn.className = "analysis-map-reset hidden";
      mapResetBtn.textContent = "Gesamte Route";
      mapResetBtn.addEventListener("click", () => clearSplitHighlight());

      mapHero.appendChild(mapSplitBanner);
      mapHero.appendChild(mapResetBtn);
      container.appendChild(mapHero);
    }

    const sheet = document.createElement("div");
    sheet.className = hasPreviewTrack
      ? "analysis-sheet analysis-sheet-over-map"
      : "analysis-sheet analysis-sheet-no-map";

    if (hasPreviewTrack) {
      const handleWrap = document.createElement("div");
      handleWrap.className = "analysis-sheet-handle-wrap";
      const handle = document.createElement("div");
      handle.className = "analysis-sheet-handle";
      handleWrap.appendChild(handle);
      sheet.appendChild(handleWrap);
    }

    const sheetInner = document.createElement("div");
    sheetInner.className = "analysis-sheet-inner";

    const authorName = tour.author?.display_name || getMember(tour.user_id).display_name;
    const authorColor = tour.author?.avatar_color || getMember(tour.user_id).avatar_color;

    const heroMeta = document.createElement("div");
    heroMeta.className = "analysis-hero-meta";

    const av = document.createElement("span");
    av.className = "avatar";
    av.textContent = getInitials(authorName);
    av.style.backgroundColor = authorColor;

    const metaText = document.createElement("div");
    const authorLine = document.createElement("div");
    authorLine.className = "tour-author-name";
    authorLine.textContent = authorName;

    const subLine = document.createElement("div");
    subLine.className = "tour-meta";
    const metaParts = [
      formatDate(tour.started_at),
      SPORT_LABELS[tour.sport_type] || tour.sport_type
    ];
    if (tour.device_name) metaParts.push(tour.device_name);
    subLine.textContent = metaParts.join(" · ");

    metaText.appendChild(authorLine);
    metaText.appendChild(subLine);
    heroMeta.appendChild(av);
    heroMeta.appendChild(metaText);
    sheetInner.appendChild(heroMeta);

    const h1 = document.createElement("h1");
    h1.className = "analysis-title";
    h1.textContent = tour.title || "Tour";
    sheetInner.appendChild(h1);

    if (tour.description && tour.description.trim()) {
      const descP = document.createElement("p");
      descP.className = "tour-desc";
      descP.textContent = tour.description;
      sheetInner.appendChild(descP);
    }

    if (tour.weather && window.StradaWeather) {
      const wEl = window.StradaWeather.createWeatherElement(tour.weather);
      if (wEl) sheetInner.appendChild(wEl);
    }

    const navStrip = document.createElement("nav");
    navStrip.className = "analysis-section-nav";
    navStrip.setAttribute("aria-label", "Analyse-Abschnitte");
    sheetInner.appendChild(navStrip);

    const bodySlot = document.createElement("div");
    bodySlot.className = "analysis-body-slot";

    const loadingBox = document.createElement("div");
    loadingBox.className = "analysis-loading";
    loadingBox.textContent = "Lade GPX-Telemetrie und berechne Auswertung…";
    bodySlot.appendChild(loadingBox);

    sheetInner.appendChild(bodySlot);
    sheet.appendChild(sheetInner);
    container.appendChild(sheet);

    if (hasPreviewTrack && mapCanvasEl) {
      initAnalysisMap(mapCanvasEl, tour.track_preview);
    }

    function clearSplitHighlight() {
      selectedSplitIndex = -1;
      if (splitPolyline && analysisMap) {
        analysisMap.removeLayer(splitPolyline);
        splitPolyline = null;
      }
      if (mapSplitBanner) mapSplitBanner.classList.add("hidden");
      if (mapResetBtn) mapResetBtn.classList.add("hidden");
      if (routePolyline && analysisMap) {
        analysisMap.fitBounds(routePolyline.getBounds(), { padding: [26, 26] });
      }
      sheetInner.querySelectorAll(".split-row-active").forEach((r) => {
        r.classList.remove("split-row-active");
      });
    }

    let detailed = analysisCache.get(tour.id) || null;
    let loadError = null;

    if (!detailed && tour.gpx_path && window.StradaApp?.sb) {
      try {
        const { data, error } = await window.StradaApp.sb.storage
          .from("gpx-files")
          .createSignedUrl(tour.gpx_path, 90);

        if (mySeq !== openSeq) return;
        if (error || !data?.signedUrl) {
          throw new Error(error?.message || "GPX-Link konnte nicht erstellt werden.");
        }

        const res = await fetch(data.signedUrl);
        if (mySeq !== openSeq) return;
        if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status})`);

        const xmlText = await res.text();
        if (mySeq !== openSeq) return;

        detailed = parseGpxDetailed(xmlText, tour);
        if (detailed) {
          analysisCache.set(tour.id, detailed);
        }
      } catch (err) {
        loadError = err.message || "GPX-Datei konnte nicht geladen werden.";
      }
    }

    if (mySeq !== openSeq) return;
    activeData = detailed;

    if (detailed?.hasRealGps && analysisMap && detailed.points.length >= 2) {
      const fullCoords = detailed.points.map((p) => [p.lat, p.lon]);
      if (routePolyline) {
        routePolyline.setLatLngs(fullCoords);
      }
    }

    renderAnalysisSections({
      container,
      navStrip,
      bodySlot,
      tour,
      detailed,
      loadError,
      mapSplitBanner,
      mapResetBtn,
      clearSplitHighlight
    });
  }

  function initAnalysisMap(mapEl, coords) {
    analysisMap = L.map(mapEl, {
      scrollWheelZoom: false,
      attributionControl: true
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap-Mitwirkende</a>'
    }).addTo(analysisMap);

    routePolyline = L.polyline(coords, {
      color: "#fc4c02",
      weight: 4,
      opacity: 0.92
    }).addTo(analysisMap);

    L.circleMarker(coords[0], {
      radius: 6,
      color: "#ffffff",
      weight: 2,
      fillColor: "#16a34a",
      fillOpacity: 1
    }).addTo(analysisMap);

    L.circleMarker(coords[coords.length - 1], {
      radius: 6,
      color: "#ffffff",
      weight: 2,
      fillColor: "#111827",
      fillOpacity: 1
    }).addTo(analysisMap);

    requestAnimationFrame(() => {
      if (!analysisMap || !routePolyline) return;
      analysisMap.invalidateSize();
      analysisMap.fitBounds(routePolyline.getBounds(), { padding: [26, 26] });
    });
  }

  function updateMapCursor(lat, lon) {
    if (!analysisMap || !Number.isFinite(lat) || !Number.isFinite(lon)) return;
    if (!cursorMarker) {
      cursorMarker = L.circleMarker([lat, lon], {
        radius: 7,
        color: "#ffffff",
        weight: 2.5,
        fillColor: "#0284c7",
        fillOpacity: 1
      }).addTo(analysisMap);
    } else {
      cursorMarker.setLatLng([lat, lon]);
    }
  }

  // ==========================================================================
  // INHALTS-SEKTIONEN IM OVERLAY-SHEET RENDERN
  // ==========================================================================
  function createKpiTile(label, value, sub = "") {
    const tile = document.createElement("div");
    tile.className = "analysis-kpi";

    const lbl = document.createElement("span");
    lbl.className = "stat-label";
    lbl.textContent = label;

    const val = document.createElement("span");
    val.className = "analysis-kpi-val";
    val.textContent = value;

    tile.appendChild(lbl);
    tile.appendChild(val);

    if (sub) {
      const subEl = document.createElement("span");
      subEl.className = "analysis-kpi-sub";
      subEl.textContent = sub;
      tile.appendChild(subEl);
    }

    return tile;
  }

  function renderAnalysisSections({
    container,
    navStrip,
    bodySlot,
    tour,
    detailed,
    loadError,
    mapSplitBanner,
    mapResetBtn,
    clearSplitHighlight
  }) {
    analysisCharts.forEach((c) => {
      try {
        c.destroy();
      } catch (_e) {
        // ignorieren
      }
    });
    analysisCharts = [];

    bodySlot.textContent = "";
    navStrip.textContent = "";

    const isRun = tour.sport_type === "run";
    const { ftpW, maxHr, restingHr, isOwner } = getRefsForTour(tour);
    const sections = [];

    function addNavPill(id, label) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "analysis-nav-pill";
      btn.textContent = label;
      btn.addEventListener("click", () => {
        const target = bodySlot.querySelector(`#${id}`);
        if (!target) return;
        const targetTop =
          target.getBoundingClientRect().top -
          container.getBoundingClientRect().top +
          container.scrollTop -
          108;
        container.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
      });
      navStrip.appendChild(btn);
      sections.push({ id, btn });
    }

    if (loadError) {
      const note = document.createElement("p");
      note.className = "msg msg-error";
      note.style.marginBottom = "12px";
      note.textContent = `Detail-GPX nicht verfügbar (${loadError}). Es werden die gespeicherten Grunddaten angezeigt.`;
      bodySlot.appendChild(note);
    }

    // ------------------------------------------------------------------------
    // SEKTION 1: ÜBERSICHT & ERWEITERTE KENNZAHLEN
    // ------------------------------------------------------------------------
    const secOverview = document.createElement("section");
    secOverview.id = "analysis-sec-overview";
    secOverview.className = "analysis-section";

    const overviewTitle = document.createElement("h2");
    overviewTitle.className = "analysis-section-title";
    overviewTitle.textContent = "Kennzahlen";
    secOverview.appendChild(overviewTitle);

    const kpiGrid = document.createElement("div");
    kpiGrid.className = "analysis-kpi-grid";

    const movingS = Number(tour.moving_time_s || 0);
    const elapsedS = Math.max(movingS, Number(tour.elapsed_time_s || movingS));
    const pauseS = Math.max(0, elapsedS - movingS);

    kpiGrid.appendChild(createKpiTile("Distanz", formatKm(tour.distance_m)));
    kpiGrid.appendChild(
      createKpiTile(
        "Höhenmeter",
        formatHm(tour.elevation_gain_m),
        detailed?.minEle !== null && detailed?.maxEle !== null
          ? `${detailed.minEle} – ${detailed.maxEle} m`
          : ""
      )
    );
    kpiGrid.appendChild(
      createKpiTile(
        "Bewegungszeit",
        formatDurationCompact(movingS),
        pauseS >= 30
          ? `Pause ${formatDurationCompact(pauseS)}`
          : `Gesamt ${formatDurationCompact(elapsedS)}`
      )
    );

    if (isRun) {
      kpiGrid.appendChild(
        createKpiTile("Ø Pace", formatPace(tour.distance_m, movingS, tour.avg_speed_kmh))
      );
    } else {
      kpiGrid.appendChild(
        createKpiTile(
          "Ø Tempo",
          formatSpeed(Number(tour.avg_speed_kmh)),
          detailed?.maxSpeedKmh ? `Max. ${formatSpeed(detailed.maxSpeedKmh)}` : ""
        )
      );
    }

    if (tour.avg_power_w || detailed?.normalizedPowerW) {
      const avgW = tour.avg_power_w ? `${tour.avg_power_w} W` : "–";
      const subW = detailed?.maxPowerW ? `Max. ${detailed.maxPowerW} W` : "";
      kpiGrid.appendChild(createKpiTile("Ø Leistung", avgW, subW));
    }

    if (detailed?.normalizedPowerW) {
      const ifVal = detailed.normalizedPowerW / ftpW;
      const tssVal =
        movingS > 0
          ? Math.round(((movingS * detailed.normalizedPowerW * ifVal) / (ftpW * 3600)) * 100)
          : null;
      kpiGrid.appendChild(
        createKpiTile(
          "Normalized Power",
          `${detailed.normalizedPowerW} W`,
          `IF ${ifVal.toFixed(2).replace(".", ",")}`
        )
      );
      if (tssVal !== null) {
        kpiGrid.appendChild(
          createKpiTile("Belastung (TSS)", String(tssVal), `Basis ${ftpW} W FTP`)
        );
      }
    } else if (detailed?.hasHr) {
      const hrTss = computeHrTss(detailed.points, restingHr, maxHr);
      if (hrTss !== null) {
        kpiGrid.appendChild(
          createKpiTile(
            "Belastung (hrTSS)",
            String(hrTss),
            restingHr ? `HF-Reserve ${restingHr}–${maxHr}` : `Basis ${maxHr} bpm Max-HF`
          )
        );
      }
    }

    if (detailed?.workKj) {
      kpiGrid.appendChild(
        createKpiTile("Arbeit", `${detailed.workKj.toLocaleString("de-DE")} kJ`)
      );
    }

    if (tour.avg_hr_bpm || detailed?.maxHrBpm) {
      kpiGrid.appendChild(
        createKpiTile(
          "Ø Puls",
          tour.avg_hr_bpm ? `${tour.avg_hr_bpm} bpm` : "–",
          detailed?.maxHrBpm ? `Max. ${detailed.maxHrBpm} bpm` : ""
        )
      );
    }

    if (!isRun && (tour.avg_cadence_rpm || detailed?.maxCadRpm)) {
      kpiGrid.appendChild(
        createKpiTile(
          "Ø Trittfrequenz",
          tour.avg_cadence_rpm ? `${tour.avg_cadence_rpm} rpm` : "–",
          detailed?.maxCadRpm ? `Max. ${detailed.maxCadRpm} rpm` : ""
        )
      );
    }

    secOverview.appendChild(kpiGrid);
    bodySlot.appendChild(secOverview);
    addNavPill("analysis-sec-overview", "Übersicht");

    if (!detailed || detailed.points.length < 2) {
      return;
    }

    // ------------------------------------------------------------------------
    // SEKTION 2: SYNCHRONISIERTE TELEMETRIE-KURVEN
    // ------------------------------------------------------------------------
    const chartDefs = [];
    if (detailed.hasEle) {
      chartDefs.push({
        key: "ele",
        title: "Höhe (m)",
        color: "#64748b",
        fill: "rgba(100, 116, 139, 0.16)",
        getValue: (p) => p.ele,
        formatTick: (v) => `${Math.round(v)} m`
      });
    }
    if (detailed.hasSpeed) {
      if (isRun) {
        chartDefs.push({
          key: "pace",
          title: "Pace (min/km)",
          color: "#0284c7",
          fill: "rgba(2, 132, 199, 0.12)",
          reverseY: true,
          getValue: (p) => (p.speedKmh && p.speedKmh >= 3 ? Math.min(15, 60 / p.speedKmh) : null),
          formatTick: (v) => formatPaceFromSecPerKm(v * 60).replace(" /km", "")
        });
      } else {
        chartDefs.push({
          key: "speed",
          title: "Geschwindigkeit (km/h)",
          color: "#0284c7",
          fill: "rgba(2, 132, 199, 0.12)",
          getValue: (p) => p.speedKmh,
          formatTick: (v) => `${Math.round(v)}`
        });
      }
    }
    if (detailed.hasPower) {
      chartDefs.push({
        key: "power",
        title: "Leistung (Watt)",
        color: "#7c3aed",
        fill: "rgba(124, 58, 237, 0.12)",
        getValue: (p) => p.power,
        formatTick: (v) => `${Math.round(v)} W`
      });
    }
    if (detailed.hasHr) {
      chartDefs.push({
        key: "hr",
        title: "Herzfrequenz (bpm)",
        color: "#dc2626",
        fill: "rgba(220, 38, 38, 0.11)",
        getValue: (p) => p.hr,
        formatTick: (v) => `${Math.round(v)}`
      });
    }
    if (detailed.hasCad) {
      chartDefs.push({
        key: "cad",
        title: "Trittfrequenz (rpm)",
        color: "#059669",
        fill: "rgba(5, 150, 105, 0.10)",
        getValue: (p) => (p.cad !== null && p.cad > 0 ? p.cad : null),
        formatTick: (v) => `${Math.round(v)}`
      });
    }

    if (chartDefs.length > 0 && typeof window.Chart === "function") {
      const secCharts = document.createElement("section");
      secCharts.id = "analysis-sec-charts";
      secCharts.className = "analysis-section";

      const chHead = document.createElement("div");
      chHead.className = "analysis-section-head";

      const chTitle = document.createElement("h2");
      chTitle.className = "analysis-section-title";
      chTitle.textContent = "Verlauf & Telemetrie";
      chHead.appendChild(chTitle);
      secCharts.appendChild(chHead);

      const liveBar = document.createElement("div");
      liveBar.className = "analysis-live-readout";
      liveBar.textContent =
        "Auf eine Kurve tippen oder fahren, um genaue Messwerte & Kartenposition zu sehen.";
      secCharts.appendChild(liveBar);

      const useDistanceAxis = detailed.totalDistM >= 200;
      const sampleIdx = downsampleIndices(detailed.points.length, 240);
      const sampledPoints = sampleIdx.map((idx) => detailed.points[idx]);
      const xMax = useDistanceAxis
        ? sampledPoints[sampledPoints.length - 1].cumDist / 1000
        : Math.max(1, sampledPoints[sampledPoints.length - 1].elapsedS / 60);

      function showLivePoint(samplePos) {
        const pt = sampledPoints[samplePos];
        if (!pt) return;
        const parts = [];
        if (useDistanceAxis) {
          parts.push(`km ${(pt.cumDist / 1000).toFixed(1).replace(".", ",")}`);
        } else {
          parts.push(formatDuration(pt.elapsedS));
        }
        if (pt.ele !== null) parts.push(`${Math.round(pt.ele)} m`);
        if (pt.gradePct !== null) {
          parts.push(`${pt.gradePct >= 0 ? "+" : ""}${pt.gradePct.toFixed(1).replace(".", ",")} %`);
        }
        if (pt.speedKmh !== null && pt.speedKmh > 0.5) {
          parts.push(
            isRun ? formatPaceFromSecPerKm(3600 / pt.speedKmh) : formatSpeed(pt.speedKmh)
          );
        }
        if (pt.power !== null) parts.push(`${Math.round(pt.power)} W`);
        if (pt.hr !== null) parts.push(`${Math.round(pt.hr)} bpm`);
        if (pt.cad !== null && pt.cad > 0 && !isRun) parts.push(`${Math.round(pt.cad)} rpm`);

        liveBar.textContent = parts.join(" · ");
        if (detailed.hasRealGps) {
          updateMapCursor(pt.lat, pt.lon);
        }
      }

      chartDefs.forEach((def, chartIndex) => {
        const card = document.createElement("div");
        card.className = "analysis-chart-card";

        const lbl = document.createElement("div");
        lbl.className = "analysis-chart-label";
        lbl.textContent = def.title;

        const box = document.createElement("div");
        box.className = "analysis-chart-box";
        const canvas = document.createElement("canvas");
        box.appendChild(canvas);

        card.appendChild(lbl);
        card.appendChild(box);
        secCharts.appendChild(card);

        const series = sampledPoints.map((pt) => {
          const xVal = useDistanceAxis
            ? Math.round((pt.cumDist / 1000) * 100) / 100
            : Math.round((pt.elapsedS / 60) * 10) / 10;
          const yVal = def.getValue(pt);
          return { x: xVal, y: Number.isFinite(yVal) ? yVal : null };
        });

        const isLastChart = chartIndex === chartDefs.length - 1;

        const chart = new window.Chart(canvas, {
          type: "line",
          data: {
            datasets: [
              {
                data: series,
                borderColor: def.color,
                backgroundColor: def.fill,
                borderWidth: 2,
                fill: true,
                pointRadius: 0,
                pointHoverRadius: 4,
                spanGaps: true,
                tension: 0.2
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            animation: false,
            interaction: { mode: "nearest", axis: "x", intersect: false },
            onHover: (_ev, elements) => {
              if (elements && elements.length > 0) showLivePoint(elements[0].index);
            },
            onClick: (_ev, elements) => {
              if (elements && elements.length > 0) showLivePoint(elements[0].index);
            },
            plugins: {
              legend: { display: false },
              tooltip: { enabled: false }
            },
            scales: {
              x: {
                type: "linear",
                min: 0,
                max: xMax,
                display: isLastChart,
                grid: { display: false },
                ticks: {
                  maxTicksLimit: 6,
                  color: "#6b7280",
                  font: { size: 11 },
                  callback: (v) =>
                    useDistanceAxis ? `${Number(v).toFixed(0)} km` : `${Math.round(v)} min`
                }
              },
              y: {
                reverse: Boolean(def.reverseY),
                grid: { color: "#eef2f6" },
                ticks: {
                  maxTicksLimit: 4,
                  color: "#6b7280",
                  font: { size: 11 },
                  callback: def.formatTick
                }
              }
            }
          }
        });

        analysisCharts.push(chart);
      });

      bodySlot.appendChild(secCharts);
      addNavPill("analysis-sec-charts", "Kurven");
    }

    // ------------------------------------------------------------------------
    // SEKTION 3: ABSCHNITTE / SPLITS (1 KM / 5 KM)
    // ------------------------------------------------------------------------
    if (detailed.totalDistM >= 800) {
      const secSplits = document.createElement("section");
      secSplits.id = "analysis-sec-splits";
      secSplits.className = "analysis-section";

      const spHead = document.createElement("div");
      spHead.className = "analysis-section-head";

      const spTitle = document.createElement("h2");
      spTitle.className = "analysis-section-title";
      spTitle.textContent = "Abschnitte (Splits)";

      const stepToggle = document.createElement("div");
      stepToggle.className = "segmented";

      const btn1 = document.createElement("button");
      btn1.type = "button";
      btn1.className = `segmented-btn${splitStepKm === 1 ? " active" : ""}`;
      btn1.textContent = "1 km";

      const btn5 = document.createElement("button");
      btn5.type = "button";
      btn5.className = `segmented-btn${splitStepKm === 5 ? " active" : ""}`;
      btn5.textContent = "5 km";

      stepToggle.appendChild(btn1);
      if (detailed.totalDistM >= 5000) stepToggle.appendChild(btn5);

      spHead.appendChild(spTitle);
      spHead.appendChild(stepToggle);
      secSplits.appendChild(spHead);

      const spHint = document.createElement("p");
      spHint.className = "muted-inline";
      spHint.style.marginBottom = "10px";
      spHint.textContent = detailed.hasRealGps
        ? "Tipp auf eine Zeile hebt den Abschnitt auf der Karte hervor."
        : "Übersicht nach Distanzabschnitten.";
      secSplits.appendChild(spHint);

      const tableWrap = document.createElement("div");
      tableWrap.className = "stats-table-wrap";
      secSplits.appendChild(tableWrap);

      function renderSplitsTable() {
        clearSplitHighlight();
        tableWrap.textContent = "";

        const splits = computeSplits(detailed.points, splitStepKm);
        if (splits.length === 0) {
          const p = document.createElement("p");
          p.className = "muted";
          p.textContent = "Keine Abschnitte berechenbar.";
          tableWrap.appendChild(p);
          return;
        }

        const maxSpeed = Math.max(1, ...splits.map((s) => Number(s.speedKmh || 0)));
        const table = document.createElement("table");
        table.className = "stats-table analysis-splits-table";

        const thead = document.createElement("thead");
        const headRow = document.createElement("tr");
        const cols = [
          { text: "Abschnitt", cls: "" },
          { text: isRun ? "Pace" : "Tempo", cls: "stats-col-num" },
          { text: "Höhe", cls: "stats-col-num" }
        ];
        if (detailed.hasPower) cols.push({ text: "Watt", cls: "stats-col-num" });
        if (detailed.hasHr) cols.push({ text: "Puls", cls: "stats-col-num" });

        cols.forEach((c) => {
          const th = document.createElement("th");
          th.className = c.cls;
          th.textContent = c.text;
          headRow.appendChild(th);
        });
        thead.appendChild(headRow);
        table.appendChild(thead);

        const tbody = document.createElement("tbody");

        splits.forEach((sp, idx) => {
          const tr = document.createElement("tr");
          if (detailed.hasRealGps) tr.className = "split-row-clickable";

          const tdLbl = document.createElement("td");
          const lblDiv = document.createElement("div");
          lblDiv.className = "split-label-text";
          lblDiv.textContent = sp.label;

          const barTrack = document.createElement("div");
          barTrack.className = "stats-bar-track";
          const barFill = document.createElement("div");
          barFill.className = "stats-bar-fill";
          const pct = sp.speedKmh ? Math.max(8, Math.round((sp.speedKmh / maxSpeed) * 100)) : 8;
          barFill.style.width = `${pct}%`;
          barTrack.appendChild(barFill);

          tdLbl.appendChild(lblDiv);
          tdLbl.appendChild(barTrack);
          tr.appendChild(tdLbl);

          const tdSpd = document.createElement("td");
          tdSpd.className = "stats-col-num stats-col-strong";
          tdSpd.textContent = isRun
            ? formatPaceFromSecPerKm(sp.secPerKm)
            : formatSpeed(sp.speedKmh);
          tr.appendChild(tdSpd);

          const tdEle = document.createElement("td");
          tdEle.className = "stats-col-num";
          const net = sp.ascentM - sp.descentM;
          tdEle.textContent = `${net > 0 ? "+" : ""}${net} m`;
          tr.appendChild(tdEle);

          if (detailed.hasPower) {
            const tdP = document.createElement("td");
            tdP.className = "stats-col-num";
            tdP.textContent = sp.avgPowerW ? `${sp.avgPowerW} W` : "–";
            tr.appendChild(tdP);
          }

          if (detailed.hasHr) {
            const tdHr = document.createElement("td");
            tdHr.className = "stats-col-num";
            tdHr.textContent = sp.avgHrBpm ? `${sp.avgHrBpm}` : "–";
            tr.appendChild(tdHr);
          }

          if (detailed.hasRealGps) {
            tr.addEventListener("click", () => {
              if (selectedSplitIndex === idx) {
                clearSplitHighlight();
                return;
              }
              selectedSplitIndex = idx;
              tbody.querySelectorAll(".split-row-active").forEach((r) => {
                r.classList.remove("split-row-active");
              });
              tr.classList.add("split-row-active");

              const segCoords = detailed.points
                .slice(sp.startIdx, sp.endIdx + 1)
                .map((pt) => [pt.lat, pt.lon]);

              if (analysisMap && segCoords.length >= 2) {
                if (splitPolyline) analysisMap.removeLayer(splitPolyline);
                splitPolyline = L.polyline(segCoords, {
                  color: "#0284c7",
                  weight: 6,
                  opacity: 0.96
                }).addTo(analysisMap);

                analysisMap.fitBounds(splitPolyline.getBounds(), { padding: [34, 34] });
                if (mapSplitBanner) {
                  const metricTxt = isRun
                    ? formatPaceFromSecPerKm(sp.secPerKm)
                    : formatSpeed(sp.speedKmh);
                  mapSplitBanner.textContent = `${sp.label} · ${metricTxt}${
                    sp.avgPowerW ? ` · ${sp.avgPowerW} W` : ""
                  }`;
                  mapSplitBanner.classList.remove("hidden");
                }
                if (mapResetBtn) mapResetBtn.classList.remove("hidden");
                container.scrollTo({ top: 0, behavior: "smooth" });
              }
            });
          }

          tbody.appendChild(tr);
        });

        table.appendChild(tbody);
        tableWrap.appendChild(table);
      }

      btn1.addEventListener("click", () => {
        splitStepKm = 1;
        btn1.classList.add("active");
        btn5.classList.remove("active");
        renderSplitsTable();
      });

      btn5.addEventListener("click", () => {
        splitStepKm = 5;
        btn5.classList.add("active");
        btn1.classList.remove("active");
        renderSplitsTable();
      });

      renderSplitsTable();
      bodySlot.appendChild(secSplits);
      addNavPill("analysis-sec-splits", "Abschnitte");
    }

    // ------------------------------------------------------------------------
    // SEKTION 4: LEISTUNGS- & PULSZONEN (INKL. KARVONEN & PROFIL-SYNC)
    // ------------------------------------------------------------------------
    if (detailed.hasPower || detailed.hasHr) {
      const secZones = document.createElement("section");
      secZones.id = "analysis-sec-zones";
      secZones.className = "analysis-section";

      const zHead = document.createElement("div");
      zHead.className = "analysis-section-head";

      const zTitle = document.createElement("h2");
      zTitle.className = "analysis-section-title";
      zTitle.textContent = "Trainingszonen";

      const refBtn = document.createElement("button");
      refBtn.type = "button";
      refBtn.className = "btn btn-ghost btn-sm";
      if (isOwner) {
        refBtn.textContent = restingHr
          ? `Basis: ${ftpW} W · ${restingHr}–${maxHr} bpm ✎`
          : `Basis: ${ftpW} W · ${maxHr} bpm ✎`;
      } else if (tempRefOverride) {
        refBtn.textContent = restingHr
          ? `Ansicht: ${ftpW} W · ${restingHr}–${maxHr} bpm ✎`
          : `Ansicht: ${ftpW} W · ${maxHr} bpm ✎`;
      } else {
        refBtn.textContent = `Standardwerte: ${ftpW} W · ${maxHr} bpm ✎`;
      }

      zHead.appendChild(zTitle);
      zHead.appendChild(refBtn);
      secZones.appendChild(zHead);

      const refEditor = document.createElement("form");
      refEditor.className = "analysis-ref-editor hidden";

      const ftpInput = document.createElement("input");
      ftpInput.type = "number";
      ftpInput.min = "50";
      ftpInput.max = "600";
      ftpInput.inputMode = "numeric";
      ftpInput.value = String(ftpW);

      const hrInput = document.createElement("input");
      hrInput.type = "number";
      hrInput.min = "120";
      hrInput.max = "230";
      hrInput.inputMode = "numeric";
      hrInput.value = String(maxHr);

      const restInput = document.createElement("input");
      restInput.type = "number";
      restInput.min = "30";
      restInput.max = "110";
      restInput.inputMode = "numeric";
      restInput.placeholder = "optional";
      restInput.value = restingHr !== null ? String(restingHr) : "";

      const saveRefBtn = document.createElement("button");
      saveRefBtn.type = "submit";
      saveRefBtn.className = "btn btn-primary btn-sm";
      saveRefBtn.textContent = isOwner ? "Im Profil speichern" : "Für Ansicht anwenden";

      const refMsg = document.createElement("span");
      refMsg.className = "msg msg-error hidden";
      refMsg.style.width = "100%";

      const ftpLabel = document.createElement("label");
      ftpLabel.className = "analysis-ref-field";
      ftpLabel.textContent = "FTP (W)";
      ftpLabel.appendChild(ftpInput);

      const hrLabel = document.createElement("label");
      hrLabel.className = "analysis-ref-field";
      hrLabel.textContent = "Max-HF";
      hrLabel.appendChild(hrInput);

      const restLabel = document.createElement("label");
      restLabel.className = "analysis-ref-field";
      restLabel.textContent = "Ruhepuls";
      restLabel.appendChild(restInput);

      refEditor.appendChild(ftpLabel);
      refEditor.appendChild(hrLabel);
      refEditor.appendChild(restLabel);
      refEditor.appendChild(saveRefBtn);
      refEditor.appendChild(refMsg);
      secZones.appendChild(refEditor);

      refBtn.addEventListener("click", () => {
        refEditor.classList.toggle("hidden");
      });

      refEditor.addEventListener("submit", async (e) => {
        e.preventDefault();
        refMsg.textContent = "";
        refMsg.classList.add("hidden");

        const newFtp = Math.round(Number(ftpInput.value));
        const newMaxHr = Math.round(Number(hrInput.value));
        const rawRest = restInput.value.trim();
        const newRestHr = rawRest ? Math.round(Number(rawRest)) : null;

        if (!Number.isFinite(newFtp) || newFtp < 50 || newFtp > 600) {
          refMsg.textContent = "FTP muss zwischen 50 und 600 W liegen.";
          refMsg.classList.remove("hidden");
          return;
        }
        if (!Number.isFinite(newMaxHr) || newMaxHr < 120 || newMaxHr > 230) {
          refMsg.textContent = "Max-HF muss zwischen 120 und 230 bpm liegen.";
          refMsg.classList.remove("hidden");
          return;
        }
        if (
          newRestHr !== null &&
          (!Number.isFinite(newRestHr) || newRestHr < 30 || newRestHr > 110 || newRestHr >= newMaxHr - 15)
        ) {
          refMsg.textContent = "Ruhepuls muss zwischen 30 und 110 bpm und unter Max-HF liegen.";
          refMsg.classList.remove("hidden");
          return;
        }

        if (isOwner) {
          saveRefBtn.disabled = true;
          saveRefBtn.textContent = "Speichere…";
          try {
            await saveOwnRefsToProfile(newFtp, newMaxHr, newRestHr);
            tempRefOverride = null;
          } catch (err) {
            saveRefBtn.disabled = false;
            saveRefBtn.textContent = "Im Profil speichern";
            refMsg.textContent = `Speichern fehlgeschlagen: ${err.message}`;
            refMsg.classList.remove("hidden");
            return;
          }
        } else {
          tempRefOverride = {
            ftpW: newFtp,
            maxHr: newMaxHr,
            restingHr: newRestHr,
            isOwner: false
          };
        }

        renderAnalysisSections({
          container,
          navStrip,
          bodySlot,
          tour,
          detailed,
          loadError,
          mapSplitBanner,
          mapResetBtn,
          clearSplitHighlight
        });
      });

      const zonesGrid = document.createElement("div");
      zonesGrid.className = "analysis-zones-grid";

      if (detailed.hasPower) {
        const pDist = computeZoneDistribution(
          detailed.points,
          "power",
          POWER_ZONES,
          (w) => w / ftpW
        );
        zonesGrid.appendChild(
          createZoneCard("Leistungszonen (FTP)", pDist.zones, (z) => {
            if (z.min === 0) return `< ${Math.round(z.max * ftpW)} W`;
            if (z.max >= 5) return `> ${Math.round(z.min * ftpW)} W`;
            return `${Math.round(z.min * ftpW)}–${Math.round(z.max * ftpW)} W`;
          })
        );
      }

      if (detailed.hasHr) {
        if (restingHr !== null) {
          const reserve = maxHr - restingHr;
          const hrDist = computeZoneDistribution(
            detailed.points,
            "hr",
            HR_ZONES_HRR,
            (hr) => (hr - restingHr) / reserve
          );
          zonesGrid.appendChild(
            createZoneCard(`Herzfrequenzzonen (Karvonen · RP ${restingHr})`, hrDist.zones, (z) => {
              if (z.min === 0) return `< ${Math.round(restingHr + z.max * reserve)} bpm`;
              if (z.max >= 5) return `> ${Math.round(restingHr + z.min * reserve)} bpm`;
              return `${Math.round(restingHr + z.min * reserve)}–${Math.round(
                restingHr + z.max * reserve
              )} bpm`;
            })
          );
        } else {
          const hrDist = computeZoneDistribution(
            detailed.points,
            "hr",
            HR_ZONES_MAX,
            (hr) => hr / maxHr
          );
          zonesGrid.appendChild(
            createZoneCard("Herzfrequenzzonen (% Max-HF)", hrDist.zones, (z) => {
              if (z.min === 0) return `< ${Math.round(z.max * maxHr)} bpm`;
              if (z.max >= 5) return `> ${Math.round(z.min * maxHr)} bpm`;
              return `${Math.round(z.min * maxHr)}–${Math.round(z.max * maxHr)} bpm`;
            })
          );
        }
      }

      secZones.appendChild(zonesGrid);
      bodySlot.appendChild(secZones);
      addNavPill("analysis-sec-zones", "Zonen");
    }

    // ------------------------------------------------------------------------
    // SEKTION 5: BESTLEISTUNGEN DER TOUR
    // ------------------------------------------------------------------------
    const hasPowerBests = detailed.powerBests && detailed.powerBests.length > 0;
    const hasPaceBests = detailed.paceBests && detailed.paceBests.length > 0;

    if (hasPowerBests || hasPaceBests) {
      const secBests = document.createElement("section");
      secBests.id = "analysis-sec-bests";
      secBests.className = "analysis-section";

      const bTitle = document.createElement("h2");
      bTitle.className = "analysis-section-title";
      bTitle.textContent = "Bestleistungen dieser Tour";
      secBests.appendChild(bTitle);

      if (hasPowerBests) {
        const subH = document.createElement("div");
        subH.className = "analysis-subhead";
        subH.textContent = "Leistungskurve (Ø Bestwerte)";
        secBests.appendChild(subH);

        const bestGrid = document.createElement("div");
        bestGrid.className = "analysis-bests-grid";

        detailed.powerBests.forEach((b) => {
          const pctFtp = Math.round((b.watts / ftpW) * 100);
          bestGrid.appendChild(
            createKpiTile(b.label, `${b.watts} W`, `${pctFtp} % FTP`)
          );
        });
        secBests.appendChild(bestGrid);
      }

      if (hasPaceBests) {
        const subH = document.createElement("div");
        subH.className = "analysis-subhead";
        subH.textContent = isRun ? "Schnellste Distanzen" : "Schnellste Streckenabschnitte";
        secBests.appendChild(subH);

        const paceGrid = document.createElement("div");
        paceGrid.className = "analysis-bests-grid";

        detailed.paceBests.forEach((b) => {
          const sub = isRun ? formatPaceFromSecPerKm(b.secPerKm) : formatSpeed(b.kmh);
          paceGrid.appendChild(createKpiTile(b.label, formatDuration(b.seconds), sub));
        });
        secBests.appendChild(paceGrid);
      }

      bodySlot.appendChild(secBests);
      addNavPill("analysis-sec-bests", "Bestwerte");
    }

    if (sections.length > 0) {
      sections[0].btn.classList.add("active");
    }
  }

  function createZoneCard(title, zones, rangeFormatter) {
    const card = document.createElement("div");
    card.className = "analysis-zone-card";

    const h = document.createElement("div");
    h.className = "analysis-chart-label";
    h.textContent = title;
    card.appendChild(h);

    const list = document.createElement("div");
    list.className = "analysis-zone-list";

    zones.forEach((z) => {
      const row = document.createElement("div");
      row.className = "analysis-zone-row";

      const meta = document.createElement("div");
      meta.className = "analysis-zone-meta";

      const left = document.createElement("span");
      left.className = "analysis-zone-name";
      left.textContent = `${z.id} · ${z.name} (${rangeFormatter(z)})`;

      const right = document.createElement("span");
      right.className = "analysis-zone-val";
      right.textContent = `${formatDuration(z.seconds)} (${z.pct}%)`;

      meta.appendChild(left);
      meta.appendChild(right);

      const track = document.createElement("div");
      track.className = "analysis-zone-track";

      const fill = document.createElement("div");
      fill.className = "analysis-zone-fill";
      fill.style.width = `${z.pct > 0 ? Math.max(3, z.pct) : 0}%`;
      fill.style.backgroundColor = z.color;

      track.appendChild(fill);
      row.appendChild(meta);
      row.appendChild(track);
      list.appendChild(row);
    });

    card.appendChild(list);
    return card;
  }

  window.StradaAnalysis = {
    open: openAnalysis,
    close: () => closeAnalysis(true)
  };
})();
