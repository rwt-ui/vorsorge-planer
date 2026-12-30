// Interactive Trade-Republic-Style Canvas Charts with Live Touch/Mouse Scrubber

function setupCanvas(canvas, height){
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(280, rect.width || 600);
  const H = height;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);
  return { ctx, W, H };
}

function attachScrubber(canvas, padL, padR, getCount, onIndex){
  if (canvas._scrubBound) return;
  canvas._scrubBound = true;
  const handle = (clientX) => {
    const count = getCount();
    if (!count) return;
    const rect = canvas.getBoundingClientRect();
    const cw = Math.max(1, rect.width - padL - padR);
    const x = Math.max(0, Math.min(cw - 1, clientX - rect.left - padL));
    const idx = Math.max(0, Math.min(count - 1, Math.floor((x / cw) * count)));
    onIndex(idx);
  };
  let dragging = false;
  canvas.addEventListener('pointerdown', (e) => { dragging = true; handle(e.clientX); });
  canvas.addEventListener('pointermove', (e) => { if (dragging || e.pointerType === 'mouse') handle(e.clientX); });
  window.addEventListener('pointerup', () => { dragging = false; });
}

function drawMilestoneMarker(ctx, x, padT, ch, label, color){
  ctx.save();
  ctx.strokeStyle = color || 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(x, padT);
  ctx.lineTo(x, padT + ch);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color || 'rgba(255,255,255,0.55)';
  ctx.font = '10px -apple-system,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(label, x, padT + 10);
  ctx.restore();
}

