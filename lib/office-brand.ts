/**
 * Everything the office shows for one brand, in one shape. The page and the
 * brand switch both call this, so a switch shows exactly what a load shows.
 */

import type { Sql } from './db'
import { brandListStore, brandStore, currentBrand } from './brand-store.ts'
import { onlyBrand, switchRows } from './brands.ts'
import { loadDrafts, loadDraftsForRange } from './drafts-store.ts'
import { loadJobsWithRuns } from './jobs-store.ts'
import { monthRange, readMonth } from './calendar.ts'
import type { DraftRecord } from './drafts.ts'
import type {
  BrandData,
  BrandSwitchData,
  BrandVersionData,
  DraftData,
  JobData,
  OfficeData,
} from './types.ts'

export type BrandSlice = Pick<
  OfficeData,
  | 'currentBrandId'
  | 'brands'
  | 'archivedBrands'
  | 'brand'
  | 'brandVersions'
  | 'jobs'
  | 'drafts'
  | 'calendarMonth'
  | 'calendarDrafts'
  | 'calendarTotal'
>

/** The draft shape the office shows. The switch and the load share it. */
export function draftData(entry: DraftRecord): DraftData {
  return {
    id: entry.id,
    jobId: entry.jobId,
    role: entry.role,
    title: entry.title,
    body: entry.body,
    channel: entry.channel,
    status: entry.status === 'approved' ? 'approved' : 'draft',
    plannedAt: entry.plannedAt,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    approvedAt: entry.approvedAt,
    brandName: entry.brandName,
    brandSnapshot: entry.brandSnapshot,
    publishStatus: entry.publishStatus,
    publishError: entry.publishError,
    publishedAt: entry.publishedAt,
    sentCopy: entry.sentCopy,
    destination: entry.destination,
    attempts: entry.attempts,
    nextAttemptAt: entry.nextAttemptAt,
  }
}

export async function loadBrandSlice(
  sql: Sql,
  userId: string,
  monthInput: string | null | undefined,
): Promise<BrandSlice> {
  const month = readMonth(monthInput)
  const brand = await currentBrand(sql, userId)
  const brands = await brandListStore(sql).list(userId)
  const archivedBrands = await brandListStore(sql).list(userId, { archived: true })

  const jobRows = brand ? await loadJobsWithRuns(sql, userId, brand.id) : []
  const draftRows = brand ? await loadDrafts(sql, userId, brand.id) : []
  const brandVersions = brand ? await brandStore(sql).versions(userId, brand.id).catch(() => []) : []

  const range = monthRange(month)
  const calendar = brand
    ? await loadDraftsForRange(sql, userId, brand.id, range.from, range.to).catch(() => ({
        drafts: [],
        total: 0,
      }))
    : { drafts: [], total: 0 }

  return {
    currentBrandId: brand?.id ?? null,
    brands: switchRows(brands, brand?.id ?? null).map(
      (row): BrandSwitchData => ({
        id: row.id,
        name: row.name || 'Untitled brand',
        current: row.current,
        archivedAt: row.archivedAt,
      }),
    ),
    archivedBrands: archivedBrands.map(
      (row): BrandSwitchData => ({
        id: row.id,
        name: row.name || 'Untitled brand',
        current: row.id === brand?.id,
        archivedAt: row.archivedAt,
      }),
    ),
    brand: brand
      ? ({
          name: brand.name,
          does: brand.does,
          audience: brand.audience,
          voice: brand.voice,
          offer: brand.offer,
          proof: brand.proof,
          banned: brand.banned,
          sample: brand.sample,
          channelNotes: brand.channelNotes,
        } satisfies BrandData)
      : null,
    brandVersions: brandVersions.map(
      (version): BrandVersionData => ({
        id: version.id,
        savedAt: version.savedAt,
        snapshot: {
          name: version.snapshot.name,
          does: version.snapshot.does,
          audience: version.snapshot.audience,
          voice: version.snapshot.voice,
          offer: version.snapshot.offer,
          proof: version.snapshot.proof,
          banned: version.snapshot.banned,
          sample: version.snapshot.sample,
          channelNotes: version.snapshot.channelNotes,
        },
      }),
    ),
    jobs: jobRows
      .filter((entry) => entry.job.brandId === (brand?.id ?? null))
      .map(
      (entry): JobData => ({
        id: entry.job.id,
        title: entry.job.title,
        instruction: entry.job.instruction,
        role: entry.job.role,
        cadence: entry.job.cadence,
        minute: entry.job.minute,
        hour: entry.job.hour,
        days: entry.job.days,
        timezone: entry.job.timezone,
        status: entry.job.status,
        nextRunAt: entry.job.nextRunAt,
        lastRunAt: entry.job.lastRunAt,
        createdAt: entry.job.createdAt,
        runs: entry.runs,
      }),
    ),
    drafts: onlyBrand(draftRows, brand?.id ?? null).map(draftData),
    calendarMonth: month,
    calendarDrafts: onlyBrand(calendar.drafts, brand?.id ?? null).map(draftData),
    calendarTotal: calendar.total,
  }
}
