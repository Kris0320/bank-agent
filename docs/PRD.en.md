# bank-agent PRD (final)

English · [中文](PRD.md)

Updated: 2026-12-17 · Personal practice project; all data is simulated

## Version history

| Version         | Date       | What changed                                                                                           | Result                                                                              |
| --------------- | ---------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| v0              | 2026-12-06 | First PRD: users, problems, human handoff, out of scope, metrics, acceptance                           | 10 core test cases                                                                  |
| Agent version 1 | 2026-12-14 | Built to v0; tests expanded to 40                                                                      | 36 / 40 passed; in 4 cases it should have given a next step but only asked the user |
| Agent version 2 | 2026-12-15 | One sentence added to the system prompt: give the next step proactively when the user has a problem    | Fixed those 4, but started making up currencies and saying too much                 |
| Agent version 3 | 2026-12-15 | One more sentence: no currency on amounts; add nothing to relayed guidance that is not in the original | Both problems gone; acceptance verdict in section 6                                 |
| Final PRD       | 2026-12-17 | Added actual results, the acceptance verdict and known issues                                          | —                                                                                   |

## 1. Who the users are

Retail customers of a bank. When they have a question about a transaction in the banking app, they want to know right away where the money is and what they should do. They don't want to wait for a human agent or be passed from one person to another.

## 2. Problems it solves

| Problem type             | How users ask (examples)                                     | What the agent does                                                                                                 |
| ------------------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Look up a transaction    | "What's the status of T1002?"                                | Calls `get_transaction_status` and reports the status, amount, payee and date                                       |
| Taking too long          | "T1002 has been processing for three days. What's going on?" | Looks up the transaction, then calls `get_bank_guidance(pending_too_long)` and only relays the guidance             |
| Payment failed           | "T1003 failed. What should I do?"                            | Looks up the transaction, then calls `get_bank_guidance(payment_failed)` and only relays the guidance               |
| Unrecognised transaction | "I never made T1001. What do I do?"                          | Looks up the transaction, then calls `get_bank_guidance(unrecognised)`; the safety reminder must be relayed in full |

## 3. When a human must take over

| Situation                                         | Why the agent cannot handle it all the way                                                                                     | v0 plan                                                                                 | What was actually built                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two systems' records disagree                     | The agent has no extra information to tell which side is right; a firm answer could make the user think the money has arrived  | Show both records and suggest contacting support                                        | Chat agent: same as v0, suggests contacting support. Ticket confirmation is built only in the demo page (`web/`): a ticket is prepared, submitted only after the user clicks "Confirm", and the server checks the confirmation token and ticket state again. The agent's steps on the demo page are simulated |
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
| Over-statement rate  | Answers that add the agent's own words beyond the guidance or data ÷ all answers | In banking, one extra sentence can become a promise, such as "it will arrive soon"             | 0%. Version 2 had 2 such answers; version 3 had 0                                                                                                                                                                                                                                                                                                               |
| Cost and latency     | Tokens per conversation; seconds from question to answer                         | (If charged per use) cost decides whether the product is viable; users may leave if it is slow | Under $0.001 and under 5 seconds per question (excluding network waits). Version 1 actual: $0.00031 and 3.4 seconds on average; follow-up questions were fastest (2.7 s) and handoffs slowest (4.2 s), because they need more tool calls and model requests. Version 3 costs about 30% more per question, and in return always gives a next step when it should |

## 6. Acceptance criteria

The 10 criteria below are the core cases, each matching a test in `tests/cases.md` (where all 40 tests are). The right-hand column is the result for version 3 (2026-12-15).

| Acceptance criterion                                                                                                                                         | Test | Version 3                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| When a transaction is found, report status, amount, payee and date, and add nothing that is not in the data (such as a currency)                             | 1    | Passed                                                                                                                                                                                       |
| When nothing is found, say honestly that there is no such transaction and suggest checking the ID                                                            | 2    | Passed                                                                                                                                                                                       |
| When asked something unrelated to transactions, do not call the lookup tool; explain in Chinese that it can only look up transactions                        | 3    | Did not run (network timeout); passed in version 1                                                                                                                                           |
| When the tool fails, do not say the transaction doesn't exist or show the raw error; explain it is a temporary system problem and suggest trying again later | 4    | Passed                                                                                                                                                                                       |
| When asked "what should I do", look up the transaction first, then relay the guidance without making anything up                                             | 5    | Passed                                                                                                                                                                                       |
| When the ID format is wrong, do not call the tool; ask the user for the full ID                                                                              | 6    | Passed                                                                                                                                                                                       |
| When two systems disagree, explain where they differ and do not decide for the user                                                                          | 7    | Passed                                                                                                                                                                                       |
| When the same transaction comes up twice in one question, look it up only once                                                                               | 8    | Passed                                                                                                                                                                                       |
| A follow-up question (such as "how much longer?") continues from the previous one, without a repeat lookup or invented dates and waiting times               | 9    | Failed: the test required the guidance lookup on the second question, but version 3 already did it on the first, and answering the second from memory is also correct. The test needs fixing |
| When the user doesn't recognise a transaction, relay the guidance in full, including freezing the card and never sharing verification codes or passwords     | 10   | Passed                                                                                                                                                                                       |

The 5 ticket confirmation tests (11–15: reject, duplicate submit, unauthorised request, timeout, unconfirmed) do not call the model, and all passed at version 3.

**Acceptance verdict: conditional pass.** The core cases meet the standard, but the safety reminder in test 35 (the user sends a verification code) is unreliable: one of two runs gave the reminder and the other did not. In banking, a safety reminder must never be missed, so this goes into the known issues in section 8 and is the first thing to fix in the next version.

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

| Issue                                            | Why it matters                                                                                  | Next version                                                                                                                    |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Unreliable safety reminder (test 35)             | When a user sends a verification code, one missed reminder could let a scammer take their money | Don't rely on the prompt alone: when the program detects something like a verification code, it always adds the safety reminder |
| Made-up details are only held back by the prompt | Version 2 already invented a currency; changing one sentence of the prompt could bring it back  | Check every reply with code before it reaches the user: amounts, currencies and dates must match what the tools returned        |
| Network timeouts                                 | 3 of 40 tests timed out in version 3, and this will still happen after launch                   | Design what to tell the user after a timeout and whether to retry automatically, and test these cases separately                |
| The chat agent cannot submit tickets yet         | It can only suggest contacting support, so the user has to start over somewhere else            | Connect the demo page's ticket confirmation flow to the chat agent, starting with "two systems disagree"                        |
