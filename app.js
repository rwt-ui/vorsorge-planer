const STORAGE_KEY = 'vorsorge_planer_state_v1';
const PRESETS_KEY = 'vorsorge_planer_presets_v1';

const DEFAULTS = {
  path: 'A',
  realView: true,
  goalGrowsWithInflation: true,
  goalMonthly: 5000,
  inflation: 2.0,
  currentAge: 40.0,
  baseServiceYears: 15.0,
  bwYears: 8.0,
  anwYears: 3.0,
  beamterPastYears: 4.0,
  p1End: 50, p1Pct: 100, p1Save: 1200,
  p2End: 60, p2Pct: 75,  p2Save: 600,
  p3Pct: 50, p3Save: 300,
  retireAgeA: 67,
  exitAge: 60,
  benefitStartBC: 63,
  salaryPreset: 'a10_end',
  spouseShare: 1,
  pensionDyn: 1.5,
  missionBonus: 0,
  childSup: 0,
  sazBonus20: 1,
  grvScenario: 'mid',
  voluntary65: 0,
  depotValue: 50000,
  depotPaidIn: 40000,
  depotTotalRet: 7.5,
  divGrossYield: 3.78,
  divStartAge: 60,
  taxAllowance: 2000,
  depotDrawEnabled: 1,
  depotTargetEnd: 200000,
  depotTargetReal: 1,
  depotDrawStart: 65,
  depotDrawEnd: 95,
  avdA: 150,
  avdB: 150,
  riesterTransfer: 20000,
  avdAccRet: 6.0,
  child1Yrs: 4,
  child2Yrs: 6,
  avdStart: 65,
  avdEnd: 85,
  avdPayRet: 3.0,
  avdLump: 0,
  bGrvNow: '',
  bGrvPerYr: 1.25,
  rentenwert: 42.52,
  grvDyn: 1.5,
  bVblNow: '',
  bVblPerYr: 7.0,
  bRetireAge: 67,
  bRedAge: 55,
  bPctBefore: 100,
  bPctAfter: 75,
  vblPostDyn: 1.0,
  pkvBeihilfe: 350,
  pkvFull: 900,
  pkvDyn: 3.0,
  taxPens: 18,
  taxGrv: 18,
  taxAvd: 20
};

const SALARY_BASES = {
  a10_end: 5241.16,
  a10_s8: 4760.03,
  a10_s9: 4883.46,
  a11_end: 5790.00
};
const SPOUSE_FULL = 279.58;

function round2(n){ return Math.round((n + Number.EPSILON) * 100) / 100; }
function fmtEur(n){ return Math.round(n).toLocaleString('de-DE') + ' €'; }
function fmtPct(n){ return n.toFixed(2).replace('.', ',') + ' %'; }

function workPctAt(s, age){
  if (age < s.p1End) return s.p1Pct / 100;
  if (age < s.p2End) return s.p2Pct / 100;
  return s.p3Pct / 100;
}
function saveRateAt(s, age){
  if (age < s.p1End) return Number(s.p1Save) || 0;
  if (age < s.p2End) return Number(s.p2Save) || 0;
  return Number(s.p3Save) || 0;
}

function avdSubsidy(annualEigen, childCount){
  const base = Math.min(360, annualEigen) * 0.50 + Math.max(0, Math.min(1800, annualEigen) - 360) * 0.25;
  const kids = annualEigen >= 300 ? childCount * 300 : 0;
  return Math.min(540, base) + kids;
}

function monthlyAnnuity(capital, annualRate, years){
  const months = Math.round(years * 12);
  if (months <= 0 || capital <= 0) return 0;
  if (Math.abs(annualRate) < 1e-9) return capital / months;
  const rm = Math.pow(1 + annualRate, 1 / 12) - 1;
  return capital * rm / (1 - Math.pow(1 + rm, -months));
}

function monthlySellForTarget(k0, kTarget, annualRate, years){
  const months = Math.round(years * 12);
  if (months <= 0 || k0 <= 0) return 0;
  if (Math.abs(annualRate) < 1e-9) return Math.max(0, (k0 - kTarget) / months);
  const rm = Math.pow(1 + annualRate, 1 / 12) - 1;
  const factor = Math.pow(1 + rm, months);
  const fv = k0 * factor;
  if (fv <= kTarget) return 0;
  return (fv - kTarget) * rm / (factor - 1);
}

function netDividendYear(grossDiv, allowance){
  const taxable = Math.max(0, grossDiv - allowance);
  return grossDiv - taxable * 0.26375;
}

function netDivAndSellYear(grossDiv, sellGrossYr, depotVal, costBasis, allowance){
  const divTaxable = Math.max(0, grossDiv - allowance);
  const remAllow = Math.max(0, allowance - grossDiv);
  const divNet = grossDiv - divTaxable * 0.26375;
  const gainRatio = depotVal > 0 ? Math.max(0, (depotVal - costBasis) / depotVal) : 0;
  const sellGain = sellGrossYr * gainRatio;
  const sellTaxable = Math.max(0, sellGain - remAllow);
  const sellNet = sellGrossYr - sellTaxable * 0.26375;
  return { divNet, sellNet, gainRatio };
}

