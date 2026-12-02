/**
 * Delaware River Reach Geometry & Landmarks
 * From Trenton, NJ (Calhoun St / Head of Tide, RM 133.4)
 * to Philadelphia, PA (Ben Franklin Bridge, RM 100.0)
 *
 * Coordinates are real WGS84 (lat, lon) points tracing the Delaware River
 * channel centerline, paired with approximate channel width (m) and mean
 * hydraulic depth (m) based on NOAA Nautical Charts (12314) and USACE
 * Delaware River navigation channel data.
 */

const DELAWARE_RIVER_DATA = (() => {
  // Ordered downstream from Trenton (RM 133.4) to Philadelphia (RM 100.0)
  // width: approximate bank-to-bank width in meters
  // depth: approximate cross-section mean depth in meters (at mean tide)
  // tideAmp: relative M2 tidal velocity scaling factor (0 at Trenton head-of-tide -> 1.0 at Phila)
  const rawNodes = [
    { rm: 133.4, lat: 40.2206, lon: -74.7785, width: 310, depth: 2.2, tideAmp: 0.05 }, // Calhoun St Bridge / Trenton Falls
    { rm: 132.5, lat: 40.2125, lon: -74.7690, width: 330, depth: 2.8, tideAmp: 0.12 }, // Lower Trenton Bridge ("Trenton Makes")
    { rm: 131.5, lat: 40.2010, lon: -74.7605, width: 340, depth: 3.4, tideAmp: 0.18 }, // Morrisville / Trenton Marine Terminal
    { rm: 130.0, lat: 40.1820, lon: -74.7495, width: 360, depth: 4.0, tideAmp: 0.25 }, // Duck Island / Fairless Hills bend
    { rm: 128.4, lat: 40.1565, lon: -74.7185, width: 390, depth: 4.6, tideAmp: 0.34 }, // Bordentown / Crosswicks Creek
    { rm: 127.0, lat: 40.1430, lon: -74.7365, width: 410, depth: 5.0, tideAmp: 0.40 }, // Fieldsboro / Biles Island
    { rm: 125.5, lat: 40.1305, lon: -74.7640, width: 450, depth: 5.5, tideAmp: 0.47 }, // Tullytown / Penn Warner
    { rm: 123.5, lat: 40.1225, lon: -74.8035, width: 490, depth: 6.2, tideAmp: 0.54 }, // Florence / Newbold Island
    { rm: 121.5, lat: 40.1145, lon: -74.8350, width: 520, depth: 6.8, tideAmp: 0.60 }, // Roebling / Florence Bend
    { rm: 119.5, lat: 40.0970, lon: -74.8505, width: 560, depth: 7.3, tideAmp: 0.66 }, // Burlington Island
    { rm: 117.8, lat: 40.0818, lon: -74.8698, width: 580, depth: 7.8, tideAmp: 0.72 }, // Burlington-Bristol Bridge
    { rm: 115.6, lat: 40.0725, lon: -74.9060, width: 620, depth: 8.2, tideAmp: 0.77 }, // Croydon / Neshaminy Creek / Edgewater Park
    { rm: 113.5, lat: 40.0645, lon: -74.9385, width: 670, depth: 8.6, tideAmp: 0.82 }, // Beverly, NJ / Bensalem, PA
    { rm: 111.8, lat: 40.0520, lon: -74.9675, width: 710, depth: 9.0, tideAmp: 0.86 }, // Delanco / Andalusia
    { rm: 110.3, lat: 40.0365, lon: -74.9895, width: 740, depth: 9.3, tideAmp: 0.89 }, // Torresdale / Baxter Water Intake (PWD)
    { rm: 108.5, lat: 40.0200, lon: -75.0155, width: 770, depth: 9.7, tideAmp: 0.92 }, // Riverton / Holmesburg
    { rm: 107.1, lat: 40.0118, lon: -75.0415, width: 790, depth: 10.0, tideAmp: 0.94 }, // Tacony-Palmyra Bridge
    { rm: 104.8, lat: 39.9850, lon: -75.0665, width: 820, depth: 10.4, tideAmp: 0.96 }, // Betsy Ross Bridge / Bridesburg
    { rm: 103.0, lat: 39.9700, lon: -75.0910, width: 860, depth: 10.8, tideAmp: 0.98 }, // Port Richmond / Pennsauken
    { rm: 101.8, lat: 39.9635, lon: -75.1140, width: 890, depth: 11.1, tideAmp: 0.99 }, // Petty Island / Fishtown
    { rm: 100.0, lat: 39.9530, lon: -75.1348, width: 850, depth: 11.5, tideAmp: 1.00 }, // Ben Franklin Bridge / Philadelphia
  ];

  const LANDMARKS = [
    {
      id: "trenton",
      name: "Trenton (USGS 01463500)",
      shortName: "Trenton",
      rm: 133.4,
      bank: "NJ",
      type: "gauge",
      desc: "Calhoun St Bridge & Head of Tide. USGS stream gauge measures freshwater inflow."
    },
    {
      id: "bordentown",
      name: "Bordentown, NJ",
      shortName: "Bordentown",
      rm: 128.4,
      bank: "NJ",
      type: "town",
      desc: "Sharp bend at Crosswicks Creek where tidal excursion strengthens."
    },
    {
      id: "florence",
      name: "Florence / Newbold Is.",
      shortName: "Florence",
      rm: 123.5,
      bank: "NJ",
      type: "town",
      desc: "Transition into deeper navigation channel."
    },
    {
      id: "bristol",
      name: "Burlington–Bristol Bridge",
      shortName: "Bristol / Burlington",
      rm: 117.8,
      bank: "PA",
      type: "bridge",
      desc: "Mid-reach crossing between Bristol, PA and Burlington, NJ."
    },
    {
      id: "baxter",
      name: "Baxter Water Intake (Torresdale)",
      shortName: "Baxter Intake (PWD)",
      rm: 110.3,
      bank: "PA",
      type: "intake",
      desc: "Philadelphia Water Dept. intake on the PA bank (~60% of Philly's drinking water)."
    },
    {
      id: "tacony",
      name: "Tacony–Palmyra Bridge",
      shortName: "Tacony–Palmyra",
      rm: 107.1,
      bank: "PA",
      type: "bridge",
      desc: "Major crossing entering Northeast Philadelphia."
    },
    {
      id: "betsyross",
      name: "Betsy Ross Bridge",
      shortName: "Betsy Ross Br.",
      rm: 104.8,
      bank: "NJ",
      type: "bridge",
      desc: "Connects Bridesburg, PA and Pennsauken, NJ."
    },
    {
      id: "phila",
      name: "Philadelphia (Ben Franklin Br.)",
      shortName: "Philadelphia",
      rm: 100.0,
      bank: "PA",
      type: "city",
      desc: "Downstream boundary at Penn's Landing / Ben Franklin Bridge (RM 100.0)."
    }
  ];

  // Constants
  const RM_START = 133.4; // Trenton
  const RM_END = 100.0;   // Philadelphia
  const TOTAL_MILES = RM_START - RM_END; // 33.4 miles
  const MILES_TO_METERS = 1609.344;
  const TOTAL_LENGTH_M = TOTAL_MILES * MILES_TO_METERS; // ~53,752 m

  // Convert (lat, lon) to local planar km using equirectangular projection around 40.09°N
  const LAT0 = 40.09;
  const LON0 = -74.95;
  const COS_LAT0 = Math.cos((LAT0 * Math.PI) / 180);
  const DEG_LAT_KM = 111.132;
  const DEG_LON_KM = 111.320 * COS_LAT0;

  function projectLatLon(lat, lon) {
    return {
      xKm: (lon - LON0) * DEG_LON_KM,
      yKm: -(lat - LAT0) * DEG_LAT_KM // canvas y goes downward (north is up = negative y)
    };
  }

  // Catmull-Rom spline interpolation for smooth river centerline
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
    );
  }

  /**
   * Resample the river into Nx+1 evenly spaced longitudinal nodes by River Mile
   * from x = 0 (RM 133.4, Trenton) to x = L (RM 100.0, Philadelphia).
   */
  function buildGridGeometry(nx) {
    const projected = rawNodes.map((n) => ({
      ...n,
      ...projectLatLon(n.lat, n.lon),
      s: (RM_START - n.rm) / TOTAL_MILES // 0 at Trenton, 1 at Phila
    }));

    const nodes = [];
    for (let i = 0; i <= nx; i++) {
      const s = i / nx;
      const rm = RM_START - s * TOTAL_MILES;
      const xMeters = s * TOTAL_LENGTH_M;

      // Find enclosing segment in rawNodes
      let seg = 0;
      while (seg < projected.length - 2 && projected[seg + 1].s < s) {
        seg++;
      }
      const n0 = projected[Math.max(0, seg - 1)];
      const n1 = projected[seg];
      const n2 = projected[Math.min(projected.length - 1, seg + 1)];
      const n3 = projected[Math.min(projected.length - 1, seg + 2)];

      const denom = n2.s - n1.s || 1e-9;
      const t = Math.max(0, Math.min(1, (s - n1.s) / denom));

      const xKm = catmullRom(n0.xKm, n1.xKm, n2.xKm, n3.xKm, t);
      const yKm = catmullRom(n0.yKm, n1.yKm, n2.yKm, n3.yKm, t);
      const lat = catmullRom(n0.lat, n1.lat, n2.lat, n3.lat, t);
      const lon = catmullRom(n0.lon, n1.lon, n2.lon, n3.lon, t);

      // Linear interpolation for positive hydraulic properties (avoids spline overshoot)
      const width = n1.width + (n2.width - n1.width) * t;
      const depth = n1.depth + (n2.depth - n1.depth) * t;
      const tideAmp = n1.tideAmp + (n2.tideAmp - n1.tideAmp) * t;

      nodes.push({
        i,
        s,
        rm,
        xMeters,
        xKm,
        yKm,
        lat,
        lon,
        width,
        depth,
        tideAmp
      });
    }

    // Compute unit tangent (downstream) and unit normal pointing from PA bank (west/right) to NJ bank (east/left)
    // Looking downstream (SW direction): right bank is PA (NW), left bank is NJ (SE).
    // In canvas coords (x right = East, y down = South):
    // Downstream tangent (tx, ty) points roughly (-0.7, +0.7) (SW).
    // Rotating tangent 90° counter-clockwise in screen coords: (ty, -tx) points (+0.7, +0.7) = SE = NJ bank!
    // Wait: let's verify:
    // tx = -0.7 (west), ty = +0.7 (south).
    // (ty, -tx) = (+0.7, +0.7) -> +x is East, +y is South -> SE = NJ bank!
    // (-ty, tx) = (-0.7, -0.7) -> -x is West, -y is North -> NW = PA bank!
    // Let's double check! Going from PA (eta=0) to NJ (eta=1) goes in the (+ty, -tx) direction!
    for (let i = 0; i <= nx; i++) {
      const prev = nodes[Math.max(0, i - 1)];
      const next = nodes[Math.min(nx, i + 1)];
      const dx = next.xKm - prev.xKm;
      const dy = next.yKm - prev.yKm;
      const len = Math.hypot(dx, dy) || 1;
      const tx = dx / len;
      const ty = dy / len;
      // Normal pointing from PA bank (eta=0) toward NJ bank (eta=1)
      nodes[i].tx = tx;
      nodes[i].ty = ty;
      nodes[i].nx = ty;
      nodes[i].ny = -tx;
    }

    // Compute bounding box in km
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of nodes) {
      if (n.xKm < minX) minX = n.xKm;
      if (n.xKm > maxX) maxX = n.xKm;
      if (n.yKm < minY) minY = n.yKm;
      if (n.yKm > maxY) maxY = n.yKm;
    }

    return {
      nodes,
      bounds: { minX, maxX, minY, maxY },
      nx
    };
  }

  return {
    RM_START,
    RM_END,
    TOTAL_MILES,
    TOTAL_LENGTH_M,
    MILES_TO_METERS,
    LANDMARKS,
    rawNodes,
    buildGridGeometry
  };
})();
