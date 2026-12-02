/**
 * Delaware River Stream Flow & Pollutant Transport Simulator
 * Interactive UI, Geographic River Renderer, Hydrograph Editor & Engineering Plots
 */

(() => {
  // Initialize physics engine
  const sim = new DelawareRiverSimulator(180, 21);

  // UI state
  const ui = {
    playing: false, // starts paused while Welcome Page is shown
    hasEntered: false,
    wasPlayingBeforeWelcome: false,
    speedHrPerSec: 1.5,
    mapTool: "source", // "source" | "probe"
    logColor: true,
    showFlowArrows: true,
    widthExag: 3.0,    // 3.0 visual or 1.0 true scale
    draggingMarker: null, // "source" | "probe" | null
    draggingHydroIdx: -1,
    arrowPhase: 0,
    colorMax: 1.0      // dynamic reference max mg/L for colorbar
  };

  // DOM references
  const el = {
    btnPlayPause: document.getElementById("btnPlayPause"),
    btnStep: document.getElementById("btnStep"),
    btnReset: document.getElementById("btnReset"),
    selSpeed: document.getElementById("selSpeed"),
    txtClock: document.getElementById("txtClock"),
    badgeTide: document.getElementById("badgeTide"),

    txtCurrentFlow: document.getElementById("txtCurrentFlow"),
    selFlowPreset: document.getElementById("selFlowPreset"),
    hydroCanvas: document.getElementById("hydrographCanvas"),
    chkLoopSchedule: document.getElementById("chkLoopSchedule"),

    chkTides: document.getElementById("chkTides"),
    tideControlsWrap: document.getElementById("tideControlsWrap"),
    rngTideAmp: document.getElementById("rngTideAmp"),
    txtTideAmp: document.getElementById("txtTideAmp"),
    selTidePhase: document.getElementById("selTidePhase"),

    btnModeSlug: document.getElementById("btnModeSlug"),
    btnModeCont: document.getElementById("btnModeCont"),
    slugControls: document.getElementById("slugControls"),
    contControls: document.getElementById("contControls"),
    rngSlugMass: document.getElementById("rngSlugMass"),
    txtSlugMass: document.getElementById("txtSlugMass"),
    btnDropSlug: document.getElementById("btnDropSlug"),
    rngContRate: document.getElementById("rngContRate"),
    txtContRate: document.getElementById("txtContRate"),
    btnToggleOutfall: document.getElementById("btnToggleOutfall"),
    btnClearRiver: document.getElementById("btnClearRiver"),

    rngSourceRM: document.getElementById("rngSourceRM"),
    txtSourceRM: document.getElementById("txtSourceRM"),
    rngSourceEta: document.getElementById("rngSourceEta"),
    txtSourceEta: document.getElementById("txtSourceEta"),
    btnBankPA: document.getElementById("btnBankPA"),
    btnBankCenter: document.getElementById("btnBankCenter"),
    btnBankNJ: document.getElementById("btnBankNJ"),

    rngAlphaT: document.getElementById("rngAlphaT"),
    txtAlphaT: document.getElementById("txtAlphaT"),
    rngAlphaL: document.getElementById("rngAlphaL"),
    txtAlphaL: document.getElementById("txtAlphaL"),
    rngDecay: document.getElementById("rngDecay"),
    txtDecay: document.getElementById("txtDecay"),

    mapCanvas: document.getElementById("riverMapCanvas"),
    btnToolSource: document.getElementById("btnToolSource"),
    btnToolProbe: document.getElementById("btnToolProbe"),
    btnSnapBaxter: document.getElementById("btnSnapBaxter"),
    btnSnapBristol: document.getElementById("btnSnapBristol"),
    btnSnapPhila: document.getElementById("btnSnapPhila"),
    btnLogScale: document.getElementById("btnLogScale"),
    btnFlowArrows: document.getElementById("btnFlowArrows"),
    btnWidthExag: document.getElementById("btnWidthExag"),
    txtColorScaleMode: document.getElementById("txtColorScaleMode"),
    cbTick0: document.getElementById("cbTick0"),
    cbTick1: document.getElementById("cbTick1"),
    cbTick2: document.getElementById("cbTick2"),
    cbTick3: document.getElementById("cbTick3"),

    telProbeLoc: document.getElementById("telProbeLoc"),
    telProbeBank: document.getElementById("telProbeBank"),
    telProbeConc: document.getElementById("telProbeConc"),
    telAvgConc: document.getElementById("telAvgConc"),
    telVelocity: document.getElementById("telVelocity"),
    telVelSplit: document.getElementById("telVelSplit"),
    telGeom: document.getElementById("telGeom"),
    telDepth: document.getElementById("telDepth"),
    telMixing: document.getElementById("telMixing"),
    telMixLen: document.getElementById("telMixLen"),
    telMass: document.getElementById("telMass"),
    telMassSub: document.getElementById("telMassSub"),

    longCanvas: document.getElementById("longitudinalCanvas"),
    transCanvas: document.getElementById("transverseCanvas"),
    breakCanvas: document.getElementById("breakthroughCanvas"),
    txtTransverseTitle: document.getElementById("txtTransverseTitle"),

    btnOpenGuide: document.getElementById("btnOpenGuide"),
    btnUnverifiedBadge: document.getElementById("btnUnverifiedBadge"),
    welcomeScreen: document.getElementById("welcomeScreen"),
    btnEnterSimTop: document.getElementById("btnEnterSimTop"),
    btnEnterSimBottom: document.getElementById("btnEnterSimBottom")
  };

  // =========================================================================
  // Utility: HiDPI Canvas Resizing & Formatting
  // =========================================================================
  function fitCanvas(canvas) {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(10, Math.floor(rect.width));
    const h = Math.max(10, Math.floor(rect.height));
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function formatConc(val) {
    if (val < 1e-6) return "0.000 mg/L";
    if (val < 0.01) return `${(val * 1000).toFixed(2)} \u00b5g/L`;
    if (val < 1) return `${val.toFixed(3)} mg/L`;
    if (val < 100) return `${val.toFixed(2)} mg/L`;
    return `${val.toFixed(1)} mg/L`;
  }

  function formatConcShort(val) {
    if (val < 1e-5) return "0";
    if (val < 0.01) return `${(val * 1000).toFixed(0)}\u00b5`;
    if (val < 1) return val.toFixed(2);
    if (val < 10) return val.toFixed(1);
    return val.toFixed(0);
  }

  function bankLabel(eta) {
    const pct = Math.round(eta * 100);
    if (pct <= 15) return `${pct}% (PA Bank)`;
    if (pct >= 85) return `${pct}% (NJ Bank)`;
    if (pct >= 42 && pct <= 58) return `${pct}% (Center)`;
    return pct < 50 ? `${pct}% (PA side)` : `${pct}% (NJ side)`;
  }

  // Scientific plume colormap (deep river blue -> cyan -> yellow -> orange -> rose)
  const COLOR_STOPS = [
    [0.0,  12,  35,  64],  // clean river water
    [0.12, 14, 116, 168],  // faint plume blue
    [0.28, 14, 165, 233],  // sky cyan
    [0.45, 34, 211, 238],  // bright cyan
    [0.65, 250, 204, 21],  // warm yellow
    [0.83, 249, 115, 22],  // vivid orange
    [1.0,  244,  63, 94]   // intense crimson/rose
  ];

  function concToColor(c, maxRef, useLog) {
    if (c <= 1e-6) return "rgb(12, 35, 64)";
    let t;
    if (useLog) {
      const floor = maxRef * 1e-3;
      const logMin = Math.log10(floor);
      const logMax = Math.log10(maxRef);
      t = (Math.log10(Math.max(c, floor)) - logMin) / (logMax - logMin);
    } else {
      t = c / maxRef;
    }
    t = Math.max(0, Math.min(1, t));

    for (let k = 0; k < COLOR_STOPS.length - 1; k++) {
      const s0 = COLOR_STOPS[k];
      const s1 = COLOR_STOPS[k + 1];
      if (t >= s0[0] && t <= s1[0]) {
        const f = (t - s0[0]) / (s1[0] - s0[0]);
        const r = Math.round(s0[1] + f * (s1[1] - s0[1]));
        const g = Math.round(s0[2] + f * (s1[2] - s0[2]));
        const b = Math.round(s0[3] + f * (s1[3] - s0[3]));
        return `rgb(${r},${g},${b})`;
      }
    }
    return "rgb(244, 63, 94)";
  }

  // =========================================================================
  // Map Coordinate Transform (Planar km -> Canvas px)
  // =========================================================================
  let mapTransform = { scale: 1, offX: 0, offY: 0, w: 600, h: 300 };

  function computeMapTransform(w, h) {
    const b = sim.geometry.bounds;
    const padX = 76;
    const padTop = 64;
    const padBot = 54;
    const spanX = (b.maxX - b.minX) || 1;
    const spanY = (b.maxY - b.minY) || 1;
    const scale = Math.min((w - padX * 2) / spanX, (h - padTop - padBot) / spanY);
    const cx = 0.5 * (b.minX + b.maxX);
    const cy = 0.5 * (b.minY + b.maxY);
    const offX = w * 0.5 - cx * scale;
    const offY = (padTop + (h - padBot)) * 0.5 - cy * scale;
    mapTransform = { scale, offX, offY, w, h };
    return mapTransform;
  }

  function kmToPx(xKm, yKm) {
    return {
      x: xKm * mapTransform.scale + mapTransform.offX,
      y: yKm * mapTransform.scale + mapTransform.offY
    };
  }

  /**
   * Convert (rm, eta) on the river into canvas pixel coordinates.
   */
  function riverToPx(rm, eta) {
    const s = Math.max(0, Math.min(1, (DELAWARE_RIVER_DATA.RM_START - rm) / DELAWARE_RIVER_DATA.TOTAL_MILES));
    const fIdx = s * sim.nx;
    const i0 = Math.min(sim.nx - 1, Math.floor(fIdx));
    const frac = fIdx - i0;
    const n0 = sim.geometry.nodes[i0];
    const n1 = sim.geometry.nodes[i0 + 1];

    const xKm = n0.xKm + frac * (n1.xKm - n0.xKm);
    const yKm = n0.yKm + frac * (n1.yKm - n0.yKm);
    const nx = n0.nx + frac * (n1.nx - n0.nx);
    const ny = n0.ny + frac * (n1.ny - n0.ny);
    const nLen = Math.hypot(nx, ny) || 1;
    const widthKm = ((n0.width + frac * (n1.width - n0.width)) / 1000) * ui.widthExag;
    const offsetKm = (eta - 0.5) * widthKm;

    return kmToPx(xKm + (nx / nLen) * offsetKm, yKm + (ny / nLen) * offsetKm);
  }

  /**
   * Project canvas mouse (mx, my) onto nearest (rm, eta) along the river.
   */
  function pxToRiver(mx, my) {
    const nodes = sim.geometry.nodes;
    let bestDist = Infinity;
    let bestRM = sim.source.rm;
    let bestEta = 0.5;

    for (let i = 0; i < sim.nx; i++) {
      const n0 = nodes[i];
      const n1 = nodes[i + 1];
      const p0 = kmToPx(n0.xKm, n0.yKm);
      const p1 = kmToPx(n1.xKm, n1.yKm);

      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((mx - p0.x) * dx + (my - p0.y) * dy) / len2));

      const projX = p0.x + t * dx;
      const projY = p0.y + t * dy;
      const dist = Math.hypot(mx - projX, my - projY);

      if (dist < bestDist) {
        bestDist = dist;
        bestRM = n0.rm + t * (n1.rm - n0.rm);

        // Signed lateral offset along normal (PA -> NJ)
        const nx = n0.nx + t * (n1.nx - n0.nx);
        const ny = n0.ny + t * (n1.ny - n0.ny);
        const nLen = Math.hypot(nx, ny) || 1;
        const signedPx = ((mx - projX) * nx + (my - projY) * ny) / nLen;
        const widthPx = ((n0.width + t * (n1.width - n0.width)) / 1000) * ui.widthExag * mapTransform.scale;
        bestEta = Math.max(0.02, Math.min(0.98, 0.5 + signedPx / Math.max(12, widthPx)));
      }
    }
    return { rm: bestRM, eta: bestEta, distPx: bestDist };
  }

  // =========================================================================
  // Render 1: Geographic Delaware River Map
  // =========================================================================
  function drawRiverMap() {
    const { ctx, w, h } = fitCanvas(el.mapCanvas);
    computeMapTransform(w, h);

    // Background land terrain
    ctx.fillStyle = "#0e1726";
    ctx.fillRect(0, 0, w, h);

    // Subtle coordinate grid
    ctx.strokeStyle = "rgba(56, 189, 248, 0.05)";
    ctx.lineWidth = 1;
    const gridStep = 48;
    for (let x = 0; x < w; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // State labels (PA to NW, NJ to SE)
    ctx.save();
    ctx.font = "700 18px Inter, sans-serif";
    ctx.fillStyle = "rgba(148, 163, 184, 0.14)";
    ctx.letterSpacing = "4px";
    ctx.fillText("PENNSYLVANIA", w * 0.16, h * 0.34);
    ctx.fillText("NEW JERSEY", w * 0.64, h * 0.72);
    ctx.restore();

    // Determine dynamic colorbar scale
    const maxC = sim.getMaxConcentration();
    if (maxC > 1e-4) {
      // Smoothly adapt color scale ceiling to nice round-ish reference
      const targetMax = Math.max(0.05, maxC * 1.05);
      ui.colorMax = ui.colorMax * 0.9 + targetMax * 0.1;
      if (maxC > ui.colorMax) ui.colorMax = maxC;
    } else {
      ui.colorMax = 1.0;
    }

    // Update colorbar ticks
    if (ui.logColor) {
      el.txtColorScaleMode.textContent = "Log Scale";
      el.cbTick0.textContent = formatConcShort(ui.colorMax * 1e-3);
      el.cbTick1.textContent = formatConcShort(ui.colorMax * 1e-2);
      el.cbTick2.textContent = formatConcShort(ui.colorMax * 1e-1);
      el.cbTick3.textContent = formatConcShort(ui.colorMax);
    } else {
      el.txtColorScaleMode.textContent = "Linear Scale";
      el.cbTick0.textContent = "0";
      el.cbTick1.textContent = formatConcShort(ui.colorMax * 0.33);
      el.cbTick2.textContent = formatConcShort(ui.colorMax * 0.67);
      el.cbTick3.textContent = formatConcShort(ui.colorMax);
    }

    // Draw river outer bank glow / casing
    const nodes = sim.geometry.nodes;
    const ny = sim.ny;
    const nx = sim.nx;

    // Build PA and NJ bank polylines
    const paBank = [];
    const njBank = [];
    for (let i = 0; i <= nx; i++) {
      const n = nodes[i];
      const halfWKm = (n.width / 2000) * ui.widthExag;
      paBank.push(kmToPx(n.xKm - n.nx * halfWKm, n.yKm - n.ny * halfWKm));
      njBank.push(kmToPx(n.xKm + n.nx * halfWKm, n.yKm + n.ny * halfWKm));
    }

    // Draw dark bank shoreline outline
    ctx.beginPath();
    ctx.moveTo(paBank[0].x, paBank[0].y);
    for (let i = 1; i <= nx; i++) ctx.lineTo(paBank[i].x, paBank[i].y);
    for (let i = nx; i >= 0; i--) ctx.lineTo(njBank[i].x, njBank[i].y);
    ctx.closePath();
    ctx.fillStyle = "#0c2340";
    ctx.fill();
    ctx.strokeStyle = "rgba(125, 211, 252, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Draw 2D concentration cells across curvilinear quads (i, j)
    for (let i = 0; i < nx; i++) {
      const pa0 = paBank[i];
      const nj0 = njBank[i];
      const pa1 = paBank[i + 1];
      const nj1 = njBank[i + 1];
      const base = i * ny;

      for (let j = 0; j < ny; j++) {
        const c = sim.C[base + j];
        if (c <= 1e-6) continue;

        const f0 = j / ny;
        const f1 = (j + 1) / ny;

        const x00 = pa0.x + (nj0.x - pa0.x) * f0;
        const y00 = pa0.y + (nj0.y - pa0.y) * f0;
        const x01 = pa0.x + (nj0.x - pa0.x) * f1;
        const y01 = pa0.y + (nj0.y - pa0.y) * f1;

        const x11 = pa1.x + (nj1.x - pa1.x) * f1;
        const y11 = pa1.y + (nj1.y - pa1.y) * f1;
        const x10 = pa1.x + (nj1.x - pa1.x) * f0;
        const y10 = pa1.y + (nj1.y - pa1.y) * f0;

        const col = concToColor(c, ui.colorMax, ui.logColor);
        ctx.fillStyle = col;
        ctx.strokeStyle = col;
        ctx.lineWidth = 0.6;
        ctx.beginPath();
        ctx.moveTo(x00, y00);
        ctx.lineTo(x01, y01);
        ctx.lineTo(x11, y11);
        ctx.lineTo(x10, y10);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // Animated flow direction arrows along centerline
    if (ui.showFlowArrows) {
      const stepNodes = 12;
      for (let i = 6; i < nx - 4; i += stepNodes) {
        const u = sim.uMean[i];
        if (Math.abs(u) < 0.015) continue;
        const n = nodes[i];
        const p = kmToPx(n.xKm, n.yKm);
        const dir = u >= 0 ? 1 : -1;
        // Angle of tangent in screen coords
        const ang = Math.atan2(n.ty * dir, n.tx * dir);
        const arrowLen = Math.min(13, 5 + Math.abs(u) * 8);

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        ctx.strokeStyle = u >= 0 ? "rgba(186, 230, 253, 0.72)" : "rgba(251, 191, 36, 0.88)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-arrowLen * 0.5, 0);
        ctx.lineTo(arrowLen * 0.5, 0);
        ctx.lineTo(arrowLen * 0.5 - 4, -3.2);
        ctx.moveTo(arrowLen * 0.5, 0);
        ctx.lineTo(arrowLen * 0.5 - 4, 3.2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw Landmarks & Bridges
    ctx.font = "600 10.5px Inter, sans-serif";
    for (const lm of DELAWARE_RIVER_DATA.LANDMARKS) {
      const etaPos = lm.bank === "PA" ? 0.0 : 1.0;
      const pBank = riverToPx(lm.rm, etaPos);
      const pCenter = riverToPx(lm.rm, 0.5);

      // Draw bridge line across river if bridge
      if (lm.type === "bridge") {
        const pPA = riverToPx(lm.rm, 0);
        const pNJ = riverToPx(lm.rm, 1);
        ctx.strokeStyle = "rgba(203, 213, 225, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(pPA.x, pPA.y);
        ctx.lineTo(pNJ.x, pNJ.y);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Pin dot
      const pinColor = lm.type === "intake" || lm.type === "gauge" ? "#38bdf8" : "#94a3b8";
      ctx.fillStyle = pinColor;
      ctx.beginPath();
      ctx.arc(pBank.x, pBank.y, lm.type === "intake" ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Offset label outward from bank
      const dx = pBank.x - pCenter.x;
      const dy = pBank.y - pCenter.y;
      const dLen = Math.hypot(dx, dy) || 1;
      const push = lm.type === "intake" ? 18 : 14;
      const lx = pBank.x + (dx / dLen) * push;
      const ly = pBank.y + (dy / dLen) * push;

      // Connector tick
      ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pBank.x, pBank.y);
      ctx.lineTo(lx, ly);
      ctx.stroke();

      ctx.textAlign = dx < 0 ? "right" : "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = lm.type === "intake" ? "#7dd3fc" : "#cbd5e1";
      const labelTxt = `${lm.shortName} (${lm.rm.toFixed(1)})`;
      ctx.fillText(labelTxt, lx + (dx < 0 ? -4 : 4), ly);
    }

    // Draw Monitoring Probe Marker (Emerald Crosshair + Cross-Section Line)
    const pProbe = riverToPx(sim.probe.rm, sim.probe.eta);
    const pProbePA = riverToPx(sim.probe.rm, 0);
    const pProbeNJ = riverToPx(sim.probe.rm, 1);

    ctx.strokeStyle = "rgba(16, 185, 129, 0.85)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(pProbePA.x, pProbePA.y);
    ctx.lineTo(pProbeNJ.x, pProbeNJ.y);
    ctx.stroke();

    ctx.fillStyle = "#10b981";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pProbe.x, pProbe.y, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Draw Point Source Marker (Rose Pin)
    const pSrc = riverToPx(sim.source.rm, sim.source.eta);
    ctx.save();
    // Pulsing halo if continuous outfall is active
    if (sim.source.mode === "continuous" && sim.source.continuousActive) {
      const pulse = 10 + 5 * Math.sin(performance.now() * 0.008);
      ctx.strokeStyle = "rgba(244, 63, 94, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pSrc.x, pSrc.y, pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = "#f43f5e";
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pSrc.x, pSrc.y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Scale bar (5 miles = 8.05 km)
    const barKm = 8.0467; // 5 miles
    const barPx = barKm * mapTransform.scale;
    const sbX = w - 220;
    const sbY = h - 72;
    ctx.strokeStyle = "rgba(226, 232, 240, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sbX, sbY);
    ctx.lineTo(sbX + barPx, sbY);
    ctx.moveTo(sbX, sbY - 4);
    ctx.lineTo(sbX, sbY + 4);
    ctx.moveTo(sbX + barPx, sbY - 4);
    ctx.lineTo(sbX + barPx, sbY + 4);
    ctx.stroke();
    ctx.fillStyle = "rgba(226, 232, 240, 0.8)";
    ctx.font = "600 10px JetBrains Mono, monospace";
    ctx.textAlign = "center";
    ctx.fillText("5 mi (8.0 km)", sbX + barPx * 0.5, sbY - 7);
  }

  // =========================================================================
  // Render 2: Interactive Hydrograph Schedule Editor
  // =========================================================================
  const Q_MIN_CFS = 1500;
  const Q_MAX_CFS = 80000;

  function getHydroGeom(w, h) {
    return { padL: 38, padR: 12, padT: 12, padB: 22, plotW: w - 50, plotH: h - 34 };
  }

  function hydroPtToPx(pt, w, h) {
    const g = getHydroGeom(w, h);
    const x = g.padL + (pt.t / sim.schedule.durationHours) * g.plotW;
    const fracQ = (pt.qCfs - Q_MIN_CFS) / (Q_MAX_CFS - Q_MIN_CFS);
    const y = g.padT + (1 - Math.max(0, Math.min(1, fracQ))) * g.plotH;
    return { x, y };
  }

  function pxToHydroPt(mx, my, w, h) {
    const g = getHydroGeom(w, h);
    const t = Math.max(0, Math.min(sim.schedule.durationHours, ((mx - g.padL) / g.plotW) * sim.schedule.durationHours));
    const fracQ = 1 - Math.max(0, Math.min(1, (my - g.padT) / g.plotH));
    const qCfs = Math.round((Q_MIN_CFS + fracQ * (Q_MAX_CFS - Q_MIN_CFS)) / 500) * 500;
    return { t, qCfs: Math.max(Q_MIN_CFS, Math.min(Q_MAX_CFS, qCfs)) };
  }

  function drawHydrograph() {
    const { ctx, w, h } = fitCanvas(el.hydroCanvas);
    const g = getHydroGeom(w, h);

    ctx.fillStyle = "#0b1220";
    ctx.fillRect(0, 0, w, h);

    // Horizontal grid lines (cfs)
    const yTicks = [1500, 20000, 40000, 60000, 80000];
    ctx.font = "10px JetBrains Mono, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const q of yTicks) {
      const p = hydroPtToPx({ t: 0, qCfs: q }, w, h);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(g.padL, p.y);
      ctx.lineTo(w - g.padR, p.y);
      ctx.stroke();

      ctx.fillStyle = "#6c809e";
      const lbl = q >= 10000 ? `${Math.round(q / 1000)}k` : `${(q / 1000).toFixed(1)}k`;
      ctx.fillText(lbl, g.padL - 4, p.y);
    }

    // X-axis time ticks
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let t = 0; t <= sim.schedule.durationHours; t += 24) {
      const x = g.padL + (t / sim.schedule.durationHours) * g.plotW;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.beginPath();
      ctx.moveTo(x, g.padT);
      ctx.lineTo(x, h - g.padB);
      ctx.stroke();
      ctx.fillStyle = "#6c809e";
      ctx.fillText(`${t}h`, x, h - g.padB + 4);
    }

    // Fill area under hydrograph
    const pts = sim.schedule.points;
    if (pts.length > 0) {
      ctx.beginPath();
      const p0 = hydroPtToPx(pts[0], w, h);
      ctx.moveTo(p0.x, h - g.padB);
      ctx.lineTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = hydroPtToPx(pts[i], w, h);
        ctx.lineTo(pi.x, pi.y);
      }
      const pLast = hydroPtToPx(pts[pts.length - 1], w, h);
      ctx.lineTo(pLast.x, h - g.padB);
      ctx.closePath();

      const grad = ctx.createLinearGradient(0, g.padT, 0, h - g.padB);
      grad.addColorStop(0, "rgba(56, 189, 248, 0.35)");
      grad.addColorStop(1, "rgba(56, 189, 248, 0.03)");
      ctx.fillStyle = grad;
      ctx.fill();

      // Line
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < pts.length; i++) {
        const pi = hydroPtToPx(pts[i], w, h);
        ctx.lineTo(pi.x, pi.y);
      }
      ctx.stroke();

      // Draggable control nodes
      for (let i = 0; i < pts.length; i++) {
        const pi = hydroPtToPx(pts[i], w, h);
        ctx.fillStyle = i === ui.draggingHydroIdx ? "#f59e0b" : "#0ea5e9";
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pi.x, pi.y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Current time playhead
    let tCur = sim.timeSec / 3600;
    if (sim.schedule.loop) tCur = tCur % sim.schedule.durationHours;
    if (tCur >= 0 && tCur <= sim.schedule.durationHours) {
      const qCur = sim.getScheduledFlowCfs(sim.timeSec);
      const pCur = hydroPtToPx({ t: tCur, qCfs: qCur }, w, h);
      ctx.strokeStyle = "rgba(244, 63, 94, 0.85)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pCur.x, g.padT);
      ctx.lineTo(pCur.x, h - g.padB);
      ctx.stroke();

      ctx.fillStyle = "#f43f5e";
      ctx.beginPath();
      ctx.arc(pCur.x, pCur.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // =========================================================================
  // Render 3: Longitudinal Profile C(x, t)
  // =========================================================================
  function drawLongitudinalPlot() {
    const { ctx, w, h } = fitCanvas(el.longCanvas);
    const padL = 44, padR = 12, padT = 10, padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = "#0c1320";
    ctx.fillRect(0, 0, w, h);

    const profs = sim.getLongitudinalProfiles();
    let maxVal = 0.01;
    for (let i = 0; i < sim.nx; i++) {
      if (profs.pa[i] > maxVal) maxVal = profs.pa[i];
      if (profs.center[i] > maxVal) maxVal = profs.center[i];
      if (profs.nj[i] > maxVal) maxVal = profs.nj[i];
    }
    const yMax = maxVal * 1.15;

    // Grid & Y labels
    ctx.font = "10px JetBrains Mono, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let k = 0; k <= 3; k++) {
      const frac = k / 3;
      const y = padT + (1 - frac) * plotH;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = "#6c809e";
      ctx.fillText(formatConcShort(frac * yMax), padL - 5, y);
    }

    // X ticks (River Miles: 133.4 -> 100.0)
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const rmTicks = [133, 125, 118, 110, 100];
    for (const rm of rmTicks) {
      const s = (DELAWARE_RIVER_DATA.RM_START - rm) / DELAWARE_RIVER_DATA.TOTAL_MILES;
      const x = padL + s * plotW;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, h - padB);
      ctx.stroke();
      ctx.fillStyle = "#6c809e";
      ctx.fillText(`RM ${rm}`, x, h - padB + 4);
    }

    // Vertical marker for Source RM and Probe RM
    const srcS = (DELAWARE_RIVER_DATA.RM_START - sim.source.rm) / DELAWARE_RIVER_DATA.TOTAL_MILES;
    const prbS = (DELAWARE_RIVER_DATA.RM_START - sim.probe.rm) / DELAWARE_RIVER_DATA.TOTAL_MILES;

    const xSrc = padL + srcS * plotW;
    ctx.strokeStyle = "rgba(244, 63, 94, 0.6)";
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(xSrc, padT);
    ctx.lineTo(xSrc, h - padB);
    ctx.stroke();

    const xPrb = padL + prbS * plotW;
    ctx.strokeStyle = "rgba(16, 185, 129, 0.7)";
    ctx.beginPath();
    ctx.moveTo(xPrb, padT);
    ctx.lineTo(xPrb, h - padB);
    ctx.stroke();
    ctx.setLineDash([]);

    // Helper to plot curve
    const plotSeries = (arr, color, dashed = false, lw = 1.6) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lw;
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let i = 0; i < sim.nx; i++) {
        const x = padL + ((i + 0.5) / sim.nx) * plotW;
        const y = padT + (1 - Math.min(1, arr[i] / yMax)) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      if (dashed) ctx.setLineDash([]);
    };

    plotSeries(profs.pa, "#60a5fa", false, 1.5);
    plotSeries(profs.center, "#22d3ee", false, 1.5);
    plotSeries(profs.nj, "#fbbf24", false, 1.5);
    plotSeries(profs.avg, "#e2e8f0", true, 1.4);

    // Axis label
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px Inter, sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("Trenton", padL, h - 10);
    ctx.textAlign = "right";
    ctx.fillText("Phila", w - padR, h - 10);
  }

  // =========================================================================
  // Render 4: Transverse Cross-River Profile C(y) at Probe
  // =========================================================================
  function drawTransversePlot() {
    const { ctx, w, h } = fitCanvas(el.transCanvas);
    const padL = 44, padR = 14, padT = 10, padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = "#0c1320";
    ctx.fillRect(0, 0, w, h);

    const { width, profile } = sim.getTransverseProfile(sim.probe.rm);
    let maxVal = 0.01;
    for (let j = 0; j < sim.ny; j++) {
      if (profile[j] > maxVal) maxVal = profile[j];
    }
    const yMax = maxVal * 1.18;

    // Grid & Y labels
    ctx.font = "10px JetBrains Mono, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let k = 0; k <= 3; k++) {
      const frac = k / 3;
      const y = padT + (1 - frac) * plotH;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = "#6c809e";
      ctx.fillText(formatConcShort(frac * yMax), padL - 5, y);
    }

    // Bank labels along X
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#60a5fa";
    ctx.fillText("PA Bank (0m)", padL + 24, h - padB + 5);
    ctx.fillStyle = "#94a3b8";
    ctx.fillText(`Center (${Math.round(width * 0.5)}m)`, padL + plotW * 0.5, h - padB + 5);
    ctx.fillStyle = "#fbbf24";
    ctx.fillText(`NJ (${Math.round(width)}m)`, w - padR - 22, h - padB + 5);

    // Shaded area under transverse concentration profile
    ctx.beginPath();
    ctx.moveTo(padL, h - padB);
    for (let j = 0; j < sim.ny; j++) {
      const eta = (j + 0.5) / sim.ny;
      const x = padL + eta * plotW;
      const y = padT + (1 - Math.min(1, profile[j] / yMax)) * plotH;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(padL + plotW, h - padB);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, padT, 0, h - padB);
    grad.addColorStop(0, "rgba(34, 211, 238, 0.35)");
    grad.addColorStop(1, "rgba(34, 211, 238, 0.04)");
    ctx.fillStyle = grad;
    ctx.fill();

    // Curve
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let j = 0; j < sim.ny; j++) {
      const eta = (j + 0.5) / sim.ny;
      const x = padL + eta * plotW;
      const y = padT + (1 - Math.min(1, profile[j] / yMax)) * plotH;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Cross-section average dashed line
    const m = sim.getProbeMetrics();
    const yAvg = padT + (1 - Math.min(1, m.cAvg / yMax)) * plotH;
    ctx.strokeStyle = "rgba(226, 232, 240, 0.5)";
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(padL, yAvg);
    ctx.lineTo(w - padR, yAvg);
    ctx.stroke();
    ctx.setLineDash([]);

    // Probe lateral marker
    const xProbe = padL + sim.probe.eta * plotW;
    const yProbe = padT + (1 - Math.min(1, m.cLocal / yMax)) * plotH;
    ctx.strokeStyle = "rgba(16, 185, 129, 0.7)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xProbe, padT);
    ctx.lineTo(xProbe, h - padB);
    ctx.stroke();

    ctx.fillStyle = "#10b981";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(xProbe, yProbe, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // =========================================================================
  // Render 5: Breakthrough Curve C(t) at Probe
  // =========================================================================
  function drawBreakthroughPlot() {
    const { ctx, w, h } = fitCanvas(el.breakCanvas);
    const padL = 44, padR = 12, padT = 10, padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = "#0c1320";
    ctx.fillRect(0, 0, w, h);

    const hist = sim.history;
    const tMax = Math.max(12, Math.ceil((sim.timeSec / 3600) / 6) * 6);
    let maxVal = 0.01;
    let peakLocal = 0;
    let peakTimeHr = 0;

    for (const pt of hist) {
      if (pt.cLocal > maxVal) maxVal = pt.cLocal;
      if (pt.cAvg > maxVal) maxVal = pt.cAvg;
      if (pt.cLocal > peakLocal) {
        peakLocal = pt.cLocal;
        peakTimeHr = pt.tHr;
      }
    }
    const yMax = maxVal * 1.18;

    // Grid & Y labels
    ctx.font = "10px JetBrains Mono, monospace";
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (let k = 0; k <= 3; k++) {
      const frac = k / 3;
      const y = padT + (1 - frac) * plotH;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - padR, y);
      ctx.stroke();
      ctx.fillStyle = "#6c809e";
      ctx.fillText(formatConcShort(frac * yMax), padL - 5, y);
    }

    // X ticks (Time in hours)
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    const stepT = tMax <= 24 ? 6 : tMax <= 60 ? 12 : 24;
    for (let t = 0; t <= tMax; t += stepT) {
      const x = padL + (t / tMax) * plotW;
      ctx.strokeStyle = "rgba(148, 163, 184, 0.12)";
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, h - padB);
      ctx.stroke();
      ctx.fillStyle = "#6c809e";
      ctx.fillText(`${t}h`, x, h - padB + 4);
    }

    if (hist.length >= 2) {
      // Dashed cross-section average
      ctx.strokeStyle = "rgba(148, 163, 184, 0.75)";
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      for (let i = 0; i < hist.length; i++) {
        const x = padL + (hist[i].tHr / tMax) * plotW;
        const y = padT + (1 - Math.min(1, hist[i].cAvg / yMax)) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Solid local probe breakthrough curve
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < hist.length; i++) {
        const x = padL + (hist[i].tHr / tMax) * plotW;
        const y = padT + (1 - Math.min(1, hist[i].cLocal / yMax)) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Peak annotation badge
      if (peakLocal > 1e-4) {
        ctx.fillStyle = "rgba(16, 185, 129, 0.9)";
        ctx.font = "600 10px JetBrains Mono, monospace";
        ctx.textAlign = "right";
        ctx.textBaseline = "top";
        ctx.fillText(`Peak: ${formatConc(peakLocal)} @ ${peakTimeHr.toFixed(1)}h`, w - padR - 4, padT + 2);
      }
    }
  }

  // =========================================================================
  // Update Telemetry & HUD Readouts
  // =========================================================================
  function updateTelemetry() {
    const tHr = sim.timeSec / 3600;
    el.txtClock.textContent = `t = ${tHr.toFixed(1)} hr`;

    const qCfs = sim.getScheduledFlowCfs(sim.timeSec);
    const qCms = qCfs * CFS_TO_CMS;
    el.txtCurrentFlow.textContent = `${Math.round(qCfs).toLocaleString()} cfs (${Math.round(qCms)} m\u00b3/s)`;

    const m = sim.getProbeMetrics();

    // Tide badge
    if (!sim.params.tidesEnabled) {
      el.badgeTide.textContent = "TIDES OFF";
      el.badgeTide.className = "tide-badge tide-off";
    } else if (m.uTide > 0.04) {
      el.badgeTide.textContent = "EBB \u2193";
      el.badgeTide.className = "tide-badge tide-ebb";
    } else if (m.uTide < -0.04) {
      el.badgeTide.textContent = "FLOOD \u2191";
      el.badgeTide.className = "tide-badge tide-flood";
    } else {
      el.badgeTide.textContent = "SLACK";
      el.badgeTide.className = "tide-badge tide-off";
    }

    el.telProbeLoc.textContent = `RM ${m.rm.toFixed(1)}`;
    el.telProbeBank.textContent = bankLabel(m.eta);
    el.txtTransverseTitle.textContent = `Cross-River Profile C(y) at RM ${m.rm.toFixed(1)}`;

    el.telProbeConc.textContent = formatConc(m.cLocal);
    el.telAvgConc.textContent = `Avg: ${formatConc(m.cAvg)}`;

    const dirStr = m.uLocal >= 0 ? "\u2193" : "\u2191 (rev)";
    el.telVelocity.textContent = `${m.uLocal.toFixed(2)} m/s ${dirStr}`;
    el.telVelocity.style.color = m.uLocal < 0 ? "#fbbf24" : "#fff";
    el.telVelSplit.textContent = `Fresh ${m.uFresh.toFixed(2)} | Tide ${m.uTide >= 0 ? "+" : ""}${m.uTide.toFixed(2)}`;

    el.telGeom.textContent = `W ${Math.round(m.width)} m`;
    el.telDepth.textContent = `H ${m.depth.toFixed(1)} m \u00b7 A ${Math.round(m.width * m.depth).toLocaleString()} m\u00b2`;

    el.telMixing.textContent = `E_T ${m.eT.toFixed(2)} m\u00b2/s`;
    el.telMixLen.textContent = `E_L ${m.eL.toFixed(1)} | L_m ~${m.mixLengthKm.toFixed(0)} km`;

    const massIn = sim.getMassInReachKg();
    el.telMass.textContent = `${massIn.toFixed(1)} kg in river`;
    el.telMassSub.textContent = `In: ${sim.totalMassInjectedKg.toFixed(0)} | Out: ${sim.totalMassExitedKg.toFixed(0)} kg`;
  }

  function renderAll() {
    drawRiverMap();
    drawHydrograph();
    drawLongitudinalPlot();
    drawTransversePlot();
    drawBreakthroughPlot();
    updateTelemetry();
  }

  // =========================================================================
  // UI Event Handlers
  // =========================================================================
  function syncSourceControls() {
    el.rngSourceRM.value = sim.source.rm.toFixed(1);
    el.txtSourceRM.textContent = `RM ${sim.source.rm.toFixed(1)}`;
    const pct = Math.round(sim.source.eta * 100);
    el.rngSourceEta.value = pct;
    el.txtSourceEta.textContent = bankLabel(sim.source.eta);
  }

  function updatePlayButton() {
    el.btnPlayPause.innerHTML = ui.playing ? "&#10074;&#10074; Pause" : "&#9654; Play";
  }

  el.btnPlayPause.addEventListener("click", () => {
    ui.playing = !ui.playing;
    updatePlayButton();
  });

  el.btnStep.addEventListener("click", () => {
    sim.step(3600);
    renderAll();
  });

  el.btnReset.addEventListener("click", () => {
    sim.reset();
    renderAll();
  });

  el.selSpeed.addEventListener("change", () => {
    ui.speedHrPerSec = parseFloat(el.selSpeed.value);
  });

  // Flow presets & loop
  el.selFlowPreset.addEventListener("change", () => {
    sim.setFlowPreset(el.selFlowPreset.value);
    renderAll();
  });

  el.chkLoopSchedule.addEventListener("change", () => {
    sim.schedule.loop = el.chkLoopSchedule.checked;
  });

  // Tidal controls
  el.chkTides.addEventListener("change", () => {
    sim.params.tidesEnabled = el.chkTides.checked;
    el.tideControlsWrap.style.opacity = el.chkTides.checked ? "1" : "0.4";
    sim.updateHydraulics(sim.timeSec);
    renderAll();
  });

  el.rngTideAmp.addEventListener("input", () => {
    sim.params.tidePeakVel = parseFloat(el.rngTideAmp.value);
    el.txtTideAmp.textContent = `${sim.params.tidePeakVel.toFixed(2)} m/s`;
    sim.updateHydraulics(sim.timeSec);
    renderAll();
  });

  el.selTidePhase.addEventListener("change", () => {
    sim.params.tidePhaseOffsetRad = parseFloat(el.selTidePhase.value);
    sim.updateHydraulics(sim.timeSec);
    renderAll();
  });

  // Pollutant mode toggle
  el.btnModeSlug.addEventListener("click", () => {
    sim.source.mode = "slug";
    sim.source.continuousActive = false;
    el.btnModeSlug.classList.add("active");
    el.btnModeCont.classList.remove("active");
    el.slugControls.style.display = "flex";
    el.contControls.style.display = "none";
    updateOutfallButton();
  });

  el.btnModeCont.addEventListener("click", () => {
    sim.source.mode = "continuous";
    el.btnModeCont.classList.add("active");
    el.btnModeSlug.classList.remove("active");
    el.slugControls.style.display = "none";
    el.contControls.style.display = "flex";
    updateOutfallButton();
  });

  function updateOutfallButton() {
    if (sim.source.continuousActive) {
      el.btnToggleOutfall.innerHTML = "&#9724; Stop Continuous Outfall";
      el.btnToggleOutfall.className = "btn btn-danger";
    } else {
      el.btnToggleOutfall.innerHTML = "&#9654; Start Continuous Outfall";
      el.btnToggleOutfall.className = "btn btn-amber";
    }
  }

  el.rngSlugMass.addEventListener("input", () => {
    sim.source.slugMassKg = parseFloat(el.rngSlugMass.value);
    el.txtSlugMass.textContent = `${sim.source.slugMassKg} kg`;
  });

  el.btnDropSlug.addEventListener("click", () => {
    sim.injectSlug();
    renderAll();
  });

  el.rngContRate.addEventListener("input", () => {
    sim.source.continuousRateKgHr = parseFloat(el.rngContRate.value);
    el.txtContRate.textContent = `${sim.source.continuousRateKgHr} kg/hr`;
  });

  el.btnToggleOutfall.addEventListener("click", () => {
    sim.source.continuousActive = !sim.source.continuousActive;
    updateOutfallButton();
  });

  el.btnClearRiver.addEventListener("click", () => {
    sim.clearPollutant();
    renderAll();
  });

  el.rngSourceRM.addEventListener("input", () => {
    sim.source.rm = parseFloat(el.rngSourceRM.value);
    syncSourceControls();
    renderAll();
  });

  el.rngSourceEta.addEventListener("input", () => {
    sim.source.eta = parseFloat(el.rngSourceEta.value) / 100;
    syncSourceControls();
    renderAll();
  });

  el.btnBankPA.addEventListener("click", () => {
    sim.source.eta = 0.05;
    syncSourceControls();
    renderAll();
  });
  el.btnBankCenter.addEventListener("click", () => {
    sim.source.eta = 0.50;
    syncSourceControls();
    renderAll();
  });
  el.btnBankNJ.addEventListener("click", () => {
    sim.source.eta = 0.95;
    syncSourceControls();
    renderAll();
  });

  // Mixing & decay sliders
  el.rngAlphaT.addEventListener("input", () => {
    sim.params.alphaT = parseFloat(el.rngAlphaT.value);
    el.txtAlphaT.textContent = sim.params.alphaT.toFixed(2);
    sim.updateHydraulics(sim.timeSec);
    renderAll();
  });

  el.rngAlphaL.addEventListener("input", () => {
    sim.params.alphaL = parseFloat(el.rngAlphaL.value);
    el.txtAlphaL.textContent = `${sim.params.alphaL.toFixed(0)}`;
    sim.updateHydraulics(sim.timeSec);
    renderAll();
  });

  el.rngDecay.addEventListener("input", () => {
    sim.params.decayPerDay = parseFloat(el.rngDecay.value);
    el.txtDecay.textContent = sim.params.decayPerDay === 0
      ? "0.00 (Conserv.)"
      : `${sim.params.decayPerDay.toFixed(2)} d\u207b\u00b9`;
  });

  // Map toolbar buttons
  el.btnToolSource.addEventListener("click", () => {
    ui.mapTool = "source";
    el.btnToolSource.classList.add("btn-active");
    el.btnToolProbe.classList.remove("btn-active");
  });

  el.btnToolProbe.addEventListener("click", () => {
    ui.mapTool = "probe";
    el.btnToolProbe.classList.add("btn-active");
    el.btnToolSource.classList.remove("btn-active");
  });

  function snapProbe(rm, eta) {
    sim.probe.rm = rm;
    sim.probe.eta = eta;
    sim.history = [];
    sim._lastHistoryTimeSec = -1e9;
    sim.recordHistory(true);
    renderAll();
  }

  el.btnSnapBaxter.addEventListener("click", () => snapProbe(110.3, 0.08));
  el.btnSnapBristol.addEventListener("click", () => snapProbe(117.8, 0.50));
  el.btnSnapPhila.addEventListener("click", () => snapProbe(100.2, 0.50));

  el.btnLogScale.addEventListener("click", () => {
    ui.logColor = !ui.logColor;
    el.btnLogScale.classList.toggle("btn-active", ui.logColor);
    el.btnLogScale.textContent = ui.logColor ? "Log Color" : "Linear Color";
    renderAll();
  });

  el.btnFlowArrows.addEventListener("click", () => {
    ui.showFlowArrows = !ui.showFlowArrows;
    el.btnFlowArrows.classList.toggle("btn-active", ui.showFlowArrows);
    renderAll();
  });

  el.btnWidthExag.addEventListener("click", () => {
    ui.widthExag = ui.widthExag > 1.5 ? 1.0 : 3.0;
    el.btnWidthExag.classList.toggle("btn-active", ui.widthExag > 1.5);
    el.btnWidthExag.innerHTML = ui.widthExag > 1.5 ? "Width: 3&times; Visual" : "Width: 1&times; True";
    renderAll();
  });

  // Welcome & Model Info Page
  function openWelcomeScreen() {
    ui.wasPlayingBeforeWelcome = ui.playing;
    ui.playing = false;
    updatePlayButton();
    if (ui.hasEntered) {
      el.btnEnterSimTop.innerHTML = "Return to Simulator &rarr;";
      el.btnEnterSimBottom.innerHTML = "Return to Simulator &rarr;";
    }
    el.welcomeScreen.scrollTop = 0;
    el.welcomeScreen.classList.add("open");
  }

  function closeWelcomeScreen() {
    el.welcomeScreen.classList.remove("open");
    if (!ui.hasEntered) {
      ui.hasEntered = true;
      ui.playing = true;
    } else {
      ui.playing = ui.wasPlayingBeforeWelcome;
    }
    updatePlayButton();
    renderAll();
  }

  el.btnOpenGuide.addEventListener("click", openWelcomeScreen);
  el.btnUnverifiedBadge.addEventListener("click", openWelcomeScreen);
  el.btnEnterSimTop.addEventListener("click", closeWelcomeScreen);
  el.btnEnterSimBottom.addEventListener("click", closeWelcomeScreen);

  // =========================================================================
  // Direct Mouse Interaction on River Map
  // =========================================================================
  function getCanvasMouse(canvas, e) {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  el.mapCanvas.addEventListener("mousedown", (e) => {
    const m = getCanvasMouse(el.mapCanvas, e);
    const pSrc = riverToPx(sim.source.rm, sim.source.eta);
    const pPrb = riverToPx(sim.probe.rm, sim.probe.eta);

    if (Math.hypot(m.x - pSrc.x, m.y - pSrc.y) < 16) {
      ui.draggingMarker = "source";
      return;
    }
    if (Math.hypot(m.x - pPrb.x, m.y - pPrb.y) < 16) {
      ui.draggingMarker = "probe";
      return;
    }

    // Click anywhere near the river to place active tool
    const hit = pxToRiver(m.x, m.y);
    if (hit.distPx < 55) {
      if (ui.mapTool === "source") {
        sim.source.rm = Math.max(100.5, Math.min(133.2, hit.rm));
        sim.source.eta = hit.eta;
        syncSourceControls();
        ui.draggingMarker = "source";
      } else {
        sim.probe.rm = Math.max(100.1, Math.min(133.3, hit.rm));
        sim.probe.eta = hit.eta;
        sim.history = [];
        sim._lastHistoryTimeSec = -1e9;
        sim.recordHistory(true);
        ui.draggingMarker = "probe";
      }
      renderAll();
    }
  });

  window.addEventListener("mousemove", (e) => {
    if (!ui.draggingMarker) return;
    const m = getCanvasMouse(el.mapCanvas, e);
    const hit = pxToRiver(m.x, m.y);
    if (ui.draggingMarker === "source") {
      sim.source.rm = Math.max(100.5, Math.min(133.2, hit.rm));
      sim.source.eta = hit.eta;
      syncSourceControls();
    } else if (ui.draggingMarker === "probe") {
      sim.probe.rm = Math.max(100.1, Math.min(133.3, hit.rm));
      sim.probe.eta = hit.eta;
      sim.history = [];
      sim._lastHistoryTimeSec = -1e9;
      sim.recordHistory(true);
    }
    renderAll();
  });

  window.addEventListener("mouseup", () => {
    ui.draggingMarker = null;
    ui.draggingHydroIdx = -1;
  });

  // =========================================================================
  // Direct Mouse Interaction on Hydrograph Editor
  // =========================================================================
  el.hydroCanvas.addEventListener("mousedown", (e) => {
    if (e.button === 2) return; // right-click handled by contextmenu
    const r = el.hydroCanvas.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const pts = sim.schedule.points;

    let closest = -1;
    let bestD = 14;
    for (let i = 0; i < pts.length; i++) {
      const p = hydroPtToPx(pts[i], r.width, r.height);
      const d = Math.hypot(mx - p.x, my - p.y);
      if (d < bestD) {
        bestD = d;
        closest = i;
      }
    }
    ui.draggingHydroIdx = closest;
  });

  window.addEventListener("mousemove", (e) => {
    if (ui.draggingHydroIdx < 0) return;
    const r = el.hydroCanvas.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const newPt = pxToHydroPt(mx, my, r.width, r.height);
    const pts = sim.schedule.points;
    const idx = ui.draggingHydroIdx;

    // Keep endpoints pinned to t=0 and t=duration
    if (idx === 0) {
      pts[0].t = 0;
      pts[0].qCfs = newPt.qCfs;
    } else if (idx === pts.length - 1) {
      pts[idx].t = sim.schedule.durationHours;
      pts[idx].qCfs = newPt.qCfs;
    } else {
      const minT = pts[idx - 1].t + 1;
      const maxT = pts[idx + 1].t - 1;
      pts[idx].t = Math.max(minT, Math.min(maxT, Math.round(newPt.t)));
      pts[idx].qCfs = newPt.qCfs;
    }
    sim.updateHydraulics(sim.timeSec);
    drawHydrograph();
    updateTelemetry();
  });

  el.hydroCanvas.addEventListener("dblclick", (e) => {
    const r = el.hydroCanvas.getBoundingClientRect();
    const newPt = pxToHydroPt(e.clientX - r.left, e.clientY - r.top, r.width, r.height);
    const pts = sim.schedule.points;
    if (newPt.t <= 1 || newPt.t >= sim.schedule.durationHours - 1) return;
    pts.push({ t: Math.round(newPt.t), qCfs: newPt.qCfs });
    pts.sort((a, b) => a.t - b.t);
    sim.updateHydraulics(sim.timeSec);
    drawHydrograph();
  });

  el.hydroCanvas.addEventListener("contextmenu", (e) => {
    e.preventDefault();
    const r = el.hydroCanvas.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const pts = sim.schedule.points;
    if (pts.length <= 2) return;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = hydroPtToPx(pts[i], r.width, r.height);
      if (Math.hypot(mx - p.x, my - p.y) < 12) {
        pts.splice(i, 1);
        sim.updateHydraulics(sim.timeSec);
        drawHydrograph();
        return;
      }
    }
  });

  // =========================================================================
  // Main Animation Loop
  // =========================================================================
  let lastFrameMs = performance.now();

  function tick(nowMs) {
    const dtRealSec = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
    lastFrameMs = nowMs;

    if (ui.playing) {
      const simDtSec = dtRealSec * ui.speedHrPerSec * 3600;
      sim.step(simDtSec);
    }

    renderAll();
    requestAnimationFrame(tick);
  }

  window.addEventListener("resize", () => renderAll());

  // Initial startup: drop an initial 500 kg slug at Bordentown (PA side) so the lab is live immediately
  syncSourceControls();
  updatePlayButton();
  sim.injectSlug(500);
  renderAll();
  requestAnimationFrame(tick);
})();