function simulatePath(s, pathId){
  const curAge = Number(s.currentAge);
  const inf = s.inflation / 100;
  const pDyn = s.pensionDyn / 100;
  const gDyn = s.grvDyn / 100;
  const pkvD = s.pkvDyn / 100;
  const serviceEnd = (pathId === 'A') ? Number(s.retireAgeA) : Number(s.exitAge);
  const benefitStartA = (pathId === 'A') ? Number(s.retireAgeA) : Math.max(serviceEnd, Number(s.benefitStartBC));

  // 1. Weighted service years for Person A
  let weightedYears = Number(s.baseServiceYears) + (Number(s.missionBonus) ? 0.50137 : 0);
  const steps = Math.max(0, Math.round((serviceEnd - curAge) * 12));
  for (let i = 0; i < steps; i++){
    const a = curAge + (i + 0.5) / 12;
    weightedYears += workPctAt(s, a) / 12;
  }
  const yearsRounded = round2(weightedYears);
  const rawRate = Math.min(71.75, round2(yearsRounded * 1.79375));

  const baseNoSpouse = SALARY_BASES[s.salaryPreset] || 5241.16;
  const spouseAmt = (pathId === 'A') ? SPOUSE_FULL * Number(s.spouseShare) : 0;
  const pensionBasisToday = baseNoSpouse + spouseAmt;

  const earlyMonthsA = Math.max(0, (67 - benefitStartA) * 12);
  const penaltyA = (pathId === 'C' && Number(s.voluntary65) === 1 && benefitStartA >= 65)
    ? 0 : Math.min(0.144, earlyMonthsA * 0.003);

  const bwYears = Number(s.bwYears) || 0;
  const sazMult = Number(s.sazBonus20) ? 1.2 : 1.0;
  const epLevels = {
    low:  { bw: 0.75, anw: 0.45, past: 1.05, fut: 1.10 },
    mid:  { bw: 0.90, anw: 0.50, past: 1.20, fut: 1.25 },
    high: { bw: 1.05, anw: 0.55, past: 1.35, fut: 1.40 }
  };
  const lv = epLevels[s.grvScenario] || epLevels.mid;
  let grvEpA = bwYears * lv.bw * sazMult + (Number(s.anwYears) || 0) * lv.anw + (Number(s.beamterPastYears) || 0) * lv.past;
  const epYr = lv.fut;
  for (let i = 0; i < steps; i++){
    const a = curAge + (i + 0.5) / 12;
    grvEpA += (epYr * workPctAt(s, a)) / 12;
  }

  // 2. AVD year-by-year accumulation & monthly annuity drawdown
  const avdStart = Number(s.avdStart);
  const avdEnd = Math.max(avdStart + 1, Number(s.avdEnd));
  const startAgeInt = Math.floor(curAge);
  const avdAccR = s.avdAccRet / 100;
  const avdPayR = s.avdPayRet / 100;
  const avdBalByAge = {};
  let avdBal = Number(s.riesterTransfer) || 0;
  let totalSubsidies = 0;
  avdBalByAge[startAgeInt] = avdBal;
  let avdYearIdx = 0;
  for (let age = startAgeInt + 1; age <= avdStart; age++){
    const prevAge = (age === startAgeInt + 1) ? curAge : (age - 1);
    const dt = Math.max(0, age - prevAge);
    const eigenA = (Number(s.avdA) || 0) * 12 * dt;
    const eigenB = (Number(s.avdB) || 0) * 12 * dt;
    const kids = (avdYearIdx < Number(s.child1Yrs) ? 1 : 0) + (avdYearIdx < Number(s.child2Yrs) ? 1 : 0);
    const subA = avdSubsidy((Number(s.avdA) || 0) * 12, 0) * dt;
    const subB = avdSubsidy((Number(s.avdB) || 0) * 12, kids) * dt;
    totalSubsidies += subA + subB;
    avdBal = avdBal * Math.pow(1 + avdAccR, dt) + eigenA + eigenB + subA + subB;
    avdBalByAge[age] = avdBal;
    avdYearIdx++;
  }
  const avdCap = avdBal;
  const avdLumpAmt = avdCap * (Number(s.avdLump) / 100);
  const avdPlanCap = avdCap - avdLumpAmt;
  const avdMonthlyGross = monthlyAnnuity(avdPlanCap, avdPayR, avdEnd - avdStart);
  let avdDraw = avdPlanCap;
  avdBalByAge[avdStart] = avdPlanCap;
  const rmPay = Math.abs(avdPayR) < 1e-9 ? 0 : (Math.pow(1 + avdPayR, 1 / 12) - 1);
  for (let age = avdStart + 1; age <= 100; age++){
    if (age <= avdEnd){
      for (let m = 0; m < 12; m++){
        avdDraw = Math.max(0, avdDraw * (1 + rmPay) - avdMonthlyGross);
      }
      if (age === avdEnd) avdDraw = 0;
    } else {
      avdDraw = 0;
    }
    avdBalByAge[age] = avdDraw;
  }

  // 3. Person B GRV + VBL accumulation
  const bMissing = (s.bGrvNow === '' || s.bGrvNow === null) && (s.bVblNow === '' || s.bVblNow === null);
  const bRet = Number(s.bRetireAge);
  const bRedAge = Number(s.bRedAge);
  let bGrvEp = Number(s.bGrvNow) || 0;
  let bVblPts = Number(s.bVblNow) || 0;
  if (!bMissing){
    const bSteps = Math.max(0, Math.round((bRet - curAge) * 12));
    for (let i = 0; i < bSteps; i++){
      const a = curAge + (i + 0.5) / 12;
      const q = (a < bRedAge ? Number(s.bPctBefore) : Number(s.bPctAfter)) / 100;
      bGrvEp += ((Number(s.bGrvPerYr) || 0) * q) / 12;
      bVblPts += ((Number(s.bVblPerYr) || 0) * q) / 12;
    }
  }
  const bEarlyPenalty = Math.min(0.144, Math.max(0, (67 - bRet) * 12 * 0.003));

  // 4. Explicit Depot + Cashflow projection (age startAgeInt .. 100) with optional drawdown to target residual
  const startDepot = Number(s.depotValue) || 0;
  let depot = startDepot;
  let costBasis = Number(s.depotPaidIn) || 0;
  let cumNewDeposits = 0;
  let cumReinvestedDiv = 0;
  let cumPriceGain = 0;
  let cumSoldGross = 0;

  const totRet = s.depotTotalRet / 100;
  const divYield = s.divGrossYield / 100;
  const priceRet = totRet - divYield;
  const divStart = Number(s.divStartAge);
  const allowance = Number(s.taxAllowance) || 0;

  const drawEnabled = Number(s.depotDrawEnabled) === 1;
  const drawStart = Number(s.depotDrawStart);
  const drawEnd = Math.max(drawStart + 1, Number(s.depotDrawEnd));
  const targetInput = Math.max(0, Number(s.depotTargetEnd) || 0);
  const targetReal = Number(s.depotTargetReal) === 1;
  const targetNomAtEnd = targetReal
    ? targetInput * Math.pow(1 + inf, Math.max(0, drawEnd - curAge))
    : targetInput;

  const rmPrice = Math.abs(priceRet) < 1e-9 ? 0 : (Math.pow(1 + priceRet, 1 / 12) - 1);
  let depotSellGrossMon = 0;
  let drawInitialized = false;
  let drawStartDepotNom = 0;
  let drawStartSellNetMonNom = 0;

  const rows = [];
  let snapAtDivStart = null;
  let snapAt67 = null;

  function advanceDepotAccum(yearsFrac, ageMid, isWithdrawingDiv, isSaving){
    if (yearsFrac <= 0) return;
    const monthlySave = isSaving ? saveRateAt(s, ageMid) : 0;
    const extDep = monthlySave * 12 * yearsFrac;
    const avgCap = depot + extDep * 0.5;
    const pGain = avgCap * (Math.pow(1 + priceRet, yearsFrac) - 1);
    const grossDiv = avgCap * divYield * yearsFrac;
    const netDiv = netDividendYear(grossDiv, allowance * yearsFrac);

    depot += extDep + pGain;
    costBasis += extDep;
    cumNewDeposits += extDep;
    cumPriceGain += pGain;
    if (!isWithdrawingDiv){
      depot += netDiv;
      costBasis += netDiv;
      cumReinvestedDiv += netDiv;
    }
  }

  for (let age = startAgeInt; age <= 100; age++){
    if (age > startAgeInt){
      const prevAge = (age === startAgeInt + 1) ? curAge : (age - 1);
      const dt = Math.max(0, age - prevAge);
      const mid = prevAge + dt * 0.5;
      const inDrawStep = drawEnabled && prevAge >= drawStart && prevAge < drawEnd;

      if (inDrawStep){
        const months = Math.max(1, Math.round(dt * 12));
        for (let m = 0; m < months; m++){
          const gainM = depot * rmPrice;
          depot += gainM;
          cumPriceGain += gainM;
          const sellM = Math.min(depot, depotSellGrossMon);
          if (depot > 0 && sellM > 0){
            costBasis *= (1 - sellM / depot);
          }
          depot = Math.max(0, depot - sellM);
          cumSoldGross += sellM;
        }
        if (age === drawEnd && depotSellGrossMon > 0){
          depot = Math.max(0, targetNomAtEnd);
        }
      } else {
        const savingInStep = prevAge < serviceEnd && !(drawEnabled && prevAge >= drawStart);
        const withdrawDivInStep = prevAge >= divStart || (drawEnabled && prevAge >= drawStart);
        advanceDepotAccum(dt, mid, withdrawDivInStep, savingInStep);
      }
    }

    // Initialize constant monthly capital drawdown right at drawStart
    if (drawEnabled && !drawInitialized && age >= drawStart){
      drawInitialized = true;
      drawStartDepotNom = depot;
      depotSellGrossMon = monthlySellForTarget(depot, targetNomAtEnd, priceRet, drawEnd - drawStart);
      const initNet = netDivAndSellYear(depot * divYield, depotSellGrossMon * 12, depot, costBasis, allowance);
      drawStartSellNetMonNom = initNet.sellNet / 12;
    }

    const yrsFromNow = Math.max(0, age - curAge);
    const deflator = Math.pow(1 + inf, yrsFromNow);

    const isWithdrawingDiv = age >= divStart || (drawEnabled && age >= drawStart);
    const isDrawingCap = drawEnabled && age >= drawStart && age < drawEnd && depotSellGrossMon > 0;
    const grossDivYr = isWithdrawingDiv ? depot * divYield : 0;
    const sellGrossYr = isDrawingCap ? depotSellGrossMon * 12 : 0;
    const taxRes = netDivAndSellYear(grossDivYr, sellGrossYr, depot, costBasis, allowance);
    const divNetMonNom = isWithdrawingDiv ? taxRes.divNet / 12 : 0;
    const sellNetMonNom = isDrawingCap ? taxRes.sellNet / 12 : 0;

    if (age === divStart){
      snapAtDivStart = {
        age, nom: depot, real: depot / deflator,
        start: startDepot, newDep: cumNewDeposits, reinvDiv: cumReinvestedDiv, priceGain: cumPriceGain,
        divMonNom: divNetMonNom, divMonReal: divNetMonNom / deflator
      };
    }
    if (age === 67){
      snapAt67 = {
        age, nom: depot, real: depot / deflator,
        start: startDepot, newDep: cumNewDeposits, reinvDiv: cumReinvestedDiv, priceGain: cumPriceGain,
        divMonNom: divNetMonNom, divMonReal: divNetMonNom / deflator
      };
    }

    // Person A pension / Altersgeld / GRV (nominal)
    let aGrossNom = 0, aNetNom = 0;
    if (age >= benefitStartA){
      if (pathId === 'A' || pathId === 'B'){
        const baseNow = pensionBasisToday * (rawRate / 100) * (1 - penaltyA) + (Number(s.childSup) || 0);
        aGrossNom = baseNow * Math.pow(1 + pDyn, yrsFromNow);
        aNetNom = aGrossNom * (1 - s.taxPens / 100);
      } else {
        aGrossNom = grvEpA * (1 - penaltyA) * (Number(s.rentenwert) || 42.52) * Math.pow(1 + gDyn, yrsFromNow);
        aNetNom = aGrossNom * (1 - s.taxGrv / 100);
      }
    }

    // Person B GRV + VBL (nominal)
    let bNetNom = 0;
    if (!bMissing && age >= bRet){
      const bGrvGross = bGrvEp * (1 - bEarlyPenalty) * (Number(s.rentenwert) || 42.52) * Math.pow(1 + gDyn, yrsFromNow);
      const bVblGross = bVblPts * 4.0 * (1 - bEarlyPenalty) * Math.pow(1 + (Number(s.vblPostDyn) || 0) / 100, Math.max(0, age - bRet));
      bNetNom = (bGrvGross + bVblGross) * (1 - s.taxGrv / 100);
    }

    // AVD payout (nominal)
    const avdNetNom = (age >= avdStart && age < avdEnd) ? avdMonthlyGross * (1 - s.taxAvd / 100) : 0;

    // PKV + Pflege (nominal) - starts at serviceEnd
    const pkvBaseToday = (pathId === 'A') ? Number(s.pkvBeihilfe) : Number(s.pkvFull);
    let pkvNom = (age >= serviceEnd) ? pkvBaseToday * Math.pow(1 + pkvD, yrsFromNow) : 0;
    let drvSubNom = 0;
    if (pathId === 'C' && age >= benefitStartA){
      drvSubNom = Math.min(pkvNom * 0.5, aGrossNom * 0.0875);
      pkvNom = Math.max(0, pkvNom - drvSubNom);
    }

    const totalBeforePkvNom = aNetNom + bNetNom + divNetMonNom + sellNetMonNom + avdNetNom;
    const afterPkvNom = totalBeforePkvNom - pkvNom;
    const goalNom = s.goalGrowsWithInflation ? Number(s.goalMonthly) * deflator : Number(s.goalMonthly);
    const scale = s.realView ? (1 / deflator) : 1;

    rows.push({
      age,
      aNet: aNetNom * scale,
      bNet: bNetNom * scale,
      divNet: divNetMonNom * scale,
      sellNet: sellNetMonNom * scale,
      avdNet: avdNetNom * scale,
      pkv: pkvNom * scale,
      drvSub: drvSubNom * scale,
      totalBeforePkv: totalBeforePkvNom * scale,
      netAfterPkv: afterPkvNom * scale,
      goal: goalNom * scale,
      gap: (afterPkvNom - goalNom) * scale,
      depot: depot * scale,
      depotNom: depot,
      avdBal: (avdBalByAge[age] || 0) * scale,
      avdBalNom: (avdBalByAge[age] || 0),
      totalWealth: (depot + (avdBalByAge[age] || 0)) * scale
    });
  }

  const at = (a) => rows.find((r) => r.age === a) || rows[rows.length - 1];
  const endDeflator = Math.pow(1 + inf, Math.max(0, drawEnd - curAge));
  const startDeflator = Math.pow(1 + inf, Math.max(0, drawStart - curAge));
  return {
    pathId, serviceEnd, benefitStartA,
    weightedYears, yearsRounded, rawRate, pensionBasisToday,
    penaltyA, grvEpA, avdCap, avdLumpAmt, avdMonthlyGross, totalSubsidies,
    bMissing, snapAtDivStart, snapAt67,
    depotDraw: {
      enabled: drawEnabled,
      start: drawStart,
      end: drawEnd,
      targetNom: targetNomAtEnd,
      targetReal: targetNomAtEnd / endDeflator,
      startDepotNom: drawStartDepotNom,
      sellGrossMonNom: depotSellGrossMon,
      sellNetMonStartNom: drawStartSellNetMonNom,
      sellNetMonStartReal: drawStartSellNetMonNom / startDeflator,
      cumSoldGross
    },
    rows, at
  };
}

