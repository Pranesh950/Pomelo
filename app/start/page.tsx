import { redirect } from 'next/navigation'
import { StartFlow } from '@/components/StartFlow'
import { currentUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Start your office · Polema' }

/** Onboarding, then the value screen, then the account. Sign-up only. */
export default async function StartPage() {
  const me = await currentUser()
  if (me) redirect('/office')
  return <StartFlow />
}
