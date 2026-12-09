/* ==========================================================================
   hardwareModels.js — Procedural 3D Hardware Prototype on Dark Matte Workbench
   Visuals & pinouts modeled directly from ./assets/ reference hardware
   ========================================================================== */

window.FeederWorkbench = window.FeederWorkbench || {};

(function (FW) {
  const BOARD_Y = 0.14; // Top surface of matte workbench baseplate

  // Helper: create crisp CanvasTexture for silkscreen labels, placards, woodgrain
  function makeCanvasTexture(width, height, drawFn, anisotropy = 4) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    drawFn(ctx, width, height);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = anisotropy;
    tex.needsUpdate = true;
    return { tex, canvas, ctx };
  }

  // Dark Matte Walnut / Charcoal-Slate Anti-Static Workbench Texture (Zero Glare)
  function createDarkWorkbenchTexture() {
    return makeCanvasTexture(1024, 680, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, "#1e232a");
      grad.addColorStop(0.5, "#232120");
      grad.addColorStop(1, "#2b231d");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Subtle dark walnut / matte anti-static grain fibers
      for (let i = 0; i < 420; i++) {
        const y = Math.random() * h;
        const alpha = 0.03 + Math.random() * 0.05;
        ctx.strokeStyle = i % 2 === 0 ? `rgba(12, 14, 18, ${alpha})` : `rgba(88, 72, 58, ${alpha})`;
        ctx.lineWidth = 0.8 + Math.random() * 2.0;
        ctx.beginPath();
        ctx.moveTo(0, y);
        const amp = 3 + Math.random() * 8;
        for (let x = 0; x <= w; x += 64) {
          ctx.lineTo(x, y + Math.sin(x * 0.01 + i) * amp);
        }
        ctx.stroke();
      }

      // Crisp low-glare ESD mat zone silkscreen markings
      ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(24, 24, w - 48, 170);   // Back Overhead Line Zone
      ctx.strokeRect(24, 210, 320, 330);     // Left Power & Sensing
      ctx.strokeRect(360, 210, 410, 330);    // Center Control & Alert
      ctx.strokeRect(786, 210, 214, 330);    // Right Load Bank
      ctx.strokeRect(190, 554, 610, 102);    // Front Fault Panels
      ctx.setLineDash([]);

      ctx.fillStyle = "rgba(203, 213, 225, 0.56)";
      ctx.font = "bold 15px Segoe UI, sans-serif";
      ctx.fillText("OVERHEAD 3-PHASE FEEDER (2 km / 4 km / 6 km)", 40, 48);
      ctx.fillText("POWER & SENSING", 40, 234);
      ctx.fillText("CONTROL & LOCAL ALERT", 378, 234);
      ctx.fillText("12V STAR LOAD", 804, 234);
      ctx.fillText("FRONT FAULT INJECTION SWITCH PANELS", 206, 576);
    }).tex;
  }

  // Label plate mesh helper
  function createLabelPlate(text, w, h, bg = "#0f172a", fg = "#f8fafc", fontSize = 26) {
    const { tex } = makeCanvasTexture(256, 72, (ctx, cw, ch) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, cw, ch);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, cw - 4, ch - 4);
      ctx.fillStyle = fg;
      ctx.font = `bold ${fontSize}px Consolas, monospace`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, cw / 2, ch / 2);
    });
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0.08 });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.rotation.x = -Math.PI / 2;
    return mesh;
  }

  // Register an interactive pin / screw terminal
  function addPin(parent, pinRegistry, pinId, x, y, z, opts = {}) {
    const type = opts.type || "header";
    const radius = opts.radius || (type === "screw" ? 0.044 : 0.032);
    const height = opts.height || (type === "screw" ? 0.07 : 0.14);
    const baseColor = opts.color || (type === "screw" ? 0xd4af37 : 0xfbbf24);

    const geo = type === "screw"
      ? new THREE.CylinderGeometry(radius, radius, height, 14)
      : new THREE.CylinderGeometry(radius * 0.65, radius * 0.65, height, 10);

    const mat = new THREE.MeshStandardMaterial({
      color: baseColor,
      metalness: 0.82,
      roughness: 0.25
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);

    // Generous invisible hit proxy for effortless hovering/clicking
    const hitGeo = new THREE.SphereGeometry(opts.hitRadius || 0.075, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.userData.pinId = pinId;
    mesh.add(hitMesh);

    mesh.userData.pinId = pinId;
    parent.add(mesh);

    pinRegistry[pinId] = {
      id: pinId,
      mesh,
      hitMesh,
      baseColor,
      normal: opts.normal || new THREE.Vector3(0, 1, 0),
      getWorldPos: () => {
        const v = new THREE.Vector3();
        mesh.getWorldPosition(v);
        return v;
      }
    };
    return mesh;
  }

  // Procedural 2.2 Ω Green Wire-Wound Resistor (matching resistor.png.png)
  function createPowerResistorMesh(length = 0.62, radius = 0.095, labelText = "2.2Ω") {
    const group = new THREE.Group();

    const { tex } = makeCanvasTexture(256, 96, (ctx, w, h) => {
      ctx.fillStyle = "#2d7a47";
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(0,0,0,0.14)";
      for (let x = 0; x < w; x += 10) {
        ctx.fillRect(x, 0, 3, h);
      }
      ctx.fillStyle = "#ecfdf5";
      ctx.font = "bold 28px Consolas, monospace";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(labelText, w / 2, h / 2);
    });

    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius, length, 18),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.06 })
    );
    body.rotation.z = Math.PI / 2;
    body.castShadow = true;
    group.add(body);

    const cerMat = new THREE.MeshStandardMaterial({ color: 0xd6d3c9, roughness: 0.72 });
    [-1, 1].forEach((side) => {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.85, radius * 0.85, 0.06, 16), cerMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.x = side * (length / 2 + 0.02);
      group.add(cap);

      const lug = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.02, 0.07),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.28 })
      );
      lug.position.set(side * (length / 2 + 0.09), 0, 0);
      group.add(lug);
    });

    return group;
  }

  // Procedural Axial Resistor (220 Ω or 10 Ω)
  function createAxialResistor(length = 0.28, radius = 0.036, bodyColor = 0xd6b88d, bands = [0xdc2626, 0xdc2626, 0x78350f, 0xd4af37]) {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.48 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 12), bodyMat);
    body.rotation.z = Math.PI / 2;
    group.add(body);

    const offsets = [-0.07, -0.025, 0.02, 0.075];
    bands.forEach((col, idx) => {
      const band = new THREE.Mesh(
        new THREE.CylinderGeometry(radius * 1.04, radius * 1.04, 0.022, 12),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.38 })
      );
      band.rotation.z = Math.PI / 2;
      band.position.x = offsets[idx];
      group.add(band);
    });

    const leadMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.22 });
    const lead = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, length + 0.22, 8), leadMat);
    lead.rotation.z = Math.PI / 2;
    group.add(lead);

    return group;
  }

  // Procedural 4-Pin Tactile Push Button (matching switch.png.png)
  function createTactileButton(faultType, distanceKm, label, faultButtonRegistry) {
    const group = new THREE.Group();

    const base = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.08, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.62 })
    );
    base.position.y = 0.04;
    base.castShadow = true;
    group.add(base);

    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.02, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8, roughness: 0.32 })
    );
    plate.position.y = 0.085;
    group.add(plate);

    const rivetMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5 });
    [[-0.08, -0.08], [0.08, -0.08], [-0.08, 0.08], [0.08, 0.08]].forEach(([rx, rz]) => {
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 8), rivetMat);
      r.position.set(rx, 0.09, rz);
      group.add(r);
    });

    const capColor = faultType === "HEALTHY" ? 0x10b981 : 0x0f172a;
    const plunger = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.072, 0.085, 16),
      new THREE.MeshStandardMaterial({ color: capColor, roughness: 0.45 })
    );
    plunger.position.y = 0.125;
    plunger.userData.faultAction = { faultType, distanceKm, label };
    base.userData.faultAction = { faultType, distanceKm, label };
    plate.userData.faultAction = { faultType, distanceKm, label };
    group.add(plunger);

    const legMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.25 });
    [[-0.12, -0.07], [-0.12, 0.07], [0.12, -0.07], [0.12, 0.07]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.022), legMat);
      leg.position.set(lx, 0.02, lz);
      group.add(leg);
    });

    faultButtonRegistry.push({
      faultType,
      distanceKm,
      label,
      plunger,
      restY: 0.125,
      pressedY: 0.095,
      baseColor: capColor
    });

    return group;
  }

  // Build Complete 3D Workbench Hardware Scene
  function buildHardwareScene(scene) {
    const root = new THREE.Group();
    scene.add(root);

    const pinRegistry = {};
    const faultButtonRegistry = [];
    const dynamicRefs = {
      bulbs: {},
      leds: {},
      relayLeds: {},
      towerFaultIndicators: {},
      lcd: null
    };

    // 1. DARK STUDIO TABLE + MATTE WALNUT/CHARCOAL WORKBENCH BASEPLATE
    const tableGeo = new THREE.BoxGeometry(28, 0.6, 18);
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x0d1117, roughness: 0.92, metalness: 0.04 });
    const table = new THREE.Mesh(tableGeo, tableMat);
    table.position.set(0, -0.44, 0);
    table.receiveShadow = true;
    root.add(table);
    dynamicRefs.tableMat = tableMat;

    const boardGeo = new THREE.BoxGeometry(16.0, 0.28, 10.6);
    const boardTex = createDarkWorkbenchTexture();
    const boardSideMat = new THREE.MeshStandardMaterial({ color: 0x161a20, roughness: 0.85 });
    const boardTopMat = new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.86, metalness: 0.04 });
    const workbenchBoard = new THREE.Mesh(boardGeo, [
      boardSideMat, boardSideMat, boardTopMat, boardSideMat, boardSideMat, boardSideMat
    ]);
    workbenchBoard.position.set(0, 0, 0);
    workbenchBoard.receiveShadow = true;
    workbenchBoard.castShadow = true;
    root.add(workbenchBoard);

    // 4 Brass Corner Mounting Standoffs
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.82, roughness: 0.25 });
    [[-7.65, -4.95], [7.65, -4.95], [-7.65, 4.95], [7.65, 4.95]].forEach(([cx, cz]) => {
      const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 6), brassMat);
      nut.position.set(cx, BOARD_Y + 0.03, cz);
      root.add(nut);
    });

    // 2. BACK OVERHEAD LINE & 3 LATTICE TOWERS (2 km, 4 km, 6 km) + SENDING GANTRY
    const towerGroup = new THREE.Group();
    root.add(towerGroup);

    const towerMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.28 });
    const insulatorMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.18 });

    // Sending-end Gantry at x = -5.4, z = -3.45
    const gantry = new THREE.Group();
    gantry.position.set(-5.4, BOARD_Y, -3.45);
    towerGroup.add(gantry);
    [-0.55, 0.55].forEach((gz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.55, 0.11), towerMat);
      post.position.set(0, 1.275, gz);
      post.castShadow = true;
      gantry.add(post);
    });
    const gantryBar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.65), towerMat);
    gantryBar.position.set(0, 2.5, 0);
    gantry.add(gantryBar);
    const gantryLabel = createLabelPlate("0 km FEED", 0.9, 0.26, "#0f172a", "#38bdf8", 24);
    gantryLabel.position.set(0, 0.02, 1.02);
    gantry.add(gantryLabel);

    const feedTermBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.20, 1.25),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 })
    );
    feedTermBlock.position.set(0, 0.10, 0);
    gantry.add(feedTermBlock);

    const phaseOffsetsZ = [-0.42, 0.0, 0.42];
    const phaseColors = [0xdc2626, 0xeab308, 0x2563eb];
    const feedPinIds = ["TOWER_FEED_R", "TOWER_FEED_Y", "TOWER_FEED_B"];
    phaseOffsetsZ.forEach((pz, i) => {
      addPin(gantry, pinRegistry, feedPinIds[i], 0, 0.21, pz, { type: "screw", color: phaseColors[i] });
      const riser = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.018, 2.35, 8),
        new THREE.MeshStandardMaterial({ color: phaseColors[i], roughness: 0.42 })
      );
      riser.position.set(0.05, 1.35, pz);
      gantry.add(riser);
    });

    // Build 3 Tall White Lattice Towers at 2 km, 4 km, 6 km + Base Phase Tap Terminals
    const towerSpecs = [
      { km: 2, x: -2.0, tapPrefix: "TOWER_2KM_TAP" },
      { km: 4, x: 1.5,  tapPrefix: "TOWER_4KM_TAP" },
      { km: 6, x: 5.0,  tapPrefix: "TOWER_6KM_TAP" }
    ];

    towerSpecs.forEach((spec) => {
      const t = new THREE.Group();
      t.position.set(spec.x, BOARD_Y, -3.45);
      towerGroup.add(t);

      const tBase = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.75), towerMat);
      tBase.position.y = 0.03;
      t.add(tBase);

      const legOffsets = [
        [-0.28, -0.28, -0.09, -0.09],
        [0.28, -0.28, 0.09, -0.09],
        [-0.28, 0.28, -0.09, 0.09],
        [0.28, 0.28, 0.09, 0.09]
      ];
      const hTower = 2.95;
      legOffsets.forEach(([bx, bz, tx, tz]) => {
        const start = new THREE.Vector3(bx, 0.05, bz);
        const end = new THREE.Vector3(tx, hTower, tz);
        const dir = end.clone().sub(start);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.034, dir.length(), 8), towerMat);
        leg.position.copy(start).add(dir.clone().multiplyScalar(0.5));
        leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
        leg.castShadow = true;
        t.add(leg);
      });

      const tiers = 5;
      for (let i = 0; i < tiers; i++) {
        const y0 = 0.2 + i * 0.52;
        const y1 = y0 + 0.52;
        const w0 = THREE.MathUtils.lerp(0.54, 0.20, i / tiers);
        const w1 = THREE.MathUtils.lerp(0.54, 0.20, (i + 1) / tiers);

        const ring = new THREE.Mesh(new THREE.BoxGeometry(w0, 0.024, w0), towerMat);
        ring.position.y = y0;
        t.add(ring);

        [-1, 1].forEach((side) => {
          const pA = new THREE.Vector3(-w0 / 2, y0, side * (w0 / 2));
          const pB = new THREE.Vector3(w1 / 2, y1, side * (w1 / 2));
          const d1 = pB.clone().sub(pA);
          const brace1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, d1.length(), 6), towerMat);
          brace1.position.copy(pA).add(d1.clone().multiplyScalar(0.5));
          brace1.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d1.normalize());
          t.add(brace1);
        });
      }

      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 1.55), towerMat);
      arm.position.set(0, 2.52, 0);
      arm.castShadow = true;
      t.add(arm);

      const peak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.36, 4), towerMat);
      peak.position.y = hTower + 0.14;
      peak.rotation.y = Math.PI / 4;
      t.add(peak);

      phaseOffsetsZ.forEach((pz) => {
        const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.14, 12), insulatorMat);
        ins.position.set(0, 2.44, pz);
        t.add(ins);
      });

      const placard = createLabelPlate(`${spec.km} km`, 0.72, 0.24, "#0f172a", "#f8fafc", 30);
      placard.position.set(0, 0.02, 0.62);
      t.add(placard);

      // Tower Tap Terminal Strip (R, Y, B) at front base for Switch Fault Injection Wires
      const tapStrip = new THREE.Mesh(
        new THREE.BoxGeometry(0.68, 0.14, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 })
      );
      tapStrip.position.set(0, 0.07, 0.90);
      t.add(tapStrip);

      const tapPhases = ["R", "Y", "B"];
      tapPhases.forEach((ph, pIdx) => {
        const tx = -0.20 + pIdx * 0.20;
        addPin(t, pinRegistry, `${spec.tapPrefix}_${ph}`, tx, 0.15, 0.90, {
          type: "screw",
          color: phaseColors[pIdx],
          radius: 0.036
        });
        // Fine vertical tap dropper from crossarm insulator down to tap terminal
        const tapDrop = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 2.42, phaseOffsetsZ[pIdx]),
          new THREE.Vector3(tx * 0.6, 1.3, 0.45),
          new THREE.Vector3(tx, 0.16, 0.90)
        ]);
        t.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(tapDrop, 12, 0.011, 6, false),
            new THREE.MeshStandardMaterial({ color: phaseColors[pIdx], roughness: 0.5 })
          )
        );
      });

      // Fault Hotspot Indicator Sphere
      const faultOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0xff3b30, transparent: true, opacity: 0.0 })
      );
      faultOrb.position.set(0, 2.55, 0);
      t.add(faultOrb);
      dynamicRefs.towerFaultIndicators[spec.km] = faultOrb;
    });

    // Receiving End Terminal Block at 6 km Tower Base (x = 5.55, z = -3.45)
    const endTermGroup = new THREE.Group();
    endTermGroup.position.set(5.55, BOARD_Y, -3.45);
    towerGroup.add(endTermGroup);
    const endBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.20, 1.25),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 })
    );
    endBlock.position.y = 0.10;
    endTermGroup.add(endBlock);
    const endPinIds = ["TOWER_END_R", "TOWER_END_Y", "TOWER_END_B"];
    phaseOffsetsZ.forEach((pz, i) => {
      addPin(endTermGroup, pinRegistry, endPinIds[i], 0, 0.21, pz, { type: "screw", color: phaseColors[i] });
      const dropStart = new THREE.Vector3(5.0, BOARD_Y + 2.44, -3.45 + pz);
      const dropEnd = new THREE.Vector3(5.55, BOARD_Y + 0.21, -3.45 + pz);
      const curve = new THREE.CatmullRomCurve3([
        dropStart,
        new THREE.Vector3(5.38, BOARD_Y + 1.5, -3.45 + pz),
        dropEnd
      ]);
      const dropWire = new THREE.Mesh(
        new THREE.TubeGeometry(curve, 12, 0.02, 8, false),
        new THREE.MeshStandardMaterial({ color: phaseColors[i], roughness: 0.45 })
      );
      towerGroup.add(dropWire);
    });

    // Overhead R, Y, B Phase Wires with 2.2 Ω Green Wire-Wound Resistors in Series per Span
    const spanXs = [-5.4, -2.0, 1.5, 5.0];
    for (let s = 0; s < spanXs.length - 1; s++) {
      const x1 = spanXs[s];
      const x2 = spanXs[s + 1];
      const midX = (x1 + x2) / 2;

      phaseOffsetsZ.forEach((pz, pIdx) => {
        const zWorld = -3.45 + pz;
        const yArm = BOARD_Y + 2.44;
        const wireMat = new THREE.MeshStandardMaterial({ color: phaseColors[pIdx], roughness: 0.45 });

        const c1 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(x1, yArm, zWorld),
          new THREE.Vector3((x1 + midX - 0.36) / 2, yArm - 0.08, zWorld),
          new THREE.Vector3(midX - 0.36, yArm - 0.03, zWorld)
        ]);
        towerGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c1, 14, 0.02, 8, false), wireMat));

        const res = createPowerResistorMesh(0.56, 0.075, "2.2Ω");
        res.position.set(midX, yArm - 0.03, zWorld);
        towerGroup.add(res);

        const c2 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(midX + 0.36, yArm - 0.03, zWorld),
          new THREE.Vector3((midX + 0.36 + x2) / 2, yArm - 0.08, zWorld),
          new THREE.Vector3(x2, yArm, zWorld)
        ]);
        towerGroup.add(new THREE.Mesh(new THREE.TubeGeometry(c2, 14, 0.02, 8, false), wireMat));
      });
    }

    // 3. LEFT POWER & SENSING SECTION
    // 3A. 3x Step-Down Transformers (230V AC -> 12V AC Star)
    const xfmrSpecs = [
      { id: "R", z: -1.55, color: 0xdc2626, pin12: "XFMR_R_12V", pin0: "XFMR_R_0V" },
      { id: "Y", z: -0.25, color: 0xeab308, pin12: "XFMR_Y_12V", pin0: "XFMR_Y_0V" },
      { id: "B", z:  1.05, color: 0x2563eb, pin12: "XFMR_B_12V", pin0: "XFMR_B_0V" }
    ];

    xfmrSpecs.forEach((xf) => {
      const g = new THREE.Group();
      g.position.set(-6.55, BOARD_Y, xf.z);
      root.add(g);

      const steelMat = new THREE.MeshStandardMaterial({ color: 0xb7a66a, metalness: 0.68, roughness: 0.38 });
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 0.78), steelMat);
      core.position.y = 0.44;
      core.castShadow = true;
      g.add(core);

      const ear = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.04, 0.78), steelMat);
      ear.position.y = 0.02;
      g.add(ear);

      const bobbin = new THREE.Mesh(
        new THREE.BoxGeometry(0.58, 0.54, 0.96),
        new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48 })
      );
      bobbin.position.y = 0.42;
      g.add(bobbin);

      const plate = createLabelPlate(`TX-${xf.id} 12V`, 0.85, 0.26, "#0f172a", "#f8fafc", 26);
      plate.position.set(0, 0.87, 0);
      g.add(plate);

      const tb = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.16, 0.50),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 })
      );
      tb.position.set(0.62, 0.08, 0);
      g.add(tb);

      addPin(g, pinRegistry, xf.pin12, 0.62, 0.18, -0.12, { type: "screw", color: xf.color });
      addPin(g, pinRegistry, xf.pin0,  0.62, 0.18,  0.12, { type: "screw", color: 0x06b6d4 });
    });

    // 3B. Star 12V AC Terminal Bus + 5V DC / Common GND Supply Rails
    const busGroup = new THREE.Group();
    busGroup.position.set(-4.95, BOARD_Y, 0.1);
    root.add(busGroup);

    const acBusBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.16, 3.05),
      new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.55 })
    );
    acBusBase.position.set(0, 0.08, -0.40);
    acBusBase.castShadow = true;
    busGroup.add(acBusBase);

    const acLabel = createLabelPlate("12V AC STAR BUS", 0.50, 0.18, "#0f172a", "#38bdf8", 18);
    acLabel.rotation.z = Math.PI / 2;
    acLabel.position.set(-0.38, 0.02, -0.45);
    busGroup.add(acLabel);

    addPin(busGroup, pinRegistry, "BUS_L1_IN",  -0.12, 0.18, -1.65, { type: "screw", color: 0xdc2626 });
    addPin(busGroup, pinRegistry, "BUS_L1_ACS",  0.12, 0.18, -1.65, { type: "screw", color: 0xdc2626 });
    addPin(busGroup, pinRegistry, "BUS_L1_V",    0.12, 0.18, -1.38, { type: "screw", color: 0xdc2626 });

    addPin(busGroup, pinRegistry, "BUS_L2_IN",  -0.12, 0.18, -0.95, { type: "screw", color: 0xeab308 });
    addPin(busGroup, pinRegistry, "BUS_L2_ACS",  0.12, 0.18, -0.95, { type: "screw", color: 0xeab308 });
    addPin(busGroup, pinRegistry, "BUS_L2_V",    0.12, 0.18, -0.68, { type: "screw", color: 0xeab308 });

    addPin(busGroup, pinRegistry, "BUS_L3_IN",  -0.12, 0.18, -0.25, { type: "screw", color: 0x2563eb });
    addPin(busGroup, pinRegistry, "BUS_L3_ACS",  0.12, 0.18, -0.25, { type: "screw", color: 0x2563eb });
    addPin(busGroup, pinRegistry, "BUS_L3_V",    0.12, 0.18,  0.02, { type: "screw", color: 0x2563eb });

    addPin(busGroup, pinRegistry, "BUS_N_1",     -0.12, 0.18, 0.45, { type: "screw", color: 0x06b6d4 });
    addPin(busGroup, pinRegistry, "BUS_N_R",      0.12, 0.18, 0.36, { type: "screw", color: 0x06b6d4 });
    addPin(busGroup, pinRegistry, "BUS_N_Y",      0.12, 0.18, 0.56, { type: "screw", color: 0x06b6d4 });
    addPin(busGroup, pinRegistry, "BUS_N_B",      0.12, 0.18, 0.76, { type: "screw", color: 0x06b6d4 });
    addPin(busGroup, pinRegistry, "BUS_N_FAULT", -0.12, 0.18, 0.88, { type: "screw", color: 0x06b6d4 });

    // 5V DC Supply Module & Common GND Busbar
    const dcRailBase = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.14, 1.55),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 })
    );
    dcRailBase.position.set(0, 0.07, 1.98);
    dcRailBase.castShadow = true;
    busGroup.add(dcRailBase);

    const strip5V = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.35), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
    strip5V.position.set(-0.14, 0.15, 1.98);
    busGroup.add(strip5V);

    const stripGND = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.35), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    stripGND.position.set(0.14, 0.15, 1.98);
    busGroup.add(stripGND);

    const dcLabel = createLabelPlate("5V DC / GND RAIL", 0.56, 0.18, "#0f172a", "#f43f5e", 18);
    dcLabel.rotation.z = Math.PI / 2;
    dcLabel.position.set(-0.44, 0.02, 1.98);
    busGroup.add(dcLabel);

    addPin(busGroup, pinRegistry, "RAIL_5V_SENS", -0.14, 0.21, 1.50);
    addPin(busGroup, pinRegistry, "RAIL_5V_ESP",  -0.14, 0.21, 1.95);
    addPin(busGroup, pinRegistry, "RAIL_5V_REL",  -0.14, 0.21, 2.40);

    addPin(busGroup, pinRegistry, "RAIL_GND_SENS", 0.14, 0.21, 1.45, { color: 0x94a3b8 });
    addPin(busGroup, pinRegistry, "RAIL_GND_ESP",  0.14, 0.21, 1.80, { color: 0x94a3b8 });
    addPin(busGroup, pinRegistry, "RAIL_GND_REL",  0.14, 0.21, 2.15, { color: 0x94a3b8 });
    addPin(busGroup, pinRegistry, "RAIL_GND_ALRT", 0.14, 0.21, 2.50, { color: 0x94a3b8 });

    // 3C. 3x ACS712 Current Sensors
    const acsSpecs = [
      { id: "R", z: -1.75 },
      { id: "Y", z: -0.92 },
      { id: "B", z: -0.09 }
    ];
    acsSpecs.forEach((s) => {
      const g = new THREE.Group();
      g.position.set(-3.45, BOARD_Y, s.z);
      root.add(g);

      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(0.98, 0.05, 0.48),
        new THREE.MeshStandardMaterial({ color: 0x0b5ea8, roughness: 0.44 })
      );
      pcb.position.y = 0.025;
      pcb.castShadow = true;
      g.add(pcb);

      const term = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.22, 0.38),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.48 })
      );
      term.position.set(-0.35, 0.14, 0);
      term.castShadow = true;
      g.add(term);

      addPin(g, pinRegistry, `ACS_${s.id}_IP_POS`, -0.35, 0.26, -0.09, { type: "screw" });
      addPin(g, pinRegistry, `ACS_${s.id}_IP_NEG`, -0.35, 0.26,  0.09, { type: "screw" });

      const ic = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.14), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.4 }));
      ic.position.set(-0.04, 0.075, 0);
      g.add(ic);

      const pwrLed = new THREE.Mesh(
        new THREE.BoxGeometry(0.05, 0.03, 0.04),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.65 })
      );
      pwrLed.position.set(0.16, 0.06, -0.08);
      g.add(pwrLed);

      const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.34), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      hdr.position.set(0.41, 0.07, 0);
      g.add(hdr);

      addPin(g, pinRegistry, `ACS_${s.id}_VCC`, 0.41, 0.15, -0.11);
      addPin(g, pinRegistry, `ACS_${s.id}_OUT`, 0.41, 0.15,  0.00);
      addPin(g, pinRegistry, `ACS_${s.id}_GND`, 0.41, 0.15,  0.11);

      const lbl = createLabelPlate(`ACS712_${s.id}`, 0.62, 0.17, "#082f49", "#e0f2fe", 22);
      lbl.position.set(0.05, 0.015, 0.34);
      g.add(lbl);
    });

    // 3D. 3x ZMPT101B Voltage Sensors
    const zmptSpecs = [
      { id: "R", z: 0.90 },
      { id: "Y", z: 1.82 },
      { id: "B", z: 2.74 }
    ];
    zmptSpecs.forEach((s) => {
      const g = new THREE.Group();
      g.position.set(-3.35, BOARD_Y, s.z);
      root.add(g);

      const pcb = new THREE.Mesh(
        new THREE.BoxGeometry(1.26, 0.05, 0.52),
        new THREE.MeshStandardMaterial({ color: 0x0b5ea8, roughness: 0.44 })
      );
      pcb.position.y = 0.025;
      pcb.castShadow = true;
      g.add(pcb);

      const term = new THREE.Mesh(
        new THREE.BoxGeometry(0.22, 0.20, 0.36),
        new THREE.MeshStandardMaterial({ color: 0x22a06b, roughness: 0.48 })
      );
      term.position.set(-0.50, 0.13, 0);
      g.add(term);
      addPin(g, pinRegistry, `ZMPT_${s.id}_PH`, -0.50, 0.24, -0.09, { type: "screw" });
      addPin(g, pinRegistry, `ZMPT_${s.id}_N`,  -0.50, 0.24,  0.09, { type: "screw" });

      const xfmrBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.42, 0.34, 0.42),
        new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.4 })
      );
      xfmrBox.position.set(-0.14, 0.21, 0);
      xfmrBox.castShadow = true;
      g.add(xfmrBox);

      const pot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.10), new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.42 }));
      pot.position.set(0.25, 0.11, 0.16);
      g.add(pot);
      const potScrew = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 10), brassMat);
      potScrew.position.set(0.30, 0.19, 0.16);
      g.add(potScrew);

      const opamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.10), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      opamp.position.set(0.24, 0.07, -0.04);
      g.add(opamp);

      const hdr = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.36), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      hdr.position.set(0.55, 0.07, 0);
      g.add(hdr);

      addPin(g, pinRegistry, `ZMPT_${s.id}_VCC`, 0.55, 0.15, -0.12);
      addPin(g, pinRegistry, `ZMPT_${s.id}_OUT`, 0.55, 0.15,  0.00);
      addPin(g, pinRegistry, `ZMPT_${s.id}_GND`, 0.55, 0.15,  0.12);

      const lbl = createLabelPlate(`ZMPT101B_${s.id}`, 0.72, 0.17, "#082f49", "#e0f2fe", 20);
      lbl.position.set(0.05, 0.015, 0.36);
      g.add(lbl);
    });

    // 4. CENTER CONTROL & LOCAL ALERT SECTION
    // 4A. 4-Channel 5V Relay Module
    const relayGroup = new THREE.Group();
    relayGroup.position.set(0.65, BOARD_Y, -1.45);
    root.add(relayGroup);

    const relayPcb = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.06, 1.45),
      new THREE.MeshStandardMaterial({ color: 0x0a4d8c, roughness: 0.45 })
    );
    relayPcb.position.y = 0.03;
    relayPcb.castShadow = true;
    relayGroup.add(relayPcb);

    const relayChannelX = [-0.78, -0.26, 0.26, 0.78];
    const songleMat = new THREE.MeshStandardMaterial({ color: 0x1d70b8, roughness: 0.4 });
    const termBlueMat = new THREE.MeshStandardMaterial({ color: 0x1e64a6, roughness: 0.45 });

    relayChannelX.forEach((rx, idx) => {
      const chNum = idx + 1;
      const cube = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.52), songleMat);
      cube.position.set(rx, 0.28, -0.05);
      cube.castShadow = true;
      relayGroup.add(cube);

      const chLbl = createLabelPlate(`CH${chNum}`, 0.34, 0.14, "#1d70b8", "#e0f2fe", 24);
      chLbl.position.set(rx, 0.505, -0.05);
      relayGroup.add(chLbl);

      const tb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.22, 0.26), termBlueMat);
      tb.position.set(rx, 0.16, -0.53);
      relayGroup.add(tb);

      addPin(relayGroup, pinRegistry, `RELAY_CH${chNum}_NO`,  rx - 0.14, 0.28, -0.53, { type: "screw" });
      addPin(relayGroup, pinRegistry, `RELAY_CH${chNum}_COM`, rx,        0.28, -0.53, { type: "screw" });
      addPin(relayGroup, pinRegistry, `RELAY_CH${chNum}_NC`,  rx + 0.14, 0.28, -0.53, { type: "screw" });

      const opto = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.18), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      opto.position.set(rx, 0.09, 0.36);
      relayGroup.add(opto);

      const ledMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: chNum <= 3 ? 0.75 : 0.1
      });
      const rLed = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.05), ledMat);
      rLed.position.set(rx, 0.07, 0.56);
      relayGroup.add(rLed);
      dynamicRefs.relayLeds[chNum] = rLed;
    });

    const relHdr = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.07, 0.10), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    relHdr.position.set(0.62, 0.07, 0.62);
    relayGroup.add(relHdr);
    const relPinNames = ["RELAY_GND", "RELAY_IN1", "RELAY_IN2", "RELAY_IN3", "RELAY_IN4", "RELAY_VCC"];
    relPinNames.forEach((pId, idx) => {
      addPin(relayGroup, pinRegistry, pId, 0.24 + idx * 0.15, 0.15, 0.62);
    });

    const relBoardLbl = createLabelPlate("4-CH 5V RELAY BREAKER", 1.35, 0.20, "#0a3663", "#f8fafc", 20);
    relBoardLbl.position.set(-0.48, 0.015, 0.85);
    relayGroup.add(relBoardLbl);

    // 4B. DOIT ESP32 DEVKIT V1
    const espGroup = new THREE.Group();
    espGroup.position.set(-0.15, BOARD_Y, 1.05);
    root.add(espGroup);

    const espW = 1.48;
    const espD = 2.65;

    const { tex: espSilkTex } = makeCanvasTexture(512, 860, (ctx, w, h) => {
      ctx.fillStyle = "#181a1f";
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = "#d4af37";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(150, 95);
      ctx.lineTo(150, 34);
      ctx.lineTo(200, 34);
      ctx.lineTo(200, 82);
      ctx.lineTo(250, 82);
      ctx.lineTo(250, 34);
      ctx.lineTo(300, 34);
      ctx.lineTo(300, 82);
      ctx.lineTo(355, 82);
      ctx.stroke();

      const leftLabels = ["EN", "VP", "VN", "D34", "D35", "D32", "D33", "D25", "D26", "D27", "D14", "D12", "D13", "GND", "VIN"];
      const rightLabels = ["D23", "D22", "TX0", "RX0", "D21", "D19", "D18", "D5", "TX2", "RX2", "D4", "D2", "D15", "GND", "3V3"];
      ctx.font = "bold 21px Consolas, monospace";
      ctx.fillStyle = "#e2e8f0";

      for (let i = 0; i < 15; i++) {
        const py = 128 + i * 47.5;
        ctx.textAlign = "left";
        ctx.fillText(leftLabels[i], 46, py + 7);
        ctx.textAlign = "right";
        ctx.fillText(rightLabels[i], w - 46, py + 7);
      }

      ctx.fillStyle = "#94a3b8";
      ctx.font = "bold 18px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("DOIT ESP32 DEVKIT V1", w / 2, h - 22);
    });

    const espPcb = new THREE.Mesh(
      new THREE.BoxGeometry(espW, 0.06, espD),
      new THREE.MeshStandardMaterial({ map: espSilkTex, roughness: 0.5, metalness: 0.08 })
    );
    espPcb.position.y = 0.08;
    espPcb.castShadow = true;
    espGroup.add(espPcb);

    const { tex: shieldTex } = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = "#cbd5e1";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.fillStyle = "#334155";
      ctx.font = "bold 22px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("ESP-WROOM-32", w / 2, 85);
      ctx.font = "16px Consolas, monospace";
      ctx.fillText("Wi-Fi + BLE", w / 2, 125);
      ctx.fillText("240 MHz Dual", w / 2, 155);
    });
    const shield = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.11, 0.94),
      new THREE.MeshStandardMaterial({ map: shieldTex, metalness: 0.68, roughness: 0.32 })
    );
    shield.position.set(0, 0.165, -0.52);
    shield.castShadow = true;
    espGroup.add(shield);

    const usb = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.11, 0.24),
      new THREE.MeshStandardMaterial({ color: 0xd1d5db, metalness: 0.85, roughness: 0.25 })
    );
    usb.position.set(0, 0.16, 1.24);
    espGroup.add(usb);

    [-0.32, 0.32].forEach((bx) => {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.14), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
      sw.position.set(bx, 0.14, 1.15);
      espGroup.add(sw);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 10), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      cap.position.set(bx, 0.18, 1.15);
      espGroup.add(cap);
    });

    const espPwrLed = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.04, 0.04),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.85 })
    );
    espPwrLed.position.set(-0.20, 0.13, 0.40);
    espGroup.add(espPwrLed);

    const leftPinIds = [
      "ESP32_EN", "ESP32_VP", "ESP32_VN", "ESP32_D34", "ESP32_D35",
      "ESP32_D32", "ESP32_D33", "ESP32_D25", "ESP32_D26", "ESP32_D27",
      "ESP32_D14", "ESP32_D12", "ESP32_D13", "ESP32_GND_L", "ESP32_VIN"
    ];
    const rightPinIds = [
      "ESP32_D23", "ESP32_D22", "ESP32_TX0", "ESP32_RX0", "ESP32_D21",
      "ESP32_D19", "ESP32_D18", "ESP32_D5", "ESP32_TX2", "ESP32_RX2",
      "ESP32_D4", "ESP32_D2", "ESP32_D15", "ESP32_GND_R", "ESP32_3V3"
    ];

    [-0.66, 0.66].forEach((hx) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 2.25), new THREE.MeshStandardMaterial({ color: 0x111827 }));
      strip.position.set(hx, 0.04, 0.06);
      espGroup.add(strip);
    });

    for (let i = 0; i < 15; i++) {
      const pz = -0.94 + i * 0.146;
      addPin(espGroup, pinRegistry, leftPinIds[i],  -0.66, 0.15, pz, { hitRadius: 0.065 });
      addPin(espGroup, pinRegistry, rightPinIds[i],  0.66, 0.15, pz, { hitRadius: 0.065 });
    }

    // 4C. 16x2 I2C LCD Display
    const lcdGroup = new THREE.Group();
    lcdGroup.position.set(2.35, BOARD_Y + 0.14, 0.30);
    root.add(lcdGroup);

    const lcdTilt = new THREE.Group();
    lcdTilt.rotation.x = -0.35;
    lcdGroup.add(lcdTilt);

    const lcdPcb = new THREE.Mesh(
      new THREE.BoxGeometry(2.35, 0.06, 1.12),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.48 })
    );
    lcdPcb.castShadow = true;
    lcdTilt.add(lcdPcb);

    const lcdBezel = new THREE.Mesh(
      new THREE.BoxGeometry(2.05, 0.14, 0.78),
      new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.45 })
    );
    lcdBezel.position.set(0, 0.09, 0);
    lcdTilt.add(lcdBezel);

    const lcdCanvasObj = makeCanvasTexture(512, 160, (ctx, w, h) => {
      ctx.fillStyle = "#0a3b7a";
      ctx.fillRect(0, 0, w, h);
    });
    const lcdScreenMat = new THREE.MeshStandardMaterial({
      map: lcdCanvasObj.tex,
      emissive: 0x0ea5e9,
      emissiveMap: lcdCanvasObj.tex,
      emissiveIntensity: 0.42,
      roughness: 0.25
    });
    const lcdScreen = new THREE.Mesh(new THREE.PlaneGeometry(1.82, 0.54), lcdScreenMat);
    lcdScreen.rotation.x = -Math.PI / 2;
    lcdScreen.position.set(0, 0.165, 0);
    lcdTilt.add(lcdScreen);

    dynamicRefs.lcd = {
      ...lcdCanvasObj,
      updateText: (line1, line2, isFault = false) => {
        const { ctx, canvas, tex } = lcdCanvasObj;
        const w = canvas.width;
        const h = canvas.height;
        ctx.fillStyle = isFault ? "#1e1b4b" : "#0b468c";
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = "rgba(255,255,255,0.05)";
        const cellW = (w - 32) / 16;
        for (let r = 0; r < 2; r++) {
          for (let c = 0; c < 16; c++) {
            ctx.fillRect(16 + c * cellW + 2, 18 + r * 64, cellW - 4, 52);
          }
        }
        ctx.fillStyle = isFault ? "#fef08a" : "#e0f2fe";
        ctx.font = "bold 36px Consolas, monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(line1.slice(0, 16), 20, 46);
        ctx.fillText(line2.slice(0, 16), 20, 110);
        tex.needsUpdate = true;
      }
    };
    dynamicRefs.lcd.updateText("SYSTEM HEALTHY", "12.0V 50Hz OK", false);

    const i2cHdr = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.62), new THREE.MeshStandardMaterial({ color: 0x111827 }));
    i2cHdr.position.set(-1.18, -0.05, 0.10);
    lcdGroup.add(i2cHdr);
    addPin(lcdGroup, pinRegistry, "LCD_GND", -1.18, 0.06, -0.14);
    addPin(lcdGroup, pinRegistry, "LCD_VCC", -1.18, 0.06, -0.04);
    addPin(lcdGroup, pinRegistry, "LCD_SDA", -1.18, 0.06,  0.06);
    addPin(lcdGroup, pinRegistry, "LCD_SCL", -1.18, 0.06,  0.16);

    const lcdLbl = createLabelPlate("16x2 I2C LCD", 0.95, 0.20, "#0f172a", "#38bdf8", 22);
    lcdLbl.position.set(0, -0.12, 0.68);
    lcdGroup.add(lcdLbl);

    // 4D. 5V Active Piezo Buzzer
    const buzGroup = new THREE.Group();
    buzGroup.position.set(1.85, BOARD_Y, 1.85);
    root.add(buzGroup);

    const buzPcb = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.62), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
    buzPcb.position.y = 0.025;
    buzGroup.add(buzPcb);

    const buzBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.22, 0.28, 24),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.42 })
    );
    buzBody.position.y = 0.18;
    buzBody.castShadow = true;
    buzGroup.add(buzBody);

    const buzHole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.055, 0.055, 0.02, 16),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6 })
    );
    buzHole.position.y = 0.32;
    buzGroup.add(buzHole);

    addPin(buzGroup, pinRegistry, "BUZZER_POS", -0.14, 0.12, 0.24);
    addPin(buzGroup, pinRegistry, "BUZZER_NEG",  0.14, 0.12, 0.24);

    const buzLbl = createLabelPlate("5V BUZZER (+ / -)", 0.85, 0.18, "#0f172a", "#f472b6", 19);
    buzLbl.position.set(0, 0.015, 0.44);
    buzGroup.add(buzLbl);

    // 4E. Green Healthy LED & Red Fault LED with 220 Ω Series Resistors
    const ledStrip = new THREE.Group();
    ledStrip.position.set(3.15, BOARD_Y, 1.85);
    root.add(ledStrip);

    const ledPcb = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.05, 0.68),
      new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.52 })
    );
    ledPcb.position.y = 0.025;
    ledPcb.castShadow = true;
    ledStrip.add(ledPcb);

    const gLedMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 0.95,
      roughness: 0.2
    });
    const gLedDome = new THREE.Mesh(new THREE.SphereGeometry(0.10, 16, 16), gLedMat);
    gLedDome.position.set(-0.30, 0.18, -0.06);
    ledStrip.add(gLedDome);
    const gLedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.12, 16), gLedMat);
    gLedBase.position.set(-0.30, 0.11, -0.06);
    ledStrip.add(gLedBase);
    dynamicRefs.leds.green = gLedMat;

    const r220G = createAxialResistor(0.24, 0.032);
    r220G.position.set(-0.30, 0.08, 0.16);
    r220G.rotation.y = Math.PI / 2;
    ledStrip.add(r220G);

    const rLedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 0.04,
      roughness: 0.2
    });
    const rLedDome = new THREE.Mesh(new THREE.SphereGeometry(0.10, 16, 16), rLedMat);
    rLedDome.position.set(0.30, 0.18, -0.06);
    ledStrip.add(rLedDome);
    const rLedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, 0.12, 16), rLedMat);
    rLedBase.position.set(0.30, 0.11, -0.06);
    ledStrip.add(rLedBase);
    dynamicRefs.leds.red = rLedMat;

    const r220R = createAxialResistor(0.24, 0.032);
    r220R.position.set(0.30, 0.08, 0.16);
    r220R.rotation.y = Math.PI / 2;
    ledStrip.add(r220R);

    addPin(ledStrip, pinRegistry, "LED_GREEN_POS", -0.44, 0.12, 0.25);
    addPin(ledStrip, pinRegistry, "LED_GREEN_NEG", -0.16, 0.12, 0.25);
    addPin(ledStrip, pinRegistry, "LED_RED_POS",    0.16, 0.12, 0.25);
    addPin(ledStrip, pinRegistry, "LED_RED_NEG",    0.44, 0.12, 0.25);

    const ledLbl = createLabelPlate("OK / FAULT LEDs (220Ω)", 1.15, 0.18, "#0f172a", "#e2e8f0", 18);
    ledLbl.position.set(0, 0.015, 0.46);
    ledStrip.add(ledLbl);

    // 5. FRONT FAULT INJECTION BOARDS WITH PCB TRACES, 10 Ω LIMITERS & SWITCH TERMINALS
    const panelAGroup = new THREE.Group();
    panelAGroup.position.set(-0.45, BOARD_Y, 4.05);
    root.add(panelAGroup);

    const { tex: panelATex } = makeCanvasTexture(740, 340, (ctx, w, h) => {
      ctx.fillStyle = "#5c3a1e"; // Matte phenolic brown PCB
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#c89666";
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      // Painted PCB copper / phase-colored trace paths between limiters & switches
      const colXs = [235, 405, 575];
      colXs.forEach((cx) => {
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(cx - 42, 70);
        ctx.lineTo(cx - 42, 290);
        ctx.stroke();

        ctx.strokeStyle = "#eab308";
        ctx.beginPath();
        ctx.moveTo(cx + 38, 130);
        ctx.lineTo(cx + 38, 290);
        ctx.stroke();

        ctx.strokeStyle = "#2563eb";
        ctx.beginPath();
        ctx.moveTo(cx + 52, 235);
        ctx.lineTo(cx + 52, 290);
        ctx.stroke();
      });
      // Neutral bus trace along left/bottom edge
      ctx.strokeStyle = "#06b6d4";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(35, 305);
      ctx.lineTo(705, 305);
      ctx.stroke();

      ctx.fillStyle = "#fef3c7";
      ctx.font = "bold 20px Consolas, monospace";
      ctx.fillText("FAULT PANEL A (10Ω LIMITERS)", 24, 34);
      ctx.font = "bold 18px Consolas, monospace";
      ctx.fillText("2 km", 215, 62);
      ctx.fillText("4 km", 385, 62);
      ctx.fillText("6 km", 555, 62);

      const rows = ["L-G (R-N)", "L-L (R-Y)", "L-L-G", "3-PHASE"];
      rows.forEach((lbl, idx) => {
        ctx.fillText(lbl, 24, 128 + idx * 54);
      });
    });

    const panelAPcb = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.07, 1.95),
      new THREE.MeshStandardMaterial({ map: panelATex, roughness: 0.68 })
    );
    panelAPcb.position.y = 0.035;
    panelAPcb.castShadow = true;
    panelAGroup.add(panelAPcb);

    // Neutral bus terminal on left side of Panel A
    addPin(panelAGroup, pinRegistry, "FAULT_A_N_BUS", -1.95, 0.11, 0.72, { type: "screw", color: 0x06b6d4, radius: 0.038 });

    const faultCols = [
      { km: 2, x: -0.60, prefix: "FAULT_2KM" },
      { km: 4, x:  0.48, prefix: "FAULT_4KM" },
      { km: 6, x:  1.56, prefix: "FAULT_6KM" }
    ];
    const faultRows = [
      { type: "LG",  z: -0.32, name: "L-G Fault",     pinSuf: "SW_LG" },
      { type: "LL",  z:  0.00, name: "L-L Fault",     pinSuf: "SW_LL" },
      { type: "LLG", z:  0.32, name: "L-L-G Fault",   pinSuf: "SW_LLG" },
      { type: "LLL", z:  0.64, name: "3-Phase Fault", pinSuf: "SW_LLL" }
    ];

    faultCols.forEach((col) => {
      // Top input tap terminals (R, Y, B) feeding each km column
      addPin(panelAGroup, pinRegistry, `${col.prefix}_R_IN`, col.x - 0.36, 0.11, -0.78, { type: "screw", color: 0xdc2626, radius: 0.034 });
      addPin(panelAGroup, pinRegistry, `${col.prefix}_Y_IN`, col.x + 0.24, 0.11, -0.78, { type: "screw", color: 0xeab308, radius: 0.034 });
      addPin(panelAGroup, pinRegistry, `${col.prefix}_B_IN`, col.x + 0.40, 0.11, -0.78, { type: "screw", color: 0x2563eb, radius: 0.034 });

      // 10 Ω current-limiting resistor in series on Phase R branch
      const rLim = createAxialResistor(0.30, 0.042, 0xd9c2a3, [0x78350f, 0x0f172a, 0x0f172a, 0xd4af37]);
      rLim.position.set(col.x - 0.18, 0.11, -0.62);
      panelAGroup.add(rLim);
      addPin(panelAGroup, pinRegistry, `${col.prefix}_R_LIM`, col.x - 0.02, 0.11, -0.58, { type: "header", color: 0xd4af37, height: 0.08, radius: 0.026 });

      faultRows.forEach((row) => {
        const btn = createTactileButton(
          row.type,
          col.km,
          `Inject ${row.name} @ ${col.km} km (10 Ω Limiter)`,
          faultButtonRegistry
        );
        btn.position.set(col.x, 0.07, row.z);
        panelAGroup.add(btn);

        // Exposed switch terminal solder pad beside each button
        addPin(panelAGroup, pinRegistry, `${col.prefix}_${row.pinSuf}`, col.x - 0.20, 0.10, row.z, {
          type: "header",
          color: 0xd4af37,
          height: 0.08,
          radius: 0.025
        });
      });
    });

    // Panel B: Open-Conductor (2/4/6 km Series Break) + Over/Under-Voltage + Reset
    const panelBGroup = new THREE.Group();
    panelBGroup.position.set(3.25, BOARD_Y, 4.05);
    root.add(panelBGroup);

    const { tex: panelBTex } = makeCanvasTexture(420, 320, (ctx, w, h) => {
      ctx.fillStyle = "#5c3a1e";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "#c89666";
      ctx.lineWidth = 4;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      // PCB traces
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(75, 118);
      ctx.lineTo(345, 118);
      ctx.stroke();

      ctx.strokeStyle = "#06b6d4";
      ctx.beginPath();
      ctx.moveTo(28, 285);
      ctx.lineTo(180, 285);
      ctx.stroke();

      ctx.fillStyle = "#fef3c7";
      ctx.font = "bold 19px Consolas, monospace";
      ctx.fillText("FAULT PANEL B", 24, 34);
      ctx.font = "bold 16px Consolas, monospace";
      ctx.fillText("OPEN-COND (2/4/6 km)", 24, 78);
      ctx.fillText("OVER-V (+15%)", 24, 182);
      ctx.fillText("UNDER-V (-15%)", 215, 182);
      ctx.fillText("HEALTHY / RESET", 115, 276);
    });
    const panelBPcb = new THREE.Mesh(
      new THREE.BoxGeometry(2.55, 0.07, 1.95),
      new THREE.MeshStandardMaterial({ map: panelBTex, roughness: 0.68 })
    );
    panelBPcb.position.y = 0.035;
    panelBPcb.castShadow = true;
    panelBGroup.add(panelBPcb);

    addPin(panelBGroup, pinRegistry, "FAULT_B_N_TIE", -1.06, 0.11, 0.72, { type: "screw", color: 0x06b6d4, radius: 0.036 });

    [2, 4, 6].forEach((km, idx) => {
      const bx = -0.68 + idx * 0.68;
      const btn = createTactileButton("OPEN", km, `Inject Open-Conductor @ ${km} km`, faultButtonRegistry);
      btn.position.set(bx, 0.07, -0.24);
      panelBGroup.add(btn);
      addPin(panelBGroup, pinRegistry, `FAULT_B_OPEN_${km}KM`, bx, 0.11, -0.58, { type: "screw", color: 0xdc2626, radius: 0.032 });
    });

    const ovBtn = createTactileButton("OV", 2, "Inject Over-Voltage (+15%)", faultButtonRegistry);
    ovBtn.position.set(-0.55, 0.07, 0.25);
    panelBGroup.add(ovBtn);

    const uvBtn = createTactileButton("UV", 2, "Inject Under-Voltage (-15%)", faultButtonRegistry);
    uvBtn.position.set(0.55, 0.07, 0.25);
    panelBGroup.add(uvBtn);

    const rstBtn = createTactileButton("HEALTHY", 2, "Reset System to Healthy (Normal)", faultButtonRegistry);
    rstBtn.position.set(0.0, 0.07, 0.65);
    panelBGroup.add(rstBtn);

    // 6. RIGHT LOAD BANK: 3x 12V A60 Bulbs in Holders (Softened Glow — Zero White Glare)
    const loadGroup = new THREE.Group();
    loadGroup.position.set(6.05, BOARD_Y, 0.15);
    root.add(loadGroup);

    const bulbSpecs = [
      { id: "R", z: -1.45, color: 0xdc2626 },
      { id: "Y", z:  0.00, color: 0xeab308 },
      { id: "B", z:  1.45, color: 0x2563eb }
    ];

    bulbSpecs.forEach((b) => {
      const bg = new THREE.Group();
      bg.position.set(0, 0, b.z);
      loadGroup.add(bg);

      const holder = new THREE.Mesh(
        new THREE.CylinderGeometry(0.36, 0.42, 0.26, 24),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 })
      );
      holder.position.y = 0.13;
      holder.castShadow = true;
      bg.add(holder);

      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.22, 0.22, 0.24, 24),
        new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.28 })
      );
      collar.position.y = 0.35;
      bg.add(collar);

      const neck = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.22, 0.34, 24),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
      );
      neck.position.y = 0.63;
      bg.add(neck);

      // Softened warm frosted glass dome
      const domeMat = new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfacc15,
        emissiveIntensity: 0.62,
        roughness: 0.42,
        transparent: true,
        opacity: 0.94
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.37, 24, 24), domeMat);
      dome.position.y = 0.98;
      dome.scale.set(1, 1.08, 1);
      bg.add(dome);

      // Softened local point light (zero harsh glare)
      const pLight = new THREE.PointLight(0xfde68a, 0.34, 2.3, 2);
      pLight.position.set(0, 1.05, 0);
      bg.add(pLight);

      const termBlock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.42), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
      termBlock.position.set(-0.48, 0.07, 0);
      bg.add(termBlock);

      addPin(bg, pinRegistry, `BULB_${b.id}_POS`, -0.48, 0.16, -0.10, { type: "screw", color: b.color });
      addPin(bg, pinRegistry, `BULB_${b.id}_NEG`, -0.48, 0.16,  0.10, { type: "screw", color: 0x06b6d4 });

      const bLbl = createLabelPlate(`BULB ${b.id} (12V)`, 0.78, 0.19, "#0f172a", "#fde68a", 22);
      bLbl.position.set(0.05, 0.015, 0.56);
      bg.add(bLbl);

      dynamicRefs.bulbs[b.id] = { mat: domeMat, light: pLight };
    });

    const loadNBlock = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.16, 0.45),
      new THREE.MeshStandardMaterial({ color: 0x0e7490, roughness: 0.5 })
    );
    loadNBlock.position.set(-0.95, 0.08, 2.25);
    loadGroup.add(loadNBlock);
    addPin(loadGroup, pinRegistry, "LOAD_N_BUS", -0.95, 0.18, 2.25, { type: "screw", color: 0x06b6d4 });

    const loadNLbl = createLabelPlate("LOAD STAR N", 0.72, 0.17, "#083344", "#67e8f9", 18);
    loadNLbl.position.set(-0.95, 0.015, 2.60);
    loadGroup.add(loadNLbl);

    return { root, pinRegistry, faultButtonRegistry, dynamicRefs };
  }

  FW.buildHardwareScene = buildHardwareScene;
})(window.FeederWorkbench);
