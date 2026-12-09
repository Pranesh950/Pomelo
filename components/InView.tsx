'use client'

import { useEffect, useRef, useState } from 'react'

/** Adds is-on while its child is on screen, so CSS motion runs only then. */
export function InView({
  className,
  ariaHidden = false,
  children,
}: {
  className: string
  ariaHidden?: boolean
  children: React.ReactNode
}) {
  const box = useRef<HTMLDivElement | null>(null)
  const [on, setOn] = useState(false)

  useEffect(() => {
    const element = box.current
    if (!element) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOn(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setOn(entry.isIntersecting), {
      threshold: 0.2,
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={box}
      className={on ? `${className} is-on` : className}
      aria-hidden={ariaHidden ? 'true' : undefined}
    >
      {children}
    </div>
  )
}
