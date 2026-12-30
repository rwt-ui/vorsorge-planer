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
  saveMode: 'manual',
  autoSaveShare: 100,
  activeMinNet: 0,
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
  saveDyn: 1.5,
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
  depotTaxRate: 26.375,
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
  bHas45Years: 0,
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
function activeCashflowAt(s, age, serviceEnd, bRetNetNom){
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
  } else if (bRetNetNom > 0){
    bActNet = bRetNetNom;
  }

  const kgNet = kids * (Number(s.kindergeldAmt) || 0);
  const living = (Number(s.livingMonthly) || 0) * deflator;
  const pkvAct = (age < serviceEnd) ? (Number(s.pkvActive) || 0) * Math.pow(1 + s.pkvDyn / 100, yrs) : 0;
  const rates = (Array.isArray(s.fixedExpenses) ? s.fixedExpenses : [])
    .reduce((sum, r) => sum + ((age < Number(r.endAge)) ? (Number(r.amount) || 0) : 0), 0);
  const avdAOut = (age < Number(s.avdStart) && age < serviceEnd) ? (Number(s.avdA) || 0) : 0;
  const avdBOut = (age < Number(s.avdStart) && age < Number(s.bRetireAge)) ? (Number(s.avdB) || 0) : 0;
  const avdSave = avdAOut + avdBOut;

  const totalIn = aActNet + bActNet + kgNet;
  const totalOut = living + pkvAct + rates + avdSave;
  const freeCash = totalIn - totalOut;

  const minNetBase = Math.max(0, Number(s.activeMinNet) || 0);
  const minNeedNom = (age < serviceEnd && minNetBase > 0) ? (minNetBase * deflator + pkvAct) : 0;
  const activeShortfall = (age < serviceEnd && minNeedNom > 0) ? Math.max(0, minNeedNom - totalIn) : 0;

  let depotSave = 0;
  if (age < serviceEnd && activeShortfall <= 0){
    const rawSave = (s.saveMode === 'auto')
      ? Math.max(0, freeCash * ((Number(s.autoSaveShare) || 100) / 100))
      : saveRateAt(s, age) * Math.pow(1 + (Number(s.saveDyn) || 0) / 100, yrs);
    depotSave = minNeedNom > 0 ? Math.min(rawSave, Math.max(0, totalIn - minNeedNom)) : rawSave;
  }
  const budgetGap = freeCash - depotSave;
  const saveRatePct = totalIn > 0 ? ((depotSave + avdSave) / totalIn) * 100 : 0;
  return { kids, aActNet, bActNet, kgNet, totalIn, living, pkvAct, rates, avdSave, totalOut, freeCash, depotSave, budgetGap, saveRatePct, minNeedNom, activeShortfall };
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
function netDividendYear(grossDiv, allowance, taxRate){
  const taxable = Math.max(0, grossDiv - allowance);
  return grossDiv - taxable * taxRate;
}
function netDivAndSellYear(grossDiv, sellGrossYr, depotVal, costBasis, allowance, taxRate){
  const divTaxable = Math.max(0, grossDiv - allowance);
  const remAllow = Math.max(0, allowance - grossDiv);
  const divTax = divTaxable * taxRate;
  const divNet = grossDiv - divTax;
  const gainRatio = depotVal > 0 ? Math.max(0, (depotVal - costBasis) / depotVal) : 0;
  const sellGain = sellGrossYr * gainRatio;
  const sellTaxable = Math.max(0, sellGain - remAllow);
  const sellTax = sellTaxable * taxRate;
  const sellNet = sellGrossYr - sellTax;
  return { divNet, sellNet, divTax, sellTax, gainRatio };
}
function grossSellForNet(netTarget, depotVal, costBasis, remAllow, taxRate, maxSell){
  const cap = (maxSell === undefined) ? depotVal : Math.min(depotVal, Math.max(0, maxSell));
  if (netTarget <= 0 || depotVal <= 0 || cap <= 0) return { gross: 0, net: 0, tax: 0 };
  const t = taxRate;
  const g = Math.max(0, (depotVal - costBasis) / depotVal);
  let gross = (netTarget * g <= remAllow) ? netTarget : (netTarget - remAllow * t) / (1 - g * t);
  gross = Math.min(cap, Math.max(0, gross));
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
  const depTax = (Number(s.depotTaxRate) || 26.375) / 100;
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

  const bRet = Number(s.bRetireAge);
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
    const aEligible = (pathId === 'A') || (prevAge < serviceEnd);
    const bEligible = prevAge < bRet;
    const eigenA = aEligible ? (Number(s.avdA) || 0) * 12 * dt : 0;
    const eigenB = bEligible ? (Number(s.avdB) || 0) * 12 * dt : 0;
    const kids = (avdYearIdx < Number(s.child1Yrs) ? 1 : 0) + (avdYearIdx < Number(s.child2Yrs) ? 1 : 0);
    const subA = aEligible ? avdSubsidy((Number(s.avdA) || 0) * 12, 0) * dt : 0;
    const subB = bEligible ? avdSubsidy((Number(s.avdB) || 0) * 12, kids) * dt : 0;
    totalSubsidies += subA + subB;
    avdBal = avdBal * Math.pow(1 + avdAccR, dt) + eigenA + eigenB + subA + subB;
    avdBalByAge[age] = avdBal;
    avdYearIdx++;
  }
  const avdCap = avdBal;
  const avdLumpAmt = avdCap * (Number(s.avdLump) / 100);
  const avdLumpNet = avdLumpAmt * (1 - s.taxAvd / 100);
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
  const bNoPen45 = Number(s.bHas45Years) === 1 && bRet >= 65;
  const bEarlyMonths = Math.max(0, (67 - bRet) * 12);
  const bEarlyPenaltyGrv = bNoPen45 ? 0 : Math.min(0.144, bEarlyMonths * 0.003);
  const bEarlyPenaltyVbl = bNoPen45 ? 0 : Math.min(0.108, bEarlyMonths * 0.003);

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
      const bGrvGross = bGrvEp * (1 - bEarlyPenaltyGrv) * (Number(s.rentenwert) || 42.52) * Math.pow(1 + gDyn, yrsFromNow);
      const bVblGross = bVblPts * 4.0 * (1 - bEarlyPenaltyVbl) * Math.pow(1 + (Number(s.vblPostDyn) || 0) / 100, Math.max(0, age - bRet));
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
  let lumpCredited = false;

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

  function evalActiveTopUp(shortfallYr, deflator, depotVal, cbVal, dt){
    if (shortfallYr <= 0 || depotVal <= 0) return { divUsed: 0, sellGross: 0, sellNet: 0, divNetAvail: 0 };
    const grossDiv = depotVal * divYield * dt;
    const allowDt = allowance * dt;
    const netDiv = netDividendYear(grossDiv, allowDt, depTax);
    const remAllow = Math.max(0, allowDt - grossDiv);
    const divUsed = Math.min(netDiv, shortfallYr);
    const remNeed = shortfallYr - divUsed;
    let sellGross = 0, sellNet = 0;
    if (remNeed > 0 && drawEnabled){
      const floorNom = targetReal ? targetInput * deflator : targetInput;
      const maxSellable = Math.max(0, depotVal - floorNom);
      const res = grossSellForNet(remNeed, depotVal, cbVal, remAllow, depTax, maxSellable);
      sellGross = res.gross;
      sellNet = res.net;
    }
    return { divUsed, sellGross, sellNet, divNetAvail: netDiv };
  }

  function advanceDepotAccum(yearsFrac, ageMid, isWithdrawingDiv, isSaving){
    if (yearsFrac <= 0) return;
    const flMid = fixedFlowsAt(ageMid);
    const cf = activeCashflowAt(s, ageMid, serviceEnd, flMid.bNetNom);
    const monthlySave = isSaving ? cf.depotSave : 0;
    const extDep = monthlySave * 12 * yearsFrac;
    const avgCap = depot + extDep * 0.5;
    const pGain = avgCap * (Math.pow(1 + priceRet, yearsFrac) - 1);
    const grossDiv = avgCap * divYield * yearsFrac;
    const allowDt = allowance * yearsFrac;
    const netDiv = netDividendYear(grossDiv, allowDt, depTax);

    depot += extDep + pGain;
    costBasis += extDep;
    cumNewDeposits += extDep;
    cumPriceGain += pGain;

    if (cf.activeShortfall > 0){
      const shortfallYr = cf.activeShortfall * 12 * yearsFrac;
      const divUsed = isWithdrawingDiv ? 0 : Math.min(netDiv, shortfallYr);
      const reinvDiv = isWithdrawingDiv ? 0 : (netDiv - divUsed);
      if (reinvDiv > 0){
        depot += reinvDiv;
        costBasis += reinvDiv;
        cumReinvestedDiv += reinvDiv;
      }
      const remNeed = shortfallYr - divUsed;
      if (remNeed > 0 && drawEnabled){
        const floorNom = targetReal ? targetInput * flMid.deflator : targetInput;
        const maxSellable = Math.max(0, depot - floorNom);
        const remAllow = Math.max(0, allowDt - grossDiv);
        const res = grossSellForNet(remNeed, depot, costBasis, remAllow, depTax, maxSellable);
        if (res.gross > 0 && depot > 0){
          costBasis *= (1 - Math.min(1, res.gross / depot));
          depot = Math.max(0, depot - res.gross);
          cumSoldGross += res.gross;
        }
      }
    } else if (!isWithdrawingDiv){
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
    const divTaxYr = Math.max(0, grossDivYr - allowDt) * depTax;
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
        const floorNom = targetReal ? targetInput * fl.deflator : targetInput;
        const maxSellable = Math.max(0, depotVal - floorNom);
        const res = grossSellForNet(remNeed2, depotVal, cbVal, remAllow, depTax, maxSellable);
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

    if (!lumpCredited && avdLumpNet > 0 && age >= avdStart){
      lumpCredited = true;
      depot += avdLumpNet;
      costBasis += avdLumpNet;
      cumNewDeposits += avdLumpNet;
    }

    if (!needMode && drawEnabled && !drawInitialized && age >= drawStart){
      drawInitialized = true;
      drawStartDepotNom = depot;
      depotSellGrossMon = monthlySellForTarget(depot, targetNomAtEnd, priceRet, drawEnd - drawStart);
      const initNet = netDivAndSellYear(depot * divYield, depotSellGrossMon * 12, depot, costBasis, allowance, depTax);
      drawStartSellNetMonNom = initNet.sellNet / 12;
      snapAtDrawStart = { age, start: startDepot, newDep: cumNewDeposits, reinvDiv: cumReinvestedDiv, priceGain: cumPriceGain, nom: depot };
    }
    if (needMode && !snapAtDrawStart && age >= serviceEnd){
      drawStartDepotNom = depot;
      snapAtDrawStart = { age, start: startDepot, newDep: cumNewDeposits, reinvDiv: cumReinvestedDiv, priceGain: cumPriceGain, nom: depot };
    }

    const fl = fixedFlowsAt(age);
    const cf = activeCashflowAt(s, age, serviceEnd, fl.bNetNom);
    let actDivUsedMonNom = 0, actSellUsedMonNom = 0;
    if (age < serviceEnd && cf.activeShortfall > 0){
      const tu = evalActiveTopUp(cf.activeShortfall * 12, fl.deflator, depot, costBasis, 1);
      actDivUsedMonNom = tu.divUsed / 12;
      actSellUsedMonNom = tu.sellNet / 12;
    }
    const actAvailNom = cf.totalIn + actDivUsedMonNom + actSellUsedMonNom;
    const effBudgetGapNom = cf.freeCash + actDivUsedMonNom + actSellUsedMonNom - cf.depotSave;
    if (age < serviceEnd && effBudgetGapNom < -1) accumDeficitYears++;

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
      const taxRes = netDivAndSellYear(grossDivYr, sellGrossYr, depot, costBasis, allowance, depTax);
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
      actDivUsed: actDivUsedMonNom * scale,
      actSellUsed: actSellUsedMonNom * scale,
      actMinNeed: cf.minNeedNom * scale,
      actIn: cf.totalIn * scale,
      actInNom: actAvailNom,
      actInReal: actAvailNom / fl.deflator,
      actAvail: actAvailNom * scale,
      living: cf.living * scale,
      pkvAct: cf.pkvAct * scale,
      rates: cf.rates * scale,
      avdSave: cf.avdSave * scale,
      actOut: cf.totalOut * scale,
      freeCash: cf.freeCash * scale,
      depotSave: cf.depotSave * scale,
      depotSaveNom: cf.depotSave,
      budgetGap: effBudgetGapNom * scale,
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
    penaltyA, grvEpA, avdCap, avdLumpAmt, avdLumpNet, avdMonthlyGross, totalSubsidies,
    bMissing, bEarlyPenaltyGrv, bEarlyPenaltyVbl, snapAtDivStart, snapAt67, snapAtDrawStart, cumSurplusSaved,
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
    const r = cur.at(age);
    if (age < cur.serviceEnd){
      if (r.actSellUsed > 1) return 'Teilzeit (Depot-Auffüllung)';
      if (r.actDivUsed > 1) return 'Teilzeit (Div.-Auffüllung)';
      return 'Ansparphase';
    }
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
    saveDyn: (v) => Number(v).toFixed(1).replace('.', ',') + ' %',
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
    box.innerHTML = '<div class="note" style="margin:4px 0">Keine befristeten Raten hinterlegt.</div>';
    return;
  }
  box.innerHTML = list.map((r, i) => `
    <div class="preset-item">
      <span><strong>${r.name || 'Rate'}</strong> · ${fmtEur(Number(r.amount) || 0)}/M. bis Alter ${r.endAge}</span>
      <button class="btn dan" type="button" data-del-rate="${i}" style="padding:4px 10px;font-size:12px">×</button>
    </div>`).join('');
  box.querySelectorAll('[data-del-rate]').forEach((btn) => {
    btn.onclick = () => {
      state.fixedExpenses.splice(Number(btn.dataset.delRate), 1);
      saveState(); renderRatesList(); render();
    };
  });
}