// 1. INCOME STACKED BAR CHART (Supports Einzahlphase, Auszahlphase & Gesamt)
const IncomeChart = {
  rows: [],
  activeIdx: -1,
  onSelect: null,
  render(canvas, rows, mode, activeAge, onSelect, markers){
    this.onSelect = onSelect;
    let sub = rows;
    if (mode === 'active') sub = rows.filter((r) => r.inActive);
    else if (mode === 'retire') sub = rows.filter((r) => !r.inActive);
    if (!sub.length) sub = rows;
    this.rows = sub;

    let idx = sub.findIndex((r) => r.age === activeAge);
    if (idx < 0){
      idx = (mode === 'active') ? 0 : Math.max(0, sub.findIndex((r) => r.age >= 67));
      if (idx < 0) idx = 0;
    }
    this.activeIdx = idx;

    const { ctx, W, H } = setupCanvas(canvas, 250);
    const padL = 48, padR = 12, padT = 16, padB = 26;
    const cw = W - padL - padR, ch = H - padT - padB;
    const maxVal = Math.max(2000, ...sub.map((r) => {
      if (r.inActive) return Math.max(r.actIn + (r.actDivUsed || 0) + (r.actSellUsed || 0), r.actOut + r.depotSave, r.actMinNeed || 0);
      return Math.max(r.totalBeforePkv + (r.surplusFixed || 0), r.goal + r.pkv);
    })) * 1.12;

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.fillStyle = '#8e8e93';
    ctx.font = '11px -apple-system,sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++){
      const v = (maxVal / 4) * i;
      const y = padT + ch - (v / maxVal) * ch;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText((v >= 1000 ? (v / 1000).toFixed(1).replace('.', ',') + 'k' : Math.round(v)) + '€', padL - 6, y + 4);
    }

    const stepW = cw / Math.max(1, sub.length);
    const barW = Math.max(2.5, stepW - 1.6);

    sub.forEach((r, i) => {
      const x = padL + i * stepW + (stepW - barW) / 2;
      const isAct = i === this.activeIdx;
      ctx.globalAlpha = isAct ? 1.0 : 0.72;
      let yCur = padT + ch;
      let segs;
      if (r.inActive){
        segs = [
          [r.aActNet, '#ffffff'],
          [r.bActNet, '#5e9eff'],
          [r.kgNet + (r.actDivUsed || 0), '#ffb800'],
          [r.actSellUsed || 0, '#00d68f']
        ];
      } else if ((r.surplusFixed || 0) > 0.5){
        const needCap = r.goal + r.pkv;
        const aUsed = Math.min(r.aNet, needCap);
        const bUsed = Math.min(r.bNet, Math.max(0, needCap - aUsed));
        const avdUsed = Math.min(r.avdNet, Math.max(0, needCap - aUsed - bUsed));
        segs = [
          [aUsed, '#ffffff'],
          [bUsed, '#5e9eff'],
          [avdUsed, '#b185ff'],
          [r.surplusFixed, '#00d68f']
        ];
      } else {
        segs = [[r.aNet, '#ffffff'], [r.bNet, '#5e9eff'], [r.divNet, '#ffb800'], [r.sellNet, '#00d68f'], [r.avdNet, '#b185ff']];
      }
      segs.forEach(([val, col]) => {
        if (val <= 0) return;
        const h = (val / maxVal) * ch;
        ctx.fillStyle = col;
        ctx.fillRect(x, yCur - h, barW, h);
        yCur -= h;
      });
      ctx.globalAlpha = 1;
      const showLbl = (sub.length <= 26 && r.age % 2 === 0) || r.age % 5 === 0;
      if (showLbl){
        ctx.fillStyle = isAct ? '#ffffff' : '#8e8e93';
        ctx.textAlign = 'center';
        ctx.fillText(String(r.age), x + barW / 2, H - 7);
      }
    });

    if (Array.isArray(markers)){
      markers.forEach((m) => {
        const mi = sub.findIndex((r) => r.age === m.age);
        if (mi > 0 && mi < sub.length - 1){
          drawMilestoneMarker(ctx, padL + (mi + 0.5) * stepW, padT, ch, m.label, m.color);
        }
      });
    }

    if (sub.some((r) => r.inActive)){
      ctx.save();
      ctx.strokeStyle = '#00d68f';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      let started = false;
      sub.forEach((r, i) => {
        if (!r.inActive){ started = false; return; }
        const x = padL + (i + 0.5) * stepW;
        const y = padT + ch - ((r.actOut + r.depotSave) / maxVal) * ch;
        if (!started){ ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = '#ff4d5a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    sub.forEach((r, i) => {
      const x = padL + (i + 0.5) * stepW;
      const lineVal = r.inActive ? Math.max(r.actOut, r.actMinNeed || 0) : (r.goal + r.pkv);
      const y = padT + ch - (lineVal / maxVal) * ch;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();

    if (sub[this.activeIdx]){
      const cx = padL + (this.activeIdx + 0.5) * stepW;
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + ch); ctx.stroke();
      ctx.setLineDash([]);
    }

    attachScrubber(canvas, padL, padR, () => this.rows.length, (newIdx) => {
      if (newIdx !== this.activeIdx && this.rows[newIdx]){
        this.onSelect(this.rows[newIdx].age);
      }
    });
  }
};

// 2. WEALTH CHART
const WealthChart = {
  rows: [],
  activeIdx: -1,
  onSelect: null,
  render(canvas, rows, style, activeAge, onSelect, markers){
    this.rows = rows;
    this.onSelect = onSelect;
    let idx = rows.findIndex((r) => r.age === activeAge);
    if (idx < 0) idx = Math.floor(rows.length / 2);
    this.activeIdx = idx;

    const { ctx, W, H } = setupCanvas(canvas, 240);
    const padL = 52, padR = 14, padT = 16, padB = 26;
    const cw = W - padL - padR, ch = H - padT - padB;
    const maxVal = Math.max(10000, ...rows.map((r) => r.totalWealth)) * 1.1;

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.fillStyle = '#8e8e93';
    ctx.font = '11px -apple-system,sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++){
      const v = (maxVal / 4) * i;
      const y = padT + ch - (v / maxVal) * ch;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      ctx.fillText(Math.round(v / 1000) + 'k€', padL - 6, y + 4);
    }

    const stepW = cw / Math.max(1, rows.length);
    if (style === 'bar'){
      const barW = Math.max(2, stepW - 1.2);
      rows.forEach((r, i) => {
        const x = padL + i * stepW + (stepW - barW) / 2;
        ctx.globalAlpha = i === this.activeIdx ? 1 : 0.72;
        let yCur = padT + ch;
        [[r.depot, '#ffb800'], [r.avdBal, '#b185ff']].forEach(([val, col]) => {
          if (val <= 0) return;
          const h = (val / maxVal) * ch;
          ctx.fillStyle = col;
          ctx.fillRect(x, yCur - h, barW, h);
          yCur -= h;
        });
        ctx.globalAlpha = 1;
      });
    } else {
      const pts = rows.map((r, i) => ({
        x: padL + (i + 0.5) * stepW,
        yTot: padT + ch - (r.totalWealth / maxVal) * ch,
        yDep: padT + ch - (r.depot / maxVal) * ch,
        yAvd: padT + ch - (r.avdBal / maxVal) * ch
      }));
      const grad = ctx.createLinearGradient(0, padT, 0, padT + ch);
      grad.addColorStop(0, 'rgba(0,214,143,0.28)');
      grad.addColorStop(1, 'rgba(0,214,143,0.0)');
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.yTot) : ctx.lineTo(p.x, p.yTot));
      ctx.lineTo(pts[pts.length - 1].x, padT + ch);
      ctx.lineTo(pts[0].x, padT + ch);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = '#ffb800';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.yDep) : ctx.lineTo(p.x, p.yDep));
      ctx.stroke();

      ctx.strokeStyle = '#b185ff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.yAvd) : ctx.lineTo(p.x, p.yAvd));
      ctx.stroke();

      ctx.strokeStyle = '#00d68f';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      pts.forEach((p, i) => i === 0 ? ctx.moveTo(p.x, p.yTot) : ctx.lineTo(p.x, p.yTot));
      ctx.stroke();

      const ap = pts[this.activeIdx];
      if (ap){
        ctx.fillStyle = '#00d68f';
        ctx.beginPath(); ctx.arc(ap.x, ap.yTot, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
      }
    }

    if (Array.isArray(markers)){
      markers.forEach((m) => {
        const mi = rows.findIndex((r) => r.age === m.age);
        if (mi > 0 && mi < rows.length - 1){
          drawMilestoneMarker(ctx, padL + (mi + 0.5) * stepW, padT, ch, m.label, m.color);
        }
      });
    }

    rows.forEach((r, i) => {
      if (r.age % 10 === 0 || (rows.length < 45 && r.age % 5 === 0)){
        ctx.fillStyle = i === this.activeIdx ? '#ffffff' : '#8e8e93';
        ctx.textAlign = 'center';
        ctx.fillText(String(r.age), padL + (i + 0.5) * stepW, H - 7);
      }
    });

    if (rows[this.activeIdx]){
      const cx = padL + (this.activeIdx + 0.5) * stepW;
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + ch); ctx.stroke();
      ctx.setLineDash([]);
    }

    attachScrubber(canvas, padL, padR, () => this.rows.length, (newIdx) => {
      if (newIdx !== this.activeIdx && this.rows[newIdx]){
        this.onSelect(this.rows[newIdx].age);
      }
    });
  }
};

