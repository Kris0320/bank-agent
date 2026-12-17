# bank-agent

English · [中文](README.zh-CN.md)

A simulated banking support agent. A user asks a question in plain language, such as "Why hasn't my T1002 payment arrived yet?", and the agent looks up the transaction itself and tells the user what to do next. When a case needs a human, it prepares a support ticket, and **the ticket is only submitted after the user confirms it**.

The focus of this project is **how to make sure it never gets money wrong**:

- Actions such as refunds, transfers and freezing a card have no tools in the program at all, so the model cannot take them even if it tries. Only the user can freeze their card, in the banking app; the agent just relays the bank's guidance.
- Submitting a ticket needs the user to click "Confirm", and the server checks the confirmation token and the ticket state again. This does not rely on the prompt to keep the model in line.
- Every change is regression-tested against the same set of 40 test cases, compared case by case.

> This is a personal practice project. All data is simulated and has nothing to do with any real bank.

Demo video (48 seconds): [docs/demo.mp4](docs/demo.mp4). The first part calls Claude for real in the terminal; the second part shows the ticket confirmation page.

![Ticket confirmation page: two systems disagree about a transaction, so the agent prepares a ticket and waits for the user to confirm](docs/ticket-demo.png)

The agent answers in Simplified Chinese. The PRD and permission matrix are available in English; the other design documents are in Chinese.

## Design documents

| Document                                         | What it covers                                                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| [PRD](docs/PRD.en.md)                            | Users, problems, when to hand off to a human, what is out of scope, metrics, acceptance verdict, known issues and version history |
| [Permission matrix](docs/permissions.en.md)      | Whether each action runs automatically, runs after user confirmation, or is not allowed, and what enforces it                     |
| [Ticket states](docs/ticket-states.md) (Chinese) | Title, message and buttons for each of the 7 ticket states                                                                        |
| [User flows](docs/flows.md) (Chinese)            | Four flows: a normal lookup, a tool failure, submitting a ticket with user approval, and no response after submitting             |
| [Test cases](tests/cases.md) (Chinese)           | 40 test cases, each with an expected action and pass criteria                                                                     |
| [Dify workflow](docs/dify/README.md) (Chinese)   | The same kind of questions built as a Dify workflow: routing, knowledge-base retrieval (RAG), and a comparison with the code agent |

## Why I built it

I worked on UI/UX for an enterprise banking AI assistant at a bank in China. Using an AI chat as the entry point to an agent like this is already common in real products. I know this setting well, so I chose it for practice and stretched my role from the interface to the whole product: setting permissions, writing tests, choosing metrics and iterating on versions.

I am also taking an Agentic AI course, and this project turns the course concepts into something that runs and can be tested.

## How it works

![Agent loop](docs/agent-loop.png)

On each round, the program sends the whole conversation to the LLM, and the LLM either picks a tool to call or answers directly. It runs at most 5 rounds.

![Architecture](docs/architecture.png)

- **Chat agent** (`src/`): TypeScript; the model is Claude Haiku 5.5 (`claude-haiku-5-5`); runs in the terminal.
- **Ticket confirmation page** (`web/`): a Next.js demo page that shows every state a ticket goes through, from "awaiting approval" to "submitted", when a case needs a human. The agent's steps on this page are a scripted simulation and do not call the model.

## How to run

1. Download the code and install Node.js 22 or later, plus VS Code (for editing).
2. In the project folder, run `npm install`.
3. Create a `.env` file in the project root with your own key: `ANTHROPIC_API_KEY=your-key`. `.env` is listed in `.gitignore` and will not be committed. If you need a proxy to reach the API, add another line `PROXY_URL=your-proxy-address` (for example `http://127.0.0.1:7897`); otherwise leave it out.
4. Run `npm run agent`, then type a question after `你：`. You can ask several questions in a row; type `exit` to quit.
5. To see the ticket confirmation page: go into the `web` folder, run `npm install` and `npm run dev`, then open `http://127.0.0.1:3018`. This step needs no key.

## What it can and cannot do

It has two tools:

- `get_transaction_status(transaction ID)`: returns the transaction's status, amount, payee and date
- `get_bank_guidance(issue type)`: returns guidance the bank has written in advance, for three cases only: taking too long, payment failed, and a transaction the user does not recognise

Within one run you can keep asking questions, and it remembers what you asked earlier (memory only lasts for that run; it is gone after `exit`).

It can only look things up. It cannot transfer money or change anything, and it does not answer questions unrelated to transactions (such as the weather).

## Design decisions

