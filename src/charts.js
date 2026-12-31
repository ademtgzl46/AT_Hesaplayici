/**
 * ==========================================================================
 * IEC 61869-2 Akım Trafosu SVG Grafik & Yük Dağılım Modülü
 * UMD: Tarayıcıda window.ATCharts, Node.js'de module.exports
 * ==========================================================================
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.ATCharts = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function fmt(val, dec) {
    const d = typeof dec === "number" ? dec : 2;
    if (!Number.isFinite(val)) return "—";
    return Number(val).toFixed(d);
  }

  function escapeText(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /**
   * Grafik 1: Kablo Mesafesine Göre Doyma Akımı (veya Ölçü Modunda FS') Eğrisi
   */
  function renderDistanceChart(svgEl, state, c, calcApi) {
    if (!svgEl) return null;

    const w = 760;
    const h = 285;
    const padL = 58;
    const padR = 26;
    const padT = 28;
    const padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const isMeter = c.mode === "meter";

    // Dinamik X ekseni: Lmax makul aralıktaysa grafikte göster
    let maxDist = Math.max(200, Math.ceil((Math.max(c.dist, 10) * 1.45) / 50) * 50);
    if (Number.isFinite(c.lMax) && c.lMax > 0) {
      const target = Math.ceil((c.lMax * 1.25) / 50) * 50;
      if (target <= Math.max(c.dist * 4, 500)) {
        maxDist = Math.max(maxDist, target);
      }
    }
    maxDist = Math.min(2000, maxDist);

    const steps = 72;
    const pts = [];
    let maxY = isMeter ? Math.max(c.meterLimit * 1.35, c.fs * 1.4, 8) : Math.max(c.ik * 1.3, 5);

    for (let i = 0; i <= steps; i++) {
      const d = (maxDist * i) / steps;
      const sim = calcApi.compute({ ...state, dist: d });
      const yVal = isMeter ? sim.fsEff : sim.idoymaP_kA;
      pts.push({ d, yVal, alfEff: sim.alfEff, fsEff: sim.fsEff, idoyma: sim.idoymaP_kA });
      if (Number.isFinite(yVal) && yVal > maxY && i > 0) {
        maxY = yVal;
      }
    }

    // PX modunda L=0'da çok yüksek pik olmaması için yumuşak tavan
    if (!isMeter && c.mode === "px") {
      const refCap = Math.max(c.ik * 3.5, c.idoymaP_kA * 1.8, 10);
      maxY = Math.min(maxY, refCap);
    }
    maxY = Math.ceil(maxY * 1.12);
    if (maxY <= 0) maxY = 10;

    const xOf = (d) => padL + (Math.max(0, Math.min(maxDist, d)) / maxDist) * plotW;
    const yOf = (val) => padT + plotH - (Math.max(0, Math.min(val, maxY)) / maxY) * plotH;

    let pathD = "";
    let areaD = "";
    pts.forEach((p, idx) => {
      const x = xOf(p.d);
      const y = yOf(p.yVal);
      pathD += idx === 0 ? `M ${x} ${y}` : ` L ${x} ${y}`;
      areaD += idx === 0 ? `M ${x} ${padT + plotH} L ${x} ${y}` : ` L ${x} ${y}`;
    });
    areaD += ` L ${xOf(maxDist)} ${padT + plotH} Z`;

    // Yatay ve dikey ızgara çizgileri
    let gridHtml = "";
    const yTicks = 5;
    for (let i = 0; i <= yTicks; i++) {
      const val = (maxY * i) / yTicks;
      const y = yOf(val);
      gridHtml += `<line x1="${padL}" y1="${y}" x2="${w - padR}" y2="${y}" stroke="var(--border)" stroke-dasharray="3,4" stroke-width="1" />`;
      gridHtml += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" fill="var(--text-muted)" font-size="11" class="mono">${fmt(val, isMeter ? 0 : 1)}</text>`;
    }

    const xTicks = 5;
    for (let i = 0; i <= xTicks; i++) {
      const dVal = (maxDist * i) / xTicks;
      const x = xOf(dVal);
      gridHtml += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH}" stroke="var(--border)" stroke-dasharray="3,4" stroke-width="1" />`;
      gridHtml += `<text x="${x}" y="${h - 16}" text-anchor="middle" fill="var(--text-muted)" font-size="11" class="mono">${Math.round(dVal)} m</text>`;
    }

    // Eşik çizgisi (Ik,max veya Sayaç FS sınırı)
    const thresholdVal = isMeter ? c.meterLimit : c.ik;
    const yThr = yOf(thresholdVal);
    const thrLabel = isMeter ? `Sayaç Sınırı: ${fmt(c.meterLimit, 0)}×` : `Ik,max = ${fmt(c.ik, 1)} kA`;
    const thrW = Math.max(114, thrLabel.length * 7.2 + 16);
    const thrRectY = yThr - 22 < padT ? yThr + 5 : yThr - 21;

    // Lmax dikey işaretçi (ve Ölçü modunda Lmin)
    let limitMarkersHtml = "";
    if (isMeter && Number.isFinite(c.lMinBurden) && c.lMinBurden > 0 && c.lMinBurden <= maxDist) {
      const xMin = xOf(c.lMinBurden);
      const minAnchor = xMin < padL + 70 ? "start" : "middle";
      const minTx = xMin < padL + 70 ? xMin + 4 : xMin;
      limitMarkersHtml += `
        <line x1="${xMin}" y1="${padT}" x2="${xMin}" y2="${padT + plotH}" stroke="var(--accent-blue)" stroke-width="1.5" stroke-dasharray="4,4" />
        <text x="${minTx}" y="${padT - 8}" text-anchor="${minAnchor}" fill="var(--accent-blue)" font-size="10" font-weight="700" class="mono">Lmin (%25)=${fmt(c.lMinBurden, 0)} m</text>
      `;
    }

    if (Number.isFinite(c.lMax) && c.lMax > 0) {
      if (c.lMax <= maxDist) {
        const xMax = xOf(c.lMax);
        const anchor = xMax > w - padR - 80 ? "end" : xMax < padL + 70 ? "start" : "middle";
        const tx = anchor === "end" ? xMax - 4 : anchor === "start" ? xMax + 4 : xMax;
        const lLabel = isMeter ? `Lmax (%100)=${fmt(c.lMax, 0)} m` : `Lmax = ${fmt(c.lMax, 1)} m`;
        limitMarkersHtml += `
          <line x1="${xMax}" y1="${padT}" x2="${xMax}" y2="${padT + plotH}" stroke="var(--accent-amber)" stroke-width="1.7" stroke-dasharray="5,3" />
          <circle cx="${xMax}" cy="${isMeter ? yOf(calcApi.compute({ ...state, dist: c.lMax }).fsEff) : yThr}" r="3.5" fill="var(--accent-amber)" stroke="var(--bg-panel)" stroke-width="1.5" />
          <text x="${tx}" y="${padT - 8}" text-anchor="${anchor}" fill="var(--accent-amber)" font-size="10.5" font-weight="700" class="mono">${lLabel}</text>
        `;
      } else {
        const badgeText = isMeter ? `Lmax=${fmt(c.lMax, 0)} m →` : `Lmax=${fmt(c.lMax, 0)} m →`;
        limitMarkersHtml += `
          <rect x="${w - padR - 118}" y="${padT + 4}" width="114" height="19" rx="4" fill="var(--accent-amber-soft)" stroke="var(--accent-amber)" stroke-width="1" />
          <text x="${w - padR - 61}" y="${padT + 17}" text-anchor="middle" fill="var(--accent-amber)" font-size="10" font-weight="700" class="mono">${badgeText}</text>
        `;
      }
    }

    // Çalışma noktası
    const curVal = isMeter ? c.fsEff : c.idoymaP_kA;
    const curX = xOf(c.dist);
    const curY = yOf(curVal);
    const isOk = isMeter ? c.meterSafe && c.meterBurdenStatus === "ok" : c.idoymaP_kA >= c.ik;
    const dotColor = isOk ? "var(--accent-emerald)" : (isMeter && c.meterBurdenStatus === "underload" ? "var(--accent-amber)" : "var(--accent-rose)");

    const yAxisTitle = isMeter ? "Efektif FS' (Kat)" : "Doyma Akımı (kA)";

    svgEl.innerHTML = `
      <defs>
        <linearGradient id="curveGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent-cyan)" stop-opacity="0.28" />
          <stop offset="100%" stop-color="var(--accent-cyan)" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      ${gridHtml}
      <text x="16" y="${padT + plotH / 2}" transform="rotate(-90 16 ${padT + plotH / 2})" text-anchor="middle" fill="var(--text-muted)" font-size="11" font-weight="600">${yAxisTitle}</text>
      <text x="${padL + plotW / 2}" y="${h - 2}" text-anchor="middle" fill="var(--text-muted)" font-size="11" font-weight="600">Kablo Mesafesi L (m, tek yön)</text>

      <path d="${areaD}" fill="url(#curveGrad)" />
      <path d="${pathD}" fill="none" stroke="var(--accent-cyan)" stroke-width="2.6" stroke-linejoin="round" />

      <line x1="${padL}" y1="${yThr}" x2="${w - padR}" y2="${yThr}" stroke="var(--accent-rose)" stroke-width="1.7" stroke-dasharray="6,4" />
      <rect x="${w - padR - thrW}" y="${thrRectY}" width="${thrW}" height="18" rx="4" fill="var(--bg-panel)" stroke="var(--accent-rose)" stroke-width="1" />
      <text x="${w - padR - thrW / 2}" y="${thrRectY + 12.5}" text-anchor="middle" fill="var(--accent-rose)" font-size="10.2" font-weight="700" class="mono">${thrLabel}</text>

      ${limitMarkersHtml}

      <line x1="${curX}" y1="${curY}" x2="${curX}" y2="${padT + plotH}" stroke="${dotColor}" stroke-width="1.3" stroke-dasharray="3,3" />
      <circle cx="${curX}" cy="${curY}" r="7.5" fill="${dotColor}" fill-opacity="0.24" />
      <circle cx="${curX}" cy="${curY}" r="4.6" fill="${dotColor}" stroke="var(--bg-panel)" stroke-width="2" />

      <line id="hoverLine" x1="0" y1="${padT}" x2="0" y2="${padT + plotH}" stroke="var(--text-muted)" stroke-width="1" stroke-dasharray="2,2" opacity="0" />
      <circle id="hoverDot" cx="0" cy="0" r="4.2" fill="var(--accent-cyan)" opacity="0" />
    `;

    return { maxDist, padL, padR, padT, padB, w, h, maxY, plotW, plotH, isMeter };
  }

  /**
   * Grafik 2: Sekonder Yük Dağılım Çubuğu (Çelik mavisi paleti - mor yok)
   */
  function renderBurdenBar(trackEl, legendEl, markerEl, markerLabelEl, minMarkerEl, badgeEl, c) {
    if (!trackEl || !legendEl) return;

    const total = c.sct + c.scable + c.sDevicesSum + c.scontact;
    const isPx = c.mode === "px";
    const nominalTotal = c.sn + c.sct;
    const scaleMax = Math.max(total, isPx ? total : nominalTotal) * 1.14 || 1;

    if (badgeEl) {
      badgeEl.textContent = c.vectorMode
        ? `Dış Vektörel: ${fmt(c.sActual, 2)} VA | Σ: ${fmt(total, 2)} VA`
        : `Toplam: ${fmt(total, 2)} VA`;
    }

    const segs = [
      { label: "İç Direnç (Sct)", val: c.sct, color: "#3b82f6" },
      { label: "Kablo (Skablo)", val: c.scable, color: "#06b6d4" },
      { label: "Cihaz / Röle", val: c.sDevicesSum, color: "#10b981" },
      { label: "Kontak (Skontak)", val: c.scontact, color: "#f59e0b" }
    ];

    trackEl.innerHTML = segs
      .map((s) => {
        const pct = Math.max(0, (s.val / scaleMax) * 100);
        return `<div class="burden-seg" style="width:${pct}%;background:${s.color};" title="${escapeText(s.label)}: ${fmt(s.val, 2)} VA">${pct > 11 ? fmt(s.val, 1) : ""}</div>`;
      })
      .join("");

    // Sn + Sct sınırı etiketi (sağ/sol taşma korumalı hizalama)
    if (markerEl && markerLabelEl) {
      if (isPx) {
        markerEl.style.display = "none";
      } else {
        markerEl.style.display = "block";
        const markerPct = Math.max(2, Math.min(98, (nominalTotal / scaleMax) * 100));
        markerEl.style.left = `${markerPct}%`;
        markerLabelEl.textContent = `Sn+Sct (${fmt(nominalTotal, 1)} VA)`;
        if (markerPct > 82) {
          markerLabelEl.style.transform = "translateX(-95%)";
        } else if (markerPct < 18) {
          markerLabelEl.style.transform = "translateX(-5%)";
        } else {
          markerLabelEl.style.transform = "translateX(-50%)";
        }
      }
    }

    // Ölçü modunda %25 Sn alt sınır göstergesi
    if (minMarkerEl) {
      if (c.mode === "meter") {
        const minTotal = c.sct + c.sn * (c.meterBurdenMinPct / 100);
        const minPct = Math.max(2, Math.min(96, (minTotal / scaleMax) * 100));
        minMarkerEl.style.display = "block";
        minMarkerEl.style.left = `${minPct}%`;
      } else {
        minMarkerEl.style.display = "none";
      }
    }

    legendEl.innerHTML = segs
      .map((s) => {
        const share = total > 0 ? (s.val / total) * 100 : 0;
        return `
          <div class="legend-item">
            <div class="legend-left">
              <span class="legend-dot" style="background:${s.color};"></span>
              <span>${escapeText(s.label)}</span>
            </div>
            <span class="mono"><strong>${fmt(s.val, 2)} VA</strong> (${fmt(share, 0)}%)</span>
          </div>
        `;
      })
      .join("");
  }

  /**
   * Grafik 3: Fiziksel Akı-Entegrasyonlu Sekonder Dalga Şekli
   */
  function renderWaveformChart(svgEl, badgeEl, captionEl, c, waveData, waveMode) {
    if (!svgEl || !waveData) return;

    const w = 420;
    const h = 190;
    const padL = 22;
    const padR = 14;
    const padT = 28;
    const padB = 26;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;
    const midY = padT + plotH / 2;
    const amp = plotH * 0.44;

    const peak = waveData.peakScale || 1.2;
    const xOf = (tMs) => padL + (tMs / waveData.durationMs) * plotW;
    const yOf = (val) => midY - (val / peak) * amp;

    // 3 periyot için örneklenmiş SVG path
    let idealPath = "";
    let actualPath = "";
    const step = Math.max(1, Math.floor(waveData.points.length / 260));
    waveData.points.forEach((p, idx) => {
      if (idx % step !== 0 && idx !== waveData.points.length - 1) return;
      const x = xOf(p.tMs);
      const yId = yOf(p.ip);
      const yAc = yOf(p.is);
      idealPath += idx === 0 ? `M ${x.toFixed(1)} ${yId.toFixed(1)}` : ` L ${x.toFixed(1)} ${yId.toFixed(1)}`;
      actualPath += idx === 0 ? `M ${x.toFixed(1)} ${yAc.toFixed(1)}` : ` L ${x.toFixed(1)} ${yAc.toFixed(1)}`;
    });

    // Zaman ızgara çizgileri (her 1 periyot veya 20 ms)
    let timeGrid = "";
    const tickCount = 3;
    for (let i = 0; i <= tickCount; i++) {
      const tVal = (waveData.durationMs * i) / tickCount;
      const x = xOf(tVal);
      timeGrid += `<line x1="${x}" y1="${padT}" x2="${x}" y2="${padT + plotH}" stroke="var(--border)" stroke-dasharray="3,4" stroke-width="1" />`;
      timeGrid += `<text x="${x}" y="${h - 8}" text-anchor="${i === 0 ? "start" : i === tickCount ? "end" : "middle"}" fill="var(--text-muted)" font-size="10" class="mono">${fmt(tVal, 0)} ms</text>`;
    }

    const saturated = waveData.saturated;
    const waveColor = saturated ? "var(--accent-rose)" : "var(--accent-emerald)";

    // Doyma anı t_sat işaretçisi
    let satMarker = "";
    if (waveData.tSatMs !== null) {
      const xSat = xOf(waveData.tSatMs);
      const anchor = xSat > w - 105 ? "end" : "start";
      const tx = anchor === "end" ? xSat - 4 : xSat + 4;
      satMarker = `
        <line x1="${xSat}" y1="${padT}" x2="${xSat}" y2="${padT + plotH}" stroke="var(--accent-amber)" stroke-width="1.6" stroke-dasharray="4,3" />
        <text x="${tx}" y="${padT + 12}" text-anchor="${anchor}" fill="var(--accent-amber)" font-size="10" font-weight="700" class="mono">t_sat=${fmt(waveData.tSatMs, 1)} ms</text>
      `;
    }

    svgEl.innerHTML = `
      <rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="var(--bg-input)" stroke="var(--border)" />
      ${timeGrid}
      <line x1="${padL}" y1="${midY}" x2="${w - padR}" y2="${midY}" stroke="var(--border-strong)" stroke-dasharray="4,4" stroke-width="1" />
      <path d="${idealPath}" fill="none" stroke="var(--text-dim)" stroke-width="1.4" stroke-dasharray="4,3" />
      <path d="${actualPath}" fill="none" stroke="${waveColor}" stroke-width="2.3" stroke-linejoin="round" />
      ${satMarker}
      <text x="${padL}" y="17" fill="var(--text-muted)" font-size="10" class="mono">${waveMode === "transient" ? `DC + AC Geçici Hal (${c.freq} Hz, X/R=${c.xr})` : `Kararlı Hal Simetrik AC (${c.freq} Hz)`}</text>
      <text x="${w - padR}" y="17" text-anchor="end" fill="var(--text-dim)" font-size="9.5" class="mono">--- İdeal  — Gerçek</text>
    `;

    if (badgeEl) {
      if (saturated) {
        badgeEl.className = "badge badge-rose";
        badgeEl.textContent = `DOYMUŞ (t_sat ${fmt(waveData.tSatMs, 1)} ms)`;
      } else {
        badgeEl.className = "badge badge-emerald";
        badgeEl.textContent = "TEMİZ / DOYMAMIŞ";
      }
    }

    if (captionEl) {
      const errText = `RMS Sapma: %${fmt(waveData.rmsErrorAbsPct, 1)} (İdeal: ${fmt(waveData.rmsIdeal, 2)} pu vs Ölçülen: ${fmt(waveData.rmsActual, 2)} pu)`;
      if (saturated) {
        captionEl.textContent = `Çekirdek ${fmt(waveData.tSatMs, 1)} ms anında doymaya girdi. ${errText}.`;
      } else {
        captionEl.textContent = `Çekirdek 3 periyot boyunca doymaya girmedi. ${errText}.`;
      }
    }
  }

  return {
    renderDistanceChart,
    renderBurdenBar,
    renderWaveformChart
  };
});
