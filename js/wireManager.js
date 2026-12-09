/* ==========================================================================
   wireManager.js — 3D Curved Jumper Wires, Switch Wiring Toggle & Manual Mode
   ========================================================================== */

window.FeederWorkbench = window.FeederWorkbench || {};

(function (FW) {
  function createWireManager(scene, hardware) {
    const wireGroup = new THREE.Group();
    const switchWireGroup = new THREE.Group();
    scene.add(wireGroup);
    scene.add(switchWireGroup);

    const { pinRegistry } = hardware;
    const connections = FW.WIRING_CONNECTIONS;
    const switchConnections = FW.SWITCH_WIRING_CONNECTIONS || [];
    const manualSteps = connections.filter((c) => c.manual);

    const wiredIds = new Set();
    const wireMeshes = new Map();

    let assemblyMode = "auto"; // "auto" | "manual"
    let switchWiringVisible = true;
    let hoveredPinId = null;
    let selectedPinId = null;

    // Highlight rings for selected / hovered / guided pins
    const ringGeo = new THREE.RingGeometry(0.055, 0.088, 24);
    const hoverRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide })
    );
    hoverRing.rotation.x = -Math.PI / 2;
    hoverRing.visible = false;
    scene.add(hoverRing);

    const selectRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xfacc15, side: THREE.DoubleSide })
    );
    selectRing.rotation.x = -Math.PI / 2;
    selectRing.visible = false;
    scene.add(selectRing);

    const guideRings = [0, 1].map(() => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.07, 0.11, 24),
        new THREE.MeshBasicMaterial({ color: 0x10b981, side: THREE.DoubleSide, transparent: true, opacity: 0.9 })
      );
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      return m;
    });

    // DOM elements
    const tooltipEl = document.getElementById("pinTooltip");
    const tooltipNameEl = document.getElementById("tooltipPinName");
    const tooltipTargetEl = document.getElementById("tooltipPinTarget");
    const drawerEl = document.getElementById("manualWiringDrawer");
    const checklistEl = document.getElementById("manualChecklist");
    const progressBadge = document.getElementById("wiringProgressBadge");
    const progressFill = document.getElementById("wiringProgressFill");
    const feedbackBanner = document.getElementById("manualFeedbackBanner");
    const activeStepTitle = document.getElementById("activeStepTitle");
    const warningBanner = document.getElementById("wiringIncompleteBanner");
    const warningCount = document.getElementById("wiringBannerCount");
    const btnShowSwitch = document.getElementById("btnShowSwitchWiring");

    function buildWireMesh(conn, radius = 0.017) {
      const pA = pinRegistry[conn.from];
      const pB = pinRegistry[conn.to];
      if (!pA || !pB) return null;

      const start = pA.getWorldPos();
      const end = pB.getWorldPos();
      const dist = start.distanceTo(end);
      const lift = (conn.arc || 0.45) + Math.min(0.65, dist * 0.11);

      const mid1 = start.clone().lerp(end, 0.25);
      const mid2 = start.clone().lerp(end, 0.75);
      mid1.y = Math.max(start.y, end.y) + lift;
      mid2.y = Math.max(start.y, end.y) + lift;

      if (typeof conn.routeBias === "number") {
        // Route switch tap wires smoothly along outer corridors so center ESP32 stays clear
        mid1.x += conn.routeBias * 1.4;
        mid2.x += conn.routeBias * 0.8;
      } else {
        const hash = (conn.id.charCodeAt(conn.id.length - 1) % 5) - 2;
        mid1.z += hash * 0.035;
        mid2.z += hash * 0.035;
      }

      const curve = new THREE.CatmullRomCurve3([start, mid1, mid2, end]);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, radius, 8, false);
      const wireMat = new THREE.MeshStandardMaterial({
        color: conn.color,
        roughness: 0.45,
        metalness: 0.06
      });

      const group = new THREE.Group();
      const tube = new THREE.Mesh(tubeGeo, wireMat);
      tube.castShadow = true;
      group.add(tube);

      const bootGeo = new THREE.CylinderGeometry(radius * 1.45, radius * 1.45, 0.075, 10);
      const bootMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
      [start, end].forEach((pt) => {
        const boot = new THREE.Mesh(bootGeo, bootMat);
        boot.position.copy(pt);
        boot.position.y += 0.025;
        group.add(boot);
      });

      return group;
    }

    // Build all front fault-board switch wires once into switchWireGroup
    function buildSwitchWires() {
      switchConnections.forEach((sc) => {
        const mesh = buildWireMesh(sc, 0.013);
        if (mesh) switchWireGroup.add(mesh);
      });
    }
    buildSwitchWires();

    function setSwitchWiringVisible(visible) {
      switchWiringVisible = Boolean(visible);
      switchWireGroup.visible = switchWiringVisible;
      if (btnShowSwitch) {
        btnShowSwitch.classList.toggle("active", switchWiringVisible);
      }
    }

    function addWire(connId) {
      if (wiredIds.has(connId)) return;
      const conn = connections.find((c) => c.id === connId);
      if (!conn) return;

      const mesh = buildWireMesh(conn, 0.017);
      if (mesh) {
        wireGroup.add(mesh);
        wireMeshes.set(connId, mesh);
      }
      wiredIds.add(connId);

      connections.forEach((aux) => {
        if (aux.bundleWith === connId && !wiredIds.has(aux.id)) {
          const auxMesh = buildWireMesh(aux, 0.017);
          if (auxMesh) {
            wireGroup.add(auxMesh);
            wireMeshes.set(aux.id, auxMesh);
          }
          wiredIds.add(aux.id);
        }
      });
    }

    function populateAll() {
      connections.forEach((c) => addWire(c.id));
      selectedPinId = null;
      selectRing.visible = false;
      guideRings.forEach((r) => (r.visible = false));
      setSwitchWiringVisible(true);
      updateManualUI();
    }

    function clearAll() {
      wireMeshes.forEach((m) => wireGroup.remove(m));
      wireMeshes.clear();
      wiredIds.clear();
      selectedPinId = null;
      selectRing.visible = false;
      guideRings.forEach((r) => (r.visible = false));
      setFeedback("info", "Step 1: Wire the <strong>3x Transformers</strong> on the left to the 12V AC Star Bus.");
      updateManualUI();
    }

    function setMode(mode) {
      assemblyMode = mode;
      if (mode === "auto") {
        drawerEl.classList.add("hidden");
        populateAll();
      } else {
        drawerEl.classList.remove("hidden");
        setSwitchWiringVisible(false);
        clearAll();
        // Highlight & focus first transformer step right away
        const firstStep = getNextManualStep();
        if (firstStep) {
          highlightPins(firstStep.from, firstStep.to);
          triggerFocusPins(firstStep.from, firstStep.to);
        }
      }
    }

    let focusPinsHandler = null;
    function triggerFocusPins(pinA, pinB) {
      if (typeof focusPinsHandler === "function" && pinA && pinB) {
        focusPinsHandler(pinA, pinB);
      }
    }

    function getNextManualStep() {
      return manualSteps.find((s) => !wiredIds.has(s.id)) || null;
    }

    function isCircuitReady() {
      if (assemblyMode === "auto") return true;
      return manualSteps.every((s) => wiredIds.has(s.id));
    }

    function setFeedback(kind, html) {
      if (!feedbackBanner) return;
      feedbackBanner.className = `manual-feedback ${kind}`;
      feedbackBanner.innerHTML = html;
    }

    function highlightPins(pinA, pinB) {
      if (!pinA || !pinB) {
        guideRings.forEach((r) => (r.visible = false));
        return;
      }
      [pinA, pinB].forEach((pid, idx) => {
        const p = pinRegistry[pid];
        if (p) {
          const pos = p.getWorldPos();
          guideRings[idx].position.set(pos.x, pos.y + 0.06, pos.z);
          guideRings[idx].visible = true;
        }
      });
    }

    function updateManualUI() {
      const doneCount = manualSteps.filter((s) => wiredIds.has(s.id)).length;
      const total = manualSteps.length;
      const pct = Math.round((doneCount / total) * 100);

      if (progressBadge) progressBadge.textContent = `${doneCount} / ${total}`;
      if (progressFill) progressFill.style.width = `${pct}%`;
      if (warningCount) warningCount.textContent = `${doneCount}/${total}`;

      if (warningBanner) {
        if (assemblyMode === "manual" && doneCount < total) {
          warningBanner.classList.remove("hidden");
        } else {
          warningBanner.classList.add("hidden");
        }
      }

      const nextStep = getNextManualStep();
      if (activeStepTitle) {
        activeStepTitle.textContent = nextStep
          ? nextStep.title
          : "All 35 core joints connected! Click Start Simulation to test.";
      }

      if (checklistEl) {
        checklistEl.innerHTML = "";
        // Show only up to 2 upcoming joints below the active step (completed steps move out)
        const pendingSteps = manualSteps.filter((s) => !wiredIds.has(s.id));
        const upcomingTwo = pendingSteps.slice(1, 3);
        checklistEl.classList.toggle("hidden", upcomingTwo.length === 0);

        upcomingTwo.forEach((step) => {
          const stepNum = manualSteps.indexOf(step) + 1;
          const row = document.createElement("div");
          row.className = "check-row";
          row.innerHTML = `
            <span class="check-dot">${stepNum}</span>
            <span>${step.title}</span>
          `;
          row.addEventListener("click", () => {
            highlightPins(step.from, step.to);
            triggerFocusPins(step.from, step.to);
            const metaA = FW.PIN_METADATA[step.from];
            const metaB = FW.PIN_METADATA[step.to];
            setFeedback("info", `Locate green rings: <strong>${metaA ? metaA.label : step.from}</strong> ↔ <strong>${metaB ? metaB.label : step.to}</strong>`);
          });
          checklistEl.appendChild(row);
        });
      }

      wiringListeners.forEach((fn) => fn());
    }

    const wiringListeners = [];

    function handlePinClick(pinId) {
      if (assemblyMode !== "manual") return;

      const pObj = pinRegistry[pinId];
      if (!pObj) return;

      if (!selectedPinId) {
        selectedPinId = pinId;
        const pos = pObj.getWorldPos();
        selectRing.position.set(pos.x, pos.y + 0.055, pos.z);
        selectRing.visible = true;
        const meta = FW.PIN_METADATA[pinId];
        setFeedback("info", `Selected <strong>${meta ? meta.label : pinId}</strong>. Click its destination pin.`);
        return;
      }

      if (selectedPinId === pinId) {
        selectedPinId = null;
        selectRing.visible = false;
        setFeedback("info", "Selection cleared. Click any Pin A to start.");
        return;
      }

      const match = connections.find(
        (c) =>
          (c.from === selectedPinId && c.to === pinId) ||
          (c.to === selectedPinId && c.from === pinId)
      );

      if (match) {
        if (wiredIds.has(match.id)) {
          setFeedback("info", `Already connected: <strong>${match.title}</strong>.`);
        } else {
          addWire(match.id);
          highlightPins(null, null);
          setFeedback("success", `Connected: <strong>${match.title}</strong>`);
          updateManualUI();
          const next = getNextManualStep();
          if (next) {
            highlightPins(next.from, next.to);
            triggerFocusPins(next.from, next.to);
          }
        }
        selectedPinId = null;
        selectRing.visible = false;
      } else {
        const mA = FW.PIN_METADATA[selectedPinId];
        const mB = FW.PIN_METADATA[pinId];
        setFeedback(
          "warn",
          `No joint between <strong>${mA ? mA.label : selectedPinId}</strong> and <strong>${mB ? mB.label : pinId}</strong>. Check tooltip or click <em>Locate Pins</em>.`
        );
      }
    }

    function handleHover(hitResult, clientX, clientY) {
      if (hitResult && hitResult.pinId) {
        const pinId = hitResult.pinId;
        if (hoveredPinId !== pinId) {
          if (hoveredPinId && pinRegistry[hoveredPinId]) {
            pinRegistry[hoveredPinId].mesh.material.emissive.setHex(0x000000);
          }
          hoveredPinId = pinId;
          const p = pinRegistry[pinId];
          if (p) {
            p.mesh.material.emissive.setHex(0x0284c7);
            const pos = p.getWorldPos();
            hoverRing.position.set(pos.x, pos.y + 0.055, pos.z);
            hoverRing.visible = true;
          }
        }
        const meta = FW.PIN_METADATA[pinId] || { label: pinId, target: "" };
        tooltipNameEl.textContent = meta.label;
        tooltipTargetEl.textContent = meta.target;
        tooltipEl.style.left = `${clientX}px`;
        tooltipEl.style.top = `${clientY}px`;
        tooltipEl.classList.remove("hidden");
      } else if (hitResult && hitResult.faultAction) {
        clearHoverPinOnly();
        tooltipNameEl.textContent = hitResult.faultAction.label;
        tooltipTargetEl.textContent = "Click 3D tactile switch to inject / reset";
        tooltipEl.style.left = `${clientX}px`;
        tooltipEl.style.top = `${clientY}px`;
        tooltipEl.classList.remove("hidden");
      } else {
        clearHover();
      }
    }

    function clearHoverPinOnly() {
      if (hoveredPinId && pinRegistry[hoveredPinId]) {
        pinRegistry[hoveredPinId].mesh.material.emissive.setHex(0x000000);
      }
      hoveredPinId = null;
      hoverRing.visible = false;
    }

    function clearHover() {
      clearHoverPinOnly();
      tooltipEl.classList.add("hidden");
    }

    const btnHighlight = document.getElementById("btnHighlightStep");
    const btnAutoNext = document.getElementById("btnAutoWireNext");
    const btnResetWiring = document.getElementById("btnResetWiring");

    if (btnHighlight) {
      btnHighlight.addEventListener("click", () => {
        const next = getNextManualStep();
        if (next) {
          highlightPins(next.from, next.to);
          triggerFocusPins(next.from, next.to);
          const mA = FW.PIN_METADATA[next.from];
          const mB = FW.PIN_METADATA[next.to];
          setFeedback("info", `Locate green rings: <strong>${mA ? mA.label : next.from}</strong> ↔ <strong>${mB ? mB.label : next.to}</strong>`);
        }
      });
    }

    if (btnAutoNext) {
      btnAutoNext.addEventListener("click", () => {
        const next = getNextManualStep();
        if (next) {
          addWire(next.id);
          selectedPinId = null;
          selectRing.visible = false;
          setFeedback("success", `Connected: <strong>${next.title}</strong>`);
          updateManualUI();
          const upcoming = getNextManualStep();
          highlightPins(upcoming ? upcoming.from : null, upcoming ? upcoming.to : null);
          if (upcoming) triggerFocusPins(upcoming.from, upcoming.to);
        }
      });
    }

    if (btnResetWiring) {
      btnResetWiring.addEventListener("click", () => {
        clearAll();
        const firstStep = getNextManualStep();
        if (firstStep) {
          highlightPins(firstStep.from, firstStep.to);
          triggerFocusPins(firstStep.from, firstStep.to);
        }
      });
    }

    function animatePulse(timeSec) {
      const pulse = 1 + 0.16 * Math.sin(timeSec * 5.0);
      guideRings.forEach((r) => {
        if (r.visible) r.scale.set(pulse, pulse, 1);
      });
      if (selectRing.visible) {
        selectRing.scale.set(pulse, pulse, 1);
      }
    }

    return {
      setMode,
      setSwitchWiringVisible,
      isSwitchWiringVisible: () => switchWiringVisible,
      populateAll,
      clearAll,
      handlePinClick,
      handleHover,
      clearHover,
      isCircuitReady,
      animatePulse,
      getNextManualStep,
      setOnFocusPins: (cb) => { focusPinsHandler = cb; },
      setOnWiringChanged: (cb) => { if (typeof cb === "function") wiringListeners.push(cb); }
    };
  }

  FW.createWireManager = createWireManager;
})(window.FeederWorkbench);