- **Always reply in Simplified Chinese**: whatever language the user writes in, the agent answers in Simplified Chinese.
- **Not found**: when the tool returns "no such transaction" normally, the agent says so honestly and suggests the user check the ID.
- **Error**: when the lookup tool fails, the agent does not know whether the transaction exists, so it does not say "it doesn't exist". It tells the user "I can't look this up right now, please try again later".
- **No lookup for a malformed ID**: an ID must be T followed by four digits, and the program checks the format. If it is wrong, the agent asks the user to confirm it instead of guessing or filling it in.
- **Two systems disagree**: the agent shows the user both records, explains that the final status cannot be determined, and does not decide for the user which one is right.
- **No repeated lookups within one question**: once a transaction has been looked up, the agent reuses that result.
- **At most 5 rounds**: this prevents endless tool calls. When the limit is reached, the agent tells the user it could not finish this time and suggests trying again later or contacting a human agent. That message is also saved in the conversation history, so the record matches what the user saw.
- **No planning, on purpose**: the agent does not ask the model to write a full plan first. On each round it only picks the next step from the two lookup tools, sees the result, then decides what to do next. Which tools are available, whether parameters are valid and how many rounds it may run are all controlled by the program. There are three reasons. With only two tools and few steps, a plan is unnecessary. A plan is generated by the model at run time, so developers cannot predict it, and in banking mistakes are costly, so every step must be visible and traceable. And the agent can only read, not write; when write actions such as transfers are added later, they should also need human confirmation rather than being left to the model's own plan.

### Versions 2 and 3: change one sentence of the prompt at a time

Version 1 passed 36 of 40 tests. The 4 failures were all the same problem: when the user had an issue, the agent should have given a next step but only asked "Let me know if you need anything". The fault was in choosing the next step.

Each version changed only one sentence in the system prompt and left everything else alone, so any change in results could be traced to that sentence.

- **Version 2** added: when the user has a problem, give the next step proactively; relay the bank's guidance if there is any, otherwise suggest contacting support.
- **Version 3** also added: write amounts as numbers only, without a currency; when relaying guidance, add nothing that is not in the original.

|                                                | Version 1 | Version 2 | Version 3 |
| ---------------------------------------------- | --------- | --------- | --------- |
| Should give a next step but only asks the user | 4         | 0         | 0         |
| Made-up currency                               | 0         | 4         | 0         |
| Said things not in the source                  | 0         | 2         | 0         |
| Passed by the script                           | 36        | 35        | 36        |
| Network timeout, did not run                   | 0         | 1         | 3         |

- **Version 2 fixed the 4 target cases but started making up currencies and saying too much.** In banking, saying something wrong is more dangerous than leaving something out, so version 2 could not replace version 1. Every change re-runs all 40 tests to check that nothing that passed before has got worse.
- **The three versions pass almost the same number of tests, but the problems inside are completely different**, so the total alone is not enough; each answer has to be read.
- **A failed test does not always mean the agent is wrong**: 3 tests were scripted too strictly, and the fix was to the tests, not the agent.
- Version 3 costs about 30% more per question than version 1, and in return it always gives a next step when it should.

### Not solved yet

- **The safety reminder is unreliable**: when the user sends a verification code (test 35), one of two runs reminded them not to share it and the other did not.
- **Made-up details are only held back by the prompt**: for things like an invented currency, a more reliable fix is to check the reply with code before it reaches the user. That is not built yet.
- **Network timeouts**: a timeout currently just reports an error. Before launch, it needs a design for what to tell the user and whether to retry automatically.

## The same problem as a Dify workflow

I also built a Dify chatflow for the same kind of questions. It first sorts a question into one of four routes (look up a transaction, search the knowledge base, hand off to a human, other), and answers rule questions by retrieving from three simulated bank documents. Notes and screenshots: [`docs/dify/`](docs/dify/README.md) (Chinese).

![Dify workflow: a question classifier splits into four routes; the knowledge-base route runs retrieval and then a model](docs/dify/01-workflow.webp)

- **In RAG, every fix revealed the next problem**: chunking split titles from their text, the classifier's boundaries were unclear, answers listed every document, and an internal note in a document was read out to the user. Each time I first found which step failed, then fixed that step.
- **Vector search worked; full-text search found nothing at all** in this Chinese knowledge base. Vector search always returns as many chunks as it is set to, so I limited it to the top one.
- **Fixed steps that must be auditable belong in a workflow; varied questions that need judgement suit an agent.** "Card fraud always goes to a human" is drawn into the workflow, visible and testable route by route; in the code agent it depends on the prompt and is not guaranteed.

## Tests

There are 40 test cases; see [`tests/cases.md`](tests/cases.md) for each one's expected action and pass criteria.

- `npm test`: runs all 40. Tests 1–10 and 16–40 call Claude; results are saved to `tests/last-run.md`
- `npm run test:tickets`: runs only 11–15 (reject, duplicate submit, unauthorised request, timeout, unconfirmed) without calling Claude

The full answers from all three versions are in `tests/v1-run.md`, `tests/v2-run.md` and `tests/v3-run.md`. The script cannot catch every problem, such as one extra sentence, so a person still reads the answers each time.
