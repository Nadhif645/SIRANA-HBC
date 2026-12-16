// Mengelola pengajuan laporan kerusakan dan pembaruan statusnya.
import { useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react'
import type { SidebarView } from '@/app/components/navigasi-samping'
import { useAppDialogs } from '@/app/dialog-provider'
import { formatActionError } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { newId } from '@/app/features/shared/generator-id-unik'
import { supabase } from '@/lib/supabase'
import type { Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { DamagePhoto, Ticket, TicketAuditEntry } from '@/app/types/data-laporan-kerusakan'
import type { InventoryItem, PhotoSelection, TicketStatus, DamageSeverity } from '@/app/types/tipe-data-inventaris-dan-alur'

type TicketProfile = { id: string; fullName: string; role: Role } | null
type AuthUser = { id: string; email: string } | null

export function useDamageTicketActions({
  data,
  profile,
  authUser,
  inventoryItems,
  photo,
  ticketLabels,
  setData,
  setInventoryItems,
  setTicketAudit,
  setPhoto,
  setView,
  announce,
}: {
  data: PrototypeData
  profile: TicketProfile
  authUser: AuthUser
  inventoryItems: InventoryItem[]
  photo: PhotoSelection[]
  ticketLabels: Record<TicketStatus, string>
  setData: Dispatch<SetStateAction<PrototypeData>>
  setInventoryItems: Dispatch<SetStateAction<InventoryItem[]>>
  setTicketAudit: Dispatch<SetStateAction<TicketAuditEntry[]>>
  setPhoto: Dispatch<SetStateAction<PhotoSelection[]>>
  setView: Dispatch<SetStateAction<SidebarView>>
  announce: (message: string) => void
}) {
  const dialogs = useAppDialogs()
  const submitInFlight = useRef(false)
  const [isSubmittingTicket, setIsSubmittingTicket] = useState(false)

  // Validasi isian dan foto, unggah bukti, simpan laporan, lalu sinkronkan daftar lokal.
  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitInFlight.current) return
    submitInFlight.current = true
    setIsSubmittingTicket(true)
    try {
      await submitTicketRecord(event)
    } finally {
      submitInFlight.current = false
      setIsSubmittingTicket(false)
    }
  }

  async function submitTicketRecord(event: FormEvent<HTMLFormElement>) {
    if (photo.length === 0) {
      announce('Lampirkan minimal 1 foto dokumentasi sebelum mengirim laporan.')
      return
    }
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const title = String(form.get('title') ?? '').trim()
    const roomId = String(form.get('roomId') ?? '')
    const selectedItemId = String(form.get('inventoryItemId') ?? '')
    const isOther = selectedItemId === 'other'
    const item = isOther ? null : inventoryItems.find((candidate) => candidate.id === selectedItemId) ?? null
    const equipment = isOther ? String(form.get('otherEquipment') ?? '').trim() : item?.name ?? ''
    const description = String(form.get('description') ?? '').trim()
    const category = 'Kerusakan fasilitas'
    const damagedQuantity = Number(form.get('damagedQuantity'))
    const room = data.rooms.find((candidate) => candidate.id === roomId)
    if (!supabase || !authUser) return
    const supabaseClient = supabase
    if (!room || !title || !equipment || !description || !Number.isInteger(damagedQuantity) || damagedQuantity < 1) {
      announce('Lengkapi ruangan, barang, jumlah rusak, judul, dan deskripsi laporan.')
      return
    }
    if (!isOther) {
      const available = item?.currentQuantity ?? 0
      if (!item || item.roomId !== room.id || !item.isActive || damagedQuantity > available) {
        announce(`Jumlah melebihi stok tersedia. Sisa stok ${available} unit.`)
        return
      }
    }

    // Gunakan ID laporan untuk membentuk jalur foto yang konsisten sebelum baris laporan dibuat.
    const ticketId = newId()
    const uploadedPhotoPaths: string[] = []
    for (const [index, selectedPhoto] of photo.entries()) {
      const extension = selectedPhoto.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
      const photoPath = `${authUser.id}/${ticketId}-${index + 1}.${extension}`
      const upload = await supabase.storage.from('damage-photos').upload(photoPath, selectedPhoto.file, { upsert: false })
      if (upload.error) {
        if (uploadedPhotoPaths.length > 0) await supabase.storage.from('damage-photos').remove(uploadedPhotoPaths)
        announce(formatActionError(upload.error, `Foto ${selectedPhoto.name} gagal diunggah. Periksa koneksi atau pilih foto lain.`))
        return
      }
      uploadedPhotoPaths.push(photoPath)
    }
    const { data: saved, error } = await supabase.from('damage_tickets').insert({
      reported_by: authUser.id, title, category, equipment, location: room.location, description,
      room_id: room.id, inventory_item_id: item?.id ?? null, damaged_quantity: damagedQuantity,
      photo_url: uploadedPhotoPaths[0] ?? null, photo_urls: uploadedPhotoPaths,
    }).select('*').single()
    if (error) {
      if (uploadedPhotoPaths.length > 0) await supabase.storage.from('damage-photos').remove(uploadedPhotoPaths)
      announce(formatActionError(error, 'Laporan kerusakan gagal disimpan. Periksa isian lalu coba lagi.'))
      return
    }
    const savedPhotos = (await Promise.all(uploadedPhotoPaths.map(async (path, index) => {
      const { data: signedPhoto } = await supabaseClient.storage.from('damage-photos').createSignedUrl(path, 3600)
      return signedPhoto?.signedUrl ? { path, url: signedPhoto.signedUrl, name: photo[index]?.name ?? `Foto ${index + 1}` } : null
    }))).filter((entry): entry is DamagePhoto => entry !== null)
    const ticket: Ticket = {
      id: saved.id, number: saved.ticket_number, isArchived: false, title: saved.title, category: saved.category,
      equipment: saved.equipment, location: saved.location, description: saved.description,
      roomId: saved.room_id, roomName: room.name, inventoryItemId: saved.inventory_item_id,
      damagedQuantity: saved.damaged_quantity, damageSeverity: null,
      requesterId: saved.reported_by ?? authUser.id,
      requesterName: saved.reported_by_name ?? profile?.fullName ?? 'Pengaju',
      photos: savedPhotos,
      createdAt: saved.created_at, status: saved.status as TicketStatus,
      rejectionNote: null, rejectionStage: null, sarprasReport: null, sarprasReportPath: null, revisionDeclinedAt: null,
    }
    setData((previous) => ({ ...previous, tickets: [ticket, ...previous.tickets] }))
    if (item) {
      setInventoryItems((previous) => previous.map((candidate) => candidate.id === item.id
        ? {
          ...candidate,
          activeDamagedQuantity: candidate.activeDamagedQuantity + damagedQuantity,
          currentQuantity: candidate.currentQuantity === null ? null : Math.max(0, candidate.currentQuantity - damagedQuantity),
        }
        : candidate))
    }
    formElement.reset()
    setPhoto([])
    setView('tickets')
    announce('Laporan berhasil disimpan dan dikirim ke Wakasek Sarpras.')
  }

  // Simpan keputusan/status ke Supabase, sesuaikan stok rusak aktif, lalu muat audit laporan.
  async function updateTicket(ticketId: string, status: TicketStatus, damageSeverity?: DamageSeverity) {
    if (!supabase || !profile) return
    const currentTicket = data.tickets.find((ticket) => ticket.id === ticketId)
    if (!currentTicket) return
    if (status === 'verifikasi_sarpras' && !damageSeverity && !currentTicket.damageSeverity) {
      announce('Pilih tingkat kerusakan sebelum memulai verifikasi.')
      return
    }
    let note: string | null = null
    if (status === 'ditolak') {
      note = (await dialogs.prompt({ title: 'Tolak laporan kerusakan', message: 'Tuliskan alasan penolakan minimal 5 karakter.', inputLabel: 'Alasan penolakan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penolakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim() ?? ''
      if (!note || note.length < 5) return
    }
    // Kolom pelaku dan waktu hanya ditambahkan sesuai peran serta tahap keputusan.
    const values: Record<string, string> = { status, updated_at: new Date().toISOString() }
    if (damageSeverity) values.damage_severity = damageSeverity
    if (note) {
      values.decision_note = note
      values.rejection_stage = currentTicket.status
    }
    if (profile.role === 'sarpras') {
      values.verified_by = profile.id
      if (status === 'verifikasi_lapangan') values.field_verified_at = new Date().toISOString()
    } else if (profile.role === 'kepsek') {
      values.decided_by = profile.id
    }
    if (status === 'selesai') values.completed_at = new Date().toISOString()
    const { data: updated, error } = await supabase.from('damage_tickets').update(values).eq('id', ticketId).select('id').maybeSingle()
    if (error) {
      // Tampilkan detail kolom/policy dari Supabase agar kegagalan status dapat ditelusuri tanpa console overlay.
      const detail = error.message ? `: ${error.message}` : ''
      announce(`${formatActionError(error, 'Status laporan gagal diperbarui. Muat ulang halaman lalu coba lagi.')} (Kode: ${error.code ?? 'tidak diketahui'}${detail})`)
      return
    }
    if (!updated) {
      announce('Laporan tidak ditemukan. Muat ulang daftar lalu coba lagi.')
      return
    }
    setData((previous) => ({ ...previous, tickets: previous.tickets.map((ticket) => ticket.id === ticketId ? {
      ...ticket, status, damageSeverity: damageSeverity ?? ticket.damageSeverity,
      rejectionNote: note ?? ticket.rejectionNote,
      rejectionStage: note ? currentTicket.status : ticket.rejectionStage,
    } : ticket) }))
    const wasActive = !['selesai', 'ditolak'].includes(currentTicket.status)
    const isActive = !['selesai', 'ditolak'].includes(status)
    if (currentTicket.inventoryItemId && wasActive !== isActive) {
      const quantityChange = (isActive ? 1 : -1) * (currentTicket.damagedQuantity ?? 0)
      setInventoryItems((previous) => previous.map((item) => item.id === currentTicket.inventoryItemId
        ? {
          ...item,
          activeDamagedQuantity: Math.max(0, item.activeDamagedQuantity + quantityChange),
          currentQuantity: item.currentQuantity === null ? null : Math.max(0, item.currentQuantity - quantityChange),
        }
        : item))
    }
    const { data: auditRows } = await supabase.from('damage_ticket_audit').select('id,ticket_id,ticket_number,action,actor_role,reason,occurred_at').eq('ticket_id', ticketId).order('occurred_at', { ascending: false })
    if (auditRows) setTicketAudit((previous) => [...(auditRows as TicketAuditEntry[]), ...previous.filter((entry) => entry.ticket_id !== ticketId)])
    announce(`Status laporan disimpan: ${ticketLabels[status]}.`)
  }

  return { submitTicket, updateTicket, isSubmittingTicket }
}
