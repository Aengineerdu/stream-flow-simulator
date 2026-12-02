/**
 * 2D Depth-Averaged Advection-Dispersion Engine
 * Curvilinear river-fitted coordinates (x, eta):
 *   x   in [0, L]   : longitudinal distance downstream from Trenton (RM 133.4 -> RM 100.0)
 *   eta in [0, 1]   : normalized transverse coordinate (0 = PA Bank, 0.5 = Center, 1 = NJ Bank)
 *
 * Numerics:
 *   - Conservative Finite-Volume formulation in cross-sectional area A(x) = W(x) * H(x)
 *   - Longitudinal advection: 2nd-order Van Leer TVD flux limiter (handles ebb & flood reversal)
 *   - Longitudinal dispersion: central difference flux
 *   - Transverse mixing: unconditionally stable Backward-Euler tridiagonal (Thomas) solver
 *   - First-order decay: exact exponential step
 */

const CFS_TO_CMS = 0.0283168466;
const CMS_TO_CFS = 1 / CFS_TO_CMS;
const M2_PERIOD_SEC = 12.4206 * 3600; // Principal lunar semi-diurnal M2 tide (12.42 hr)
const GRAVITY = 9.81;

const FLOW_PRESETS = {
  mean: {
    name: "Steady Annual Mean (11,500 cfs)",
    desc: "Typical long-term average Delaware River flow at USGS Trenton.",
    durationHours: 72,
    points: [
      { t: 0, qCfs: 11500 },
      { t: 24, qCfs: 11500 },
      { t: 48, qCfs: 11500 },
      { t: 72, qCfs: 11500 }
    ]
  },
  drought: {
    name: "Low Flow / Drought (2,500 cfs)",
    desc: "Summer drought baseflow. Strong tidal reversal & long residence time.",
    durationHours: 72,
    points: [
      { t: 0, qCfs: 2500 },
      { t: 24, qCfs: 2500 },
      { t: 48, qCfs: 2500 },
      { t: 72, qCfs: 2500 }
    ]
  },
  storm: {
    name: "Storm Hydrograph (5k -> 55k cfs)",
    desc: "Classic asymmetric storm runoff hydrograph with rapid rise and recession.",
    durationHours: 72,
    points: [
      { t: 0, qCfs: 5000 },
      { t: 8, qCfs: 6000 },
      { t: 16, qCfs: 38000 },
      { t: 22, qCfs: 55000 },
      { t: 32, qCfs: 32000 },
      { t: 48, qCfs: 14000 },
      { t: 72, qCfs: 7000 }
    ]
  },
  damPulse: {
    name: "Upstream Reservoir Release Pulse",
    desc: "Scheduled step release from upper basin reservoirs (3k -> 30k -> 3k cfs).",
    durationHours: 72,
    points: [
      { t: 0, qCfs: 3000 },
      { t: 10, qCfs: 3000 },
      { t: 12, qCfs: 30000 },
      { t: 30, qCfs: 30000 },
      { t: 34, qCfs: 3000 },
      { t: 72, qCfs: 3000 }
    ]
  },
  flood: {
    name: "Major Flood Event (65,000 cfs)",
    desc: "High-flow flood flushing event; freshwater dominates over tidal currents.",
    durationHours: 72,
    points: [
      { t: 0, qCfs: 65000 },
      { t: 24, qCfs: 65000 },
      { t: 48, qCfs: 65000 },
      { t: 72, qCfs: 65000 }
    ]
  }
};

