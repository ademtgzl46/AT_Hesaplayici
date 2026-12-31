const test = require("node:test");
const assert = require("node:assert/strict");
const AT = require("../src/calc.js");

function approx(actual, expected, tol, msg) {
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg || "approx mismatch"}: expected ${expected} ± ${tol}, got ${actual}`
  );
}

test("1. Varsayılan p600_5 skaler regresyon testi", () => {
  const c = AT.compute(AT.PRESETS.p600_5);
  assert.equal(c.kn, 120);
  approx(c.zbn, 0.6, 1e-6, "Rbn");
  approx(c.sct, 5.0, 1e-6, "Sct");
  approx(c.rcable, 0.2225, 1e-6, "Rkablo");
  approx(c.scable, 5.5625, 1e-6, "Skablo");
  approx(c.sActual, 6.0625, 1e-6, "Sgerçek");
  approx(c.alfEff, 200 / 11.0625, 1e-5, "ALF'");
  approx(c.idoymaP_kA, 10.8488, 1e-2, "Idoyma (kA)");
  approx(c.eal, 40.0, 1e-6, "Eal");
  approx(c.vk, 34.0, 1e-6, "Vk");
});

test("2. Sıfır değer (0) regresyon testi — varsayılana dönmemeli", () => {
  const s = {
    ...AT.PRESETS.p600_5,
    xr: 0,
    dist: 0,
    rcontact: 0,
    rct: 0,
    krem: 0
  };
  const c = AT.compute(s);
  assert.equal(c.xr, 0);
  assert.equal(c.dist, 0);
  assert.equal(c.rcontact, 0);
  assert.equal(c.rctEff, 0);
  assert.equal(c.krem, 0);
  assert.equal(c.rcable, 0);
  assert.equal(c.tpMs, 0);
  assert.equal(c.ktdTal, 1);
  assert.equal(c.ktdInf, 1);
  approx(c.kappa, 1.02, 1e-6, "kappa at X/R=0");
});

test("3. Tam sayı olmayan Kn formatlama testi", () => {
  assert.equal(AT.formatKn(125 / 5), "25");
  assert.equal(AT.formatKn(600 / 5), "120");
  assert.equal(AT.formatKn(12 / 5), "2.40");
  assert.equal(AT.formatKn(100 / 3), "33.33");
});

test("4. Vektörel IEC 61869-2 (cosφ = 0.8) vs Skaler hesabı", () => {
  const scalar = AT.compute({ ...AT.PRESETS.p600_5, vectorMode: false });
  const vector = AT.compute({ ...AT.PRESETS.p600_5, vectorMode: true });

  assert.equal(vector.cosPhiN, 0.8);
  assert.ok(vector.eal < scalar.eal, "Sn>=5 VA için vektörel Eal skalerden küçük olmalı");
  const expectedZTotNom = Math.hypot(0.2 + 0.6 * 0.8, 0.6 * 0.6);
  approx(vector.zTotNom, expectedZTotNom, 1e-6, "ZtotNom vektörel");
  approx(vector.eal, 10 * 5 * expectedZTotNom, 1e-5, "Eal vektörel");

  // Sn < 5 VA için cosφ = 1.0 kuralı
  const smallSn = AT.compute({ ...AT.PRESETS.p600_5, sn: 2.5, vectorMode: true });
  assert.equal(smallSn.cosPhiN, 1.0);
  assert.equal(smallSn.xbn, 0);
});

test("5. Rct 20°C -> 75°C sıcaklık düzeltme katsayısı", () => {
  const s20 = { ...AT.PRESETS.p600_5, rct: 1.0, rctAt20: true };
  const c = AT.compute(s20);
  const expectedFactor = (234.5 + 75) / (234.5 + 20);
  approx(c.rctEff, expectedFactor, 1e-6, "Rct 75°C");
  approx(c.sct, 25 * expectedFactor, 1e-5, "Sct 75°C");
});

test("6. Geçici hal Tp, Ktd(tal), Ktd(∞) ve Krem etkisi", () => {
  const c0 = AT.compute({ ...AT.PRESETS.p600_5, freq: 50, xr: 10, tal: 20, krem: 0 });
  const c50 = AT.compute({ ...AT.PRESETS.p600_5, freq: 50, xr: 10, tal: 20, krem: 50 });
  const cInf = AT.compute({ ...AT.PRESETS.p600_5, freq: 50, xr: 10, tal: 9999, krem: 0 });

  const expectedTpMs = (10 / (2 * Math.PI * 50)) * 1000;
  approx(c0.tpMs, expectedTpMs, 1e-3, "Tp (ms)");
  approx(c0.ktdTal, 1 + 10 * (1 - Math.exp(-20 / expectedTpMs)), 1e-5, "Ktd(20 ms)");
  approx(cInf.ktdTal, 11, 1e-5, "Ktd(∞)");
  approx(c50.remFactor, 2.0, 1e-6, "remFactor at Krem=50%");
  approx(c50.ereqTR_tal, c0.ereqTR_tal * 2.0, 1e-4, "EreqTR doubles at Krem=50%");
});

test("7. Fiziksel akı-doyma dalga şekli simülasyonu", () => {
  // Doymasız AC (Ik << Idoyma)
  const wClean = AT.simulateWaveform(AT.compute({ ...AT.PRESETS.p600_5, ik: 3 }), "steady");
  assert.equal(wClean.saturated, false);
  assert.equal(wClean.tSatMs, null);
  assert.ok(wClean.rmsErrorAbsPct < 2.0, `Doymasız AC RMS hatası < %2 olmalı (got ${wClean.rmsErrorAbsPct})`);

  // Ağır doymuş AC (Ik >> Idoyma)
  const wSat = AT.simulateWaveform(AT.compute({ ...AT.PRESETS.p600_5, ik: 25 }), "steady");
  assert.equal(wSat.saturated, true);
  assert.ok(wSat.tSatMs !== null && wSat.tSatMs > 0);
  assert.ok(wSat.rmsErrorAbsPct > 10.0, `Ağır doymuş AC RMS hatası > %10 olmalı (got ${wSat.rmsErrorAbsPct})`);

  // Kararlı hal güvenli ancak DC bileşenli geçici doyma
  const cTr = AT.compute({ ...AT.PRESETS.p600_5, ik: 8, xr: 15, krem: 0 });
  assert.ok(cTr.idoymaP_kA > cTr.ik, "Kararlı hal güvenli olmalı");
  assert.equal(cTr.transientWave.saturated, true);
  assert.ok(cTr.tSatMs > 2 && cTr.tSatMs < 40, `t_sat makul ms aralığında olmalı (got ${cTr.tSatMs})`);

  // Aşırı büyük kapasite (M > 1 + X/R) -> tam asimetride bile doymaz
  const cHuge = AT.compute({ ...AT.PRESETS.p600_5, alf: 30, sn: 50, dist: 1, ik: 1, xr: 5, krem: 0 });
  assert.ok(cHuge.transientWave.M > 1 + cHuge.xr);
  assert.equal(cHuge.transientWave.saturated, false);
  assert.equal(cHuge.tSatMs, null);
});

test("8. Analitik Lmax tutarlılık testi (skaler ve vektörel)", () => {
  // Skaler mod
  const sScalar = { ...AT.PRESETS.p600_5, vectorMode: false, dist: 25 };
  const cScalar = AT.compute(sScalar);
  assert.ok(cScalar.lMax > 0 && Number.isFinite(cScalar.lMax));
  const atLmaxScalar = AT.compute({ ...sScalar, dist: cScalar.lMax });
  approx(atLmaxScalar.idoymaP_kA, sScalar.ik, 1e-2, "Skaler Idoyma(Lmax) == Ik");

  // Vektörel mod (reaktif cihaz ile)
  const sVec = {
    ...AT.PRESETS.p600_5,
    vectorMode: true,
    devices: [{ name: "Endüktif Röle", va: 2.5, pf: 0.8 }],
    dist: 10
  };
  const cVec = AT.compute(sVec);
  assert.ok(cVec.lMax > 0 && Number.isFinite(cVec.lMax));
  const atLmaxVec = AT.compute({ ...sVec, dist: cVec.lMax });
  approx(atLmaxVec.idoymaP_kA, sVec.ik, 1e-2, "Vektörel Idoyma(Lmax) == Ik");
});

test("9. Sınıf PX / PR / TPY modu doğrulaması", () => {
  const c = AT.compute(AT.PRESETS.px800_1);
  assert.equal(c.mode, "px");
  assert.equal(c.eSat, 400);
  assert.equal(c.ek, 400);
  approx(c.rctEff, 3.8 * AT.RCT_TEMP_FACTOR, 1e-5, "PX Rct 75°C");
  assert.ok(c.iexPctOfIk > 0 && c.iexPctOfIk < 1);
  approx(c.remFactor, 2.0, 1e-6, "PX Krem %50 -> 2x");
  approx(c.alfEff, c.ek / (c.isn * c.zTotActual), 1e-5, "PX ALF'");
});

test("10. Ölçü çekirdeği (FS5/FS10) modu — bant ve sayaç güvenliği", () => {
  // Alt yük (%25 altı)
  const cUnder = AT.compute({
    ...AT.PRESETS.m400_5,
    sn: 30,
    dist: 1,
    devices: [{ name: "Sayaç", va: 0.2, pf: 1.0 }]
  });
  assert.equal(cUnder.meterBurdenStatus, "underload");

  // Bant içi (Sgerçek ≈ 5.88 VA -> 10 VA için %58.8 Sn)
  const cOk = AT.compute({
    ...AT.PRESETS.m400_5,
    sn: 10,
    dist: 20,
    devices: [{ name: "Sayaç", va: 0.4, pf: 0.95 }]
  });
  assert.equal(cOk.meterBurdenStatus, "ok");
  assert.equal(cOk.meterSafe, true);

  // Aşırı yük (%100 üstü)
  const cOver = AT.compute({
    ...AT.PRESETS.m400_5,
    sn: 5,
    dist: 80,
    devices: [{ name: "Sayaç", va: 0.5, pf: 1.0 }]
  });
  assert.equal(cOver.meterBurdenStatus, "overload");

  // Sayaç sınırı aşımı (düşük sınır)
  const cRisk = AT.compute({
    ...AT.PRESETS.m400_5,
    sn: 30,
    fs: 10,
    meterLimit: 12,
    dist: 1,
    devices: [{ name: "Sayaç", va: 0.2, pf: 1.0 }]
  });
  assert.equal(cRisk.meterSafe, false);
});

test("11. Termal & Dinamik kısa devre kontrolü (IEC 60909 / IEC 61869-2)", () => {
  const cOk = AT.compute({ ...AT.PRESETS.p600_5, ith: 25, tth: 1, tk: 1, ik: 10, xr: 10 });
  approx(cOk.ithAllowed, 25, 1e-6);
  assert.equal(cOk.thermalOk, true);
  approx(cOk.kappa, 1.02 + 0.98 * Math.exp(-3 / 10), 1e-6);
  approx(cOk.idyn_kA, 62.5, 1e-6);
  assert.equal(cOk.dynamicOk, true);

  // tk = 4 s -> izin verilen Ith yarıya düşer (12.5 kA)
  const cFail = AT.compute({ ...AT.PRESETS.p600_5, ith: 25, tth: 1, tk: 4, ik: 15, xr: 10 });
  approx(cFail.ithAllowed, 12.5, 1e-6);
  assert.equal(cFail.thermalOk, false);
});

test("12. Çoklu cihaz yük toplama (vektörel ve skaler)", () => {
  const devices = [
    { name: "Cihaz 1", va: 3.0, pf: 1.0 },
    { name: "Cihaz 2", va: 4.0, pf: 0.6 }
  ];
  const sBase = { ...AT.PRESETS.p600_5, isn: 1, dist: 0, rcontact: 0, devices };
  const cScalar = AT.compute({ ...sBase, vectorMode: false });
  const cVec = AT.compute({ ...sBase, vectorMode: true });

  approx(cScalar.sDevicesSum, 7.0, 1e-6);
  approx(cScalar.sActual, 7.0, 1e-6);

  // Isn=1: R1=3, X1=0; R2=4*0.6=2.4, X2=4*0.8=3.2 -> R=5.4, X=3.2 -> Z=hypot(5.4, 3.2)
  approx(cVec.rDevices, 5.4, 1e-6);
  approx(cVec.xDevices, 3.2, 1e-6);
  approx(cVec.sDevices, Math.hypot(5.4, 3.2), 1e-6);
  assert.ok(cVec.sDevices < cScalar.sDevicesSum);
});

test("13. Otomatik çözüm önerileri (generateRecommendations)", () => {
  const sSat = { ...AT.PRESETS.p600_5, area: 2.5, dist: 80, ik: 14 };
  const cSat = AT.compute(sSat);
  assert.ok(cSat.idoymaP_kA < cSat.ik, "Test senaryosu doymuş olmalı");

  const recs = AT.generateRecommendations(sSat, cSat);
  assert.ok(recs.length >= 1 && recs.length <= 4);

  const after = AT.compute({ ...sSat, ...recs[0].patch });
  assert.ok(
    after.safetyFactor > cSat.safetyFactor,
    `İlk öneri (${recs[0].label}) güvenlik katsayısını artırmalı`
  );
});

test("14. Saha güvenlik uyarıları (düşük kesit & yüksek gerilim)", () => {
  const sDanger = {
    ...AT.PRESETS.px800_1,
    area: 1.5,
    ek: 800,
    ik: 40,
    ith: 25,
    tk: 1
  };
  const c = AT.compute(sDanger);
  const notices = AT.getSafetyNotices(sDanger, c);
  const codes = notices.map((n) => n.code);
  assert.ok(codes.includes("MIN_AREA"), "MIN_AREA uyarısı üretilmeli");
  assert.ok(codes.includes("HIGH_VOLTAGE"), "HIGH_VOLTAGE uyarısı üretilmeli");
  assert.ok(codes.includes("THERMAL_FAIL"), "THERMAL_FAIL uyarısı üretilmeli");
});
