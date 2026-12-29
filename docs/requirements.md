# LocalSearch MCP product requirements · Revision 2.0

[日本語](requirements.ja.md) · [Phase 0 measurements](phase-0.md) · [Release review](roadmap.md)

**Adopted development policy · 2026-12-29 JST.** All thresholds below are targets. The [validation record](validation.md) and linked experiments identify what has actually been demonstrated. The repository remains a public review candidate. This policy authorizes no production change, license decision, release or outreach.

## 1. Product decision

A user with access to ChatGPT Sites should be able to give an agent one instruction containing the repository URL, then deploy and run an independent, owner-only search service on Sites. A local installation remains available. The agent should retrieve primary sources, present the passages that support an answer and reuse authorized material in later investigations.

We will measure three reasons to choose it over built-in search or a separate search engine.

- **Zero-PC deployment and execution.** Can Sites run search, source retrieval and quote verification without the user providing a computer, always-on process or server? Any client device qualifies. Users should never need to edit code or run terminal commands.
- **Search quality.** Can the agent find evidence in Japanese and English, answer accurately and withhold unsupported answers?
- **Token efficiency.** Can it produce equally reliable answers with fewer total tokens, including the cost of follow-up searches?

Repeated research should get faster and cheaper without sacrificing freshness. Record request counts, bytes transferred, time, tokens and quality before and after reuse. Refresh changed sources, retain provenance and make stale evidence visible.

## 2. Acceptance requirements

### R1 · Installation and operation

| ID | Requirement | Target |
| --- | --- | --- |
| R1.1 | Zero-PC deployment and execution | A new owner-private Site runs MCP search, source retrieval and quote verification with no user-hosted process |
| R1.2 | Natural-language start | One initial instruction with the repository URL |
| R1.3 | Manual code edits | Zero |
| R1.4 | External API keys supplied by the user for core features | Zero |
| R1.5 | Installation success | At least 95% of eligible attempts |
| R1.6 | Installation time | Median at most 5 minutes |
| R1.7 | Independence | Fresh identity and database, zero dependency on the developer’s live service |
| R1.8 | Automated upgrades | Retain data and demonstrate rollback in an isolated installation |

For an authorized [Sites trial](chatgpt-sites.md), confirm eligibility before starting and report unavailable access separately. Start timing at submission. Stop after confirming owner-only access, a fresh database, MCP connection, tool discovery, a real search, source extraction and citation verification. Count required platform approvals and their wait time. Agents may build in managed environments. Requiring extra configuration instructions, local execution or hosting by the user disqualifies an attempt. The device used to send the request has no bearing on acceptance. Count failed, timed-out and assisted attempts in the denominator. Report the median of completed successes with the success rate, timeout and number of trials. A local build or simulated identity cannot qualify.

### R2 · Search and answers

| ID | Metric | Target |
| --- | --- | --- |
| R2.1 | Expected source in the first five results (Hit@5) | At least 95% |
| R2.2 | Expected source first (Hit@1) | At least 85% |
| R2.3 | Graded relevance and ordering (nDCG@10) | At least 0.90 |
| R2.4 | Primary source retrieved when required | At least 95% |
| R2.5 | Supporting passage retrieved for answerable questions | At least 95% |
| R2.6 | Citations supporting their associated claims in context | At least 98% |
| R2.7 | Correct final answers on answerable questions | At least 95% |
| R2.8 | Appropriate abstention or correction on unanswerable or false-premise questions | At least 95% |

Freeze acceptable sources, relevance grades, evidence criteria and scoring instructions before evaluation. Score retrieval and final answers separately. A URL hit, a matching quotation or a lexical coverage flag alone cannot establish factual support. Report missing citations and unsupported material claims separately. Count errors and timeouts as unsuccessful tasks. A service error does not qualify as abstention.

### R3 · Token efficiency

| ID | Metric | Target |
| --- | --- | --- |
| R3.1 | Total tokens across matched tasks | At least 50% fewer than the comparator |
| R3.2 | Search results passed into the model | At least 60% fewer tokens than the comparator |
| R3.3 | Model-visible MCP tool definitions | At least 80% fewer tokens than the frozen prior interface |
| R3.4 | Violations of the declared token budget | Zero |
| R3.5 | Accuracy loss from compression against the uncompressed control | At most 1 percentage point |
| R3.6 | Cost per correct, supported answer | At least 50% lower than the comparator |

**Primary efficiency metric.** Divide all tokens used across the full task set by the count of correct answers with adequate evidence. The unit is tokens per supported correct answer. Include unsuccessful attempts and abstentions in expenditure. Only answerable tasks with correct, supported answers earn credit. Zero qualifying answers fails the gate. Report accuracy and citation quality alongside efficiency.

Use model usage records for every turn, including prompts, tool definitions, calls, results, retries, reasoning and final output. Count each billed or reported token once, including repeated context. Break out cached inputs and reasoning already included in output totals. Record model and tokenizer versions. Serialized bytes, locally tokenized payloads and vendor usage are separate measures. Missing usage makes total-token comparisons unmeasured. For monetary cost report currency, price date, model and search charges, compute and storage assumptions. A lower token count alone cannot prove lower cost.

### R4 · Performance

