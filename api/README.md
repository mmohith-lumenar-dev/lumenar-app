# The Lumenar app API

This is the web app only. The backend is yours. `openapi.yaml` lists every call the screens make and the fields they read,
so you can see what to connect. If your names or shapes differ, say so: the change is made in `src/api/`, not in the screens.

## Connect it

1. Copy `.env.example` to `.env.local` and set `LUMENAR_API=http://localhost:8080` (your server). Run `npm run dev`.
   The app now sends every call to `/api/app` on your server. Without that line it runs on sample data.
   Set `WEB_PUBLIC_URL=http://localhost:5190` on your server, so that signing in comes back to the app.
2. Start with signing in and `GET /me`. With those the app opens. A route that isn't built yet should answer 404 or 501: its
   page then says "This part isn't connected yet". Any other error in `/workspace` or `/agents` stops the app from opening.
3. Then add the rest in any order.

To see only the platform pages with a real Inferstack, set `INFERSTACK_URL` and `INFERSTACK_KEY` instead. The key stays in the
development process and never reaches the browser.

**Deploy:** `npm run build` makes plain files in `dist/`. Serve them from the same address as `/api/app`, and answer unknown paths
with `index.html`. The page allows calls to its own address only.

## Signing in

The page offers Microsoft and Google. In `npm run dev` with `LUMENAR_API` set it also offers your `mock` sign-in; no build does.
Refuse `mock` on a live server. A session that has ended must answer 401 on every route, and `/me` is asked again every minute.

`e2e/stand-in.mjs` is a tiny server for the browser tests. It only shows that the app opens with nothing but `/me`.

## The first version

One kind of agent: it reads one source, writes, asks for a yes and sends one email, or shows the result in Lumenar.

Useful order: sign-in, `/me`, `/workspace` and `/agents` (an empty list is fine), then `/apps`, `/sources`, `/connections` and
`/requests`, then `/people` and `/teams`, then `/audit`, then drafts, runs and approvals.

- **`/apps` is never empty.** Apps, plugins and MCP servers share this list. Return the apps and leave out the other two. The
  app that sends email has the id `mail` and a tool named exactly `Send email`.
- **`/teams`** leaves out the kind `customers`, because one message to each customer is a group approval. `items` stays null.
- **`not_sent`** on an approval means that someone said yes, sending failed and nothing left. `reason` says why in one sentence.
- **An assistant's approval** has no `agent_id`, and its `run_id` is the id of the task that asks. Its `agent_name` is "Your
  assistant" and `subject` is the subject of the email.

## Chats

The front of the app. Until `GET /chats` exists and answers 404, the app opens on the page that describes a job, so the rest can be
released first. With any other error there the app opens, and says that some of it didn't load.

- **Every event is the whole message.** The app keeps whichever version is further along, so a repeated or late event does no harm. After each
  new connection it also asks for the chat once, and every 5 seconds while an answer is being made.
- **`client_id`** stays the same when the app tries again. Return the same `message` and `reply` then, also while the answer is being made.
- **The answer goes on without the page.** The app says so. `stop` keeps what is there.
- **Questions and drafts** are in `GET /approvals` and `GET /drafts` before their ids are on the message. The app shows them as cards in the chat.
  A chat never says yes by itself.
- **`label` of a step** and **`error`** are shown as they are. Say what was done in plain words, never the name of a tool.
- **`text` is Markdown.** HTML in it is shown as text, images become links, and only web and email addresses can be opened.
- **Refusing:** 409 `consent_required` shows the privacy notice and then sends the message again. For `busy`, `paused`, `rate_limited` and `too_many` the app
  shows your `message` next to what the person wrote, and keeps it. An admin can end a pause right there. A turn that can't start may also answer 202
  with a `failed` reply that says why.

## Who someone works with

`operator`, `workspace` and `may_join` on `/me` may be missing on an older server, and the app then works as before. With `may_join`, someone new is
asked whether to join that domain or work alone, before the privacy notice, because agreeing to it counts as having made something.
`POST /workspace/join` answers the new `/me`, and the app then asks for everything again. After something was made, answer 409 `not_empty`.
`role` is the role in the person's own workspace. With `kind: personal` the app hides people, invites and company accounts. Pages about the
models are only for an `operator`. The app asks everyone's server whether the models answer, to explain a wait, and takes a 403 there calmly. The server still has to refuse all of it.

**Leaving and removing** are offered only when `workspace.kind` is `company` and `workspace.domain` is set. `POST /workspace/leave` answers the new
`/me`, and the app asks for everything again. `personal_workspace` there counts as done, because the answer to an earlier try may have got lost. The
app has its own words for `last_admin`, `not_supported` and `yourself`. In such a company with nobody in `GET /people` as an active admin, pages that
need one say that Lumenar's team sets up the first. Members need that list too, without the invites.

## A person's own assistant

The brief, meetings, follow-ups, documents, writing style, personal rules and important people. Each is a page of its own, so any
of them can come later: until then its page says "This part isn't connected yet".

- **A list never says why it is empty.** The app looks at `/consent`, `/connections` and `/workspace` and says it above the list.
- **202 means started.** The app keeps the `task_id` on the device and asks `GET /tasks/{id}` until it is over. A task may answer
  404 for up to a minute after it was started. After that the page says that it can't be found.
- **A question** is in `GET /approvals` before `approval_id` shows up on the task.
- **`Idempotency-Key`** is the same when the app tries again after no answer or a 5xx, so nothing may start twice.
- **Working hours** are always sent with `timezone`.
- **An approval that isn't a message**, such as answering a meeting or sharing a file, has nobody in `recipients`. `body` says
  exactly what will happen. The page then says "done" instead of "sent", and offers no edit. If you refuse an edit for another
  reason, the page shows your `message` and keeps what the person typed.
