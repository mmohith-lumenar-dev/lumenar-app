# The Lumenar app API

`openapi.yaml` is the agreement between the web app and the backend. The app's types are generated from it, so change
the file first, then the code on either side.

## How a request travels

    browser --session cookie--> your backend (/api) --sk-lmn key--> Inferstack gateway (/v1)

The browser never sees an `sk-lmn` key or the gateway's address. The backend picks the key for the person's company,
and forwards only the routes in this file. A general "forward anything" proxy would open the whole gateway to every member.

- **Session:** cookie `lumenar_session`, set with HttpOnly, Secure and SameSite=Lax.
- **Changes:** anything but GET must carry `X-Lumenar-App: 1`. Refuse it otherwise.
- **Errors:** `{"error": {"code", "message", "fields"}}`. The app shows `message` as it is, so keep it to one plain sentence.
- **Dates** are ISO 8601 with a zone. People, teams and sources are ids, never names.
- **Unknown values:** the app ignores event types it doesn't know, so new ones can be added safely.

## Confirmed and proposed

Each operation backed by the gateway has an `x-inferstack` line.

- `confirmed`: the route and fields were read from the published Lumenar Console on 24 December 2026. They have not been
  tried against a running gateway, because it did not answer that day.
- `proposed`: our best guess. Today that is only `/platform/keys`. The architecture diagrams show accounts, keys and
  billing in the gateway, but the Console does not use them. The gateway's own `/openapi.json` would settle it.

Everything else is a product route that Inferstack does not have: schedules, approvals, connections, rules, people, audit.

## What the server has to enforce

The app hides and explains. It does not protect. All of this must hold for someone calling the API by hand:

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

`src/mock/` in the app follows these rules, and its tests describe them. Use it as the reference.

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

**The GPU is off at night.** A run may stay `queued` for minutes while a machine starts. Report the engine as `starting`,
not `down`, and keep the run queued instead of failing it. The app explains the wait.
