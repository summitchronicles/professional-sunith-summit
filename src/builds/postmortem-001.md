# Postmortem #001: The DPDP Act Q&A tool answered off-topic questions

Date: 29 Dec 2026 (IST). Status: fix shipped 29 Dec 2026. Updated 31 Dec 2026. Next update: 7 Jan 2027.

This is a blameless review of the process and the system.

## What happened

The DPDP Act Q&A tool (Build 02) is a local tool that searches India's Digital Personal Data Protection Act 2023 and DPDP Rules 2025 and returns the closest legal passages. When someone asked it something unrelated, such as a pizza recommendation or a question about the EU GDPR, it still returned DPDP passages instead of saying it could not help.

## Impact

Irrelevant legal text for queries, so a user could trust a wrong answer. The tool's corpus holds only the public DPDP Act and Rules, so no private data was exposed.

## Root cause

Not enough rigorous testing, and assuming that build and run is the only step. The evaluation set behind Build 03 had zero off-topic questions, and refusing when there is no good evidence had been deferred as later work with no test or date attached.

## Decision

"I would go for a Hybrid, but on risk assessment primarily i think A is a better option."

1. Safe by default: refuse when the best keyword-match score is below a strict cutoff, so no wrong-law answers go out.
2. A helpful, scoped refusal instead of a bare "I don't know".
3. Track false refusals in every evaluation run and fix them.

## Fix

The local tool now refuses when the best BM25 score across the corpus is below 11.0. BM25 is a keyword-match score: it rises when a question shares distinctive words with a passage.

When it refuses, it shows:

> I can only answer questions about India's Digital Personal Data Protection Act 2023 and DPDP Rules 2025. Try rephrasing with words like consent, data fiduciary, personal data breach or Data Protection Board.

Official run, 29 Dec 2026, local, ₹0 API cost:

- It refused all 10 off-topic test questions: pizza, cricket, weather, coding, stock tips, the EU GDPR, US HIPAA, the California Consumer Privacy Act, Brazil's LGPD, and a prompt-injection attempt.
- It wrongly refused 5 of 40 real DPDP questions. None of the 20 development questions or the 10 held-out questions were refused. 5 of the 10 everyday rewordings were refused.

Honest limits: the cutoff was tuned and tested on the same 50 questions, so results on new questions may be worse. Questions about foreign privacy laws use many of the same words as DPDP questions. This keyword check is not a dedicated defence against prompt injection. The 5 refused everyday rewordings are logged as the next fix.

## Owner

Sunith Kumar K, committed for 30 Dec 2026. Shipped 29 Dec 2026.

## Update, 31 Dec 2026

The false-refusal rate is unchanged. The local tool still wrongly refuses 5 of 40 real DPDP questions (12.5%), and all 5 are everyday rewordings. No new evaluation run or code change has happened since the official run on 29 Dec 2026, and work on the 5 rewordings has not started. Off-topic refusals are unchanged at 10 of 10.

The fix for the 5 refused rewordings is now committed for 7 Jan 2027. It will be checked against questions that were not used to set the cutoff, so the result is not tuned on its own test.

## Next update

7 Jan 2027: the fix for the 5 refused everyday rewordings and the false-refusal rate after it, measured on new questions.
