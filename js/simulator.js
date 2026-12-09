/* ==========================================================================
   simulator.js — Ohm's Law Fault Physics, Line Isolator, Audio Buzzer & Toast
   ========================================================================== */

window.FeederWorkbench = window.FeederWorkbench || {};

(function (FW) {
  function createSimulator(hardware, wireManager, analytics) {
    const { dynamicRefs, faultButtonRegistry } = hardware;
    const { V_NOM, I_NOM, FREQ_NOM, Z_PER_KM, R_LIMIT_FAULT, R_LOAD } = FW.PHYSICS;

    let selectedDistanceKm = 2;
    let activeFault = "HEALTHY";
    let manualIsolatorOpen = false;
    let buzzerMuted = false;
    let audioCtx = null;
    let buzzerInterval = null;

    const state = {
      status: "HEALTHY", // "HEALTHY" | "FAULT" | "ISOLATED"
      faultName: "Normal Balanced Load",
      affectedPhases: [],
      predictedKm: null,
      freq: FREQ_NOM,
      phases: {
        R: { v: V_NOM, i: I_NOM, relayClosed: true },
        Y: { v: V_NOM, i: I_NOM, relayClosed: true },
        B: { v: V_NOM, i: I_NOM, relayClosed: true }
      }
    };

    // DOM references
    const statusBadge = document.getElementById("systemStatusBadge");
    const freqPill = document.getElementById("systemFreqPill");
    const summaryCard = document.getElementById("faultSummaryCard");
    const faultNameEl = document.getElementById("detectedFaultName");
    const distValEl = document.getElementById("predictedDistanceVal");
    const dispatchNoteEl = document.getElementById("linemanDispatchNote");

    const phaseDom = {
      R: { card: document.getElementById("cardPhaseR"), v: document.getElementById("voltR"), i: document.getElementById("currR"), r: document.getElementById("relayStateR") },
      Y: { card: document.getElementById("cardPhaseY"), v: document.getElementById("voltY"), i: document.getElementById("currY"), r: document.getElementById("relayStateY") },
      B: { card: document.getElementById("cardPhaseB"), v: document.getElementById("voltB"), i: document.getElementById("currB"), r: document.getElementById("relayStateB") }
    };

    const toastContainer = document.getElementById("pcToastContainer");
    const btnBuzzerMute = document.getElementById("btnBuzzerMute");
    const buzzerIcon = document.getElementById("buzzerAudioIcon");
    const buzzerLabel = document.getElementById("buzzerAudioLabel");
    const btnLineIsolator = document.getElementById("btnLineIsolator");
    const isoStatusDot = document.getElementById("isoStatusDot");
    const isoBtnLabel = document.getElementById("isoBtnLabel");

    // Web Audio API Piezo Buzzer Beep Loop
    function playBeepPulse() {
      if (buzzerMuted) return;
      try {
        if (!audioCtx) {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          audioCtx = new Ctx();
        }
        if (audioCtx.state === "suspended") {
          audioCtx.resume();
        }
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = "square";
        osc.frequency.setValueAtTime(2420, audioCtx.currentTime);
        gain.gain.setValueAtTime(0.045, audioCtx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.16);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start();
        osc.stop(audioCtx.currentTime + 0.17);
      } catch (_e) {
        // Ignore audio errors if blocked before user gesture
      }
    }

    function startBuzzer() {
      stopBuzzer();
      if (buzzerMuted) return;
      playBeepPulse();
      buzzerInterval = setInterval(playBeepPulse, 480);
    }

    function stopBuzzer() {
      if (buzzerInterval) {
        clearInterval(buzzerInterval);
        buzzerInterval = null;
      }
    }

    if (btnBuzzerMute) {
      btnBuzzerMute.addEventListener("click", () => {
        buzzerMuted = !buzzerMuted;
        if (buzzerMuted) {
          stopBuzzer();
          if (buzzerIcon) buzzerIcon.textContent = "🔇";
          if (buzzerLabel) buzzerLabel.textContent = "Buzzer: MUTED";
        } else {
          if (buzzerIcon) buzzerIcon.textContent = "🔊";
          if (buzzerLabel) buzzerLabel.textContent = "Buzzer: ON";
          if (state.status === "FAULT") startBuzzer();
        }
      });
    }

    // Windows-style PC Desktop Notification Toast
    function showDesktopToast(title, body, metaText, isResolved = false) {
      if (!toastContainer) return;
      const toast = document.createElement("div");
      toast.className = `pc-toast${isResolved ? " resolved" : ""}`;
      const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });

      toast.innerHTML = `
        <div class="toast-top-bar">
          <div class="toast-app-id">
            <span>${isResolved ? "✅" : "🚨"}</span>
            <span>Smart Feeder Web SCADA</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span>${nowStr}</span>
            <button class="toast-close" aria-label="Dismiss notification">×</button>
          </div>
        </div>
        <div class="toast-title">${title}</div>
        <div class="toast-body">${body}</div>
        <div class="toast-meta">
          <span>${metaText}</span>
          <span>ESP32 Node #01</span>
        </div>
      `;

      const closeBtn = toast.querySelector(".toast-close");
      closeBtn.addEventListener("click", () => toast.remove());

      while (toastContainer.children.length >= 2) {
        toastContainer.firstChild.remove();
      }
      toastContainer.appendChild(toast);

      setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, 9500);
    }

    // Ohm's Law Fault Physics for Selected Distance (2, 4, 6 km)
    function computeFaultPhysics(faultType, dKm) {
      const rParallel = (R_LIMIT_FAULT * R_LOAD) / (R_LIMIT_FAULT + R_LOAD);
      const rLine = dKm * Z_PER_KM;

      const iShort = V_NOM / (rLine + rParallel);
      const vShort = Math.max(0.4, V_NOM - iShort * rLine);

      const iLL = (V_NOM * Math.sqrt(3)) / (2 * rLine + R_LIMIT_FAULT);
      const vLL = Math.max(0.5, V_NOM - iLL * rLine);

      const res = {
        R: { v: V_NOM, i: I_NOM, relayClosed: true },
        Y: { v: V_NOM, i: I_NOM, relayClosed: true },
        B: { v: V_NOM, i: I_NOM, relayClosed: true }
      };

      let faultName = "Normal Balanced Load";
      let affected = [];
      let predictedKm = null;
      let lcdLine1 = "SYSTEM HEALTHY";
      let lcdLine2 = "12.0V 50Hz OK";
      let dispatch = "All 3 phases energized • Relays CH1–CH3 CLOSED • Healthy LED ON";

      switch (faultType) {
        case "LG": {
          faultName = "Line-to-Ground (L-G: R–N)";
          affected = ["R"];
          res.R = { v: vShort, i: iShort, relayClosed: false };
          predictedKm = (V_NOM - vShort) / (iShort * Z_PER_KM);
          lcdLine1 = `FAULT: L-G (R-N)`;
          lcdLine2 = `LOC:${predictedKm.toFixed(2)}km TRIP1`;
          dispatch = `CH1 OPEN (Phase R isolated) • Dispatch lineman to ${predictedKm.toFixed(2)} km Tower`;
          break;
        }
        case "LL": {
          faultName = "Line-to-Line (L-L: R–Y)";
          affected = ["R", "Y"];
          res.R = { v: vLL, i: iLL, relayClosed: false };
          res.Y = { v: vLL, i: iLL, relayClosed: false };
          predictedKm = (V_NOM - vLL) / (iLL * Z_PER_KM);
          lcdLine1 = `FAULT: L-L (R-Y)`;
          lcdLine2 = `LOC:${predictedKm.toFixed(2)}km T1+2`;
          dispatch = `CH1 & CH2 OPEN (R–Y isolated) • Dispatch lineman to ${predictedKm.toFixed(2)} km Tower`;
          break;
        }
        case "LLG": {
          faultName = "Double Line-to-Ground (L-L-G: R–Y–N)";
          affected = ["R", "Y"];
          const iLlg = iShort * 1.12;
          const vLlg = Math.max(0.4, V_NOM - iLlg * rLine);
          res.R = { v: vLlg, i: iLlg, relayClosed: false };
          res.Y = { v: vLlg, i: iLlg, relayClosed: false };
          predictedKm = (V_NOM - vLlg) / (iLlg * Z_PER_KM);
          lcdLine1 = `FAULT: L-L-G RYN`;
          lcdLine2 = `LOC:${predictedKm.toFixed(2)}km T1+2`;
          dispatch = `CH1 & CH2 OPEN (R–Y–N isolated) • Dispatch lineman to ${predictedKm.toFixed(2)} km Tower`;
          break;
        }
        case "LLL": {
          faultName = "3-Phase Symmetrical (R–Y–B)";
          affected = ["R", "Y", "B"];
          const i3p = iShort * 1.18;
          const v3p = Math.max(0.4, V_NOM - i3p * rLine);
          res.R = { v: v3p, i: i3p, relayClosed: false };
          res.Y = { v: v3p, i: i3p, relayClosed: false };
          res.B = { v: v3p, i: i3p, relayClosed: false };
          predictedKm = (V_NOM - v3p) / (i3p * Z_PER_KM);
          lcdLine1 = `FAULT: 3-PHASE!`;
          lcdLine2 = `LOC:${predictedKm.toFixed(2)}km ALL`;
          dispatch = `ALL RELAYS CH1–CH3 OPEN • Critical 3-Phase Fault at ${predictedKm.toFixed(2)} km Tower`;
          break;
        }
        case "OPEN": {
          faultName = "Open-Conductor (Phase R Broken)";
          affected = ["R"];
          res.R = { v: V_NOM, i: 0.0, relayClosed: false };
          predictedKm = dKm;
          lcdLine1 = `OPEN COND: PH-R`;
          lcdLine2 = `SEC:${dKm.toFixed(1)}km I=0.0A`;
          dispatch = `CH1 OPEN (Zero current I_R=0.00 A) • Check conductor span near ${dKm.toFixed(1)} km Tower`;
          break;
        }
        case "OV": {
          faultName = "Over-Voltage Surge (+15%)";
          affected = ["R", "Y", "B"];
          const vOv = V_NOM * 1.15;
          const iOv = I_NOM * 1.15;
          res.R = { v: vOv, i: iOv, relayClosed: false };
          res.Y = { v: vOv, i: iOv, relayClosed: false };
          res.B = { v: vOv, i: iOv, relayClosed: false };
          lcdLine1 = `OVER-VOLT +15%!`;
          lcdLine2 = `13.8V TRIP ALL`;
          dispatch = `ALL RELAYS CH1–CH3 OPEN • Grid over-voltage protection (13.80 V > 13.2 V limit)`;
          break;
        }
        case "UV": {
          faultName = "Under-Voltage Sag (-15%)";
          affected = ["R", "Y", "B"];
          const vUv = V_NOM * 0.85;
          const iUv = I_NOM * 0.85;
          res.R = { v: vUv, i: iUv, relayClosed: false };
          res.Y = { v: vUv, i: iUv, relayClosed: false };
          res.B = { v: vUv, i: iUv, relayClosed: false };
          lcdLine1 = `UNDER-VOLT -15%`;
          lcdLine2 = `10.2V TRIP ALL`;
          dispatch = `ALL RELAYS CH1–CH3 OPEN • Grid under-voltage protection (10.20 V < 10.8 V limit)`;
          break;
        }
        default:
          break;
      }

      return { res, faultName, affected, predictedKm, lcdLine1, lcdLine2, dispatch };
    }

    function applyVisualHardwareState() {
      const wired = wireManager.isCircuitReady();
      const isFault = state.status === "FAULT";
      const isIsolated = state.status === "ISOLATED";

      // 1. 3D Bulbs (Softened warm glow — zero white glare)
      ["R", "Y", "B"].forEach((ph) => {
        const bulb = dynamicRefs.bulbs[ph];
        if (!bulb) return;
        const energized = wired && !isIsolated && state.phases[ph].relayClosed;
        if (energized) {
          bulb.mat.color.setHex(0xfef3c7);
          bulb.mat.emissive.setHex(0xfacc15);
          bulb.mat.emissiveIntensity = 0.62;
          bulb.light.intensity = 0.34;
        } else {
          bulb.mat.color.setHex(0x475569);
          bulb.mat.emissive.setHex(0x000000);
          bulb.mat.emissiveIntensity = 0.0;
          bulb.light.intensity = 0.0;
        }
      });

      // 2. 3D Relay LEDs (CH1, CH2, CH3)
      const mapCh = { 1: "R", 2: "Y", 3: "B" };
      [1, 2, 3].forEach((ch) => {
        const led = dynamicRefs.relayLeds[ch];
        if (!led) return;
        const closed = wired && !isIsolated && state.phases[mapCh[ch]].relayClosed;
        led.material.emissiveIntensity = closed ? 0.85 : 0.04;
        led.material.color.setHex(closed ? 0x22c55e : 0x334155);
      });

      // 3. 3D Green Healthy LED (GPIO 12)
      if (dynamicRefs.leds.green) {
        const greenOn = wired && state.status === "HEALTHY";
        dynamicRefs.leds.green.emissiveIntensity = greenOn ? 0.95 : 0.04;
        dynamicRefs.leds.green.color.setHex(greenOn ? 0x22c55e : 0x166534);
      }

      // 4. 3D Red Fault LED (GPIO 13)
      if (dynamicRefs.leds.red && (!wired || !isFault)) {
        dynamicRefs.leds.red.emissiveIntensity = 0.04;
        dynamicRefs.leds.red.color.setHex(0x7f1d1d);
      }

      // 5. 3D Tower Hotspot Orbs
      [2, 4, 6].forEach((km) => {
        const orb = dynamicRefs.towerFaultIndicators[km];
        if (!orb) return;
        const showOrb = wired && isFault && state.predictedKm !== null && Math.round(state.predictedKm) === km;
        if (!showOrb) {
          orb.material.opacity = 0.0;
        }
      });
    }

    function syncIsolatorButtonUI() {
      if (!btnLineIsolator || !isoStatusDot || !isoBtnLabel) return;
      btnLineIsolator.classList.toggle("open", manualIsolatorOpen);
      isoStatusDot.className = `iso-dot ${manualIsolatorOpen ? "open" : "closed"}`;
      isoBtnLabel.textContent = manualIsolatorOpen ? "Line Isolator: OPEN" : "Line Isolator: CLOSED";
    }

    function updateScadaDOM(lcdLine1, lcdLine2) {
      const wired = wireManager.isCircuitReady();
      const isFault = state.status === "FAULT";
      const isIso = state.status === "ISOLATED";

      if (statusBadge) {
        statusBadge.textContent = isFault ? "FAULT TRIPPED" : (isIso ? "ISOLATED" : "HEALTHY");
        statusBadge.className = `status-badge ${isFault ? "fault" : (isIso ? "isolated" : "healthy")}`;
      }
      if (freqPill) {
        freqPill.textContent = `${state.freq.toFixed(2)} Hz`;
      }
      if (summaryCard) {
        summaryCard.className = `fault-summary-card ${isFault ? "fault" : "healthy"}`;
      }
      if (faultNameEl) {
        faultNameEl.textContent = wired ? state.faultName : "Awaiting Complete Wiring";
      }
      if (distValEl) {
        distValEl.textContent = state.predictedKm !== null ? `${state.predictedKm.toFixed(2)} km` : "— km";
      }
      if (dispatchNoteEl) {
        dispatchNoteEl.textContent = wired
          ? state.dispatch
          : "Complete Manual Wiring or switch to Auto-Assemble to energize the feeder.";
      }

      ["R", "Y", "B"].forEach((ph) => {
        const pState = state.phases[ph];
        const dom = phaseDom[ph];
        if (!dom) return;
        dom.v.textContent = wired ? `${pState.v.toFixed(2)} V` : "0.00 V";
        dom.i.textContent = wired ? `${pState.i.toFixed(2)} A` : "0.00 A";
        const closed = wired && !isIso && pState.relayClosed;
        dom.r.textContent = closed ? "CLOSED" : (isIso ? "ISOLATOR OPEN" : "OPEN - TRIPPED");
        dom.r.className = `relay-pill ${closed ? "closed" : "open"}`;
        dom.card.classList.toggle("tripped", wired && !closed);
      });

      if (dynamicRefs.lcd) {
        if (!wired) {
          dynamicRefs.lcd.updateText("WIRING PENDING", "CHECK PINOUT...", false);
        } else {
          dynamicRefs.lcd.updateText(lcdLine1, lcdLine2, isFault || isIso);
        }
      }
      syncIsolatorButtonUI();
      if (analytics) {
        analytics.updateSnapshot({
          wired,
          status: state.status,
          faultType: activeFault,
          faultName: state.faultName,
          distanceKm: selectedDistanceKm,
          predictedKm: state.predictedKm,
          affectedPhases: state.affectedPhases,
          phases: state.phases
        });
      }
    }

    function setManualIsolator(open) {
      manualIsolatorOpen = Boolean(open);
      if (manualIsolatorOpen) {
        stopBuzzer();
        state.status = "ISOLATED";
        state.faultName = "Manual Line Isolator OPEN";
        state.affectedPhases = ["R", "Y", "B"];
        state.predictedKm = null;
        state.dispatch = "Feeder manually de-energized by operator isolator switch • Bulbs OFF";
        state.phases = {
          R: { v: 0.0, i: 0.0, relayClosed: false },
          Y: { v: 0.0, i: 0.0, relayClosed: false },
          B: { v: 0.0, i: 0.0, relayClosed: false }
        };
        applyVisualHardwareState();
        updateScadaDOM("LINE ISOLATED", "MANUAL OPEN");
        if (analytics) {
          analytics.logEvent(
            "Manual Line Isolator OPEN",
            "isolated",
            "Feeder Main",
            state.phases,
            "All 3 Phases De-Energized"
          );
        }
        showDesktopToast(
          "Manual Line Isolator OPEN",
          "All 3 feeder phases de-energized for safe maintenance.",
          "Operator Isolator",
          false
        );
      } else {
        triggerFault("HEALTHY", selectedDistanceKm, true);
      }
    }

    function triggerFault(faultType, distanceKm = selectedDistanceKm, fromUserAction = false, logEventFlag = true) {
      selectedDistanceKm = distanceKm;
      manualIsolatorOpen = false;
      syncDistanceButtons();

      faultButtonRegistry.forEach((b) => {
        const match = b.faultType === faultType && (faultType === "HEALTHY" || faultType === "OV" || faultType === "UV" || b.distanceKm === distanceKm);
        b.plunger.position.y = match ? b.pressedY : b.restY;
        if (match && faultType !== "HEALTHY") {
          b.plunger.material.color.setHex(0xef4444);
        } else {
          b.plunger.material.color.setHex(b.baseColor);
        }
      });

      activeFault = faultType;
      syncFaultButtons();

      if (!wireManager.isCircuitReady()) {
        if (fromUserAction && faultType !== "HEALTHY") {
          showDesktopToast(
            "Wiring Incomplete",
            "Connect the remaining jumper wires in Manual Mode (or switch to Auto-Assemble) to energize the protection relays.",
            "Manual Mode Check",
            false
          );
        }
        applyVisualHardwareState();
        updateScadaDOM("WIRING PENDING", "FINISH JUMPERS");
        return;
      }

      if (faultType === "HEALTHY") {
        state.status = "HEALTHY";
        state.faultName = "Normal Balanced Load";
        state.affectedPhases = [];
        state.predictedKm = null;
        state.dispatch = "All 3 phases energized • Relays CH1–CH3 CLOSED • Healthy LED ON";
        state.phases = {
          R: { v: V_NOM, i: I_NOM, relayClosed: true },
          Y: { v: V_NOM, i: I_NOM, relayClosed: true },
          B: { v: V_NOM, i: I_NOM, relayClosed: true }
        };
        stopBuzzer();
        applyVisualHardwareState();
        updateScadaDOM("SYSTEM HEALTHY", "12.0V 50Hz OK");
        if (analytics && logEventFlag) {
          analytics.logEvent(
            fromUserAction ? "Isolator / Breaker Reset" : "Healthy (Normal)",
            "healthy",
            "Feeder Main",
            state.phases,
            "All Phases Restored (CH1–CH3 CLOSED)"
          );
        }
        if (fromUserAction) {
          showDesktopToast(
            "System Restored — Healthy",
            "Relays CH1–CH3 re-closed. All 3 load bulbs energized at 12.00 V / 0.85 A.",
            "50.00 Hz Nominal",
            true
          );
        }
        return;
      }

      const calc = computeFaultPhysics(faultType, distanceKm);
      state.status = "FAULT";
      state.faultName = calc.faultName;
      state.affectedPhases = calc.affected;
      state.predictedKm = calc.predictedKm;
      state.dispatch = calc.dispatch;
      state.phases = calc.res;

      applyVisualHardwareState();
      updateScadaDOM(calc.lcdLine1, calc.lcdLine2);
      startBuzzer();

      const phaseStr = calc.affected.map((p) => `Phase ${p}`).join(", ");
      const distStr = calc.predictedKm !== null ? `${calc.predictedKm.toFixed(2)} km Tower` : "Substation Bus";

      if (analytics && logEventFlag) {
        const locLabel = (faultType === "OV" || faultType === "UV")
          ? "Feeder Main"
          : `${(calc.predictedKm !== null ? Math.round(calc.predictedKm) : distanceKm)} km Tower`;
        const relayLabel = calc.affected.length === 3
          ? "CH1–CH3 All Isolated"
          : calc.affected.map((p) => (p === "R" ? "CH1" : p === "Y" ? "CH2" : "CH3")).join(" & ") + " Isolated";
        analytics.logEvent(
          calc.faultName,
          "fault",
          locLabel,
          state.phases,
          relayLabel
        );
      }

      showDesktopToast(
        `FAULT TRIPPED: ${calc.faultName}`,
        `Isolated ${phaseStr}. ${calc.dispatch}`,
        `Dispatch: ${distStr}`,
        false
      );
    }

    function resetBreakers() {
      triggerFault("HEALTHY", selectedDistanceKm, true);
    }

    function syncDistanceButtons() {
      document.querySelectorAll(".dist-btn").forEach((btn) => {
        btn.classList.toggle("active", Number(btn.dataset.dist) === selectedDistanceKm);
      });
    }

    function syncFaultButtons() {
      document.querySelectorAll(".fault-btn").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.fault === activeFault);
      });
    }

    document.querySelectorAll(".dist-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedDistanceKm = Number(btn.dataset.dist);
        syncDistanceButtons();
        if (activeFault !== "HEALTHY" && !manualIsolatorOpen) {
          triggerFault(activeFault, selectedDistanceKm, false);
        }
      });
    });

    document.querySelectorAll(".fault-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        triggerFault(btn.dataset.fault, selectedDistanceKm, false);
      });
    });

    if (btnLineIsolator) {
      btnLineIsolator.addEventListener("click", () => {
        setManualIsolator(!manualIsolatorOpen);
      });
    }

    const btnReset = document.getElementById("btnBreakerReset");
    if (btnReset) {
      btnReset.addEventListener("click", resetBreakers);
    }

    setInterval(() => {
      if (!wireManager.isCircuitReady()) return;
      state.freq = 50.0 + (Math.random() - 0.5) * 0.04;
      if (freqPill) freqPill.textContent = `${state.freq.toFixed(2)} Hz`;

      if (state.status === "HEALTHY") {
        ["R", "Y", "B"].forEach((ph) => {
          const vLive = V_NOM + (Math.random() - 0.5) * 0.06;
          const iLive = I_NOM + (Math.random() - 0.5) * 0.02;
          phaseDom[ph].v.textContent = `${vLive.toFixed(2)} V`;
          phaseDom[ph].i.textContent = `${iLive.toFixed(2)} A`;
        });
      }
    }, 900);

    function updateAnimation(timeSec) {
      const wired = wireManager.isCircuitReady();
      const isFault = wired && state.status === "FAULT";

      if (dynamicRefs.leds.red && isFault) {
        const blink = Math.sin(timeSec * 12) > 0;
        dynamicRefs.leds.red.emissiveIntensity = blink ? 1.5 : 0.1;
        dynamicRefs.leds.red.color.setHex(blink ? 0xff2d55 : 0x7f1d1d);
      }

      [2, 4, 6].forEach((km) => {
        const orb = dynamicRefs.towerFaultIndicators[km];
        if (!orb) return;
        if (isFault && state.predictedKm !== null && Math.round(state.predictedKm) === km) {
          orb.material.opacity = 0.42 + 0.35 * Math.sin(timeSec * 14);
          const sc = 0.9 + 0.25 * Math.sin(timeSec * 14);
          orb.scale.set(sc, sc, sc);
        } else {
          orb.material.opacity = 0.0;
        }
      });
    }

    wireManager.setOnWiringChanged(() => {
      if (!wireManager.isCircuitReady()) {
        stopBuzzer();
        applyVisualHardwareState();
        updateScadaDOM("WIRING PENDING", "FINISH JUMPERS");
      } else {
        triggerFault(activeFault, selectedDistanceKm, false, false);
      }
    });

    triggerFault("HEALTHY", 2, false, true);

    return {
      triggerFault,
      resetBreakers,
      setManualIsolator,
      updateAnimation
    };
  }

  FW.createSimulator = createSimulator;
})(window.FeederWorkbench);