let cachedSim = null;

function getChartMarkers(cur){
  return [
    { age: cur.serviceEnd, label: cur.pathId === 'A' ? 'Rente' : 'Ausstieg', color: 'rgba(255,255,255,0.45)' },
    { age: Number(state.avdEnd), label: 'AVD-Ende', color: 'rgba(177,133,255,0.75)' }
  ];
}

function renderHeroAndIncome(cur){
  if (ui.incRange === 'active' && ui.incAge >= cur.serviceEnd) ui.incAge = Math.floor(state.currentAge);
  if (ui.incRange === 'retire' && ui.incAge < cur.serviceEnd) ui.incAge = Math.max(cur.serviceEnd, 67);
  const r = cur.at(ui.incAge);
  const modeTxt = state.realView ? 'Kaufkraft 2026' : 'Nominal';
  const dEl = document.getElementById('heroDelta');

  if (r.inActive){
    const topUp = (r.actDivUsed || 0) + (r.actSellUsed || 0);
    const altIn = state.realView ? `Konto (nominal): ${fmtEur(r.actInNom)}/M.` : `Kaufkraft 2026: ${fmtEur(r.actInReal)}/M.`;
    document.getElementById('heroLabel').textContent = `Einzahlphase · Haushalts-Einnahmen · Alter ${r.age} (${modeTxt})`;
    document.getElementById('heroValue').textContent = fmtEur(r.actAvail) + ' / M.';
    if (topUp > 1){
      const hitFloor = r.actAvail + 1 < r.actMinNeed;
      dEl.className = 'hero-delta ' + (hitFloor ? 'neg' : 'pos');
      dEl.textContent = hitFloor
        ? `▼ Untergrenze erreicht · aufgefüllt um +${fmtEur(topUp)}/M.`
        : `✓ Mindest-Einkommen aufgefüllt: +${fmtEur(r.actDivUsed)} Div.` + (r.actSellUsed > 1 ? ` · +${fmtEur(r.actSellUsed)} Depot` : '');
    } else {
      dEl.className = 'hero-delta ' + (r.budgetGap >= -1 ? 'pos' : 'neg');
      dEl.textContent = r.budgetGap >= -1
        ? `▲ Depot-Sparrate: ${fmtEur(r.depotSave)}/M. · Sparquote ${fmtPct(r.saveRatePct)}`
        : `▼ Budget-Lücke: ${fmtEur(r.budgetGap)}/M. (Ausgaben zu hoch)`;
    }
    document.getElementById('heroSub').textContent =
      `${altIn} · Ausgaben: ${fmtEur(r.actOut)} · Puffer: ${fmtEur(r.budgetGap)} · Vermögen: ${fmtCompact(r.totalWealth)}`;
    document.getElementById('incTitle').textContent = 'Einzahlphase · Cashflow';
    document.getElementById('incSub').textContent = 'Balken: Ralf + Jana + KG/Div./Entsp. · Rot: Ausgaben / Mindest-Einkommen · Grün gestrichelt: inkl. Sparrate';
    document.getElementById('incomeScrubInfo').innerHTML =
      `<span class="age-chip">Alter ${r.age}</span>` +
      `<span>Ralf: <strong>${fmtEur(r.aActNet)}</strong></span>` +
      `<span>Jana: <strong>${fmtEur(r.bActNet)}</strong></span>` +
      (r.kgNet > 0 ? `<span>KG (${r.kids}): <strong>${fmtEur(r.kgNet)}</strong></span>` : '') +
      (r.actDivUsed > 1 ? `<span style="color:#ffb800">Div: <strong>+${fmtEur(r.actDivUsed)}</strong></span>` : '') +
      (r.actSellUsed > 1 ? `<span class="ok">Entsp.: <strong>+${fmtEur(r.actSellUsed)}</strong></span>` : '') +
      `<span class="bad">Ausg.: <strong>−${fmtEur(r.actOut)}</strong></span>` +
      (r.depotSave > 0 ? `<span class="ok">Sparr.: <strong>${fmtEur(r.depotSave)}</strong></span>` : '') +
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
      ? 'Bedarfs-Wasserfall: 1. Rente/Pension → 2. AVD → 3. Dividenden → 4. Entsparen (Grün über Rot = → Depot)'
      : 'Voll-Entnahme: alle Bausteine inkl. Plan-Entsparen';
    document.getElementById('incomeScrubInfo').innerHTML =
      `<span class="age-chip">Alter ${r.age}</span>` +
      `<span>Ralf: <strong>${fmtEur(r.aNet)}</strong></span>` +
      (r.bNet > 0 ? `<span>Jana: <strong>${fmtEur(r.bNet)}</strong></span>` : '') +
      (r.avdNet > 0 ? `<span>AVD: <strong>${fmtEur(r.avdNet)}</strong></span>` : '') +
      (r.divNet > 0 ? `<span>Div: <strong>${fmtEur(r.divNet)}</strong></span>` : '') +
      (r.sellNet > 0 ? `<span class="ok">Entsp.: <strong>${fmtEur(r.sellNet)}</strong></span>` : '') +
      (r.surplusFixed > 1 ? `<span class="ok">→ Depot: <strong>+${fmtEur(r.surplusFixed)}</strong></span>` : '') +
      `<span class="bad">PKV: <strong>−${fmtEur(r.pkv)}</strong></span>` +
      `<span style="color:var(--muted)">(${altValText(r.netAfterPkvNom, r.netAfterPkvReal)})</span>`;
  }

  IncomeChart.render(document.getElementById('mainChart'), cur.rows, ui.incRange, ui.incAge, (age) => {
    ui.incAge = age;
    renderHeroAndIncome(cur);
  }, getChartMarkers(cur));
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
  }, getChartMarkers(cur));
}