class DelawareRiverSimulator {
  constructor(nx = 180, ny = 21) {
    this.nx = nx;
    this.ny = ny;
    this.geometry = DELAWARE_RIVER_DATA.buildGridGeometry(nx);
    this.dx = DELAWARE_RIVER_DATA.TOTAL_LENGTH_M / nx;
    this.dEta = 1 / ny;

    // Cell-centered static geometry arrays (length nx)
    this.width0 = new Float64Array(nx);
    this.depth0 = new Float64Array(nx);
    this.tideAmp = new Float64Array(nx);
    this.sCoord = new Float64Array(nx);
    this.rmCoord = new Float64Array(nx);

    for (let i = 0; i < nx; i++) {
      const n0 = this.geometry.nodes[i];
      const n1 = this.geometry.nodes[i + 1];
      this.width0[i] = 0.5 * (n0.width + n1.width);
      this.depth0[i] = 0.5 * (n0.depth + n1.depth);
      this.tideAmp[i] = 0.5 * (n0.tideAmp + n1.tideAmp);
      this.sCoord[i] = 0.5 * (n0.s + n1.s);
      this.rmCoord[i] = 0.5 * (n0.rm + n1.rm);
    }

    // Dynamic hydraulic arrays per cell (length nx)
    this.depth = new Float64Array(nx);
    this.area = new Float64Array(nx);
    this.uMean = new Float64Array(nx);     // Cross-section mean velocity (m/s, + downstream)
    this.uFresh = new Float64Array(nx);    // Freshwater component (m/s)
    this.uTide = new Float64Array(nx);     // Tidal component (m/s)
    this.eLong = new Float64Array(nx);     // Longitudinal dispersion E_L (m^2/s)
    this.eTrans = new Float64Array(nx);    // Transverse mixing E_T (m^2/s)

    // Face arrays (length nx + 1)
    this.qFace = new Float64Array(nx + 1);
    this.aFace = new Float64Array(nx + 1);
    this.eLFace = new Float64Array(nx + 1);

    // Normalized transverse velocity profile psi[j] (mean = 1.0)
    this.psi = new Float64Array(ny);
    this.buildTransverseProfile(0.22);

    // Concentration field C[i * ny + j] in mg/L (= g/m^3)
    this.C = new Float64Array(nx * ny);
    this.CNext = new Float64Array(nx * ny);

    // Scratch arrays for Thomas tridiagonal solver (size ny)
    this._aTri = new Float64Array(ny);
    this._bTri = new Float64Array(ny);
    this._cTri = new Float64Array(ny);
    this._dTri = new Float64Array(ny);

    // Scratch array for longitudinal advective & diffusive fluxes per lane (length nx + 1)
    this._fluxAdv = new Float64Array(nx + 1);
    this._fluxDiff = new Float64Array(nx + 1);
    this._qLane = new Float64Array(nx + 1);

    // Simulation parameters
    this.params = {
      tidesEnabled: true,
      tidePeakVel: 0.72,          // m/s peak M2 tidal velocity at Philadelphia
      tidePhaseOffsetRad: 0.0,    // initial tidal phase (0 = start of ebb)
      alphaT: 0.6,                // Fischer transverse mixing coeff (E_T = alphaT * H * u*)
      alphaL: 25.0,               // Sub-grid longitudinal dispersion coeff (E_L = alphaL * H * u*)
      manningN: 0.025,            // Manning's roughness coefficient
      decayPerDay: 0.0,           // First-order decay rate k (day^-1), 0 = conservative
      shearBeta: 0.22             // Transverse velocity shear intensity
    };

    // Flow schedule (piecewise linear in hours)
    this.schedule = {
      durationHours: 72,
      loop: false,
      points: FLOW_PRESETS.mean.points.map((p) => ({ ...p }))
    };

    // Point source configuration
    this.source = {
      rm: 128.4,                  // River mile (default Bordentown, ~18 mi above Baxter Intake)
      eta: 0.15,                  // Transverse position (0 = PA Bank, 0.5 = Center, 1 = NJ Bank)
      mode: "slug",               // "slug" (instantaneous spill) or "continuous"
      slugMassKg: 500,            // kg for instantaneous spill
      continuousRateKgHr: 120,    // kg/hr for continuous outfall
      continuousActive: false     // whether continuous outfall is currently discharging
    };

    // Monitoring probe configuration
    this.probe = {
      rm: 110.3,                  // Default at Baxter Water Intake (Torresdale)
      eta: 0.08                   // Near PA bank where the intake sits
    };

    // State & telemetry
    this.timeSec = 0;
    this.totalMassInjectedKg = 0;
    this.totalMassExitedKg = 0;
    this.totalMassDecayedKg = 0;

    // Breakthrough history at probe: { tHr, cLocal, cAvg, cPA, cNJ, qCfs, uLocal }
    this.history = [];
    this._lastHistoryTimeSec = -1e9;
    this.historyIntervalSec = 600; // record every 10 simulated minutes

    this.updateHydraulics(0);
  }

