# DPDP Act Q&A (RAG v1): find the right section, cite it, measure it

Status: public text only (India's DPDP Act 2023 and DPDP Rules 2025). Local, free, no API. Extractive answers: no LLM generation yet. Not legal advice.

The one idea: a Q&A tool is only as good as the test you wrote before you built it. So the question set comes first, then the retriever, then the score.

## In my own words

I built a local Q&A tool over India's DPDP Act 2023 and Rules 2025 to test search quality before adding an LLM. The first lesson was that vague questions break evals: once each question named who, what data, and what happened, hybrid search (keyword plus local embeddings) returned the right legal section as its #1 result on 15 of 20 questions and within its first 5 results on all 20, in 5.9 ms at ₹0 API cost. That closed the wording gaps where keyword search missed ("cloud provider" vs "Data Processor"). For v1, I kept answers strictly verbatim with section citations so the system cannot invent law; LLM-written answers and answer-level grading come next in Build 03.

## Pipeline

1. Ingest: 2 official PDFs
2. Chunk by section / sub-section; keep s.8(6) etc. as metadata
3. Retrieve: BM25 baseline + local embeddings + hybrid
4. Answer + cite; v1: verbatim passages
5. Eval: rank accuracy on 20 final questions
6. Fix chunking / retrieval, then return to chunking

## What is in the corpus

| Document | Version | Chunks |
|---|---|---|
| DPDP Act, 2023 | No. 22 of 2023, Gazette 11 Aug 2023 | 164 (every section 1 to 44, definitions split by clause, penalty Schedule by row) |
| DPDP Rules, 2025 (English) | G.S.R. 846(E), 13 Nov 2025 | 107 (rules 1 to 23 by sub-rule, Schedules by item) |

Official MeitY PDFs, fetched on Mon 14 Dec 2026:

- [DPDP Act, 2023 (PDF)](https://www.meity.gov.in/static/uploads/2024/02/Digital-Personal-Data-Protection-Act-2023.pdf): Gazette of India, 11 Aug 2023, Act No. 22 of 2023. sha256 `4deb23981d3010c8225a2ff6149e7243dc2268455b299e283afebdd7b72a7d15`
- [DPDP Rules, 2025 (PDF)](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf): G.S.R. 846(E), 13 Nov 2025. English pages only. sha256 `eabc7d05e013144615d78ddc0e8b9c9aac1920e814f4fad38ce6560951f5aa08`
- [MeitY listing for the DPDP Rules, 2025](https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa)

No amendments, FAQs, draft rules, or secondary commentary. Only the two official gazette texts above.

## Final retrieval evaluation (20 Dec 2026)

20 final questions, approved on 20 Dec 2026.

How to read the columns:

- **#1 result (top-1):** the very first section returned is the right legal section.
- **First 3 results (top-3):** the right section appears anywhere in the first 3 results.
- **First 5 results (top-5):** the right section appears anywhere in the first 5 results.

| Mode | #1 result (top-1) | First 3 (top-3) | First 5 (top-5) | Mean time / Q | API cost |
|---|---|---|---|---|---|
| Keyword (BM25) | 14/20 (70%) | 16/20 (80%) | 18/20 (90%) | 0.3 ms | ₹0 |
| Meaning (Dense, bge-small) | 13/20 (65%) | 17/20 (85%) | 20/20 (100%) | 5.4 ms | ₹0 |
| Hybrid (BM25 + Dense, RRF) | 15/20 (75%) | 18/20 (90%) | 20/20 (100%) | 5.9 ms | ₹0 |

Honest reading:

- Keyword search missed 2 questions in its first 5 results (`q07` and `q20`) where plain English diverged from statutory phrasing (for example, "cloud provider" vs "Data Processor"). Mixing local embeddings fixed both.
- With 20 questions, each question is worth 5 percentage points; this is a small starter benchmark, not a statistical proof.
- This scores retrieval only (whether an expected section landed in the top k). Because v1 quotes retrieved passages verbatim, it cannot invent law; LLM-written answers and answer-level grading come in Build 03.
- Not legal advice.

## Design choices and trade-offs

- **Chunk by legal unit, not by token count.** A citation like "s.8(6)" only works if the chunk is sub-section 8(6). Cost: chunk sizes vary (53 to about 5,700 characters; tables are largest).
- **BM25 baseline first.** Fast (0.3 ms) and debuggable by reading matching terms. Hybrid search adds about 5.6 ms on CPU and closes wording gaps.
- **Extractive, not generative, in v1.** Returning verbatim passages with section citations guarantees zero invented law while validating retrieval first.
- **Local, free embeddings** (`BAAI/bge-small-en-v1.5` via fastembed/ONNX) with ₹0 API cost and no GPU.
- **English text only for the Rules.** The Hindi half of the gazette uses a legacy font that does not extract cleanly.

## Known limitations (v1)

- Table Schedules (Rules Third, Fourth, Seventh) are whole-schedule chunks in layout text, not row by row.
- Act and Rules have different commencement dates; this build does not model which provisions are in force on a given date. Not legal advice.
- Long sub-sections include their illustrations in the same chunk (e.g. s.8(7)).

## Next steps

- **Build 03 (Eval harness):** add rank-position scoring (MRR), confidence ranges, a held-out test slice, and LLM-generated answers with faithfulness/citation checks and "I don't know" refusals.
