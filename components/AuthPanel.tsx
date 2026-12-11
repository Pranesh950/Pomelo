'use client'

import { useRouter } from 'next/navigation'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { AuthForm, type AuthMode } from '@/components/AuthForm'

type AuthContextValue = { open: (mode: AuthMode) => void }

const AuthContext = createContext<AuthContextValue | null>(null)

/**
 * Holds the sign-in and sign-up form over the landing page. The page passes
 * initialMode when /office sends a signed-out visitor back with ?auth=login.
 */
export function AuthPanelProvider({
  initialMode,
  children,
}: {
  initialMode?: AuthMode | null
  children: ReactNode
}) {
  const router = useRouter()
  const [mode, setMode] = useState<AuthMode | null>(initialMode ?? null)

  // Sign-up starts with onboarding on its own page. The modal is for log-in.
  const open = useCallback(
    (next: AuthMode) => {
      if (next === 'signup') {
        router.push('/start')
        return
      }
      setMode(next)
    },
    [router],
  )

  const close = useCallback(() => {
    setMode(null)
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('auth')) {
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [])

  useEffect(() => {
    if (!mode) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [mode, close])

  return (
    <AuthContext.Provider value={{ open }}>
      {children}
      {mode && (
        <div
          className="auth-modal home"
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'signup' ? 'Create your account' : 'Log in'}
        >
          <button className="auth-modal__scrim" type="button" aria-label="Close" onClick={close} />
          <div className="auth-modal__panel">
            <button className="auth-modal__close" type="button" aria-label="Close" onClick={close}>
              <span aria-hidden="true">×</span>
            </button>
            <AuthForm mode={mode} onSwitch={open} />
          </div>
        </div>
      )}
    </AuthContext.Provider>
  )
}

export function AuthTrigger({
  mode,
  className,
  ariaLabel,
  children,
}: {
  mode: AuthMode
  className?: string
  ariaLabel?: string
  children: ReactNode
}) {
  const context = useContext(AuthContext)
  if (!context) return null
  return (
    <button type="button" className={className} aria-label={ariaLabel} onClick={() => context.open(mode)}>
      {children}
    </button>
  )
}