  buildTransverseProfile(beta) {
    let sum = 0;
    for (let j = 0; j < this.ny; j++) {
      const eta = (j + 0.5) / this.ny;
      const z = 2 * eta - 1; // -1 at PA bank, 0 at center, +1 at NJ bank
      const val = Math.max(0.35, 1 + beta * (1 - 3 * z * z));
      this.psi[j] = val;
      sum += val;
    }
    const mean = sum / this.ny;
    for (let j = 0; j < this.ny; j++) {
      this.psi[j] /= mean;
    }
  }

  setFlowPreset(presetKey) {
    const p = FLOW_PRESETS[presetKey];
    if (!p) return;
    this.schedule.durationHours = p.durationHours;
    this.schedule.points = p.points.map((pt) => ({ ...pt }));
    this.updateHydraulics(this.timeSec);
  }

  /**
   * Evaluate scheduled freshwater discharge Q(t) in cfs at time tSec.
   */
  getScheduledFlowCfs(tSec) {
    const pts = this.schedule.points;
    if (!pts || pts.length === 0) return 11500;
    let tHr = tSec / 3600;
    if (this.schedule.loop && this.schedule.durationHours > 0) {
      tHr = tHr % this.schedule.durationHours;
    }
    if (tHr <= pts[0].t) return pts[0].qCfs;
    if (tHr >= pts[pts.length - 1].t) return pts[pts.length - 1].qCfs;
    for (let k = 0; k < pts.length - 1; k++) {
      if (tHr >= pts[k].t && tHr <= pts[k + 1].t) {
        const dt = pts[k + 1].t - pts[k].t || 1e-9;
        const frac = (tHr - pts[k].t) / dt;
        return pts[k].qCfs + frac * (pts[k + 1].qCfs - pts[k].qCfs);
      }
    }
    return pts[pts.length - 1].qCfs;
  }

