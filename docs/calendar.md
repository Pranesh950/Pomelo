# Calendar

A month view of the planned drafts. A draft already carries a planned slot
(`planned_at`), a channel and a state, so the calendar is a grouping problem,
not a new store. `lib/calendar.ts` holds the rules and is pure, so the tests
call it directly.

## Opening it

The sidebar has a **Calendar** row under Drafts. It shows one brand: the
current brand's drafts only, because the office page loads drafts for that
brand.

The view has:

- a month name with a left and a right chevron, and **Today**,
- one 11 px line above the grid: `12 drafts this month · 5 approved · 3 sent`,
- a weekday header row, Monday first,
- one cell per day, with the date and the day's drafts.

The month is in the URL as `?month=YYYY-MM`. Changing the month updates the URL
with `history.replaceState`, and opening `/office?month=2026-12` opens the
calendar on that month. A reload lands on the same month.

## The grid

`monthGrid(key)` draws whole weeks from Monday. Days outside the month are
still drawn, in muted ink, and are not clickable. Today's date gets the same
6 px lime dot the live state uses. No other mark.

`calendarDrafts(drafts, month, brandId)` keeps drafts whose `planned_at` falls
in that month and brand. A draft with no `planned_at`, or an unreadable one, is
left out. The day comes from the UTC date, so a planned slot has one home.

`calendarByDay` groups those drafts by `YYYY-MM-DD`, and each day is in time
order.

## The item

One line of 12 px text per draft:

- a 6 px square on the left, colour only:
  - not approved: ink at 20%,
  - approved: ink,
  - sent: lime,
  - failed: ink (the palette has no red, so failed is dark ink),
- the channel in muted ink: `Note`, `Post`, `LinkedIn`, `Email`, `Other`,
- the title, cut to one line with an ellipsis.

The square is the only state marker. There is no label and no second row.

## Clicks

- A day opens a small panel below the month name with that day's drafts, in
  time order. Each row opens the draft you already have.
- An item goes straight to that draft.
- An empty day says "Nothing planned on this day."

## Empty month

When the month has no draft, the grid is replaced by one centred 13 px line,
"Nothing planned this month yet.", and under it an 11 px line, "A job with a
schedule fills this." There is no illustration and no button.

## Counts

`monthCounts` counts the month's drafts:

- `total`: every draft in the month,
- `approved`: drafts with `status = 'approved'` (a sent draft is still
  approved),
- `sent`: drafts with `publish_status = 'sent'`.

`calendarLine` writes the line and gets the singular right: "1 draft this
month".

## On a phone

Below 560 px the cells keep the date and the squares, and drop the channel and
title text. The grid stays seven columns, so it still reads as a month instead
of a scroll of numbers.

## Tests

`npm run test:calendar` covers:

1. a draft lands on its planned day, and only under its brand,
2. a draft with no `planned_at` never appears,
3. the month counts match the drafts,
4. a failed draft keeps its state, even when it was approved,
5. another owner's brand sees an empty month,
6. the grid, the month name and the URL month hold.

## Limits

- The month is a view, not a planner. A draft's `planned_at` is set by its job
  run; the calendar cannot move a draft to another day.
- Drafts are loaded for the month from the existing list (newest 80). A brand
  with more than 80 drafts would show a short month.
- The grid uses UTC days, so a draft planned near midnight may sit on the next
  day for an owner far east or west.
- Failed and approved use the same ink square, because the palette has no red.
