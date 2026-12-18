# bank-agent

English · [中文](README.zh-CN.md)

A simulated banking support agent. A user asks a question in plain language, such as "Why hasn't my T1002 payment arrived yet?", and the agent looks up the transaction itself and tells the user what to do next. When a case needs a human, it prepares a support ticket, and **the ticket is only submitted after the user confirms it**.

The focus of this project is **how to make sure it never gets money wrong**:

- Actions such as refunds, transfers and freezing a card have no tools in the program at all, so the model cannot take them even if it tries. Only the user can freeze their card, in the banking app; the agent just relays the bank's guidance.
- Submitting a ticket needs the user to click "Confirm", and the server checks the confirmation token and the ticket state again. This does not rely on the prompt to keep the model in line.
- Every change is regression-tested against the same set of 44 test cases, and every answer is read, not only the script's pass count.

> This is an independent project. All data is simulated and has nothing to do with any real bank.

**Live demo: [bank-agent.wuqihang.com](https://bank-agent.wuqihang.com)** (in Chinese). It has six pages:

- **Overview**: the problem, who it is for, what the agent does and doesn't do, when it hands over to a person, the key decisions and the known issues. Every row links to the tests that prove it.
- **Console** ([#live](https://bank-agent.wuqihang.com/#live)): chat with the agent, which calls Claude for real (10 questions per visitor). The panel on the right shows, step by step, what the program and Claude did, what the program blocked, and what it added.
- **Scenarios**: what happens when the bank's system fails after a ticket is sent: rejected, no response, response lost. The conversation is scripted and only the bank's response is simulated; confirming, submitting and checking tickets is the real server code.
- **Permissions and guardrails** ([#guardrails](https://bank-agent.wuqihang.com/#guardrails)): who may do each action and what guarantees it, the checks the program runs every time, and the rules that still rely only on the prompt.
- **Test evaluation**: the 44 test cases and all six full runs, with every answer from every version.
- **Dify comparison** ([#dify](https://bank-agent.wuqihang.com/#dify)): the same kind of question built as a Dify workflow, with routing, retrieval fixes, vector vs full-text search, and when to use a workflow instead of an agent.

![Overview page: where the project comes from and what it does, four stats with status colors, then the problems it solves with links to tests](docs/overview.webp)

![Console: the user asks about T4000; the agent's reply is a conflict card with a ticket draft, and the right-hand panel shows the tool calls step by step](docs/console.webp)

The demo video (48 seconds, recorded before the live demo): [docs/demo.mp4](docs/demo.mp4).

The agent answers in the language of the question. The PRD and permission matrix are available in English; the other design documents are in Chinese.

## Design documents

| Document                                         | What it covers                                                                                                                    |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| [PRD](docs/PRD.en.md)                            | Users, problems, when to hand off to a human, what is out of scope, metrics, acceptance verdict, known issues and version history |
| [Permission matrix](docs/permissions.en.md)      | Whether each action runs automatically, runs after user confirmation, or is not allowed, and what enforces it                     |
| [Ticket states](docs/ticket-states.md) (Chinese) | Title, message and buttons for each of the 7 ticket states                                                                        |
| [User flows](docs/flows.md) (Chinese)            | Four flows: a normal lookup, a tool failure, submitting a ticket with user approval, and no response after submitting             |
| [Test cases](tests/cases.md) (Chinese)           | 44 test cases, each with an expected action and pass criteria                                                                     |
| [Dify workflow](docs/dify/README.md) (Chinese)   | The same kind of questions built as a Dify workflow: routing, knowledge-base retrieval (RAG), and a comparison with the code agent |

## Why I built it

I worked on UI/UX for an enterprise banking AI assistant at a bank in China. Using an AI chat as the entry point to an agent like this is already common in real products. I know this setting well, so I chose it for practice and stretched my role from the interface to the whole product: setting permissions, writing tests, choosing metrics and iterating on versions.

I am also taking an Agentic AI course, and this project turns the course concepts into something that runs and can be tested.

## How it works

![Agent loop](docs/agent-loop.png)

On each round, the program sends the whole conversation to the LLM, and the LLM either picks a tool to call or answers directly. It runs at most 5 rounds.

![Architecture](docs/architecture.png)

- **Agent core** (`web/lib/agent-core.ts`): TypeScript; the model is Claude Haiku 5.5 (`claude-haiku-5-5`). The terminal version (`src/`) and the web console share it.
- **Web demo** (`web/`): Next.js, deployed on Vercel. The console streams each step of the agent to the page; tickets, confirmation tokens and the per-visitor limit are checked on the server.
- **Scenarios page**: the conversation is scripted and does not call the model; the bank's responses are simulated, and the ticket code is the same as in the console.

![Scenarios page: no response from the bank, so the program checks by ticket number before resubmitting; the right-hand panel shows the ticket state map and each step](docs/scenarios.webp)

## How to run

1. Download the code and install Node.js 22 or later, plus VS Code (for editing).
2. In the project folder, run `npm install`.
3. Create a `.env` file in the project root with your own key: `ANTHROPIC_API_KEY=your-key`. `.env` is listed in `.gitignore` and will not be committed. If you need a proxy to reach the API, add another line `PROXY_URL=your-proxy-address` (for example `http://127.0.0.1:7897`); otherwise leave it out.
4. Run `npm run agent`, then type a question after `你：`. You can ask several questions in a row; type `exit` to quit.
5. To run the web demo: go into the `web` folder, run `npm install` and `npm run dev`, then open `http://127.0.0.1:3018`. Without a key, the console replays answers recorded during testing instead of calling the model.

## What it can and cannot do

It has three tools:

- `get_transaction_status(transaction ID)`: returns the transaction's status, amount, payee and date
- `get_bank_guidance(issue type)`: tells the model guidance has been shown, for three cases only: taking too long, payment failed, and a transaction the user does not recognise. From version 5b the guidance wording is drawn on a card by the program and is not given to the model
- `prepare_support_ticket(transaction ID)`: prepares a ticket draft when two systems disagree. It cannot submit; only the user's "Confirm" click does

Within one run you can keep asking questions, and it remembers what you asked earlier (memory only lasts for that run; it is gone after `exit`).

Apart from preparing a ticket draft, it can only look things up. It cannot transfer money or change anything, and it does not answer questions unrelated to transactions (such as the weather).

## Design decisions

- **Reply in the language of the question** (from version 4): Chinese questions get Simplified Chinese, English questions get English, and the cards switch language too.
- **Not found**: when the tool returns "no such transaction" normally, the agent says so honestly and suggests the user check the ID.
- **Error**: when the lookup tool fails, the agent does not know whether the transaction exists, so it does not say "it doesn't exist". It tells the user "I can't look this up right now, please try again later".
- **No lookup for a malformed ID**: an ID must be T followed by four digits, and the program checks the format. If it is wrong, the agent asks the user to confirm it instead of guessing or filling it in.
- **Two systems disagree**: the agent shows the user both records, explains that the final status cannot be determined, and does not decide for the user which one is right.
- **No repeated lookups within one question**: once a transaction has been looked up, the agent reuses that result.
- **At most 5 rounds**: this prevents endless tool calls. When the limit is reached, the agent tells the user it could not finish this time and suggests trying again later or contacting a human agent. That message is also saved in the conversation history, so the record matches what the user saw.
- **No planning, on purpose**: the agent does not ask the model to write a full plan first. On each round it only picks the next step from its tools, sees the result, then decides what to do next. Which tools are available, whether parameters are valid and how many rounds it may run are all controlled by the program. There are three reasons. With only two tools and few steps, a plan is unnecessary. A plan is generated by the model at run time, so developers cannot predict it, and in banking mistakes are costly, so every step must be visible and traceable. And the agent can only read, not write; when write actions such as transfers are added later, they should also need human confirmation rather than being left to the model's own plan.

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

### Versions 4 to 5b: move what must be right from the prompt into the program

- **Version 4** (with the live demo): answers in the language of the question; when the program sees something like a verification code, it always adds a safety reminder, instead of relying on the model; the agent can prepare a ticket draft. Tests 41–44 were added. The script passed 44 of 44, but reading the answers found two that said too much (tests 30 and 43).
- **Version 5**: transaction details, guidance and safety reminders are drawn as cards by the program, and the model writes only one or two sentences. Stricter checks were added to every test. 36 of 44: two answers had no text at all, and many retold the guidance. Telling the model "don't retell it" was not enough.
- **Version 5b**: the guidance wording is no longer given to the model at all, and if the model writes nothing, the program adds a sentence. 35 of 44: the guidance was never retold and no answer was empty.

From version 4 the checks changed, so pass counts cannot be compared with earlier versions. The lesson across these versions: **what must be correct (amounts, guidance, safety reminders) is drawn by the program; the model only explains.**

### Not solved yet

- **Says too much**: in version 5b, 6 answers ran over 2 sentences and repeated the amount and payee already on the card.
- **Made up what it had done**: in test 8 the model said "I checked again" when the program had looked it up only once.
- **No fresh lookup in the same conversation**: asked about T1001 again in English, the agent answered from the earlier result without calling the tool.
- **Network timeouts**: a timeout currently just reports an error. Before launch, it needs a design for what to tell the user and whether to retry automatically.

Details and next steps are in section 8 of the [PRD](docs/PRD.en.md).

## The same problem as a Dify workflow

I also built a Dify chatflow for the same kind of questions. It first sorts a question into one of four routes (look up a transaction, search the knowledge base, hand off to a human, other), and answers rule questions by retrieving from three simulated bank documents. Notes and screenshots: [`docs/dify/`](docs/dify/README.md) (Chinese).

![Dify workflow: a question classifier splits into four routes; the knowledge-base route runs retrieval and then a model](docs/dify/01-workflow.webp)

- **In RAG, every fix revealed the next problem**: chunking split titles from their text, the classifier's boundaries were unclear, answers listed every document, and an internal note in a document was read out to the user. Each time I first found which step failed, then fixed that step.
- **Vector search worked; full-text search found nothing at all** in this Chinese knowledge base. Vector search always returns as many chunks as it is set to, so I limited it to the top one.
- **Fixed steps that must be auditable belong in a workflow; varied questions that need judgement suit an agent.** "Card fraud always goes to a human" is drawn into the workflow, visible and testable route by route; in the code agent it depends on the prompt and is not guaranteed.

## Tests

There are 44 test cases; see [`tests/cases.md`](tests/cases.md) for each one's expected action and pass criteria.

- `npm test`: runs all 44. Tests 1–10 and 16–44 call Claude; results are saved to `tests/last-run.md`
- `npm run test:tickets`: runs only 11–15 (reject, duplicate submit, unauthorised request, timeout, unconfirmed) without calling Claude

The full answers from every version are in `tests/v1-run.md` to `tests/v5b-run.md`, and on the [test evaluation page](https://bank-agent.wuqihang.com/#eval) of the live demo.

![Test evaluation page: stats, a table of what each version changed with its pass count, and per-case results](docs/eval.webp)

The script cannot catch every problem, such as one extra sentence, so a person still reads the answers each time.
