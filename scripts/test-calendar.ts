/**
 * Proves the calendar grouping, without a DOM or a database:
 * 1. a draft lands on its planned day, and only under the current brand;
 * 2. a draft with no planned_at never appears;
 * 3. the month counts match the drafts;
 * 4. a failed draft keeps its state, whatever else is true of it;
 * 5. another owner's brand sees an empty month;
 * 6. the grid, the month name and the URL month hold.
 *
 *   npm run test:calendar
 */

import assert from 'node:assert/strict'
import {
  calendarByDay,
  calendarDrafts,
  calendarLine,
  draftState,
  monthCounts,
  monthGrid,
  monthKeyOf,
  monthTitle,
  readMonth,
  shiftMonth,
  type CalendarDraft,
} from '../lib/calendar.ts'

const BRAND_A = 'brand-northwind'
const BRAND_B = 'brand-pipe-show'

function draft(over: Partial<CalendarDraft> & { id: string }): CalendarDraft {
  return {
    brandId: BRAND_A,
    title: 'A draft',
    channel: 'linkedin',
    status: 'draft',
    plannedAt: '2026-12-11T09:00:00.000Z',
    publishStatus: 'not_queued',
    ...over,
  }
}

const DRAFTS: CalendarDraft[] = [
  draft({ id: 'a1', title: 'Fixed fee', plannedAt: '2026-12-11T09:00:00.000Z' }),
  draft({ id: 'a2', title: 'Burst pipe', plannedAt: '2026-12-11T07:00:00.000Z' }),
  draft({ id: 'a3', title: 'No date', plannedAt: null }),
  draft({ id: 'a4', title: 'Last month', plannedAt: '2026-11-30T09:00:00.000Z' }),
  draft({ id: 'a5', title: 'Next month', plannedAt: '2027-01-02T09:00:00.000Z' }),
  draft({ id: 'b1', brandId: BRAND_B, title: 'Episode 12', plannedAt: '2026-12-11T18:00:00.000Z' }),
  draft({ id: 'b2', brandId: BRAND_B, title: 'Clip', plannedAt: '2026-12-20T09:00:00.000Z' }),
]