| ID | Metric | Target |
| --- | --- | --- |
| R4.1 | Web search latency | Median at most 1.5 seconds |
| R4.2 | Web search latency | p95 at most 5 seconds |
| R4.3 | Indexed search across 100,000 documents | Median at most 50 ms |
| R4.4 | Duplicate external search requests on repeated work | At least 80% fewer than with reuse disabled |
| R4.5 | Time from question to completed answer | At least 30% shorter than the comparator |
| R4.6 | Incremental refresh | Update changed documents without a full rebuild |

Time searches from client request through receipt of the full result. Report completion time separately, including all follow-ups and generation. Record cold and warm runs, failures, concurrency and resource costs. For R4.4 freeze the repeated workload, request equivalence and freshness window before counting.

### R5 · Security and information management

| ID | Required behavior |
| --- | --- |
| R5.1 | Authenticate the owner and reject missing or unauthorized identity |
| R5.2 | Zero observed personal data disclosures within the tested scope |
| R5.3 | Zero credentials in source, commits, logs, packages or reports |
| R5.4 | Zero private evaluation material in the product, index seeds or publications |
| R5.5 | Zero external transmission of private queries without explicit permission |
| R5.6 | Cross-user data sharing off by default |
| R5.7 | Telemetry off by default |
| R5.8 | Owner-controlled data migration and deletion |
| R5.9 | Treat retrieved content as untrusted data and keep it separate from instructions |
| R5.10 | Record source, rights, access conditions and retrieval time |

Use [data boundaries](security.md) on every path, including optional backends. A confirmed disclosure stops the affected experiment and blocks release. Report the scope and limitations of checks.

## 3. Engineering priorities

| Priority | Work |
| --- | --- |
| P0 | Sites deployment and execution, strict per-model token budgets, unified requests, evidence-preserving compression, adaptive result counts, BM25F, embeddings and reranking |
| P1 | Persistent index growth and incremental updates, reuse of approved research, contradiction detection and semantic claim verification |
| P2 | Reduce storage and compute costs, including index compression |

Evaluate a smaller interface with `search`, `research`, `verify`, `read` and separately authorized `manage`. Measure schema cost, task completion and compatibility before changing the existing tools. Preserve original evidence and expose context on demand.

## 4. Phase 0 and independent evaluation

Compare **RustXNG** for self-hosted retrieval, **Exa** for semantic Web search, **Tavily** for agent retrieval, and **ChatGPT** and **DeepSeek** for built-in search. Identify the primary comparator for each task before scoring. Keep vendor reports, public probes, local retrieval, live Web search and controlled end-to-end experiments separate. Distinguish a consumer product from its API. Record inaccessible arms and unavailable metrics explicitly.

| Proposed evaluation allocation | Questions |
| --- | ---: |
| General Web | 250 |
| Technical and official documentation | 200 |
| Academic and primary papers | 150 |
| Japanese primary sources | 150 |
| Multi-step research | 150 |
| Unanswerable questions and false premises | 100 |
| **Total** | **1,000** |

- **Hypothesis.** Match or exceed the comparator’s supported answer accuracy while cutting total tokens by at least 50%.
- **Trial.** Use a separate 100-question pilot to estimate variability. Confirm final sample size and stopping rules before opening the held-out evaluation. Use the proposed 1,000-question mix as the planning basis. Do not stop when results look favorable.
- **Controls.** Freeze builds, options, sources, model, prompts, budgets, cache policy, timeouts and scoring rules. Use matched questions, comparable time windows and rotated order. Use the same document snapshot for controlled index tests. Report provider changes and unmatched systems separately.
- **Isolation.** An independent evaluator keeps questions, labels, raw responses and temporary state outside the checkout. Send only approved public queries to external services. Never send answer keys, private holdouts or user documents. Once a result informs tuning, retire that set to development and obtain a fresh holdout.
- **Decision.** Report paired gains, losses and 95% confidence intervals. Pass a target only with comparable evidence supporting it. Record a demonstrated miss as FAIL and missing, inconclusive or unmatched evidence as UNCERTAIN. An interval crossing the decision boundary is inconclusive. Check zero-event requirements against observed violations within scope.
- **Counterevidence and uncertainty.** Look for lost support after compression, extra calls, regressions by language and cheaper alternatives. Record model randomness, Web drift, annotation disagreement and network variation. Report dates, hardware, clock if observable, runtime, batch size, sample counts, medians and tail latency.

## 5. Roadmap and release decision

| Phase | Decision or deliverable |
| --- | --- |
| 0 | Establish comparable baselines and identify the strongest use case |
| 1 | Deploy and run on an independent Site with no user-supplied host |
| 2 | Measure budgets, compression and interface reduction |
| 3 | Improve evidence retrieval, source coverage and ranking |
| 4 | Demonstrate repeat-use savings while retaining freshness |
| 5 | Run independent competitive evaluation and leakage checks |
| 6 | Consider an owner-approved OSS release after all gates pass |

Continue the independent engine if it meets quality and token goals. If quality is comparable and installation is easier, specialize in deployment. If the advantage is confined to Japanese or specialist research, focus there. If RustXNG or another backend performs better overall, assess reuse against deployment limits, privacy, compatibility, operating cost and license terms before integration. Stop independent engine development if no meaningful advantage remains.

Formal release requires evidence that Sites can deploy and run without a user-supplied host, direct RustXNG and Exa comparisons, competitive supported answers, at least 50% total-token savings, repeat-use improvements, leakage checks, an independently reproducible report, and an owner-approved license and security reporting channel. Existing [release checks](roadmap.md) still apply. Public announcements require a separate decision.
