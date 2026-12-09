/* ==========================================================================
   app.js — Hero Scroll, Balanced Studio Lighting, Switch Wiring & SCADA Drawer
   ========================================================================== */

window.FeederWorkbench = window.FeederWorkbench || {};

(function (FW) {
  function resetScrollToHero() {
    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }
    if (window.location.hash) {
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    document.documentElement.scrollTop = 0;
    if (document.body) document.body.scrollTop = 0;
    try {
      window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    } catch (_e) {
      window.scrollTo(0, 0);
    }
  }

  resetScrollToHero();
  window.addEventListener("load", resetScrollToHero);
  window.addEventListener("pageshow", resetScrollToHero);

  function initApp() {
    resetScrollToHero();
    const canvas = document.getElementById("workbenchCanvas");
    if (!canvas || typeof THREE === "undefined") return;

    // 0. Hero Smooth-Scroll CTA
    const btnOpenWorkbench = document.getElementById("btnOpenWorkbench");
    const workbenchSection = document.getElementById("workbenchSection");
    const scadaAnalyticsSection = document.getElementById("scada-analytics");
    const btnJumpAnalytics = document.getElementById("btnJumpAnalytics");
    const btnBackToWorkbench = document.getElementById("btnBackToWorkbench");

    if (btnOpenWorkbench && workbenchSection) {
      btnOpenWorkbench.addEventListener("click", () => {
        workbenchSection.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    if (btnJumpAnalytics && scadaAnalyticsSection) {
      btnJumpAnalytics.addEventListener("click", () => {
        scadaAnalyticsSection.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
    if (btnBackToWorkbench && workbenchSection) {
      btnBackToWorkbench.addEventListener("click", () => {
        workbenchSection.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }

    // 1. Scene & Renderer
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f15);

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.outputEncoding = THREE.sRGBEncoding;

    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 120);
    const DEFAULT_CAM_POS = new THREE.Vector3(0.4, 10.6, 12.6);
    const DEFAULT_TARGET = new THREE.Vector3(0, 0.4, 0.2);
    camera.position.copy(DEFAULT_CAM_POS);

    // 2. OrbitControls
    const controls = new THREE.OrbitControls(camera, canvas);
    controls.target.copy(DEFAULT_TARGET);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 2.2;
    controls.maxDistance = 26;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.update();

    // 3. Balanced, Low-Glare Studio Lighting & Workbench Grid (~0.85 intensity)
    const hemiLight = new THREE.HemisphereLight(0xcbd5e1, 0x1e293b, 0.65);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xf8fafc, 0.85);
    keyLight.position.set(7.5, 14.0, 9.0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 38;
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 10;
    keyLight.shadow.camera.bottom = -10;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.28);
    rimLight.position.set(-9, 7, -8);
    scene.add(rimLight);

    let gridHelper = new THREE.GridHelper(32, 32, 0x334155, 0x161d29);
    gridHelper.position.y = -0.138;
    gridHelper.material.opacity = 0.40;
    gridHelper.material.transparent = true;
    scene.add(gridHelper);

    // 4. Build Hardware, Wire Manager, Analytics, Simulator & Code View
    const hardware = FW.buildHardwareScene(scene);
    const wireManager = FW.createWireManager(scene, hardware);
    const analytics = FW.createScadaAnalytics ? FW.createScadaAnalytics() : null;
    const simulator = FW.createSimulator(hardware, wireManager, analytics);
    FW.initEsp32CodeView();

    // Start in Auto-Assemble mode (switch wiring included)
    wireManager.setMode("auto");

    // 5. Camera Presets & Smooth Tweening
    const CAMERA_PRESETS = {
      overview:     { pos: new THREE.Vector3(0.4, 10.6, 12.6),  target: new THREE.Vector3(0.0, 0.4, 0.2) },
      control:      { pos: new THREE.Vector3(1.1, 4.8, 5.2),    target: new THREE.Vector3(1.1, 0.3, 0.5) },
      sensing:      { pos: new THREE.Vector3(-4.2, 5.1, 5.4),   target: new THREE.Vector3(-4.5, 0.3, 0.3) },
      transformers: { pos: new THREE.Vector3(-3.0, 4.7, 4.8),   target: new THREE.Vector3(-6.0, 0.25, 0.0) },
      towers:       { pos: new THREE.Vector3(0.0, 4.9, 2.4),    target: new THREE.Vector3(0.0, 1.9, -3.45) },
      faults:       { pos: new THREE.Vector3(1.2, 3.6, 7.6),    target: new THREE.Vector3(1.1, 0.25, 3.95) }
    };

    let camTween = null;
    function focusCamera(presetKey) {
      const p = CAMERA_PRESETS[presetKey] || CAMERA_PRESETS.overview;
      camTween = {
        startPos: camera.position.clone(),
        endPos: p.pos.clone(),
        startTarget: controls.target.clone(),
        endTarget: p.target.clone(),
        t: 0
      };
      document.querySelectorAll(".hud-chip[data-cam]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.cam === presetKey);
      });
    }

    // Tight pin-to-pin camera focus shifted slightly left so active pins sit in clear center-right area
    function focusOnPins(pinIdA, pinIdB) {
      const pA = hardware.pinRegistry[pinIdA];
      const pB = hardware.pinRegistry[pinIdB];
      if (!pA || !pB) return;

      const posA = pA.getWorldPos();
      const posB = pB.getWorldPos();
      const mid = posA.clone().add(posB).multiplyScalar(0.5);
      const span = posA.distanceTo(posB);
      const dist = Math.max(2.6, Math.min(6.6, span * 1.5 + 1.9));

      const viewOffset = new THREE.Vector3(0.32, 0.88, 0.92).normalize().multiplyScalar(dist);
      const viewDir = viewOffset.clone().negate().normalize();
      const camRight = new THREE.Vector3().crossVectors(viewDir, new THREE.Vector3(0, 1, 0)).normalize();

      // Shift camera target slightly left so both pins stay right of the 305px left-side guide card
      const leftShift = Math.max(dist * 0.22, span * 0.14);
      const target = mid.clone().addScaledVector(camRight, -leftShift);
      const endPos = target.clone().add(viewOffset);

      camTween = {
        startPos: camera.position.clone(),
        endPos,
        startTarget: controls.target.clone(),
        endTarget: target,
        t: 0
      };
      document.querySelectorAll(".hud-chip[data-cam]").forEach((btn) => {
        btn.classList.remove("active");
      });
    }

    wireManager.setOnFocusPins(focusOnPins);

    document.querySelectorAll(".hud-chip[data-cam]").forEach((btn) => {
      btn.addEventListener("click", () => focusCamera(btn.dataset.cam));
    });

    const btnCamReset = document.getElementById("btnCameraReset");
    if (btnCamReset) {
      btnCamReset.addEventListener("click", () => focusCamera("overview"));
    }

    // Show Switch Wiring Toggle Button
    const btnShowSwitchWiring = document.getElementById("btnShowSwitchWiring");
    if (btnShowSwitchWiring) {
      btnShowSwitchWiring.addEventListener("click", () => {
        const nextVis = !wireManager.isSwitchWiringVisible();
        wireManager.setSwitchWiringVisible(nextVis);
        renderer.shadowMap.needsUpdate = true;
        if (nextVis) {
          focusCamera("faults");
        }
      });
    }

    // 6. Collapsible Right-Side Web SCADA Drawer ("Start Simulation")
    const viewWorkbench = document.getElementById("viewWorkbench");
    const scadaPanel = document.getElementById("scadaPanel");
    const btnStartSim = document.getElementById("btnStartSimulation");
    const simLaunchLabel = document.getElementById("simLaunchLabel");
    const btnCloseScada = document.getElementById("btnCloseScada");

    let scadaOpen = false;
    function setScadaOpen(open) {
      scadaOpen = Boolean(open);
      if (viewWorkbench) {
        viewWorkbench.classList.toggle("scada-collapsed", !scadaOpen);
      }
      if (scadaPanel) {
        scadaPanel.setAttribute("aria-hidden", String(!scadaOpen));
      }
      if (btnStartSim) {
        btnStartSim.classList.toggle("active", scadaOpen);
      }
      if (simLaunchLabel) {
        simLaunchLabel.textContent = scadaOpen ? "Close SCADA" : "Start Simulation";
      }
      setTimeout(resizeRenderer, 300);
    }

    if (btnStartSim) {
      btnStartSim.addEventListener("click", () => {
        switchView("workbench");
        setScadaOpen(!scadaOpen);
      });
    }
    if (btnCloseScada) {
      btnCloseScada.addEventListener("click", () => setScadaOpen(false));
    }

    // 7. Raycasting for Hover Tooltips, Manual Pin Clicks & 3D Fault Buttons
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    function updatePointerNDC(ev) {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    }

    function pickInteractive(ev) {
      updatePointerNDC(ev);
      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(hardware.root.children, true);
      for (let i = 0; i < intersects.length; i++) {
        const obj = intersects[i].object;
        if (obj.userData && obj.userData.pinId) {
          return { pinId: obj.userData.pinId };
        }
        if (obj.userData && obj.userData.faultAction) {
          return { faultAction: obj.userData.faultAction };
        }
      }
      return null;
    }

    // Throttle pointermove raycasting via requestAnimationFrame
    let pendingHoverEv = null;
    let hoverRafPending = false;

    canvas.addEventListener("pointermove", (ev) => {
      pendingHoverEv = ev;
      if (hoverRafPending) return;
      hoverRafPending = true;
      requestAnimationFrame(() => {
        hoverRafPending = false;
        if (!pendingHoverEv) return;
        const latestEv = pendingHoverEv;
        pendingHoverEv = null;
        const hit = pickInteractive(latestEv);
        if (hit) {
          canvas.style.cursor = "pointer";
          wireManager.handleHover(hit, latestEv.clientX, latestEv.clientY);
        } else {
          canvas.style.cursor = "grab";
          wireManager.clearHover();
        }
      });
    });

    canvas.addEventListener("pointerleave", () => {
      pendingHoverEv = null;
      wireManager.clearHover();
    });

    canvas.addEventListener("pointerdown", (ev) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
    });

    canvas.addEventListener("pointerup", (ev) => {
      const dx = ev.clientX - pointerDownPos.x;
      const dy = ev.clientY - pointerDownPos.y;
      if (Math.hypot(dx, dy) > 6) return;

      const hit = pickInteractive(ev);
      if (!hit) return;

      if (hit.pinId) {
        wireManager.handlePinClick(hit.pinId);
      } else if (hit.faultAction) {
        const { faultType, distanceKm } = hit.faultAction;
        if (!scadaOpen) setScadaOpen(true);
        simulator.triggerFault(faultType, distanceKm, true);
      }
    });

    // 8. Header View Switcher (01 3D Workbench | 02 ESP32 Reference Code)
    const viewCode = document.getElementById("viewCode");
    const btnViewWorkbench = document.getElementById("btnViewWorkbench");
    const btnViewCode = document.getElementById("btnViewCode");
    const assemblyControlGroup = document.getElementById("assemblyControlGroup");

    let activeView = "workbench";
    let isCanvasInView = false;
    let rafId = null;

    function switchView(target) {
      activeView = target;
      const isWorkbench = target === "workbench";
      viewWorkbench.classList.toggle("active", isWorkbench);
      viewCode.classList.toggle("active", !isWorkbench);
      btnViewWorkbench.classList.toggle("active", isWorkbench);
      btnViewCode.classList.toggle("active", !isWorkbench);
      btnViewWorkbench.setAttribute("aria-selected", String(isWorkbench));
      btnViewCode.setAttribute("aria-selected", String(!isWorkbench));
      if (assemblyControlGroup) {
        assemblyControlGroup.style.opacity = isWorkbench ? "1" : "0.45";
        assemblyControlGroup.style.pointerEvents = isWorkbench ? "auto" : "none";
      }
      if (btnCamReset) {
        btnCamReset.style.opacity = isWorkbench ? "1" : "0.45";
        btnCamReset.style.pointerEvents = isWorkbench ? "auto" : "none";
      }
      if (isWorkbench) {
        resizeRenderer();
        ensureRenderLoop();
      } else {
        stopRenderLoop();
      }
    }

    btnViewWorkbench.addEventListener("click", () => switchView("workbench"));
    btnViewCode.addEventListener("click", () => switchView("code"));

    // 9. Assembly Mode Switch (Auto-Assemble | Manual Wiring)
    const btnModeAuto = document.getElementById("btnModeAuto");
    const btnModeManual = document.getElementById("btnModeManual");

    function setAssemblyMode(mode) {
      btnModeAuto.classList.toggle("active", mode === "auto");
      btnModeManual.classList.toggle("active", mode === "manual");
      wireManager.setMode(mode);
      renderer.shadowMap.needsUpdate = true;

      if (mode === "manual") {
        // Collapse SCADA drawer for full-width wiring & zoom tightly onto the active transformer pins
        setScadaOpen(false);
        const firstStep = wireManager.getNextManualStep();
        if (firstStep) {
          focusOnPins(firstStep.from, firstStep.to);
        } else {
          focusCamera("transformers");
        }
      } else {
        focusCamera("overview");
      }
    }

    btnModeAuto.addEventListener("click", () => setAssemblyMode("auto"));
    btnModeManual.addEventListener("click", () => setAssemblyMode("manual"));

    // 10. Dark / Light Theme Toggle (balanced studio intensities ~0.85)
    const btnTheme = document.getElementById("btnThemeToggle");
    const themeLabel = document.getElementById("themeLabel");
    let currentTheme = "dark";

    function applyTheme(theme) {
      currentTheme = theme;
      document.documentElement.setAttribute("data-theme", theme);
      if (themeLabel) themeLabel.textContent = theme === "dark" ? "Dark" : "Light";

      const isDark = theme === "dark";
      scene.background = new THREE.Color(isDark ? 0x0b0f15 : 0xe8edf4);
      hemiLight.intensity = isDark ? 0.65 : 0.85;
      keyLight.intensity = isDark ? 0.85 : 0.90;
      rimLight.intensity = isDark ? 0.28 : 0.20;

      if (hardware.dynamicRefs.tableMat) {
        hardware.dynamicRefs.tableMat.color.setHex(isDark ? 0x0d1117 : 0xd8dee9);
      }

      scene.remove(gridHelper);
      gridHelper = new THREE.GridHelper(
        32,
        32,
        isDark ? 0x334155 : 0x94a3b8,
        isDark ? 0x161d29 : 0xcbd5e1
      );
      gridHelper.position.y = -0.138;
      gridHelper.material.opacity = isDark ? 0.40 : 0.50;
      gridHelper.material.transparent = true;
      scene.add(gridHelper);
    }

    if (btnTheme) {
      btnTheme.addEventListener("click", () => {
        applyTheme(currentTheme === "dark" ? "light" : "dark");
      });
    }

    // 11. Wire Legend Toggle
    const legendBtn = document.getElementById("btnLegendToggle");
    const legendCard = document.getElementById("wireLegendCard");
    const closeLegendBtn = document.getElementById("btnCloseLegend");

    if (legendBtn && legendCard) {
      legendBtn.addEventListener("click", () => {
        legendCard.classList.toggle("hidden");
        legendBtn.classList.toggle("active", !legendCard.classList.contains("hidden"));
      });
    }
    if (closeLegendBtn && legendCard) {
      closeLegendBtn.addEventListener("click", () => {
        legendCard.classList.add("hidden");
        if (legendBtn) legendBtn.classList.remove("active");
      });
    }

    // 12. Resize Handler
    function resizeRenderer() {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = parent.clientWidth;
      const h = parent.clientHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    }
    window.addEventListener("resize", resizeRenderer);
    if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
      new ResizeObserver(resizeRenderer).observe(canvas.parentElement);
    }
    resizeRenderer();

    // 13. Visibility-Aware Render Loop (pauses when scrolled off-screen behind hero)
    const clock = new THREE.Clock();

    function shouldRender() {
      return isCanvasInView && activeView === "workbench" && !document.hidden;
    }

    function stopRenderLoop() {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    }

    function ensureRenderLoop() {
      if (rafId === null && shouldRender()) {
        clock.getDelta();
        rafId = requestAnimationFrame(animate);
      }
    }

    function animate() {
      if (!shouldRender()) {
        rafId = null;
        return;
      }
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      if (camTween) {
        camTween.t = Math.min(1, camTween.t + dt * 2.8);
        const ease = 1 - Math.pow(1 - camTween.t, 3);
        camera.position.lerpVectors(camTween.startPos, camTween.endPos, ease);
        controls.target.lerpVectors(camTween.startTarget, camTween.endTarget, ease);
        if (camTween.t >= 1) camTween = null;
      }

      controls.update();
      wireManager.animatePulse(elapsed);
      simulator.updateAnimation(elapsed);
      renderer.render(scene, camera);
    }

    // Observe when the 3D workbench is visible in viewport
    if (typeof IntersectionObserver !== "undefined" && workbenchSection) {
      const visObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          isCanvasInView = Boolean(entry && entry.isIntersecting);
          if (isCanvasInView) {
            resizeRenderer();
            renderer.shadowMap.needsUpdate = true;
            ensureRenderLoop();
          } else {
            stopRenderLoop();
          }
        },
        { threshold: 0.05 }
      );
      visObserver.observe(workbenchSection);
    } else {
      isCanvasInView = true;
      ensureRenderLoop();
    }

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopRenderLoop();
      } else {
        ensureRenderLoop();
      }
    });

    // Trigger shadow update when manual wires change
    wireManager.setOnWiringChanged(() => {
      renderer.shadowMap.needsUpdate = true;
    });
  }

  document.addEventListener("DOMContentLoaded", initApp);
})(window.FeederWorkbench);
