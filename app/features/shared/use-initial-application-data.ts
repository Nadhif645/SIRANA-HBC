// Memuat profil dan data utama Supabase setelah sesi pengguna tersedia.
import { useEffect, type Dispatch, type SetStateAction } from 'react'
import { currentInventoryQuantity } from '@/app/features/sarpras/perhitungan-stok-inventaris'
import { supabase } from '@/lib/supabase'
import type { AccountApprovalStatus, Role } from '@/app/types/data-akun-pengelola'
import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { BookingStatus } from '@/app/types/data-booking-ruangan'
import type { DamagePhoto, TicketAuditEntry } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan, LoanStatus } from '@/app/types/data-peminjaman-barang'
import type { InventoryStockHistory, ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'
import type { RoomDeletionAuditEntry } from '@/app/types/data-audit-penghapusan-ruangan'
import type { InventoryItem, DamageSeverity, TicketStatus } from '@/app/types/tipe-data-inventaris-dan-alur'

type AuthUser = { id: string; email: string } | null
type UserProfile = {
  id: string
  fullName: string
  role: Role
  approvalStatus: AccountApprovalStatus
  isActive: boolean
  requestedRole: Role
} | null

export function useInitialApplicationData({
  authUser,
  authLoading,
  setProfile,
  setData,
  setInventoryItems,
  setInventoryStockHistory,
  setInventoryStockHistoryError,
  setRoomDeletionAudit,
  setRoomDeletionAuditError,
  setItemLoans,
  setProcurementRequests,
  setTicketAudit,
  setBookingRoom,
  setReady,
  setConnectionError,
}: {
  authUser: AuthUser
  authLoading: boolean
  setProfile: Dispatch<SetStateAction<UserProfile>>
  setData: Dispatch<SetStateAction<PrototypeData>>
  setInventoryItems: Dispatch<SetStateAction<InventoryItem[]>>
  setInventoryStockHistory: Dispatch<SetStateAction<InventoryStockHistory[]>>
  setInventoryStockHistoryError: Dispatch<SetStateAction<string>>
  setRoomDeletionAudit: Dispatch<SetStateAction<RoomDeletionAuditEntry[]>>
  setRoomDeletionAuditError: Dispatch<SetStateAction<string>>
  setItemLoans: Dispatch<SetStateAction<ItemLoan[]>>
  setProcurementRequests: Dispatch<SetStateAction<ProcurementRequest[]>>
  setTicketAudit: Dispatch<SetStateAction<TicketAuditEntry[]>>
  setBookingRoom: Dispatch<SetStateAction<string>>
  setReady: Dispatch<SetStateAction<boolean>>
  setConnectionError: Dispatch<SetStateAction<string>>
}) {
  // Memuat profil terlebih dahulu, lalu mengambil tabel utama secara paralel setelah akun disetujui dan aktif.
  useEffect(() => {
    if (!supabase || !authUser) return
    let active = true
    async function loadFromSupabase() {
      const profileResult = await supabase!.from('profiles').select('id, full_name, email, role, requested_role, approval_status, is_active, created_at').eq('id', authUser!.id).single()
      if (!active) return
      if (profileResult.error) {
        setConnectionError(`Profil Supabase tidak dapat dimuat: ${profileResult.error.message}`)
        setReady(true)
        return
      }
      const profileRow = profileResult.data
      const role = profileRow.role as Role
      setProfile({ id: profileRow.id, fullName: profileRow.full_name, role, requestedRole: profileRow.requested_role as Role, approvalStatus: profileRow.approval_status as AccountApprovalStatus, isActive: profileRow.is_active })
      setData((previous) => ({ ...previous, role }))
      if (profileRow.approval_status !== 'approved' || !profileRow.is_active) {
        setData((previous) => ({ ...previous, rooms: [], tickets: [], bookings: [], accounts: [] }))
        setInventoryItems([])
        setInventoryStockHistory([])
        setInventoryStockHistoryError('')
        setReady(true)
        return
      }
      const [roomsResult, bookingsResult, ticketsResult, inventoryResult, loansResult, procurementResult, auditResult, profilesResult, stockHistoryResult, roomDeletionAuditResult] = await Promise.all([
        supabase!.from('rooms').select('*').order('name'),
        Promise.all([
          supabase!.from('room_bookings').select('*').order('booking_date').order('start_time'),
          supabase!.from('booking_slots').select('*').order('booking_date').order('start_time'),
        ]),
        supabase!.from('damage_tickets').select('*').order('created_at', { ascending: false }),
        supabase!.from('room_inventory_items').select('*').order('name'),
        supabase!.from('room_item_loans').select('*').order('created_at', { ascending: false }),
        supabase!.from('inventory_procurement_requests').select('*').order('created_at', { ascending: false }),
        supabase!.from('damage_ticket_audit').select('id,ticket_id,ticket_number,action,actor_role,reason,occurred_at').order('occurred_at', { ascending: false }),
        role === 'admin' ? supabase!.from('profiles').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
        supabase!.from('inventory_stock_history').select('*').order('occurred_at', { ascending: false }),
        ['admin', 'sarpras'].includes(role) ? supabase!.from('room_deletion_audit').select('*').eq('is_hidden', false).order('occurred_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      ])
      if (!active) return
      const [bookingDetailsResult, bookingSlotsResult] = bookingsResult
      const failure = roomsResult.error ?? bookingDetailsResult.error ?? bookingSlotsResult.error ?? ticketsResult.error ?? inventoryResult.error ?? loansResult.error ?? procurementResult.error ?? auditResult.error ?? profilesResult.error
      setInventoryStockHistoryError(stockHistoryResult.error
        ? 'Riwayat perubahan stok belum tersedia. Pastikan migration 0024 dan 0034 sudah dijalankan.'
        : '')
      setRoomDeletionAuditError(roomDeletionAuditResult.error
        ? 'Daftar penghapusan ruangan belum tersedia. Pastikan migration 0025 sampai 0027 sudah dijalankan.'
        : '')
      if (failure) {
        setConnectionError(`Data Supabase tidak dapat dimuat: ${failure.message}`)
        setReady(true)
        return
      }
      // Konversi bentuk snake_case Supabase menjadi model yang dipakai komponen aplikasi.
      const rooms = (roomsResult.data ?? []).map((room) => ({
        id: room.id, code: room.code, name: room.name, location: room.location, capacity: room.capacity,
        floorplanFloor: room.floorplan_floor ? Number(room.floorplan_floor) as 1 | 2 | 3 : null,
        floorplanPosition: room.floorplan_position ? Number(room.floorplan_position) as 1 | 2 | 3 : null,
        status: room.status === 'tersedia' ? 'tersedia' as const : 'tentatif' as const,
        isArchived: room.is_archived ?? false,
        occupiedFrom: room.occupied_from, occupiedUntil: room.occupied_until, facilities: room.facilities ?? 'Belum dicantumkan.',
      }))
      const inventoryItems = (inventoryResult.data ?? []).map((item) => ({
        id: item.id, roomId: item.room_id, name: item.name, quantity: item.quantity,
        currentQuantity: currentInventoryQuantity(item.quantity, item.active_damaged_quantity, item.active_loaned_quantity ?? 0),
        activeDamagedQuantity: item.active_damaged_quantity, activeLoanedQuantity: item.active_loaned_quantity ?? 0,
        minimumStock: item.minimum_stock ?? 0, isActive: item.is_active,
      }))
      const detailedBookings = (bookingDetailsResult.data ?? []).map((booking) => ({
        id: booking.id, roomId: booking.room_id, roomNameSnapshot: booking.room_name_snapshot ?? rooms.find((room) => room.id === booking.room_id)?.name ?? null, date: booking.booking_date,
        start: String(booking.start_time).slice(0, 5), end: String(booking.end_time).slice(0, 5),
        requestedCapacity: booking.requested_capacity, purpose: booking.purpose,
        letterId: booking.letter_path, letterName: booking.letter_path.split('/').at(-1)?.replace(/^[a-f0-9-]+__/, '') ?? 'Surat pengajuan.pdf',
        requester: booking.requested_by_name ?? (booking.requested_by === authUser!.id ? profileRow.full_name : 'Pengaju'),
        requesterId: booking.requested_by, createdAt: booking.created_at, status: booking.status as BookingStatus,
        rejectionNote: booking.sarpras_note ?? booking.decision_note,
        rejectionStage: booking.rejection_stage as BookingStatus | null,
        sarprasReport: booking.sarpras_report ?? null,
        sarprasReportPath: booking.sarpras_report_path ?? null,
        revisionDeclinedAt: booking.revision_declined_at ?? null,
        isArchived: booking.is_archived ?? false, archivedAt: booking.archived_at ?? null, archiveReason: booking.archive_reason ?? null,
      }))
      const detailedIds = new Set(detailedBookings.map((booking) => booking.id))
      const scheduleBookings = (bookingSlotsResult.data ?? []).filter((booking) => !detailedIds.has(booking.id)).map((booking) => ({
        id: booking.id, roomId: booking.room_id, date: booking.booking_date,
        start: String(booking.start_time).slice(0, 5), end: String(booking.end_time).slice(0, 5),
        requestedCapacity: booking.requested_capacity, purpose: '', letterId: null, letterName: null,
        requester: 'Pengaju', requesterId: null, createdAt: '', status: booking.status as BookingStatus, rejectionNote: null, revisionDeclinedAt: null, roomNameSnapshot: rooms.find((room) => room.id === booking.room_id)?.name ?? null,
        isArchived: false, archivedAt: null, archiveReason: null,
      }))
      const bookings = [...detailedBookings, ...scheduleBookings].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
      // URL foto bertanda tangan dibuat saat pemuatan agar bukti privat dapat ditampilkan tanpa URL permanen.
            const tickets = await Promise.all((ticketsResult.data ?? []).map(async (ticket) => {
        const linkedRoom = rooms.find((room) => room.id === ticket.room_id)
        const photoPaths: string[] = Array.isArray(ticket.photo_urls) && ticket.photo_urls.length > 0
          ? ticket.photo_urls
          : ticket.photo_url ? [ticket.photo_url] : []
        const photos = (await Promise.all(photoPaths.map(async (path, index) => {
          const { data: signedPhoto } = await supabase!.storage.from('damage-photos').createSignedUrl(path, 3600)
          return signedPhoto?.signedUrl ? { path, url: signedPhoto.signedUrl, name: `Foto ${index + 1}` } : null
        }))).filter((photo): photo is DamagePhoto => photo !== null)
        return {
          id: ticket.id, number: ticket.ticket_number, isArchived: ticket.is_archived ?? false, title: ticket.title, category: ticket.category,
          equipment: ticket.equipment, location: ticket.location, description: ticket.description,
          requesterId: ticket.reported_by ?? null,
          roomId: ticket.room_id ?? null,
          roomName: ticket.room_name_snapshot ?? linkedRoom?.name ?? null,
          inventoryItemId: ticket.inventory_item_id ?? null,
          damagedQuantity: ticket.damaged_quantity ?? null,
          damageSeverity: ticket.damage_severity as DamageSeverity | null ?? null,
          requesterName: ticket.reported_by_name ?? 'Pengaju',
          photos,
          createdAt: ticket.created_at, status: ticket.status as TicketStatus, rejectionNote: ticket.decision_note ?? null,
          rejectionStage: ticket.rejection_stage as TicketStatus | null,
          sarprasReport: ticket.sarpras_report ?? null,
          sarprasReportPath: ticket.sarpras_report_path ?? null,
          revisionDeclinedAt: ticket.revision_declined_at ?? null,
        }
      }))
      const accounts = (profilesResult.data ?? []).map((account) => ({
        id: account.id, fullName: account.full_name, email: account.email,
        role: (account.approval_status !== 'approved' ? account.requested_role : account.role) as Role,
        requestedRole: account.requested_role as Role,
        approvalStatus: account.approval_status as AccountApprovalStatus, isActive: account.is_active,
        createdAt: account.created_at,
      }))
      const itemLoans = await Promise.all((loansResult.data ?? []).map(async (loan) => {
        const returnPhotoPaths: string[] = Array.isArray(loan.return_photo_urls) ? loan.return_photo_urls : []
        const returnPhotos = (await Promise.all(returnPhotoPaths.map(async (path, index) => {
          const { data: signed } = await supabase!.storage.from('loan-return-photos').createSignedUrl(path, 3600)
          return signed?.signedUrl ? { path, url: signed.signedUrl, name: `Bukti pengembalian ${index + 1}` } : null
        }))).filter((photo): photo is DamagePhoto => photo !== null)
        return {
          id: loan.id, itemId: loan.item_id, itemNameSnapshot: loan.item_name_snapshot ?? null,
          sourceRoomId: loan.source_room_id, destinationRoomId: loan.destination_room_id,
          requestedBy: loan.requested_by, requesterName: loan.requested_by === authUser!.id ? profileRow.full_name : 'Guru',
          quantity: loan.quantity, reason: loan.reason, expectedReturnDate: loan.expected_return_date,
          status: loan.status as LoanStatus, decisionNote: loan.decision_note,
          sarprasReport: loan.sarpras_report ?? null, sarprasReportPath: loan.sarpras_report_path ?? null,
          revisionDeclinedAt: loan.revision_declined_at ?? null, createdAt: loan.created_at,
          returnedAt: loan.returned_at ?? null, returnSubmittedAt: loan.return_submitted_at ?? null,
          rejectionStage: loan.rejection_stage as LoanStatus | null,
          returnPhotoPaths, returnPhotos,
          isArchived: loan.is_archived ?? false, archivedAt: loan.archived_at ?? null, archiveReason: loan.archive_reason ?? null,
        }
      }))
      const procurementRequests = (procurementResult.data ?? []).map((request) => ({
        id: request.id, itemId: request.item_id, itemNameSnapshot: request.item_name_snapshot ?? null,
        requestedBy: request.requested_by,
        requestedQuantity: request.requested_quantity, stockAtRequest: request.stock_at_request,
        minimumStockAtRequest: request.minimum_stock_at_request, reason: request.reason,
        status: request.status as ProcurementRequest['status'], decisionNote: request.decision_note,
        receivedQuantity: request.received_quantity, revisionDeclinedAt: request.revision_declined_at ?? null,
        createdAt: request.created_at, updatedAt: request.updated_at,
        isArchived: request.is_archived ?? false, archivedAt: request.archived_at ?? null, archiveReason: request.archive_reason ?? null,
      }))
      setData({ role, rooms, bookings, tickets, accounts })
      setInventoryItems(inventoryItems)
      setItemLoans(itemLoans)
      setProcurementRequests(procurementRequests)
      setTicketAudit((auditResult.data ?? []) as TicketAuditEntry[])
      setInventoryStockHistory((stockHistoryResult.data ?? []).map((row) => ({
        id: row.id, itemId: row.item_id, itemName: row.item_name,
        // Memuat snapshot nama ruangan dari tabel riwayat untuk tampilan dataset.
        roomName: row.room_name ?? null,
        quantityBefore: row.quantity_before, quantityAfter: row.quantity_after,
        minimumStockBefore: row.minimum_stock_before, minimumStockAfter: row.minimum_stock_after,
        reason: row.reason, action: row.action ?? 'stock_updated', actorId: row.actor_id, actorName: row.actor_name,
        actorRole: row.actor_role, occurredAt: row.occurred_at,
        isArchived: row.is_archived, archivedAt: row.archived_at,
        archivedBy: row.archived_by, archiveReason: row.archive_reason,
      })) as InventoryStockHistory[])
      setRoomDeletionAudit((roomDeletionAuditResult.data ?? []).map((row) => ({
        id: row.id, roomId: row.room_id, roomName: row.room_name, roomCode: row.room_code,
        reason: row.reason, actorId: row.actor_id, actorName: row.actor_name,
        actorRole: row.actor_role, beforeData: row.before_data, occurredAt: row.occurred_at,
        isArchived: row.is_archived, archivedAt: row.archived_at, archivedBy: row.archived_by, archiveReason: row.archive_reason,
      })) as RoomDeletionAuditEntry[])
      setBookingRoom((selected) => rooms.some((room) => room.id === selected && !room.isArchived) ? selected : rooms.find((room) => !room.isArchived)?.id ?? '')
      setReady(true)
    }
    loadFromSupabase().catch((error: unknown) => {
      if (!active) return
      setConnectionError(error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat data Supabase.')
      setReady(true)
    })
    return () => { active = false }
  }, [authUser, authLoading])
}
