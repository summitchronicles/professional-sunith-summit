/* Node unit tests for calc.js (v3). Run: node test-calc.js */
'use strict';
var C = require('../src/lib/calc.cjs');
var passed = 0, failed = 0;
function check(name, actual, expected) {
  var ok = (typeof expected === 'number' && typeof actual === 'number')
    ? Math.abs(actual - expected) < 1e-9
    : actual === expected;
  if (ok) { passed++; console.log('  ok   ' + name); }
  else { failed++; console.log('  FAIL ' + name + '  expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual)); }
}
function truthy(name, cond) { check(name, !!cond, true); }
function section(s) { console.log('\n' + s); }
var D = C.DEFAULTS.INR;
function withD(over) { return Object.assign(Object.assign({}, D), over || {}); }
function preset(id, cur) { return C.calculate(C.presetInput(id, cur || 'INR')); }
var EM = String.fromCharCode(0x2014);

section('1. Default INR example (avoided hire, OpEx)');
var r = C.calculate(D);
check('naive payback 1.7', C.fmtMonths(r.naivePaybackMonths), '1.7');
check('realised monthly saving 3.0', r.realisedMonthlySaving, 3);
check('net monthly cash saving 2.0', r.netMonthlyCashSaving, 2);
check('post-launch payback 5.0', r.postLaunchPaybackMonths, 5);
check('real calendar payback 8.0', r.calendarPaybackMonths, 8);
check('gap months = 8 - 10/6', r.gapMonths, 8 - 10 / 6);
check('live months in year 1 = 9', r.liveMonthsYear1, 9);
check('year-1 run cost 9', r.year1RunCost, 9);
check('year-1 cash outflow 19', r.year1CashOutflow, 19);
check('year-1 P&L hit (OpEx) 19', r.year1PLHit, 19);
check('year-1 realised savings 27', r.year1RealisedSavings, 27);
check('12-month net cash +8', r.netCash12Months, 8);
check('verdict green', r.verdict, 'green');
check('USD default gives same math', C.calculate(C.DEFAULTS.USD).calendarPaybackMonths, 8);

section('2. Hours saved only (no cash event)');
r = C.calculate(withD({ cashEvent: 'hours_only' }));
check('realised = 0', r.realisedMonthlySaving, 0);
check('calendar payback is null (never)', r.calendarPaybackMonths, null);
check('gap months null when never', r.gapMonths, null);
check('displays Never', C.fmtMonths(r.calendarPaybackMonths), 'Never');
check('reason no_cash_event', r.neverReason, 'no_cash_event');
check('naive still 1.7 (the claim)', C.fmtMonths(r.naivePaybackMonths), '1.7');
check('verdict red', r.verdict, 'red');
check('year-1 realised savings 0', r.year1RealisedSavings, 0);
check('12-month net cash -19', r.netCash12Months, -19);
check('hours_only is not a cash event', C.CASH_EVENTS.hours_only.cash, false);
check('other three cash events are cash', ['avoided_hire', 'vendor_bill', 'revenue_work'].every(function (k) { return C.CASH_EVENTS[k].cash; }), true);

section('3. Run cost >= realised saving');
r = C.calculate(withD({ monthlyRunCost: 3 }));
check('net = 0', r.netMonthlyCashSaving, 0);
check('never pays back (net 0)', r.calendarPaybackMonths, null);
check('reason run_cost_exceeds_saving', r.neverReason, 'run_cost_exceeds_saving');
r = C.calculate(withD({ monthlyRunCost: 4 }));
check('net < 0', r.netMonthlyCashSaving, -1);
check('never pays back (net < 0)', r.calendarPaybackMonths, null);
check('verdict red', r.verdict, 'red');

section('4. CapEx amortisation');
r = C.calculate(withD({ upfrontBuild: 6, monthlyRunCost: 0, monthsToProd: 0, accounting: 'capex', amortYears: 3 }));
check('year-1 cash outflow 6', r.year1CashOutflow, 6);
check('year-1 P&L hit 2', r.year1PLHit, 2);
r = C.calculate(withD({ accounting: 'capex', amortYears: 3 }));
check('default scenario, CapEx: cash outflow unchanged 19', r.year1CashOutflow, 19);
check('default scenario, CapEx: P&L hit 10/3 + 9', r.year1PLHit, 10 / 3 + 9);
check('CapEx does not change payback', r.calendarPaybackMonths, 8);
r = C.calculate(withD({ accounting: 'capex', amortYears: 0 }));
check('amortYears 0 falls back to 3', r.year1BuildPLHit, 10 / 3);
r = C.calculate(withD({ accounting: 'CAPEX', amortYears: 5 }));
check('accounting is case-insensitive, 5 years', r.year1BuildPLHit, 2);
r = C.calculate(withD({ accounting: 'nonsense' }));
check('unknown accounting falls back to opex', r.accounting, 'opex');

section('5. Zero upfront cost');
r = C.calculate(withD({ upfrontBuild: 0 }));
check('naive 0', r.naivePaybackMonths, 0);
check('post-launch 0', r.postLaunchPaybackMonths, 0);
check('calendar = months to launch (3)', r.calendarPaybackMonths, 3);
check('verdict green', r.verdict, 'green');
r = C.calculate(withD({ upfrontBuild: 0, cashEvent: 'hours_only' }));
check('zero upfront but no cash event and run cost > 0: never', r.calendarPaybackMonths, null);

section('6. Months to launch >= 12');
r = C.calculate(withD({ monthsToProd: 12 }));
check('live months 0', r.liveMonthsYear1, 0);
check('year-1 run cost 0', r.year1RunCost, 0);
check('year-1 cash outflow = upfront 10', r.year1CashOutflow, 10);
check('year-1 realised savings 0', r.year1RealisedSavings, 0);
check('12-month net cash -10', r.netCash12Months, -10);
check('calendar 12 + 5 = 17', r.calendarPaybackMonths, 17);
check('verdict amber', r.verdict, 'amber');
r = C.calculate(withD({ monthsToProd: 15 }));
check('15 months: live months 0', r.liveMonthsYear1, 0);
check('15 months: calendar 20', r.calendarPaybackMonths, 20);
check('15 months: verdict red', r.verdict, 'red');

section('7. Verdict boundaries');
r = C.calculate(withD({ upfrontBuild: 16, monthsToProd: 4 }));
check('exactly 12.0 months is green', r.calendarPaybackMonths, 12);
check('12.0 verdict green', r.verdict, 'green');
r = C.calculate(withD({ upfrontBuild: 16.2, monthsToProd: 4 }));
truthy('just over 12 is amber', r.calendarPaybackMonths > 12 && r.verdict === 'amber');
r = C.calculate(withD({ upfrontBuild: 28, monthsToProd: 4 }));
check('exactly 18 months', r.calendarPaybackMonths, 18);
check('18.0 verdict amber', r.verdict, 'amber');
r = C.calculate(withD({ upfrontBuild: 28.2, monthsToProd: 4 }));
check('just over 18 is red', r.verdict, 'red');

section('8. Input hygiene');
r = C.calculate({ upfrontBuild: '10', grossMonthlyValue: '6', realisationRate: '50', monthlyRunCost: '1', monthsToProd: '3', cashEvent: 'avoided_hire' });
check('string inputs parsed', r.calendarPaybackMonths, 8);
r = C.calculate(withD({ upfrontBuild: '', grossMonthlyValue: '' }));
check('empty strings treated as 0 (naive 0)', r.naivePaybackMonths, 0);
r = C.calculate(withD({ upfrontBuild: -5 }));
check('negative upfront clamped to 0', r.inputs.upfrontBuild, 0);
r = C.calculate(withD({ realisationRate: 250 }));
check('rate above 100 clamped to 100', r.inputs.realisationRate, 100);
r = C.calculate(withD({ realisationRate: -10 }));
check('rate below 0 clamped to 0', r.inputs.realisationRate, 0);
check('rate 0 never pays back', r.calendarPaybackMonths, null);
check('rate 0 reason no_realised_value', r.neverReason, 'no_realised_value');
r = C.calculate(withD({ grossMonthlyValue: 0 }));
check('zero claimed value: naive null (build cost > 0)', r.naivePaybackMonths, null);
check('zero claimed value: gap null', r.gapMonths, null);
r = C.calculate(withD({ cashEvent: 'bogus' }));
check('unknown cash event falls back to avoided_hire', r.cashEvent, 'avoided_hire');
r = C.calculate(undefined);
check('undefined input does not throw and is never (nothing to pay back with)', r.calendarPaybackMonths, null);
r = C.calculate({ currency: 'EUR' });
check('unknown currency falls back to INR', r.currency, 'INR');

section('9. Formatting');
check('fmtMonths null is Never', C.fmtMonths(null), 'Never');
check('fmtMonths 8 is 8.0', C.fmtMonths(8), '8.0');
check('fmtMonths 2.25 rounds to 2.3', C.fmtMonths(2.25), '2.3');
check('formatMoney INR', C.formatMoney(10, 'INR'), '₹10L');
check('formatMoney USD', C.formatMoney(1.5, 'USD'), '$1.5K');
check('formatMoney negative', C.formatMoney(-27, 'INR'), '-₹27L');
check('formatMoney zero has no unit', C.formatMoney(0, 'INR'), '₹0');
check('formatMoney rounds to 2 dp', C.formatMoney(21.3333333, 'INR'), '₹21.33L');

section('10. Presets');
check('three presets', C.PRESETS.length, 3);
check('preset ids', C.PRESETS.map(function (p) { return p.id; }).join(','), 'avoided_hire,vendor_tool,copilot_hours');
check('default preset id is avoided_hire', C.DEFAULT_PRESET_ID, 'avoided_hire');
check('preset labels', C.PRESETS.map(function (p) { return p.label; }).join(' | '), 'Build a new AI system to avoid hiring | Replace a paid vendor or support tool | Roll out an internal AI copilot');
function sorted(o) { return JSON.stringify(Object.keys(o).sort().map(function (k) { return [k, o[k]]; })); }
check('default preset matches DEFAULTS.INR numbers when OpEx is passed', sorted(C.presetInput('avoided_hire', 'INR', 'opex')), sorted(D));
check('getPreset unknown returns null', C.getPreset('nope'), null);
check('presetInput unknown id falls back to default preset', C.presetInput('nope', 'INR').upfrontBuild, 10);

r = preset('avoided_hire');
check('hire: upfront 10', r.inputs.upfrontBuild, 10);
check('hire: gross 6', r.inputs.grossMonthlyValue, 6);
check('hire: cash event', r.cashEvent, 'avoided_hire');
check('hire: rate 50', r.inputs.realisationRate, 50);
check('hire: run 1', r.inputs.monthlyRunCost, 1);
check('hire: launch 3', r.inputs.monthsToProd, 3);
check('hire: slide-deck 1.7', C.fmtMonths(r.naivePaybackMonths), '1.7');
check('hire: real 8.0', C.fmtMonths(r.calendarPaybackMonths), '8.0');
check('hire: green', r.verdict, 'green');

r = preset('vendor_tool');
check('vendor: upfront 18', r.inputs.upfrontBuild, 18);
check('vendor: gross 8', r.inputs.grossMonthlyValue, 8);
check('vendor: cash event', r.cashEvent, 'vendor_bill');
check('vendor: rate 75', r.inputs.realisationRate, 75);
check('vendor: run 2', r.inputs.monthlyRunCost, 2);
check('vendor: launch 4', r.inputs.monthsToProd, 4);
check('vendor: realised 6', r.realisedMonthlySaving, 6);
check('vendor: net 4', r.netMonthlyCashSaving, 4);
check('vendor: slide-deck 2.3', C.fmtMonths(r.naivePaybackMonths), '2.3');
check('vendor: real 8.5', C.fmtMonths(r.calendarPaybackMonths), '8.5');
check('vendor: green', r.verdict, 'green');

r = preset('copilot_hours');
check('copilot: upfront 12', r.inputs.upfrontBuild, 12);
check('copilot: gross 5', r.inputs.grossMonthlyValue, 5);
check('copilot: cash event hours_only', r.cashEvent, 'hours_only');
check('copilot: rate 50 (shown but dimmed)', r.inputs.realisationRate, 50);
check('copilot: run 1.5', r.inputs.monthlyRunCost, 1.5);
check('copilot: launch 2', r.inputs.monthsToProd, 2);
check('copilot: slide-deck 2.4', C.fmtMonths(r.naivePaybackMonths), '2.4');
check('copilot: real Never', C.fmtMonths(r.calendarPaybackMonths), 'Never');
check('copilot: red', r.verdict, 'red');
check('copilot: year-1 net cash -27', r.netCash12Months, -27);

check('presetInput keeps USD currency', C.presetInput('vendor_tool', 'USD').currency, 'USD');
check('USD preset has identical payback (labels only)', C.calculate(C.presetInput('vendor_tool', 'USD')).calendarPaybackMonths, 8.5);
check('presetInput bad currency falls back to INR', C.presetInput('vendor_tool', 'XXX').currency, 'INR');
check('presetInput keeps CapEx choice', C.presetInput('vendor_tool', 'INR', 'capex', 5).accounting, 'capex');
check('presetInput keeps amort years', C.presetInput('vendor_tool', 'INR', 'capex', 5).amortYears, 5);
check('presetInput does not mutate preset', (function () { var a = C.presetInput('avoided_hire', 'INR'); a.upfrontBuild = 999; return C.getPreset('avoided_hire').values.upfrontBuild; })(), 10);
check('switching cash event on a preset flips copilot to real payback', C.calculate(Object.assign(C.presetInput('copilot_hours', 'INR'), { cashEvent: 'avoided_hire' })).calendarPaybackMonths, 2 + 12 / (2.5 - 1.5));

section('11. explainGap');
var g = C.explainGap(preset('avoided_hire'));
check('hire: exactly two lines', g.length, 2);
check('hire line 1', g[0], 'Slide deck: ₹10L ÷ ₹6L/mo = 1.7 mo. A CFO counts only 50% of it as cash (₹3L/mo) and takes off ₹1L/mo to run it, leaving ₹2L/mo.');
check('hire line 2', g[1], 'Nothing is saved for the first 3 months while it is built, then ₹10L ÷ ₹2L/mo = 5.0 mo more: 3 + 5.0 = 8.0 mo from day one.');
g = C.explainGap(preset('vendor_tool'));
check('vendor line 1 names 75% and ₹6L', g[0].indexOf('75% of it as cash (₹6L/mo)') > -1 && g[0].indexOf('₹2L/mo to run it, leaving ₹4L/mo') > -1, true);
check('vendor line 2 names 4 months and 8.5', g[1].indexOf('first 4 months') > -1 && g[1].indexOf('4 + 4.5 = 8.5 mo') > -1, true);
g = C.explainGap(preset('copilot_hours'));
check('copilot: two lines', g.length, 2);
truthy('copilot line 1 says none of the ₹5L/mo reaches the budget', g[0].indexOf('none of the ₹5L/mo reaches the budget') > -1);
truthy('copilot line 1 names slide deck 2.4', g[0].indexOf('₹12L ÷ ₹5L/mo = 2.4 mo') > -1);
check('copilot line 2', g[1], 'Meanwhile ₹12L leaves the bank upfront and ₹1.5L/mo once live, so the first 12 months end at -₹27L net cash.');
g = C.explainGap(C.calculate(Object.assign(C.presetInput('avoided_hire', 'USD'), { monthlyRunCost: 4 })));
truthy('run cost >= saving: names net negative', g[0].indexOf('leaving -$1K/mo') > -1);
truthy('run cost >= saving: never recovered', g[1].indexOf('never recovered') > -1);
g = C.explainGap(C.calculate(withD({ realisationRate: 100, monthlyRunCost: 0, monthsToProd: 0 })));
truthy('100% rate: counts all of it as cash', g[0].indexOf('counts all of it as cash (₹6L/mo)') > -1);
truthy('no run cost: says so', g[0].indexOf('there is no run cost') > -1);
check('zero launch months line 2', g[1], 'It is live from day one, so ₹10L ÷ ₹6L/mo = 1.7 mo from day one.');
g = C.explainGap(C.calculate(withD({ monthsToProd: 1 })));
truthy('1 month uses singular', g[1].indexOf('first 1 month while') > -1);
g = C.explainGap(C.calculate(withD({ cashEvent: 'hours_only', monthlyRunCost: 0 })));
truthy('hours only with no run cost', g[1].indexOf('nothing comes back') > -1 && g[1].indexOf('-₹10L net cash') > -1);
g = C.explainGap(C.calculate(withD({ grossMonthlyValue: 0 })));
check('zero claim: two lines', g.length, 2);
truthy('zero claim: explains', g[0].indexOf('claims ₹0/mo') > -1 && g[1].indexOf('Step 1') > -1);
g = C.explainGap(C.calculate(withD({ realisationRate: 0 })));
truthy('rate 0: names 0% and ₹0/mo', g[0].indexOf('only 0% of it as cash (₹0/mo)') > -1);
g = C.explainGap(C.calculate(withD({ currency: 'USD' })));
truthy('USD labels', g[0].indexOf('$10K ÷ $6K/mo') > -1 && g[0].indexOf('₹') === -1);

section('12. No em dashes in any generated copy');
var texts = [];
C.PRESETS.forEach(function (p) { texts.push(p.label, p.classification, p.summary); C.explainGap(preset(p.id)).forEach(function (t) { texts.push(t); }); texts.push(preset(p.id).verdictText); });
[C.calculate(D), C.calculate(withD({ monthlyRunCost: 4 })), C.calculate(withD({ monthsToProd: 15 })), C.calculate(withD({ upfrontBuild: 9, monthsToProd: 8 })), C.calculate(withD({ realisationRate: 0 }))].forEach(function (x) { texts.push(x.verdictText); C.explainGap(x).forEach(function (t) { texts.push(t); }); });
Object.keys(C.CASH_EVENTS).forEach(function (k) { texts.push(C.CASH_EVENTS[k].label); });
check('no em dash character in ' + texts.length + ' strings', texts.filter(function (t) { return t.indexOf(EM) > -1; }).length, 0);

section('13. v3 scenario metadata');
var EXPECT = {
  avoided_hire: { cls: 'Development · Often CapEx-eligible', acct: 'capex', sumStart: 'Building a new internal product or workflow.' },
  vendor_tool: { cls: 'Tool replacement · Usually OpEx', acct: 'opex', sumStart: 'Cutting an existing vendor contract or support spend.' },
  copilot_hours: { cls: 'Productivity · OpEx', acct: 'opex', sumStart: 'Giving a team AI seats to save hours each week.' }
};
Object.keys(EXPECT).forEach(function (id) {
  var p = C.getPreset(id);
  check(id + ': classification pill', p.classification, EXPECT[id].cls);
  check(id + ': default accounting', p.accounting, EXPECT[id].acct);
  truthy(id + ': summary starts as specified', p.summary.indexOf(EXPECT[id].sumStart) === 0);
  check(id + ': presetInput uses scenario accounting by default', C.presetInput(id, 'INR').accounting, EXPECT[id].acct);
});
check('hire scenario loads as CapEx, 3 years', C.presetInput('avoided_hire', 'INR').amortYears, 3);
check('hire scenario can be overridden to OpEx', C.presetInput('avoided_hire', 'INR', 'opex').accounting, 'opex');
check('vendor scenario can be overridden to CapEx', C.presetInput('vendor_tool', 'INR', 'capex').accounting, 'capex');
r = preset('avoided_hire');
check('hire (CapEx): payback still 8.0', C.fmtMonths(r.calendarPaybackMonths), '8.0');
check('hire (CapEx): cash outflow still 19', r.year1CashOutflow, 19);
check('hire (CapEx): P&L hit 10/3 + 9', r.year1PLHit, 10 / 3 + 9);
check('hire (CapEx): accounting reported', r.accounting, 'capex');
check('hire (CapEx) vs OpEx: same payback', C.calculate(C.presetInput('avoided_hire', 'INR', 'opex')).calendarPaybackMonths, r.calendarPaybackMonths);
check('vendor (OpEx): P&L hit 18 + 2 x 8', preset('vendor_tool').year1PLHit, 34);
check('copilot (OpEx): P&L hit 12 + 1.5 x 10', preset('copilot_hours').year1PLHit, 27);
check('cash event labels', Object.keys(C.CASH_EVENTS).map(function (k) { return C.CASH_EVENTS[k].label; }).join(' | '), 'Avoided hire | Lower vendor bill | New revenue work | Hours saved only (no cash event)');
check('every scenario string has no ASCII double dash', C.PRESETS.every(function (p) { return (p.summary + p.classification + p.label).indexOf('--') === -1; }), true);

section('14. barModel (Step 3 comparison bars)');
var bm = C.barModel(preset('avoided_hire'));
check('hire: axis 12', bm.axisMax, 12);
check('hire: not never', bm.never, false);
check('hire: slide bar 1.7/12', bm.slidePct, (10 / 6) / 12 * 100);
check('hire: build wait 3 mo', bm.waitMonths, 3);
check('hire: post-launch 5 mo', bm.postMonths, 5);
check('hire: wait pct 25', bm.waitPct, 25);
check('hire: wait + post = real payback pct', bm.waitPct + bm.postPct, 8 / 12 * 100);
bm = C.barModel(preset('vendor_tool'));
check('vendor: wait 4', bm.waitMonths, 4);
check('vendor: post 4.5', bm.postMonths, 4.5);
bm = C.barModel(preset('copilot_hours'));
check('copilot: never', bm.never, true);
check('copilot: no wait or post', bm.waitPct + bm.postPct, 0);
check('copilot: slide bar still drawn 2.4/12', bm.slidePct, 12 / 5 / 12 * 100);
check('copilot: months null', bm.waitMonths, null);
bm = C.barModel(C.calculate(withD({ upfrontBuild: 40 })));
check('long payback: real 23 mo, axis grows to 24', bm.axisMax, 24);
check('long payback: segments fit inside 100%', bm.waitPct + bm.postPct <= 100, true);
bm = C.barModel(C.calculate(withD({ monthsToProd: 0 })));
check('zero launch months: no wait segment', bm.waitPct, 0);
bm = C.barModel(C.calculate(withD({ grossMonthlyValue: 0 })));
check('no claim: slide bar 0', bm.slidePct, 0);

section('15. Plain-language checks on scenario copy');
C.PRESETS.forEach(function (p) {
  truthy(p.id + ': summary is one to two sentences', p.summary.split('. ').length <= 2);
  truthy(p.id + ': summary under 190 characters', p.summary.length < 190);
});
truthy('hire summary says cash leaves on day one', C.getPreset('avoided_hire').summary.indexOf('cash still leaves the bank on day one') > -1);
truthy('vendor summary says savings count once contract ends', C.getPreset('vendor_tool').summary.indexOf('actually ends') > -1);

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exit(failed ? 1 : 0);
