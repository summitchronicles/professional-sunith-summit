# DPDP Eval Harness: a score on the questions you tuned with is not proof

Status: public legal text only (DPDP Act 2023, DPDP Rules 2025). 100% local, ₹0 API cost. Retrieval only: no LLM-written answers yet, so answer faithfulness is not scored here. Not legal advice. All 40 questions across all three splits are marked `status: final` and approved by Sunith (dev on 20 Dec 2026; held-out and paraphrase on 27 Dec 2026).

The one idea: a score on the questions you tuned with is not proof. Build 03 asks three harder questions of the same Build 02 retriever (BM25, local `BAAI/bge-small-en-v1.5` embeddings, and hybrid reciprocal-rank fusion over the same 271 DPDP chunks).

## In my own words

A high score on familiar questions says little about how a system holds up in the wild. After Build 02 hit 20/20 in the first 5 results on my original DPDP questions, I built a local eval harness (₹0 API cost) to test what breaks: whether the right legal section lands #1 or in the first 5, how high it ranks (more credit for #2 than #5), how wide the uncertainty range is on small test sets, and whether every citation matches the source text word for word. On 10 new questions covering unseen sections, hybrid search put the right section #1 on only 3 of 10 (down from 15 of 20). On 10 everyday rewordings of the original questions, it found the right section in the first 5 on 7 of 10 (down from 10 of 10). That is why I measure before swapping models: any upgrade has to survive unseen questions and everyday wording, not just the test set it grew up on.

## Three harder questions

Build 03 asks three harder questions of the same [Build 02](/tools/dpdp-act-qa/) retriever (BM25, local `BAAI/bge-small-en-v1.5` embeddings, and hybrid reciprocal-rank fusion over the same 271 DPDP chunks):

1. **How sure are we?** Report an uncertainty range, not just a count.
2. **Does it hold on new questions?** Test on a held-out slice of 10 questions covering unseen sections never used while building.
3. **Does it survive rewording?** Test on 10 everyday paraphrases of approved questions.

## How to read the scores

- **#1 result (Hit@1):** share of questions where the #1 result is an expected section.
- **First 3 (Hit@3):** share where an expected section appears anywhere in the first 3 results.
- **First 5 (Hit@5):** share where an expected section appears anywhere in the first 5 results.
- **Rank score (MRR@5, Mean Reciprocal Rank, top 5):** for each question, take 1 divided by the rank of the first expected section (rank 1 = 1.0, rank 2 = 0.5, rank 3 = 0.33, rank 5 = 0.2; 0 if not in the top 5), then average. Rewards finding the right section near the top, not just somewhere in the top 5.
- **Uncertainty range (Wilson 95% confidence interval):** the range the true hit rate plausibly lies in, given how few questions there are. With 20 questions it is wide; with 10 it is wider. Overlapping ranges mean a gap between two modes is not proven.
- **Citation check (grounding):** share of returned passages whose id is a real chunk in `chunks.jsonl` and whose text and citation are identical to that stored chunk. Checks that the passage is verbatim law, not that it answers the question.
- **Latency:** retrieval time per question in milliseconds, median and p95 (the time 95% of questions finish within, nearest-rank), after one warm-up. Varies with machine load.
- **API cost:** ₹0, everything runs locally.

## Official verified final run (27 Dec 2026)

Official run `20261227-170031_harness.json`, 27 Dec 2026, 10:30 PM IST.

### Dev split (20 questions, approved 20 Dec 2026)

Reproduces Build 02's 20 Dec counts exactly.

| Mode | #1 result (Hit@1) | First 3 (Hit@3) | First 5 (Hit@5) | Rank score (MRR@5) | Citation check | Median / p95 | API cost |
|---|---|---|---|---|---|---|---|
| Keyword (BM25) | 14/20 (70%, Wilson 95% 48%-85%) | 16/20 | 18/20 (90%, Wilson 95% 70%-97%) | 0.775 | 100% | 0.3 / 0.4 ms | ₹0 |
| Meaning (Dense, bge-small) | 13/20 (65%, Wilson 95% 43%-82%) | 17/20 | 20/20 (100%, Wilson 95% 84%-100%) | 0.785 | 100% | 8.1 / 9.4 ms | ₹0 |
| Hybrid (BM25 + Dense, RRF) | 15/20 (75%, Wilson 95% 53%-89%) | 18/20 | 20/20 (100%, Wilson 95% 84%-100%) | 0.850 | 100% | 8.4 / 12.3 ms | ₹0 |

### Held-out split (10 questions on unseen sections, approved 27 Dec 2026)