  /**
   * Update hydraulic quantities (depth, area, velocity, dispersion) across the reach.
   */
  updateHydraulics(tSec) {
    const qCfs = this.getScheduledFlowCfs(tSec);
    const qFreshCms = qCfs * CFS_TO_CMS;
    const { tidesEnabled, tidePeakVel, tidePhaseOffsetRad, alphaT, alphaL, manningN } = this.params;

    const omega = (2 * Math.PI) / M2_PERIOD_SEC;
    const sqrtG = Math.sqrt(GRAVITY);

    // Stage adjustment from freshwater flow (stronger near Trenton, muted in wide tidal lower reach)
    const flowRatio = Math.max(0.1, qCfs / 11500);
    const stageFactor = Math.pow(flowRatio, 0.36) - 1.0;

    for (let i = 0; i < this.nx; i++) {
      const s = this.sCoord[i]; // 0 Trenton -> 1 Phila
      const w = this.width0[i];

      // Tidal stage oscillation (approx +/- 0.85 m, phase lag ~2.4 hr from Phila to Trenton)
      const phaseLag = (1 - s) * (2.4 * 3600) * omega;
      const tidePhase = omega * tSec + tidePhaseOffsetRad - phaseLag;
      const dHTide = tidesEnabled ? 0.85 * Math.cos(tidePhase) : 0;

      // Freshwater stage rise
      const dHFlow = stageFactor * (1.35 * (1 - 0.65 * s));
      const h = Math.max(1.2, this.depth0[i] + dHFlow + dHTide);

      const prevArea = this.area[i];
      const area = w * h;
      if (prevArea > 0 && Math.abs(area - prevArea) > 1e-9) {
        // Preserve total pollutant mass M = A * dx * dEta * C as water stage rises or falls
        const scale = prevArea / area;
        const base = i * this.ny;
        for (let j = 0; j < this.ny; j++) {
          this.C[base + j] *= scale;
        }
      }
      const uFresh = qFreshCms / area;

      // Tidal velocity (+ = ebb/downstream, - = flood/upstream)
      // Current leads/lags stage by ~pi/2 in a partially standing estuarine wave
      const uTide = tidesEnabled ? tidePeakVel * this.tideAmp[i] * Math.sin(tidePhase) : 0;
      const uMean = uFresh + uTide;

      // Shear velocity from Manning's equation: u* = sqrt(g) * n * |U| / H^(1/6)
      const absU = Math.abs(uMean);
      const uStar = Math.max(0.008, (sqrtG * manningN * absU) / Math.pow(h, 1 / 6));

      // Fischer's transverse mixing & longitudinal dispersion coefficients
      const eT = Math.max(0.02, alphaT * h * uStar);
      // Add modest tidal trapping boost to E_L when tides are active
      const tidalDispBoost = tidesEnabled ? 12.0 * this.tideAmp[i] * Math.abs(uTide) : 0;
      const eL = Math.max(0.5, alphaL * h * uStar + tidalDispBoost);

      this.depth[i] = h;
      this.area[i] = area;
      this.uFresh[i] = uFresh;
      this.uTide[i] = uTide;
      this.uMean[i] = uMean;
      this.eTrans[i] = eT;
      this.eLong[i] = eL;
    }

    // Face values (length nx + 1)
    for (let f = 0; f <= this.nx; f++) {
      if (f === 0) {
        this.aFace[f] = this.area[0];
        this.qFace[f] = this.uMean[0] * this.area[0];
        this.eLFace[f] = this.eLong[0];
      } else if (f === this.nx) {
        this.aFace[f] = this.area[this.nx - 1];
        this.qFace[f] = this.uMean[this.nx - 1] * this.area[this.nx - 1];
        this.eLFace[f] = this.eLong[this.nx - 1];
      } else {
        this.aFace[f] = 0.5 * (this.area[f - 1] + this.area[f]);
        const uF = 0.5 * (this.uMean[f - 1] + this.uMean[f]);
        this.qFace[f] = uF * this.aFace[f];
        this.eLFace[f] = 0.5 * (this.eLong[f - 1] + this.eLong[f]);
      }
    }
  }

  rmToCellX(rm) {
    const s = (DELAWARE_RIVER_DATA.RM_START - rm) / DELAWARE_RIVER_DATA.TOTAL_MILES;
    return Math.max(0, Math.min(this.nx - 1, Math.floor(s * this.nx)));
  }

  etaToCellY(eta) {
    return Math.max(0, Math.min(this.ny - 1, Math.floor(eta * this.ny)));
  }

  /**
   * Inject an instantaneous pollutant slug (kg) at the current source (rm, eta).
   */
  injectSlug(massKg = this.source.slugMassKg, rm = this.source.rm, eta = this.source.eta) {
    const ix = this.rmToCellX(rm);
    const iy = this.etaToCellY(eta);
    const cellVol = this.area[ix] * this.dx * this.dEta; // m^3
    // 1 kg = 1000 g; g / m^3 = mg/L
    const dC = (massKg * 1000) / cellVol;
    this.C[ix * this.ny + iy] += dC;
    this.totalMassInjectedKg += massKg;
    this.recordHistory(true);
  }

  /**
   * Reset concentration field, clock, and probe history.
   */
  reset() {
    this.C.fill(0);
    this.CNext.fill(0);
    this.timeSec = 0;
    this.totalMassInjectedKg = 0;
    this.totalMassExitedKg = 0;
    this.totalMassDecayedKg = 0;
    this.history = [];
    this._lastHistoryTimeSec = -1e9;
    this.updateHydraulics(0);
    this.recordHistory(true);
  }

  /**
   * Clear pollutant only (keep clock running).
   */
  clearPollutant() {
    this.C.fill(0);
    this.CNext.fill(0);
    this.totalMassInjectedKg = 0;
    this.totalMassExitedKg = 0;
    this.totalMassDecayedKg = 0;
    this.history = [];
    this._lastHistoryTimeSec = -1e9;
    this.recordHistory(true);
  }

