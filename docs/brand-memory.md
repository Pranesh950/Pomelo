# Brand memory

One brief per brand. Every CMO and specialist call reads the current brand's
brief, so the office writes from the same voice, audience, offer and proof
instead of guessing. An owner may run more than one brand; see
`docs/brands.md` for the switcher, the archive and the per-brand scope.

## Fields

One row in `brands` per brand (`lib/db.ts`), keyed by `brand_id` on every job,
draft and saved version. The old `brand_profiles` table is migration input only.

| Field | Used for |
| --- | --- |
| `name` | The switcher, the credit line and the panel title. |
| `does` | What the company does, in one line. Every agent opens with it. |
| `audience` | The audience or ICP. Guides what matters in a reply. |
| `voice` | Do's and don'ts, one per line. Every agent follows them. |
| `offer` | The offer or products. Drives the call to action. |
| `proof` | The numbers the brand can quote, one per line. |
| `banned` | Words and phrases no agent may use. |
| `sample` | A sample of good writing. The first 600 characters go into the prompt. |
| `channelNotes` | One note per channel: `linkedin: 2 short paragraphs, no hashtags`. |

The panel is one long form: plain labels, one 11 px helper line under each
field, Save and Cancel. There is no wizard and no partial step. Save writes the
whole row; Cancel returns every field to the saved values.

The panel also has:

- a **Website** field and a **Read site** button (see below), and
- a **History** row under Save and Cancel, for this brand only.

Save writes the current brand. The panel never shows another brand's brief or
history. `New brand` opens the same form with an empty brief; the name is
required and the brief is not.

### Cuts and a thin brief

`BRAND_LIMITS` in `lib/brand.ts` holds the cap for each field. When a paste is
over the cap, `cutFields` names the field and the panel shows one 11 px line:
“Cut at 300 characters. The rest is not saved.” The cut is never silent.

Before Save, if `audience` or `voice` is under 20 characters, one 11 px line
says the brief is thin. The owner can still save. `brandThin` decides it.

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
- Channel note (LinkedIn): 2 short paragraphs, no hashtags.
- Style sample: "Your pipe is leaking. We can have someone there tonight."
```

Then these rules:

- Never invent a number. Only use numbers that appear in the proof points.
- If a number is needed and none is given, write "Open question:" and name it.
- Follow the voice rules. Never use a banned word.
- Keep the audience in view.
- The style sample shows rhythm and length. Copy that, never its topic.

The sample is cut to its first 600 characters (`SAMPLE_PROMPT_CHARS`) and ends
with `…` when it was cut. `brandBlock`, which is stored on a draft, leaves the
sample out.

A **channel note** goes in only when the call knows its channel, and only the
line for that channel is used. With no note for that channel, nothing is added.

The block goes into the system prompt of:

- the CMO (`cmoReply`),
- any specialist the CMO calls (`delegate_to_specialist`),
- a specialist chat (`aiChat`),
- a single desk document (`aiDocument`), which the studio and a job run use.

A job run knows its channel from the job title and instruction, so it passes it
to `brandPrompt`.

With no profile, `brandPrompt` returns an empty string and every call works as
it did before.

## What a draft keeps

When a draft is written, the brief text and the brand name are copied onto the
draft row (`brand_name`, `brand_snapshot`). Editing the profile later does not
change a draft that was already written. The draft shows one 11 px line at the
bottom: “Written with Northwind's brief”.

The snapshot includes the channel note for the draft's channel. This applies to
a job run (`createDraftFromRun`) and to `save_draft` from the CMO.

## History

Every save writes a row to `brand_profile_versions`: `user_id`, `brand_id`,
`snapshot`, `saved_at`. Nothing is deleted, and one brand's history never mixes
with another's. The panel lists the last 20 saves, newest first,
each with the saved time, **View** and **Restore**.

- **View** shows the fields of that version, read only.
- **Restore** writes that brief back as a **new** version, through
  `restoreBrand`. It does not delete or reorder history.

## Import from a site

The **Website** field and **Read site** button fill the form from a real page.
`lib/brand-import.ts`:

1. fetches the home page (10 s limit, through `fetchPage` in `lib/web.ts`),
2. finds one linked about page from the links on the page and fetches it,
3. sends at most 8,000 characters to the model,
4. asks the model for a JSON brief in the same fields.

It follows at most 3 pages; in practice the home page and one about page. The
URL is used for the read only. It is not saved and it never enters a prompt.

A failure is a plain 11 px line under the field, and the form is unchanged:

- the site did not answer within 10 seconds,
- the page had almost no readable text,
- the page could not be read (bad address, private network, HTTP error),
- the model did not return a brief.

Nothing is saved until the owner presses Save. `mergeImportedBrief` fills only
the fields the model returned, and an empty imported field keeps what the owner
typed.

## Limits

- One brief per brand. Channel notes change the brief per channel, but there is
  still no per-agent voice override.
- An archived brand keeps its brief and history, but the panel edits only the
  current, live brand.
- History is capped at 20 rows in the panel and never pruned. There is no
  compare-two-versions view, and no way to delete an old version.
- An import reads the home page and one about page only. Pages behind a login,
  a JavaScript-only page or a page with no text fail with a plain line.
- The sample and the channel notes add to the prompt on every call, so a long
  brief costs tokens.
- Proof points are text. Nothing checks a draft against them, so an agent can
  still quote an allowed number in the wrong way.
