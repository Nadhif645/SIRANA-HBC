// Menyimpan status sesi, profil akun, dan kesiapan pemuatan aplikasi.
import { useState } from 'react'
import type { AccountApprovalStatus, Role } from '@/app/types/data-akun-pengelola'
import { supabase } from '@/lib/supabase'

export function useAuthenticationState() {
  const [ready, setReady] = useState(false)
  const [authLoading, setAuthLoading] = useState(Boolean(supabase))
  const [authUser, setAuthUser] = useState<{ id: string; email: string } | null>(null)
  const [profile, setProfile] = useState<{
    id: string
    fullName: string
    role: Role
    approvalStatus: AccountApprovalStatus
    isActive: boolean
    requestedRole: Role
  } | null>(null)
  const [connectionError, setConnectionError] = useState(
    supabase
      ? ''
      : 'Konfigurasi Supabase belum lengkap. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY di .env.local.',
  )

  return {
    ready,
    setReady,
    authLoading,
    setAuthLoading,
    authUser,
    setAuthUser,
    profile,
    setProfile,
    connectionError,
    setConnectionError,
  }
}