| Mode | #1 result (Hit@1) | First 3 (Hit@3) | First 5 (Hit@5) | Rank score (MRR@5) | Citation check | Median / p95 | API cost |
|---|---|---|---|---|---|---|---|
| Keyword (BM25) | 3/10 (30%, Wilson 95% 11%-60%) | 6/10 | 6/10 (60%, Wilson 95% 31%-83%) | 0.417 | 100% | 0.4 / 0.6 ms | ₹0 |
| Meaning (Dense, bge-small) | 3/10 (30%, Wilson 95% 11%-60%) | 3/10 | 5/10 (50%, Wilson 95% 24%-76%) | 0.340 | 100% | 8.9 / 12.5 ms | ₹0 |
| Hybrid (BM25 + Dense, RRF) | 3/10 (30%, Wilson 95% 11%-60%) | 7/10 | 7/10 (70%, Wilson 95% 40%-89%) | 0.450 | 100% | 9.3 / 10.3 ms | ₹0 |

### Paraphrase split (10 everyday rewordings of dev questions, approved 27 Dec 2026)

| Mode | #1 result (Hit@1) | First 3 (Hit@3) | First 5 (Hit@5) | Rank score (MRR@5) | Citation check | Median / p95 | API cost |
|---|---|---|---|---|---|---|---|
| Keyword (BM25) | 1/10 (10%, Wilson 95% 2%-40%) | 4/10 | 5/10 (50%, Wilson 95% 24%-76%) | 0.275 | 100% | 0.3 / 0.5 ms | ₹0 |
| Meaning (Dense, bge-small) | 4/10 (40%, Wilson 95% 17%-69%) | 8/10 | 8/10 (80%, Wilson 95% 49%-94%) | 0.600 | 100% | 8.3 / 14.6 ms | ₹0 |
| Hybrid (BM25 + Dense, RRF) | 4/10 (40%, Wilson 95% 17%-69%) | 7/10 | 7/10 (70%, Wilson 95% 40%-89%) | 0.533 | 100% | 9.9 / 14.3 ms | ₹0 |

### Same 10 questions: original wording vs everyday paraphrase

| Mode | Original #1 | Original first 5 | Original MRR@5 | Paraphrase #1 | Paraphrase first 5 | Paraphrase MRR@5 |
|---|---|---|---|---|---|---|
| Keyword (BM25) | 6/10 | 8/10 | 0.675 | 1/10 | 5/10 | 0.275 |
| Meaning (Dense, bge-small) | 6/10 | 10/10 | 0.745 | 4/10 | 8/10 | 0.600 |
| Hybrid (BM25 + Dense, RRF) | 7/10 | 10/10 | 0.800 | 4/10 | 7/10 | 0.533 |

## Honest reading

- On dev, hybrid leads, but the uncertainty ranges overlap (hybrid #1 result 15/20, Wilson 95% 53%-89%, vs BM25 14/20, 48%-85%). One extra question is not a proven difference at 20 questions.
- Unseen sections are much harder: hybrid's #1 result drops from 15/20 on dev to 3/10 on held-out, and it finds the right section in the first 5 on 7/10.
- Rewording hurts every mode: hybrid finds the right section in the first 5 for all 10 source questions, but only 7/10 of their everyday paraphrases. On paraphrases, dense (8/10 in first 5, rank score 0.600) edges hybrid (7/10, 0.533), though the uncertainty ranges are too wide to call it.
- Citation check is 100% everywhere because v1 returns stored chunks verbatim. It will matter once answers are generated.
- Latency varies with machine load; a repeat run right after the official one produced identical ranks and scores.

## Failure cases inspected

Hybrid misses inspected on the official run:

- **h02** (expected Act:8(2), contract with a processor): missed top 5. #1 was Rules First Schedule Part B item 13 (a Consent Manager rule). The question says "payroll vendor ... on its behalf" and "bank details"; Act:8(2) says "Data Processor" and shares only "behalf" and "process", while item 13 mentions "scheduled bank" and "behalf".
- **h03** (expected Act:8(3), data used for a loan decision must be accurate): missed top 5. #1 was Act:5(1), the consent notice. The question never says "accurate", "complete", or "consistent", the words Act:8(3) uses.
- **p03** (paraphrase of q04, expected Act:6(4), 6(6), 8(7)): q04 was rank 1; the paraphrase missed top 5. "Said yes" and "take that back" replace "consent" and "withdraw", so BM25 shares no words with Act:6(4) or 6(6), and hybrid follows BM25 here. Dense alone still found Act:8(7) at rank 2.
- **p10** (paraphrase of q20, expected Act:27(1), 29(1), 18(1)): missed by all modes; q20 itself was only rank 4 for hybrid. "Complain" and "challenge that body's order" avoid "Board" and "appeal".

## What's next

- Build 04: tool-using agent with guardrails and an approval gate.
- Later in Build 03: LLM-written answers with faithfulness and citation checks, and "I don't know" refusals.
