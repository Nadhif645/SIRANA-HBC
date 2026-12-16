// Mengatur komposisi halaman utama SIRANA-HBC dan menghubungkan fitur terpisah dengan state serta aksi aplikasi.
'use client'

import { useCallback, useState } from 'react'


import { AuthView } from '@/app/auth-view'
import { TampilanStatusAutentikasi } from '@/app/components/tampilan-status-autentikasi'
import { PageIntro } from '@/app/components/page-intro'
import { EmptyState } from '@/app/components/empty-state'
import { MetricCard } from '@/app/components/metric-card'

import { roleLabel, ROLES } from '@/app/features/shared/konfigurasi-navigasi-aplikasi'
import { usePagePresentationData } from '@/app/features/shared/use-page-presentation-data'
import { KerangkaAplikasi } from '@/app/components/kerangka-aplikasi'
import { PanelOverlayHalaman } from '@/app/components/panel-overlay-halaman'



import { GuruLaporanKerusakan } from '@/app/features/guru/guru-laporan-kerusakan'
import { GuruDaftarLaporan } from '@/app/features/guru/guru-daftar-laporan'
import { GuruPeminjamanBarang } from '@/app/features/guru/guru-peminjaman-barang'
import { RiwayatPengadaan, SarprasDataset } from '@/app/features/sarpras/sarpras-dataset'
import { SarprasTinjauan } from '@/app/features/sarpras/sarpras-tinjauan'

import { GuruRevisiLaporan, withinRevisionWindow } from '@/app/features/guru/guru-revisi-laporan'
import { ProgresLaporan } from '@/app/features/laporan/progres-laporan'
import { BarisLaporanRingkas } from '@/app/features/laporan/baris-laporan-ringkas'
import { ReportExportActions } from '@/app/features/laporan/laporan-ekspor'
import { AdminArsipRevisi } from '@/app/features/admin/admin-arsip-revisi'
import { AdminKelolaAkun } from '@/app/features/admin/admin-kelola-akun'
import { AdminKelolaRuangan } from '@/app/features/admin/admin-kelola-ruangan'
import { RingkasanDashboard } from '@/app/features/dashboard/ringkasan-dashboard'
import { calculateWorkflowQueueSummary } from '@/app/features/dashboard/perhitungan-ringkasan-antrian'
import { GuruBookingRuangan } from '@/app/features/booking/guru-booking-ruangan'
import { useBookingActions } from '@/app/features/booking/use-booking-actions'
import { useRoomBookingFormState } from '@/app/features/booking/use-room-booking-form-state'
import { useDamageTicketActions } from '@/app/features/laporan/use-damage-ticket-actions'
import { useRecommendationActions } from '@/app/features/sarpras/use-recommendation-actions'
import { useRecommendationFormState } from '@/app/features/sarpras/use-recommendation-form-state'
import { useSubmissionRevisionActions } from '@/app/features/shared/use-submission-revision-actions'
import { useItemLoanActions } from '@/app/features/guru/use-item-loan-actions'
import { useFilePreviewActions } from '@/app/features/shared/use-file-preview-actions'
import { usePhotoPanActions } from '@/app/features/laporan/use-photo-pan-actions'
import { usePhotoPreviewState } from './features/laporan/use-photo-preview-state'
import { usePhotoPreviewNavigationActions } from '@/app/features/laporan/use-photo-preview-navigation-actions'
import { useDamagePhotoActions } from '@/app/features/laporan/use-damage-photo-actions'
import { useDamagePhotoSelectionState } from '@/app/features/laporan/use-damage-photo-selection-state'
import { useOverlayAccessibility } from '@/app/features/shared/use-overlay-accessibility'
import { useWorkflowQueueRefresh } from '@/app/features/shared/use-workflow-queue-refresh'
import { useInitialApplicationData } from '@/app/features/shared/use-initial-application-data'
import { useSupabaseAuthSession } from '@/app/features/shared/use-supabase-auth-session'
import { useAuthenticationState } from '@/app/features/shared/use-authentication-state'
import { usePreviousElementFocus } from '@/app/features/shared/use-previous-element-focus'
import { useRevisionArchiveData } from '@/app/features/admin/use-revision-archive-data'
import { usePageFeedbackTimers } from '@/app/features/shared/use-page-feedback-timers'
import { usePageNavigationActions } from '@/app/features/shared/use-page-navigation-actions'
import { usePageNavigationState } from '@/app/features/shared/use-page-navigation-state'
import { loanLateDays, loanStatusLabel, loanTimelinessLabel } from '@/app/features/guru/utilitas-peminjaman-barang'
import { setIndonesianValidationMessage, clearIndonesianValidationMessage } from '@/app/features/guru/validasi-formulir-peminjaman'

