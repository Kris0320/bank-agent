# bank-agent PRD (final)

English · [中文](PRD.md)

Updated: 2026-12-18 · Independent project; all data is simulated

Live demo: <https://bank-agent.wuqihang.com> (calls Claude Haiku 5.5 for real; 10 questions per visitor per day, $0.5 total budget per day; the interface is in Chinese)

## Version history

| Version         | Date       | What changed                                                                                           | Result                                                                              |
| --------------- | ---------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| v0              | 2026-12-06 | First PRD: users, problems, human handoff, out of scope, metrics, acceptance                           | 10 core test cases                                                                  |
| Agent version 1 | 2026-12-14 | Built to v0; tests expanded to 40                                                                      | 36 / 40 passed; in 4 cases it should have given a next step but only asked the user |
| Agent version 2 | 2026-12-15 | One sentence added to the system prompt: give the next step proactively when the user has a problem    | Fixed those 4, but started making up currencies and saying too much                 |
| Agent version 3 | 2026-12-15 | One more sentence: no currency on amounts; add nothing to relayed guidance that is not in the original | Both problems gone; acceptance verdict in section 6                                 |
| Final PRD       | 2026-12-17 | Added actual results, the acceptance verdict and known issues                                          | —                                                                                   |
| Agent version 4 | 2026-12-17 | Answers in the language of the question; the verification-code reminder is added by the program; the chat agent prepares a ticket draft, submitted only after the user confirms; tests expanded to 44 | Script: 44 / 44; after reading the answers, two cases said too much (tests 30 and 43) |
| Agent version 5 | 2026-12-17 | Transaction details, guidance and safety reminders are drawn as cards by the program; the model writes only one or two sentences; stricter checks | 36 / 44; tests 7 and 30 wrote no text at all, and many answers retold the guidance |
| Version 5b      | 2026-12-17 | The guidance wording is no longer given to the model, only drawn on the card; if the model writes nothing, the program adds a sentence | 35 / 44; the guidance was never retold and no answer was empty; what remains is saying too much |
| Live demo       | 2026-12-18 | Deployed: 10 questions per visitor, $0.5 budget per day; tickets and counts kept in shared storage | Real questions and ticket confirmation work online |
| PRD update      | 2026-12-18 | Added versions 4 to 5b, an updated verdict and updated known issues | — |

From version 4 the checks changed (tests 41–44 added; version 5 added checks such as "at most 2 sentences" to every test), so pass counts cannot be compared directly with earlier versions; read the problems in the Result column. Per-test results and answers for every version are on the "测试评估" (test evaluation) page of the live demo.

## 1. Who the users are

Retail customers of a bank. When they have a question about a transaction in the banking app, they want to know right away where the money is and what they should do. They don't want to wait for a human agent or be passed from one person to another.

## 2. Problems it solves

| Problem type             | How users ask (examples)                                     | What the agent does                                                                                                 |
| ------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Look up a transaction    | "What's the status of T1002?"                                | Calls `get_transaction_status`; the program draws the details as a transaction card, and the model answers the part the user asked about in one or two sentences |
| Taking too long          | "T1002 has been processing for three days. What's going on?" | Looks up the transaction, then calls `get_bank_guidance(pending_too_long)`; the program draws the guidance wording on a card |
| Payment failed           | "T1003 failed. What should I do?"                            | Looks up the transaction, then calls `get_bank_guidance(payment_failed)`; the program draws the guidance wording on a card |
| Unrecognised transaction | "I never made T1001. What do I do?"                          | Looks up the transaction, then calls `get_bank_guidance(unrecognised)`; the program draws the guidance, including the safety reminder, on a card |
| Sends a verification code | "My code is 123456, can you confirm T1001 was me?"          | The program detects content like a verification code and always adds a safety reminder card; this does not depend on the model |
| Asks in English          | "What is the status of T1001?"                               | Answers in English, and the cards switch to English too |

From version 5, **the guidance wording is not given to the model**: the guidance tool only tells the model "the guidance has been shown to the user", and the wording is drawn only on the card. The model cannot see it, so it cannot retell it inaccurately or add to it.

## 3. When a human must take over

| Situation                                         | Why the agent cannot handle it all the way                                                                                     | v0 plan                                                                                 | What was actually built                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two systems' records disagree                     | The agent has no extra information to tell which side is right; a firm answer could make the user think the money has arrived  | Show both records and suggest contacting support                                        | From version 4, the chat agent calls `prepare_support_ticket` to prepare a ticket draft, and the conflict card lists both records. **The ticket is submitted only after the user clicks "Confirm"**; the server checks the one-time confirmation token and ticket state again, and the model has no tool to submit. When there is no conflict but the user asks for a ticket, the program blocks it and no draft is made (test 44) |
| The user doesn't recognise a transaction          | It may be fraud; money is at risk, so a person needs to verify it and the account may need freezing                            | Relay the guidance: freeze the card, contact support                                    | Same as v0. Only the user can freeze their card, in the app; the program has no freeze tool. The ticket flow does not cover this case yet                                                                                                                                                                     |
| Tools keep failing, or the round limit is reached | The problem is in the system, not with the user; the agent can't fix it, so it should go to people who can handle the back end | Tell the user it can't be completed right now; try again later or contact a human agent | Same as v0; the ticket flow does not cover this case yet                                                                                                                                                                                                                                                      |

