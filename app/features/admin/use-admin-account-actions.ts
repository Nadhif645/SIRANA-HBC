// Menangani perubahan peran, persetujuan, aktivasi, dan penghapusan akun oleh Admin.
import { supabase } from '@/lib/supabase'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import type { AccountApprovalStatus, ManagedAccount, Role } from '@/app/types/data-akun-pengelola'

type AccountUpdater = (accounts: ManagedAccount[]) => ManagedAccount[]

export function useAdminAccountActions({
  accounts,
  currentUserId,
  confirm,
  announce,
  updateAccounts,
}: {
  accounts: ManagedAccount[]
  currentUserId: string | null
  confirm: (message: string, title?: string) => Promise<boolean>
  announce: (message: string) => void
  updateAccounts: (updater: AccountUpdater) => void
}) {
  // Simpan peran di profiles, lalu samakan state lokal hanya jika Supabase berhasil.
  async function updateAccount(accountId: string, role: Role) {
    if (!supabase) return
    const { error } = await supabase.from('profiles').update({ role, updated_at: new Date().toISOString() }).eq('id', accountId)
    if (error) {
      announce(formatActionError(error, 'Perubahan peran akun gagal disimpan. Coba lagi.'))
      return
    }
    updateAccounts((previous) => previous.map((account) => account.id === accountId ? { ...account, role } : account))
    announce('Peran akun berhasil diperbarui.')
  }

  // Persetujuan menerapkan peran yang diminta dan mengaktifkan akun; penolakan menonaktifkannya.
  async function setAccountApproval(accountId: string, approvalStatus: AccountApprovalStatus) {
    if (!supabase) return
    const account = accounts.find((item) => item.id === accountId)
    if (!account) return
    const values = approvalStatus === 'approved'
      ? { role: account.requestedRole, approval_status: approvalStatus, is_active: true, updated_at: new Date().toISOString() }
      : { approval_status: approvalStatus, is_active: false, updated_at: new Date().toISOString() }
    const { error } = await supabase.from('profiles').update(values).eq('id', accountId)
    if (error) {
      announce(formatActionError(error, 'Persetujuan akun gagal disimpan. Coba lagi.'))
      return
    }
    updateAccounts((previous) => previous.map((item) => item.id === accountId ? { ...item, role: approvalStatus === 'approved' ? item.requestedRole : item.role, approvalStatus, isActive: approvalStatus === 'approved' } : item))
    announce(approvalStatus === 'approved' ? 'Akun disetujui dan diaktifkan.' : 'Pendaftaran akun ditolak.')
  }

  // Hanya akun yang sudah disetujui yang dapat diaktifkan atau dinonaktifkan.
  async function toggleAccount(accountId: string) {
    if (!supabase) return
    const account = accounts.find((item) => item.id === accountId)
    if (!account || account.approvalStatus !== 'approved') return
    const isActive = !account.isActive
    const { error } = await supabase.from('profiles').update({ is_active: isActive, updated_at: new Date().toISOString() }).eq('id', accountId)
    if (error) {
      announce(formatActionError(error, 'Status aktif akun gagal diperbarui. Coba lagi.'))
      return
    }
    updateAccounts((previous) => previous.map((item) => item.id === accountId ? { ...item, isActive } : item))
    announce('Status akun berhasil diperbarui.')
  }

  // Penghapusan Auth harus dilakukan fungsi server, bukan memakai hak akses browser.
  async function requestAccountDeletion(accountId: string): Promise<string | null> {
    if (!supabase) return 'Koneksi Supabase belum tersedia.'
    const { error } = await supabase.functions.invoke('super-action', { body: { userId: accountId } })
    if (!error) return null

    let message = error.message
    if ('context' in error && error.context instanceof Response) {
      const body: unknown = await error.context.clone().json().catch(() => null)
      if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
        message = body.message
      }
    }
    if (message.includes('Failed to send') && message.includes('Edge Function')) {
      return 'Tidak dapat menghubungi fungsi penghapusan akun. Pastikan fungsi super-action sudah aktif di Supabase.'
    }
    return message
  }

  // Penolakan pendaftaran menghapus akun yang belum disetujui melalui fungsi server.
  async function rejectAccount(accountId: string) {
    if (!currentUserId) return
    const account = accounts.find((item) => item.id === accountId)
    if (!account) return
    if (account.id === currentUserId || account.role === 'admin') {
      announce('Akun Admin tidak dapat dihapus dari menu ini.')
      return
    }
    if (!await confirm(`Tolak pendaftaran ${account.fullName}? Akun dan profilnya akan dihapus permanen.`)) return

    const error = await requestAccountDeletion(accountId)
    if (error) {
      announce('Pendaftaran belum dapat ditolak karena akun gagal dihapus. Coba lagi atau hubungi Admin jika masalah berlanjut.')
      return
    }
    updateAccounts((previous) => previous.filter((item) => item.id !== accountId))
    announce(`Pendaftaran ${account.fullName} ditolak dan akun dihapus permanen.`)
  }

  // Penghapusan permanen ditolak untuk akun sendiri/Admin dan dikonfirmasi terlebih dahulu.
  async function deleteAccount(accountId: string) {
    if (!currentUserId) return
    const account = accounts.find((item) => item.id === accountId)
    if (!account) return
    if (account.id === currentUserId || account.role === 'admin') {
      announce('Akun Admin tidak dapat dihapus dari menu ini.')
      return
    }
    if (!await confirm(`Hapus akun ${account.fullName} (${account.email}) secara permanen? Akun dengan riwayat booking atau laporan tidak dapat dihapus.`)) return

    const error = await requestAccountDeletion(accountId)
    if (error) {
      announce('Akun gagal dihapus. Coba lagi atau hubungi Admin jika masalah berlanjut.')
      return
    }
    updateAccounts((previous) => previous.filter((item) => item.id !== accountId))
    announce(`Akun ${account.fullName} berhasil dihapus.`)
  }

  return { updateAccount, setAccountApproval, toggleAccount, rejectAccount, deleteAccount }
}
