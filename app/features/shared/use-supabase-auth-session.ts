// Memeriksa sesi Supabase dan mengikuti perubahan autentikasi akun.
import { useEffect, type Dispatch, type SetStateAction } from 'react'
import { supabase } from '@/lib/supabase'
import type { Role, AccountApprovalStatus } from '@/app/types/data-akun-pengelola'

type AuthUser = { id: string; email: string } | null
type UserProfile = {
  id: string
  fullName: string
  role: Role
  approvalStatus: AccountApprovalStatus
  isActive: boolean
  requestedRole: Role
} | null

export function useSupabaseAuthSession({
  setAuthUser,
  setAuthLoading,
  setProfile,
  setConnectionError,
  setReady,
}: {
  setAuthUser: Dispatch<SetStateAction<AuthUser>>
  setAuthLoading: Dispatch<SetStateAction<boolean>>
  setProfile: Dispatch<SetStateAction<UserProfile>>
  setConnectionError: Dispatch<SetStateAction<string>>
  setReady: Dispatch<SetStateAction<boolean>>
}) {
  // Periksa sesi awal, lalu dengarkan login/logout agar profil dan data halaman dimuat ulang.
  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return
      setAuthUser(session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null)
      setAuthLoading(false)
    }).catch((error: unknown) => {
      if (!active) return
      setConnectionError(error instanceof Error ? error.message : 'Sesi Supabase tidak dapat diperiksa.')
      setAuthLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null)
      setProfile(null)
      setConnectionError('')
      setReady(false)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])
}
