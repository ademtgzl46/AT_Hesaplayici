/**
 * ==========================================================================
 * IEC 61869-2 Akım Trafosu Hesaplama Motoru (Saf / Sıfır Bağımlılık)
 * UMD: Tarayıcıda window.ATCalc, Node.js'de module.exports
 * ==========================================================================
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ATCalc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const STANDARD_AREAS = [1.5, 2.5, 4, 6, 10, 16];
  const STANDARD_SN = [2.5, 5, 10, 15, 30, 50];
  const STANDARD_ALF = [5, 10, 15, 20, 30];
  const RCT_TEMP_FACTOR = (234.5 + 75) / (234.5 + 20); // ≈ 1.21611 (Bakır 20°C -> 75°C)

  const CLASS_META = {
    "5P10": { alf: 10, errorPct: 5, label: "5P10", desc: "Bileşik hata ≤ %5, diferansiyel/mesafe ve hassas koruma için uygun." },
    "5P20": { alf: 20, errorPct: 5, label: "5P20", desc: "Bileşik hata ≤ %5, yüksek kısa devre ve hızlı koruma röleleri için ideal." },
    "5P30": { alf: 30, errorPct: 5, label: "5P30", desc: "Bileşik hata ≤ %5, çok yüksek X/R veya ağır geçici hal koşulları için." },
    "10P10": { alf: 10, errorPct: 10, label: "10P10", desc: "Bileşik hata ≤ %10, standart 50/51 aşırı akım röleleri için uygundur; 87/21 için önerilmez." },
    "10P20": { alf: 20, errorPct: 10, label: "10P20", desc: "Bileşik hata ≤ %10, yüksek arızalı 50/51 uygulamaları için; 87/21 için 5P tercih edilmelidir." },
    "CUSTOM": { alf: null, errorPct: null, label: "Özel ALF", desc: "Kullanıcı tanımlı doğruluk sınır katsayısı (ALF)." },
    "PX": { alf: null, errorPct: null, label: "Sınıf PX", desc: "Düşük kaçak reaktanslı, diz noktası gerilimi (Ek) ve mıknatıslanma akımı (Iex) tanımlı çekirdek (87B/87T/REF)." },
    "PR": { alf: null, errorPct: null, label: "Sınıf PR", desc: "Kalıcı akı katsayısı sınırlandırılmış (≤ %10) düşük kaçaklı koruma çekirdeği." },
    "TPY": { alf: null, errorPct: null, label: "Sınıf TPY", desc: "Hava aralıklı geçici hal koruma çekirdeği; düşük kalıcı akı (≤ %10), yüksek hız." },
    "0.2S": { label: "0.2S", desc: "Hassas faturalandırma ve enerji analizi (%1–%120 In aralığında sınıf doğruluğu)." },
    "0.2": { label: "0.2", desc: "Yüksek doğruluklu ticari ölçüm çekirdeği (%5–%120 In)." },
    "0.5S": { label: "0.5S", desc: "Genel faturalandırma ve tüketim sayaçları (%1–%120 In aralığında sınıf doğruluğu)." },
    "0.5": { label: "0.5", desc: "Standart pano ölçüm ve enerji izleme çekirdeği (%5–%120 In)." },
    "1": { label: "1", desc: "Yardımcı gösterge ve temel ampermetre ölçümleri." }
  };

  const DEVICE_PRESETS = [
    { id: "siemens_sip5", name: "Siemens SIPROTEC 5", va5: 0.15, va1: 0.05, pf: 1.0, category: "Koruma Rölesi" },
    { id: "abb_relion", name: "ABB Relion REF615/630", va5: 0.15, va1: 0.05, pf: 1.0, category: "Koruma Rölesi" },
    { id: "schneider_easergy", name: "Schneider Easergy P3/P5", va5: 0.20, va1: 0.05, pf: 1.0, category: "Koruma Rölesi" },
    { id: "ge_micom_sel", name: "GE MiCOM / SEL", va5: 0.25, va1: 0.10, pf: 1.0, category: "Koruma Rölesi" },
    { id: "electromech", name: "Elektromekanik Röle", va5: 3.0, va1: 3.0, pf: 0.8, category: "Röle" },
    { id: "digital_meter", name: "Dijital Ampermetre / Analizör", va5: 0.5, va1: 0.5, pf: 0.9, category: "Ölçü" },
    { id: "analog_meter", name: "Analog Ampermetre", va5: 1.5, va1: 1.5, pf: 0.8, category: "Ölçü" },
    { id: "energy_meter", name: "Elektronik Sayaç", va5: 0.4, va1: 0.4, pf: 0.95, category: "Ölçü" },
    { id: "custom", name: "Özel Cihaz", va5: 0.5, va1: 0.5, pf: 1.0, category: "Özel" }
  ];

  const PRESETS = {
    p600_5: {
      mode: "prot",
      ipn: 600, isn: 5, cls: "5P10", alf: 10, sn: 15, rct: 0.20,
      rctAt20: false, vectorMode: false,
      area: 4, dist: 25, loop: 2, rho: 0.0178,
      devices: [{ name: "Sayısal Koruma Rölesi", va: 0.5, pf: 1.0 }],
      rcontact: 0.00,
      ik: 10, xr: 10, freq: 50, tal: 20, krem: 0,
      ith: 25, tth: 1, tk: 1,
      ek: 200, iex: 30, pxType: "PX",
      mClass: "0.5S", fs: 5, meterLimit: 20
    },
    p1200_5: {
      mode: "prot",
      ipn: 1200, isn: 5, cls: "5P20", alf: 20, sn: 30, rct: 0.35,
      rctAt20: false, vectorMode: false,
      area: 6, dist: 60, loop: 2, rho: 0.0178,
      devices: [{ name: "Sayısal Koruma Rölesi", va: 0.5, pf: 1.0 }],
      rcontact: 0.00,
      ik: 20, xr: 12, freq: 50, tal: 20, krem: 0,
      ith: 31.5, tth: 1, tk: 1,
      ek: 400, iex: 30, pxType: "PX",
      mClass: "0.5S", fs: 5, meterLimit: 20
    },
    p1200_1: {
      mode: "prot",
      ipn: 1200, isn: 1, cls: "5P20", alf: 20, sn: 15, rct: 4.50,
      rctAt20: false, vectorMode: false,
      area: 2.5, dist: 150, loop: 2, rho: 0.0178,
      devices: [{ name: "Sayısal Koruma Rölesi", va: 0.2, pf: 1.0 }],
      rcontact: 0.00,
      ik: 25, xr: 15, freq: 50, tal: 20, krem: 0,
      ith: 31.5, tth: 1, tk: 1,
      ek: 450, iex: 30, pxType: "PX",
      mClass: "0.5S", fs: 5, meterLimit: 20
    },
    px800_1: {
      mode: "px",
      ipn: 800, isn: 1, cls: "5P20", alf: 20, sn: 15, rct: 3.80,
      rctAt20: true, vectorMode: false,
      area: 4, dist: 120, loop: 2, rho: 0.0178,
      devices: [{ name: "Diferansiyel Röle (87)", va: 0.1, pf: 1.0 }],
      rcontact: 0.05,
      ik: 25, xr: 15, freq: 50, tal: 20, krem: 50,
      ith: 31.5, tth: 1, tk: 1,
      ek: 400, iex: 30, pxType: "PX",
      mClass: "0.5S", fs: 5, meterLimit: 20
    },
    m400_5: {
      mode: "meter",
      ipn: 400, isn: 5, cls: "5P10", alf: 10, sn: 10, rct: 0.15,
      rctAt20: false, vectorMode: true,
      area: 4, dist: 15, loop: 2, rho: 0.0178,
      devices: [{ name: "Elektronik Sayaç (0.5S)", va: 0.4, pf: 0.95 }],
      rcontact: 0.05,
      ik: 16, xr: 8, freq: 50, tal: 20, krem: 0,
      ith: 25, tth: 1, tk: 1,
      ek: 200, iex: 30, pxType: "PX",
      mClass: "0.5S", fs: 5, meterLimit: 20
    }
  };

  function safeNum(val, fallback, min, max) {
    if (val === "" || val === null || val === undefined) return fallback;
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    let out = n;
    if (typeof min === "number" && out < min) out = min;
    if (typeof max === "number" && out > max) out = max;
    return out;
  }

  function cloneState(s) {
    const base = s || PRESETS.p600_5;
    return {
      ...PRESETS.p600_5,
      ...base,
      devices: Array.isArray(base.devices)
        ? base.devices.map((d) => ({
            name: typeof d.name === "string" ? d.name : "Cihaz",
            va: safeNum(d.va, 0, 0, 100),
            pf: safeNum(d.pf, 1.0, 0.1, 1.0)
          }))
        : PRESETS.p600_5.devices.map((d) => ({ ...d }))
    };
  }

  function formatKn(kn) {
    if (!Number.isFinite(kn)) return "—";
    if (Math.abs(kn - Math.round(kn)) < 1e-6) {
      return String(Math.round(kn));
    }
    return kn.toFixed(2);
  }

  /**
   * Fiziksel akı-integrasyonlu (Backward Euler) çekirdek doyma simülatörü.
   * modeType: "transient" (DC bileşen + X/R + Krem) | "steady" (simetrik AC)
   */
  function simulateWaveform(calc, modeType) {
    const freq = safeNum(calc.freq, 50, 10, 100);
    const omega = 2 * Math.PI * freq;
    const durationSec = 3 / freq;
    const durationMs = durationSec * 1000;
    const N = 600;
    const dt = durationSec / N;

    const M = calc.ereqSS > 1e-9 ? calc.eSat / calc.ereqSS : 1e6;
    const tpSec = calc.tpSec;
    const kremFrac = calc.kremFrac;

    const isTransient = modeType === "transient";
    const g0 = 0.005 / Math.max(M, 0.05);
    const kSat = 40;

    let psi = isTransient ? kremFrac * M : -Math.min(1, M);
    let tSatMs = null;
    let peakAbs = 1;
    let sumSqIdeal = 0;
    let sumSqActual = 0;

    const points = [];
    for (let i = 0; i <= N; i++) {
      const t = i * dt;
      const tMs = t * 1000;
      let ip;
      if (isTransient) {
        ip = (tpSec > 1e-6 ? Math.exp(-t / tpSec) : 0) - Math.cos(omega * t);
      } else {
        ip = Math.sin(omega * t);
      }

      if (i === 0) {
        points.push({ tMs, ip, is: ip, psi, sat: Math.abs(psi) >= M });
        if (Math.abs(ip) > peakAbs) peakAbs = Math.abs(ip);
        continue;
      }

      const wdt = omega * dt;
      const psiTrial = (psi + wdt * ip) / (1 + wdt * g0);
      let psiNext;
      let sat = false;

      if (psiTrial > M) {
        psiNext = (psi + wdt * (ip - g0 * M + kSat * M)) / (1 + wdt * kSat);
        sat = true;
      } else if (psiTrial < -M) {
        psiNext = (psi + wdt * (ip + g0 * M - kSat * M)) / (1 + wdt * kSat);
        sat = true;
      } else {
        psiNext = psiTrial;
      }

      const isVal = (psiNext - psi) / wdt;
      psi = psiNext;

      if (sat && tSatMs === null) {
        tSatMs = tMs;
      }

      sumSqIdeal += ip * ip;
      sumSqActual += isVal * isVal;

      const absIp = Math.abs(ip);
      const absIs = Math.abs(isVal);
      if (absIp > peakAbs) peakAbs = absIp;
      if (absIs > peakAbs) peakAbs = absIs;

      points.push({ tMs, ip, is: isVal, psi, sat });
    }

    const rmsIdeal = Math.sqrt(sumSqIdeal / N);
    const rmsActual = Math.sqrt(sumSqActual / N);
    const rmsErrorPct = rmsIdeal > 0 ? ((rmsIdeal - rmsActual) / rmsIdeal) * 100 : 0;

    return {
      modeType,
      points,
      tSatMs,
      saturated: tSatMs !== null,
      durationMs,
      rmsIdeal,
      rmsActual,
      rmsErrorPct,
      rmsErrorAbsPct: Math.abs(rmsErrorPct),
      peakScale: Math.max(1.1, peakAbs * 1.08),
      M
    };
  }

  /**
   * Analitik maksimum güvenli kablo mesafesi (Lmax) hesabı
   */
  function computeLmaxForArea(c, areaOverride) {
    const A = safeNum(areaOverride, c.area, 0.5, 240);
    const factor = c.loop * c.rho;
    if (factor <= 0) return { lMax: Infinity, lMaxNom: c.mode === "px" ? null : Infinity, lMinBurden: 0 };

    // Nominal yük sınırı (Sgerçek = Sn -> Zactual = Zbn)
    let lMaxNom = null;
    let lMinBurden = 0;
    if (c.mode !== "px") {
      const radNom = c.zbn * c.zbn - c.xActual * c.xActual;
      const rCableNom = radNom > 0 ? Math.sqrt(radNom) - c.rcontact - c.rDevices : -1;
      lMaxNom = rCableNom > 0 ? (rCableNom * A) / factor : 0;

      if (c.mode === "meter") {
        const zMin = (c.sn * (c.meterBurdenMinPct / 100)) / (c.isn * c.isn);
        const radMin = zMin * zMin - c.xActual * c.xActual;
        const rCableMin = radMin > 0 ? Math.sqrt(radMin) - c.rcontact - c.rDevices : -1;
        lMinBurden = rCableMin > 0 ? (rCableMin * A) / factor : 0;
      }
    }

    // Doyma sınırı (EreqSS = Esat)
    let lMaxSat = 0;
    if (c.ikSec > 0) {
      const zTotMax = c.eSat / c.ikSec;
      const rad = zTotMax * zTotMax - c.xActual * c.xActual;
      const rCableMax = rad > 0 ? Math.sqrt(rad) - c.rctEff - c.rcontact - c.rDevices : -1;
      lMaxSat = rCableMax > 0 ? (rCableMax * A) / factor : 0;
    } else {
      lMaxSat = Infinity;
    }

    const lMax = c.mode === "meter" ? (lMaxNom !== null ? lMaxNom : 0) : lMaxSat;
    return { lMax, lMaxSat, lMaxNom, lMinBurden };
  }

  function computeLmax(calc, areaOverride) {
    if (typeof areaOverride === "number") {
      return computeLmaxForArea(calc, areaOverride);
    }
    const own = computeLmaxForArea(calc, calc.area);
    const lMaxByArea = STANDARD_AREAS.map((area) => {
      const res = computeLmaxForArea(calc, area);
      const safe = calc.mode === "meter"
        ? calc.dist <= res.lMax + 1e-6 && calc.dist >= res.lMinBurden - 1e-6
        : calc.dist <= res.lMax + 1e-6;
      return {
        area,
        lMax: res.lMax,
        lMaxSat: res.lMaxSat,
        lMaxNom: res.lMaxNom,
        lMinBurden: res.lMinBurden,
        safe
      };
    });
    return {
      lMax: own.lMax,
      lMaxSat: own.lMaxSat,
      lMaxNom: own.lMaxNom,
      lMinBurden: own.lMinBurden,
      lMaxByArea
    };
  }

  /**
   * Ana IEC 61869-2 Hesaplama Fonksiyonu
   */
  function compute(rawState) {
    const s = rawState || PRESETS.p600_5;

    const mode = s.mode === "px" || s.mode === "meter" ? s.mode : "prot";
    const ipn = safeNum(s.ipn, 600, 1, 50000);
    const isn = Number(s.isn) === 1 ? 1 : 5;
    const cls = typeof s.cls === "string" && s.cls ? s.cls : "5P10";
    const alf = safeNum(s.alf, 10, 1, 200);
    const sn = safeNum(s.sn, 15, 0.5, 500);
    const rctInput = safeNum(s.rct, 0.2, 0, 100);
    const rctAt20 = Boolean(s.rctAt20);
    const vectorMode = Boolean(s.vectorMode);
    const area = safeNum(s.area, 4, 0.5, 240);
    const dist = safeNum(s.dist, 25, 0, 5000);
    const loop = Number(s.loop) === 1 ? 1 : 2;
    const rho = safeNum(s.rho, 0.0178, 0.005, 0.2);
    const rcontact = safeNum(s.rcontact, 0, 0, 50);
    const ik = safeNum(s.ik, 10, 0.05, 200);
    const xr = safeNum(s.xr, 10, 0, 150);
    const freq = Number(s.freq) === 60 ? 60 : 50;
    const rawTal = s.tal === Infinity || s.tal === "Infinity" ? Infinity : safeNum(s.tal, 20, 0, 10000);
    const tal = rawTal;
    const krem = safeNum(s.krem, 0, 0, 85);
    const ith = safeNum(s.ith, 25, 0.1, 200);
    const tth = safeNum(s.tth, 1, 0.1, 10);
    const tk = safeNum(s.tk, 1, 0.02, 10);

    // PX/PR/TPY parametreleri
    const pxType = s.pxType === "PR" || s.pxType === "TPY" ? s.pxType : "PX";
    const ek = safeNum(s.ek, 200, 1, 5000);
    const iex = safeNum(s.iex, 30, 0.1, 5000);

    // Ölçü çekirdeği parametreleri
    const mClass = typeof s.mClass === "string" && s.mClass ? s.mClass : "0.5S";
    const fs = safeNum(s.fs, 5, 1, 50);
    const meterLimit = safeNum(s.meterLimit, 20, 1, 100);

    const isn2 = isn * isn;
    const kn = ipn / isn;

    // Rct sıcaklık düzeltmesi (20°C -> 75°C)
    const rctEff = rctAt20 ? rctInput * RCT_TEMP_FACTOR : rctInput;
    const sct = isn2 * rctEff;

    // Kablo ve kontak yükleri
    const rcable = (loop * rho * dist) / area;
    const scable = isn2 * rcable;
    const scontact = isn2 * rcontact;

    // Çoklu cihaz (Burden Builder) listesi
    let deviceList;
    if (Array.isArray(s.devices)) {
      deviceList = s.devices;
    } else if (s.srelay !== undefined) {
      deviceList = [{ name: "Koruma Rölesi", va: safeNum(s.srelay, 0, 0, 100), pf: 1.0 }];
    } else {
      deviceList = PRESETS.p600_5.devices;
    }

    let rDevices = 0;
    let xDevices = 0;
    let sDevicesSum = 0;
    const devicesComputed = deviceList.map((d) => {
      const va = safeNum(d.va, 0, 0, 100);
      const pf = safeNum(d.pf, 1.0, 0.1, 1.0);
      const z = va / isn2;
      const r = vectorMode ? z * pf : z;
      const x = vectorMode ? z * Math.sqrt(Math.max(0, 1 - pf * pf)) : 0;
      rDevices += r;
      xDevices += x;
      sDevicesSum += va;
      return { name: typeof d.name === "string" ? d.name : "Cihaz", va, pf, z, r, x };
    });

    const zDevices = Math.hypot(rDevices, xDevices);
    const sDevices = isn2 * zDevices;

    // Toplam gerçek dış yük
    const rActual = rcable + rcontact + rDevices;
    const xActual = vectorMode ? xDevices : 0;
    const zActual = Math.hypot(rActual, xActual);
    const sActual = isn2 * zActual;
    const sActualScalar = scable + scontact + sDevicesSum;

    // Toplam sekonder devre empedansı (Rct dahil)
    const rTotActual = rctEff + rActual;
    const zTotActual = Math.hypot(rTotActual, xActual);
    const sTotActual = isn2 * zTotActual;

    // Nominal yük (IEC 61869-2: Sn >= 5 VA için cosφ = 0.8 endüktif)
    const zbn = sn / isn2;
    const cosPhiN = vectorMode && sn >= 5 ? 0.8 : 1.0;
    const sinPhiN = Math.sqrt(Math.max(0, 1 - cosPhiN * cosPhiN));
    const rbn = zbn * cosPhiN;
    const xbn = zbn * sinPhiN;
    const zTotNom = Math.hypot(rctEff + rbn, xbn);
    const sTotNom = isn2 * zTotNom;

    // Kısa devre sekonder akımı
    const ikSec = (ik * 1000) / kn;

    // Çekirdek moduna göre kapasite ve efektif katsayılar
    let compositeErrorPct = null;
    let alfEff = 0;
    let fsEff = 0;
    let eal = 0;
    let ealScalar = 0;
    let vectorDeltaPct = 0;
    let vk = 0;
    let eSat = 0;
    let idoymaS_A = 0;
    let idoymaP_A = 0;
    let idoymaP_kA = 0;
    let iexPctOfIk = null;
    let burdenPctSn = sn > 0 ? (sActual / sn) * 100 : 0;
    let meterBurdenMinPct = sn >= 5 ? 25 : (1 / sn) * 100;
    let meterBurdenStatus = "ok";
    let meterSafe = true;

    if (mode === "prot") {
      compositeErrorPct = cls.startsWith("10P") ? 10 : cls.startsWith("5P") ? 5 : null;
      alfEff = zTotActual > 0 ? alf * (zTotNom / zTotActual) : alf;
      eal = alf * isn * zTotNom;
      ealScalar = alf * isn * (rctEff + zbn);
      vectorDeltaPct = ealScalar > 0 ? ((eal - ealScalar) / ealScalar) * 100 : 0;
      vk = 0.85 * eal;
      eSat = eal;
      idoymaP_A = alfEff * ipn;
      idoymaP_kA = idoymaP_A / 1000;
      idoymaS_A = alfEff * isn;
    } else if (mode === "px") {
      eSat = ek;
      eal = ek;
      ealScalar = ek;
      vk = ek;
      alfEff = zTotActual > 0 ? ek / (isn * zTotActual) : Infinity;
      idoymaS_A = zTotActual > 0 ? ek / zTotActual : Infinity;
      idoymaP_A = idoymaS_A * kn;
      idoymaP_kA = idoymaP_A / 1000;
      iexPctOfIk = ikSec > 0 ? ((iex / 1000) / ikSec) * 100 : 0;
    } else {
      // mode === "meter"
      fsEff = zTotActual > 0 ? fs * (zTotNom / zTotActual) : fs;
      alfEff = fsEff;
      eal = fs * isn * zTotNom;
      ealScalar = fs * isn * (rctEff + zbn);
      vectorDeltaPct = ealScalar > 0 ? ((eal - ealScalar) / ealScalar) * 100 : 0;
      vk = 0.85 * eal;
      eSat = eal;
      idoymaS_A = fsEff * isn;
      idoymaP_A = fsEff * ipn;
      idoymaP_kA = idoymaP_A / 1000;
      meterBurdenStatus =
        burdenPctSn > 100 + 1e-6
          ? "overload"
          : burdenPctSn < meterBurdenMinPct - 1e-6
            ? "underload"
            : "ok";
      meterSafe = fsEff <= meterLimit + 1e-6;
    }

    // Arıza anı gerekli EMK ve geçici hal (DC bileşen + Krem)
    const ereqSS = ikSec * zTotActual;
    const omega = 2 * Math.PI * freq;
    const tpSec = xr / omega;
    const tpMs = tpSec * 1000;
    const ktdInf = 1 + xr;

    let ktdTal;
    if (tpMs <= 1e-6) {
      ktdTal = 1;
    } else if (!Number.isFinite(tal) || tal <= 0 || tal >= 9999) {
      ktdTal = ktdInf;
    } else {
      ktdTal = 1 + xr * (1 - Math.exp(-tal / tpMs));
    }

    const kremFrac = krem / 100;
    const remFactor = 1 / (1 - kremFrac);
    const ereqTR_tal = ereqSS * ktdTal * remFactor;
    const ereqTR_inf = ereqSS * ktdInf * remFactor;
    const safetyFactor = ik > 0 ? idoymaP_kA / ik : Infinity;

    // Termal & Dinamik kısa devre dayanımı (IEC 60909 / IEC 61869-2)
    const ithAllowed = tk > 0 ? ith * Math.sqrt(tth / tk) : Infinity;
    const thermalOk = ik <= ithAllowed + 1e-6;
    const kappa = xr > 0 ? 1.02 + 0.98 * Math.exp(-3 / xr) : 1.02;
    const iPeak_kA = kappa * Math.SQRT2 * ik;
    const idyn_kA = 2.5 * ith;
    const dynamicOk = iPeak_kA <= idyn_kA + 1e-6;

    const baseCalc = {
      mode, ipn, isn, isn2, kn, cls, alf, sn,
      rctInput, rctAt20, rctEff, rct: rctEff,
      vectorMode, area, dist, loop, rho, rcontact,
      devices: devicesComputed,
      srelay: sDevicesSum,
      ik, xr, freq, tal, krem, kremFrac, remFactor,
      ith, tth, tk,
      pxType, ek, iex, iexPctOfIk,
      mClass, fs, fsEff, meterLimit, meterBurdenMinPct, meterBurdenStatus, meterSafe,
      burdenPctSn,
      zbn, rbn, xbn, cosPhiN, sinPhiN,
      zTotNom, sTotNom, sct,
      rcable, scable, scontact,
      rDevices, xDevices, zDevices, sDevices, sDevicesSum,
      rActual, xActual, zActual, sActual, sActualScalar,
      rTotActual, zTotActual, sTotActual,
      compositeErrorPct, alfEff,
      idoymaP_A, idoymaP_kA, idoymaS_A,
      eal, ealScalar, vectorDeltaPct, vk, eSat,
      ikSec, ereqSS, omega, tpSec, tpMs,
      ktdInf, ktdTal, ereqTR: ereqTR_inf, ereqTR_tal, ereqTR_inf,
      safetyFactor,
      ithAllowed, thermalOk, kappa, iPeak_kA, idyn_kA, dynamicOk
    };

    // Analitik Lmax ve tablo
    const lmaxInfo = computeLmax(baseCalc);
    baseCalc.lMax = lmaxInfo.lMax;
    baseCalc.lMaxSat = lmaxInfo.lMaxSat;
    baseCalc.lMaxNom = lmaxInfo.lMaxNom;
    baseCalc.lMinBurden = lmaxInfo.lMinBurden;
    baseCalc.lMaxByArea = lmaxInfo.lMaxByArea;

    // Fiziksel dalga şekli özetleri
    baseCalc.steadyWave = simulateWaveform(baseCalc, "steady");
    baseCalc.transientWave = simulateWaveform(baseCalc, "transient");
    baseCalc.tSatMs = baseCalc.transientWave.tSatMs;
    baseCalc.rmsErrorTransientPct = baseCalc.transientWave.rmsErrorAbsPct;
    baseCalc.rmsErrorSteadyPct = baseCalc.steadyWave.rmsErrorAbsPct;

    return baseCalc;
  }

  /**
   * Tek tıkla uygulanabilir mühendislik çözüm önerileri (maks. 4 adet)
   */
  function generateRecommendations(rawState, calc) {
    const s = cloneState(rawState);
    const c = calc || compute(s);
    const recs = [];

    if (c.mode === "prot") {
      const talMsLimit = Number.isFinite(c.tal) && c.tal > 0 && c.tal < 9999 ? c.tal : c.tpMs;
      const needsFix =
        c.idoymaP_kA < c.ik ||
        c.sActual > c.sn ||
        (c.tSatMs !== null && c.tSatMs < talMsLimit);

      if (!needsFix) return [];

      // 1. Daha büyük standart kesit
      for (const a of STANDARD_AREAS) {
        if (a <= s.area) continue;
        const sim = compute({ ...s, area: a });
        if (sim.idoymaP_kA >= sim.ik && sim.sActual <= sim.sn) {
          recs.push({
            id: `area_${a}`,
            label: `Kesiti ${a} mm² yap`,
            detail: `Skablo: ${sim.scable.toFixed(2)} VA | Idoyma: ${sim.idoymaP_kA.toFixed(2)} kA (G.K. ${sim.safetyFactor.toFixed(2)}×)`,
            patch: { area: a }
          });
          break;
        }
      }

      // 2. Bir üst koruma sınıfı (5P20, 5P30)
      const nextClasses = [
        { cls: "5P20", alf: 20 },
        { cls: "5P30", alf: 30 }
      ];
      for (const nc of nextClasses) {
        if (nc.alf <= s.alf) continue;
        const sim = compute({ ...s, cls: nc.cls, alf: nc.alf });
        if (sim.idoymaP_kA >= sim.ik && (c.idoymaP_kA < c.ik || (c.tSatMs !== null && c.tSatMs < talMsLimit))) {
          recs.push({
            id: `cls_${nc.cls}`,
            label: `${nc.cls} sınıfına geç`,
            detail: `Eal: ${sim.eal.toFixed(1)} V | Idoyma: ${sim.idoymaP_kA.toFixed(2)} kA (G.K. ${sim.safetyFactor.toFixed(2)}×)`,
            patch: { cls: nc.cls, alf: nc.alf }
          });
          break;
        }
      }

      // 3. Bir üst standart Sn
      for (const snVal of STANDARD_SN) {
        if (snVal <= s.sn) continue;
        const sim = compute({ ...s, sn: snVal });
        if (sim.idoymaP_kA >= sim.ik && sim.sActual <= sim.sn) {
          recs.push({
            id: `sn_${snVal}`,
            label: `Nominal gücü ${snVal} VA yap`,
            detail: `Eal: ${sim.eal.toFixed(1)} V | Yük oranı: %${sim.burdenPctSn.toFixed(0)}`,
            patch: { sn: snVal }
          });
          break;
        }
      }

      // 4. 5 A -> 1 A geçişi (tipik 25x Rct ölçeklemesi ile)
      if (s.isn === 5) {
        const scaledRct = Math.min(25, Math.max(0.5, Number((s.rct * 25).toFixed(2))));
        const sim = compute({ ...s, isn: 1, rct: scaledRct });
        if (sim.safetyFactor > c.safetyFactor * 1.1) {
          recs.push({
            id: "isn_1",
            label: `1 A sekondere geç`,
            detail: `Rct ≈ ${scaledRct} Ω varsayımıyla Skablo: ${sim.scable.toFixed(3)} VA | G.K. ${sim.safetyFactor.toFixed(2)}×`,
            patch: { isn: 1, rct: scaledRct }
          });
        }
      }
    } else if (c.mode === "px") {
      if (c.ek >= c.ereqSS && c.ek >= c.ereqTR_tal) return [];

      // 1. Önerilen minimum Ek (10 V katına yuvarla)
      const targetEkSS = Math.ceil(c.ereqSS / 10) * 10;
      const targetEkTR = Math.ceil(c.ereqTR_tal / 10) * 10;
      if (c.ek < c.ereqSS) {
        recs.push({
          id: "ek_ss",
          label: `Ek değerini ${targetEkSS} V yap (AC)`,
          detail: `Kararlı hal doymaması için minimum Ek ≥ ${c.ereqSS.toFixed(0)} V`,
          patch: { ek: targetEkSS }
        });
      }
      if (targetEkTR > targetEkSS && c.ek < c.ereqTR_tal && targetEkTR <= 5000) {
        recs.push({
          id: "ek_tr",
          label: `Ek değerini ${targetEkTR} V yap (t_al)`,
          detail: `tal = ${c.tal} ms ve Krem = %${c.krem} için geçici hal doymaması`,
          patch: { ek: targetEkTR }
        });
      }

      // 2. Kesit artırımı
      for (const a of STANDARD_AREAS) {
        if (a <= s.area) continue;
        const sim = compute({ ...s, area: a });
        if (sim.ek >= sim.ereqSS && sim.ereqSS < c.ereqSS * 0.95) {
          recs.push({
            id: `px_area_${a}`,
            label: `Kesiti ${a} mm² yap`,
            detail: `Gerekli AC Ek: ${sim.ereqSS.toFixed(0)} V (Skablo: ${sim.scable.toFixed(2)} VA)`,
            patch: { area: a }
          });
          break;
        }
      }

      // 3. 1 A sekondere geç
      if (s.isn === 5) {
        const scaledRct = Math.min(25, Math.max(0.5, Number((s.rct * 25).toFixed(2))));
        const sim = compute({ ...s, isn: 1, rct: scaledRct });
        if (sim.safetyFactor > c.safetyFactor * 1.1) {
          recs.push({
            id: "px_isn_1",
            label: `1 A sekondere geç`,
            detail: `Rct ≈ ${scaledRct} Ω ile Skablo: ${sim.scable.toFixed(3)} VA | G.K. ${sim.safetyFactor.toFixed(2)}×`,
            patch: { isn: 1, rct: scaledRct }
          });
        }
      }
    } else {
      // mode === "meter"
      if (c.meterBurdenStatus === "underload") {
        const smaller = STANDARD_SN.slice().reverse().find((snVal) => {
          if (snVal >= s.sn) return false;
          const sim = compute({ ...s, sn: snVal });
          return sim.meterBurdenStatus === "ok";
        });
        if (smaller !== undefined) {
          const sim = compute({ ...s, sn: smaller });
          recs.push({
            id: `m_sn_${smaller}`,
            label: `Nominal gücü ${smaller} VA'ya düşür`,
            detail: `Yük oranı: %${sim.burdenPctSn.toFixed(1)} (Sınıf doğruluk bandında) | FS': ${sim.fsEff.toFixed(2)}`,
            patch: { sn: smaller }
          });
        }
      } else if (c.meterBurdenStatus === "overload") {
        const larger = STANDARD_SN.find((snVal) => {
          if (snVal <= s.sn) return false;
          const sim = compute({ ...s, sn: snVal });
          return sim.meterBurdenStatus === "ok";
        });
        if (larger !== undefined) {
          const sim = compute({ ...s, sn: larger });
          recs.push({
            id: `m_sn_${larger}`,
            label: `Nominal gücü ${larger} VA'ya çıkar`,
            detail: `Yük oranı: %${sim.burdenPctSn.toFixed(1)} | FS': ${sim.fsEff.toFixed(2)}`,
            patch: { sn: larger }
          });
        }
        const biggerArea = STANDARD_AREAS.find((a) => {
          if (a <= s.area) return false;
          const sim = compute({ ...s, area: a });
          return sim.sActual <= sim.sn;
        });
        if (biggerArea !== undefined) {
          const sim = compute({ ...s, area: biggerArea });
          recs.push({
            id: `m_area_${biggerArea}`,
            label: `Kesiti ${biggerArea} mm² yap`,
            detail: `Skablo: ${sim.scable.toFixed(2)} VA | Yük oranı: %${sim.burdenPctSn.toFixed(1)}`,
            patch: { area: biggerArea }
          });
        }
      }

      if (!c.meterSafe) {
        if (s.fs > 5) {
          const sim = compute({ ...s, fs: 5 });
          recs.push({
            id: "m_fs5",
            label: "FS5 çekirdek seç",
            detail: `Efektif FS': ${sim.fsEff.toFixed(2)} (Sayaç sınırı: ${sim.meterLimit})`,
            patch: { fs: 5 }
          });
        }
        const smallerSn = STANDARD_SN.slice().reverse().find((snVal) => {
          if (snVal >= s.sn) return false;
          const sim = compute({ ...s, sn: snVal });
          return sim.meterSafe && sim.sActual <= sim.sn;
        });
        if (smallerSn !== undefined) {
          const sim = compute({ ...s, sn: smallerSn });
          recs.push({
            id: `m_safe_sn_${smallerSn}`,
            label: `Nominal gücü ${smallerSn} VA yap`,
            detail: `FS' ${sim.fsEff.toFixed(2)} ≤ ${sim.meterLimit} (sayaç korumalı)`,
            patch: { sn: smallerSn }
          });
        }
      }
    }

    return recs.slice(0, 4);
  }

  /**
   * Saha güvenlik ve şartname uyarıları
   */
  function getSafetyNotices(rawState, calc) {
    const c = calc || compute(rawState);
    const notices = [];

    if (c.area < 2.5) {
      notices.push({
        level: "warn",
        code: "MIN_AREA",
        title: "Minimum Kablo Kesiti Uyarısı",
        message: `Seçilen kesit (${c.area} mm²) düşük. TEİAŞ/TEDAŞ şartnameleri gereği AT sekonder devrelerinde mekanik dayanım ve güvenlik için en az 2.5 mm² (tercihen 4 mm²) bakır kablo önerilir.`
      });
    }

    if (c.eSat > 500) {
      notices.push({
        level: "danger",
        code: "HIGH_VOLTAGE",
        title: "Yüksek Sekonder Gerilim Riski",
        message: `Doğruluk/diz noktası gerilimi (${c.eSat.toFixed(0)} V) 500 V üzerindedir. Açık devre durumunda ölümcül tepe gerilimleri oluşabileceğinden kısa devre köprülemeli test klemensi ve kilitli terminal zorunludur.`
      });
    }

    if (c.mode === "prot" && c.cls.startsWith("10P")) {
      notices.push({
        level: "info",
        code: "CLASS_10P",
        title: "10P Sınıfı Notu (Bileşik Hata ≤ %10)",
        message: "10P sınıfları 50/51 aşırı akım röleleri için uygundur. Diferansiyel (87) veya mesafe (21) koruması kullanılıyorsa 5P veya PX/TPY sınıfı değerlendirilmelidir."
      });
    }

    if (!c.thermalOk) {
      notices.push({
        level: "danger",
        code: "THERMAL_FAIL",
        title: "Termal Kısa Devre Dayanımı Aşıldı",
        message: `Şebeke kısa devre akımı (${c.ik.toFixed(1)} kA), tk=${c.tk} s süresi için izin verilen termal akımdan (${c.ithAllowed.toFixed(2)} kA) büyüktür.`
      });
    }

    if (!c.dynamicOk) {
      notices.push({
        level: "danger",
        code: "DYNAMIC_FAIL",
        title: "Dinamik Kısa Devre Dayanımı Aşıldı",
        message: `Tepe arıza akımı (${c.iPeak_kA.toFixed(1)} kA), AT dinamik dayanım sınırından (${c.idyn_kA.toFixed(1)} kA) büyüktür.`
      });
    }

    return notices;
  }

  return {
    STANDARD_AREAS,
    STANDARD_SN,
    STANDARD_ALF,
    RCT_TEMP_FACTOR,
    CLASS_META,
    DEVICE_PRESETS,
    PRESETS,
    safeNum,
    cloneState,
    formatKn,
    compute,
    computeLmax,
    simulateWaveform,
    generateRecommendations,
    getSafetyNotices
  };
});
