// Menyimpan elemen yang sedang fokus sebelum overlay dibuka agar fokus dapat dipulihkan.
import { useCallback, useRef } from 'react'

export function usePreviousElementFocus() {
  // Ref tidak memicu render dan menyimpan elemen agar fokus dapat dikembalikan setelah overlay ditutup.
  const previousFocus = useRef<HTMLElement | null>(null)
  const rememberFocus = useCallback(() => {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
  }, [])

  return { previousFocus, rememberFocus }
}