let state = loadState();

function loadState(){
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULTS };
    return { ...DEFAULTS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULTS };
  }
}

function saveState(){
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

let lastChartRows = [];
function drawChart(rows){
  const canvas = document.getElementById('mainChart');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(300, rect.width || 600);
  const H = 280;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  const sub = rows.filter((r) => r.age >= 50 && r.age <= 100);
  lastChartRows = sub;
  const padL = 46, padR = 12, padT = 16, padB = 28;
  const cw = W - padL - padR, ch = H - padT - padB;
  const maxVal = Math.max(2000, ...sub.map((r) => Math.max(r.totalBeforePkv, r.goal))) * 1.1;

  ctx.strokeStyle = 'rgba(255,255,255,.08)';
  ctx.fillStyle = '#9cb0c9';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++){
    const v = (maxVal / 4) * i;
    const y = padT + ch - (v / maxVal) * ch;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillText(Math.round(v / 100) * 100 + '€', padL - 5, y + 4);
  }

  const barW = Math.max(2, (cw / sub.length) - 1.2);
  sub.forEach((r, idx) => {
    const x = padL + (idx / sub.length) * cw + 1;
    let yCur = padT + ch;
    [[r.aNet, '#0a9396'], [r.bNet, '#4ea8de'], [r.divNet, '#ee9b00'], [r.sellNet, '#06d6a0'], [r.avdNet, '#9b72cf']].forEach(([val, col]) => {
      if (val <= 0) return;
      const h = (val / maxVal) * ch;
      ctx.fillStyle = col;
      ctx.fillRect(x, yCur - h, barW, h);
      yCur -= h;
    });
    if (r.age % 5 === 0){
      ctx.fillStyle = '#9cb0c9';
      ctx.textAlign = 'center';
      ctx.fillText(String(r.age), x + barW / 2, H - 8);
    }
  });

  // Goal line (after PKV reference: goal + pkv, or pure goal line)
  ctx.strokeStyle = '#ef476f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  sub.forEach((r, idx) => {
    const x = padL + (idx / sub.length) * cw + barW / 2 + 1;
    const y = padT + ch - ((r.goal + r.pkv) / maxVal) * ch;
    if (idx === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function showTipForAge(age){
  const r = lastChartRows.find((x) => x.age === age);
  if (!r) return;
  const gCls = r.gap >= 0 ? 'ok' : 'bad';
  const sellTxt = r.sellNet > 0 ? ` · Entsparen ${fmtEur(r.sellNet)}` : '';
  document.getElementById('chartTip').innerHTML =
    `<strong>Alter ${r.age}:</strong> Person A ${fmtEur(r.aNet)} · Person B ${fmtEur(r.bNet)} · Dividenden ${fmtEur(r.divNet)}${sellTxt} · AVD ${fmtEur(r.avdNet)} · PKV/Pflege −${fmtEur(r.pkv)} → <strong>Rest-Netto ${fmtEur(r.netAfterPkv)}</strong> (Ziel ${fmtEur(r.goal)} · <span class="${gCls}">${r.gap >= 0 ? '+' : ''}${fmtEur(r.gap)}</span>)`;
}

let lastWealthRows = [];
function drawWealthChart(rows){
  const canvas = document.getElementById('wealthChart');
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const W = Math.max(300, rect.width || 600);
  const H = 260;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, W, H);

  lastWealthRows = rows;
  const padL = 56, padR = 12, padT = 16, padB = 28;
  const cw = W - padL - padR, ch = H - padT - padB;
  const maxVal = Math.max(10000, ...rows.map((r) => r.totalWealth)) * 1.08;

  ctx.strokeStyle = 'rgba(255,255,255,.08)';
  ctx.fillStyle = '#9cb0c9';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'right';
  for (let i = 0; i <= 4; i++){
    const v = (maxVal / 4) * i;
    const y = padT + ch - (v / maxVal) * ch;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillText(Math.round(v / 1000) + 'k€', padL - 5, y + 4);
  }

  const barW = Math.max(2, (cw / rows.length) - 1.1);
  rows.forEach((r, idx) => {
    const x = padL + (idx / rows.length) * cw + 1;
    let yCur = padT + ch;
    [[r.depot, '#ee9b00'], [r.avdBal, '#9b72cf']].forEach(([val, col]) => {
      if (val <= 0) return;
      const h = (val / maxVal) * ch;
      ctx.fillStyle = col;
      ctx.fillRect(x, yCur - h, barW, h);
      yCur -= h;
    });
    if (r.age % 5 === 0){
      ctx.fillStyle = '#9cb0c9';
      ctx.textAlign = 'center';
      ctx.fillText(String(r.age), x + barW / 2, H - 8);
    }
  });
}

function wealthPhaseLabel(s, cur, age){
  const drawOn = Number(s.depotDrawEnabled) === 1;
  const drawS = Number(s.depotDrawStart);
  const drawE = Math.max(drawS + 1, Number(s.depotDrawEnd));
  const depDraw = drawOn && age >= drawS && age < drawE;
  const depDone = drawOn && age >= drawE;
  const depDiv = age >= Number(s.divStartAge);
  const avdOut = age >= Number(s.avdStart) && age < Number(s.avdEnd);
  const avdDone = age >= Number(s.avdEnd);

  if (depDone && avdDone) return 'Restdepot (Ziel erreicht)';
  if (depDraw && avdDone) return 'Depot-Entsparen (AVD leer)';
  if (depDraw && avdOut) return 'Entsparen (Depot + AVD)';
  if (depDraw) return 'Depot-Entsparen / AVD Anspar';
  if (!depDiv && !avdOut && !avdDone) return 'Ansparphase';
  if (depDiv && !avdOut && !avdDone) return 'Dividenden / AVD Anspar';
  if (avdDone) return 'Dividenden (AVD leer)';
  return 'Auszahlphase (Div. + AVD)';
}

function showWealthTip(age, cur){
  const r = lastWealthRows.find((x) => x.age === age);
  if (!r) return;
  const ph = wealthPhaseLabel(state, cur, r.age);
  document.getElementById('wealthTip').innerHTML =
    `<strong>Alter ${r.age} (${ph}):</strong> Dividendendepot ${fmtEur(r.depot)} + AVD ${fmtEur(r.avdBal)} = <strong>Gesamtvermögen ${fmtEur(r.totalWealth)}</strong>`;
}

function updateRangeLabels(){
  const map = {
    goalMonthly: (v) => fmtEur(Number(v)),
    inflation: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    retireAgeA: (v) => v + ' J.',
    exitAge: (v) => v + ' J.',
    p1End: (v) => v + ' J.',
    p1Pct: (v) => v + ' %',
    p2End: (v) => v + ' J.',
    p2Pct: (v) => v + ' %',
    p3Pct: (v) => v + ' %',
    bRedAge: (v) => v + ' J.',
    bPctBefore: (v) => v + ' %',
    bPctAfter: (v) => v + ' %',
    pensionDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    depotTotalRet: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    divGrossYield: (v) => Number(v).toFixed(2).replace('.', ',') + ' %',
    divStartAge: (v) => v + ' J.',
    depotDrawStart: (v) => v + ' J.',
    depotDrawEnd: (v) => v + ' J.',
    avdA: (v) => v + ' €',
    avdB: (v) => v + ' €',
    avdAccRet: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    child1Yrs: (v) => v + ' J.',
    child2Yrs: (v) => v + ' J.',
    avdStart: (v) => v + ' J.',
    avdEnd: (v) => v + ' J.',
    avdPayRet: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    avdLump: (v) => v + ' %',
    grvDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    bRetireAge: (v) => v + ' J.',
    pkvDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    taxPens: (v) => v + ' %',
    taxGrv: (v) => v + ' %',
    taxAvd: (v) => v + ' %'
  };
  Object.entries(map).forEach(([k, fn]) => {
    const el = document.getElementById('v_' + k);
    if (el) el.textContent = fn(state[k]);
  });
}

function render(){
  updateRangeLabels();
  const resA = simulatePath(state, 'A');
  const resB = simulatePath(state, 'B');
  const resC = simulatePath(state, 'C');
  const all = { A: resA, B: resB, C: resC };
  const cur = all[state.path] || resA;
  const modeTxt = state.realView ? 'Kaufkraft 2026' : 'Nominal';
  document.getElementById('modeBadge').textContent = modeTxt;
  document.getElementById('priceLabel').textContent = modeTxt;

  let warns = '';
  if (cur.bMissing){
    warns += '<div class="warn">Hinweis: Für Person B sind noch keine GRV-/VBL-Startpunkte eingetragen (Tab „Bausteine → 4. Person B“). Aktuell fließt Person B mit 0 € ein.</div>';
  }
  if (Number(state.depotDrawEnabled) === 1 && cur.depotDraw.sellGrossMonNom <= 0){
    warns += `<div class="warn">Hinweis Depot-Entsparen: Das Depot liegt bei Alter ${cur.depotDraw.start} unter dem eingestellten Ziel-Restbetrag (${fmtEur(Number(state.depotTargetEnd))}). Es erfolgt daher keine zusätzliche Kapitalentnahme (nur Dividenden).</div>`;
  }
  document.getElementById('warnBox').innerHTML = warns;

  const meta = [
    {id:'A', name:'Weg A: Beamter', tag:`Ruhestand ${resA.serviceEnd}`, sub:`${fmtPct(resA.rawRate)} · mit Beihilfe`},
    {id:'B', name:'Weg B: Altersgeld', tag:`Ausstieg ${resB.serviceEnd}`, sub:`${fmtPct(resB.rawRate)} · ab ${resB.benefitStartA} · o. Beihilfe`},
    {id:'C', name:'Weg C: Nachvers.', tag:`Ausstieg ${resC.serviceEnd}`, sub:`ca. ${resC.grvEpA.toFixed(1).replace('.',',')} EP · ab ${resC.benefitStartA}`}
  ];
  document.getElementById('pathCards').innerHTML = meta.map((m) => {
    const r = all[m.id];
    const r67 = r.at(67);
    const rExit = r.at(r.serviceEnd);
    const cls = m.id === state.path ? 'path-card sel' : 'path-card';
    return `<div class="${cls}" data-path="${m.id}">
      <div class="ptitle"><span>${m.name}</span><span class="badge">${m.tag}</span></div>
      <div class="pnum">${fmtEur(r67.netAfterPkv)} <span class="small">/Monat mit 67</span></div>
      <div class="pmeta">${m.sub} · ab ${r.serviceEnd}: ${fmtEur(rExit.netAfterPkv)}</div>
    </div>`;
  }).join('');
  document.querySelectorAll('.path-card').forEach((el) => {
    el.onclick = () => { state.path = el.dataset.path; saveState(); render(); };
  });

  const rExit = cur.at(cur.serviceEnd), r67 = cur.at(67), r86 = cur.at(86);
  const exitLabel = (cur.pathId === 'A') ? `Ruhestand ab ${cur.serviceEnd}` : `Ausstieg mit ${cur.serviceEnd} (Brücke)`;
  document.getElementById('topKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Netto nach PKV mit 67</div><div class="val ${r67.gap >= 0 ? 'ok' : 'bad'}">${fmtEur(r67.netAfterPkv)}</div><div class="det">Ziel ${fmtEur(r67.goal)} (${r67.gap >= 0 ? '+' : ''}${fmtEur(r67.gap)})</div></div>
    <div class="kpi"><div class="lbl">${exitLabel}</div><div class="val ${rExit.gap >= 0 ? 'ok' : 'hi'}">${fmtEur(rExit.netAfterPkv)}</div><div class="det">Depot mit ${cur.serviceEnd}: ${fmtEur(rExit.depot)}</div></div>
    <div class="kpi"><div class="lbl">Nach AVD-Ende (Alter 86)</div><div class="val ${r86.gap >= 0 ? 'ok' : 'bad'}">${fmtEur(r86.netAfterPkv)}</div><div class="det">AVD ab ${state.avdEnd}: 0 € · Depot-Entsparen: ${fmtEur(r86.sellNet)}</div></div>
  `;

  drawChart(cur.rows);
  showTipForAge(67);

  // Wealth overview (Depot + AVD, accumulation & drawdown)
  document.getElementById('wealthModeLbl').textContent = `Weg ${cur.pathId} · ${modeTxt}`;
  const wExit = cur.at(cur.serviceEnd);
  const wAvdS = cur.at(Number(state.avdStart));
  const wDepEnd = cur.at(cur.depotDraw.end);
  document.getElementById('wealthKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Gesamt bei Arbeitsende (${cur.serviceEnd})</div><div class="val hi">${fmtEur(wExit.totalWealth)}</div><div class="det">Depot ${fmtEur(wExit.depot)} · AVD ${fmtEur(wExit.avdBal)}</div></div>
    <div class="kpi"><div class="lbl">Bei AVD-Start (${state.avdStart})</div><div class="val ok">${fmtEur(wAvdS.totalWealth)}</div><div class="det">Depot ${fmtEur(wAvdS.depot)} · AVD ${fmtEur(wAvdS.avdBal)}</div></div>
    <div class="kpi"><div class="lbl">Restdepot mit ${cur.depotDraw.end}</div><div class="val">${fmtEur(wDepEnd.depot)}</div><div class="det">${cur.depotDraw.enabled ? 'Ziel-Restbetrag aktiv' : 'Nur Dividenden-Entnahme'} · AVD ${fmtEur(wDepEnd.avdBal)}</div></div>
  `;
  drawWealthChart(cur.rows);
  showWealthTip(cur.depotDraw.enabled ? cur.depotDraw.end : Number(state.avdStart), cur);

  const wAges = [Math.floor(state.currentAge), 50, 55, cur.serviceEnd, Number(state.divStartAge), cur.depotDraw.start, Number(state.avdStart), 67, 75, Number(state.avdEnd), cur.depotDraw.end, 100]
    .filter((v,i,a)=>a.indexOf(v)===i && v>=Math.floor(state.currentAge) && v<=100)
    .sort((a,b)=>a-b);
  document.getElementById('wealthTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Phase</th><th>Depot</th><th>AVD</th><th>Gesamtvermögen</th></tr></thead><tbody>' +
    wAges.map((a) => {
      const r = cur.at(a);
      return `<tr><td>${a}</td><td style="text-align:left;color:var(--muted)">${wealthPhaseLabel(state, cur, a)}</td><td>${fmtEur(r.depot)}</td><td>${fmtEur(r.avdBal)}</td><td><strong>${fmtEur(r.totalWealth)}</strong></td></tr>`;
    }).join('') + '</tbody>';

  const mAges = [cur.serviceEnd, cur.benefitStartA, 63, 65, 67, 75, Number(state.avdEnd), cur.depotDraw.end]
    .filter((v,i,a)=>a.indexOf(v)===i && v>=Math.floor(state.currentAge) && v<=100)
    .sort((a,b)=>a-b);
  document.getElementById('milestoneTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Person A</th><th>Person B</th><th>Dividenden</th><th>Entsparen</th><th>AVD</th><th>PKV/PV</th><th>Rest-Netto</th><th>vs. Ziel</th></tr></thead><tbody>' +
    mAges.map((a) => {
      const r = cur.at(a);
      const cls = r.gap >= 0 ? 'ok' : 'bad';
      return `<tr><td>${a}</td><td>${fmtEur(r.aNet)}</td><td>${fmtEur(r.bNet)}</td><td>${fmtEur(r.divNet)}</td><td>${fmtEur(r.sellNet)}</td><td>${fmtEur(r.avdNet)}</td><td>−${fmtEur(r.pkv)}</td><td><strong>${fmtEur(r.netAfterPkv)}</strong></td><td class="${cls}">${r.gap >= 0 ? '+' : ''}${fmtEur(r.gap)}</td></tr>`;
    }).join('') + '</tbody>';

  const gNom67 = Number(state.goalMonthly) * Math.pow(1 + state.inflation / 100, Math.max(0, 67 - state.currentAge));
  document.getElementById('goalExplain').textContent = state.goalGrowsWithInflation
    ? `Bei ${state.inflation.toFixed(1).replace('.',',')} % Inflation entsprechen ${fmtEur(state.goalMonthly)} heutiger Kaufkraft mit 67 rund ${fmtEur(gNom67)} nominal.`
    : `Fester Nominalbetrag: ${fmtEur(state.goalMonthly)} mit 67 entsprechen heute nur noch rund ${fmtEur(Number(state.goalMonthly) / Math.pow(1 + state.inflation / 100, Math.max(0, 67 - state.currentAge)))} Kaufkraft.`;

  const bYrs = Math.max(0, resB.benefitStartA - resB.serviceEnd);
  document.getElementById('bridgeLenInfo').innerHTML = bYrs > 0
    ? `Ausstieg mit <strong>${resB.serviceEnd}</strong> → Bezug ab <strong>${resB.benefitStartA}</strong> = <strong>${bYrs} Brückenjahre</strong> ohne Pension/Rente.`
    : `Ausstieg mit <strong>${resB.serviceEnd}</strong> → direkter Bezug ab <strong>${resB.benefitStartA}</strong> (<strong>0 Brückenjahre</strong>).`;

  document.getElementById('phaseSummary').innerHTML =
    `<strong>Gewählter Weg ${state.path} (Dienstende ${cur.serviceEnd}):</strong> ${cur.yearsRounded.toFixed(2).replace('.',',')} gewichtete Dienstjahre → <strong>${fmtPct(cur.rawRate)}</strong> Satz (Kappe 71,75 %).`;

  document.getElementById('pensionDetail').textContent =
    `Basis heute: ${fmtEur(cur.pensionBasisToday)} · Satz: ${fmtPct(cur.rawRate)} · Abschlag: ${(cur.penaltyA*100).toFixed(1).replace('.',',')} % · Weg C: ca. ${cur.grvEpA.toFixed(2).replace('.',',')} EP.`;

  const gainNow = Number(state.depotValue) - Number(state.depotPaidIn);
  const netDivNow = netDividendYear(Number(state.depotValue) * (state.divGrossYield / 100), Number(state.taxAllowance)) / 12;
  document.getElementById('depotDetail').textContent =
    `Heute: Buchgewinn ${fmtEur(gainNow)} · Nettodividende ca. ${fmtEur(netDivNow)}/Monat · Kursrendite ${(state.depotTotalRet - state.divGrossYield).toFixed(2).replace('.',',')} % + Dividendenrendite ${state.divGrossYield.toFixed(2).replace('.',',')} % = ${state.depotTotalRet.toFixed(1).replace('.',',')} % gesamt.`;

  const snap = cur.snapAtDivStart || cur.snapAt67;
  const dd = cur.depotDraw;
  if (snap){
    const drawRows = dd.enabled ? `
      <div><span>Entspar-Phase (Alter ${dd.start} → ${dd.end})</span><span>Ziel: ${fmtEur(dd.targetNom)} nom. / ${fmtEur(dd.targetReal)} real</span></div>
      <div><span>Kapitalentnahme (brutto / netto ab ${dd.start}, nom. / real)</span><span>${fmtEur(dd.sellGrossMonNom)} br. · ${fmtEur(dd.sellNetMonStartNom)} / ${fmtEur(dd.sellNetMonStartReal)} netto/M.</span></div>
    ` : `<div><span>Kapital-Entsparen</span><span>Deaktiviert (nur Dividenden)</span></div>`;
    document.getElementById('depotBreakdown').innerHTML = `
      <div><span>Depot-Aufschlüsselung bis Alter ${snap.age} (nominal, Weg ${cur.pathId})</span><span></span></div>
      <div><span>Startwert heute</span><span>${fmtEur(snap.start)}</span></div>
      <div><span>+ Neue Sparraten-Einzahlungen (Phase 1–3)</span><span>+${fmtEur(snap.newDep)}</span></div>
      <div><span>+ Reinvestierte Netto-Dividenden (nach Steuer)</span><span>+${fmtEur(snap.reinvDiv)}</span></div>
      <div><span>+ Kurszuwachs</span><span>+${fmtEur(snap.priceGain)}</span></div>
      <div><span>= Depot mit ${snap.age} (nominal / Kaufkraft 2026)</span><span>${fmtEur(snap.nom)} / ${fmtEur(snap.real)}</span></div>
      <div><span>Nettodividende ab ${snap.age} (nominal / Kaufkraft 2026)</span><span>${fmtEur(snap.divMonNom)} / ${fmtEur(snap.divMonReal)} /M.</span></div>
      ${drawRows}
    `;
  }

  document.getElementById('avdDetail').textContent =
    `AVD-Endkapital mit ${state.avdStart} (nominal): ca. ${fmtEur(cur.avdCap)} (davon Zulagen ${fmtEur(cur.totalSubsidies)}) · Einmalentnahme ${fmtEur(cur.avdLumpAmt)} · Monatsrate brutto ${fmtEur(cur.avdMonthlyGross)} bis Alter ${state.avdEnd}.`;

  // Dynamic Bridge starting at cur.serviceEnd (or 60 if Weg A retires later)
  const bridgeStart = Math.min(cur.serviceEnd, 60);
  document.getElementById('bridgeTitle').textContent = `Brückenjahre & Verlauf (ab Alter ${bridgeStart}, Dienstende ${cur.serviceEnd})`;
  const pureBridge = cur.rows.filter((r) => r.age >= cur.serviceEnd && r.age < cur.benefitStartA);
  const pkvBridge = pureBridge.reduce((acc, r) => acc + r.pkv * 12, 0);
  const gapBridge = pureBridge.reduce((acc, r) => acc + Math.max(0, -r.gap) * 12, 0);
  document.getElementById('bridgeKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Brücke ${cur.serviceEnd}–${cur.benefitStartA} (${pureBridge.length} J.)</div><div class="val hi">${fmtEur(pkvBridge)}</div><div class="det">PKV/PV-Eigenlast in Brücke</div></div>
    <div class="kpi"><div class="lbl">Ziel-Lücke in Brückenjahren</div><div class="val ${gapBridge > 0 ? 'bad' : 'ok'}">${fmtEur(gapBridge)}</div><div class="det">kumuliert (${modeTxt})</div></div>
    <div class="kpi"><div class="lbl">§106-Zuschuss ab ${cur.benefitStartA}</div><div class="val ok">${fmtEur(cur.at(cur.benefitStartA).drvSub)}</div><div class="det">nur in Weg C</div></div>
  `;
  const bridgeRows = cur.rows.filter((r) => r.age >= bridgeStart && (r.age <= Math.max(70, cur.benefitStartA + 2) || r.age % 5 === 0 || r.age === Number(state.avdEnd) || r.age === cur.depotDraw.end));
  document.getElementById('bridgeTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Gesamt vor PKV</th><th>PKV/PV</th><th>Rest-Netto</th><th>Ziel</th><th>Lücke/Puffer</th><th>Depot</th></tr></thead><tbody>' +
    bridgeRows.map((r) => {
      const cls = r.gap >= 0 ? 'ok' : 'bad';
      return `<tr><td>${r.age}</td><td>${fmtEur(r.totalBeforePkv)}</td><td>−${fmtEur(r.pkv)}</td><td><strong>${fmtEur(r.netAfterPkv)}</strong></td><td>${fmtEur(r.goal)}</td><td class="${cls}">${r.gap >= 0 ? '+' : ''}${fmtEur(r.gap)}</td><td>${fmtEur(r.depot)}</td></tr>`;
    }).join('') + '</tbody>';
}

function syncInputsFromState(){
  document.getElementById('chkReal').checked = !!state.realView;
  document.getElementById('chkGoalReal').checked = !!state.goalGrowsWithInflation;
  Object.keys(DEFAULTS).forEach((k) => {
    const el = document.getElementById(k);
    if (!el) return;
    el.value = (state[k] === null || state[k] === undefined) ? '' : String(state[k]);
  });
}

function bindInputs(){
  document.getElementById('chkReal').addEventListener('change', (e) => {
    state.realView = e.target.checked; saveState(); render();
  });
  document.getElementById('chkGoalReal').addEventListener('change', (e) => {
    state.goalGrowsWithInflation = e.target.checked; saveState(); render();
  });
  Object.keys(DEFAULTS).forEach((k) => {
    const el = document.getElementById(k);
    if (!el) return;
    const ev = (el.tagName === 'SELECT') ? 'change' : 'input';
    el.addEventListener(ev, () => {
      if (k === 'bGrvNow' || k === 'bVblNow'){
        state[k] = el.value === '' ? '' : Number(el.value);
      } else if (typeof DEFAULTS[k] === 'number'){
        state[k] = Number(el.value);
      } else {
        state[k] = el.value;
      }
      if (k === 'p1End' && state.p2End <= state.p1End){
        state.p2End = Math.min(66, state.p1End + 1);
        document.getElementById('p2End').value = state.p2End;
      }
      if (k === 'depotDrawStart' && state.depotDrawEnd <= state.depotDrawStart){
        state.depotDrawEnd = Math.min(100, state.depotDrawStart + 1);
        document.getElementById('depotDrawEnd').value = state.depotDrawEnd;
      }
      saveState();
      render();
    });
  });
}

// Presets & Backup
function loadPresets(){
  try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || '[]'); } catch { return []; }
}
function savePresets(list){
  try { localStorage.setItem(PRESETS_KEY, JSON.stringify(list)); } catch {}
}
function renderPresets(){
  const list = loadPresets();
  const box = document.getElementById('presetList');
  if (!list.length){
    box.innerHTML = '<div class="small">Noch keine gespeicherten Szenarien.</div>';
    return;
  }
  box.innerHTML = list.map((p, idx) => `
    <div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border)">
      <span><strong>${p.name}</strong> <span class="small">(${p.date})</span></span>
      <span class="row">
        <button class="btn sec" data-load="${idx}" style="padding:5px 10px;font-size:12px">Laden</button>
        <button class="btn dan" data-del="${idx}" style="padding:5px 10px;font-size:12px">✕</button>
      </span>
    </div>
  `).join('');
  box.querySelectorAll('[data-load]').forEach((b) => {
    b.onclick = () => {
      const p = loadPresets()[Number(b.dataset.load)];
      if (!p) return;
      state = { ...DEFAULTS, ...p.data };
      saveState(); syncInputsFromState(); render();
    };
  });
  box.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => {
      const arr = loadPresets();
      arr.splice(Number(b.dataset.del), 1);
      savePresets(arr); renderPresets();
    };
  });
}

document.getElementById('savePresetBtn').onclick = () => {
  const inp = document.getElementById('presetName');
  const name = (inp.value || '').trim() || ('Szenario ' + new Date().toLocaleDateString('de-DE'));
  const arr = loadPresets();
  arr.unshift({ name, date: new Date().toLocaleDateString('de-DE'), data: { ...state } });
  savePresets(arr.slice(0, 20));
  inp.value = '';
  renderPresets();
};

document.getElementById('exportBtn').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'vorsorge-planer-backup.json';
  a.click();
  URL.revokeObjectURL(a.href);
};

document.getElementById('importFile').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      state = { ...DEFAULTS, ...JSON.parse(r.result) };
      saveState(); syncInputsFromState(); render();
      alert('Profil erfolgreich importiert.');
    } catch {
      alert('Ungültige JSON-Datei.');
    }
  };
  r.readAsText(file);
};

document.getElementById('applyQuickBtn').onclick = () => {
  try {
    const patch = JSON.parse(document.getElementById('quickJson').value);
    state = { ...state, ...patch };
    saveState(); syncInputsFromState(); render();
    alert('Werte übernommen.');
  } catch {
    alert('Ungültiges JSON-Format.');
  }
};

document.getElementById('resetBtn').onclick = () => {
  if (!confirm('Alle Einstellungen auf Standardwerte zurücksetzen?')) return;
  state = { ...DEFAULTS };
  saveState(); syncInputsFromState(); render();
};

// Tabs
document.querySelectorAll('nav button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('nav button').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    if (btn.dataset.tab === 'overview') render();
  });
});

document.getElementById('wealthChart').addEventListener('click', (e) => {
  if (!lastWealthRows.length) return;
  const rect = e.target.getBoundingClientRect();
  const padL = 56, padR = 12;
  const x = e.clientX - rect.left - padL;
  const cw = rect.width - padL - padR;
  const idx = Math.max(0, Math.min(lastWealthRows.length - 1, Math.floor((x / cw) * lastWealthRows.length)));
  showWealthTip(lastWealthRows[idx].age, simulatePath(state, state.path));
});

document.getElementById('mainChart').addEventListener('click', (e) => {
  if (!lastChartRows.length) return;
  const rect = e.target.getBoundingClientRect();
  const padL = 46, padR = 12;
  const x = e.clientX - rect.left - padL;
  const cw = rect.width - padL - padR;
  const idx = Math.max(0, Math.min(lastChartRows.length - 1, Math.floor((x / cw) * lastChartRows.length)));
  showTipForAge(lastChartRows[idx].age);
});

window.addEventListener('resize', () => render());

// PWA Install & Service Worker
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredPrompt = e;
  document.getElementById('installBtn').style.display = 'inline-block';
});
document.getElementById('installBtn').onclick = async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  document.getElementById('installBtn').style.display = 'none';
};
if ('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

syncInputsFromState();
bindInputs();
renderPresets();
render();