- **A message that can't be edited**, such as a suggested meeting time, says `editable: false`. The page then offers no edit.
- **Consent:** answer 409 `consent_required` wherever it is missing. The app shows your notice from `/consent/notice`, sends back exactly the
  version that was shown, and repeats the call. Without the consent routes it only shows your `message`.
- **Reading a sentence** can take a minute. The app waits, lets the person leave the page, and keeps their words if it fails. It shows
  your `message` next to the box, so say what to do next in it.
- **`next_run_at`** is the only thing the app promises a run from. Leave it null whenever nothing would run.
- **Company rules** (`PATCH /workspace`): an admin can block sending or sending outside, limit the people per message, block outside
  addresses, turn personal accounts off, choose what is hidden from the AI, and tick off the checklist. The rest is shown as it is or not
  at all. If you refuse a change, the switch goes back and the page shows your `message`. A rule that can't be turned off says `locked: true`.
- **Time zone:** the first step after signing in sends the browser's `timezone`. If you don't know that zone, the app sends the step again
  without it.
- **People:** an invite gives a role, and may let someone in who couldn't join by themselves. The page says so before it is sent. When the invite was kept but no email went out, answer
  409 `invite_not_sent`: the page shows your `message` and asks for the list again.
- **Notifications:** a channel is connected first and ticked after that. Ticking one that isn't connected is refused. `result` means that a
  result is ready, with a link and never the text.
- **Hidden numbers:** `held_back.columns` on a run may name kinds of data, such as card numbers. An empty list says nothing, so the page
  never turns it into "nothing was hidden".
- **Keys** that were revoked leave the list.

Routes marked `x-release: later` are not called yet. The screens for them are finished, and only the one-file demo shows them
(`__LATER__` in `vite.config.ts`).

## Four routes to pass through

The app reads Inferstack's own field names, so these need no work beyond adding the key.

| The app calls | Inferstack |
|---|---|
| `GET /api/app/inferstack/health` | `GET /health` (leave out each engine's `url`) |
| `GET /api/app/inferstack/models` | `GET /v1/models` |
| `GET /api/app/inferstack/ledger?limit=` | `GET /v1/inferstack/ledger` |
| `GET /api/app/inferstack/stats` | `GET /v1/inferstack/stats` |

## How a request travels

    browser --session cookie--> your backend (/api/app) --sk-lmn key--> Inferstack

The browser never sees an `sk-lmn` key or the gateway's address. Pass on only the routes the app uses: a general "forward
anything" rule would open the whole gateway to every member.

- **Session:** cookie `lumenar_session`, set with HttpOnly, Secure and SameSite=Lax.
- **Changes:** anything but GET must carry `X-Lumenar-App: 1`. Refuse it otherwise.
- **Errors:** `{"error": {"code", "message", "fields"}}`. The app shows `message` as it is, so keep it to one plain sentence.
- **Dates** are ISO 8601 with a zone. People, teams and sources are ids, never names.
- **Unknown values:** the app ignores event types it doesn't know, so new ones can be added safely.

## Confirmed and proposed

Each operation backed by the gateway has an `x-inferstack` line.

- `confirmed`: the route and fields were read from the published Lumenar Console on 24 December 2026. Health, models, stats,
  ledger and keys were also tried against a gateway on a developer's machine on 29 December 2026.
- `proposed`: our best guess. Nothing is, today.

The four routes above are passed on as they are. Keys are not: the gateway's own field names and times differ from `ApiKey`, so
the backend turns them into the shape in the contract.

Everything else is a product route that Inferstack does not have: schedules, approvals, connections, rules, people, audit.

## What the app relies on

How you build it is yours to decide. The app only shows and explains; it can't protect anything by itself. Its screens tell
people that the following is true, so tell us if any of it isn't, and we change the screen:

1. **Roles.** Admin-only operations say so in their summary. A person only sees agents they own or were given.
2. **Held-back data.** Protected columns, then patterns in the text, are removed before anything reaches Inferstack, is
   stored, or is logged. Logs name the rule, never the value.
3. **The gate.** Every send passes the same check twice: when someone says yes, and again at `send_at`. If a rule changed in
   between, the approval goes back to `waiting`. An edited message is checked like any other.
4. **The 20 seconds.** The server waits and sends, not the browser. Closing the tab changes nothing.
5. **One answer.** `revision` stops two people answering the same question. `Idempotency-Key` stops a repeated click from
   sending twice.
6. **Tests send nothing.** A run with `trigger: test` can't reach any tool that changes something.
7. **Publishing** needs a passed test of exactly this plan.

`src/mock/` is only sample data, so the app can be opened and tested without your backend. It is not in the product build,
and nothing in it needs copying.

## How the product maps onto Inferstack

| Product | Inferstack |
|---|---|
| Agent | One agent, plus the schedule, data, recipients and gate that the backend keeps |
| Run, or one week of a test | One task and its run. The input is the data after the rules |
| `routing: balanced, cost, quality` | `X-Inferstack-Policy`, or the agent's `policy` |
| `engine` | The explicit model. It wins over the policy |
| `budget_usd` | The agent's `budget_usd` |
| `session_id: agent:<id>` | Set by the gateway. All runs of an agent share one session |

**Keep the instructions the same from run to run.** They are the cached prefix. Anything that changes, such as
`{last_week}`, belongs in the task input. In the instructions it would make the engine read everything again on every run.