// 3. MULTI-LINE COMPARISON CHART (starts at currentAge)
const CompareChart = {
  ages: [],
  activeIdx: -1,
  onSelect: null,
  render(canvas, resA, resB, resC, metric, activeAge, onSelect){
    this.onSelect = onSelect;
    const minA = resA.rows.length ? resA.rows[0].age : 40;
    const ages = resA.rows.filter((r) => r.age >= minA).map((r) => r.age);
    this.ages = ages;
    let idx = ages.indexOf(activeAge);
    if (idx < 0) idx = Math.max(0, ages.indexOf(67));
    this.activeIdx = idx;

    const getSeries = (res) => {
      let cum = 0;
      return ages.map((a) => {
        const r = res.at(a);
        if (metric === 'wealth') return r.totalWealth;
        if (metric === 'cum'){
          if (a >= res.serviceEnd) cum += r.netAfterPkv * 12;
          return cum;
        }
        return r.inActive ? (r.actIn + (r.actDivUsed || 0) + (r.actSellUsed || 0)) : r.netAfterPkv;
      });
    };
    const sA = getSeries(resA), sB = getSeries(resB), sC = getSeries(resC);
    const maxVal = Math.max(1000, ...sA, ...sB, ...sC) * 1.1;

    const { ctx, W, H } = setupCanvas(canvas, 240);
    const padL = 54, padR = 14, padT = 16, padB = 26;
    const cw = W - padL - padR, ch = H - padT - padB;

    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.fillStyle = '#8e8e93';
    ctx.font = '11px -apple-system,sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++){
      const v = (maxVal / 4) * i;
      const y = padT + ch - (v / maxVal) * ch;
      ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
      const lbl = v >= 1000000 ? (v / 1000000).toFixed(1).replace('.', ',') + 'M€'
        : v >= 10000 ? Math.round(v / 1000) + 'k€'
        : Math.round(v) + '€';
      ctx.fillText(lbl, padL - 6, y + 4);
    }

    const stepW = cw / Math.max(1, ages.length);
    const drawLine = (arr, col) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = padL + (i + 0.5) * stepW;
        const y = padT + ch - (Math.max(0, v) / maxVal) * ch;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
      const av = arr[this.activeIdx];
      if (av !== undefined){
        const x = padL + (this.activeIdx + 0.5) * stepW;
        const y = padT + ch - (Math.max(0, av) / maxVal) * ch;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y, 4.5, 0, Math.PI * 2); ctx.fill();
      }
    };
    drawLine(sC, '#5e9eff');
    drawLine(sB, '#ffb800');
    drawLine(sA, '#00d68f');

    ages.forEach((a, i) => {
      if (a % 5 === 0){
        ctx.fillStyle = i === this.activeIdx ? '#fff' : '#8e8e93';
        ctx.textAlign = 'center';
        ctx.fillText(String(a), padL + (i + 0.5) * stepW, H - 7);
      }
    });

    const cx = padL + (this.activeIdx + 0.5) * stepW;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + ch); ctx.stroke();
    ctx.setLineDash([]);

    attachScrubber(canvas, padL, padR, () => this.ages.length, (newIdx) => {
      if (newIdx !== this.activeIdx && this.ages[newIdx] !== undefined){
        this.onSelect(this.ages[newIdx]);
      }
    });

    return { age: ages[this.activeIdx], a: sA[this.activeIdx], b: sB[this.activeIdx], c: sC[this.activeIdx] };
  }
};