  /**
   * Van Leer TVD flux limiter: phi(r) = (r + |r|) / (1 + |r|)
   */
  static vanLeer(r) {
    if (r <= 0) return 0;
    return (2 * r) / (1 + r);
  }

  /**
   * Advance the 2D simulation by totalDtSec seconds using adaptive CFL sub-stepping.
   */
  step(totalDtSec) {
    if (totalDtSec <= 0) return;

    let remaining = totalDtSec;
    let safetyIter = 0;

    while (remaining > 1e-6 && safetyIter < 80) {
      safetyIter++;
      this.updateHydraulics(this.timeSec);

      // Compute stable dt from longitudinal advection CFL and longitudinal explicit diffusion
      let maxSpeed = 0.05;
      let maxEL = 1.0;
      const maxPsi = this.psi[Math.floor(this.ny / 2)] || 1.25;
      for (let i = 0; i < this.nx; i++) {
        const sp = Math.abs(this.uMean[i]) * maxPsi;
        if (sp > maxSpeed) maxSpeed = sp;
        if (this.eLong[i] > maxEL) maxEL = this.eLong[i];
      }

      const dtAdv = (0.7 * this.dx) / maxSpeed;
      const dtDiffX = (0.4 * this.dx * this.dx) / maxEL;
      const dt = Math.min(remaining, dtAdv, dtDiffX, 600);

      this._stepSub(dt);
      this.timeSec += dt;
      remaining -= dt;

      if (this.timeSec - this._lastHistoryTimeSec >= this.historyIntervalSec) {
        this.recordHistory(false);
      }
    }
  }

