# Calendar

A month view of the planned drafts. A draft already carries a planned slot
(`planned_at`), a channel and a state, so the calendar is a grouping problem,
not a new store. `lib/calendar.ts` holds the rules and is pure, so the tests
call it directly.

## Opening it

The sidebar has a **Calendar** row under Drafts. It shows one brand: the
current brand's drafts only, because the store is asked for that brand.

The view has:

- a month name with a left and a right chevron, and **Today**,
- one 11 px line above the grid: `12 drafts this month · 5 approved · 3 sent`,
- a weekday header row, Monday first,
- one cell per day, with the date and the day's drafts.

The month is in the URL as `?month=YYYY-MM`. Changing the month updates the URL
with `history.replaceState`, and opening `/office?month=2026-12` opens the
calendar on that month. A reload lands on the same month.

## What loads

The month, not the newest drafts. `monthRange(key)` returns the Monday before
the 1st and the Sunday after the last day, and `loadDraftsForRange` reads the
current brand's drafts whose `planned_at` falls inside that window. One query
and one count, both scoped by `(user_id, brand_id)`.

The cap of 80 is a safety net, not the load rule. When a month holds more than
80 drafts, the store returns the first 80 by `planned_at` and one 11 px line
appears under the counts: `Showing the first 80 of 118.`

A month change asks the store again (`calendar-month`). The page passes the
first month in `OfficeData`, so the first paint is already the right month.

## The grid

`monthGrid(key)` draws whole weeks from Monday. Days outside the month are
still drawn, in muted ink, and are not clickable. Today's date gets the same
6 px lime dot the live state uses. No other mark.

`calendarDrafts(drafts, month, brandId)` keeps drafts whose `planned_at` falls
in that month and brand. A draft with no `planned_at`, or an unreadable one, is
left out. The day comes from the UTC date, so a planned slot has one home.

`calendarByDay` groups those drafts by `YYYY-MM-DD`, and each day is in time
order.

`draftsByDay` groups every loaded draft, month or not, and the grid uses it.
So a draft on a leading or trailing day is drawn, in the same layout, in the
muted ink of those dates. Those cells are not clickable as days, but an item in
one still opens its draft. The month counts read only `calendarByDay`.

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
- A day with drafts also has a small **Move to…** field: a date input that moves
  that day's drafts to the date you pick, for people who do not drag.

## Moving a draft

Drag a day item onto another day. The day under the cursor gets a hairline
outline; on drop, `draft-move` sets the draft's `planned_at` to the new day.

`movedPlannedAt` keeps the draft's time of day in the brand's zone. A draft with
no time gets 09:00. The brand's zone is its newest job's `timezone`, or UTC when
it has no job. The wall clock is what is kept, so a move across a daylight
saving change keeps the time you see.

A sent draft never moves. It is not draggable, `canMove` says no, the store
update also carries `publish_status <> 'sent'`, and `moveDay` leaves it out. The
drag does nothing and says nothing. The same rule covers the Move to… field.

After the move the action returns the month again, so the counts and the grid
come from the store, not from a guess.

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
6. the grid, the month name and the URL month hold,
7. a month loads its own grid: drafts 40 days before and after today each show
   in their own month and in neither other,
8. the move keeps the time of day, gives a draft with no time 09:00 in the
   brand's zone, keeps the wall clock across a daylight saving change, and
   refuses a sent draft,
9. a brand switch returns the new brand's jobs and drafts, with no reload.

## Limits

- The muted days before and after the month draw their drafts, but are not
  clickable as days, so their day panel cannot open.
- A month with more than 80 drafts shows its first 80, with the line that says
  so. There is no paging.
- The move covers a whole day: picking a date in the day panel moves every
  movable draft of that day. One draft at a time is the drag.
- The grid uses UTC days, so a draft planned near midnight may sit on the next
  day for an owner far east or west.
- Failed and approved use the same ink square, because the palette has no red.
