# AI Dev-Productivity & Realised-Benefit Tracker: seat adoption and lines of code do not prove an AI coding rollout paid off

Status: 100% local Python tracker, ₹0 API cost, no external calls. EXAMPLE synthetic data only: every team, hour, rate, and dollar figure below is fictional, using an EXAMPLE $65/hr blended rate, with no real employer data. Official verified final run: `20261227-233307_productivity.json` (27 Dec 2026, 11:33 PM IST), 8/8 scenarios PASS in 185.8 ms total.

The one idea: High seat adoption and more lines of code can mask slower reviews and higher rework. This tracker compares a baseline period against an AI-assisted period and returns one realised-benefit verdict: SCALE, FIX_BOTTLENECK, or PAUSE_OR_CUT. Vanity metrics (seat adoption % and lines-of-code change) are printed for visibility and never decide the verdict.

## In my own words

High seat adoption and more lines of code can look like a win while review queues and rework quietly erase the time AI saved. I built a local tracker that compares a baseline period against an AI-assisted period and returns one verdict: scale, fix the bottleneck, or pause or cut. Instead of vanity adoption metrics, it decides from net realised hours, the monthly value left after review, rework, and license cost, and how quickly enablement pays back. Across 8 team profiles it returned the expected verdict 8 of 8 times in 185.8 ms at ₹0 API cost, telling healthy squads to scale, flagging code-flood review queues and slow payback to fix first, and cutting shelfware or hidden negative net hours. All 8 profiles are synthetic EXAMPLE data valued at an EXAMPLE $65/hr blended rate, proving the decision model cleanly without using any real employer data.

## Verdict rules (approved 27 Dec 2026)

Checked in this exact order:

1. **PAUSE_OR_CUT** if net monthly value is <= $0, or escaped defects rose > +2.0 pp, or rework rose > +5.0 pp, or PR cycle time got slower (> 0%).
2. **SCALE** only if net monthly value > $0, realised ROI >= 2.0x, payback <= 6 months, PR cycle time improved >= 15% (delta <= -15%), review wait rose < +25%, rework delta <= +2.0 pp, and escaped-defect delta <= +1.0 pp.
3. **FIX_BOTTLENECK** otherwise: positive net monthly value, but review wait rose >= +25%, or rework rose above +2.0 pp and up to +5.0 pp, or payback > 6 months, or realised ROI is under 2.0x, or cycle-time gain is under 15%.

## Official verified final run (27 Dec 2026, EXAMPLE synthetic data)

**EXAMPLE synthetic data ($65/hr EXAMPLE blended rate)**

Run `20261227-233307_productivity.json` (27 Dec 2026, 11:33 PM IST), 8/8 scenarios PASS, exit code 0, 185.8 ms total, ₹0 API cost, deterministic across repeat runs.

| ID | Team | Cycle | Review wait | Rework | Defects | Net h/dev | Net $/mo | ROI | Payback | Verdict | Result |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `t01` | Healthy mature squad (EXAMPLE) | -25% | +5% | 0 pp | 0 pp | 3.5 | $3,250 | 3.5x | 2.0 mo | `SCALE` | PASS |
| `t02` | Code-flood review bottleneck (EXAMPLE; adoption 90%, LOC +45%) | -4% | +60% | 0 pp | 0 pp | 3.0 | $4,050 | 3.25x | 2.0 mo | `FIX_BOTTLENECK` | PASS |
| `t03` | Quality regression / AI slop (EXAMPLE) | -20% | +25% | +8 pp | +4 pp | -1.0 | -$2,800 | -0.87x | n/a | `PAUSE_OR_CUT` | PASS |
| `t04` | Shelfware / license bloat (EXAMPLE; adoption 20%) | -3% | +2.5% | 0 pp | 0 pp | 0.5 | -$6,700 | 0.16x | n/a | `PAUSE_OR_CUT` | PASS |
| `t05` | Marginal ROI (EXAMPLE) | -8% | +8% | 0 pp | 0 pp | 1.3 | $390 | 1.3x | 2.0 mo | `FIX_BOTTLENECK` | PASS |
| `t06` | High onboarding cost, slow payback (EXAMPLE) | -20% | +10% | 0 pp | 0 pp | 4.0 | $3,900 | 2.5x | 9.0 mo | `FIX_BOTTLENECK` | PASS |
| `t07` | Disciplined 10-dev team, small spend (EXAMPLE) | -18% | +4% | 0 pp | 0 pp | 4.0 | $1,950 | 4.0x | 1.5 mo | `SCALE` | PASS |
| `t08` | Hidden negative net hours (EXAMPLE; gross coding saved 10 h/dev) | -22% | +50% | +4 pp | +2 pp | -1.5 | -$3,150 | -1.63x | n/a | `PAUSE_OR_CUT` | PASS |

## Plain-English glossary

- **Cycle time:** median hours from opening a pull request to merging it. A negative change means faster delivery.
- **Review wait:** median hours from opening a pull request to the first review. A large rise means reviewers are backed up by extra PRs.
- **Rework rate:** share of merged pull requests reverted or patched within 14 days, reported as a percentage-point (pp) change.
- **Escaped defects:** production or QA defects per merged pull request, also reported as a percentage-point (pp) change.
- **Net realised hours:** gross coding hours saved minus extra review hours minus extra rework and bug-fix hours, per developer per month. This can be negative even when gross coding time saved looks large.
- **Net monthly value:** team net hours (net hours per developer times number of developers) times the EXAMPLE $65/hr blended rate, minus monthly AI tool spend.
- **Realised ROI:** dollar value of team net hours divided by monthly AI tool spend.
- **Payback:** one-time onboarding and enablement cost divided by positive net monthly value (not applicable when net monthly value is zero or negative).
- **Vanity metrics:** seat adoption percentage and lines-of-code change. Printed alongside the verdict, never used to pass or fail a squad.

## Honest limits

- **Synthetic EXAMPLE data only:** All 8 team profiles and the $65/hr blended engineering rate are fictional EXAMPLE inputs created to verify the decision rules without using any real employer data.
- **Single blended rate and clean inputs:** Real rollouts vary by role, repo, and team maturity, and need reliable Git/issue telemetry rather than self-reported time estimates.
- **Local rule engine:** Proves the deterministic verdict logic locally in Python before plugging into live engineering telemetry.