  /**
   * Single stable time sub-step dt (seconds).
   */
  _stepSub(dt) {
    const nx = this.nx;
    const ny = this.ny;
    const dx = this.dx;
    const dEta = this.dEta;
    const C = this.C;
    const CNext = this.CNext;
    const fluxAdv = this._fluxAdv;
    const fluxDiff = this._fluxDiff;
    const qLaneArr = this._qLane;

    // 1. Continuous source injection (if active)
    if (this.source.mode === "continuous" && this.source.continuousActive && this.source.continuousRateKgHr > 0) {
      const ix = this.rmToCellX(this.source.rm);
      const iy = this.etaToCellY(this.source.eta);
      const massKg = (this.source.continuousRateKgHr / 3600) * dt;
      const cellVol = this.area[ix] * dx * dEta;
      C[ix * ny + iy] += (massKg * 1000) / cellVol;
      this.totalMassInjectedKg += massKg;
    }

    // 2. Longitudinal Advection (Van Leer TVD) + Longitudinal Dispersion for each lateral lane j
    let massOutStepGrams = 0;

    for (let j = 0; j < ny; j++) {
      const psiJ = this.psi[j];

      // Compute longitudinal fluxes at all faces f = 0..nx
      for (let f = 0; f <= nx; f++) {
        const qLane = this.qFace[f] * psiJ * dEta; // m^3/s through face f in lane j
        qLaneArr[f] = qLane;

        if (f === 0) {
          // Upstream boundary (Trenton): clean inflow (C=0), zero-gradient outflow if reversing
          fluxAdv[0] = qLane >= 0 ? 0 : qLane * C[0 * ny + j];
          fluxDiff[0] = 0;
          continue;
        }
        if (f === nx) {
          // Downstream boundary (Philadelphia): zero-gradient outflow, clean inflow on flood tide
          const cOut = C[(nx - 1) * ny + j];
          fluxAdv[nx] = qLane >= 0 ? qLane * cOut : 0;
          fluxDiff[nx] = 0;
          continue;
        }

        const cL = C[(f - 1) * ny + j];
        const cR = C[f * ny + j];

        // Advective flux with Van Leer TVD limiter
        let cFace;
        if (qLane >= 0) {
          const cLL = f >= 2 ? C[(f - 2) * ny + j] : 0;
          const denom = cR - cL;
          const r = Math.abs(denom) > 1e-12 ? (cL - cLL) / denom : 0;
          cFace = cL + 0.5 * DelawareRiverSimulator.vanLeer(r) * denom;
        } else {
          const cRR = f <= nx - 2 ? C[(f + 1) * ny + j] : cR;
          const denom = cL - cR;
          const r = Math.abs(denom) > 1e-12 ? (cR - cRR) / denom : 0;
          cFace = cR + 0.5 * DelawareRiverSimulator.vanLeer(r) * denom;
        }

        fluxAdv[f] = qLane * cFace;
        fluxDiff[f] = -this.aFace[f] * dEta * this.eLFace[f] * ((cR - cL) / dx);
      }

      // Track mass leaving domain (grams = flux[g/s] * dt)
      massOutStepGrams += (fluxAdv[nx] + fluxDiff[nx] - (fluxAdv[0] + fluxDiff[0])) * dt;

      // Exact mass-conserving finite-volume update:
      // d(V*C)/dt = (F_adv,i - F_adv,i+1) + (F_diff,i - F_diff,i+1)
      for (let i = 0; i < nx; i++) {
        const vol = this.area[i] * dx * dEta;
        const cCurr = C[i * ny + j];
        const netFlux = (fluxAdv[i] - fluxAdv[i + 1]) + (fluxDiff[i] - fluxDiff[i + 1]);
        const cVal = cCurr + (dt / vol) * netFlux;
        CNext[i * ny + j] = cVal > 0 ? cVal : 0;
      }
    }

    this.totalMassExitedKg += massOutStepGrams / 1000;

    // 3. Transverse Mixing: Unconditionally stable Backward-Euler (Thomas tridiagonal solver)
    //    dC/dt = (E_T / W^2) * d^2C / d(eta)^2, with zero-flux BCs at j=0 and j=ny-1
    const aTri = this._aTri;
    const bTri = this._bTri;
    const cTri = this._cTri;
    const dTri = this._dTri;
    const invDEta2 = 1 / (dEta * dEta);

    for (let i = 0; i < nx; i++) {
      const w = this.width0[i];
      const lambda = (dt * this.eTrans[i] * invDEta2) / (w * w);
      const base = i * ny;

      if (lambda < 1e-10) {
        for (let j = 0; j < ny; j++) C[base + j] = CNext[base + j];
        continue;
      }

      // Assemble tridiagonal system
      for (let j = 0; j < ny; j++) {
        const left = j > 0 ? -lambda : 0;
        const right = j < ny - 1 ? -lambda : 0;
        aTri[j] = left;
        cTri[j] = right;
        bTri[j] = 1 - left - right;
        dTri[j] = CNext[base + j];
      }

      // Forward sweep
      for (let j = 1; j < ny; j++) {
        const m = aTri[j] / bTri[j - 1];
        bTri[j] -= m * cTri[j - 1];
        dTri[j] -= m * dTri[j - 1];
      }

      // Back substitution
      C[base + ny - 1] = Math.max(0, dTri[ny - 1] / bTri[ny - 1]);
      for (let j = ny - 2; j >= 0; j--) {
        const val = (dTri[j] - cTri[j] * C[base + j + 1]) / bTri[j];
        C[base + j] = val > 0 ? val : 0;
      }
    }

    // 4. First-order decay (optional)
    if (this.params.decayPerDay > 0) {
      const kSec = this.params.decayPerDay / 86400;
      const factor = Math.exp(-kSec * dt);
      const lostFrac = 1 - factor;
      let decayedGrams = 0;
      for (let i = 0; i < nx; i++) {
        const vol = this.area[i] * dx * dEta;
        const base = i * ny;
        for (let j = 0; j < ny; j++) {
          const cOld = C[base + j];
          if (cOld > 0) {
            decayedGrams += cOld * lostFrac * vol;
            C[base + j] = cOld * factor;
          }
        }
      }
      this.totalMassDecayedKg += decayedGrams / 1000;
    }
  }

  /**
   * Compute total pollutant mass currently inside the river reach (kg).
   */
  getMassInReachKg() {
    let totalGrams = 0;
    for (let i = 0; i < this.nx; i++) {
      const vol = this.area[i] * this.dx * this.dEta;
      const base = i * this.ny;
      let sumC = 0;
      for (let j = 0; j < this.ny; j++) sumC += this.C[base + j];
      totalGrams += sumC * vol;
    }
    return totalGrams / 1000;
  }

