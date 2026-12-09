/* ==========================================================================
   scadaAnalytics.js — Section 3: 50 Hz 3-Phase Oscilloscope & Fault Event Log
   ========================================================================== */

window.FeederWorkbench = window.FeederWorkbench || {};

(function (FW) {
  function createScadaAnalytics() {
    const sectionEl = document.getElementById("scada-analytics");
    const canvas = document.getElementById("oscilloscopeCanvas");
    const ctx = canvas ? canvas.getContext("2d") : null;

    const btnVolt = document.getElementById("btnScopeVolt");
    const btnCurr = document.getElementById("btnScopeCurr");
    const btnPause = document.getElementById("btnScopePause");
    const pauseText = document.getElementById("scopePauseText");
    const livePill = document.getElementById("scopeLivePill");
    const subText = document.getElementById("scopeConditionSub");
    const scaleHint = document.getElementById("scopeScaleHint");

    const logBody = document.getElementById("faultLogBody");
    const btnExportCsv = document.getElementById("btnExportCsv");
    const btnClearLog = document.getElementById("btnClearLog");

    let channelMode = "voltage"; // "voltage" | "current"
    let isPaused = false;
    let isSectionVisible = false;
    let rafId = null;
    let phaseScrollOffset = 0;
    let lastTs = performance.now();

    // Live simulation snapshot synchronized from simulator.js
    let simSnapshot = {
      wired: true,
      status: "HEALTHY", // "HEALTHY" | "FAULT" | "ISOLATED"
      faultType: "HEALTHY",
      faultName: "Normal Balanced Load",
      distanceKm: 2,
      predictedKm: null,
      affectedPhases: [],
      phases: {
        R: { v: 12.0, i: 0.85, relayClosed: true },
        Y: { v: 12.0, i: 0.85, relayClosed: true },
        B: { v: 12.0, i: 0.85, relayClosed: true }
      }
    };

    const logEntries = [];

    function resizeScopeCanvas() {
      if (!canvas || !canvas.parentElement) return;
      const rect = canvas.parentElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(rect.width * dpr);
      canvas.height = Math.floor(rect.height * dpr);
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawOscilloscope();
    }

    function updateSnapshot(next) {
      simSnapshot = {
        ...simSnapshot,
        ...next,
        phases: {
          R: { ...next.phases.R },
          Y: { ...next.phases.Y },
          B: { ...next.phases.B }
        }
      };

      if (subText) {
        if (!simSnapshot.wired) {
          subText.textContent = "Manual Wiring incomplete — feeder de-energized (0.00 V / 0.00 A)";
        } else {
          const r = simSnapshot.phases.R;
          subText.textContent = `${simSnapshot.faultName} • R: ${r.v.toFixed(2)} V / ${r.i.toFixed(2)} A`;
        }
      }
      drawOscilloscope();
    }

    // Compute instantaneous waveform value at normalized horizontal position u in [0..1]
    function samplePhaseValue(phKey, angleOffset, u) {
      if (!simSnapshot.wired || simSnapshot.status === "ISOLATED") {
        return 0;
      }

      const ph = simSnapshot.phases[phKey];
      const fType = simSnapshot.faultType;
      const isAffected = simSnapshot.affectedPhases.includes(phKey);
      const totalCycles = 3.0; // 3 full 50 Hz cycles (60 ms) across canvas
      const theta = phaseScrollOffset + u * Math.PI * 2 * totalCycles + angleOffset;
      const sine = Math.sin(theta);

      // Healthy mode or unaffected phase
      if (simSnapshot.status === "HEALTHY" || !isAffected) {
        const rms = channelMode === "voltage" ? ph.v : ph.i;
        return rms * Math.SQRT2 * sine;
      }

      // Open-Conductor: Phase R voltage stays at 12V RMS, current drops to 0.00 A
      if (fType === "OPEN") {
        if (channelMode === "voltage") {
          return 12.0 * Math.SQRT2 * sine;
        }
        return 0.0;
      }

      // Over-Voltage (+15%) / Under-Voltage (-15%): show swelled/sagged amplitude before trip marker
      if (fType === "OV" || fType === "UV") {
        const tripPoint = 0.48;
        if (u < tripPoint) {
          const rms = channelMode === "voltage" ? ph.v : ph.i;
          return rms * Math.SQRT2 * sine;
        }
        return 0.0;
      }

      // Short-Circuit Faults (LG, LL, LLG, LLL): show fault spike/sag then collapse to 0 at trip
      const tripPoint = 0.36;
      if (u < tripPoint) {
        const rms = channelMode === "voltage" ? ph.v : ph.i;
        return rms * Math.SQRT2 * sine;
      }
      return 0.0;
    }

    function drawOscilloscope() {
      if (!ctx || !canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      if (w <= 0 || h <= 0) return;

      // Dark industrial scope background
      ctx.fillStyle = "#060a10";
      ctx.fillRect(0, 0, w, h);

      const padLeft = 48;
      const padRight = 14;
      const padTop = 18;
      const padBot = 24;
      const plotW = w - padLeft - padRight;
      const plotH = h - padTop - padBot;
      const midY = padTop + plotH / 2;

      // Grid lines (12 vertical time divs, 8 horizontal amp divs)
      ctx.lineWidth = 1;
      for (let i = 0; i <= 12; i++) {
        const gx = padLeft + (plotW * i) / 12;
        ctx.strokeStyle = i % 4 === 0 ? "rgba(56, 189, 248, 0.14)" : "rgba(148, 163, 184, 0.07)";
        ctx.beginPath();
        ctx.moveTo(gx, padTop);
        ctx.lineTo(gx, padTop + plotH);
        ctx.stroke();
      }
      for (let j = 0; j <= 8; j++) {
        const gy = padTop + (plotH * j) / 8;
        ctx.strokeStyle = j === 4 ? "rgba(148, 163, 184, 0.28)" : "rgba(148, 163, 184, 0.07)";
        ctx.beginPath();
        ctx.moveTo(padLeft, gy);
        ctx.lineTo(padLeft + plotW, gy);
        ctx.stroke();
      }

      const maxScale = channelMode === "voltage" ? 22.0 : 3.0;
      const unit = channelMode === "voltage" ? "V" : "A";

      // Y-axis labels
      ctx.fillStyle = "#64748b";
      ctx.font = "10.5px Consolas, monospace";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      [maxScale, maxScale / 2, 0, -maxScale / 2, -maxScale].forEach((val, idx) => {
        const y = padTop + (plotH * idx) / 4;
        const txt = val === 0 ? `0${unit}` : `${val > 0 ? "+" : ""}${val.toFixed(channelMode === "voltage" ? 0 : 1)}${unit}`;
        ctx.fillText(txt, padLeft - 6, y);
      });

      // X-axis ms labels (60 ms total = 3 cycles @ 50 Hz)
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      [0, 15, 30, 45, 60].forEach((ms, idx) => {
        const x = padLeft + (plotW * idx) / 4;
        ctx.fillText(`${ms} ms`, x, padTop + plotH + 6);
      });

      // Trip Trigger Marker for active faults
      if (simSnapshot.wired && simSnapshot.status === "FAULT" && simSnapshot.faultType !== "OPEN") {
        const isOvUv = simSnapshot.faultType === "OV" || simSnapshot.faultType === "UV";
        const tripU = isOvUv ? 0.48 : 0.36;
        const tripX = padLeft + plotW * tripU;

        ctx.save();
        ctx.strokeStyle = "rgba(244, 63, 94, 0.72)";
        ctx.lineWidth = 1.4;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(tripX, padTop);
        ctx.lineTo(tripX, padTop + plotH);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = "#fb7185";
        ctx.font = "bold 10px Consolas, monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(isOvUv ? "ESP32 OVP/UVP TRIP" : "ESP32 RELAY TRIP (ISOLATED)", tripX + 6, padTop + 4);
      }

      // Plot 3 Phase Sine Waves: R (0°), Y (-120°), B (+120°)
      const phaseList = [
        { key: "R", angle: 0, color: "#ef4444" },
        { key: "Y", angle: -(2 * Math.PI) / 3, color: "#eab308" },
        { key: "B", angle: (2 * Math.PI) / 3, color: "#3b82f6" }
      ];

      const steps = 240;
      phaseList.forEach((p) => {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const x = padLeft + u * plotW;
          const val = samplePhaseValue(p.key, p.angle, u);
          const clamped = Math.max(-maxScale, Math.min(maxScale, val));
          const y = midY - (clamped / maxScale) * (plotH * 0.46);
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      });
    }

    function renderLoop(now) {
      if (!isSectionVisible || isPaused || document.hidden) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(renderLoop);
      const dt = Math.min((now - lastTs) / 1000, 0.05);
      lastTs = now;
      // Smooth visual drift speed representing live 50 Hz sampling refresh
      phaseScrollOffset += dt * 7.2;
      drawOscilloscope();
    }

    function ensureScopeRunning() {
      if (rafId === null && isSectionVisible && !isPaused && !document.hidden) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(renderLoop);
      }
    }

    function stopScope() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    // Channel Toggle (Voltage V | Current A)
    function setChannelMode(mode) {
      channelMode = mode;
      if (btnVolt) btnVolt.classList.toggle("active", mode === "voltage");
      if (btnCurr) btnCurr.classList.toggle("active", mode === "current");
      if (scaleHint) {
        scaleHint.textContent = mode === "voltage"
          ? "Scale: ±22 V peak • 15 ms/div (50 Hz)"
          : "Scale: ±3.0 A peak • 15 ms/div (50 Hz)";
      }
      drawOscilloscope();
    }

    if (btnVolt) btnVolt.addEventListener("click", () => setChannelMode("voltage"));
    if (btnCurr) btnCurr.addEventListener("click", () => setChannelMode("current"));

    // Pause / Resume Scope
    if (btnPause) {
      btnPause.addEventListener("click", () => {
        isPaused = !isPaused;
        if (pauseText) pauseText.textContent = isPaused ? "Resume Scope" : "Pause Scope";
        if (livePill) {
          livePill.textContent = isPaused ? "❚❚ FROZEN (VIVA)" : "● LIVE 50.00 Hz";
          livePill.className = `scope-status-pill ${isPaused ? "paused" : "live"}`;
        }
        if (isPaused) {
          stopScope();
        } else {
          ensureScopeRunning();
        }
      });
    }

    // Fault Event Log Table & CSV Export
    function renderFaultLog() {
      if (!logBody) return;
      logBody.innerHTML = "";
      if (logEntries.length === 0) {
        const emptyRow = document.createElement("tr");
        emptyRow.innerHTML = `<td colspan="5" style="text-align:center;color:#64748b;padding:22px;">No events logged yet. Inject a fault or toggle the isolator to record events.</td>`;
        logBody.appendChild(emptyRow);
        return;
      }

      logEntries.forEach((item) => {
        const tr = document.createElement("tr");
        tr.innerHTML = `
          <td class="log-ts">${item.timestamp}</td>
          <td><span class="log-badge ${item.kind}">${item.eventClass}</span></td>
          <td>${item.location}</td>
          <td class="log-readings">${item.readingsHtml}</td>
          <td>${item.action}</td>
        `;
        logBody.appendChild(tr);
      });
    }

    function logEvent(eventClass, kind, location, phases, action) {
      const timestamp = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false
      });

      const r = phases.R;
      const y = phases.Y;
      const b = phases.B;
      const readingsHtml = `V: ${r.v.toFixed(1)} / ${y.v.toFixed(1)} / ${b.v.toFixed(1)} V<br>I: ${r.i.toFixed(2)} / ${y.i.toFixed(2)} / ${b.i.toFixed(2)} A`;
      const readingsCsv = `V=${r.v.toFixed(2)}/${y.v.toFixed(2)}/${b.v.toFixed(2)}V | I=${r.i.toFixed(2)}/${y.i.toFixed(2)}/${b.i.toFixed(2)}A`;

      logEntries.unshift({
        timestamp,
        eventClass,
        kind, // "fault" | "healthy" | "isolated"
        location,
        readingsHtml,
        readingsCsv,
        action
      });

      if (logEntries.length > 150) {
        logEntries.pop();
      }
      renderFaultLog();
    }

    function csvCell(val) {
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    }

    if (btnExportCsv) {
      btnExportCsv.addEventListener("click", () => {
        const header = ["Timestamp", "Event / Fault Class", "Fault Location", "R / Y / B Readings", "Protection Action"];
        const rows = logEntries.map((e) => [
          e.timestamp,
          e.eventClass,
          e.location,
          e.readingsCsv,
          e.action
        ]);
        const csvContent = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const dateTag = new Date().toISOString().slice(0, 10);
        a.href = url;
        a.download = `smart_feeder_fault_log_${dateTag}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      });
    }

    if (btnClearLog) {
      btnClearLog.addEventListener("click", () => {
        logEntries.length = 0;
        renderFaultLog();
      });
    }

    // Observe Section 3 visibility to pause/throttle 2D canvas loop when scrolled away
    if (typeof IntersectionObserver !== "undefined" && sectionEl) {
      const observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isSectionVisible = Boolean(entry && entry.isIntersecting);
          if (isSectionVisible) {
            resizeScopeCanvas();
            ensureScopeRunning();
          } else {
            stopScope();
          }
        },
        { threshold: 0.05 }
      );
      observer.observe(sectionEl);
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopScope();
      else ensureScopeRunning();
    });

    if (typeof ResizeObserver !== "undefined" && canvas && canvas.parentElement) {
      new ResizeObserver(resizeScopeCanvas).observe(canvas.parentElement);
    }
    window.addEventListener("resize", resizeScopeCanvas);
    resizeScopeCanvas();
    renderFaultLog();

    return {
      updateSnapshot,
      logEvent
    };
  }

  FW.createScadaAnalytics = createScadaAnalytics;
})(window.FeederWorkbench);
