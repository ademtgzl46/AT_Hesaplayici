/**
 * ==========================================================================
 * AT Hesaplayıcı v2.0 — Ana Uygulama Katmanı (UI & Durum Yönetimi)
 * Bağımlılıklar: window.ATCalc (src/calc.js), window.ATCharts (src/charts.js)
 * ==========================================================================
 */
(function () {
  "use strict";

  const C = window.ATCalc;
  const CH = window.ATCharts;
  if (!C || !CH) {
    console.error("ATCalc veya ATCharts modülü yüklenemedi.");
    return;
  }

  const STORAGE_STATE_KEY = "at_hesaplayici_state_v2";
  const STORAGE_THEME_KEY = "at_hesaplayici_theme";
  const STORAGE_PROJECT_KEY = "at_hesaplayici_project_v2";

  const $ = (id) => document.getElementById(id);

  function fmt(val, dec = 2) {
    if (!Number.isFinite(val)) return "—";
    return Number(val).toFixed(dec);
  }

  function escapeHtml(str) {
    return String(str === null || str === undefined ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function parseInputNum(el, fallback) {
    if (!el) return fallback;
    const raw = el.value.trim();
    if (raw === "") return fallback;
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  }

  // Toast bildirimi
  let toastTimer = null;
  function showToast(msg, duration = 2800) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), duration);
  }

  // Pano kopyalama (Clipboard API + execCommand fallback)
  function copyText(text, successMsg) {
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard
        .writeText(text)
        .then(() => showToast(successMsg))
        .catch(() => fallbackCopy(text, successMsg));
    } else {
      fallbackCopy(text, successMsg);
    }
  }

  function fallbackCopy(text, successMsg) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      showToast(successMsg);
    } catch (err) {
      showToast("Kopyalama sırasında bir hata oluştu.");
    }
    document.body.removeChild(ta);
  }

  function modeLabel(mode) {
    if (mode === "px") return "Sınıf PX / PR / TPY";
    if (mode === "meter") return "Ölçü Çekirdeği (FS)";
    return "Koruma Çekirdeği (5P/10P)";
  }

  // ========================================================================
  // URL & LOCALSTORAGE KALICILIĞI
  // ========================================================================
  function encodeStateToQuery(s) {
    const p = new URLSearchParams();
    p.set("mode", s.mode);
    p.set("ipn", String(s.ipn));
    p.set("isn", String(s.isn));
    p.set("cls", s.cls);
    p.set("alf", String(s.alf));
    p.set("sn", String(s.sn));
    p.set("rct", String(s.rct));
    if (s.rctAt20) p.set("r20", "1");
    if (s.vectorMode) p.set("vec", "1");
    p.set("area", String(s.area));
    p.set("dist", String(s.dist));
    p.set("loop", String(s.loop));
    p.set("rho", String(s.rho));
    p.set("rc", String(s.rcontact));
    p.set("ik", String(s.ik));
    p.set("xr", String(s.xr));
    p.set("f", String(s.freq));
    p.set("tal", Number.isFinite(s.tal) ? String(s.tal) : "9999");
    p.set("krem", String(s.krem));
    p.set("ith", String(s.ith));
    p.set("tth", String(s.tth));
    p.set("tk", String(s.tk));
    if (s.mode === "px") {
      p.set("pxt", s.pxType);
      p.set("ek", String(s.ek));
      p.set("iex", String(s.iex));
    }
    if (s.mode === "meter") {
      p.set("mc", s.mClass);
      p.set("fs", String(s.fs));
      p.set("ml", String(s.meterLimit));
    }
    try {
      const devStr = JSON.stringify(s.devices);
      if (devStr.length < 700) {
        p.set("dev", devStr);
      }
    } catch (e) {
      // ignore
    }
    return p.toString();
  }

  function parseStateFromUrl() {
    const search = window.location.search;
    if (!search || search.length < 3) return null;
    const p = new URLSearchParams(search);
    if (!p.has("ipn") && !p.has("mode")) return null;

    const base = C.cloneState(C.PRESETS.p600_5);
    const num = (key, def, min, max) => (p.has(key) ? C.safeNum(p.get(key), def, min, max) : def);

    const modeVal = p.get("mode");
    base.mode = modeVal === "px" || modeVal === "meter" ? modeVal : "prot";
    base.ipn = num("ipn", base.ipn, 1, 50000);
    base.isn = p.get("isn") === "1" ? 1 : 5;
    if (p.has("cls")) base.cls = p.get("cls");
    base.alf = num("alf", base.alf, 1, 200);
    base.sn = num("sn", base.sn, 0.5, 500);
    base.rct = num("rct", base.rct, 0, 100);
    base.rctAt20 = p.get("r20") === "1";
    base.vectorMode = p.get("vec") === "1";
    base.area = num("area", base.area, 0.5, 240);
    base.dist = num("dist", base.dist, 0, 5000);
    base.loop = p.get("loop") === "1" ? 1 : 2;
    base.rho = num("rho", base.rho, 0.005, 0.2);
    base.rcontact = num("rc", base.rcontact, 0, 50);
    base.ik = num("ik", base.ik, 0.05, 200);
    base.xr = num("xr", base.xr, 0, 150);
    base.freq = p.get("f") === "60" ? 60 : 50;
    base.tal = num("tal", base.tal, 0, 9999);
    base.krem = num("krem", base.krem, 0, 85);
    base.ith = num("ith", base.ith, 0.1, 200);
    base.tth = num("tth", base.tth, 0.1, 10);
    base.tk = num("tk", base.tk, 0.02, 10);

    const pxt = p.get("pxt");
    if (pxt === "PX" || pxt === "PR" || pxt === "TPY") base.pxType = pxt;
    base.ek = num("ek", base.ek, 1, 5000);
    base.iex = num("iex", base.iex, 0.1, 5000);

    if (p.has("mc")) base.mClass = p.get("mc");
    base.fs = num("fs", base.fs, 1, 50);
    base.meterLimit = num("ml", base.meterLimit, 1, 100);

    if (p.has("dev")) {
      try {
        const parsed = JSON.parse(p.get("dev"));
        if (Array.isArray(parsed)) {
          base.devices = parsed.slice(0, 20).map((d) => ({
            name: typeof d.name === "string" ? d.name.slice(0, 60) : "Cihaz",
            va: C.safeNum(d.va, 0, 0, 100),
            pf: C.safeNum(d.pf, 1, 0.1, 1)
          }));
        }
      } catch (e) {
        // invalid dev json ignored
      }
    }
    return base;
  }

  function loadStoredState() {
    try {
      const raw = localStorage.getItem(STORAGE_STATE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return C.cloneState(parsed);
    } catch (e) {
      return null;
    }
  }

  function saveStoredState(s) {
    try {
      localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(s));
    } catch (e) {
      // storage full or unavailable
    }
  }

  function loadProject() {
    const empty = {
      meta: { projectName: "", substation: "", feederName: "", engineer: "" },
      feeders: []
    };
    try {
      const raw = localStorage.getItem(STORAGE_PROJECT_KEY);
      if (!raw) return empty;
      const parsed = JSON.parse(raw);
      return {
        meta: {
          projectName: String(parsed?.meta?.projectName || ""),
          substation: String(parsed?.meta?.substation || ""),
          feederName: String(parsed?.meta?.feederName || ""),
          engineer: String(parsed?.meta?.engineer || "")
        },
        feeders: Array.isArray(parsed?.feeders) ? parsed.feeders : []
      };
    } catch (e) {
      return empty;
    }
  }

  function saveProject() {
    try {
      localStorage.setItem(STORAGE_PROJECT_KEY, JSON.stringify(project));
    } catch (e) {
      // ignore
    }
  }

  // ========================================================================
  // UYGULAMA DURUMU
  // ========================================================================
  let state = parseStateFromUrl() || loadStoredState() || C.cloneState(C.PRESETS.p600_5);
  let lastCalc = null;
  let scenarioA = null;
  let waveMode = "transient";
  let chartMeta = null;
  let project = loadProject();

  // Tema yükleme
  (function initTheme() {
    try {
      const saved = localStorage.getItem(STORAGE_THEME_KEY);
      const theme = saved === "light" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", theme);
      updateThemeBtn(theme);
    } catch (e) {
      updateThemeBtn("dark");
    }
  })();

  function updateThemeBtn(theme) {
    const isDark = theme === "dark";
    $("themeIcon").textContent = isDark ? "☀️" : "🌙";
    $("themeLabel").textContent = isDark ? "Açık" : "Koyu";
  }

  // DOM Referansları
  const els = {
    modeTabs: $("modeTabs"),
    presetsContainer: $("presetsContainer"),
    protFields: $("protFields"),
    pxFields: $("pxFields"),
    meterFields: $("meterFields"),
    snGroup: $("snGroup"),
    inputIpn: $("inputIpn"),
    ipnPills: $("ipnPills"),
    isnSelector: $("isnSelector"),
    selectClass: $("selectClass"),
    inputAlf: $("inputAlf"),
    selectPxType: $("selectPxType"),
    inputEk: $("inputEk"),
    inputIex: $("inputIex"),
    selectMClass: $("selectMClass"),
    selectFs: $("selectFs"),
    inputMeterLimit: $("inputMeterLimit"),
    inputSn: $("inputSn"),
    rangeSn: $("rangeSn"),
    snPills: $("snPills"),
    inputRct: $("inputRct"),
    rangeRct: $("rangeRct"),
    chkRct20: $("chkRct20"),
    chkVectorMode: $("chkVectorMode"),
    areaPills: $("areaPills"),
    inputDist: $("inputDist"),
    rangeDist: $("rangeDist"),
    loopSelector: $("loopSelector"),
    selectRho: $("selectRho"),
    inputRcontact: $("inputRcontact"),
    deviceList: $("deviceList"),
    selectDevicePreset: $("selectDevicePreset"),
    btnAddDevice: $("btnAddDevice"),
    inputIk: $("inputIk"),
    rangeIk: $("rangeIk"),
    inputXR: $("inputXR"),
    rangeXR: $("rangeXR"),
    selectFreq: $("selectFreq"),
    inputTal: $("inputTal"),
    inputKrem: $("inputKrem"),
    inputIth: $("inputIth"),
    inputTth: $("inputTth"),
    inputTk: $("inputTk"),
    waveModeToggle: $("waveModeToggle"),
    btnPrintReport: $("btnPrintReport"),
    btnCompare: $("btnCompare"),
    btnProjectDrawer: $("btnProjectDrawer"),
    btnShareLink: $("btnShareLink"),
    btnCopyReport: $("btnCopyReport"),
    btnReset: $("btnReset"),
    btnTheme: $("btnTheme"),
    compareModal: $("compareModal"),
    btnCloseCompare: $("btnCloseCompare"),
    btnPinA: $("btnPinA"),
    btnSwapAB: $("btnSwapAB"),
    btnLoadA: $("btnLoadA"),
    projectDrawer: $("projectDrawer"),
    btnCloseProject: $("btnCloseProject"),
    metaProject: $("metaProject"),
    metaSubstation: $("metaSubstation"),
    metaFeeder: $("metaFeeder"),
    metaEngineer: $("metaEngineer"),
    btnSaveFeeder: $("btnSaveFeeder"),
    btnExportCsv: $("btnExportCsv"),
    btnExportJson: $("btnExportJson"),
    inputImportJson: $("inputImportJson"),
    feedersList: $("feedersList")
  };

  // Cihaz şablonu açılır listesini doldur
  (function populateDevicePresets() {
    els.selectDevicePreset.innerHTML = C.DEVICE_PRESETS.map(
      (d) => `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} (${d.category})</option>`
    ).join("");
  })();

  // ========================================================================
  // INPUT & GÖRÜNÜM SENKRONİZASYONU
  // ========================================================================
  function setActivePill(container, val) {
    container.querySelectorAll("button").forEach((btn) => {
      btn.classList.toggle("active", Number(btn.dataset.val) === Number(val));
    });
  }

  function clearPresetActive() {
    els.presetsContainer.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("active"));
  }

  function syncModeVisibility() {
    const m = state.mode;
    els.modeTabs.querySelectorAll(".mode-tab").forEach((btn) => {
      const active = btn.dataset.mode === m;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    els.protFields.classList.toggle("hidden", m !== "prot");
    els.pxFields.classList.toggle("hidden", m !== "px");
    els.meterFields.classList.toggle("hidden", m !== "meter");
    els.snGroup.classList.toggle("hidden", m === "px");
  }

  function syncRctSliderScale() {
    if (state.isn === 1) {
      els.rangeRct.max = "30";
      els.rangeRct.step = "0.1";
    } else {
      els.rangeRct.max = "5";
      els.rangeRct.step = "0.01";
    }
    els.rangeRct.value = String(Math.min(Number(els.rangeRct.max), state.rct));
  }

  function syncInputsFromState() {
    syncModeVisibility();
    els.inputIpn.value = state.ipn;
    els.selectClass.value = state.cls;
    els.inputAlf.value = state.alf;
    els.selectPxType.value = state.pxType;
    els.inputEk.value = state.ek;
    els.inputIex.value = state.iex;
    els.selectMClass.value = state.mClass;
    els.selectFs.value = String(state.fs);
    els.inputMeterLimit.value = state.meterLimit;
    els.inputSn.value = state.sn;
    els.rangeSn.value = Math.min(60, Math.max(2.5, state.sn));
    els.inputRct.value = state.rct;
    syncRctSliderScale();
    els.chkRct20.checked = Boolean(state.rctAt20);
    els.chkVectorMode.checked = Boolean(state.vectorMode);
    els.inputDist.value = state.dist;
    els.rangeDist.value = Math.min(500, state.dist);
    els.selectRho.value = String(state.rho);
    els.inputRcontact.value = state.rcontact;
    els.inputIk.value = state.ik;
    els.rangeIk.value = Math.min(50, Math.max(1, state.ik));
    els.inputXR.value = state.xr;
    els.rangeXR.value = Math.min(30, state.xr);
    els.selectFreq.value = String(state.freq);
    els.inputTal.value = Number.isFinite(state.tal) ? state.tal : 9999;
    els.inputKrem.value = state.krem;
    els.inputIth.value = state.ith;
    els.inputTth.value = state.tth;
    els.inputTk.value = state.tk;

    setActivePill(els.ipnPills, state.ipn);
    setActivePill(els.isnSelector, state.isn);
    setActivePill(els.snPills, state.sn);
    setActivePill(els.areaPills, state.area);
    setActivePill(els.loopSelector, state.loop);

    renderDevicesList();
  }

  function renderDevicesList() {
    if (!state.devices.length) {
      els.deviceList.innerHTML = `<div class="device-empty">Bağlı cihaz yok (0 VA). Yukarıdan röle veya ölçü aleti ekleyebilirsiniz.</div>`;
      return;
    }

    els.deviceList.innerHTML = state.devices
      .map(
        (d, idx) => `
      <div class="device-row" data-idx="${idx}">
        <input type="text" data-field="name" value="${escapeHtml(d.name)}" aria-label="Cihaz adı" />
        <input type="number" data-field="va" min="0" max="100" step="0.05" value="${d.va}" aria-label="Cihaz gücü VA" />
        <input type="number" data-field="pf" min="0.1" max="1" step="0.05" value="${d.pf}" aria-label="Güç faktörü cos phi" />
        <button type="button" class="btn btn-danger-ghost" data-action="remove" title="Cihazı kaldır" aria-label="Cihazı kaldır">✕</button>
      </div>
    `
      )
      .join("");
  }

  // ========================================================================
  // ANA RENDER (CANLI SONUÇLAR)
  // ========================================================================
  function updateUI() {
    const c = C.compute(state);
    lastCalc = c;
    saveStoredState(state);

    // Sol panel yardımcı etiketleri
    $("badgeRatio").textContent = `Kn = ${C.formatKn(c.kn)}`;
    $("hintRbn").textContent = c.vectorMode && c.sn >= 5
      ? `Zbn=${fmt(c.zbn, 2)} Ω (cosφ=0.8)`
      : `Rbn = ${fmt(c.zbn, 2)} Ω`;
    $("hintSct").textContent = c.rctAt20
      ? `75°C: ${fmt(c.rctEff, 2)} Ω (${fmt(c.sct, 2)} VA)`
      : `Sct = ${fmt(c.sct, 2)} VA`;
    $("badgeCableVa").textContent = `Skablo = ${fmt(c.scable, 2)} VA`;
    $("hintRcable").textContent = `Rkablo = ${fmt(c.rcable, 3)} Ω`;
    $("hintDevicesVa").textContent = c.vectorMode
      ? `Vektörel: ${fmt(c.sDevices, 2)} VA (Σ ${fmt(c.sDevicesSum, 2)})`
      : `Σ ${fmt(c.sDevicesSum, 2)} VA`;
    $("hintTp").textContent = `Tp = ${fmt(c.tpMs, 1)} ms`;
    $("badgeCalcMode").textContent = c.vectorMode ? "Vektörel IEC (cosφ=0.8)" : "Skaler";

    if (c.mode === "prot") {
      const meta = C.CLASS_META[c.cls];
      $("hintClassMeta").textContent = c.compositeErrorPct
        ? `Bileşik hata ≤ %${c.compositeErrorPct}`
        : (meta ? meta.desc.slice(0, 32) : "Özel ALF");
    }

    // 1–4. KPI Kartları
    renderKpis(c);

    // 5 A vs 1 A bandı
    const scableOther = c.isn === 5 ? c.scable / 25 : c.scable * 25;
    $("banner5vs1Text").innerHTML = c.isn === 5
      ? `<strong>5 A vs 1 A Sekonder Notu:</strong> Mevcut <strong>${c.dist} m / ${c.area} mm²</strong> kabloda 5 A sekonder kablo yükü <span class="mono"><strong>${fmt(c.scable, 2)} VA</strong></span>'dır. Aynı kablo ile <strong>1 A</strong> AT seçilseydi kablo yükü 25 kat düşerek yalnızca <span class="mono"><strong>${fmt(scableOther, 3)} VA</strong></span> olurdu.`
      : `<strong>1 A Sekonder Avantajı Aktif:</strong> Mevcut <strong>${c.dist} m / ${c.area} mm²</strong> kabloda 1 A sekonder kablo yükü yalnızca <span class="mono"><strong>${fmt(c.scable, 3)} VA</strong></span>'dır. Aynı kablo 5 A sistemde kullanılsaydı <span class="mono"><strong>${fmt(scableOther, 2)} VA</strong></span> yük oluştururdu.`;

    // Güvenlik uyarıları
    renderSafetyNotices(c);

    // Çözüm önerileri
    renderRecommendations(c);

    // Doğrulama kutuları (AC, DC+Krem, Ith, Idyn, t_sat)
    renderVerificationBoxes(c);

    // Grafik 1
    $("distChartTitle").innerHTML = c.mode === "meter"
      ? `Kablo Mesafesine Göre Efektif FS' ve Yük Sınırları (L<sub>max</sub>)`
      : `Kablo Mesafesine Göre Doyma Akımı (I<sub>doyma</sub>) &amp; L<sub>max</sub> Eğrisi`;
    chartMeta = CH.renderDistanceChart($("distChartSvg"), state, c, C);

    // Grafik 2
    CH.renderBurdenBar(
      $("burdenTrack"),
      $("burdenLegend"),
      $("snMarker"),
      $("snMarkerLabel"),
      $("minMarker"),
      $("badgeTotalVa"),
      c
    );

    // Grafik 3
    const waveData = waveMode === "steady" ? c.steadyWave : c.transientWave;
    CH.renderWaveformChart($("waveChartSvg"), $("badgeWave"), $("waveCaption"), c, waveData, waveMode);

    // Lmax tablosu
    renderLmaxTable(c);

    // Formül dökümü tablosu
    renderFormulaTable(c);

    // Fider rozet sayısı
    $("feederCountBadge").textContent = String(project.feeders.length);

    // A/B modal açıksa canlı güncelle
    if (!els.compareModal.classList.contains("hidden")) {
      renderCompareModal();
    }

    // Yazdırma özetlerini hazır tut
    populatePrintBlocks(c);
  }

  function renderKpis(c) {
    const kpiAlfCard = $("kpiAlfCard");
    const kpiIdoymaCard = $("kpiIdoymaCard");
    const kpiEalCard = $("kpiEalCard");
    const kpiBurdenCard = $("kpiBurdenCard");

    if (c.mode === "prot") {
      const alfRatio = c.alfEff / c.alf;
      $("kpiAlfLabel").textContent = "Efektif ALF (ALF')";
      $("kpiAlfVal").textContent = fmt(c.alfEff, 2);
      $("kpiAlfSub").innerHTML = `Nominal ALF (${c.alf}) → <strong>${fmt(alfRatio, 2)}×</strong> (${c.sActual > c.sn ? "Nominal yük aşıldı!" : "Sınıf dahilinde"})`;
      kpiAlfCard.className = "kpi-card " + (c.sActual > c.sn ? "status-warn" : "status-ok");

      $("kpiIdoymaLabel").innerHTML = "Doyma Akımı (I<sub>doyma</sub>)";
      $("kpiIdoymaVal").textContent = `${fmt(c.idoymaP_kA, 2)} kA`;
      $("kpiIdoymaSub").textContent = `${Math.round(c.idoymaP_A).toLocaleString("tr-TR")} A (P) | ${fmt(c.idoymaS_A, 1)} A (S)`;
      kpiIdoymaCard.className = "kpi-card " + (c.idoymaP_kA >= c.ik ? "status-ok" : "status-fail");

      $("kpiEalLabel").textContent = "Doğruluk EMK & Diz Noktası";
      $("kpiEalVal").textContent = `${fmt(c.eal, 1)} V`;
      $("kpiVkSub").textContent = c.vectorMode && c.sn >= 5
        ? `Vk ≈ ${fmt(c.vk, 1)} V | Skaler fark: ${fmt(c.vectorDeltaPct, 1)}%`
        : `Tahmini Vk ≈ ${fmt(c.vk, 1)} V (0.85 × Eal)`;
      kpiEalCard.className = "kpi-card " + (c.eal > 500 ? "status-warn" : "status-ok");
    } else if (c.mode === "px") {
      $("kpiAlfLabel").textContent = `${c.pxType} Efektif ALF'`;
      $("kpiAlfVal").textContent = Number.isFinite(c.alfEff) ? fmt(c.alfEff, 2) : "∞";
      $("kpiAlfSub").textContent = `Ek / (Isn × Ztop) | Iex oranı: %${fmt(c.iexPctOfIk, 3)}`;
      kpiAlfCard.className = "kpi-card " + (c.ek >= c.ereqSS ? "status-ok" : "status-fail");

      $("kpiIdoymaLabel").innerHTML = "Doyma Akımı (I<sub>doyma</sub>)";
      $("kpiIdoymaVal").textContent = Number.isFinite(c.idoymaP_kA) ? `${fmt(c.idoymaP_kA, 2)} kA` : "∞";
      $("kpiIdoymaSub").textContent = `Gerekli AC EMK: ${fmt(c.ereqSS, 1)} V`;
      kpiIdoymaCard.className = "kpi-card " + (c.idoymaP_kA >= c.ik ? "status-ok" : "status-fail");

      $("kpiEalLabel").textContent = `Diz Noktası Gerilimi (Ek)`;
      $("kpiEalVal").textContent = `${fmt(c.ek, 0)} V`;
      $("kpiVkSub").textContent = `Mıknatıslanma akımı: Iex = ${fmt(c.iex, 1)} mA`;
      kpiEalCard.className = "kpi-card " + (c.ek >= c.ereqTR_tal ? "status-ok" : c.ek >= c.ereqSS ? "status-warn" : "status-fail");
    } else {
      $("kpiAlfLabel").textContent = "Efektif FS (FS')";
      $("kpiAlfVal").textContent = fmt(c.fsEff, 2);
      $("kpiAlfSub").textContent = `Nominal FS${c.fs} | Sayaç sınırı: ≤ ${c.meterLimit}`;
      kpiAlfCard.className = "kpi-card " + (c.meterSafe ? "status-ok" : "status-fail");

      $("kpiIdoymaLabel").textContent = "Sınırlama Akımı (FS'×Ipn)";
      $("kpiIdoymaVal").textContent = `${fmt(c.idoymaP_kA, 2)} kA`;
      $("kpiIdoymaSub").textContent = c.meterSafe ? "Sayaç kısa devrede korunur" : "Sayaç aşırı akım riski!";
      kpiIdoymaCard.className = "kpi-card " + (c.meterSafe ? "status-ok" : "status-fail");

      $("kpiEalLabel").textContent = `Doğruluk Sınıfı (${c.mClass})`;
      $("kpiEalVal").textContent = `${fmt(c.eal, 1)} V`;
      $("kpiVkSub").textContent = `Bant: %${fmt(c.meterBurdenMinPct, 0)} – %100 Sn`;
      kpiEalCard.className = "kpi-card " + (c.meterBurdenStatus === "ok" ? "status-ok" : "status-warn");
    }

    // 4. KPI: Yük
    $("kpiBurdenVal").textContent = `${fmt(c.sActual, 2)} VA`;
    if (c.mode === "px") {
      $("kpiBurdenSub").textContent = `${fmt(c.zActual, 3)} Ω (Toplam Rct dahil: ${fmt(c.zTotActual, 3)} Ω)`;
      kpiBurdenCard.className = "kpi-card status-ok";
    } else if (c.mode === "meter") {
      const lbl = c.meterBurdenStatus === "overload" ? "Aşırı Yük!" : c.meterBurdenStatus === "underload" ? "Alt Yük!" : "Bant İçinde";
      $("kpiBurdenSub").textContent = `${fmt(c.zActual, 3)} Ω (%${fmt(c.burdenPctSn, 1)} Sn — ${lbl})`;
      kpiBurdenCard.className = "kpi-card " + (c.meterBurdenStatus === "overload" ? "status-fail" : c.meterBurdenStatus === "underload" ? "status-warn" : "status-ok");
    } else {
      $("kpiBurdenSub").textContent = `${fmt(c.zActual, 3)} Ω (%${fmt(c.burdenPctSn, 1)} Sn)`;
      kpiBurdenCard.className = "kpi-card " + (c.burdenPctSn > 100 ? "status-fail" : c.burdenPctSn > 80 ? "status-warn" : "status-ok");
    }
  }

  function renderSafetyNotices(c) {
    const notices = C.getSafetyNotices(state, c);
    const wrap = $("safetyNotices");
    if (!notices.length) {
      wrap.classList.add("hidden");
      wrap.innerHTML = "";
      return;
    }
    wrap.classList.remove("hidden");
    wrap.innerHTML = notices
      .map(
        (n) => `
      <div class="notice-item ${n.level}">
        <div class="notice-title">${escapeHtml(n.title)}</div>
        <div>${escapeHtml(n.message)}</div>
      </div>
    `
      )
      .join("");
  }

  function renderRecommendations(c) {
    const recs = C.generateRecommendations(state, c);
    const panel = $("recsPanel");
    const grid = $("recsGrid");
    if (!recs.length) {
      panel.classList.add("hidden");
      grid.innerHTML = "";
      return;
    }
    panel.classList.remove("hidden");
    grid.innerHTML = recs
      .map(
        (r, idx) => `
      <div class="rec-card">
        <div>
          <div class="rec-label">${escapeHtml(r.label)}</div>
          <div class="rec-detail mono">${escapeHtml(r.detail)}</div>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-rec-idx="${idx}">Tek Tıkla Uygula</button>
      </div>
    `
      )
      .join("");
    grid._recs = recs;
  }

  function renderVerificationBoxes(c) {
    const sfBadge = $("badgeSafetyFactor");
    const boxSteady = $("boxSteady");
    const badgeSteady = $("badgeSteady");
    const descSteady = $("descSteady");
    const boxTr = $("boxTransient");
    const badgeTr = $("badgeTransient");
    const descTr = $("descTransient");

    if (c.mode === "meter") {
      sfBadge.textContent = `FS' = ${fmt(c.fsEff, 2)} (Sınır: ${c.meterLimit})`;
      sfBadge.className = "badge mono " + (c.meterSafe && c.meterBurdenStatus === "ok" ? "badge-emerald" : "badge-amber");

      $("titleSteady").textContent = "Sayaç Kısa Devre Güvenliği (FS')";
      if (c.meterSafe) {
        boxSteady.className = "status-box ok";
        badgeSteady.className = "badge badge-emerald";
        badgeSteady.textContent = "SAYAÇ GÜVENLİ";
        descSteady.innerHTML = `Efektif FS' (<span class="mono"><strong>${fmt(c.fsEff, 2)}</strong></span>) ≤ sayaç dayanım sınırı (<span class="mono">${c.meterLimit}</span>). Çekirdek arıza anında zamanında doyarak sayacı korur.`;
      } else {
        boxSteady.className = "status-box fail";
        badgeSteady.className = "badge badge-rose";
        badgeSteady.textContent = "SAYAÇ RİSKİ";
        descSteady.innerHTML = `Efektif FS' (<span class="mono"><strong>${fmt(c.fsEff, 2)}</strong></span>), sayaç sınırını (<span class="mono">${c.meterLimit}</span>) aşıyor! Daha düşük S<sub>n</sub> veya FS5 seçilmesi önerilir.`;
      }

      $("titleTransient").textContent = `Ölçü Doğruluk Yük Bandı (${c.mClass})`;
      if (c.meterBurdenStatus === "ok") {
        boxTr.className = "status-box ok";
        badgeTr.className = "badge badge-emerald";
        badgeTr.textContent = "DOĞRULUK BANDINDA";
        descTr.innerHTML = `Gerçek yük oranı <span class="mono"><strong>%${fmt(c.burdenPctSn, 1)}</strong></span> — IEC 61869-2 doğruluk bandı (%${fmt(c.meterBurdenMinPct, 0)}–%100 S<sub>n</sub>) içinde.`;
      } else if (c.meterBurdenStatus === "underload") {
        boxTr.className = "status-box warn";
        badgeTr.className = "badge badge-amber";
        badgeTr.textContent = "ALT YÜK (%25 ALTI)";
        descTr.innerHTML = `Gerçek yük oranı <span class="mono"><strong>%${fmt(c.burdenPctSn, 1)}</strong></span> < %${fmt(c.meterBurdenMinPct, 0)}. Aşırı küçük yükte hem doğruluk garantisi bozulabilir hem FS' gereksiz yükselir.`;
      } else {
        boxTr.className = "status-box fail";
        badgeTr.className = "badge badge-rose";
        badgeTr.textContent = "AŞIRI YÜK (>%100)";
        descTr.innerHTML = `Gerçek yük (<span class="mono"><strong>${fmt(c.sActual, 2)} VA</strong></span>) > S<sub>n</sub> (<span class="mono">${fmt(c.sn, 1)} VA</span>). Sınıf doğruluğu sağlanamaz.`;
      }
    } else {
      sfBadge.textContent = `Güvenlik Katsayısı: ${Number.isFinite(c.safetyFactor) ? fmt(c.safetyFactor, 2) + "×" : "∞"}`;
      sfBadge.className = "badge mono " + (c.safetyFactor >= 1.2 ? "badge-emerald" : c.safetyFactor >= 1.0 ? "badge-amber" : "badge-rose");

      $("titleSteady").textContent = "Simetrik Kararlı Hal (AC)";
      if (c.idoymaP_kA >= c.ik) {
        boxSteady.className = "status-box ok";
        badgeSteady.className = "badge badge-emerald";
        badgeSteady.textContent = "DOYMA YOK (GÜVENLİ)";
        descSteady.innerHTML = `I<sub>doyma</sub> (<span class="mono"><strong>${fmt(c.idoymaP_kA, 2)} kA</strong></span>) ≥ I<sub>k,max</sub> (<span class="mono"><strong>${fmt(c.ik, 1)} kA</strong></span>). Gerekli EMK: <span class="mono">${fmt(c.ereqSS, 1)} V</span> ≤ ${c.mode === "px" ? "E<sub>k</sub>" : "E<sub>al</sub>"} (<span class="mono">${fmt(c.eSat, 1)} V</span>).`;
      } else {
        boxSteady.className = "status-box fail";
        badgeSteady.className = "badge badge-rose";
        badgeSteady.textContent = "DOYMA RİSKİ";
        descSteady.innerHTML = `I<sub>doyma</sub> (<span class="mono"><strong>${fmt(c.idoymaP_kA, 2)} kA</strong></span>) &lt; I<sub>k,max</sub> (<span class="mono"><strong>${fmt(c.ik, 1)} kA</strong></span>)! Gerekli EMK (<span class="mono">${fmt(c.ereqSS, 1)} V</span>) &gt; ${c.mode === "px" ? "E<sub>k</sub>" : "E<sub>al</sub>"} (<span class="mono">${fmt(c.eSat, 1)} V</span>).`;
      }

      const talText = Number.isFinite(c.tal) && c.tal < 9999 ? `t<sub>al</sub>=${c.tal} ms` : "∞ (tam asimetri)";
      $("titleTransient").innerHTML = `Geçici Hal (DC + K<sub>rem</sub>=%${c.krem})`;
      if (c.eSat >= c.ereqTR_tal) {
        boxTr.className = "status-box ok";
        badgeTr.className = "badge badge-emerald";
        badgeTr.textContent = "GEÇİCİ HALDE GÜVENLİ";
        descTr.innerHTML = `${talText} için K<sub>td</sub>=<span class="mono">${fmt(c.ktdTal, 2)}</span>, gerekli EMK=<span class="mono"><strong>${fmt(c.ereqTR_tal, 1)} V</strong></span> ≤ <span class="mono">${fmt(c.eSat, 1)} V</span>. (Tam asimetri ∞: <span class="mono">${fmt(c.ereqTR_inf, 1)} V</span>).`;
      } else if (c.idoymaP_kA >= c.ik) {
        boxTr.className = "status-box warn";
        badgeTr.className = "badge badge-amber";
        badgeTr.textContent = "GEÇİCİ DOYMA RİSKİ";
        descTr.innerHTML = `Kararlı hal güvenli ancak ${talText} (K<sub>td</sub>=<span class="mono">${fmt(c.ktdTal, 2)}</span>) için <span class="mono"><strong>${fmt(c.ereqTR_tal, 1)} V</strong></span> &gt; <span class="mono">${fmt(c.eSat, 1)} V</span>. (∞ tam asimetri: <span class="mono">${fmt(c.ereqTR_inf, 1)} V</span>).`;
      } else {
        boxTr.className = "status-box fail";
        badgeTr.className = "badge badge-rose";
        badgeTr.textContent = "AĞIR DOYMA RİSKİ";
        descTr.innerHTML = `Hem kararlı halde hem geçici halde (<span class="mono"><strong>${fmt(c.ereqTR_tal, 1)} V</strong></span>) çekirdek ilk çevrimde doymaya girer.`;
      }
    }

    // Termal dayanım
    $("boxThermal").className = "status-box " + (c.thermalOk ? "ok" : "fail");
    $("badgeThermal").className = "badge " + (c.thermalOk ? "badge-emerald" : "badge-rose");
    $("badgeThermal").textContent = c.thermalOk ? "UYGUN" : "AŞILDI";
    $("descThermal").textContent = `Ik=${fmt(c.ik, 1)} kA vs İzin=${fmt(c.ithAllowed, 2)} kA (tk=${c.tk} s)`;

    // Dinamik dayanım
    $("boxDynamic").className = "status-box " + (c.dynamicOk ? "ok" : "fail");
    $("badgeDynamic").className = "badge " + (c.dynamicOk ? "badge-emerald" : "badge-rose");
    $("badgeDynamic").textContent = c.dynamicOk ? "UYGUN" : "AŞILDI";
    $("descDynamic").textContent = `Ip=${fmt(c.iPeak_kA, 1)} kA vs Idyn=${fmt(c.idyn_kA, 1)} kA (κ=${fmt(c.kappa, 2)})`;

    // Doyma süresi t_sat
    const boxSat = $("boxSatTime");
    const badgeSat = $("badgeSatTime");
    const descSat = $("descSatTime");
    const talCheck = Number.isFinite(c.tal) && c.tal > 0 && c.tal < 9999 ? c.tal : null;
    if (c.tSatMs === null) {
      boxSat.className = "status-box ok";
      badgeSat.className = "badge badge-emerald mono";
      badgeSat.textContent = "DOYMAZ";
      descSat.textContent = `3 periyot boyunca doymaya girmez. RMS sapma: %${fmt(c.rmsErrorTransientPct, 1)}`;
    } else {
      const meetsTal = c.mode === "meter" || (talCheck !== null && c.tSatMs >= talCheck);
      boxSat.className = "status-box " + (meetsTal ? "ok" : "warn");
      badgeSat.className = "badge mono " + (meetsTal ? "badge-emerald" : "badge-amber");
      badgeSat.textContent = `${fmt(c.tSatMs, 1)} ms`;
      descSat.textContent = talCheck !== null
        ? `Hedef t_al=${talCheck} ms | RMS sapma: %${fmt(c.rmsErrorTransientPct, 1)}`
        : `RMS sapma: %${fmt(c.rmsErrorTransientPct, 1)} (DC+AC)`;
    }
  }

  function renderLmaxTable(c) {
    $("badgeCurrentDist").textContent = `Mevcut L = ${c.dist} m (${c.area} mm²)`;
    $("thLmaxCol").innerHTML = c.mode === "meter" ? "Üst Sınır (%100 S<sub>n</sub>)" : "Doyma Sınırı (L<sub>max</sub>)";

    $("lmaxTableBody").innerHTML = c.lMaxByArea
      .map((row) => {
        const isActive = Math.abs(row.area - c.area) < 1e-6;
        const statusBadge = c.mode === "meter"
          ? (c.dist > row.lMax + 1e-6
              ? `<span class="badge badge-rose">Aşırı Yük</span>`
              : c.dist < row.lMinBurden - 1e-6
                ? `<span class="badge badge-amber">Alt Yük (&lt;${fmt(row.lMinBurden, 0)} m)</span>`
                : `<span class="badge badge-emerald">Bant İçinde</span>`)
          : (row.safe
              ? `<span class="badge badge-emerald">Uygun</span>`
              : `<span class="badge badge-rose">Sınır Aşıldı</span>`);

        const lMaxText = Number.isFinite(row.lMax) ? `${fmt(row.lMax, 1)} m` : "∞";
        const lNomText = row.lMaxNom === null
          ? "—"
          : (row.lMaxNom <= 0 ? "0 m (cihaz > Sn)" : `${fmt(row.lMaxNom, 1)} m`);

        return `
          <tr class="${isActive ? "active-row" : ""}">
            <td class="mono"><strong>${row.area} mm²</strong>${isActive ? ' <span class="badge badge-cyan">Seçili</span>' : ""}</td>
            <td class="mono"><strong>${lMaxText}</strong></td>
            <td class="mono">${lNomText}</td>
            <td>${statusBadge}</td>
            <td class="no-print">
              ${isActive ? `<span class="form-hint">Aktif</span>` : `<button type="button" class="btn btn-sm" data-pick-area="${row.area}">Seç</button>`}
            </td>
          </tr>
        `;
      })
      .join("");
  }

  function renderFormulaTable(c) {
    const rows = [
      ["Dönüştürme Oranı (Kn)", "Ipn / Isn", `${c.ipn} / ${c.isn}`, `${C.formatKn(c.kn)}`],
      ["Efektif İç Direnç (Rct)", c.rctAt20 ? "Rct,20 × 1.2161" : "Rct (doğrudan)", c.rctAt20 ? `${fmt(c.rctInput, 3)} × 1.2161` : `${fmt(c.rctInput, 3)}`, `${fmt(c.rctEff, 3)} Ω (Sct: ${fmt(c.sct, 2)} VA)`],
      ["Kablo Direnci (Rkablo)", "k × ρ × L / A", `${c.loop} × ${c.rho} × ${c.dist} / ${c.area}`, `${fmt(c.rcable, 4)} Ω (${fmt(c.scable, 2)} VA)`],
      ["Gerçek Dış Yük (Zgerçek)", c.vectorMode ? "√((Rkablo+Rk+Rc)² + Xc²)" : "Rkablo + Rk + Rc", c.vectorMode ? `R=${fmt(c.rActual, 3)}, X=${fmt(c.xActual, 3)}` : `${fmt(c.rcable, 3)} + ${fmt(c.rcontact, 3)} + ${fmt(c.rDevices, 3)}`, `${fmt(c.zActual, 3)} Ω (${fmt(c.sActual, 2)} VA)`],
      ["Toplam Empedans (Ztop)", c.vectorMode ? "√((Rct+Rgerçek)² + Xgerçek²)" : "Rct + Rgerçek", `${fmt(c.rTotActual, 3)} ${c.vectorMode ? "+ j" + fmt(c.xActual, 3) : ""}`, `${fmt(c.zTotActual, 3)} Ω`]
    ];

    if (c.mode === "px") {
      rows.push(
        ["Diz Noktası Gerilimi (Ek)", "Etiket değeri", `${fmt(c.ek, 1)} V`, `${fmt(c.ek, 1)} V (Iex: ${fmt(c.iex, 1)} mA)`],
        ["Efektif ALF'", "Ek / (Isn × Ztop)", `${fmt(c.ek, 1)} / (${c.isn} × ${fmt(c.zTotActual, 3)})`, `${Number.isFinite(c.alfEff) ? fmt(c.alfEff, 2) : "∞"}`],
        ["Doyma Akımı (Idoyma,p)", "ALF' × Ipn", `${fmt(c.alfEff, 2)} × ${c.ipn}`, `${Number.isFinite(c.idoymaP_kA) ? fmt(c.idoymaP_kA, 2) + " kA" : "∞"}`]
      );
    } else {
      const lbl = c.mode === "meter" ? "FS" : "ALF";
      const nomVal = c.mode === "meter" ? c.fs : c.alf;
      const effVal = c.mode === "meter" ? c.fsEff : c.alfEff;
      rows.push(
        ["Nominal Yük (Zbn)", `Sn / Isn² (${c.vectorMode && c.sn >= 5 ? "cosφ=0.8" : "cosφ=1.0"})`, `${c.sn} / ${c.isn}²`, `${fmt(c.zbn, 3)} Ω (R=${fmt(c.rbn, 3)}, X=${fmt(c.xbn, 3)})`],
        [`Efektif ${lbl} (${lbl}')`, `${lbl} × |Zct+Zbn| / |Ztop|`, `${nomVal} × ${fmt(c.zTotNom, 3)} / ${fmt(c.zTotActual, 3)}`, `${fmt(effVal, 2)}`],
        ["Doğruluk EMK (Eal)", `${lbl} × Isn × |Zct+Zbn|`, `${nomVal} × ${c.isn} × ${fmt(c.zTotNom, 3)}`, `${fmt(c.eal, 1)} V (Vk ≈ ${fmt(c.vk, 1)} V)`],
        ["Doyma / Sınırlama Akımı", `${lbl}' × Ipn`, `${fmt(effVal, 2)} × ${c.ipn}`, `${fmt(c.idoymaP_kA, 2)} kA`]
      );
    }

    rows.push(
      ["Gerekli EMK (AC Kararlı Hal)", "(Ik / Kn) × Ztop", `${fmt(c.ikSec, 2)} × ${fmt(c.zTotActual, 3)}`, `${fmt(c.ereqSS, 1)} V`],
      ["Zaman Sabiti (Tp) & Ktd", "Tp=X/R÷ω | Ktd(tal)", `X/R=${c.xr}, f=${c.freq} Hz, tal=${Number.isFinite(c.tal) && c.tal < 9999 ? c.tal + " ms" : "∞"}`, `Tp=${fmt(c.tpMs, 1)} ms | Ktd=${fmt(c.ktdTal, 2)}`],
      ["Gerekli EMK (Geçici DC+Krem)", "Ereq,ss × Ktd(tal) / (1 - Krem)", `${fmt(c.ereqSS, 1)} × ${fmt(c.ktdTal, 2)} / ${fmt(1 - c.kremFrac, 2)}`, `${fmt(c.ereqTR_tal, 1)} V`],
      ["Termal & Dinamik Kontrol", "Ith√(tth/tk) | κ√2·Ik vs 2.5·Ith", `κ=${fmt(c.kappa, 2)}, tk=${c.tk} s`, `${fmt(c.ithAllowed, 2)} kA | Ip=${fmt(c.iPeak_kA, 1)} vs ${fmt(c.idyn_kA, 1)} kA`],
      ["Maks. Kablo Mesafesi (Lmax)", c.mode === "meter" ? "Zactual = Zbn çözümü" : "Ereq,ss = Esat çözümü", `A=${c.area} mm², k=${c.loop}`, `${Number.isFinite(c.lMax) ? fmt(c.lMax, 1) + " m" : "∞"}`]
    );

    $("formulaTableBody").innerHTML = rows
      .map(
        (r) => `
      <tr>
        <td><strong>${r[0]}</strong></td>
        <td class="mono" style="color:var(--accent-cyan);">${r[1]}</td>
        <td class="mono" style="color:var(--text-muted);">${r[2]}</td>
        <td class="mono"><strong>${r[3]}</strong></td>
      </tr>
    `
      )
      .join("");
  }

  // ========================================================================
  // PRINT-ONLY BLOKLARI DOLDUR
  // ========================================================================
  function populatePrintBlocks(c) {
    $("printModeLabel").textContent = modeLabel(c.mode);
    $("printDateText").textContent = new Date().toLocaleDateString("tr-TR", {
      year: "numeric", month: "long", day: "numeric"
    });
    $("printProjectName").textContent = project.meta.projectName || "—";
    $("printSubstation").textContent = project.meta.substation || "—";
    $("printFeederName").textContent = project.meta.feederName || "—";
    $("printEngineer").textContent = project.meta.engineer || "—";
    $("sigEngineer").textContent = project.meta.engineer || "İmza / Tarih";

    const items = [
      ["Mod", modeLabel(c.mode)],
      ["Oran (Ipn / Isn)", `${c.ipn}/${c.isn} A (Kn=${C.formatKn(c.kn)})`],
      ["Sınıf / Parametre", c.mode === "px" ? `${c.pxType}, Ek=${c.ek} V, Iex=${c.iex} mA` : c.mode === "meter" ? `${c.mClass}, FS${c.fs}, ${c.sn} VA` : `${c.cls === "CUSTOM" ? "ALF=" + c.alf : c.cls}, ${c.sn} VA`],
      ["Rct (Giriş / Efektif)", `${fmt(c.rctInput, 2)} Ω / ${fmt(c.rctEff, 2)} Ω (${c.rctAt20 ? "75°C düz." : "sabit"})`],
      ["Hesap Yöntemi", c.vectorMode ? "Vektörel IEC (cosφ=0.8)" : "Skaler"],
      ["Kablo / Döngü", `${c.area} mm², L=${c.dist} m (${c.loop}×L)`],
      ["İletken / Kontak", `ρ=${c.rho}, Rk=${fmt(c.rcontact, 2)} Ω`],
      ["Bağlı Cihazlar", `${c.devices.length} adet (Σ ${fmt(c.sDevicesSum, 2)} VA)`],
      ["Kısa Devre (Ik / X/R)", `${fmt(c.ik, 1)} kA | X/R=${c.xr}`],
      ["Frekans / tal / Krem", `${c.freq} Hz | ${Number.isFinite(c.tal) && c.tal < 9999 ? c.tal + " ms" : "∞"} | %${c.krem}`],
      ["Termal (Ith / tth / tk)", `${c.ith} kA / ${c.tth} s / ${c.tk} s`],
      ["Maks. Mesafe (Lmax)", Number.isFinite(c.lMax) ? `${fmt(c.lMax, 1)} m` : "∞"]
    ];

    $("printInputsGrid").innerHTML = items
      .map((it) => `<div class="print-input-item"><span>${escapeHtml(it[0])}</span><strong>${escapeHtml(it[1])}</strong></div>`)
      .join("");

    const sec = $("printFeedersSection");
    if (project.feeders.length > 0) {
      sec.classList.remove("hidden");
      $("printFeedersBody").innerHTML = project.feeders
        .map((f) => {
          const fc = C.compute(f.state);
          const ratio = `${fc.ipn}/${fc.isn} A`;
          const clsTxt = fc.mode === "px" ? `${fc.pxType} Ek=${fc.ek}V` : fc.mode === "meter" ? `${fc.mClass} FS${fc.fs}` : fc.cls;
          const mainMetric = fc.mode === "px" ? `Ek=${fmt(fc.ek, 0)} V` : fc.mode === "meter" ? `FS'=${fmt(fc.fsEff, 2)}` : `ALF'=${fmt(fc.alfEff, 2)}`;
          const ok = fc.mode === "meter" ? (fc.meterSafe && fc.meterBurdenStatus === "ok") : fc.idoymaP_kA >= fc.ik;
          return `
            <tr>
              <td><strong>${escapeHtml(f.name)}</strong></td>
              <td>${escapeHtml(fc.mode.toUpperCase())}</td>
              <td class="mono">${escapeHtml(ratio)} / ${escapeHtml(clsTxt)}</td>
              <td class="mono">${fc.area} mm², ${fc.dist} m</td>
              <td class="mono">${fmt(fc.ik, 1)} kA / ${fc.xr}</td>
              <td class="mono">${escapeHtml(mainMetric)}</td>
              <td>${ok ? "UYGUN" : "RİSK"}</td>
            </tr>
          `;
        })
        .join("");
    } else {
      sec.classList.add("hidden");
      $("printFeedersBody").innerHTML = "";
    }
  }

  // ========================================================================
  // A / B KARŞILAŞTIRMA MODALI
  // ========================================================================
  function renderCompareModal() {
    const content = $("compareContent");
    if (!scenarioA) {
      content.innerHTML = `<div class="device-empty" style="padding:18px;">Karşılaştırmak için önce <strong>"Mevcut Durumu A Olarak Sabitle"</strong> butonuna tıklayın, ardından girişleri değiştirerek farkları inceleyin.</div>`;
      els.btnSwapAB.disabled = true;
      els.btnLoadA.disabled = true;
      return;
    }

    els.btnSwapAB.disabled = false;
    els.btnLoadA.disabled = false;

    const cA = C.compute(scenarioA);
    const cB = lastCalc || C.compute(state);

    const rows = [
      ["Mod & Sınıf", `${cA.mode.toUpperCase()} (${cA.mode === "px" ? cA.pxType : cA.mode === "meter" ? cA.mClass : cA.cls})`, `${cB.mode.toUpperCase()} (${cB.mode === "px" ? cB.pxType : cB.mode === "meter" ? cB.mClass : cB.cls})`, null],
      ["AT Oranı / Sn", `${cA.ipn}/${cA.isn} A${cA.mode !== "px" ? " / " + cA.sn + " VA" : ""}`, `${cB.ipn}/${cB.isn} A${cB.mode !== "px" ? " / " + cB.sn + " VA" : ""}`, null],
      ["Kablo", `${cA.area} mm² / ${cA.dist} m`, `${cB.area} mm² / ${cB.dist} m`, null],
      ["Kablo Yükü (Skablo)", `${fmt(cA.scable, 2)} VA`, `${fmt(cB.scable, 2)} VA`, cA.scable < cB.scable ? "A" : cB.scable < cA.scable ? "B" : null],
      ["Gerçek Dış Yük (Sgerçek)", `${fmt(cA.sActual, 2)} VA`, `${fmt(cB.sActual, 2)} VA`, cA.sActual < cB.sActual ? "A" : cB.sActual < cA.sActual ? "B" : null],
      ["Efektif ALF' / FS'", `${fmt(cA.alfEff, 2)}`, `${fmt(cB.alfEff, 2)}`, (cA.mode === "meter" && cB.mode === "meter") ? (cA.fsEff < cB.fsEff ? "A" : cB.fsEff < cA.fsEff ? "B" : null) : (cA.alfEff > cB.alfEff ? "A" : cB.alfEff > cA.alfEff ? "B" : null)],
      ["Doyma Akımı (Idoyma)", `${fmt(cA.idoymaP_kA, 2)} kA`, `${fmt(cB.idoymaP_kA, 2)} kA`, cA.idoymaP_kA > cB.idoymaP_kA ? "A" : cB.idoymaP_kA > cA.idoymaP_kA ? "B" : null],
      ["Güvenlik Katsayısı", `${fmt(cA.safetyFactor, 2)}×`, `${fmt(cB.safetyFactor, 2)}×`, cA.safetyFactor > cB.safetyFactor ? "A" : cB.safetyFactor > cA.safetyFactor ? "B" : null],
      ["Kapasite (Eal / Ek)", `${fmt(cA.eSat, 1)} V`, `${fmt(cB.eSat, 1)} V`, cA.eSat > cB.eSat ? "A" : cB.eSat > cA.eSat ? "B" : null],
      ["Lmax (Mevcut Kesit)", Number.isFinite(cA.lMax) ? `${fmt(cA.lMax, 1)} m` : "∞", Number.isFinite(cB.lMax) ? `${fmt(cB.lMax, 1)} m` : "∞", cA.lMax > cB.lMax ? "A" : cB.lMax > cA.lMax ? "B" : null],
      ["Doyma Süresi (t_sat)", cA.tSatMs === null ? "Doymaz" : `${fmt(cA.tSatMs, 1)} ms`, cB.tSatMs === null ? "Doymaz" : `${fmt(cB.tSatMs, 1)} ms`, cA.tSatMs === null && cB.tSatMs !== null ? "A" : cB.tSatMs === null && cA.tSatMs !== null ? "B" : (cA.tSatMs !== null && cB.tSatMs !== null ? (cA.tSatMs > cB.tSatMs ? "A" : cB.tSatMs > cA.tSatMs ? "B" : null) : null)],
      ["RMS Sapması (DC+AC)", `%${fmt(cA.rmsErrorTransientPct, 1)}`, `%${fmt(cB.rmsErrorTransientPct, 1)}`, cA.rmsErrorTransientPct < cB.rmsErrorTransientPct ? "A" : cB.rmsErrorTransientPct < cA.rmsErrorTransientPct ? "B" : null]
    ];

    content.innerHTML = `
      <table class="data-table">
        <thead>
          <tr>
            <th>Metrik</th>
            <th>Senaryo A (Sabitlenen)</th>
            <th>Senaryo B (Mevcut)</th>
          </tr>
        </thead>
        <tbody>
          ${rows
            .map(
              (r) => `
            <tr>
              <td><strong>${r[0]}</strong></td>
              <td class="mono ${r[3] === "A" ? "ab-win" : ""}">${escapeHtml(r[1])}${r[3] === "A" ? ' <span class="badge badge-emerald">Avantaj</span>' : ""}</td>
              <td class="mono ${r[3] === "B" ? "ab-win" : ""}">${escapeHtml(r[2])}${r[3] === "B" ? ' <span class="badge badge-emerald">Avantaj</span>' : ""}</td>
            </tr>
          `
            )
            .join("")}
        </tbody>
      </table>
    `;
  }

  // ========================================================================
  // PROJE & FİDERLER ÇEKMECESİ
  // ========================================================================
  function syncProjectMetaInputs() {
    els.metaProject.value = project.meta.projectName;
    els.metaSubstation.value = project.meta.substation;
    els.metaFeeder.value = project.meta.feederName;
    els.metaEngineer.value = project.meta.engineer;
  }

  function renderFeedersList() {
    $("feederCountBadge").textContent = String(project.feeders.length);
    if (!project.feeders.length) {
      els.feedersList.innerHTML = `<div class="device-empty">Henüz kayıtlı fider yok. Yukarıdan fider adı girip mevcut hesabı kaydedebilirsiniz.</div>`;
      return;
    }

    els.feedersList.innerHTML = project.feeders
      .map((f, idx) => {
        const fc = C.compute(f.state);
        const ok = fc.mode === "meter" ? fc.meterSafe && fc.meterBurdenStatus === "ok" : fc.idoymaP_kA >= fc.ik;
        const metric = fc.mode === "px" ? `Ek=${fmt(fc.ek, 0)}V` : fc.mode === "meter" ? `FS'=${fmt(fc.fsEff, 2)}` : `ALF'=${fmt(fc.alfEff, 2)}`;
        return `
          <div class="feeder-card">
            <div class="feeder-card-top">
              <span class="feeder-name">${escapeHtml(f.name)}</span>
              <span class="badge ${ok ? "badge-emerald" : "badge-rose"}">${ok ? "UYGUN" : "RİSK"}</span>
            </div>
            <div class="feeder-meta mono">${fc.ipn}/${fc.isn} A &bull; ${escapeHtml(fc.mode.toUpperCase())} &bull; ${fc.area} mm² / ${fc.dist} m &bull; ${escapeHtml(metric)} &bull; Ik=${fmt(fc.ik, 1)} kA</div>
            <div class="feeder-actions">
              <button type="button" class="btn btn-sm" data-feeder-act="load" data-idx="${idx}">Yükle</button>
              <button type="button" class="btn btn-sm" data-feeder-act="pinA" data-idx="${idx}">A'ya Gönder</button>
              <button type="button" class="btn btn-sm btn-danger-ghost" data-feeder-act="delete" data-idx="${idx}">Sil</button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCsv() {
    if (!project.feeders.length) {
      showToast("Dışa aktarılacak kayıtlı fider bulunmuyor.");
      return;
    }
    const headers = ["Fider", "Proje", "Trafo Merkezi", "Mod", "Ipn (A)", "Isn (A)", "Sinif", "Sn (VA)", "Kesit (mm2)", "Mesafe (m)", "Skablo (VA)", "Sgercek (VA)", "ALF'/FS'", "Idoyma (kA)", "Eal/Ek (V)", "Ik (kA)", "X/R", "Lmax (m)", "Durum"];
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    const rows = project.feeders.map((f) => {
      const fc = C.compute(f.state);
      const clsTxt = fc.mode === "px" ? fc.pxType : fc.mode === "meter" ? `${fc.mClass} FS${fc.fs}` : fc.cls;
      const ok = fc.mode === "meter" ? fc.meterSafe && fc.meterBurdenStatus === "ok" : fc.idoymaP_kA >= fc.ik;
      return [
        f.name,
        project.meta.projectName,
        project.meta.substation,
        fc.mode,
        fc.ipn,
        fc.isn,
        clsTxt,
        fc.mode === "px" ? "" : fc.sn,
        fc.area,
        fc.dist,
        fmt(fc.scable, 2),
        fmt(fc.sActual, 2),
        fmt(fc.alfEff, 2),
        fmt(fc.idoymaP_kA, 2),
        fmt(fc.eSat, 1),
        fmt(fc.ik, 1),
        fc.xr,
        Number.isFinite(fc.lMax) ? fmt(fc.lMax, 1) : "inf",
        ok ? "UYGUN" : "RISK"
      ].map(q).join(";");
    });
    const csv = "\uFEFF" + [headers.map(q).join(";"), ...rows].join("\r\n");
    downloadFile("AT_Proje_Fiderleri.csv", csv, "text/csv;charset=utf-8;");
    showToast("CSV (Excel) dosyası indirildi.");
  }

  // ========================================================================
  // OLAY DİNLEYİCİLERİ
  // ========================================================================
  els.modeTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".mode-tab");
    if (!btn) return;
    state.mode = btn.dataset.mode;
    clearPresetActive();
    syncModeVisibility();
    updateUI();
  });

  els.presetsContainer.addEventListener("click", (e) => {
    const btn = e.target.closest(".preset-btn");
    if (!btn) return;
    const key = btn.dataset.preset;
    if (C.PRESETS[key]) {
      state = C.cloneState(C.PRESETS[key]);
      clearPresetActive();
      btn.classList.add("active");
      syncInputsFromState();
      updateUI();
      showToast(`"${btn.querySelector(".preset-title").textContent.trim()}" şablonu yüklendi.`);
    }
  });

  function bindNumAndRange(numEl, rangeEl, key, fallback, pillContainer = null) {
    numEl.addEventListener("input", () => {
      const val = parseInputNum(numEl, fallback);
      state[key] = val;
      if (rangeEl) rangeEl.value = String(Math.min(Number(rangeEl.max), Math.max(Number(rangeEl.min), val)));
      if (pillContainer) setActivePill(pillContainer, val);
      clearPresetActive();
      updateUI();
    });
    if (rangeEl) {
      rangeEl.addEventListener("input", () => {
        const val = parseInputNum(rangeEl, fallback);
        state[key] = val;
        numEl.value = String(val);
        if (pillContainer) setActivePill(pillContainer, val);
        clearPresetActive();
        updateUI();
      });
    }
  }

  bindNumAndRange(els.inputIpn, null, "ipn", 600, els.ipnPills);
  bindNumAndRange(els.inputSn, els.rangeSn, "sn", 15, els.snPills);
  bindNumAndRange(els.inputRct, els.rangeRct, "rct", 0);
  bindNumAndRange(els.inputDist, els.rangeDist, "dist", 0);
  bindNumAndRange(els.inputRcontact, null, "rcontact", 0);
  bindNumAndRange(els.inputIk, els.rangeIk, "ik", 10);
  bindNumAndRange(els.inputXR, els.rangeXR, "xr", 0);
  bindNumAndRange(els.inputEk, null, "ek", 200);
  bindNumAndRange(els.inputIex, null, "iex", 30);
  bindNumAndRange(els.inputMeterLimit, null, "meterLimit", 20);
  bindNumAndRange(els.inputTal, null, "tal", 9999);
  bindNumAndRange(els.inputKrem, null, "krem", 0);
  bindNumAndRange(els.inputIth, null, "ith", 25);
  bindNumAndRange(els.inputTth, null, "tth", 1);
  bindNumAndRange(els.inputTk, null, "tk", 1);

  els.ipnPills.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    state.ipn = Number(btn.dataset.val);
    els.inputIpn.value = state.ipn;
    setActivePill(els.ipnPills, state.ipn);
    clearPresetActive();
    updateUI();
  });

  els.isnSelector.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    const newIsn = Number(btn.dataset.val);
    if (newIsn !== state.isn) {
      const oldRct = state.rct;
      const scaled = newIsn === 1
        ? Math.min(30, Number((oldRct * 25).toFixed(2)))
        : Math.max(0.01, Number((oldRct / 25).toFixed(3)));
      state.isn = newIsn;
      state.rct = scaled;
      syncInputsFromState();
      clearPresetActive();
      updateUI();
      showToast(`${newIsn} A sekondere geçildi: Rct ${oldRct} Ω → ${scaled} Ω (×/÷25 ölçeklendi).`, 3600);
    }
  });

  els.selectClass.addEventListener("change", () => {
    const val = els.selectClass.value;
    state.cls = val;
    const meta = C.CLASS_META[val];
    if (meta && meta.alf) {
      state.alf = meta.alf;
      els.inputAlf.value = state.alf;
    }
    clearPresetActive();
    updateUI();
  });

  els.inputAlf.addEventListener("input", () => {
    state.alf = parseInputNum(els.inputAlf, 10);
    state.cls = "CUSTOM";
    els.selectClass.value = "CUSTOM";
    clearPresetActive();
    updateUI();
  });

  els.selectPxType.addEventListener("change", () => {
    state.pxType = els.selectPxType.value;
    clearPresetActive();
    updateUI();
  });

  els.selectMClass.addEventListener("change", () => {
    state.mClass = els.selectMClass.value;
    clearPresetActive();
    updateUI();
  });

  els.selectFs.addEventListener("change", () => {
    state.fs = Number(els.selectFs.value);
    clearPresetActive();
    updateUI();
  });

  els.snPills.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    state.sn = Number(btn.dataset.val);
    els.inputSn.value = state.sn;
    els.rangeSn.value = Math.min(60, Math.max(2.5, state.sn));
    setActivePill(els.snPills, state.sn);
    clearPresetActive();
    updateUI();
  });

  els.chkRct20.addEventListener("change", () => {
    state.rctAt20 = els.chkRct20.checked;
    clearPresetActive();
    updateUI();
  });

  els.chkVectorMode.addEventListener("change", () => {
    state.vectorMode = els.chkVectorMode.checked;
    clearPresetActive();
    updateUI();
  });

  els.areaPills.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    state.area = Number(btn.dataset.val);
    setActivePill(els.areaPills, state.area);
    clearPresetActive();
    updateUI();
  });

  els.loopSelector.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    state.loop = Number(btn.dataset.val);
    setActivePill(els.loopSelector, state.loop);
    clearPresetActive();
    updateUI();
  });

  els.selectRho.addEventListener("change", () => {
    state.rho = Number(els.selectRho.value);
    clearPresetActive();
    updateUI();
  });

  els.selectFreq.addEventListener("change", () => {
    state.freq = Number(els.selectFreq.value);
    clearPresetActive();
    updateUI();
  });

  // Burden Builder olayları
  els.btnAddDevice.addEventListener("click", () => {
    const presetId = els.selectDevicePreset.value;
    const preset = C.DEVICE_PRESETS.find((d) => d.id === presetId) || C.DEVICE_PRESETS[0];
    state.devices.push({
      name: preset.name,
      va: state.isn === 1 ? preset.va1 : preset.va5,
      pf: preset.pf
    });
    renderDevicesList();
    clearPresetActive();
    updateUI();
    showToast(`"${preset.name}" eklendi.`);
  });

  els.deviceList.addEventListener("input", (e) => {
    const row = e.target.closest(".device-row");
    if (!row) return;
    const idx = Number(row.dataset.idx);
    const field = e.target.dataset.field;
    if (!state.devices[idx]) return;
    if (field === "name") {
      state.devices[idx].name = e.target.value;
    } else if (field === "va") {
      state.devices[idx].va = C.safeNum(e.target.value, 0, 0, 100);
    } else if (field === "pf") {
      state.devices[idx].pf = C.safeNum(e.target.value, 1, 0.1, 1);
    }
    clearPresetActive();
    updateUI();
  });

  els.deviceList.addEventListener("click", (e) => {
    const btn = e.target.closest('[data-action="remove"]');
    if (!btn) return;
    const row = btn.closest(".device-row");
    const idx = Number(row.dataset.idx);
    state.devices.splice(idx, 1);
    renderDevicesList();
    clearPresetActive();
    updateUI();
  });

  // Dalga şekli geçişi (DC+AC / AC)
  els.waveModeToggle.addEventListener("click", (e) => {
    const btn = e.target.closest("button");
    if (!btn) return;
    waveMode = btn.dataset.wave === "steady" ? "steady" : "transient";
    els.waveModeToggle.querySelectorAll("button").forEach((b) => {
      b.classList.toggle("active", b.dataset.wave === waveMode);
    });
    if (lastCalc) {
      CH.renderWaveformChart(
        $("waveChartSvg"),
        $("badgeWave"),
        $("waveCaption"),
        lastCalc,
        waveMode === "steady" ? lastCalc.steadyWave : lastCalc.transientWave,
        waveMode
      );
    }
  });

  // Tek tıkla çözüm önerileri
  $("recsGrid").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-rec-idx]");
    if (!btn) return;
    const recs = $("recsGrid")._recs || [];
    const rec = recs[Number(btn.dataset.recIdx)];
    if (!rec) return;
    Object.assign(state, rec.patch);
    clearPresetActive();
    syncInputsFromState();
    updateUI();
    showToast(`Uygulandı: ${rec.label}`);
  });

  // Lmax tablosundan kesit seçimi
  $("lmaxTableBody").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-pick-area]");
    if (!btn) return;
    state.area = Number(btn.dataset.pickArea);
    setActivePill(els.areaPills, state.area);
    clearPresetActive();
    updateUI();
    showToast(`Kablo kesiti ${state.area} mm² olarak güncellendi.`);
  });

  // Grafik 1 İnteraksiyonu (Mouse + Mobil Dokunma)
  (function initDistChartEvents() {
    const svg = $("distChartSvg");
    const tooltip = $("distTooltip");

    function getDistFromPoint(clientX) {
      if (!chartMeta) return null;
      const rect = svg.getBoundingClientRect();
      if (!rect.width) return null;
      const relX = ((clientX - rect.left) / rect.width) * chartMeta.w;
      const clampedX = Math.max(chartMeta.padL, Math.min(chartMeta.w - chartMeta.padR, relX));
      const ratio = (clampedX - chartMeta.padL) / chartMeta.plotW;
      return {
        dist: Math.max(0, Math.round(ratio * chartMeta.maxDist)),
        svgX: clampedX,
        pxX: clientX - rect.left,
        containerW: rect.width
      };
    }

    function showTooltipAt(clientX) {
      const info = getDistFromPoint(clientX);
      if (!info || !chartMeta) return;
      const sim = C.compute({ ...state, dist: info.dist });
      const yVal = chartMeta.isMeter ? sim.fsEff : sim.idoymaP_kA;
      const svgY = chartMeta.padT + chartMeta.plotH - (Math.min(yVal, chartMeta.maxY) / chartMeta.maxY) * chartMeta.plotH;

      const hl = $("hoverLine");
      const hd = $("hoverDot");
      if (hl && hd) {
        hl.setAttribute("x1", info.svgX);
        hl.setAttribute("x2", info.svgX);
        hl.setAttribute("opacity", "1");
        hd.setAttribute("cx", info.svgX);
        hd.setAttribute("cy", svgY);
        hd.setAttribute("opacity", "1");
      }

      tooltip.style.opacity = "1";
      const leftPos = info.pxX > info.containerW * 0.62 ? info.pxX - 184 : info.pxX + 14;
      tooltip.style.left = `${Math.max(8, leftPos)}px`;
      tooltip.style.top = "14px";
      tooltip.innerHTML = chartMeta.isMeter
        ? `<div style="font-weight:700;margin-bottom:3px;color:var(--accent-cyan);">Mesafe: ${info.dist} m</div>
           <div class="mono">FS': <strong>${fmt(sim.fsEff, 2)}</strong></div>
           <div class="mono">Yük: <strong>%${fmt(sim.burdenPctSn, 1)} Sn</strong></div>
           <div class="mono">S<sub>kablo</sub>: ${fmt(sim.scable, 2)} VA</div>`
        : `<div style="font-weight:700;margin-bottom:3px;color:var(--accent-cyan);">Mesafe: ${info.dist} m</div>
           <div class="mono">I<sub>doyma</sub>: <strong>${Number.isFinite(sim.idoymaP_kA) ? fmt(sim.idoymaP_kA, 2) + " kA" : "∞"}</strong></div>
           <div class="mono">ALF': <strong>${Number.isFinite(sim.alfEff) ? fmt(sim.alfEff, 2) : "∞"}</strong></div>
           <div class="mono">S<sub>kablo</sub>: ${fmt(sim.scable, 2)} VA</div>`;
      return info;
    }

    function hideTooltip() {
      tooltip.style.opacity = "0";
      const hl = $("hoverLine");
      const hd = $("hoverDot");
      if (hl) hl.setAttribute("opacity", "0");
      if (hd) hd.setAttribute("opacity", "0");
    }

    function applyDist(clientX) {
      const info = getDistFromPoint(clientX);
      if (!info) return;
      state.dist = info.dist;
      els.inputDist.value = info.dist;
      els.rangeDist.value = Math.min(500, info.dist);
      clearPresetActive();
      updateUI();
    }

    svg.addEventListener("mousemove", (e) => showTooltipAt(e.clientX));
    svg.addEventListener("mouseleave", hideTooltip);
    svg.addEventListener("click", (e) => applyDist(e.clientX));

    svg.addEventListener("touchstart", (e) => {
      if (!e.touches || !e.touches.length) return;
      e.preventDefault();
      showTooltipAt(e.touches[0].clientX);
      applyDist(e.touches[0].clientX);
    }, { passive: false });

    svg.addEventListener("touchmove", (e) => {
      if (!e.touches || !e.touches.length) return;
      e.preventDefault();
      const tx = e.touches[0].clientX;
      applyDist(tx);
      showTooltipAt(tx);
    }, { passive: false });

    svg.addEventListener("touchend", () => {
      setTimeout(hideTooltip, 900);
    });
  })();

  // Header butonları
  els.btnPrintReport.addEventListener("click", () => {
    if (lastCalc) populatePrintBlocks(lastCalc);
    window.print();
  });

  window.addEventListener("beforeprint", () => {
    if (lastCalc) populatePrintBlocks(lastCalc);
  });

  els.btnTheme.addEventListener("click", () => {
    const html = document.documentElement;
    const next = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
    html.setAttribute("data-theme", next);
    updateThemeBtn(next);
    try {
      localStorage.setItem(STORAGE_THEME_KEY, next);
    } catch (e) {
      // ignore
    }
  });

  els.btnReset.addEventListener("click", () => {
    state = C.cloneState(C.PRESETS.p600_5);
    clearPresetActive();
    els.presetsContainer.querySelector('[data-preset="p600_5"]').classList.add("active");
    syncInputsFromState();
    updateUI();
    showToast("Varsayılan 600/5 A (5P10) değerlerine sıfırlandı.");
  });

  els.btnShareLink.addEventListener("click", () => {
    const qs = encodeStateToQuery(state);
    const url = `${window.location.origin === "null" ? window.location.href.split("?")[0] : window.location.origin + window.location.pathname}?${qs}`;
    try {
      window.history.replaceState(null, "", `?${qs}`);
    } catch (e) {
      // file:// environments may disallow replaceState
    }
    copyText(url, "Paylaşım bağlantısı panoya kopyalandı!");
  });

  els.btnCopyReport.addEventListener("click", () => {
    const c = lastCalc;
    if (!c) return;
    const lines = [
      `=== AKIM TRAFOSU HESAP ÖZETİ (IEC 61869-2) ===`,
      `Mod   : ${modeLabel(c.mode)} | ${c.vectorMode ? "Vektörel (cosφ=0.8)" : "Skaler"}`,
      `Etiket: ${c.ipn}/${c.isn} A | ${c.mode === "px" ? `${c.pxType}, Ek=${c.ek} V, Iex=${c.iex} mA` : c.mode === "meter" ? `${c.mClass}, FS${c.fs}, ${c.sn} VA` : `${c.cls === "CUSTOM" ? "ALF=" + c.alf : c.cls}, ${c.sn} VA`} | Rct=${fmt(c.rctEff, 3)} Ω${c.rctAt20 ? " (75°C düz.)" : ""}`,
      `Kablo : ${c.area} mm² | L=${c.dist} m (${c.loop}×L) | Rkablo=${fmt(c.rcable, 3)} Ω (${fmt(c.scable, 2)} VA)`,
      `Yükler: Sgerçek=${fmt(c.sActual, 2)} VA (${fmt(c.zActual, 3)} Ω) | Cihaz: Σ ${fmt(c.sDevicesSum, 2)} VA`,
      `----------------------------------------------`,
      c.mode === "meter"
        ? `Efektif FS'              : ${fmt(c.fsEff, 2)} (Sınır: ${c.meterLimit}) | Yük: %${fmt(c.burdenPctSn, 1)} Sn`
        : `Efektif ALF'             : ${fmt(c.alfEff, 2)} | Idoyma: ${Number.isFinite(c.idoymaP_kA) ? fmt(c.idoymaP_kA, 2) + " kA" : "∞"}`,
      `Kapasite (${c.mode === "px" ? "Ek" : "Eal"})        : ${fmt(c.eSat, 1)} V`,
      `Maks. Mesafe (Lmax)      : ${Number.isFinite(c.lMax) ? fmt(c.lMax, 1) + " m" : "∞"}`,
      `Geçici Hal (Ik=${fmt(c.ik, 1)} kA, X/R=${c.xr}, Krem=%${c.krem}):`,
      `  - Ereq,ss = ${fmt(c.ereqSS, 1)} V | Ereq,tr(tal) = ${fmt(c.ereqTR_tal, 1)} V | t_sat = ${c.tSatMs === null ? "Doymaz" : fmt(c.tSatMs, 1) + " ms"}`,
      `  - Termal: ${c.thermalOk ? "UYGUN" : "AŞILDI"} (${fmt(c.ithAllowed, 2)} kA) | Dinamik: ${c.dynamicOk ? "UYGUN" : "AŞILDI"} (Ip=${fmt(c.iPeak_kA, 1)} kA)`
    ];
    copyText(lines.join("\n"), "Hesaplama özeti panoya kopyalandı!");
  });

  // A / B Modal kontrolleri
  els.btnCompare.addEventListener("click", () => {
    els.compareModal.classList.remove("hidden");
    renderCompareModal();
  });

  els.btnCloseCompare.addEventListener("click", () => {
    els.compareModal.classList.add("hidden");
  });

  els.compareModal.addEventListener("click", (e) => {
    if (e.target === els.compareModal) els.compareModal.classList.add("hidden");
  });

  els.btnPinA.addEventListener("click", () => {
    scenarioA = C.cloneState(state);
    renderCompareModal();
    showToast("Mevcut durum Senaryo A olarak sabitlendi.");
  });

  els.btnSwapAB.addEventListener("click", () => {
    if (!scenarioA) return;
    const prevA = scenarioA;
    scenarioA = C.cloneState(state);
    state = C.cloneState(prevA);
    clearPresetActive();
    syncInputsFromState();
    updateUI();
    showToast("Senaryo A ve B yer değiştirdi.");
  });

  els.btnLoadA.addEventListener("click", () => {
    if (!scenarioA) return;
    state = C.cloneState(scenarioA);
    clearPresetActive();
    syncInputsFromState();
    updateUI();
    showToast("Senaryo A aktif çalışma alanına yüklendi.");
  });

  // Proje Çekmecesi kontrolleri
  els.btnProjectDrawer.addEventListener("click", () => {
    syncProjectMetaInputs();
    renderFeedersList();
    els.projectDrawer.classList.remove("hidden");
  });

  els.btnCloseProject.addEventListener("click", () => {
    els.projectDrawer.classList.add("hidden");
  });

  els.projectDrawer.addEventListener("click", (e) => {
    if (e.target === els.projectDrawer) els.projectDrawer.classList.add("hidden");
  });

  ["metaProject", "metaSubstation", "metaFeeder", "metaEngineer"].forEach((id) => {
    const keyMap = {
      metaProject: "projectName",
      metaSubstation: "substation",
      metaFeeder: "feederName",
      metaEngineer: "engineer"
    };
    els[id].addEventListener("input", () => {
      project.meta[keyMap[id]] = els[id].value;
      saveProject();
      if (lastCalc) populatePrintBlocks(lastCalc);
    });
  });

  els.btnSaveFeeder.addEventListener("click", () => {
    const rawName = els.metaFeeder.value.trim();
    const name = rawName || `Fider-${project.feeders.length + 1} (${state.ipn}/${state.isn} A)`;
    project.feeders.unshift({
      id: `f_${Date.now()}`,
      name,
      savedAt: new Date().toISOString(),
      state: C.cloneState(state)
    });
    saveProject();
    renderFeedersList();
    if (lastCalc) populatePrintBlocks(lastCalc);
    showToast(`"${name}" proje listesine kaydedildi.`);
  });

  els.feedersList.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-feeder-act]");
    if (!btn) return;
    const idx = Number(btn.dataset.idx);
    const f = project.feeders[idx];
    if (!f) return;
    const act = btn.dataset.feederAct;
    if (act === "load") {
      state = C.cloneState(f.state);
      project.meta.feederName = f.name;
      els.metaFeeder.value = f.name;
      saveProject();
      clearPresetActive();
      syncInputsFromState();
      updateUI();
      els.projectDrawer.classList.add("hidden");
      showToast(`"${f.name}" yüklendi.`);
    } else if (act === "pinA") {
      scenarioA = C.cloneState(f.state);
      els.projectDrawer.classList.add("hidden");
      els.compareModal.classList.remove("hidden");
      renderCompareModal();
      showToast(`"${f.name}" Senaryo A olarak sabitlendi.`);
    } else if (act === "delete") {
      project.feeders.splice(idx, 1);
      saveProject();
      renderFeedersList();
      if (lastCalc) populatePrintBlocks(lastCalc);
      showToast("Fider silindi.");
    }
  });

  els.btnExportCsv.addEventListener("click", exportCsv);

  els.btnExportJson.addEventListener("click", () => {
    downloadFile(
      "AT_Proje_Yedek.json",
      JSON.stringify({ version: "2.0", exportedAt: new Date().toISOString(), project }, null, 2),
      "application/json;charset=utf-8;"
    );
    showToast("JSON proje yedeği indirildi.");
  });

  els.inputImportJson.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const src = parsed.project || parsed;
        if (!src || !Array.isArray(src.feeders)) {
          showToast("Geçersiz JSON yedek dosyası.");
          return;
        }
        project = {
          meta: {
            projectName: String(src.meta?.projectName || ""),
            substation: String(src.meta?.substation || ""),
            feederName: String(src.meta?.feederName || ""),
            engineer: String(src.meta?.engineer || "")
          },
          feeders: src.feeders.slice(0, 200).map((f, i) => ({
            id: typeof f.id === "string" ? f.id : `f_${Date.now()}_${i}`,
            name: String(f.name || `Fider-${i + 1}`).slice(0, 80),
            savedAt: typeof f.savedAt === "string" ? f.savedAt : new Date().toISOString(),
            state: C.cloneState(f.state)
          }))
        };
        saveProject();
        syncProjectMetaInputs();
        renderFeedersList();
        if (lastCalc) populatePrintBlocks(lastCalc);
        showToast(`${project.feeders.length} fider başarıyla içe aktarıldı.`);
      } catch (err) {
        showToast("JSON dosyası okunamadı.");
      }
      els.inputImportJson.value = "";
    };
    reader.readAsText(file);
  });

  // Tooltip dokunma/tıklama desteği & ESC ile modal/drawer kapatma
  document.addEventListener("click", (e) => {
    const tip = e.target.closest(".info-tip");
    document.querySelectorAll(".info-tip[data-open='true']").forEach((el) => {
      if (el !== tip) el.removeAttribute("data-open");
    });
    if (tip) {
      e.preventDefault();
      e.stopPropagation();
      const open = tip.getAttribute("data-open") === "true";
      if (open) tip.removeAttribute("data-open");
      else tip.setAttribute("data-open", "true");
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      els.compareModal.classList.add("hidden");
      els.projectDrawer.classList.add("hidden");
      document.querySelectorAll(".info-tip[data-open='true']").forEach((el) => el.removeAttribute("data-open"));
    }
  });

  // PWA Service Worker (sadece http/https protokollerinde)
  if ("serviceWorker" in navigator && (window.location.protocol === "https:" || window.location.protocol === "http:")) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // offline/local test errors ignored silently
      });
    });
  }

  // İlk yükleme
  syncInputsFromState();
  syncProjectMetaInputs();
  renderFeedersList();
  updateUI();
})();
