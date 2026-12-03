import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthForm } from '@/components/AuthForm'
import { currentUser } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Log in — Pixel Dept.' }

export default async function LoginPage() {
  const me = await currentUser()
  if (me) redirect('/office')

  return (
    <div className="auth">
      <div style={{ width: '100%', maxWidth: 430 }}>
        <Link className="brand" href="/" style={{ marginBottom: 18 }}>
          <span className="brand__mark" aria-hidden="true">
            <i /> <i /> <i /> <i />
            <i /> <i /> <i /> <i />
            <i /> <i /> <i /> <i />
            <i /> <i /> <i /> <i />
          </span>
          <span>
            PIXEL DEPT.
            <br />
            <span className="brand__sub">MARKETING OFFICE</span>
          </span>
        </Link>
        <AuthForm mode="login" />
      </div>
    </div>
  )
}