async function main() {
  // 1. A draft lands on its planned day, and only under its brand.
  {
    const byDay = calendarByDay(DRAFTS, '2026-12', BRAND_A)
    const day = byDay['2026-12-11'] ?? []
    assert.deepEqual(day.map((item) => item.id), ['a2', 'a1'], 'the day holds its drafts in time order')
    assert.equal(byDay['2026-12-20'], undefined, 'another brand\'s day is not in this brand\'s month')
    assert.equal(day.some((item) => item.brandId === BRAND_B), false, 'no other brand slips in')

    const other = calendarByDay(DRAFTS, '2026-12', BRAND_B)
    assert.deepEqual(other['2026-12-11']?.map((item) => item.id), ['b1'], 'the other brand sees its own')
    assert.equal(other['2026-12-11']?.some((item) => item.title === 'Burst pipe'), false, 'and not ours')
    console.log('ok 1: a draft lands on its planned day, under its brand only')
  }

  // 2. A draft with no planned_at never appears.
  {
    const items = calendarDrafts(DRAFTS, '2026-12', BRAND_A)
    assert.equal(items.some((item) => item.id === 'a3'), false, 'an undated draft never appears')
    assert.equal(items.some((item) => item.plannedAt === null), false, 'no item has an empty date')
    assert.equal(items.length, 2, 'only the two dated drafts of this brand count')

    const dirty = [draft({ id: 'bad', plannedAt: 'not a date' })]
    assert.equal(calendarDrafts(dirty, '2026-12', BRAND_A).length, 0, 'an unreadable date is left out')
    console.log('ok 2: a draft with no planned_at never appears')
  }

  // 3. The month counts match the drafts.
  {
    const items = calendarDrafts(DRAFTS, '2026-12', BRAND_A)
    const counts = monthCounts(items)
    assert.deepEqual(counts, { total: 2, approved: 0, sent: 0 }, 'two drafts, none approved')
    assert.equal(calendarLine(counts), '2 drafts this month · 0 approved · 0 sent', 'the line reads right')
    assert.equal(calendarLine(monthCounts([])), '0 drafts this month · 0 approved · 0 sent', 'an empty month reads right')
    assert.equal(calendarLine({ total: 1, approved: 1, sent: 0 }), '1 draft this month · 1 approved · 0 sent', 'a single draft is not plural')

    const mixed = [
      draft({ id: 'm1', status: 'approved' }),
      draft({ id: 'm2', status: 'approved', publishStatus: 'sent' }),
      draft({ id: 'm3', publishStatus: 'failed' }),
      draft({ id: 'm4' }),
    ]
    assert.deepEqual(
      monthCounts(calendarDrafts(mixed, '2026-12', BRAND_A)),
      { total: 4, approved: 2, sent: 1 },
      'approved and sent are counted from the drafts',
    )
    console.log('ok 3: the month counts match the drafts')
  }

  // 4. A failed draft keeps its state colour.
  {
    assert.equal(draftState(draft({ id: 'f1', publishStatus: 'failed' })), 'failed', 'failed shows failed')
    assert.equal(
      draftState(draft({ id: 'f2', publishStatus: 'failed', status: 'approved' })),
      'failed',
      'a failed draft that was approved still shows failed',
    )
    assert.equal(draftState(draft({ id: 's1', publishStatus: 'sent' })), 'sent', 'sent shows sent')
    assert.equal(draftState(draft({ id: 'a1', status: 'approved' })), 'approved', 'approved shows approved')
    assert.equal(draftState(draft({ id: 'd1' })), 'draft', 'an unapproved draft stays quiet')
    assert.equal(draftState(draft({ id: 'q1', publishStatus: 'queued' })), 'draft', 'a queued draft is not sent')
    console.log('ok 4: a failed draft keeps its state')
  }

  // 5. Another owner's brand sees an empty month.
  {
    const theirs = calendarDrafts(DRAFTS, '2026-12', 'brand-someone-else')
    assert.equal(theirs.length, 0, 'an unknown brand sees nothing')
    assert.deepEqual(monthCounts(theirs), { total: 0, approved: 0, sent: 0 }, 'and counts zero')
    assert.deepEqual(calendarByDay(DRAFTS, '2026-12', 'brand-someone-else'), {}, 'with no days at all')
    console.log('ok 5: another owner\'s brand sees an empty month')
  }

  // 6. The grid, the month name and the URL month hold.
  {
    const days = monthGrid('2026-12')
    assert.equal(days.length % 7, 0, 'the grid is whole weeks')
    assert.deepEqual(days.map((day) => day.key).slice(0, 2), ['2026-11-30', '2026-12-01'], 'December 2026 starts on a Tuesday, so Monday belongs to November')
    assert.equal(days[0].inMonth, false, 'the leading Monday is drawn muted')
    assert.equal(days.filter((day) => day.inMonth).length, 31, 'December has 31 days')
    assert.equal(monthGrid('2026-11')[0].inMonth, false, 'November 2026 starts on a Sunday, so six days lead it')
    assert.equal(monthGrid('2026-06')[0].key, '2026-06-01', 'a month that starts on Monday starts the grid')
    assert.equal(monthGrid('2026-06')[0].inMonth, true, 'and that Monday is in the month')

    assert.equal(monthTitle('2026-12'), 'December 2026', 'the month name is readable')
    assert.equal(shiftMonth('2026-12', 1), '2027-01', 'next month crosses the year')
    assert.equal(shiftMonth('2026-01', -1), '2025-12', 'the month before January')
    assert.equal(readMonth('2026-12'), '2026-12', 'a good month from the URL is kept')
    assert.equal(readMonth('nonsense', new Date('2026-12-11T00:00:00Z')), '2026-12', 'a bad month falls back to this month')
    assert.equal(readMonth('2026-13', new Date('2026-12-11T00:00:00Z')), '2026-12', 'a month out of range falls back')
    assert.equal(readMonth(null, new Date('2026-12-11T00:00:00Z')), '2026-12', 'a missing month falls back')
    assert.equal(monthKeyOf(new Date('2026-12-31T23:00:00Z')), '2026-12', 'a date becomes its month')
    console.log('ok 6: the grid, the month name and the URL month hold')
  }

  console.log('PASS: 6 checks')
}

main().catch((error) => {
  console.error('FAIL:', error instanceof Error ? error.message : error)
  process.exitCode = 1
})
