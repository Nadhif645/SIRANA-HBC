// Memuat arsip revisi hanya saat Admin membuka halaman arsip.
import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { SubmissionRevisionArchive } from '@/app/types/data-riwayat-terkelola'

type ArchiveView = string

export function useRevisionArchiveData({
  view,
  role,
}: {
  view: ArchiveView
  role: Role | null
}) {
  // Data, status muat, dan error dimiliki hook karena semuanya khusus halaman arsip revisi.
  const [archives, setArchives] = useState<SubmissionRevisionArchive[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    // Query hanya dijalankan ketika Admin membuka arsip, bukan pada setiap halaman.
    if (view !== 'revision-archives' || role !== 'admin' || !supabase) return
    // Penanda active mencegah state diperbarui jika halaman berganti sebelum query selesai.
    let active = true
    setLoading(true)
    setError('')
    const loadRevisionArchives = async () => {
      try {
        // Versi terbaru ditampilkan lebih dulu agar Admin mudah menemukan arsip terakhir.
        const { data: rows, error } = await supabase!.from('submission_revision_archives').select('*').order('archived_at', { ascending: false })
        if (!active) return
        if (error) {
          setError(`Arsip revisi gagal dimuat: ${error.message}. Pastikan migration 0019 sudah dijalankan.`)
        } else {
          setArchives((rows ?? []) as SubmissionRevisionArchive[])
        }
      } catch (error: unknown) {
        if (!active) return
        setError(`Arsip revisi gagal dimuat: ${error instanceof Error ? error.message : 'Terjadi kesalahan koneksi.'}`)
      } finally {
        if (active) setLoading(false)
      }
    }
    void loadRevisionArchives()
    return () => { active = false }
  }, [view, role])

  return { archives, setArchives, loading, error }
}
