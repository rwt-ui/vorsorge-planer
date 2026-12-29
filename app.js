const STORAGE_KEY = 'vorsorge_planer_state_v1';
const PRESETS_KEY = 'vorsorge_planer_presets_v1';

const DEFAULTS = {
  path: 'A',
  realView: true,
  withdrawMode: 'need',
  goalGrowsWithInflation: 1,
  goalMonthly: 5000,
  inflation: 2.0,
  currentAge: 40.0,
  baseServiceYears: 15.0,
  bwYears: 8.0,
  anwYears: 3.0,
  beamterPastYears: 4.0,
  saveMode: 'auto',
  autoSaveShare: 100,
  aNet100Kids: 3900,
  aNet100NoKids: 3600,
  aNet75Kids: 3050,
  aNet75NoKids: 2850,
  aNet50Kids: 2150,
  aNet50NoKids: 2050,
  aIncDyn: 1.5,
  bNetFull: 2800,
  bIncDyn: 1.5,
  kindergeldAmt: 259,
  pkvActive: 200,
  livingMonthly: 3200,
  fixedExpenses: [],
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

const ui = {
  incRange: 'retire',
  incAge: 67,
  wealthStyle: 'area',
  wealthAge: 65,
  cmpMetric: 'net',
  cmpAge: 67,
  donutAge: 67
};

function round2(n){ return Math.round((n + Number.EPSILON) * 100) / 100; }
function fmtEur(n){ return Math.round(n).toLocaleString('de-DE') + ' €'; }
function fmtCompact(n){
  const a = Math.abs(n);
  if (a >= 1000000) return (n / 1000000).toFixed(2).replace('.', ',') + ' Mio. €';
  if (a >= 100000) return Math.round(n / 1000) + 'k €';
  return fmtEur(n);
}
function fmtPct(n){ return n.toFixed(1).replace('.', ',') + ' %'; }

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
function interpAnchor(q, v50, v75, v100){
  if (q <= 0) return 0;
  if (q <= 0.5) return v50 * (q / 0.5);
  if (q <= 0.75) return v50 + (v75 - v50) * ((q - 0.5) / 0.25);
  return v75 + (v100 - v75) * Math.min(1, (q - 0.75) / 0.25);
}
function activeCashflowAt(s, age, serviceEnd){
  const curAge = Number(s.currentAge);
  const yrs = Math.max(0, age - curAge);
  const inf = s.inflation / 100;
  const deflator = Math.pow(1 + inf, yrs);
  const kids = (yrs < Number(s.child1Yrs) ? 1 : 0) + (yrs < Number(s.child2Yrs) ? 1 : 0);

  let aActNet = 0;
  if (age < serviceEnd){
    const qA = workPctAt(s, age);
    const n2 = interpAnchor(qA, Number(s.aNet50Kids) || 0, Number(s.aNet75Kids) || 0, Number(s.aNet100Kids) || 0);
    const n0 = interpAnchor(qA, Number(s.aNet50NoKids) || 0, Number(s.aNet75NoKids) || 0, Number(s.aNet100NoKids) || 0);
    const baseNet = n0 + (n2 - n0) * (kids / 2);
    aActNet = baseNet * Math.pow(1 + (Number(s.aIncDyn) || 0) / 100, yrs);
  }

  let bActNet = 0;
  if (age < Number(s.bRetireAge)){
    const qB = (age < Number(s.bRedAge) ? Number(s.bPctBefore) : Number(s.bPctAfter)) / 100;
    const effQB = qB <= 0 ? 0 : Math.pow(qB, 0.88);
    bActNet = (Number(s.bNetFull) || 0) * effQB * Math.pow(1 + (Number(s.bIncDyn) || 0) / 100, yrs);
  }

  const kgNet = kids * (Number(s.kindergeldAmt) || 0);
  const living = (Number(s.livingMonthly) || 0) * deflator;
  const pkvAct = (age < serviceEnd) ? (Number(s.pkvActive) || 0) * Math.pow(1 + s.pkvDyn / 100, yrs) : 0;
  const rates = (Array.isArray(s.fixedExpenses) ? s.fixedExpenses : [])
    .reduce((sum, r) => sum + ((age < Number(r.endAge)) ? (Number(r.amount) || 0) : 0), 0);
  const avdSave = (age < Number(s.avdStart)) ? ((Number(s.avdA) || 0) + (Number(s.avdB) || 0)) : 0;

  const totalIn = aActNet + bActNet + kgNet;
  const totalOut = living + pkvAct + rates + avdSave;
  const freeCash = totalIn - totalOut;
  const depotSave = (age < serviceEnd)
    ? (s.saveMode === 'auto'
        ? Math.max(0, freeCash * ((Number(s.autoSaveShare) || 100) / 100))
        : saveRateAt(s, age))
    : 0;
  const budgetGap = freeCash - depotSave;
  const saveRatePct = totalIn > 0 ? ((depotSave + avdSave) / totalIn) * 100 : 0;
  return { kids, aActNet, bActNet, kgNet, totalIn, living, pkvAct, rates, avdSave, totalOut, freeCash, depotSave, budgetGap, saveRatePct };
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
  const divTax = divTaxable * 0.26375;
  const divNet = grossDiv - divTax;
  const gainRatio = depotVal > 0 ? Math.max(0, (depotVal - costBasis) / depotVal) : 0;
  const sellGain = sellGrossYr * gainRatio;
  const sellTaxable = Math.max(0, sellGain - remAllow);
  const sellTax = sellTaxable * 0.26375;
  const sellNet = sellGrossYr - sellTax;
  return { divNet, sellNet, divTax, sellTax, gainRatio };
}
function grossSellForNet(netTarget, depotVal, costBasis, remAllow){
  if (netTarget <= 0 || depotVal <= 0) return { gross: 0, net: 0, tax: 0 };
  const t = 0.26375;
  const g = Math.max(0, (depotVal - costBasis) / depotVal);
  let gross = (netTarget * g <= remAllow) ? netTarget : (netTarget - remAllow * t) / (1 - g * t);
  gross = Math.min(depotVal, Math.max(0, gross));
  const gain = gross * g;
  const tax = Math.max(0, gain - remAllow) * t;
  return { gross, net: gross - tax, tax };
}

function simulatePath(s, pathId){
  const curAge = Number(s.currentAge);
  const inf = s.inflation / 100;
  const pDyn = s.pensionDyn / 100;
  const gDyn = s.grvDyn / 100;
  const pkvD = s.pkvDyn / 100;
  const needMode = (s.withdrawMode === 'need');
  const goalInfl = Boolean(Number(s.goalGrowsWithInflation));
  const serviceEnd = (pathId === 'A') ? Number(s.retireAgeA) : Number(s.exitAge);
  const benefitStartA = (pathId === 'A') ? Number(s.retireAgeA) : Math.max(serviceEnd, Number(s.benefitStartBC));

  let weightedYears = Number(s.baseServiceYears) + (Number(s.missionBonus) ? 0.50137 : 0);
  const steps = Math.max(0, Math.round((serviceEnd - curAge) * 12));
  for (let i = 0; i < steps; i++) weightedYears += workPctAt(s, curAge + (i + 0.5) / 12) / 12;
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
  for (let i = 0; i < steps; i++) grvEpA += (lv.fut * workPctAt(s, curAge + (i + 0.5) / 12)) / 12;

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
      for (let m = 0; m < 12; m++) avdDraw = Math.max(0, avdDraw * (1 + rmPay) - avdMonthlyGross);
      if (age === avdEnd) avdDraw = 0;
    } else avdDraw = 0;
    avdBalByAge[age] = avdDraw;
  }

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

  function fixedFlowsAt(age){
    const yrsFromNow = Math.max(0, age - curAge);
    const deflator = Math.pow(1 + inf, yrsFromNow);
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
    let bGrossNom = 0, bNetNom = 0;
    if (!bMissing && age >= bRet){
      const bGrvGross = bGrvEp * (1 - bEarlyPenalty) * (Number(s.rentenwert) || 42.52) * Math.pow(1 + gDyn, yrsFromNow);
      const bVblGross = bVblPts * 4.0 * (1 - bEarlyPenalty) * Math.pow(1 + (Number(s.vblPostDyn) || 0) / 100, Math.max(0, age - bRet));
      bGrossNom = bGrvGross + bVblGross;
      bNetNom = bGrossNom * (1 - s.taxGrv / 100);
    }
    const avdGrossNom = (age >= avdStart && age < avdEnd) ? avdMonthlyGross : 0;
    const avdNetNom = avdGrossNom * (1 - s.taxAvd / 100);

    const pkvBaseToday = (pathId === 'A') ? Number(s.pkvBeihilfe) : Number(s.pkvFull);
    let pkvNom = (age >= serviceEnd) ? pkvBaseToday * Math.pow(1 + pkvD, yrsFromNow) : 0;
    let drvSubNom = 0;
    if (pathId === 'C' && age >= benefitStartA){
      drvSubNom = Math.min(pkvNom * 0.5, aGrossNom * 0.0875);
      pkvNom = Math.max(0, pkvNom - drvSubNom);
    }
    const goalNom = goalInfl ? Number(s.goalMonthly) * deflator : Number(s.goalMonthly);
    return { yrsFromNow, deflator, aGrossNom, aNetNom, bGrossNom, bNetNom, avdGrossNom, avdNetNom, pkvNom, drvSubNom, goalNom };
  }

  const startDepot = Number(s.depotValue) || 0;
  let depot = startDepot;
  let costBasis = Number(s.depotPaidIn) || 0;
  let cumNewDeposits = 0, cumReinvestedDiv = 0, cumPriceGain = 0, cumSoldGross = 0, cumSurplusSaved = 0;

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
  let depotSellGrossMon = 0, drawInitialized = false, drawStartDepotNom = 0, drawStartSellNetMonNom = 0;
  const rows = [];
  let snapAtDivStart = null, snapAt67 = null, snapAtDrawStart = null;
  let accumDeficitYears = 0;

  function advanceDepotAccum(yearsFrac, ageMid, isWithdrawingDiv, isSaving){
    if (yearsFrac <= 0) return;
    const cf = activeCashflowAt(s, ageMid, serviceEnd);
    const monthlySave = isSaving ? cf.depotSave : 0;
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

  function evalNeedYear(ageForFlows, depotVal, cbVal, dt){
    const fl = fixedFlowsAt(ageForFlows);
    const needYr = (fl.goalNom + fl.pkvNom) * 12 * dt;
    const fixedYr = (fl.aNetNom + fl.bNetNom + fl.avdNetNom) * 12 * dt;
    const grossDivYr = depotVal * divYield * dt;
    const allowDt = allowance * dt;
    const divTaxYr = Math.max(0, grossDivYr - allowDt) * 0.26375;
    const divNetAvailYr = grossDivYr - divTaxYr;
    const remAllow = Math.max(0, allowDt - grossDivYr);

    let surplusFixedYr = 0, divUsedYr = 0, divReinvYr = 0, sellGrossYr = 0, sellNetYr = 0, sellTaxYr = 0;
    if (fixedYr >= needYr){
      surplusFixedYr = fixedYr - needYr;
      divReinvYr = divNetAvailYr;
    } else {
      const remNeed = needYr - fixedYr;
      divUsedYr = Math.min(divNetAvailYr, remNeed);
      divReinvYr = divNetAvailYr - divUsedYr;
      const remNeed2 = remNeed - divUsedYr;
      if (remNeed2 > 0 && drawEnabled){
        const res = grossSellForNet(remNeed2, depotVal, cbVal, remAllow);
        sellGrossYr = res.gross;
        sellNetYr = res.net;
        sellTaxYr = res.tax;
      }
    }
    return { fl, surplusFixedYr, divUsedYr, divReinvYr, sellGrossYr, sellNetYr, divTaxYr, sellTaxYr };
  }

  for (let age = startAgeInt; age <= 100; age++){
    if (age > startAgeInt){
      const prevAge = (age === startAgeInt + 1) ? curAge : (age - 1);
      const dt = Math.max(0, age - prevAge);
      const mid = prevAge + dt * 0.5;

      if (needMode){
        if (prevAge < serviceEnd){
          advanceDepotAccum(dt, mid, false, true);
        } else {
          const pGain = depot * (Math.pow(1 + priceRet, dt) - 1);
          depot += pGain;
          cumPriceGain += pGain;

          const wf = evalNeedYear(prevAge, depot, costBasis, dt);
          if (wf.sellGrossYr > 0 && depot > 0){
            costBasis *= (1 - Math.min(1, wf.sellGrossYr / depot));
            depot = Math.max(0, depot - wf.sellGrossYr);
            cumSoldGross += wf.sellGrossYr;
          }
          if (wf.divReinvYr > 0){
            depot += wf.divReinvYr;
            costBasis += wf.divReinvYr;
            cumReinvestedDiv += wf.divReinvYr;
          }
          if (wf.surplusFixedYr > 0){
            depot += wf.surplusFixedYr;
            costBasis += wf.surplusFixedYr;
            cumSurplusSaved += wf.surplusFixedYr;
          }
        }
      } else {
        const inDrawStep = drawEnabled && prevAge >= drawStart && prevAge < drawEnd;
        if (inDrawStep){
          const months = Math.max(1, Math.round(dt * 12));
          for (let m = 0; m < months; m++){
            const gainM = depot * rmPrice;
            depot += gainM;
            cumPriceGain += gainM;
            const sellM = Math.min(depot, depotSellGrossMon);
            if (depot > 0 && sellM > 0) costBasis *= (1 - sellM / depot);
            depot = Math.max(0, depot - sellM);
            cumSoldGross += sellM;
          }
          if (age === drawEnd && depotSellGrossMon > 0) depot = Math.max(0, targetNomAtEnd);
        } else {
          const savingInStep = prevAge < serviceEnd && !(drawEnabled && prevAge >= drawStart);
          const withdrawDivInStep = prevAge >= divStart || (drawEnabled && prevAge >= drawStart);
          advanceDepotAccum(dt, mid, withdrawDivInStep, savingInStep);
        }
      }
    }

    if (!needMode && drawEnabled && !drawInitialized && age >= drawStart){
      drawInitialized = true;
      drawStartDepotNom = depot;
      depotSellGrossMon = monthlySellForTarget(depot, targetNomAtEnd, priceRet, drawEnd - drawStart);
      const initNet = netDivAndSellYear(depot * divYield, depotSellGrossMon * 12, depot, costBasis, allowance);
      drawStartSellNetMonNom = initNet.sellNet / 12;
      snapAtDrawStart = { age, start: startDepot, newDep: cumNewDeposits, reinvDiv: cumReinvestedDiv, priceGain: cumPriceGain, nom: depot };
    }
    if (needMode && !snapAtDrawStart && age >= serviceEnd){
      drawStartDepotNom = depot;
      snapAtDrawStart = { age, start: startDepot, newDep: cumNewDeposits, reinvDiv: cumReinvestedDiv, priceGain: cumPriceGain, nom: depot };
    }

    const fl = fixedFlowsAt(age);
    const cf = activeCashflowAt(s, age, serviceEnd);
    if (age < serviceEnd && cf.budgetGap < -1) accumDeficitYears++;

    let divNetMonNom = 0, sellNetMonNom = 0, savedSurplusMonNom = 0, divTaxYr = 0, sellTaxYr = 0;
    if (needMode){
      if (age >= serviceEnd){
        const wf = evalNeedYear(age, depot, costBasis, 1);
        divNetMonNom = wf.divUsedYr / 12;
        sellNetMonNom = wf.sellNetYr / 12;
        savedSurplusMonNom = (wf.surplusFixedYr + wf.divReinvYr) / 12;
        divTaxYr = wf.divTaxYr;
        sellTaxYr = wf.sellTaxYr;
      }
    } else {
      const isWithdrawingDiv = age >= divStart || (drawEnabled && age >= drawStart);
      const isDrawingCap = drawEnabled && age >= drawStart && age < drawEnd && depotSellGrossMon > 0;
      const grossDivYr = isWithdrawingDiv ? depot * divYield : 0;
      const sellGrossYr = isDrawingCap ? depotSellGrossMon * 12 : 0;
      const taxRes = netDivAndSellYear(grossDivYr, sellGrossYr, depot, costBasis, allowance);
      divNetMonNom = isWithdrawingDiv ? taxRes.divNet / 12 : 0;
      sellNetMonNom = isDrawingCap ? taxRes.sellNet / 12 : 0;
      divTaxYr = taxRes.divTax;
      sellTaxYr = taxRes.sellTax;
    }

    if (age === divStart){
      snapAtDivStart = {
        age, nom: depot, real: depot / fl.deflator,
        start: startDepot, newDep: cumNewDeposits, reinvDiv: cumReinvestedDiv, priceGain: cumPriceGain,
        divMonNom: divNetMonNom, divMonReal: divNetMonNom / fl.deflator
      };
    }
    if (age === 67){
      snapAt67 = {
        age, nom: depot, real: depot / fl.deflator,
        start: startDepot, newDep: cumNewDeposits, reinvDiv: cumReinvestedDiv, priceGain: cumPriceGain,
        divMonNom: divNetMonNom, divMonReal: divNetMonNom / fl.deflator
      };
    }

    const totalTaxMonNom = (fl.aGrossNom - fl.aNetNom) + (fl.bGrossNom - fl.bNetNom) + (fl.avdGrossNom - fl.avdNetNom) + (divTaxYr + sellTaxYr) / 12;
    const totalBeforePkvNom = fl.aNetNom + fl.bNetNom + divNetMonNom + sellNetMonNom + fl.avdNetNom;
    const surplusFixedMonNom = needMode && age >= serviceEnd ? Math.max(0, totalBeforePkvNom - (fl.goalNom + fl.pkvNom)) : 0;
    const afterPkvNom = totalBeforePkvNom - fl.pkvNom - surplusFixedMonNom;
    const scale = s.realView ? (1 / fl.deflator) : 1;
    const totalWealthNom = depot + (avdBalByAge[age] || 0);

    rows.push({
      age,
      deflator: fl.deflator,
      inActive: age < serviceEnd,
      kids: cf.kids,
      aActNet: cf.aActNet * scale,
      bActNet: cf.bActNet * scale,
      kgNet: cf.kgNet * scale,
      actIn: cf.totalIn * scale,
      actInNom: cf.totalIn,
      actInReal: cf.totalIn / fl.deflator,
      living: cf.living * scale,
      pkvAct: cf.pkvAct * scale,
      rates: cf.rates * scale,
      avdSave: cf.avdSave * scale,
      actOut: cf.totalOut * scale,
      freeCash: cf.freeCash * scale,
      depotSave: cf.depotSave * scale,
      depotSaveNom: cf.depotSave,
      budgetGap: cf.budgetGap * scale,
      saveRatePct: cf.saveRatePct,
      aNet: fl.aNetNom * scale,
      bNet: fl.bNetNom * scale,
      divNet: divNetMonNom * scale,
      sellNet: sellNetMonNom * scale,
      avdNet: fl.avdNetNom * scale,
      pkv: fl.pkvNom * scale,
      drvSub: fl.drvSubNom * scale,
      taxMon: totalTaxMonNom * scale,
      savedSurplus: savedSurplusMonNom * scale,
      surplusFixed: surplusFixedMonNom * scale,
      totalBeforePkv: (totalBeforePkvNom - surplusFixedMonNom) * scale,
      netAfterPkv: afterPkvNom * scale,
      netAfterPkvNom: afterPkvNom,
      netAfterPkvReal: afterPkvNom / fl.deflator,
      goal: fl.goalNom * scale,
      gap: (afterPkvNom - fl.goalNom) * scale,
      depot: depot * scale,
      depotNom: depot,
      avdBal: (avdBalByAge[age] || 0) * scale,
      avdBalNom: (avdBalByAge[age] || 0),
      totalWealth: totalWealthNom * scale,
      totalWealthNom,
      totalWealthReal: totalWealthNom / fl.deflator
    });
  }

  const at = (a) => rows.find((r) => r.age === a) || rows[rows.length - 1];
  const endDeflator = Math.pow(1 + inf, Math.max(0, drawEnd - curAge));
  const startDeflator = Math.pow(1 + inf, Math.max(0, drawStart - curAge));
  return {
    pathId, needMode, serviceEnd, benefitStartA, accumDeficitYears,
    weightedYears, yearsRounded, rawRate, pensionBasisToday,
    penaltyA, grvEpA, avdCap, avdLumpAmt, avdMonthlyGross, totalSubsidies,
    bMissing, snapAtDivStart, snapAt67, snapAtDrawStart, cumSurplusSaved,
    depotDraw: {
      enabled: drawEnabled, start: needMode ? serviceEnd : drawStart, end: drawEnd,
      targetNom: targetNomAtEnd, targetReal: targetNomAtEnd / endDeflator,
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
    if (!raw) return { ...DEFAULTS, fixedExpenses: [] };
    const parsed = JSON.parse(raw);
    if (typeof parsed.goalGrowsWithInflation === 'boolean'){
      parsed.goalGrowsWithInflation = parsed.goalGrowsWithInflation ? 1 : 0;
    }
    if (!Array.isArray(parsed.fixedExpenses)) parsed.fixedExpenses = [];
    return { ...DEFAULTS, ...parsed };
  } catch { return { ...DEFAULTS, fixedExpenses: [] }; }
}
function saveState(){
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

function altValText(nom, real){
  return state.realView
    ? `≈ ${fmtEur(nom)} nom.`
    : `≈ ${fmtEur(real)} real`;
}

function wealthPhaseLabel(s, cur, age){
  if (s.withdrawMode === 'need'){
    if (age < cur.serviceEnd) return 'Ansparphase';
    const r = cur.at(age);
    if (r.sellNet > 1) return 'Bedarf (inkl. Entsparen)';
    if (r.savedSurplus > 1) return 'Bedarf gedeckt (+Sparen)';
    return 'Bedarfs-Entnahme';
  }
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
  if (depDraw) return 'Depot-Entsparen';
  if (!depDiv && !avdOut && !avdDone) return 'Ansparphase';
  if (depDiv && !avdOut && !avdDone) return 'Dividenden / AVD Anspar';
  if (avdDone) return 'Dividenden (AVD leer)';
  return 'Auszahlphase';
}

function updateRangeLabels(){
  const map = {
    autoSaveShare: (v) => v + ' %',
    aIncDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    bIncDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    goalMonthly: (v) => fmtEur(Number(v)),
    inflation: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    retireAgeA: (v) => v + ' J.', exitAge: (v) => v + ' J.',
    p1End: (v) => v + ' J.', p1Pct: (v) => v + ' %',
    p2End: (v) => v + ' J.', p2Pct: (v) => v + ' %', p3Pct: (v) => v + ' %',
    bRedAge: (v) => v + ' J.', bPctBefore: (v) => v + ' %', bPctAfter: (v) => v + ' %',
    pensionDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    depotTotalRet: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    divGrossYield: (v) => Number(v).toFixed(2).replace('.', ',') + ' %',
    divStartAge: (v) => v + ' J.', depotDrawStart: (v) => v + ' J.', depotDrawEnd: (v) => v + ' J.',
    avdA: (v) => v + ' €', avdB: (v) => v + ' €',
    avdAccRet: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    child1Yrs: (v) => v + ' J.', child2Yrs: (v) => v + ' J.',
    avdStart: (v) => v + ' J.', avdEnd: (v) => v + ' J.',
    avdPayRet: (v) => Number(v).toFixed(1).replace('.', ',') + ' %', avdLump: (v) => v + ' %',
    grvDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    bRetireAge: (v) => v + ' J.', pkvDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
    taxPens: (v) => v + ' %', taxGrv: (v) => v + ' %', taxAvd: (v) => v + ' %'
  };
  Object.entries(map).forEach(([k, fn]) => {
    const el = document.getElementById('v_' + k);
    if (el) el.textContent = fn(state[k]);
  });
}

function renderRatesList(){
  const box = document.getElementById('ratesList');
  if (!box) return;
  const list = Array.isArray(state.fixedExpenses) ? state.fixedExpenses : [];
  if (!list.length){
    box.innerHTML = '<div class="note" style="margin:4px 0">Keine befristeten Raten eingetragen.</div>';
    return;
  }
  box.innerHTML = list.map((r, idx) => `
    <div class="row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border)">
      <span><strong>${r.name}</strong> · ${fmtEur(r.amount)}/M. bis Alter ${r.endAge}</span>
      <button class="btn dan" type="button" data-delrate="${idx}" style="padding:4px 9px;font-size:12px">✕</button>
    </div>
  `).join('');
  box.querySelectorAll('[data-delrate]').forEach((b) => {
    b.onclick = () => {
      state.fixedExpenses.splice(Number(b.dataset.delrate), 1);
      saveState(); renderRatesList(); render();
    };
  });
}

let cachedSim = null;

function renderHeroAndIncome(cur){
  if (ui.incRange === 'active' && ui.incAge >= cur.serviceEnd) ui.incAge = Math.floor(state.currentAge);
  if (ui.incRange === 'retire' && ui.incAge < cur.serviceEnd) ui.incAge = Math.max(cur.serviceEnd, 67);
  const r = cur.at(ui.incAge);
  const modeTxt = state.realView ? 'Kaufkraft 2026' : 'Nominal';
  const dEl = document.getElementById('heroDelta');

  if (r.inActive){
    const altIn = state.realView ? `Konto (nominal): ${fmtEur(r.actInNom)}/M.` : `Kaufkraft 2026: ${fmtEur(r.actInReal)}/M.`;
    document.getElementById('heroLabel').textContent = `Einzahlphase · Haushalts-Einnahmen · Alter ${r.age} (${modeTxt})`;
    document.getElementById('heroValue').textContent = fmtEur(r.actIn) + ' / M.';
    dEl.className = 'hero-delta ' + (r.budgetGap >= -1 ? 'pos' : 'neg');
    dEl.textContent = r.budgetGap >= -1
      ? `▲ Depot-Sparrate: ${fmtEur(r.depotSave)}/M. · Sparquote ${fmtPct(r.saveRatePct)}`
      : `▼ Budget-Lücke: ${fmtEur(r.budgetGap)}/M. (Ausgaben zu hoch)`;
    document.getElementById('heroSub').textContent =
      `${altIn} · Ausgaben: ${fmtEur(r.actOut)} · Vermögen: ${fmtEur(r.totalWealth)}`;
    document.getElementById('incTitle').textContent = 'Einzahlphase · Cashflow';
    document.getElementById('incSub').textContent = 'Lohn A + Lohn B + Kindergeld vs. Ausgaben-Linie (inkl. Raten, PKV, AVD)';
    document.getElementById('incomeScrubInfo').innerHTML =
      `<span class="age-chip">Alter ${r.age}</span>` +
      `<span>A: <strong>${fmtEur(r.aActNet)}</strong></span>` +
      `<span>B: <strong>${fmtEur(r.bActNet)}</strong></span>` +
      (r.kgNet > 0 ? `<span>KG (${r.kids}): <strong>${fmtEur(r.kgNet)}</strong></span>` : '') +
      `<span class="bad">Ausg.: <strong>−${fmtEur(r.actOut)}</strong></span>` +
      `<span class="ok">Sparr.: <strong>${fmtEur(r.depotSave)}</strong></span>` +
      `<span style="color:var(--muted)">(${altValText(r.actInNom, r.actInReal)})</span>`;
  } else {
    const pct = r.goal > 0 ? (r.gap / r.goal) * 100 : 0;
    const altNet = state.realView
      ? `Echte Auszahlung (nominal): ${fmtEur(r.netAfterPkvNom)}/M.`
      : `Heutige Kaufkraft (2026): ${fmtEur(r.netAfterPkvReal)}/M.`;
    const altW = state.realView
      ? `${fmtCompact(r.totalWealthNom)} nom.`
      : `${fmtCompact(r.totalWealthReal)} real`;
    document.getElementById('heroLabel').textContent = `Auszahlphase · Netto nach PKV · Alter ${r.age} (${modeTxt})`;
    document.getElementById('heroValue').textContent = fmtEur(r.netAfterPkv) + ' / M.';
    if (cur.needMode && r.gap >= -1){
      dEl.className = 'hero-delta pos';
      dEl.textContent = r.savedSurplus > 1
        ? `✓ Bedarf gedeckt · +${fmtEur(r.savedSurplus)}/M. weitergespart`
        : `✓ Bedarf exakt gedeckt (${fmtEur(r.goal)})`;
    } else {
      dEl.className = 'hero-delta ' + (r.gap >= -1 ? 'pos' : 'neg');
      dEl.textContent = `${r.gap >= 0 ? '▲ +' : '▼ '}${fmtEur(r.gap)} (${pct >= 0 ? '+' : ''}${pct.toFixed(1).replace('.', ',')} %) vs. Ziel ${fmtEur(r.goal)}`;
    }
    document.getElementById('heroSub').textContent =
      `${altNet} · Vermögen: ${fmtCompact(r.totalWealth)} (${altW})`;
    document.getElementById('incTitle').textContent = ui.incRange === 'all' ? 'Gesamtverlauf (Heute–100)' : 'Einkommensverlauf';
    document.getElementById('incSub').textContent = cur.needMode
      ? 'Bedarfs-Wasserfall: 1. Rente/Pension → 2. AVD → 3. Dividenden → 4. Entsparen'
      : 'Voll-Entnahme: alle Bausteine inkl. Plan-Entsparen';
    document.getElementById('incomeScrubInfo').innerHTML =
      `<span class="age-chip">Alter ${r.age}</span>` +
      `<span>A: <strong>${fmtEur(r.aNet)}</strong></span>` +
      (r.bNet > 0 ? `<span>B: <strong>${fmtEur(r.bNet)}</strong></span>` : '') +
      (r.avdNet > 0 ? `<span>AVD: <strong>${fmtEur(r.avdNet)}</strong></span>` : '') +
      `<span>Div: <strong>${fmtEur(r.divNet)}</strong></span>` +
      (r.sellNet > 0 ? `<span class="ok">Entsp.: <strong>${fmtEur(r.sellNet)}</strong></span>` : '') +
      `<span class="bad">PKV: <strong>−${fmtEur(r.pkv)}</strong></span>` +
      `<span style="color:var(--muted)">(${altValText(r.netAfterPkvNom, r.netAfterPkvReal)})</span>`;
  }

  IncomeChart.render(document.getElementById('mainChart'), cur.rows, ui.incRange, ui.incAge, (age) => {
    ui.incAge = age;
    renderHeroAndIncome(cur);
  });
}

function renderWealthBlock(cur){
  const r = cur.at(ui.wealthAge);
  document.getElementById('wealthScrubInfo').innerHTML =
    `<span class="age-chip">Alter ${r.age}</span>` +
    `<span>${wealthPhaseLabel(state, cur, r.age)}</span>` +
    `<span>Gesamt: <strong class="ok">${fmtEur(r.totalWealth)}</strong> <span style="color:var(--muted)">(${state.realView ? fmtCompact(r.totalWealthNom) + ' nom.' : fmtCompact(r.totalWealthReal) + ' real'})</span></span>` +
    `<span>Depot: <strong>${fmtEur(r.depot)}</strong></span>` +
    `<span>AVD: <strong>${fmtEur(r.avdBal)}</strong></span>`;

  WealthChart.render(document.getElementById('wealthChart'), cur.rows, ui.wealthStyle, ui.wealthAge, (age) => {
    ui.wealthAge = age;
    renderWealthBlock(cur);
  });
}

function renderAnalytics(resA, resB, resC, cur){
  const retRows = cur.rows.filter((r) => r.age >= cur.serviceEnd);
  const lifeNet = retRows.reduce((a, r) => a + r.netAfterPkv * 12, 0);
  const lifePkv = retRows.reduce((a, r) => a + r.pkv * 12, 0);
  const lifeTax = retRows.reduce((a, r) => a + r.taxMon * 12, 0);
  const lifeGoal = retRows.reduce((a, r) => a + r.goal * 12, 0);
  const lifeSaved = retRows.reduce((a, r) => a + r.savedSurplus * 12, 0);
  const coverPct = lifeGoal > 0 ? (lifeNet / lifeGoal) * 100 : 0;
  const deficitYrs = retRows.filter((r) => r.gap < -1).length;
  const peakRow = cur.rows.reduce((best, r) => r.totalWealth > best.totalWealth ? r : best, cur.rows[0]);
  const r67 = cur.at(67);
  const passive67 = r67.divNet + r67.sellNet + r67.avdNet;
  const passiveShare = r67.totalBeforePkv > 0 ? (passive67 / r67.totalBeforePkv) * 100 : 0;
  const rEnd = cur.at(cur.depotDraw.end);

  document.getElementById('lifeStatsKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Zieldeckung (ab ${cur.serviceEnd})</div><div class="val ${coverPct >= 99.5 ? 'ok' : 'bad'}">${fmtPct(coverPct)}</div><div class="det">${deficitYrs} Jahre unter Bedarf</div></div>
    <div class="kpi"><div class="lbl">Peak-Vermögen</div><div class="val ok">${fmtCompact(peakRow.totalWealth)}</div><div class="det">mit Alter ${peakRow.age}</div></div>
    <div class="kpi"><div class="lbl">Restdepot mit ${cur.depotDraw.end}</div><div class="val">${fmtCompact(rEnd.depot)}</div><div class="det">${cur.needMode ? 'im Bedarfs-Modus' : 'Plan-Zielrest'}</div></div>
    <div class="kpi"><div class="lbl">Weitergespart (${cur.serviceEnd}–100)</div><div class="val ok">${fmtCompact(lifeSaved)}</div><div class="det">Überschüsse + Div. im Ruhestand</div></div>
    <div class="kpi"><div class="lbl">Passiv-Anteil (67)</div><div class="val hi">${fmtPct(passiveShare)}</div><div class="det">${fmtEur(passive67)}/M. Kapital</div></div>
    <div class="kpi"><div class="lbl">PKV-Last gesamt</div><div class="val bad">${fmtCompact(lifePkv)}</div><div class="det">Steuern ca. ${fmtCompact(lifeTax)}</div></div>
  `;

  const cmpInfo = CompareChart.render(
    document.getElementById('compareChart'), resA, resB, resC, ui.cmpMetric, ui.cmpAge,
    (age) => { ui.cmpAge = age; renderAnalytics(resA, resB, resC, cur); }
  );
  if (cmpInfo){
    document.getElementById('cmpScrubInfo').innerHTML =
      `<span class="age-chip">Alter ${cmpInfo.age}</span>` +
      `<span class="ok">A: <strong>${fmtCompact(cmpInfo.a)}</strong></span>` +
      `<span class="hi">B: <strong>${fmtCompact(cmpInfo.b)}</strong></span>` +
      `<span style="color:#5e9eff">C: <strong>${fmtCompact(cmpInfo.c)}</strong></span>`;
  }

  document.getElementById('donutAgeBadge').textContent = `Alter ${ui.donutAge}`;
  const dr = cur.at(ui.donutAge);
  const dItems = dr.inActive ? [
    { label: 'Lohn Person A', val: dr.aActNet, col: '#ffffff' },
    { label: 'Lohn Person B', val: dr.bActNet, col: '#5e9eff' },
    { label: 'Kindergeld', val: dr.kgNet, col: '#ffb800' }
  ] : [
    { label: 'Person A', val: dr.aNet, col: '#ffffff' },
    { label: 'Person B', val: dr.bNet, col: '#5e9eff' },
    { label: 'AVD netto', val: dr.avdNet, col: '#b185ff' },
    { label: 'Dividenden genutzt', val: dr.divNet, col: '#ffb800' },
    { label: 'Depot-Entsparen', val: dr.sellNet, col: '#00d68f' }
  ];
  const dTot = dItems.reduce((a, x) => a + Math.max(0, x.val), 0);
  drawDonutChart(
    document.getElementById('donutChart'),
    dItems,
    fmtEur(dr.inActive ? dr.actIn : dr.netAfterPkv),
    dr.inActive ? altValText(dr.actInNom, dr.actInReal) : altValText(dr.netAfterPkvNom, dr.netAfterPkvReal)
  );
  document.getElementById('donutList').innerHTML = dItems.map((it) => {
    const p = dTot > 0 ? (it.val / dTot) * 100 : 0;
    return `<div class="donut-item"><span class="di-l"><i style="background:${it.col}"></i>${it.label}</span><span><strong>${fmtEur(it.val)}</strong> <span class="sub">(${p.toFixed(0)} %)</span></span></div>`;
  }).join('') + (dr.inActive
    ? `<div class="donut-item"><span class="di-l"><i style="background:#ff4d5a"></i>Ausgaben + Raten</span><span class="bad"><strong>−${fmtEur(dr.actOut)}</strong></span></div><div class="donut-item"><span class="di-l"><i style="background:#00d68f"></i>Depot-Sparrate</span><span class="ok"><strong>+${fmtEur(dr.depotSave)}</strong></span></div>`
    : `<div class="donut-item"><span class="di-l"><i style="background:#ff4d5a"></i>PKV / Pflege</span><span class="bad"><strong>−${fmtEur(dr.pkv)}</strong></span></div>` +
      (dr.savedSurplus > 1 ? `<div class="donut-item"><span class="di-l"><i style="background:#00d68f"></i>Überschuss gespart</span><span class="ok"><strong>+${fmtEur(dr.savedSurplus)}</strong></span></div>` : ''));

  const snap = cur.snapAtDrawStart || cur.snapAtDivStart || cur.snapAt67;
  if (snap){
    document.getElementById('decompSub').textContent = `Nominal-Aufbau bis Alter ${snap.age} (Weg ${cur.pathId})`;
    drawDecompChart(document.getElementById('decompChart'), [
      { label: 'Startwert heute', val: snap.start, col: '#8e8e93' },
      { label: 'Sparraten', val: snap.newDep, col: '#5e9eff' },
      { label: 'Reinv. Dividenden', val: snap.reinvDiv, col: '#ffb800' },
      { label: 'Kurszuwachs', val: snap.priceGain, col: '#00d68f' }
    ]);
    const own = snap.start + snap.newDep;
    const market = snap.reinvDiv + snap.priceGain;
    const mult = own > 0 ? snap.nom / own : 1;
    document.getElementById('decompStats').innerHTML = `
      <div><span>Eigene Mittel (Start + Sparraten)</span><span>${fmtEur(own)}</span></div>
      <div><span>Zinseszinseffekt (Div. + Kurs)</span><span class="ok">+${fmtEur(market)} (${snap.nom > 0 ? Math.round((market / snap.nom) * 100) : 0} %)</span></div>
      <div><span>Vermögens-Multiplikator bis ${snap.age}</span><span class="ok">${mult.toFixed(2).replace('.', ',')}×</span></div>
    `;
  }

  const accRows = cur.rows.filter((r) => r.inActive);
  document.getElementById('accumTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Lohn A+B</th><th>KG</th><th>Ausg.+Raten</th><th>Depot-Sparr.</th><th>Quote</th><th>Puffer</th></tr></thead><tbody>' +
    accRows.map((r) => `<tr><td>${r.age}</td><td>${fmtEur(r.aActNet + r.bActNet)}</td><td>${fmtEur(r.kgNet)}</td><td class="bad">−${fmtEur(r.actOut)}</td><td class="ok"><strong>${fmtEur(r.depotSave)}</strong></td><td>${fmtPct(r.saveRatePct)}</td><td class="${r.budgetGap >= -1 ? 'ok' : 'bad'}">${r.budgetGap >= 0 ? '+' : ''}${fmtEur(r.budgetGap)}</td></tr>`).join('') + '</tbody>';

  const scenarios = [
    { name: 'Pessimistisch (−1,5 % Rendite)', patch: { depotTotalRet: Math.max(2, state.depotTotalRet - 1.5), avdAccRet: Math.max(2, state.avdAccRet - 1.5) } },
    { name: 'Basisszenario (aktuell)', patch: {} },
    { name: 'Optimistisch (+1,5 % Rendite)', patch: { depotTotalRet: state.depotTotalRet + 1.5, avdAccRet: state.avdAccRet + 1.5 } },
    { name: 'Hohe Inflation (+1,0 % p.a.)', patch: { inflation: state.inflation + 1.0 } },
    { name: 'Niedrige Inflation (−0,5 % p.a.)', patch: { inflation: Math.max(0, state.inflation - 0.5) } }
  ];
  document.getElementById('stressTbl').innerHTML =
    '<thead><tr><th>Szenario</th><th>Netto 67</th><th>Gespart 67</th><th>Depot Start</th><th>Restdepot ' + cur.depotDraw.end + '</th></tr></thead><tbody>' +
    scenarios.map((sc) => {
      const sim = simulatePath({ ...state, ...sc.patch }, cur.pathId);
      const s67 = sim.at(67);
      const sDep = sim.at(sim.depotDraw.start);
      const sEnd = sim.at(sim.depotDraw.end);
      return `<tr><td>${sc.name}</td><td><strong>${fmtEur(s67.netAfterPkv)}</strong></td><td class="${s67.savedSurplus > 0 ? 'ok' : ''}">${s67.savedSurplus > 0 ? '+' + fmtEur(s67.savedSurplus) : fmtEur(s67.gap)}</td><td>${fmtCompact(sDep.depot)}</td><td>${fmtCompact(sEnd.depot)}</td></tr>`;
    }).join('') + '</tbody>';

  const sumA = retRows.reduce((a, r) => a + r.aNet * 12, 0);
  const sumB = retRows.reduce((a, r) => a + r.bNet * 12, 0);
  const sumDiv = retRows.reduce((a, r) => a + r.divNet * 12, 0);
  const sumSell = retRows.reduce((a, r) => a + r.sellNet * 12, 0);
  const sumAvd = retRows.reduce((a, r) => a + r.avdNet * 12, 0);
  document.getElementById('balanceSheet').innerHTML = `
    <div><span>1. Person A (Pension/Altersgeld/GRV)</span><span>${fmtEur(sumA)}</span></div>
    <div><span>1. Person B (GRV + VBL)</span><span>${fmtEur(sumB)}</span></div>
    <div><span>2. AVD netto gesamt</span><span>${fmtEur(sumAvd)}</span></div>
    <div><span>3. Dividenden genutzt (Bedarf)</span><span>${fmtEur(sumDiv)}</span></div>
    <div><span>4. Depot-Entsparen genutzt (Bedarf)</span><span class="ok">${fmtEur(sumSell)}</span></div>
    <div><span>Abzgl. PKV / Pflege gesamt</span><span class="bad">−${fmtEur(lifePkv)}</span></div>
    <div><span>Reinvestierte Überschüsse im Ruhestand</span><span class="ok">+${fmtEur(lifeSaved)}</span></div>
    <div><span>= Verwendetes Lebens-Netto (${cur.serviceEnd}–100)</span><span>${fmtEur(lifeNet)}</span></div>
  `;
}

function render(){
  updateRangeLabels();
  const resA = simulatePath(state, 'A');
  const resB = simulatePath(state, 'B');
  const resC = simulatePath(state, 'C');
  const all = { A: resA, B: resB, C: resC };
  const cur = all[state.path] || resA;
  cachedSim = { resA, resB, resC, cur };

  const modeTxt = state.realView ? 'Kaufkraft 2026' : 'Nominal';
  const btnReal = document.getElementById('btnRealMode');
  btnReal.textContent = modeTxt;
  btnReal.classList.toggle('on', !!state.realView);

  const btnNeed = document.getElementById('btnNeedMode');
  btnNeed.textContent = cur.needMode ? 'Nur Bedarf' : 'Voll-Entnahme';
  btnNeed.classList.toggle('on', cur.needMode);
  document.getElementById('priceLabel').textContent = `${modeTxt} · ${cur.needMode ? 'Nur Bedarf' : 'Voll'}`;

  document.querySelectorAll('#pathSeg button').forEach((b) => b.classList.toggle('active', b.dataset.path === state.path));

  let warns = '';
  if (cur.accumDeficitYears > 0){
    warns += `<div class="warn">Einzahlphase: In ${cur.accumDeficitYears} Jahren übersteigen Ausgaben + Sparrate das Haushalts-Netto (siehe Analyse → Einzahlphase).</div>`;
  }
  if (cur.bMissing){
    warns += '<div class="warn">Person B: Noch keine GRV-/VBL-Startpunkte hinterlegt (Bausteine → 4. Person B).</div>';
  }
  if (!cur.needMode && Number(state.depotDrawEnabled) === 1 && cur.depotDraw.sellGrossMonNom <= 0){
    warns += `<div class="warn">Depot-Entsparen: Depot bei Alter ${cur.depotDraw.start} unter Ziel-Restbetrag (${fmtEur(Number(state.depotTargetEnd))}) → aktuell nur Dividenden-Entnahme.</div>`;
  }
  document.getElementById('warnBox').innerHTML = warns;

  renderHeroAndIncome(cur);
  renderWealthBlock(cur);

  const rNow = cur.at(Math.floor(state.currentAge)), r67 = cur.at(67), r86 = cur.at(86);
  document.getElementById('topKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Sparrate heute (${rNow.age})</div><div class="val ok">${fmtEur(rNow.depotSave)}</div><div class="det">Sparquote ${fmtPct(rNow.saveRatePct)}</div></div>
    <div class="kpi"><div class="lbl">Netto mit 67</div><div class="val ${r67.gap >= -1 ? 'ok' : 'bad'}">${fmtEur(r67.netAfterPkv)}</div><div class="det">${altValText(r67.netAfterPkvNom, r67.netAfterPkvReal)}</div></div>
    <div class="kpi"><div class="lbl">Nach AVD (86)</div><div class="val ${r86.gap >= -1 ? 'ok' : 'bad'}">${fmtEur(r86.netAfterPkv)}</div><div class="det">${altValText(r86.netAfterPkvNom, r86.netAfterPkvReal)}</div></div>
  `;

  const wExit = cur.at(cur.serviceEnd), wAvdS = cur.at(Number(state.avdStart)), wDepEnd = cur.at(cur.depotDraw.end);
  document.getElementById('wealthSub').textContent = `Weg ${cur.pathId} · ${modeTxt} · Restdepot mit ${cur.depotDraw.end}: ${fmtCompact(wDepEnd.depot)}`;
  document.getElementById('wealthKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Arbeitsende (${cur.serviceEnd})</div><div class="val hi">${fmtCompact(wExit.totalWealth)}</div><div class="det">Depot ${fmtCompact(wExit.depot)}</div></div>
    <div class="kpi"><div class="lbl">AVD-Start (${state.avdStart})</div><div class="val ok">${fmtCompact(wAvdS.totalWealth)}</div><div class="det">AVD ${fmtCompact(wAvdS.avdBal)}</div></div>
    <div class="kpi"><div class="lbl">Restdepot (${cur.depotDraw.end})</div><div class="val">${fmtCompact(wDepEnd.depot)}</div><div class="det">${cur.needMode ? 'nach Bedarfs-Deckung' : (cur.depotDraw.enabled ? 'Ziel erreicht' : 'Nur Dividenden')}</div></div>
  `;

  const meta = [
    {id:'A', name:'Weg A · Beamter', tag:`Ruhestand ${resA.serviceEnd}`, sub:`${fmtPct(resA.rawRate)} · mit Beihilfe`},
    {id:'B', name:'Weg B · Altersgeld', tag:`Ausstieg ${resB.serviceEnd}`, sub:`${fmtPct(resB.rawRate)} · ab ${resB.benefitStartA} · o. Beihilfe`},
    {id:'C', name:'Weg C · Nachversicherung', tag:`Ausstieg ${resC.serviceEnd}`, sub:`ca. ${resC.grvEpA.toFixed(1).replace('.',',')} EP · ab ${resC.benefitStartA}`}
  ];
  document.getElementById('pathCards').innerHTML = meta.map((m) => {
    const r = all[m.id];
    const m67 = r.at(67);
    const mEnd = r.at(r.depotDraw.end);
    return `<div class="path-row ${m.id === state.path ? 'sel' : ''}" data-path="${m.id}">
      <div class="pl-left">
        <div class="pl-title">${m.name} <span class="badge">${m.tag}</span></div>
        <div class="pl-sub">${m.sub}</div>
      </div>
      <div class="pl-right">
        <div class="pl-num ${m67.gap >= -1 ? 'ok' : ''}">${fmtEur(m67.netAfterPkv)}</div>
        <div class="pl-meta">${altValText(m67.netAfterPkvNom, m67.netAfterPkvReal)} · Depot ${r.depotDraw.end}: ${fmtCompact(mEnd.depot)}</div>
      </div>
    </div>`;
  }).join('');
  document.querySelectorAll('.path-row').forEach((el) => {
    el.onclick = () => { state.path = el.dataset.path; saveState(); render(); };
  });

  const wAges = [Math.floor(state.currentAge), 50, 55, cur.serviceEnd, Number(state.divStartAge), cur.depotDraw.start, Number(state.avdStart), 67, 75, Number(state.avdEnd), cur.depotDraw.end, 100]
    .filter((v,i,a)=>a.indexOf(v)===i && v>=Math.floor(state.currentAge) && v<=100).sort((a,b)=>a-b);
  document.getElementById('wealthTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Phase</th><th>Depot</th><th>AVD</th><th>Gesamt</th></tr></thead><tbody>' +
    wAges.map((a) => {
      const r = cur.at(a);
      return `<tr><td>${a}</td><td style="text-align:left;color:var(--muted)">${wealthPhaseLabel(state, cur, a)}</td><td>${fmtEur(r.depot)}</td><td>${fmtEur(r.avdBal)}</td><td><strong>${fmtEur(r.totalWealth)}</strong></td></tr>`;
    }).join('') + '</tbody>';

  const mAges = [cur.serviceEnd, cur.benefitStartA, 63, 65, 67, 75, Number(state.avdEnd), cur.depotDraw.end]
    .filter((v,i,a)=>a.indexOf(v)===i && v>=Math.floor(state.currentAge) && v<=100).sort((a,b)=>a-b);
  document.getElementById('milestoneTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>A+B</th><th>AVD</th><th>Div.</th><th>Entsp.</th><th>PKV</th><th>Netto</th><th>Gespart / Delta</th></tr></thead><tbody>' +
    mAges.map((a) => {
      const r = cur.at(a);
      const colLast = cur.needMode && r.savedSurplus > 1
        ? `<td class="ok">+${fmtEur(r.savedSurplus)} gesp.</td>`
        : `<td class="${r.gap >= -1 ? 'ok' : 'bad'}">${r.gap >= 0 ? '+' : ''}${fmtEur(r.gap)}</td>`;
      return `<tr><td>${a}</td><td>${fmtEur(r.aNet + r.bNet)}</td><td>${fmtEur(r.avdNet)}</td><td>${fmtEur(r.divNet)}</td><td class="ok">${fmtEur(r.sellNet)}</td><td class="bad">−${fmtEur(r.pkv)}</td><td><strong>${fmtEur(r.netAfterPkv)}</strong><div style="font-size:10px;color:var(--muted)">${altValText(r.netAfterPkvNom, r.netAfterPkvReal)}</div></td>${colLast}</tr>`;
    }).join('') + '</tbody>';

  document.getElementById('accumSummary').innerHTML =
    `<strong>Heute (Alter ${rNow.age}):</strong> Einnahmen ${fmtEur(rNow.actIn)} (A ${fmtEur(rNow.aActNet)} · B ${fmtEur(rNow.bActNet)} · KG ${fmtEur(rNow.kgNet)}) − Ausgaben ${fmtEur(rNow.actOut)} = <strong>Depot-Sparrate ${fmtEur(rNow.depotSave)}/M.</strong> (Sparquote ${fmtPct(rNow.saveRatePct)}).`;

  document.getElementById('modeExplain').innerHTML = cur.needMode
    ? '<strong>Nur Bedarf aktiv:</strong> Reihenfolge zur Bedarfsdeckung: <strong>1. Pension/Rente → 2. AVD → 3. Dividenden → 4. Depot-Entsparen</strong>. Alles darüber bleibt im Depot und wird automatisch weitergespart.'
    : '<strong>Voll-Entnahme aktiv:</strong> Alle Dividenden und die berechnete Kapital-Entsparrate (bis zum Ziel-Restbetrag) werden komplett ausgezahlt.';

  const gNom67 = Number(state.goalMonthly) * Math.pow(1 + state.inflation / 100, Math.max(0, 67 - state.currentAge));
  document.getElementById('goalExplain').textContent = Number(state.goalGrowsWithInflation)
    ? `Bei ${state.inflation.toFixed(1).replace('.',',')} % Inflation entsprechen ${fmtEur(state.goalMonthly)} heutiger Kaufkraft mit 67 rund ${fmtEur(gNom67)} nominal.`
    : `Fester Nominalbetrag: ${fmtEur(state.goalMonthly)} mit 67 entsprechen heute ca. ${fmtEur(Number(state.goalMonthly) / Math.pow(1 + state.inflation / 100, Math.max(0, 67 - state.currentAge)))} Kaufkraft.`;

  const bYrs = Math.max(0, resB.benefitStartA - resB.serviceEnd);
  document.getElementById('bridgeLenInfo').innerHTML = bYrs > 0
    ? `Ausstieg <strong>${resB.serviceEnd}</strong> → Bezug <strong>${resB.benefitStartA}</strong> = <strong>${bYrs} Brückenjahre</strong>`
    : `Direkter Bezug ab <strong>${resB.benefitStartA}</strong> (0 Brückenjahre)`;

  document.getElementById('phaseSummary').innerHTML =
    `<strong>Weg ${state.path} (Dienstende ${cur.serviceEnd}):</strong> ${cur.yearsRounded.toFixed(2).replace('.',',')} Dienstjahre → <strong>${fmtPct(cur.rawRate)}</strong> Satz (max. 71,75 %).`;

  document.getElementById('pensionDetail').textContent =
    `Basis heute: ${fmtEur(cur.pensionBasisToday)} · Satz: ${fmtPct(cur.rawRate)} · Abschlag: ${(cur.penaltyA*100).toFixed(1).replace('.',',')} % · Weg C: ca. ${cur.grvEpA.toFixed(2).replace('.',',')} EP.`;

  const gainNow = Number(state.depotValue) - Number(state.depotPaidIn);
  const netDivNow = netDividendYear(Number(state.depotValue) * (state.divGrossYield / 100), Number(state.taxAllowance)) / 12;
  document.getElementById('depotDetail').textContent =
    `Heute: Buchgewinn ${fmtEur(gainNow)} · Nettodividende ca. ${fmtEur(netDivNow)}/M. · Kurs ${(state.depotTotalRet - state.divGrossYield).toFixed(2).replace('.',',')} % + Div. ${state.divGrossYield.toFixed(2).replace('.',',')} %.`;

  const snap = cur.snapAtDrawStart || cur.snapAtDivStart || cur.snapAt67;
  const dd = cur.depotDraw;
  if (snap){
    const drawRows = cur.needMode
      ? `<div><span>Modus „Nur Bedarf“ aktiv</span><span class="ok">Entnahme nur bei Lücke · Überschuss wird gespart</span></div>`
      : (dd.enabled ? `
        <div><span>Plan-Entsparen (${dd.start} → ${dd.end})</span><span>Ziel: ${fmtEur(dd.targetNom)} nom. / ${fmtEur(dd.targetReal)} real</span></div>
        <div><span>Kapitalentnahme ab ${dd.start}</span><span class="ok">${fmtEur(dd.sellGrossMonNom)} br. · ${fmtEur(dd.sellNetMonStartReal)} real/M.</span></div>
      ` : `<div><span>Kapital-Entsparen</span><span>Aus (nur Dividenden)</span></div>`);
    document.getElementById('depotBreakdown').innerHTML = `
      <div><span>Depot bis Alter ${snap.age} (nominal, Weg ${cur.pathId})</span><span></span></div>
      <div><span>Startwert heute</span><span>${fmtEur(snap.start)}</span></div>
      <div><span>+ Sparraten (Einzahlphase)</span><span>+${fmtEur(snap.newDep)}</span></div>
      <div><span>+ Reinvestierte Netto-Dividenden</span><span>+${fmtEur(snap.reinvDiv)}</span></div>
      <div><span>+ Kurszuwachs</span><span>+${fmtEur(snap.priceGain)}</span></div>
      <div><span>= Depot mit ${snap.age} (nominal)</span><span>${fmtEur(snap.nom)}</span></div>
      ${drawRows}
    `;
  }

  document.getElementById('avdDetail').textContent =
    `AVD mit ${state.avdStart} (nom.): ca. ${fmtEur(cur.avdCap)} (Zulagen ${fmtEur(cur.totalSubsidies)}) · Rate brutto ${fmtEur(cur.avdMonthlyGross)}/M. bis ${state.avdEnd}.`;

  const bridgeStart = Math.min(cur.serviceEnd, 60);
  document.getElementById('bridgeTitle').textContent = `Brückenjahre & Verlauf (ab ${bridgeStart}, Dienstende ${cur.serviceEnd})`;
  const pureBridge = cur.rows.filter((r) => r.age >= cur.serviceEnd && r.age < cur.benefitStartA);
  const pkvBridge = pureBridge.reduce((acc, r) => acc + r.pkv * 12, 0);
  const gapBridge = pureBridge.reduce((acc, r) => acc + Math.max(0, -r.gap) * 12, 0);
  document.getElementById('bridgeKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Brücke ${cur.serviceEnd}–${cur.benefitStartA} (${pureBridge.length} J.)</div><div class="val hi">${fmtEur(pkvBridge)}</div><div class="det">PKV-Eigenlast</div></div>
    <div class="kpi"><div class="lbl">Ziel-Lücke Brücke</div><div class="val ${gapBridge > 1 ? 'bad' : 'ok'}">${fmtEur(gapBridge)}</div><div class="det">kumuliert</div></div>
    <div class="kpi"><div class="lbl">§106-Zuschuss</div><div class="val ok">${fmtEur(cur.at(cur.benefitStartA).drvSub)}</div><div class="det">ab ${cur.benefitStartA} (Weg C)</div></div>
  `;
  const bridgeRows = cur.rows.filter((r) => r.age >= bridgeStart && (r.age <= Math.max(70, cur.benefitStartA + 2) || r.age % 5 === 0 || r.age === Number(state.avdEnd) || r.age === cur.depotDraw.end));
  document.getElementById('bridgeTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Vor PKV</th><th>PKV</th><th>Netto</th><th>Ziel</th><th>Gespart/Delta</th><th>Depot</th></tr></thead><tbody>' +
    bridgeRows.map((r) => {
      const col = cur.needMode && r.savedSurplus > 1
        ? `<td class="ok">+${fmtEur(r.savedSurplus)}</td>`
        : `<td class="${r.gap >= -1 ? 'ok' : 'bad'}">${r.gap >= 0 ? '+' : ''}${fmtEur(r.gap)}</td>`;
      return `<tr><td>${r.age}</td><td>${fmtEur(r.totalBeforePkv)}</td><td class="bad">−${fmtEur(r.pkv)}</td><td><strong>${fmtEur(r.netAfterPkv)}</strong><div style="font-size:10px;color:var(--muted)">${altValText(r.netAfterPkvNom, r.netAfterPkvReal)}</div></td><td>${fmtEur(r.goal)}</td>${col}<td>${fmtEur(r.depot)}</td></tr>`;
    }).join('') + '</tbody>';

  if (document.getElementById('tab-analytics').classList.contains('active')){
    renderAnalytics(resA, resB, resC, cur);
  }
}

function syncInputsFromState(){
  Object.keys(DEFAULTS).forEach((k) => {
    if (k === 'fixedExpenses') return;
    const el = document.getElementById(k);
    if (!el) return;
    el.value = (state[k] === null || state[k] === undefined) ? '' : String(state[k]);
  });
  renderRatesList();
}

function bindInputs(){
  document.getElementById('btnRealMode').onclick = () => { state.realView = !state.realView; saveState(); render(); };
  document.getElementById('btnNeedMode').onclick = () => {
    state.withdrawMode = (state.withdrawMode === 'need') ? 'full' : 'need';
    const sel = document.getElementById('withdrawMode');
    if (sel) sel.value = state.withdrawMode;
    saveState(); render();
  };

  document.getElementById('addRateBtn').onclick = () => {
    const name = (document.getElementById('newRateName').value || '').trim() || 'Rate';
    const amount = Number(document.getElementById('newRateAmt').value) || 0;
    const endAge = Number(document.getElementById('newRateEndAge').value) || (Math.floor(state.currentAge) + 3);
    if (amount <= 0) return;
    if (!Array.isArray(state.fixedExpenses)) state.fixedExpenses = [];
    state.fixedExpenses.push({ name, amount, endAge });
    document.getElementById('newRateName').value = '';
    document.getElementById('newRateAmt').value = '';
    document.getElementById('newRateEndAge').value = '';
    saveState(); renderRatesList(); render();
  };

  document.querySelectorAll('#pathSeg button').forEach((b) => {
    b.onclick = () => { state.path = b.dataset.path; saveState(); render(); };
  });
  document.querySelectorAll('#incRangePills button').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('#incRangePills button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); ui.incRange = b.dataset.range;
      if (ui.incRange === 'active') ui.incAge = Math.floor(state.currentAge);
      else if (ui.incRange === 'retire') ui.incAge = 67;
      if (cachedSim) renderHeroAndIncome(cachedSim.cur);
    };
  });
  document.querySelectorAll('#wealthStylePills button').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('#wealthStylePills button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); ui.wealthStyle = b.dataset.wstyle;
      if (cachedSim) renderWealthBlock(cachedSim.cur);
    };
  });
  document.querySelectorAll('#cmpMetricPills button').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('#cmpMetricPills button').forEach((x) => x.classList.remove('active'));
      b.classList.add('active'); ui.cmpMetric = b.dataset.metric;
      if (cachedSim) renderAnalytics(cachedSim.resA, cachedSim.resB, cachedSim.resC, cachedSim.cur);
    };
  });
  document.getElementById('donutAgeSlider').addEventListener('input', (e) => {
    ui.donutAge = Number(e.target.value);
    if (cachedSim) renderAnalytics(cachedSim.resA, cachedSim.resB, cachedSim.resC, cachedSim.cur);
  });
  document.querySelectorAll('#anaSeg button').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('#anaSeg button').forEach((x) => x.classList.remove('active'));
      document.querySelectorAll('.subtab').forEach((t) => t.classList.remove('active'));
      b.classList.add('active');
      document.getElementById('sub-' + b.dataset.sub).classList.add('active');
      if (b.dataset.sub === 'charts' && cachedSim) renderAnalytics(cachedSim.resA, cachedSim.resB, cachedSim.resC, cachedSim.cur);
    };
  });

  Object.keys(DEFAULTS).forEach((k) => {
    if (k === 'fixedExpenses') return;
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

function loadPresets(){ try { return JSON.parse(localStorage.getItem(PRESETS_KEY) || '[]'); } catch { return []; } }
function savePresets(list){ try { localStorage.setItem(PRESETS_KEY, JSON.stringify(list)); } catch {} }
function renderPresets(){
  const list = loadPresets();
  const box = document.getElementById('presetList');
  if (!list.length){ box.innerHTML = '<div class="note">Noch keine gespeicherten Szenarien.</div>'; return; }
  box.innerHTML = list.map((p, idx) => `
    <div class="row" style="justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
      <span><strong>${p.name}</strong> <span class="note">(${p.date})</span></span>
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
      if (!Array.isArray(state.fixedExpenses)) state.fixedExpenses = [];
      saveState(); syncInputsFromState(); render();
    };
  });
  box.querySelectorAll('[data-del]').forEach((b) => {
    b.onclick = () => { const arr = loadPresets(); arr.splice(Number(b.dataset.del), 1); savePresets(arr); renderPresets(); };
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
      if (!Array.isArray(state.fixedExpenses)) state.fixedExpenses = [];
      saveState(); syncInputsFromState(); render(); alert('Profil importiert.');
    } catch { alert('Ungültige JSON-Datei.'); }
  };
  r.readAsText(file);
};
document.getElementById('applyQuickBtn').onclick = () => {
  try {
    state = { ...state, ...JSON.parse(document.getElementById('quickJson').value) };
    if (!Array.isArray(state.fixedExpenses)) state.fixedExpenses = [];
    saveState(); syncInputsFromState(); render(); alert('Werte übernommen.');
  } catch { alert('Ungültiges JSON-Format.'); }
};
document.getElementById('resetBtn').onclick = () => {
  if (!confirm('Auf Standardwerte zurücksetzen?')) return;
  state = { ...DEFAULTS, fixedExpenses: [] }; saveState(); syncInputsFromState(); render();
};

document.querySelectorAll('nav button').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('nav button').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('tab-' + btn.dataset.tab).classList.add('active');
    render();
  });
});

window.addEventListener('resize', () => render());

let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferredPrompt = e;
  document.getElementById('installBtn').style.display = 'inline-block';
});
document.getElementById('installBtn').onclick = async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt(); await deferredPrompt.userChoice;
  deferredPrompt = null; document.getElementById('installBtn').style.display = 'none';
};
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});

syncInputsFromState();
bindInputs();
renderPresets();
render();