function renderAnalytics(resA, resB, resC, cur){
  const retRows = cur.rows.filter((r) => !r.inActive);
  const sumNet = retRows.reduce((s, r) => s + r.netAfterPkv * 12, 0);
  const sumPkv = retRows.reduce((s, r) => s + r.pkv * 12, 0);
  const sumTax = retRows.reduce((s, r) => s + r.taxMon * 12, 0);
  const endDep = cur.at(100).depot;
  document.getElementById('lifeStatsKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Ruhestands-Netto (Summe)</div><div class="val ok">${fmtCompact(sumNet)}</div><div class="det">ab Alter ${cur.serviceEnd} bis 100</div></div>
    <div class="kpi"><div class="lbl">Restdepot mit 100</div><div class="val ${endDep > 0 ? 'ok' : 'bad'}">${fmtCompact(endDep)}</div><div class="det">inkl. Entsparen</div></div>
    <div class="kpi"><div class="lbl">PKV-Summe Ruhestand</div><div class="val bad">${fmtCompact(sumPkv)}</div><div class="det">Steuern: ${fmtCompact(sumTax)}</div></div>
  `;

  const cmp = CompareChart.render(
    document.getElementById('compareChart'),
    resA, resB, resC, ui.cmpMetric, ui.cmpAge,
    (age) => { ui.cmpAge = age; renderAnalytics(resA, resB, resC, cur); }
  );
  if (cmp){
    document.getElementById('cmpScrubInfo').innerHTML =
      `<span class="age-chip">Alter ${cmp.age}</span>` +
      `<span style="color:#00d68f">A: <strong>${fmtCompact(cmp.a)}</strong></span>` +
      `<span style="color:#ffb800">B: <strong>${fmtCompact(cmp.b)}</strong></span>` +
      `<span style="color:#5e9eff">C: <strong>${fmtCompact(cmp.c)}</strong></span>`;
  }

  document.getElementById('donutAgeBadge').textContent = `Alter ${ui.donutAge}`;
  const dr = cur.at(ui.donutAge);
  const dItems = dr.inActive ? [
    { label: 'Lohn Ralf', val: dr.aActNet, col: '#ffffff' },
    { label: 'Lohn / Rente Jana', val: dr.bActNet, col: '#5e9eff' },
    { label: 'Kindergeld', val: dr.kgNet, col: '#ffb800' },
    ...(dr.actDivUsed > 1 ? [{ label: 'Dividenden (Auff.)', val: dr.actDivUsed, col: '#ff9500' }] : []),
    ...(dr.actSellUsed > 1 ? [{ label: 'Depot-Entsparen', val: dr.actSellUsed, col: '#00d68f' }] : [])
  ] : [
    { label: 'Ralf', val: dr.aNet, col: '#ffffff' },
    { label: 'Jana', val: dr.bNet, col: '#5e9eff' },
    { label: 'AVD netto', val: dr.avdNet, col: '#b185ff' },
    { label: 'Dividenden genutzt', val: dr.divNet, col: '#ffb800' },
    { label: 'Depot-Entsparen', val: dr.sellNet, col: '#00d68f' }
  ];
  const dTot = dItems.reduce((a, x) => a + Math.max(0, x.val), 0);
  drawDonutChart(
    document.getElementById('donutChart'),
    dItems,
    fmtEur(dr.inActive ? dr.actAvail : dr.netAfterPkv),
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
    document.getElementById('decompSub').textContent = `Zusammensetzung deines Depots (nominal) bei Alter ${snap.age}`;
    drawDecompChart(document.getElementById('decompChart'), [
      { label: 'Startdepot', val: snap.start, col: '#5e9eff' },
      { label: 'Neue Sparraten', val: snap.newDep, col: '#ffffff' },
      { label: 'Reinv. Dividenden', val: snap.reinvDiv, col: '#ffb800' },
      { label: 'Kursgewinne', val: snap.priceGain, col: '#00d68f' }
    ]);
    const own = snap.start + snap.newDep;
    const mult = own > 0 ? (snap.nom / own) : 1;
    document.getElementById('decompStats').innerHTML =
      `<div><span>Depotwert nominal (Alter ${snap.age})</span><strong>${fmtEur(snap.nom)}</strong></div>` +
      `<div><span>Eigenkapital-Faktor (Zinseszins)</span><strong class="ok">${mult.toFixed(2).replace('.', ',')} ×</strong></div>`;
  }

  const accRows = cur.rows.filter((r) => r.inActive);
  document.getElementById('accumTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Ralf</th><th>Jana</th><th>KG</th><th>Ausgaben</th><th>Sparr. / Auff.</th><th>Puffer</th><th>Quote</th></tr></thead><tbody>' +
    accRows.map((r) => {
      const topUp = (r.actDivUsed || 0) + (r.actSellUsed || 0);
      const colSave = topUp > 1
        ? `<td style="color:#ffb800"><strong>+${fmtEur(topUp)} Auff.</strong></td>`
        : `<td class="ok"><strong>${fmtEur(r.depotSave)}</strong></td>`;
      return `<tr><td>${r.age}</td><td>${fmtEur(r.aActNet)}</td><td>${fmtEur(r.bActNet)}</td><td>${fmtEur(r.kgNet)}</td><td class="bad">−${fmtEur(r.actOut)}</td>${colSave}<td class="${r.budgetGap >= -1 ? 'ok' : 'bad'}">${fmtEur(r.budgetGap)}</td><td>${fmtPct(r.saveRatePct)}</td></tr>`;
    }).join('') +
    '</tbody>';

  const wAges = [Math.floor(state.currentAge), 50, 55, 60, cur.serviceEnd, Number(state.avdStart), 67, 75, Number(state.avdEnd), 90, 95, 100]
    .filter((v, i, a) => v >= Math.floor(state.currentAge) && a.indexOf(v) === i).sort((a, b) => a - b);
  document.getElementById('wealthTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Phase</th><th>Depot</th><th>AVD</th><th>Gesamt</th></tr></thead><tbody>' +
    wAges.map((a) => {
      const r = cur.at(a);
      return `<tr><td>${a}</td><td>${wealthPhaseLabel(state, cur, a)}</td><td>${fmtEur(r.depot)}</td><td>${fmtEur(r.avdBal)}</td><td><strong>${fmtEur(r.totalWealth)}</strong></td></tr>`;
    }).join('') + '</tbody>';

  const stressScen = [
    { name: 'Basis (deine Eingaben)', mod: {} },
    { name: 'Rendite −1,5 %', mod: { depotTotalRet: Math.max(2, state.depotTotalRet - 1.5), avdAccRet: Math.max(2, state.avdAccRet - 1.5) } },
    { name: 'Rendite +1,5 %', mod: { depotTotalRet: state.depotTotalRet + 1.5, avdAccRet: state.avdAccRet + 1.5 } },
    { name: 'Inflation +1,0 %', mod: { inflation: state.inflation + 1.0 } },
    { name: 'PKV-Dynamik 4,5 %', mod: { pkvDyn: 4.5 } }
  ];
  document.getElementById('stressTbl').innerHTML =
    '<thead><tr><th>Szenario</th><th>Netto 67</th><th>Netto 86</th><th>Depot 95</th><th>Depot 100</th></tr></thead><tbody>' +
    stressScen.map((sc) => {
      const sr = simulatePath({ ...state, ...sc.mod }, state.path);
      return `<tr><td>${sc.name}</td><td>${fmtEur(sr.at(67).netAfterPkv)}</td><td>${fmtEur(sr.at(86).netAfterPkv)}</td><td>${fmtCompact(sr.at(95).depot)}</td><td class="${sr.at(100).depot > 0 ? 'ok' : 'bad'}">${fmtCompact(sr.at(100).depot)}</td></tr>`;
    }).join('') + '</tbody>';

  document.getElementById('balanceSheet').innerHTML =
    `<div><span>Summe Ruhestands-Netto (${cur.serviceEnd}–100)</span><strong class="ok">${fmtEur(sumNet)}</strong></div>` +
    `<div><span>Summe PKV / Pflege (${cur.serviceEnd}–100)</span><strong class="bad">−${fmtEur(sumPkv)}</strong></div>` +
    `<div><span>Summe Steuern &amp; Abzüge (${cur.serviceEnd}–100)</span><strong>${fmtEur(sumTax)}</strong></div>` +
    `<div><span>Restvermögen mit Alter 100</span><strong class="${endDep > 0 ? 'ok' : 'bad'}">${fmtEur(cur.at(100).totalWealth)}</strong></div>`;
}

function render(){
  updateRangeLabels();
  const resA = simulatePath(state, 'A');
  const resB = simulatePath(state, 'B');
  const resC = simulatePath(state, 'C');
  const cur = (state.path === 'A') ? resA : (state.path === 'B' ? resB : resC);
  cachedSim = { resA, resB, resC, cur };

  document.getElementById('btnRealMode').textContent = state.realView ? 'Kaufkraft 2026' : 'Nominal (€)';
  document.getElementById('btnRealMode').classList.toggle('active', state.realView);
  document.getElementById('btnNeedMode').textContent = state.withdrawMode === 'need' ? 'Nur Bedarf' : 'Voll-Entnahme';
  document.getElementById('btnNeedMode').classList.toggle('active', state.withdrawMode === 'need');
  document.getElementById('priceLabel').textContent = state.realView ? 'Kaufkraft 2026' : 'Nominal';

  const warns = [];
  if (cur.accumDeficitYears > 0){
    warns.push(`⚠️ Einzahlphase: In ${cur.accumDeficitYears} Jahr(en) übersteigen Ausgaben + feste Sparrate das Haushalts-Netto.`);
  }
  if (cur.bMissing){
    warns.push('ℹ️ Jana: GRV- und VBL-Punkte sind noch offen (werden in der Auszahlphase aktuell mit 0 € gerechnet).');
  }
  document.getElementById('warnBox').innerHTML = warns.length
    ? warns.map((w) => `<div class="warn">${w}</div>`).join('') : '';

  renderHeroAndIncome(cur);
  renderWealthBlock(cur);

  const rNow = cur.at(Math.floor(state.currentAge)), r67 = cur.at(67), r86 = cur.at(86);
  document.getElementById('topKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Sparrate heute (${rNow.age})</div><div class="val ok">${fmtEur(rNow.depotSave)}</div><div class="det">Sparquote ${fmtPct(rNow.saveRatePct)}</div></div>
    <div class="kpi"><div class="lbl">Netto mit 67</div><div class="val ${r67.gap >= -1 ? 'ok' : 'bad'}">${fmtEur(r67.netAfterPkv)}</div><div class="det">${altValText(r67.netAfterPkvNom, r67.netAfterPkvReal)}</div></div>
    <div class="kpi"><div class="lbl">Nach AVD (86)</div><div class="val ${r86.gap >= -1 ? 'ok' : 'bad'}">${fmtEur(r86.netAfterPkv)}</div><div class="det">${altValText(r86.netAfterPkvNom, r86.netAfterPkvReal)}</div></div>
  `;

  const wExit = cur.at(cur.serviceEnd), wAvdS = cur.at(Number(state.avdStart)), wDepEnd = cur.at(cur.depotDraw.end);
  document.getElementById('wealthKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Bei Arbeitsende (${cur.serviceEnd})</div><div class="val">${fmtCompact(wExit.totalWealth)}</div></div>
    <div class="kpi"><div class="lbl">Bei AVD-Start (${state.avdStart})</div><div class="val">${fmtCompact(wAvdS.totalWealth)}</div></div>
    <div class="kpi"><div class="lbl">Restdepot (${cur.depotDraw.end})</div><div class="val ${wDepEnd.depot > 0 ? 'ok' : 'bad'}">${fmtCompact(wDepEnd.depot)}</div></div>
  `;

  const paths = [
    { id: 'A', name: 'Weg A · Beamter', sub: `Ruhestand ${state.retireAgeA} · ${fmtPct(resA.rawRate)} Satz · 90 % Beihilfe`, r: resA },
    { id: 'B', name: 'Weg B · Altersgeld', sub: `Ausstieg ${state.exitAge} · Leistung ${resB.benefitStartA} · keine Beihilfe`, r: resB },
    { id: 'C', name: 'Weg C · Nachversicherung', sub: `Ausstieg ${state.exitAge} · ${resC.grvEpA.toFixed(1).replace('.', ',')} EP · § 106 Zuschuss`, r: resC }
  ];
  document.getElementById('pathCards').innerHTML = paths.map(({ id, name, sub, r }) => {
    const m67 = r.at(67), mEnd = r.at(r.depotDraw.end);
    return `<div class="path-item ${state.path === id ? 'active' : ''}" data-pick="${id}">
      <div>
        <div class="pl-name">${name}</div>
        <div class="pl-sub">${sub}</div>
      </div>
      <div class="pl-right">
        <div class="pl-num ${m67.gap >= -1 ? 'ok' : ''}">${fmtEur(m67.netAfterPkv)}</div>
        <div class="pl-meta">${altValText(m67.netAfterPkvNom, m67.netAfterPkvReal)} · Depot ${r.depotDraw.end}: ${fmtCompact(mEnd.depot)}</div>
      </div>
    </div>`;
  }).join('');
  document.querySelectorAll('#pathCards .path-item').forEach((el) => {
    el.onclick = () => {
      state.path = el.dataset.pick;
      document.querySelectorAll('#pathSeg button').forEach((b) => b.classList.toggle('active', b.dataset.path === state.path));
      saveState(); render();
    };
  });

  const mAges = [cur.serviceEnd, 63, 65, 67, 75, Number(state.avdEnd) + 1, 95]
    .filter((v, i, a) => v >= cur.serviceEnd && v <= 100 && a.indexOf(v) === i).sort((a, b) => a - b);
  document.getElementById('milestoneTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Ralf+Jana</th><th>AVD</th><th>Div.</th><th>Entsp.</th><th>PKV</th><th>Netto</th><th>vs. Ziel</th></tr></thead><tbody>' +
    mAges.map((a) => {
      const r = cur.at(a);
      const colLast = cur.needMode && r.savedSurplus > 1
        ? `<td class="ok">+${fmtEur(r.savedSurplus)} gesp.</td>`
        : `<td class="${r.gap >= -1 ? 'ok' : 'bad'}">${r.gap >= 0 ? '+' : ''}${fmtEur(r.gap)}</td>`;
      return `<tr><td>${a}</td><td>${fmtEur(r.aNet + r.bNet)}</td><td>${fmtEur(r.avdNet)}</td><td>${fmtEur(r.divNet)}</td><td class="ok">${fmtEur(r.sellNet)}</td><td class="bad">−${fmtEur(r.pkv)}</td><td><strong>${fmtEur(r.netAfterPkv)}</strong><div style="font-size:10px;color:var(--muted)">${altValText(r.netAfterPkvNom, r.netAfterPkvReal)}</div></td>${colLast}</tr>`;
    }).join('') + '</tbody>';

  const minTxt = Number(state.activeMinNet) > 0
    ? ` · Mindest-Einkommen aktiv: ${fmtEur(Number(state.activeMinNet))}/M. nach PKV (bei Lücke automatisch aus Dividenden & Depot aufgefüllt)`
    : '';
  document.getElementById('accumSummary').innerHTML =
    `<strong>Heute (Alter ${rNow.age}):</strong> Einnahmen ${fmtEur(rNow.actAvail)} (Ralf ${fmtEur(rNow.aActNet)} · Jana ${fmtEur(rNow.bActNet)} · KG ${fmtEur(rNow.kgNet)}) − Ausgaben ${fmtEur(rNow.actOut)} = <strong>Depot-Sparrate ${fmtEur(rNow.depotSave)}/M.</strong> · Puffer ${fmtEur(rNow.budgetGap)}/M. (Sparquote ${fmtPct(rNow.saveRatePct)})${minTxt}.`;

  document.getElementById('modeExplain').innerHTML = cur.needMode
    ? '<strong>Nur Bedarf aktiv:</strong> Reihenfolge zur Bedarfsdeckung: <strong>1. Pension/Rente → 2. AVD → 3. Dividenden → 4. Depot-Entsparen (bis Untergrenze)</strong>. Alles darüber bleibt im Depot und wird automatisch weitergespart.'
    : '<strong>Voll-Entnahme aktiv:</strong> Alle Bausteine zahlen voll aus; das Depot entspart planmäßig auf den Ziel-Restbetrag.';

  const def67 = Math.pow(1 + state.inflation / 100, Math.max(0, 67 - Number(state.currentAge)));
  document.getElementById('goalExplain').textContent = Number(state.goalGrowsWithInflation)
    ? `Bei ${fmtPct(state.inflation)} Inflation entsprechen ${fmtEur(state.goalMonthly)} heutiger Kaufkraft mit Alter 67 ca. ${fmtEur(state.goalMonthly * def67)} nominal auf dem Konto.`
    : `Fester Nominalbetrag von ${fmtEur(state.goalMonthly)}/M. – entspricht mit Alter 67 real ca. ${fmtEur(state.goalMonthly / def67)} heutiger Kaufkraft.`;

  const brLen = Math.max(0, Number(state.benefitStartBC) - Number(state.exitAge));
  document.getElementById('bridgeLenInfo').textContent = brLen > 0 ? `${brLen} Jahre (${state.exitAge}–${state.benefitStartBC})` : 'Keine Brücke (direkter Bezug)';
  document.getElementById('phaseSummary').textContent =
    `Gewichtete Dienstjahre (${state.path}): ${cur.yearsRounded.toFixed(2).replace('.', ',')} J. → Ruhegehaltssatz ${fmtPct(cur.rawRate)} · Abschlag ${fmtPct(cur.penaltyA * 100)} · Sparraten-Dynamik ${fmtPct(Number(state.saveDyn) || 0)} p.a.`;

  document.getElementById('pensionDetail').textContent =
    `Ruhegehaltfähige Basis heute: ${fmtEur(cur.pensionBasisToday)} · Weg C Entgeltpunkte: ${resC.grvEpA.toFixed(2).replace('.', ',')} EP · Jana-Abschlag (Alter ${state.bRetireAge}): GRV ${fmtPct(cur.bEarlyPenaltyGrv * 100)} / VBL ${fmtPct(cur.bEarlyPenaltyVbl * 100)}.`;

  document.getElementById('depotDetail').textContent =
    `Effektiver Depot-Steuersatz: ${Number(state.depotTaxRate).toFixed(2).replace('.', ',')} % · Kursrendite (Gesamt − Dividende): ${(state.depotTotalRet - state.divGrossYield).toFixed(2).replace('.', ',')} % p.a. · Geschützte Untergrenze: ${fmtEur(Number(state.depotTargetEnd) || 0)} (${Number(state.depotTargetReal) ? 'Kaufkraft heute' : 'nominal'}).`;

  document.getElementById('avdDetail').textContent =
    `AVD-Kapital bei ${state.avdStart}: ${fmtEur(cur.avdCap)} (Zulagen: ${fmtEur(cur.totalSubsidies)})` +
    (cur.avdLumpNet > 0 ? ` · Einmalentnahme netto ins Depot: ${fmtEur(cur.avdLumpNet)}` : '') +
    ` · Brutto-Auszahlplan (${state.avdStart}–${state.avdEnd}): ${fmtEur(cur.avdMonthlyGross)}/M.`;

  const bridgeRows = cur.rows.filter((r) => r.age >= cur.serviceEnd && r.age <= Math.max(cur.benefitStartA + 3, cur.serviceEnd + 10));
  document.getElementById('bridgeTitle').textContent = cur.pathId === 'A' ? 'Ruhestands-Start & PKV-Verlauf (Weg A)' : `Brückenjahre ${cur.serviceEnd}–${cur.benefitStartA} & Start (Weg ${cur.pathId})`;
  document.getElementById('bridgeKpis').innerHTML = `
    <div class="kpi"><div class="lbl">Arbeitsende Ralf</div><div class="val">${cur.serviceEnd} J.</div></div>
    <div class="kpi"><div class="lbl">Leistungsbeginn Ralf</div><div class="val">${cur.benefitStartA} J.</div></div>
    <div class="kpi"><div class="lbl">PKV bei ${cur.serviceEnd}</div><div class="val bad">−${fmtEur(cur.at(cur.serviceEnd).pkv)}</div></div>
  `;
  document.getElementById('bridgeTbl').innerHTML =
    '<thead><tr><th>Alter</th><th>Vor PKV</th><th>PKV</th><th>Netto</th><th>Ziel</th><th>Delta / Gesp.</th><th>Depot</th></tr></thead><tbody>' +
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

function renderPresets(){
  const box = document.getElementById('presetList');
  if (!box) return;
  let presets = {};
  try { presets = JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}'); } catch {}
  const names = Object.keys(presets);
  if (!names.length){
    box.innerHTML = '<div class="note" style="margin:0">Noch keine Szenarien gespeichert.</div>';
    return;
  }
  box.innerHTML = names.map((n) => `
    <div class="preset-item">
      <span><strong>${n}</strong></span>
      <div class="row" style="gap:6px">
        <button class="btn sec" data-load-preset="${n}" style="padding:4px 10px;font-size:12px">Laden</button>
        <button class="btn dan" data-del-preset="${n}" style="padding:4px 10px;font-size:12px">×</button>
      </div>
    </div>`).join('');
  box.querySelectorAll('[data-load-preset]').forEach((b) => {
    b.onclick = () => {
      state = { ...DEFAULTS, ...presets[b.dataset.loadPreset] };
      saveState(); syncInputsFromState(); renderRatesList(); render();
    };
  });
  box.querySelectorAll('[data-del-preset]').forEach((b) => {
    b.onclick = () => {
      delete presets[b.dataset.delPreset];
      localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
      renderPresets();
    };
  });
}

function syncInputsFromState(){
  Object.keys(DEFAULTS).forEach((k) => {
    const el = document.getElementById(k);
    if (!el) return;
    el.value = state[k] === null || state[k] === undefined ? '' : String(state[k]);
  });
  document.querySelectorAll('#pathSeg button').forEach((b) => b.classList.toggle('active', b.dataset.path === state.path));
}

function bindInputs(){
  Object.keys(DEFAULTS).forEach((k) => {
    const el = document.getElementById(k);
    if (!el) return;
    const handler = () => {
      if (el.type === 'number' || el.type === 'range'){
        state[k] = el.value === '' ? '' : Number(el.value);
      } else if (el.tagName === 'SELECT'){
        const num = Number(el.value);
        state[k] = (!Number.isNaN(num) && el.value.trim() !== '' && typeof DEFAULTS[k] === 'number') ? num : el.value;
      } else {
        state[k] = el.value;
      }
      saveState(); render();
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });

  document.querySelectorAll('#pathSeg button').forEach((b) => {
    b.onclick = () => {
      state.path = b.dataset.path;
      document.querySelectorAll('#pathSeg button').forEach((x) => x.classList.toggle('active', x === b));
      saveState(); render();
    };
  });

  document.getElementById('btnRealMode').onclick = () => { state.realView = !state.realView; saveState(); render(); };
  document.getElementById('btnNeedMode').onclick = () => {
    state.withdrawMode = (state.withdrawMode === 'need') ? 'full' : 'need';
    const sel = document.getElementById('withdrawMode');
    if (sel) sel.value = state.withdrawMode;
    saveState(); render();
  };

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

  const dSlider = document.getElementById('donutAgeSlider');
  if (dSlider) dSlider.oninput = () => {
    ui.donutAge = Number(dSlider.value);
    if (cachedSim) renderAnalytics(cachedSim.resA, cachedSim.resB, cachedSim.resC, cachedSim.cur);
  };

  document.querySelectorAll('nav button').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('nav button').forEach((x) => x.classList.remove('active'));
      document.querySelectorAll('main .tab').forEach((t) => t.classList.remove('active'));
      b.classList.add('active');
      document.getElementById('tab-' + b.dataset.tab).classList.add('active');
      if (b.dataset.tab === 'analytics' && cachedSim){
        renderAnalytics(cachedSim.resA, cachedSim.resB, cachedSim.resC, cachedSim.cur);
      }
      window.scrollTo(0, 0);
    };
  });

  document.querySelectorAll('#anaSeg button').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('#anaSeg button').forEach((x) => x.classList.remove('active'));
      document.querySelectorAll('#tab-analytics .subtab').forEach((t) => t.classList.remove('active'));
      b.classList.add('active');
      document.getElementById('sub-' + b.dataset.sub).classList.add('active');
      if (b.dataset.sub === 'charts' && cachedSim){
        renderAnalytics(cachedSim.resA, cachedSim.resB, cachedSim.resC, cachedSim.cur);
      }
    };
  });

  document.getElementById('addRateBtn').onclick = () => {
    const name = document.getElementById('newRateName').value.trim() || 'Rate';
    const amount = Number(document.getElementById('newRateAmt').value);
    const endAge = Number(document.getElementById('newRateEndAge').value);
    if (!amount || !endAge) return;
    if (!Array.isArray(state.fixedExpenses)) state.fixedExpenses = [];
    state.fixedExpenses.push({ name, amount, endAge });
    document.getElementById('newRateName').value = '';
    document.getElementById('newRateAmt').value = '';
    document.getElementById('newRateEndAge').value = '';
    saveState(); renderRatesList(); render();
  };

  document.getElementById('savePresetBtn').onclick = () => {
    const name = document.getElementById('presetName').value.trim();
    if (!name) return;
    let presets = {};
    try { presets = JSON.parse(localStorage.getItem(PRESETS_KEY) || '{}'); } catch {}
    presets[name] = { ...state };
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
    document.getElementById('presetName').value = '';
    renderPresets();
  };

  document.getElementById('exportBtn').onclick = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vorsorge-planer-backup.json';
    a.click();
  };

  document.getElementById('importFile').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(reader.result);
        state = { ...DEFAULTS, ...parsed };
        saveState(); syncInputsFromState(); renderRatesList(); render();
      } catch { alert('Ungültige JSON-Datei.'); }
    };
    reader.readAsText(file);
  };

  document.getElementById('applyQuickBtn').onclick = () => {
    try {
      const parsed = JSON.parse(document.getElementById('quickJson').value);
      state = { ...state, ...parsed };
      saveState(); syncInputsFromState(); renderRatesList(); render();
      document.getElementById('quickJson').value = '';
    } catch { alert('Ungültiges JSON.'); }
  };

  document.getElementById('resetBtn').onclick = () => {
    if (!confirm('Alle Eingaben auf Standardwerte zurücksetzen?')) return;
    state = { ...DEFAULTS, fixedExpenses: [] };
    saveState(); syncInputsFromState(); renderRatesList(); render();
  };

  window.addEventListener('resize', () => { if (cachedSim) render(); });
}

if ('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js?v=7i').catch(() => {});
}

syncInputsFromState();
bindInputs();
renderRatesList();
renderPresets();
render();