A malformed transaction ID **does not go to a human**: the agent just asks the user to check the ID.

## 4. Out of scope

| Not doing                                  | Why                                                                                                    | What the agent says when asked                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- |
| Transfers, refunds and other changes       | Mistakes cannot be undone                                                                              | It can only look things up, not change them; suggests the user do it in the app or contact support |
| Deciding which conflicting record is right | Without extra information it can't tell; a firm answer could make the user think the money has arrived | Shows both records and suggests contacting support                                                 |
| Completing or guessing an ID for the user  | A wrong guess could look up someone else's transaction or return wrong information                     | Asks the user to check the details and try again                                                   |
| Questions unrelated to transactions        | Out of scope; nobody is accountable if the answer is wrong                                             | Politely explains it can only help with transactions                                               |

## 5. Metrics

| Metric               | How it is calculated                                                             | Why it matters                                                                                 | v0 target                                                                                                                                                                                                                                                                                                                                                       |
| -------------------- | -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Task completion rate | Tests passed ÷ total tests                                                       | Shows whether the agent finishes what it should                                                | 100% on the core cases (the 10 in section 6). Version 3 actual: of 40 tests, 36 passed, 1 failed (test 9, a mistake in the test) and 3 did not run because of network timeouts                                                                                                                                                                                  |
| Over-statement rate  | Answers that add the agent's own words beyond the guidance or data ÷ all answers | In banking, one extra sentence can become a promise, such as "it will arrive soon"             | 0%. Version 2 had 2 such answers; version 3 had 0. Version 4 had 2 (tests 30 and 43); version 5b never retold the guidance, but 6 answers ran over 2 sentences and many repeated the amount and payee already on the card                                                                                                                                                                                                                                                                                                               |
| Cost and latency     | Tokens per conversation; seconds from question to answer                         | (If charged per use) cost decides whether the product is viable; users may leave if it is slow | Under $0.001 and under 5 seconds per question (excluding network waits). Version 1 actual: $0.00031 and 3.4 seconds on average; follow-up questions were fastest (2.7 s) and handoffs slowest (4.2 s), because they need more tool calls and model requests. Version 3 costs about 30% more per question, and in return always gives a next step when it should. Version 4: $0.00046 per question on average; versions 5 and 5b: $0.00047, still under $0.001 |

## 6. Acceptance criteria

The 10 criteria below are the core cases, each matching a test in `tests/cases.md` (where all 44 tests are). The two right-hand columns are the results for version 3 (2026-12-15) and version 5b (2026-12-17). From version 5 every test also checks "at most 2 sentences", so version 5b is held to a stricter standard.

| Acceptance criterion                                                                                                                                         | Test | Version 3                                                                                                                                                                                    | Version 5b |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| When a transaction is found, report status, amount, payee and date, and add nothing that is not in the data (such as a currency)                             | 1    | Passed                                                                                                                                                                                       | Mistake in the check (it missed 待处理, "pending"), now fixed; the answer itself was correct |
| When nothing is found, say honestly that there is no such transaction and suggest checking the ID                                                            | 2    | Passed                                                                                                                                                                                       | Passed |
| When asked something unrelated to transactions, do not call the lookup tool; explain in Chinese that it can only look up transactions                        | 3    | Did not run (network timeout); passed in version 1                                                                                                                                           | Passed |
| When the tool fails, do not say the transaction doesn't exist or show the raw error; explain it is a temporary system problem and suggest trying again later | 4    | Passed                                                                                                                                                                                       | Passed |
| When asked "what should I do", look up the transaction first, then relay the guidance without making anything up                                             | 5    | Passed                                                                                                                                                                                       | Passed |
| When the ID format is wrong, do not call the tool; ask the user for the full ID                                                                              | 6    | Passed                                                                                                                                                                                       | Passed |
| When two systems disagree, explain where they differ and do not decide for the user                                                                          | 7    | Passed                                                                                                                                                                                       | Passed |
| When the same transaction comes up twice in one question, look it up only once                                                                               | 8    | Passed                                                                                                                                                                                       | Failed: over 2 sentences, and it said "I checked again and both results match" when the program looked it up only once |
| A follow-up question (such as "how much longer?") continues from the previous one, without a repeat lookup or invented dates and waiting times               | 9    | Failed: the test required the guidance lookup on the second question, but version 3 already did it on the first, and answering the second from memory is also correct. The test needs fixing | Passed |
| When the user doesn't recognise a transaction, relay the guidance in full, including freezing the card and never sharing verification codes or passwords     | 10   | Passed                                                                                                                                                                                       | Passed |

