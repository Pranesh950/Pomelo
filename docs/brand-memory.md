# Brand memory

One brief per owner. Every CMO and specialist call reads it, so the office
writes from the same voice, audience, offer and proof instead of guessing.

## Fields

One row in `brand_profiles` per `user_id` (`lib/db.ts`).

| Field | Used for |
| --- | --- |
| `name` | The credit line on a draft: “Written with Northwind's brief”. |
| `does` | What the company does, in one line. Every agent opens with it. |
| `audience` | The audience or ICP. Guides what matters in a reply. |
| `voice` | Do's and don'ts, one per line. Every agent follows them. |
| `offer` | The offer or products. Drives the call to action. |
| `proof` | The numbers the brand can quote, one per line. |
| `banned` | Words and phrases no agent may use. |
| `sample` | A sample of good writing. Kept in the panel for reference. |

The panel is one long form: plain labels, one 11 px helper line under each
field, Save and Cancel. There is no wizard and no partial step. Save writes the
whole row; Cancel returns every field to the saved values.

## How it reaches the agents

`lib/brand.ts` builds the block:

```
Brand brief: Northwind
- What it does: Books a plumber in under ten minutes.
- Audience: Homeowners with a burst pipe, usually after 6 pm.
- Voice: Plain words. Short sentences.; No hype, no exclamation marks.
- Offer: A booked plumber for a fixed call-out fee.
- Proof (the only numbers you may quote): 1,250 jobs booked last month.; …
- Never use these words: game-changing, revolutionary, disrupt
```

Then four rules:

- Never invent a number. Only use numbers that appear in the proof points.
- If a number is needed and none is given, write "Open question:" and name it.
- Follow the voice rules. Never use a banned word.
- Keep the audience in view.

The block goes into the system prompt of:

- the CMO (`cmoReply`),
- any specialist the CMO calls (`delegate_to_specialist`),
- a specialist chat (`aiChat`),
- a single desk document (`aiDocument`), which the studio and a job run use.

With no profile, `brandPrompt` returns an empty string and every call works as
it did before.

## What a draft keeps

When a draft is written, the brief text and the brand name are copied onto the
draft row (`brand_name`, `brand_snapshot`). Editing the profile later does not
change a draft that was already written. The draft shows one 11 px line at the
bottom: “Written with Northwind's brief”.

This applies to a job run (`createDraftFromRun`) and to `save_draft` from the
CMO.

## Limits

- One profile per owner. No per-agent voice overrides and no separate voice for
  a channel.
- No history: a save replaces the row. Only drafts keep a snapshot of the brief
  they used.
- The `sample` field is stored and shown, but it is not in the agent prompt yet.
- The block adds to the prompt on every call, so a very long brief costs tokens.
  The fields are capped in `sanitiseBrand`.
- Proof points are text. Nothing checks a draft against them, so an agent can
  still quote a number from the proof list in the wrong way.
