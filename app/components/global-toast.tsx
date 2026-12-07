// Menampilkan notifikasi global dengan peran aksesibilitas sesuai jenis pesan.
'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, X } from 'lucide-react'

export function GlobalToast({ notice, isError }: { notice: string; isError: boolean }) {
  // Portal baru boleh dipakai setelah komponen terpasang di browser.
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  // Jangan merender toast saat SSR atau ketika tidak ada pesan untuk diumumkan.
  if (!mounted || !notice) return null

  // Role alert meminta pembaca layar segera mengumumkan error; pesan biasa memakai status.
  return createPortal(
    <div className={`toast${isError ? ' toast-error' : ''}`} role={isError ? 'alert' : 'status'}>
      {isError ? <X size={17} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}{notice}
    </div>,
    document.body,
  )
}