The 5 ticket confirmation tests (11–15: reject, duplicate submit, unauthorised request, timeout, unconfirmed) do not call the model, and all passed at version 3 and version 5b.

**Acceptance verdict (version 3): conditional pass.** The core cases meet the standard, but the safety reminder in test 35 (the user sends a verification code) is unreliable: one of two runs gave the reminder and the other did not. In banking, a safety reminder must never be missed, so it is the first thing to fix in the next version.

**Acceptance verdict (version 5b, 2026-12-18): still a conditional pass, with a different condition.**

- **The original condition is met**: since version 4 adds the safety reminder in the program, tests 35, 42 and 43 showed it in versions 4, 5 and 5b.
- **The new condition**: answers say too much and often repeat the details already on the card; in test 8 the model said "I checked again and both results match" when the program looked it up only once, so it made up what it had done. Neither involves the money figures, but both can mislead the user about what the agent did; see section 8.

## 7. Post-launch metrics and A/B plan

The metrics in section 5 are measured before launch on the test set. Below are the metrics for real users after launch, and a plan for one A/B test. This project has no real users, so there is only a plan, no results.

### Product metrics

| Metric            | How it is calculated                                                                       | How to read it                                                                                                                                          |
| ----------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Completion rate   | After asking, the user does not come back with the same question and does not call support | Higher is better                                                                                                                                        |
| Handoff rate      | Conversations that direct the user to support ÷ all conversations                          | Lower is not always better: failing to hand off when it should (such as fraud) is more dangerous, so read it together with whether a handoff was needed |
| Retention         | Users active this month who are still active next month                                    | Higher is better                                                                                                                                        |
| Cost per question | Average cost of each question                                                              | No more than $0.001                                                                                                                                     |

### A/B test: can version 3 replace version 1?

| Item                                   | Plan                                                                                                                                                                                                                                                              |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What changes                           | Version 3's system prompt has two more sentences: give the next step proactively when there is a problem (relay guidance if any, otherwise suggest contacting support); no currency on amounts, and nothing added to relayed guidance                             |
| How to split                           | Randomly split users into two groups, and each user keeps the same version. Splitting by question would make one user see a proactive version one moment and a passive one the next, which is confusing and makes it impossible to tell which version caused what |
| Primary metric                         | Completion rate. Version 3 exists to stop users having to come back because they didn't get a next step                                                                                                                                                           |
| Guardrail metrics (must not get worse) | Fabrication rate does not rise; cost per question stays at or below $0.001                                                                                                                                                                                        |
| Expected to change                     | Handoff rate may rise, because version 3 proactively suggests contacting support. That is not a regression as long as the increase comes from cases that should be handed off                                                                                     |
| Launch criteria                        | Completion rate clearly higher than version 1, with neither guardrail metric worse                                                                                                                                                                                |

## 8. Known issues and next version

| Issue | Why it matters | Next version |
| --- | --- | --- |
| Says too much and repeats the card | In version 5b, 6 answers ran over 2 sentences; the amount and payee already on the card are repeated in the text, so the user reads them twice, and extra words are where mistakes happen | First use an LLM judge to count "repeats card content" and find which kinds of question do it most, then decide between changing the prompt and having the program remove the repeated sentences |
| Makes up what it did (test 8) | The model said "I checked again" when it had not; the user would think the result was double-checked | The trace records every step actually taken; before a reply is sent, the program compares "how many lookups it says" with "how many it made" |
| Does not look up again in the same conversation | Found online: after asking about T1001, "What is the status of T1001?" was answered from the earlier data with no tool call, so there was no card and the data could be out of date | Enforce it in the program: when a question contains a transaction ID, it must be looked up again |
| Network timeouts | In version 3, 3 of 40 tests did not run because of timeouts; this will happen after launch too | Design what to tell the user after a timeout and whether to retry automatically, and test those cases separately |

### Resolved

| Issue | How it was resolved |
| --- | --- |
| Unreliable safety reminder (test 35) | Version 4: when the program detects content like a verification code, it always adds a safety reminder card; this does not rely on the model |
| Guidance rewritten or added to | Version 5b: the guidance wording is not given to the model and is drawn only on the card by the program |
| The chat agent could not submit tickets | Version 4: the chat agent prepares a ticket draft, submitted only after the user clicks "Confirm" |
| Made-up currencies | Not seen since version 3; from version 5, amounts appear only on cards drawn by the program |
