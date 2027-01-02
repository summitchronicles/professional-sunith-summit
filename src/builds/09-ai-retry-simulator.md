# AI Cost-and-Retry Simulator: a short outage on a shared AI key can last much longer if every app retries at the same moment

Status: 100% local Python standard library simulator, ₹0 API cost, no external calls. Every number on this page is an EXAMPLE value, not a measurement and not a real provider limit or price. Teaching assumption: every 20 rejected (HTTP 429) attempts in one second remove 1 capacity slot from the next second only; this is a teaching assumption, not a claim about any provider. Official verified final run: `20270102-193038_simulator_official.json` (2 Jan 2027, 7:30 PM IST), 5/5 scenarios PASS, 5/5 comparison checks, 6/6 sanity checks, 76.7 ms, ₹0 API cost.

The one idea: A short AI provider outage on a shared key with a per-second call limit can turn into a longer outage, and retries have a rupee cost. This local simulator shows that path with EXAMPLE numbers. Live and batch lanes are discussed on [Build 05](/tools/dpdp-resilient-pipeline/).

## In my own words

I built a small simulator to see how apps sharing one AI key recover after a 10-second outage (EXAMPLE numbers). Best case: 800 failed calls ÷ 20 spare calls a second = 40 seconds. When every app retries on the same 2-second timer, recovery takes 122 seconds. Random wait times spread the calls out, so the shared capacity doesn't get eaten up, and recovery drops to 54 seconds. My rule: spread retries out, cap the attempts, and serve live customers first.

## Default EXAMPLE setup

**EXAMPLE values only**

Inputs: calls-per-second limit, normal load, outage length, retry style, retry cap, and ₹ per billed call. Outputs: recovery time, failed calls, total attempts, extra ₹ from retries, and cost per answered call.

| Input | EXAMPLE value |
|---|---|
| Calls-per-second limit | 100 calls/s |
| Normal load | 80 calls/s |
| Outage length | 10 s (800 unanswered calls) |
| ₹ per billed call | ₹0.50 |
| Seed | 7 |
| Live share (s05) | 40 calls/s |

Retry style and retry cap change by scenario.

## Scenarios (approved 2 Jan 2027)

1. **s01:** Ideal central queue, the 40-second baseline.
2. **s02:** Every app retries every 2 seconds, no cap.
3. **s03:** Random delay with exponential backoff (windows 2, 4, 8, 8... s), no cap.
4. **s04:** Random delay with at most 6 attempts per call.
5. **s05:** Live customer calls served before batch calls. Live and batch lanes are covered on [Build 05](/tools/dpdp-resilient-pipeline/).

## How a call moves through the simulator

1. **Outage:** The provider answers nothing for the EXAMPLE outage. Unanswered calls wait.
2. **Retries:** Apps send failed calls again, on a fixed timer, with a random delay, or under a retry cap.
3. **Capacity available?** Each second the shared key can take the EXAMPLE calls-per-second limit. Spare room is the limit minus normal load.
4. **Answered:** If a slot is free, the call is answered.
5. **Rejected:** If no slot is free, the call gets HTTP 429. Every 20 rejected attempts in one second remove 1 capacity slot from the next second only. This is a teaching assumption, not a claim about any provider.
6. **Retry under cap:** If attempts remain, the call waits and tries again.
7. **Fail at cap:** If the retry cap is reached, the call is dropped and counted as failed.

The flow is outage, then retries, then a capacity check: answered, or rejected and wasting next-second capacity, then retry under the cap, or fail at the cap.

## Official verified final run (2 Jan 2027, EXAMPLE)

**EXAMPLE results table**

Run `20270102-193038_simulator_official.json` (2 Jan 2027, 7:30 PM IST), 5/5 scenarios PASS, 5/5 comparison checks, 6/6 sanity checks, 76.7 ms, ₹0 API cost. Sanity check: s01 = 800 / (100 - 80) = 40 s.

| Scenario | Recovery | Failed calls | Total attempts | Extra retry cost (rejected attempts billed) | Cost per answered call (billed) | Cost per answered call (not billed) |
|---|---|---|---|---|---|---|
| s01 Ideal central queue | 40 s | 0 | 12,800 | ₹0 | ₹0.53 | ₹0.50 |
| s02 Fixed 2-second retry, no cap | 122 s | 0 | 47,761 | ₹17,480.50 | ₹1.99 | ₹0.50 |
| s03 Random delay with exponential backoff, no cap | 54 s | 0 | 18,699 | ₹2,949.50 | ₹0.78 | ₹0.50 |
| s04 Random delay, at most 6 attempts | 26 s | 477 | 15,692 | ₹1,684.50 | ₹0.68 | ₹0.50 |
| s05 Live calls before batch calls | 55 s overall; live 13 s | 0 | 19,210 | ₹3,062.50 | ₹0.80 | ₹0.50 |

s04 recovers fastest only because it drops 477 calls; a retry cap shortens recovery by losing calls. s05 priority protects live calls but creates no capacity. Counts and costs cover a common 150-second window from the start of the outage (12,000 answered calls in s01-s03 and s05, 11,523 in s04).

## Plain-English glossary

- **Rate limit:** the most calls a shared key may send in one second. In the EXAMPLE setup this is 100 calls a second.
- **HTTP 429:** the "too many requests" reply. The call was not answered because the EXAMPLE limit was already used up for that second.
- **Retry:** sending the same call again after it failed or was rejected.
- **Exponential backoff:** waiting longer after each failure. In s03 the wait windows are 2, 4, 8, then 8 seconds again.
- **Jitter:** a random wait inside the current window, so apps do not all retry at the same instant.
- **Retry cap:** the most attempts allowed for one call, counting the first try. s04 uses a cap of 6.
- **Backlog:** unanswered calls still waiting after the outage, including retries.
- **Live vs batch priority:** live customer calls are served before batch calls. This protects live work. It does not create extra capacity.

## Key assumptions

These settle the model by stated assumption, not by real provider data.

- **1-second steps:** the simulator moves in 1-second ticks.
- **Outage then full return:** the provider answers nothing during the outage, then returns at full EXAMPLE capacity.
- **Constant load:** normal load stays at the EXAMPLE 80 calls a second.
- **Call count, not tokens:** limits are by call count only, not tokens, and every call has the same EXAMPLE price.
- **429 quota penalty:** every 20 rejected (HTTP 429) attempts in one second remove 1 capacity slot from the next second only. This is a teaching assumption, not a claim about any provider.
- **Fixed-timer retries:** retries on a fixed timer are counted from each call's own failure.
- **Jitter:** jitter waits a whole number of seconds chosen uniformly from 1 to the window, with a fixed seed.
- **Retry cap:** the retry cap counts the first attempt.
- **Billing of rejected attempts:** whether rejected attempts are billed is an input. These scenarios use billed=true, and the run also records billed=false.
- **Recovery time:** recovery_s counts seconds after the outage ends.