import { useAdminAccountActions } from '@/app/features/admin/use-admin-account-actions'
import { useDamageTicketDeletionActions } from '@/app/features/admin/use-damage-ticket-deletion-actions'
import { useInventoryProcurementActions } from '@/app/features/sarpras/use-inventory-procurement-actions'
import { useRoomDataActions } from '@/app/features/admin/use-room-data-actions'
import { useRoomArchiveActions } from '@/app/features/admin/use-room-archive-actions'
import { useArchiveHistoryActions } from '@/app/features/shared/use-archive-history-actions'

import { roomFloorplanFloor, roomFloorplanPosition, roomLocationForFloor } from '@/app/features/shared/utilitas-denah-ruangan'
import { newId } from '@/app/features/shared/generator-id-unik'
import { ACTIVE_BOOKING_STATUSES, buildBookingSlotRows, dateIsValid, findBookingConflict, overlaps, roomOccupancyOverlaps, timeToMinutes } from '@/app/features/booking/utilitas-jadwal-booking'
import { currentRoomUse } from '@/app/features/booking/utilitas-pemakaian-ruangan'
import { formatDate, formatLocalDateTime, formatShortDate, formatTime, todayLocal, toLocalDateTime } from '@/app/features/shared/format-tanggal-dan-waktu'
import { formatActionError, statusClass } from '@/app/features/shared/utilitas-status-dan-pesan-error'
import { BOOKING_LABELS, DAMAGE_SEVERITY_DESCRIPTIONS, DAMAGE_SEVERITY_LABELS, TICKET_LABELS, TICKET_STEPS } from '@/app/features/shared/konfigurasi-label-status'
import type { InventoryItem, Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { TicketAuditEntry } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan } from '@/app/types/data-peminjaman-barang'
import type { InventoryStockHistory, ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'

import type { RevisionTarget } from '@/app/types/data-revisi-pengajuan'

import type { PrototypeData } from '@/app/types/data-aplikasi'
import type { ManagedAccount } from '@/app/types/data-akun-pengelola'
import type { RoomDeletionAuditEntry } from '@/app/types/data-audit-penghapusan-ruangan'



import { useAppDialogs } from '@/app/dialog-provider'

export default function HomePage() {
  const dialogs = useAppDialogs()
  const [data, setData] = useState<PrototypeData>({ role: 'guru', rooms: [], tickets: [], bookings: [], accounts: [] })
  const setManagedAccounts = useCallback((accounts: ManagedAccount[]) => {
    setData((previous) => ({ ...previous, accounts }))
  }, [])
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([])
  const [inventoryStockHistory, setInventoryStockHistory] = useState<InventoryStockHistory[]>([])
  const [inventoryStockHistoryError, setInventoryStockHistoryError] = useState('')
  const [roomDeletionAudit, setRoomDeletionAudit] = useState<RoomDeletionAuditEntry[]>([])
  const [roomDeletionAuditError, setRoomDeletionAuditError] = useState('')
  const [itemLoans, setItemLoans] = useState<ItemLoan[]>([])
  const [procurementRequests, setProcurementRequests] = useState<ProcurementRequest[]>([])
  const [ticketAudit, setTicketAudit] = useState<TicketAuditEntry[]>([])

  const {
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
  } = useAuthenticationState()
  const { view, setView, mobileNavOpen, setMobileNavOpen } = usePageNavigationState()
  const {
    bookingDate,
    setBookingDate,
    bookingRoom,
    setBookingRoom,
    bookingStart,
    setBookingStart,
    bookingEnd,
    setBookingEnd,
    bookingCapacity,
    setBookingCapacity,
    bookingLetter,
    setBookingLetter,
    bookingSubmitting,
    setBookingSubmitting,
  } = useRoomBookingFormState()

  const [openDocument, setOpenDocument] = useState<{ name: string; url: string } | null>(null)
  const {
    openPhoto,
    setOpenPhoto,
    photoZoom,
    setPhotoZoom,
    photoPan,
    setPhotoPan,
    photoDragging,
    setPhotoDragging,
    photoDragOrigin,
  } = usePhotoPreviewState()
  const {
    recommendationDraft,
    setRecommendationDraft,
    recommendationMode,
    setRecommendationMode,
    recommendationText,
    setRecommendationText,
    recommendationPdf,
    setRecommendationPdf,
    recommendationSubmitting,
    setRecommendationSubmitting,
  } = useRecommendationFormState()
  const [revisionTarget, setRevisionTarget] = useState<RevisionTarget | null>(null)
  const { previousFocus, rememberFocus } = usePreviousElementFocus()
  const { photo, setPhoto } = useDamagePhotoSelectionState()
  const { showPreviousPhoto, showNextPhoto } = usePhotoPreviewNavigationActions({ setOpenPhoto, setPhotoZoom })

  useOverlayAccessibility({
    openDocument,
    setOpenDocument,
    openPhoto,
    setOpenPhoto,
    photoZoom,
    setPhotoZoom,
    setPhotoPan,
    setPhotoDragging,
    photoDragOrigin,
    recommendationDraft,
    recommendationSubmitting,
    setRecommendationDraft,
    previousFocus,
  })
  useWorkflowQueueRefresh({
    authUserId: authUser?.id,
    profile: profile ? { fullName: profile.fullName, role: profile.role } : null,
    ready,
    setItemLoans,
    setProcurementRequests,
    setManagedAccounts,
  })
  useInitialApplicationData({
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
  })
  useSupabaseAuthSession({
    setAuthUser,
    setAuthLoading,
    setProfile,
    setConnectionError,
    setReady,
  })
  const {
    archives: revisionArchives,
    setArchives: setRevisionArchives,
    loading: revisionArchivesLoading,
    error: revisionArchivesError,
  } = useRevisionArchiveData({ view, role: profile?.role ?? null })
  const { now, notice, announce } = usePageFeedbackTimers()


  const {
    role,
    noticeIsError,
    navItems,
    currentView,
    activeRoom,
    bookableRooms,
    currentTickets,
    currentBookings,
    heading,
    isReviewer,
  } = usePagePresentationData({ data, view, bookingRoom, notice })

  const {
    pendingTicketCount,
    pendingBookingCount,
    pendingLoanCount,
    ticketActionCount,
    bookingActionCount,
    reviewCount,
  } = calculateWorkflowQueueSummary({
    role,
    userId: authUser?.id,
    data,
    itemLoans,
    inventoryItems,
    procurementRequests,
  })

  // Hitung pendaftaran pending hanya untuk Admin agar badge tidak muncul pada peran lain.
  const pendingAccountCount = role === 'admin' ? data.accounts.filter((account) => account.approvalStatus === 'pending').length : 0
  const slotRows = buildBookingSlotRows(data.bookings, data.rooms, bookingRoom, bookingDate)


  const { updateAccount, setAccountApproval, toggleAccount, rejectAccount, deleteAccount } = useAdminAccountActions({
    accounts: data.accounts,
    currentUserId: profile?.id ?? null,
    confirm: dialogs.confirm,
    announce,
    updateAccounts: (updater) => setData((previous) => ({ ...previous, accounts: updater(previous.accounts) })),
  })
  // Hubungkan penyimpanan batch per ruangan dengan data inventaris dan riwayat aplikasi.
  const { addInventoryItem, saveInventoryStockSettings, saveRoomInventorySettings, archiveInventoryItem, restoreInventoryItem, deleteArchivedInventoryItem, submitProcurement, reviewProcurement, completeProcurement } = useInventoryProcurementActions({
    profile: profile ? { id: profile.id, role: profile.role } : null,
    inventoryItems,
    setInventoryItems,
    setInventoryStockHistory,
    setInventoryStockHistoryError,
    setItemLoans,
    setProcurementRequests,
    announce,
  })
  const { toggleRoom, setRoomOccupancy, clearRoomOccupancy, updateRoom, addRoom } = useRoomDataActions({
    rooms: data.rooms,
    bookings: data.bookings,
    announce,
    updateRoomState: (roomId, fields) => setData((previous) => ({
      ...previous,
      rooms: previous.rooms.map((room) => room.id === roomId ? { ...room, ...fields } : room),
    })),
    addRoomState: (room) => setData((previous) => ({ ...previous, rooms: [...previous.rooms, room] })),
  })
  const { getRoomArchiveBlockers, setRoomArchived, deleteRoom, archiveRoomDeletionAuditEntry, archiveRoomDeletionAuditEntriesBatch, hideRoomDeletionAuditEntry } = useRoomArchiveActions({
    data,
    setData,
    profile: profile ? { id: profile.id, role: profile.role } : null,
    itemLoans,
    inventoryItems,
    setInventoryItems,
    procurementRequests,
    roomDeletionAudit,
    setRoomDeletionAudit,
    setRoomDeletionAuditError,
    setBookingRoom,
    announce,
  })
  const { setTicketArchived, archiveDamageTicketsBatch, archiveWorkflowHistory, archiveWorkflowHistoryBatch, deleteArchivedHistory, archiveInventoryStockHistory, archiveInventoryStockHistoryBatch, deleteInventoryStockHistory, deleteInventoryStockHistoryBatch } = useArchiveHistoryActions({
    profile: profile ? { id: profile.id, role: profile.role } : null,
    data,
    setData,
    setTicketAudit,
    setItemLoans,
    setProcurementRequests,
    setRevisionArchives,
    setInventoryStockHistory,
    announce,
  })
  const { changeView, signOut, deleteBookings } = usePageNavigationActions({
    setView,
    setMobileNavOpen,
    setData,
    setInventoryItems,
    deleteArchivedHistory,
  })
  const { submitBooking, updateBooking, handleBookingLetter } = useBookingActions({
    data,
    profile: profile ? { id: profile.id, fullName: profile.fullName, role: profile.role } : null,
    authUser,
    bookingDate,
    bookingRoom,
    bookingStart,
    bookingEnd,
    bookingCapacity,
    bookingLetter,
    bookingLabels: BOOKING_LABELS,
    setData,
    setBookingLetter,
    setBookingSubmitting,
    setBookingStart,
    setBookingEnd,
    setBookingCapacity,
    announce,
  })
  const { submitTicket, updateTicket, isSubmittingTicket } = useDamageTicketActions({
    data,
    profile: profile ? { id: profile.id, fullName: profile.fullName, role: profile.role } : null,
    authUser,
    inventoryItems,
    photo,
    ticketLabels: TICKET_LABELS,
    setData,
    setInventoryItems,
    setTicketAudit,
    setPhoto,
    setView,
    announce,
  })
  const {
    prepareTicketRecommendation,
    prepareBookingRecommendation,
    prepareLoanRecommendation,
    submitRecommendation,
    handleRecommendationPdf,
  } = useRecommendationActions({
    data,
    inventoryItems,
    profile: profile ? { id: profile.id, role: profile.role } : null,
    recommendationDraft,
    recommendationMode,
    recommendationText,
    recommendationPdf,
    damageSeverityLabels: DAMAGE_SEVERITY_LABELS,
    setData,
    setItemLoans,
    setRecommendationDraft,
    setRecommendationMode,
    setRecommendationText,
    setRecommendationPdf,
    setRecommendationSubmitting,
    rememberFocus,
    announce,
  })
  const { handleSubmissionRevision } = useSubmissionRevisionActions({
    authUser,
    profile: profile ? { id: profile.id, role: profile.role } : null,
    confirm: dialogs.confirm,
    setData,
    setItemLoans,
    setProcurementRequests,
    announce,
  })
  const { createLoan, transitionLoan } = useItemLoanActions({
    profile: profile ? { id: profile.id, fullName: profile.fullName, role: profile.role } : null,
    authUser,
    itemLoans,
    setItemLoans,
    setInventoryItems,
    announce,
  })
  const { readStoredPdf, readBookingLetter, readSarprasReport, openTicketPhoto, readArchivedPhoto } = useFilePreviewActions({
    profile: profile ? { role: profile.role } : null,
    setOpenDocument,
    setOpenPhoto,
    setPhotoZoom,
    rememberFocus,
    announce,
  })
  const { startPhotoPan, movePhotoPan, finishPhotoPan } = usePhotoPanActions({
    photoZoom,
    photoPan,
    photoDragOrigin,
    setPhotoPan,
    setPhotoDragging,
  })
  const { deleteTickets } = useDamageTicketDeletionActions({
    data,
    profile: profile ? { role: profile.role } : null,
    setData,
    setInventoryItems,
    announce,
  })
  const { handlePhoto, removePhoto } = useDamagePhotoActions({ setPhoto, announce })



  const authenticationStatus = (
    <TampilanStatusAutentikasi
      authLoading={authLoading}
      hasAuthUser={Boolean(authUser)}
      ready={ready}
      profile={profile}
      connectionError={connectionError}
      onSignOut={signOut}
    />
  )
  if (authLoading) return authenticationStatus
  if (!authUser) return <AuthView configurationError={connectionError} />
  if (!ready || !profile || profile.approvalStatus !== 'approved' || !profile.isActive) {
    return authenticationStatus
  }

  const overlays = <PanelOverlayHalaman
    openDocument={openDocument}
    onCloseDocument={() => setOpenDocument(null)}
    openPhoto={openPhoto}
    photoZoom={photoZoom}
    photoPan={photoPan}
    photoDragging={photoDragging}
    onClosePhoto={() => setOpenPhoto(null)}
    onPhotoZoomChange={setPhotoZoom}
    onPreviousPhoto={showPreviousPhoto}
    onNextPhoto={showNextPhoto}
    onPhotoPointerDown={startPhotoPan}
    onPhotoPointerMove={movePhotoPan}
    onPhotoPointerEnd={finishPhotoPan}
    revisionTarget={revisionTarget}
    rooms={data.rooms}
    inventoryItems={inventoryItems}
    today={todayLocal()}
    onCloseRevision={() => setRevisionTarget(null)}
    onSaveRevision={async (values, files) => {
      if (!revisionTarget) return false
      const saved = await handleSubmissionRevision(revisionTarget, 'revise', values, files)
      if (saved) setRevisionTarget(null)
      return saved
    }}
    recommendationDraft={recommendationDraft}
    recommendationMode={recommendationMode}
    recommendationText={recommendationText}
    recommendationPdf={recommendationPdf}
    recommendationSubmitting={recommendationSubmitting}
    onCloseRecommendation={() => setRecommendationDraft(null)}
    onSubmitRecommendation={submitRecommendation}
    onRecommendationModeChange={setRecommendationMode}
    onRecommendationTextChange={setRecommendationText}
    onRecommendationPdfChange={handleRecommendationPdf}
  />

  return (
    <KerangkaAplikasi
      navItems={navItems}
      currentView={view}
      isMenuOpen={mobileNavOpen}
      reviewCount={reviewCount}
      ticketActionCount={ticketActionCount}
      bookingActionCount={bookingActionCount}
      pendingLoanCount={pendingLoanCount}
      pendingAccountCount={pendingAccountCount}
      onNavigate={changeView}
      onCloseMenu={() => setMobileNavOpen(false)}
      title={heading}
      roleLabel={roleLabel(role)}
      email={authUser.email}
      onSignOut={signOut}
      onOpenMenu={() => setMobileNavOpen(true)}
      connectionError={connectionError}
      notice={notice}
      noticeIsError={noticeIsError}
      onInvalid={setIndonesianValidationMessage}
      onInput={clearIndonesianValidationMessage}
      onChange={clearIndonesianValidationMessage}
      overlays={overlays}
    >
          {view === 'dashboard' && (
                <RingkasanDashboard
                  role={role}
                  tickets={data.tickets}
                  bookings={currentBookings}
                  rooms={data.rooms}
                  accounts={data.accounts}
                  inventoryItems={inventoryItems}
                  procurementRequests={procurementRequests}
                  now={now}
                  pendingTickets={pendingTicketCount}
                  pendingBookings={pendingBookingCount}
                  onNavigate={changeView} roleLabel={roleLabel} currentRoomUse={currentRoomUse} statusClass={statusClass} formatShortDate={formatShortDate} ticketLabels={TICKET_LABELS}
                />
              )}
              {view === 'tickets' && (
                <GuruDaftarLaporan
                  role={role}
                  requesterId={authUser.id}
                  tickets={currentTickets}
                  audit={ticketAudit}
                  onArchive={setTicketArchived}
                  onArchiveBatch={archiveDamageTicketsBatch}
                  onNavigate={changeView}
                  onDeleteTickets={deleteTickets}
                  onOpenPhoto={openTicketPhoto}
                  onReadReport={readSarprasReport}
                  onStartRevision={(record) => setRevisionTarget({ kind: 'ticket', record })}
                  onDeclineRevision={(record) => { void handleSubmissionRevision({ kind: 'ticket', record }, 'decline') }}
                  ticketLabels={TICKET_LABELS} ticketSteps={TICKET_STEPS} severityLabels={DAMAGE_SEVERITY_LABELS} formatShortDate={formatShortDate} statusClass={statusClass} today={todayLocal()}
                />
              )}
              {view === 'new-ticket' && role === 'guru' && (
                <GuruLaporanKerusakan rooms={data.rooms} inventoryItems={inventoryItems} photo={photo} onPhotoChange={handlePhoto} onRemovePhoto={removePhoto} onSubmit={submitTicket} submitting={isSubmittingTicket} />
              )}
              {view === 'booking' && (
                <GuruBookingRuangan
                  role={role}
                  requesterId={authUser.id}
                  rooms={data.rooms}
                  bookings={currentBookings}
                  bookingDate={bookingDate}
                  bookingRoom={bookingRoom}
                  bookingStart={bookingStart}
                  bookingEnd={bookingEnd}
                  bookingCapacity={bookingCapacity}
                  bookingLetter={bookingLetter}
                  bookingSubmitting={bookingSubmitting}
                  now={now}
                  slotRows={slotRows}
                  activeRoom={activeRoom}
                  bookableRooms={bookableRooms}
                  onDateChange={setBookingDate}
                  onRoomChange={setBookingRoom}
                  onStartChange={setBookingStart}
                  onEndChange={setBookingEnd}
                  onCapacityChange={setBookingCapacity}
                  onLetterChange={handleBookingLetter}
                  onSubmit={submitBooking}
                  onCancel={(id) => updateBooking(id, 'dibatalkan')}
                  onDeleteBookings={deleteBookings}
                  onArchiveHistory={archiveWorkflowHistory}
                  onArchiveBatch={archiveWorkflowHistoryBatch}
                  onReadLetter={readBookingLetter}
                  onReadReport={readSarprasReport}
                  onStartRevision={(record) => setRevisionTarget({ kind: 'booking', record })}
                  onDeclineRevision={(record) => { void handleSubmissionRevision({ kind: 'booking', record }, 'decline') }}
                  roomFloorplanFloor={roomFloorplanFloor}
                  roomFloorplanPosition={roomFloorplanPosition}
                  overlaps={overlaps}
                  findBookingConflict={findBookingConflict}
                  roomOccupancyOverlaps={roomOccupancyOverlaps}
                  dateIsValid={dateIsValid}
                  today={todayLocal()}
                  roleLabel={roleLabel}
                  formatDate={formatDate}
                  formatLocalDateTime={formatLocalDateTime}
                  currentRoomUse={currentRoomUse}
                  statusClass={statusClass}
                  bookingLabels={BOOKING_LABELS}
                  activeBookingStatuses={ACTIVE_BOOKING_STATUSES}
                />
              )}
              {view === 'dataset' && <SarprasDataset role={role} userId={authUser.id} rooms={data.rooms} inventoryItems={inventoryItems} itemLoans={itemLoans} procurementRequests={procurementRequests} stockHistory={inventoryStockHistory} stockHistoryError={inventoryStockHistoryError} onNotice={announce} onAddItem={addInventoryItem} onSaveInventorySettings={saveInventoryStockSettings} onSaveRoomInventorySettings={saveRoomInventorySettings} onArchiveItem={archiveInventoryItem} onRestoreItem={restoreInventoryItem} onDeleteArchivedItem={deleteArchivedInventoryItem} onArchiveStockHistory={archiveInventoryStockHistory} onArchiveStockHistoryBatch={archiveInventoryStockHistoryBatch} onDeleteStockHistory={deleteInventoryStockHistory} onDeleteStockHistoryBatch={deleteInventoryStockHistoryBatch} onSubmitProcurement={submitProcurement} onStartRevision={(record) => setRevisionTarget({ kind: 'procurement', record })} onDeclineRevision={(record) => { void handleSubmissionRevision({ kind: 'procurement', record }, 'decline') }} onArchiveHistory={archiveWorkflowHistory} onArchiveBatch={archiveWorkflowHistoryBatch} onDeleteHistory={deleteArchivedHistory} today={todayLocal()} />}
              {view === 'loans' && <GuruPeminjamanBarang role={role} userId={authUser.id} rooms={data.rooms} items={inventoryItems} loans={itemLoans} now={now} onCreate={createLoan} onTransition={transitionLoan} onReadReport={readSarprasReport} onPrepareRecommendation={prepareLoanRecommendation} onStartRevision={(record) => setRevisionTarget({ kind: 'loan', record })} onDeclineRevision={(record) => { void handleSubmissionRevision({ kind: 'loan', record }, 'decline') }} onOpenPhoto={openTicketPhoto} onNotice={announce} onArchiveHistory={archiveWorkflowHistory} onArchiveBatch={archiveWorkflowHistoryBatch} onDeleteHistory={deleteArchivedHistory} loanStatusLabel={loanStatusLabel} loanLateDays={loanLateDays} loanTimelinessLabel={loanTimelinessLabel} statusClass={statusClass} formatShortDate={formatShortDate} withinRevisionWindow={withinRevisionWindow} today={todayLocal()} setIndonesianValidationMessage={setIndonesianValidationMessage} clearIndonesianValidationMessage={clearIndonesianValidationMessage} />}
              {view === 'reviews' && isReviewer && (
                <SarprasTinjauan
                  role={role as 'sarpras' | 'kepsek'}
                  tickets={data.tickets}
                  bookings={data.bookings}
                  procurementRequests={procurementRequests}
                  inventoryItems={inventoryItems}
                  onReviewProcurement={reviewProcurement}
                  onCompleteProcurement={completeProcurement}
                  rooms={data.rooms}
                  onTicketUpdate={updateTicket}
                  onBookingUpdate={updateBooking}
                  onReadLetter={readBookingLetter}
                  onReadReport={readSarprasReport}
                  onPrepareTicketReport={prepareTicketRecommendation}
                  onPrepareBookingReport={prepareBookingRecommendation}
                  onOpenPhoto={openTicketPhoto}
                  onArchiveHistory={archiveWorkflowHistory}
                  onArchiveBatch={archiveWorkflowHistoryBatch}
                  onDeleteHistory={deleteArchivedHistory}
                  statusClass={statusClass} ticketLabels={TICKET_LABELS} damageSeverityLabels={DAMAGE_SEVERITY_LABELS} damageSeverityDescriptions={DAMAGE_SEVERITY_DESCRIPTIONS} bookingLabels={BOOKING_LABELS} formatDate={formatDate} today={todayLocal()}
                />
              )}
              {view === 'rooms' && (role === 'admin' || role === 'sarpras') && (
                <AdminKelolaRuangan
                  rooms={data.rooms}
                  role={role}
                  deletionAudit={roomDeletionAudit}
                  deletionAuditError={roomDeletionAuditError}
                  onHideDeletionAuditEntry={hideRoomDeletionAuditEntry}
                  onArchiveDeletionAuditEntry={archiveRoomDeletionAuditEntry}
                  onArchiveDeletionAuditEntriesBatch={archiveRoomDeletionAuditEntriesBatch}
                  now={now}
                  onToggle={toggleRoom}
                  onAdd={addRoom}
                  onUpdateRoom={updateRoom}
                  onDelete={deleteRoom}
                  onSetArchived={setRoomArchived}
                  getArchiveBlockers={getRoomArchiveBlockers}
                  onSetOccupancy={setRoomOccupancy}
                  onClearOccupancy={clearRoomOccupancy}
                  roomFloorplanFloor={roomFloorplanFloor}
                  roomFloorplanPosition={roomFloorplanPosition}
                  formatLocalDateTime={formatLocalDateTime}
                  toLocalDateTime={toLocalDateTime}
                  todayLocal={todayLocal}
                />
              )}
              {view === 'revision-archives' && role === 'admin' && (
                <AdminArsipRevisi
                  archives={revisionArchives}
                  loading={revisionArchivesLoading}
                  error={revisionArchivesError}
                  onReadPhoto={(path, label) => { void readArchivedPhoto(path, label) }}
                  onReadPdf={(path, label) => { void readStoredPdf('booking-letters', path, label) }}
                  onDeleteHistory={deleteArchivedHistory}
                />
              )}
              {view === 'accounts' && role === 'admin' && (
                <AdminKelolaAkun roleOptions={ROLES} getRoleLabel={roleLabel}
                  accounts={data.accounts}
                  currentUserId={profile.id}
                  onChangeRole={updateAccount}
                  onApprove={(id) => setAccountApproval(id, 'approved')}
                  onReject={rejectAccount}
                  onToggle={toggleAccount}
                  onDelete={deleteAccount}
                />
              )}
      </KerangkaAplikasi>
  )
}