  /**
   * Sample concentration & hydraulic diagnostics at the monitoring probe.
   */
  getProbeMetrics() {
    const ix = this.rmToCellX(this.probe.rm);
    const iy = this.etaToCellY(this.probe.eta);
    const base = ix * this.ny;

    const cLocal = this.C[base + iy];
    const cPA = this.C[base + 0];
    const cCenter = this.C[base + Math.floor(this.ny / 2)];
    const cNJ = this.C[base + this.ny - 1];

    let sumC = 0;
    for (let j = 0; j < this.ny; j++) sumC += this.C[base + j];
    const cAvg = sumC / this.ny;

    const uMean = this.uMean[ix];
    const uLocal = uMean * this.psi[iy];
    const w = this.width0[ix];
    const h = this.depth[ix];
    const eT = this.eTrans[ix];
    const eL = this.eLong[ix];

    // Theoretical transverse mixing length L_m (bank release: 0.4 * U * W^2 / E_T, center: 0.1 * U * W^2 / E_T)
    const isNearCenter = Math.abs(this.source.eta - 0.5) < 0.15;
    const lmCoeff = isNearCenter ? 0.1 : 0.4;
    const mixLengthKm = (lmCoeff * Math.max(0.05, Math.abs(this.uFresh[ix])) * w * w) / (eT * 1000);

    return {
      ix,
      iy,
      rm: this.probe.rm,
      eta: this.probe.eta,
      cLocal,
      cAvg,
      cPA,
      cCenter,
      cNJ,
      uMean,
      uLocal,
      uFresh: this.uFresh[ix],
      uTide: this.uTide[ix],
      width: w,
      depth: h,
      eT,
      eL,
      mixLengthKm
    };
  }

  /**
   * Record a point in the breakthrough curve history for the current probe.
   */
  recordHistory(force = false) {
    if (!force && this.timeSec - this._lastHistoryTimeSec < this.historyIntervalSec) return;
    const m = this.getProbeMetrics();
    this.history.push({
      tHr: this.timeSec / 3600,
      cLocal: m.cLocal,
      cAvg: m.cAvg,
      cPA: m.cPA,
      cNJ: m.cNJ,
      qCfs: this.getScheduledFlowCfs(this.timeSec),
      uLocal: m.uLocal
    });
    if (this.history.length > 1200) {
      this.history.shift();
    }
    this._lastHistoryTimeSec = this.timeSec;
  }

  /**
   * Return longitudinal profiles along all nx cells: avg, PA bank, Center, NJ bank.
   */
  getLongitudinalProfiles() {
    const nx = this.nx;
    const ny = this.ny;
    const mid = Math.floor(ny / 2);
    const avg = new Float64Array(nx);
    const pa = new Float64Array(nx);
    const center = new Float64Array(nx);
    const nj = new Float64Array(nx);

    for (let i = 0; i < nx; i++) {
      const base = i * ny;
      let s = 0;
      for (let j = 0; j < ny; j++) s += this.C[base + j];
      avg[i] = s / ny;
      pa[i] = this.C[base + 0];
      center[i] = this.C[base + mid];
      nj[i] = this.C[base + ny - 1];
    }
    return { avg, pa, center, nj };
  }

  /**
   * Return transverse profile C(eta) across the river at a given river mile.
   */
  getTransverseProfile(rm = this.probe.rm) {
    const ix = this.rmToCellX(rm);
    const base = ix * this.ny;
    const prof = new Float64Array(this.ny);
    for (let j = 0; j < this.ny; j++) {
      prof[j] = this.C[base + j];
    }
    return { ix, width: this.width0[ix], profile: prof };
  }

  /**
   * Get maximum concentration anywhere in the river (mg/L).
   */
  getMaxConcentration() {
    let maxC = 0;
    for (let k = 0; k < this.C.length; k++) {
      if (this.C[k] > maxC) maxC = this.C[k];
    }
    return maxC;
  }
}