// 4. DONUT CHART
function drawDonutChart(canvas, items, centerTitle, centerSub){
  const { ctx, W, H } = setupCanvas(canvas, 200);
  const cx = W / 2, cy = H / 2, rOut = Math.min(W, H) * 0.44, rIn = rOut * 0.66;
  const total = items.reduce((a, x) => a + Math.max(0, x.val), 0);

  if (total <= 0){
    ctx.strokeStyle = '#222';
    ctx.lineWidth = rOut - rIn;
    ctx.beginPath(); ctx.arc(cx, cy, (rOut + rIn) / 2, 0, Math.PI * 2); ctx.stroke();
  } else {
    let ang = -Math.PI / 2;
    items.forEach((it) => {
      if (it.val <= 0) return;
      const sweep = (it.val / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(cx, cy, rOut, ang, ang + sweep);
      ctx.arc(cx, cy, rIn, ang + sweep, ang, true);
      ctx.closePath();
      ctx.fillStyle = it.col;
      ctx.fill();
      ang += sweep;
    });
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px -apple-system,sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(centerTitle, cx, cy + 2);
  ctx.fillStyle = '#8e8e93';
  ctx.font = '11px -apple-system,sans-serif';
  ctx.fillText(centerSub, cx, cy + 20);
}

// 5. DECOMPOSITION CHART
function drawDecompChart(canvas, parts){
  const { ctx, W, H } = setupCanvas(canvas, 210);
  const padL = 126, padR = 72, padT = 10, padB = 10;
  const cw = Math.max(40, W - padL - padR);
  const maxVal = Math.max(1000, ...parts.map((p) => Math.abs(p.val)));
  const rowH = (H - padT - padB) / parts.length;

  parts.forEach((p, i) => {
    const y = padT + i * rowH + rowH * 0.2;
    const h = Math.max(14, rowH * 0.56);
    const w = Math.max(2, (Math.abs(p.val) / maxVal) * cw);

    ctx.fillStyle = '#8e8e93';
    ctx.font = '12px -apple-system,sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(p.label, padL - 10, y + h / 2 + 4);

    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(padL, y, cw, h);

    ctx.fillStyle = p.col;
    ctx.fillRect(padL, y, w, h);

    ctx.fillStyle = '#ffffff';
    ctx.font = '600 12px -apple-system,sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(Math.round(p.val).toLocaleString('de-DE') + ' €', padL + w + 8, y + h / 2 + 4);
  });
}
