/*
 * AI ROI & Payback Calculator v3: pure calculation module.
 * Works in the browser (global ROICalc) and in Node (module.exports).
 * All money values are in one display unit: INR lakh (₹L) or USD thousand ($K).
 * No currency conversion happens; the toggle only changes labels.
 *
 * v2 added PRESETS, explainGap(result) (the live "why the gap happened" readout)
 * and gapMonths. v3 adds scenario metadata to PRESETS (classification, accounting,
 * summary) and barModel(result), the geometry of the Step 3 comparison bars.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ROICalc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CASH_EVENTS = {
    avoided_hire:   { label: 'Avoided hire',                     cash: true },
    vendor_bill:    { label: 'Lower vendor bill',                cash: true },
    revenue_work:   { label: 'New revenue work',                 cash: true },
    hours_only:     { label: 'Hours saved only (no cash event)', cash: false }
  };

  var DEFAULTS = {
    INR: { currency: 'INR', cashEvent: 'avoided_hire', upfrontBuild: 10, monthlyRunCost: 1, monthsToProd: 3, grossMonthlyValue: 6, realisationRate: 50, accounting: 'opex', amortYears: 3 },
    USD: { currency: 'USD', cashEvent: 'avoided_hire', upfrontBuild: 10, monthlyRunCost: 1, monthsToProd: 3, grossMonthlyValue: 6, realisationRate: 50, accounting: 'opex', amortYears: 3 }
  };

  var CURRENCIES = {
    INR: { symbol: '₹', unit: 'L', name: 'INR (₹ Lakhs)' },
    USD: { symbol: '$', unit: 'K', name: 'USD ($K)' }
  };

  /* Three EXAMPLE scenarios. Values are in the display unit (₹L or $K).
   * classification: how Finance usually labels the work. accounting: the default
   * OpEx / CapEx treatment loaded with the scenario (it never changes cash payback). */
  var PRESETS = [
    { id: 'avoided_hire', label: 'Build a new AI system to avoid hiring',
      classification: 'Development · Often CapEx-eligible',
      accounting: 'capex',
      summary: 'Building a new internal product or workflow. Finance may spread the build cost over 3 years on the P&L, though cash still leaves the bank on day one.',
      values: { upfrontBuild: 10, grossMonthlyValue: 6, cashEvent: 'avoided_hire', realisationRate: 50, monthlyRunCost: 1, monthsToProd: 3 } },
    { id: 'vendor_tool', label: 'Replace a paid vendor or support tool',
      classification: 'Tool replacement · Usually OpEx',
      accounting: 'opex',
      summary: "Cutting an existing vendor contract or support spend. Costs hit this year's P&L directly, and savings only count once the old contract actually ends.",
      values: { upfrontBuild: 18, grossMonthlyValue: 8, cashEvent: 'vendor_bill', realisationRate: 75, monthlyRunCost: 2, monthsToProd: 4 } },
    { id: 'copilot_hours', label: 'Roll out an internal AI copilot',
      classification: 'Productivity · OpEx',
      accounting: 'opex',
      summary: 'Giving a team AI seats to save hours each week. Treated as ongoing OpEx, and the hardest case to defend unless those saved hours cut spend or earn revenue.',
      values: { upfrontBuild: 12, grossMonthlyValue: 5, cashEvent: 'hours_only', realisationRate: 50, monthlyRunCost: 1.5, monthsToProd: 2 } }
  ];

  var DEFAULT_PRESET_ID = 'avoided_hire';

  function getPreset(id) {
    for (var i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  /* Full calculator input for a preset: preset values plus currency and accounting.
   * If accounting is not passed, the scenario's own default treatment is used. */
  function presetInput(id, currency, accounting, amortYears) {
    var p = getPreset(id) || getPreset(DEFAULT_PRESET_ID);
    var out = {};
    for (var k in p.values) out[k] = p.values[k];
    out.currency = CURRENCIES[currency] ? currency : 'INR';
    var acct = accounting === undefined || accounting === null ? p.accounting : accounting;
    out.accounting = acct === 'capex' ? 'capex' : 'opex';
    out.amortYears = amortYears > 0 ? amortYears : 3;
    return out;
  }

  function num(v, fallback) {
    var n = typeof v === 'string' ? parseFloat(v) : v;
    return (typeof n === 'number' && isFinite(n)) ? n : (fallback || 0);
  }
  function nonNeg(v) { return Math.max(0, num(v, 0)); }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  /*
   * Formulas (t = months to launch):
   *   naive payback            = upfront / gross            (what the pitch usually shows)
   *   realised monthly saving  = gross * realisation%       (0 if no cash event)
   *   net monthly cash saving  = realised - monthly run cost
   *   post-launch payback      = upfront / net              (only if net > 0)
   *   real calendar payback    = t + post-launch payback
   *   gap                      = real calendar payback - naive payback
   *   live months in year 1    = max(0, 12 - t)             (run cost and savings start once live)
   *   year-1 run cost          = monthly run cost * live months in year 1
   *   year-1 cash outflow      = upfront + year-1 run cost  (same for OpEx and CapEx)
   *   year-1 P&L build hit     = upfront (OpEx) or upfront / amortYears (CapEx)
   *   year-1 P&L hit           = year-1 P&L build hit + year-1 run cost
   *   year-1 realised savings  = realised monthly saving * live months in year 1
   *   12-month net cash        = year-1 realised savings - year-1 cash outflow
   *   verdict: green <= 12 mo, amber <= 18 mo, red > 18 mo or never.
   * Payback of null means "Never pays back".
   */
  function calculate(input) {
    input = input || {};
    var currency = CURRENCIES[input.currency] ? input.currency : 'INR';
    var cashEvent = CASH_EVENTS[input.cashEvent] ? input.cashEvent : 'avoided_hire';
    var hasCashEvent = CASH_EVENTS[cashEvent].cash;
    var accounting = String(input.accounting || 'opex').toLowerCase() === 'capex' ? 'capex' : 'opex';

    var upfront = nonNeg(input.upfrontBuild);
    var run = nonNeg(input.monthlyRunCost);
    var t = nonNeg(input.monthsToProd);
    var gross = nonNeg(input.grossMonthlyValue);
    var rate = clamp(num(input.realisationRate, 0), 0, 100);
    var amortYears = num(input.amortYears, 3);
    if (!(amortYears > 0)) amortYears = 3;

    var naive = gross > 0 ? upfront / gross : (upfront === 0 ? 0 : null);

    var realised = hasCashEvent ? gross * rate / 100 : 0;
    var net = realised - run;

    var postLaunch, calendar, neverReason = null;
    if (net > 0) {
      postLaunch = upfront / net;
      calendar = t + postLaunch;
    } else {
      postLaunch = null;
      calendar = null;
      if (!hasCashEvent) neverReason = 'no_cash_event';
      else if (realised <= 0) neverReason = 'no_realised_value';
      else neverReason = 'run_cost_exceeds_saving';
    }

    var liveMonths = Math.max(0, 12 - t);
    var year1RunCost = run * liveMonths;
    var year1CashOutflow = upfront + year1RunCost;
    var year1BuildPLHit = accounting === 'capex' ? upfront / amortYears : upfront;
    var year1PLHit = year1BuildPLHit + year1RunCost;
    var year1RealisedSavings = realised * liveMonths;
    var netCash12 = year1RealisedSavings - year1CashOutflow;

    var verdict, verdictText;
    if (calendar === null) {
      verdict = 'red';
      verdictText = neverReason === 'no_cash_event'
        ? 'Never pays back: the hours saved have no cash event behind them.'
        : neverReason === 'no_realised_value'
          ? 'Never pays back: no realised cash saving is claimed.'
          : 'Never pays back: monthly run cost is at least as large as the realised saving.';
    } else if (calendar <= 12) {
      verdict = 'green';
      verdictText = 'Pays back in ' + fmtMonths(calendar) + ' months from day one, inside the first year.';
    } else if (calendar <= 18) {
      verdict = 'amber';
      verdictText = 'Pays back in ' + fmtMonths(calendar) + ' months from day one, in year two. Expect questions on risk.';
    } else {
      verdict = 'red';
      verdictText = 'Pays back in ' + fmtMonths(calendar) + ' months from day one, beyond 18 months.';
    }

    return {
      currency: currency,
      cashEvent: cashEvent,
      hasCashEvent: hasCashEvent,
      accounting: accounting,
      amortYears: amortYears,
      inputs: { upfrontBuild: upfront, monthlyRunCost: run, monthsToProd: t, grossMonthlyValue: gross, realisationRate: rate },
      naivePaybackMonths: naive === null ? null : naive,
      realisedMonthlySaving: realised,
      netMonthlyCashSaving: net,
      postLaunchPaybackMonths: postLaunch === null ? null : postLaunch,
      calendarPaybackMonths: calendar === null ? null : calendar,
      gapMonths: (calendar === null || naive === null) ? null : calendar - naive,
      paysBack: calendar !== null,
      neverReason: neverReason,
      liveMonthsYear1: liveMonths,
      year1RunCost: year1RunCost,
      year1CashOutflow: year1CashOutflow,
      year1BuildPLHit: year1BuildPLHit,
      year1PLHit: year1PLHit,
      year1RealisedSavings: year1RealisedSavings,
      netCash12Months: netCash12,
      verdict: verdict,
      verdictText: verdictText
    };
  }

  function fmtMonths(m) {
    if (m === null || m === undefined) return 'Never';
    return (Math.round(m * 10) / 10).toFixed(1);
  }

  function formatMoney(v, currency) {
    var c = CURRENCIES[currency] || CURRENCIES.INR;
    var sign = v < 0 ? '-' : '';
    var a = Math.abs(v);
    var s = (Math.round(a * 100) / 100).toString();
    if (s === '0') return c.symbol + '0';
    return sign + c.symbol + s + c.unit;
  }

  function monthWord(n) {
    var s = (Math.round(n * 10) / 10).toString();
    return s + (s === '1' ? ' month' : ' months');
  }

  /*
   * explainGap(result): the live two-line teaching readout.
   * Takes the object returned by calculate() and returns exactly two plain-English
   * strings that name the numbers driving the difference between slide-deck payback
   * and real calendar payback. No jargon, no em dashes.
   */
  function explainGap(r) {
    var cur = r.currency;
    var i = r.inputs;
    var m = function (v) { return formatMoney(v, cur); };
    var up = m(i.upfrontBuild);
    var claim = m(i.grossMonthlyValue) + '/mo';
    var run = m(i.monthlyRunCost) + '/mo';
    var pct = (Math.round(i.realisationRate * 10) / 10) + '%';
    var naiveTxt = r.naivePaybackMonths === null ? 'no payback' : fmtMonths(r.naivePaybackMonths) + ' mo';
    var pitch;
    if (i.grossMonthlyValue === 0) {
      return [
        'The pitch claims ' + claim + ' of value, so there is nothing to pay back the ' + up + ' build.',
        'Enter a gross monthly value in Step 1 to see how a CFO would discount it.'
      ];
    }
    pitch = 'Slide deck: ' + up + ' ÷ ' + claim + ' = ' + naiveTxt + '.';

    if (!r.hasCashEvent) {
      return [
        pitch + ' With hours saved only, none of the ' + claim + ' reaches the budget, because the same people still cost the same.',
        i.monthlyRunCost > 0 && r.liveMonthsYear1 > 0
          ? 'Meanwhile ' + up + ' leaves the bank upfront and ' + run + ' once live, so the first 12 months end at ' + m(r.netCash12Months) + ' net cash.'
          : 'Meanwhile ' + up + ' leaves the bank upfront and nothing comes back, so the first 12 months end at ' + m(r.netCash12Months) + ' net cash.'
      ];
    }

    var cashPart = i.realisationRate >= 100
      ? 'A CFO counts all of it as cash (' + m(r.realisedMonthlySaving) + '/mo)'
      : 'A CFO counts only ' + pct + ' of it as cash (' + m(r.realisedMonthlySaving) + '/mo)';
    var runPart = i.monthlyRunCost > 0
      ? ' and takes off ' + run + ' to run it, leaving ' + m(r.netMonthlyCashSaving) + '/mo.'
      : ', and there is no run cost, so the net is ' + m(r.netMonthlyCashSaving) + '/mo.';
    var line1 = pitch + ' ' + cashPart + runPart;

    if (!r.paysBack) {
      return [
        line1,
        'With nothing positive left each month, the ' + up + ' build is never recovered, and the first 12 months end at ' + m(r.netCash12Months) + ' net cash.'
      ];
    }

    var line2;
    if (i.monthsToProd > 0) {
      line2 = 'Nothing is saved for the first ' + monthWord(i.monthsToProd) + ' while it is built, then ' + up + ' ÷ ' + m(r.netMonthlyCashSaving) + '/mo = ' + fmtMonths(r.postLaunchPaybackMonths) + ' mo more: ' + (Math.round(i.monthsToProd * 10) / 10) + ' + ' + fmtMonths(r.postLaunchPaybackMonths) + ' = ' + fmtMonths(r.calendarPaybackMonths) + ' mo from day one.';
    } else {
      line2 = 'It is live from day one, so ' + up + ' ÷ ' + m(r.netMonthlyCashSaving) + '/mo = ' + fmtMonths(r.calendarPaybackMonths) + ' mo from day one.';
    }
    return [line1, line2];
  }

  /*
   * barModel(result): geometry for the Step 3 comparison bars, as percentages of an
   * axis that is at least 12 months and grows in steps of 6 months when needed.
   * Row 1 is the slide-deck payback. Row 2 is real calendar payback, split into the
   * build wait and the post-launch payback. When real payback is never, never is true
   * and the second row is a single full-width "no cash payback" bar.
   */
  function barModel(r) {
    var naive = r.naivePaybackMonths;
    var cal = r.calendarPaybackMonths;
    var axisMax = Math.max(12, Math.ceil(Math.max(naive || 0, cal || 0) / 6) * 6);
    var t = r.inputs.monthsToProd;
    var never = cal === null;
    return {
      axisMax: axisMax,
      never: never,
      slidePct: naive === null ? 0 : naive / axisMax * 100,
      waitPct: never ? 0 : Math.min(t, cal) / axisMax * 100,
      postPct: never ? 0 : (cal - Math.min(t, cal)) / axisMax * 100,
      waitMonths: never ? null : Math.min(t, cal),
      postMonths: never ? null : cal - Math.min(t, cal)
    };
  }

  return {
    CASH_EVENTS: CASH_EVENTS,
    DEFAULTS: DEFAULTS,
    CURRENCIES: CURRENCIES,
    PRESETS: PRESETS,
    DEFAULT_PRESET_ID: DEFAULT_PRESET_ID,
    getPreset: getPreset,
    presetInput: presetInput,
    calculate: calculate,
    explainGap: explainGap,
    barModel: barModel,
    fmtMonths: fmtMonths,
    formatMoney: formatMoney
  };
});
