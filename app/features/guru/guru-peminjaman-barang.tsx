// Mengelola pengajuan, persetujuan, peminjaman, dan bukti pengembalian barang.
import { useEffect, useState, type FormEvent } from 'react'
import { Archive, Trash2 } from 'lucide-react'
import { EmptyState } from '@/app/components/empty-state'
import { KontrolPaginasi } from '@/app/components/kontrol-paginasi'
import { PageIntro } from '@/app/components/page-intro'
import { GuruRevisiLaporan } from '@/app/features/guru/guru-revisi-laporan'
import { ReportExportActions } from '@/app/features/laporan/laporan-ekspor'
import type { InventoryItem, Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { DamagePhoto } from '@/app/types/data-laporan-kerusakan'
import type { ItemLoan, LoanStatus } from '@/app/types/data-peminjaman-barang'

type LoanRole = 'guru' | 'sarpras' | 'kepsek' | 'admin'

export function GuruPeminjamanBarang({ role, userId, rooms, items, loans, now, onCreate, onTransition, onReadReport, onPrepareRecommendation, onStartRevision, onDeclineRevision, onOpenPhoto, onNotice, onArchiveHistory, onArchiveBatch, onDeleteHistory, loanStatusLabel, loanLateDays, loanTimelinessLabel, statusClass, formatShortDate, withinRevisionWindow, today, setIndonesianValidationMessage, clearIndonesianValidationMessage }: {
  role: LoanRole
  userId: string
  rooms: Room[]
  items: InventoryItem[]
  loans: ItemLoan[]
  now: number
  onCreate: (values: { itemId: string; sourceRoomId: string; destinationRoomId: string; quantity: number; reason: string; expectedReturnDate: string }) => Promise<boolean>
  onTransition: (id: string, status: LoanStatus, returnPhotos?: File[]) => Promise<boolean>
  onReadReport: (path: string | null, name: string) => Promise<void>
  onPrepareRecommendation: (loan: ItemLoan) => void
  onStartRevision: (loan: ItemLoan) => void
  onDeclineRevision: (loan: ItemLoan) => void
  onOpenPhoto: (name: string, photos: DamagePhoto[], index?: number) => void
  onNotice: (message: string) => void
  onArchiveHistory: (kind: 'loan', id: string, archive: boolean) => Promise<void>
  onArchiveBatch: (kind: 'loan' | 'booking', ids: string[]) => Promise<boolean>
  onDeleteHistory: (kind: 'loan', ids: string[]) => Promise<boolean>
  loanStatusLabel: (status: LoanStatus) => string
  loanLateDays: (date: string, stoppedAt: string | null, status: LoanStatus, now: number) => number
  loanTimelinessLabel: (loan: ItemLoan, now: number) => string
  statusClass: (status: string) => string
  formatShortDate: (value: string) => string
  withinRevisionWindow: (createdAt: string, declinedAt: string | null) => boolean
  today: string
  setIndonesianValidationMessage: (event: { target: EventTarget }) => void
  clearIndonesianValidationMessage: (event: { target: EventTarget }) => void
}) {
  const [sourceRoomId, setSourceRoomId] = useState(rooms.find((room) => !room.isArchived)?.id ?? '')
  const [itemId, setItemId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [reasonError, setReasonError] = useState('')
  const [returnTarget, setReturnTarget] = useState<ItemLoan | null>(null)
  const [returnEvidence, setReturnEvidence] = useState<File[]>([])
  const [returnEvidencePreviews, setReturnEvidencePreviews] = useState<string[]>([])
  const [returnSubmitting, setReturnSubmitting] = useState(false)
  const [showArchivedHistory, setShowArchivedHistory] = useState(false)
  // Menentukan halaman aktif pada daftar peminjaman dengan maksimal sepuluh entri.
  const [loanListPage, setLoanListPage] = useState(1)
  const [selectedLoanIds, setSelectedLoanIds] = useState<string[]>([])
  // Menyimpan pilihan peminjaman selesai untuk tindakan arsip massal.
  const [selectedLoanArchiveIds, setSelectedLoanArchiveIds] = useState<string[]>([])

  // URL pratinjau dibuat ulang saat pilihan berubah dan selalu dilepas untuk menghindari kebocoran memori.
  useEffect(() => {
    const previews = returnEvidence.map((file) => URL.createObjectURL(file))
    setReturnEvidencePreviews(previews)
    return () => previews.forEach((url) => URL.revokeObjectURL(url))
  }, [returnEvidence])
  // Pilihan sumber barang dan riwayat pengajuan disesuaikan dengan peran serta status arsip.
  const allowedRooms = rooms.filter((room) => !room.isArchived)
  const sourceItems = items.filter((item) => item.roomId === sourceRoomId && item.isActive && (item.currentQuantity ?? 0) > 0)
  const ownLoans = (role === 'guru' ? loans.filter((loan) => loan.requestedBy === userId) : loans)
    .filter((loan) => role === 'guru' || Boolean(loan.isArchived) === showArchivedHistory)
  const loanListPageSize = 10
  const loanListPageCount = Math.max(1, Math.ceil(ownLoans.length / loanListPageSize))
  const activeLoanListPage = Math.min(loanListPage, loanListPageCount)
  const pagedOwnLoans = ownLoans.slice((activeLoanListPage - 1) * loanListPageSize, activeLoanListPage * loanListPageSize)
  const canBulkArchiveLoans = role === 'sarpras' || role === 'admin'
  const archivableLoans = canBulkArchiveLoans && !showArchivedHistory
    ? ownLoans.filter((loan) => !loan.isArchived && ['dikembalikan', 'ditolak'].includes(loan.status))
    : []
  const archivableLoansOnPage = pagedOwnLoans.filter((loan) => archivableLoans.some((eligible) => eligible.id === loan.id))
  const visibleSelectedLoanArchiveIds = selectedLoanArchiveIds.filter((id) => ownLoans.some((loan) =>
    loan.id === id && !loan.isArchived && ['dikembalikan', 'ditolak'].includes(loan.status)))
  const allArchivableLoansOnPageSelected = archivableLoansOnPage.length > 0
    && archivableLoansOnPage.every((loan) => visibleSelectedLoanArchiveIds.includes(loan.id))
  const selectableArchivedLoans = role === 'admin' && showArchivedHistory ? ownLoans : []
  const selectedArchivedLoanIds = selectedLoanIds.filter((id) => selectableArchivedLoans.some((loan) => loan.id === id))
  const allArchivedLoansSelected = selectableArchivedLoans.length > 0 && selectableArchivedLoans.every((loan) => selectedArchivedLoanIds.includes(loan.id))
  const waitingForSarpras = role === 'sarpras' ? loans.filter((loan) => ['diajukan', 'verifikasi_sarpras', 'disetujui', 'menunggu_verifikasi_kembali'].includes(loan.status)).length : 0
  const waitingForPrincipal = role === 'kepsek' ? loans.filter((loan) => loan.status === 'menunggu_kepsek').length : 0
  const loanExportColumns = ['Barang', 'Pemohon', 'Status', 'Jumlah dipinjam', 'Ruangan asal', 'Ruangan tujuan', 'Tanggal pengajuan', 'Rencana kembali', 'Tanggal kirim bukti pengembalian', 'Tanggal diverifikasi Sarpras', 'Ketepatan pengembalian', 'Alasan']
  const loanExportRows = ownLoans.map((loan) => [
    items.find((item) => item.id === loan.itemId)?.name ?? loan.itemNameSnapshot ?? 'Barang', loan.requesterName, loanStatusLabel(loan.status), String(loan.quantity),
    rooms.find((room) => room.id === loan.sourceRoomId)?.name ?? 'Ruangan', rooms.find((room) => room.id === loan.destinationRoomId)?.name ?? 'Ruangan',
    new Date(loan.createdAt).toLocaleDateString('id-ID'), formatShortDate(loan.expectedReturnDate),
    loan.returnSubmittedAt ? new Date(loan.returnSubmittedAt).toLocaleString('id-ID') : 'Belum dikirim',
    loan.returnedAt ? new Date(loan.returnedAt).toLocaleString('id-ID') : 'Belum diverifikasi',
    loanTimelinessLabel(loan, now), loan.reason,
  ])
  const loanExportScope = role === 'guru' ? 'riwayat-saya' : role
  const waitingForGuru = role === 'guru' ? ownLoans.filter((loan) => loan.status === 'dipinjam'
    || (loan.status === 'ditolak' && !loan.revisionDeclinedAt && withinRevisionWindow(loan.createdAt, loan.revisionDeclinedAt))).length : 0
  // Memilih atau melepas semua peminjaman yang dapat diarsipkan pada halaman ini.
  function togglePagedLoanArchiveSelection() {
    setSelectedLoanArchiveIds((current) => allArchivableLoansOnPageSelected
      ? current.filter((id) => !archivableLoansOnPage.some((loan) => loan.id === id))
      : [...new Set([...current, ...archivableLoansOnPage.map((loan) => loan.id)])])
  }

  // Mengirim satu batch arsip dengan satu alasan untuk seluruh peminjaman terpilih.
  async function archiveSelectedLoans() {
    if (!visibleSelectedLoanArchiveIds.length) return
    if (await onArchiveBatch('loan', visibleSelectedLoanArchiveIds)) {
      setSelectedLoanArchiveIds((current) => current.filter((id) => !visibleSelectedLoanArchiveIds.includes(id)))
    }
  }

  function toggleArchivedLoanSelection(loanId: string) {
    setSelectedLoanIds((current) => current.includes(loanId) ? current.filter((id) => id !== loanId) : [...current, loanId])
  }

  function toggleAllArchivedLoanSelection() {
    setSelectedLoanIds(allArchivedLoansSelected ? [] : selectableArchivedLoans.map((loan) => loan.id))
  }

  async function deleteSelectedArchivedLoans() {
    if (!selectedArchivedLoanIds.length) return
    if (await onDeleteHistory('loan', selectedArchivedLoanIds)) setSelectedLoanIds([])
  }

  function handleInvalid(event: FormEvent<HTMLFormElement>) {
    setIndonesianValidationMessage(event)
    const field = event.target
    if (!(field instanceof HTMLTextAreaElement) || field.name !== 'reason') return
    event.preventDefault()
    setReasonError(field.validity.valueMissing
      ? 'Alasan peminjaman wajib diisi.'
      : 'Alasan peminjaman harus diisi minimal 5 karakter.')
  }

  function handleInput(event: FormEvent<HTMLFormElement>) {
    clearIndonesianValidationMessage(event)
    const field = event.target
    if (field instanceof HTMLTextAreaElement && field.name === 'reason' && field.value.trim().length >= 5) setReasonError('')
  }

  // Form hanya diteruskan bila barang, jumlah, lokasi tujuan, alasan, dan tanggal memenuhi syarat.
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const quantity = Number(form.get('quantity'))
    const reason = String(form.get('reason') ?? '').trim()
    const destinationRoomId = String(form.get('destinationRoomId') ?? '')
    const expectedReturnDate = String(form.get('expectedReturnDate') ?? '')
    const item = sourceItems.find((row) => row.id === itemId)
    if (reason.length < 5) {
      setReasonError('Alasan peminjaman harus diisi minimal 5 karakter.')
      return
    }
    if (!item || destinationRoomId === sourceRoomId || !Number.isInteger(quantity) || quantity < 1 || quantity > (item.currentQuantity ?? 0) || !expectedReturnDate) return
    setSubmitting(true)
    try { if (await onCreate({ itemId, sourceRoomId, destinationRoomId, quantity, reason, expectedReturnDate })) formElement.reset() }
    finally { setSubmitting(false) }
  }
  // Halaman menyediakan form Guru, daftar workflow, dan dialog bukti pengembalian.
  return <div className="page-stack">
    <PageIntro title="Peminjaman barang" description="Ajukan pemindahan sementara barang. Stok berkurang saat Sarpras mencatat barang mulai dipinjam dan pulih setelah pengembalian diverifikasi." />
    {waitingForSarpras > 0 && <div className="notice-card loan-notice" role="status"><Archive size={18} /><p>Ada {waitingForSarpras} peminjaman yang memerlukan tindakan Wakasek Sarpras.</p></div>}
    {waitingForPrincipal > 0 && <div className="notice-card loan-notice" role="status"><Archive size={18} /><p>Ada {waitingForPrincipal} peminjaman yang menunggu persetujuan Kepala Sekolah.</p></div>}
    {waitingForGuru > 0 && <div className="notice-card loan-notice" role="status"><Archive size={18} /><p>Ada {waitingForGuru} peminjaman yang perlu ditindaklanjuti. Barang berstatus Dipinjam dapat dikembalikan dengan melampirkan foto; pengajuan yang ditolak dapat direvisi atau ditandai Tidak revisi.</p></div>}
    {/* Form pengajuan hanya tersedia bagi Guru dan menampilkan barang sesuai ruangan asal. */}
    {role === 'guru' && <form className="panel form-panel" onSubmit={submit} onInvalidCapture={handleInvalid} onInputCapture={handleInput} onChangeCapture={clearIndonesianValidationMessage}><h3>Ajukan peminjaman sementara</h3><div className="form-grid">
      <label className="field"><span>Ruangan asal</span><select value={sourceRoomId} onChange={(event) => { setSourceRoomId(event.target.value); setItemId('') }} required>{allowedRooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
      <label className="field"><span>Barang</span><select value={itemId} onChange={(event) => setItemId(event.target.value)} required><option value="">Pilih barang</option>{sourceItems.map((item) => <option key={item.id} value={item.id}>{item.name} · tersedia {item.currentQuantity}</option>)}</select></label>
      <label className="field"><span>Ruangan tujuan</span><select name="destinationRoomId" required><option value="">Pilih ruangan</option>{allowedRooms.filter((room) => room.id !== sourceRoomId).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
      <label className="field"><span>Jumlah dipinjam</span><input name="quantity" type="number" min="1" max={sourceItems.find((item) => item.id === itemId)?.currentQuantity ?? 1} step="1" required /></label>
      <label className="field"><span>Rencana pengembalian</span><input name="expectedReturnDate" type="date" min={today} required /></label>
      <label className="field field-full"><span>Alasan peminjaman</span><textarea name="reason" minLength={5} maxLength={500} required aria-invalid={Boolean(reasonError)} aria-describedby={reasonError ? 'loan-reason-error' : undefined} />{reasonError && <p id="loan-reason-error" className="app-dialog-error" role="alert">{reasonError}</p>}</label>
      <div className="field-full"><button className="button button-primary" disabled={submitting || sourceItems.length === 0}>{submitting ? 'Mengirim…' : 'Kirim pengajuan'}</button></div>
    </div></form>}
    {/* Daftar menggabungkan data peminjaman, bukti, rekomendasi, dan tombol sesuai tahap/role. */}
    <section className="panel review-section"><div className="panel-heading"><div><h3>{role === 'guru' ? 'Pengajuan saya' : showArchivedHistory ? 'Arsip peminjaman' : 'Daftar peminjaman'}</h3><p>Alur: Guru mengajukan, Sarpras memverifikasi, Kepala Sekolah menyetujui, lalu Sarpras mencatat peminjaman dan memverifikasi pengembalian.</p></div><div className="booking-history-actions">{role !== 'guru' && <button className="button button-quiet" type="button" onClick={() => { setShowArchivedHistory((value) => !value); setSelectedLoanIds([]); setSelectedLoanArchiveIds([]); setLoanListPage(1) }}>{showArchivedHistory ? 'Lihat riwayat aktif' : 'Lihat arsip'}</button>}{canBulkArchiveLoans && !showArchivedHistory && archivableLoans.length > 0 && <><label className="booking-select-control"><input type="checkbox" checked={allArchivableLoansOnPageSelected} onChange={togglePagedLoanArchiveSelection} aria-label="Pilih semua peminjaman yang dapat diarsipkan pada halaman ini" /><span>Pilih halaman</span></label><button className="button button-quiet" type="button" onClick={() => { void archiveSelectedLoans() }} disabled={!visibleSelectedLoanArchiveIds.length}><Archive size={15} />Arsipkan terpilih{visibleSelectedLoanArchiveIds.length ? ` (${visibleSelectedLoanArchiveIds.length})` : ''}</button></>}{role === 'admin' && showArchivedHistory && selectableArchivedLoans.length > 0 && <><label className="booking-select-control"><input type="checkbox" checked={allArchivedLoansSelected} onChange={toggleAllArchivedLoanSelection} aria-label="Pilih semua arsip peminjaman" /><span>Pilih semua</span></label><button className="button button-danger" type="button" onClick={() => { void deleteSelectedArchivedLoans() }} disabled={selectedArchivedLoanIds.length === 0}><Trash2 size={15} />Hapus terpilih{selectedArchivedLoanIds.length ? ` (${selectedArchivedLoanIds.length})` : ''}</button></>}<ReportExportActions title="Riwayat peminjaman barang" filename={`riwayat-peminjaman-${loanExportScope}-${today}.xlsx`} columns={loanExportColumns} rows={loanExportRows} /></div></div>
      {ownLoans.length === 0 ? <EmptyState icon={Archive} title="Belum ada peminjaman" description={role === 'guru' ? 'Isi formulir untuk mengajukan peminjaman barang.' : 'Pengajuan Guru akan tampil di sini.'} /> : <div className="review-list">{pagedOwnLoans.map((loan) => { const item = items.find((row) => row.id === loan.itemId); const sourceRoom = rooms.find((room) => room.id === loan.sourceRoomId); const destinationRoom = rooms.find((room) => room.id === loan.destinationRoomId); const source = sourceRoom?.name ?? 'Ruangan sudah dihapus'; const destination = destinationRoom?.name ?? 'Ruangan sudah dihapus'; const referencesAvailable = Boolean(item && sourceRoom && destinationRoom); const lateDays = loanLateDays(loan.expectedReturnDate, loan.returnSubmittedAt ?? loan.returnedAt, loan.status, now); return <article className="review-item" key={loan.id}><div className="review-item-copy"><div className="ticket-number-line">{canBulkArchiveLoans && !showArchivedHistory && archivableLoansOnPage.some((row) => row.id === loan.id) && <label className="booking-select-control"><input type="checkbox" checked={visibleSelectedLoanArchiveIds.includes(loan.id)} onChange={() => setSelectedLoanArchiveIds((current) => current.includes(loan.id) ? current.filter((id) => id !== loan.id) : [...current, loan.id])} aria-label={`Pilih peminjaman ${item?.name ?? 'barang'} oleh ${loan.requesterName}`} /><span>Pilih</span></label>}{role === 'admin' && showArchivedHistory && <label className="booking-select-control"><input type="checkbox" checked={selectedArchivedLoanIds.includes(loan.id)} onChange={() => toggleArchivedLoanSelection(loan.id)} aria-label={`Pilih arsip peminjaman ${item?.name ?? 'barang'} oleh ${loan.requesterName}`} /></label>}<span className={loan.status === 'dipinjam' || loan.status === 'menunggu_verifikasi_kembali' ? 'status status-gold' : statusClass(loan.status)}>{loan.isArchived ? 'Diarsipkan' : loanStatusLabel(loan.status)}</span>{lateDays > 0 && <span className="status status-danger">Terlambat {lateDays} hari</span>}</div><h4>{item?.name ?? loan.itemNameSnapshot ?? 'Barang'}</h4><p>{loan.quantity} unit · {source} ke {destination} · rencana kembali {formatShortDate(loan.expectedReturnDate)}</p><p>{loan.reason}</p>{loan.decisionNote && <p>{loan.decisionNote}</p>}{loan.returnPhotos && loan.returnPhotos.length > 0 && <div className="loan-return-photos"><strong>Foto bukti pengembalian</strong><div>{loan.returnPhotos.map((photo, index) => <button key={photo.path} type="button" className="loan-return-photo" onClick={() => onOpenPhoto(`Bukti pengembalian ${item?.name ?? 'barang'}`, loan.returnPhotos!, index)}><img src={photo.url} alt={photo.name} /><span>{photo.name}</span></button>)}</div></div>}{role === 'guru' && loan.requestedBy === userId && <GuruRevisiLaporan createdAt={loan.createdAt} declinedAt={loan.revisionDeclinedAt} eligible={loan.status === 'ditolak' && referencesAvailable} blockedReason={!referencesAvailable ? 'Barang atau ruangan sudah dihapus, revisi tidak tersedia.' : undefined} onRevise={() => onStartRevision(loan)} onDecline={() => onDeclineRevision(loan)} />}</div><div className="review-item-actions">
        {role === 'sarpras' && loan.status === 'diajukan' && <><button className="button button-primary" onClick={() => onTransition(loan.id, 'verifikasi_sarpras')}>Mulai verifikasi</button><button className="button button-quiet" onClick={() => onTransition(loan.id, 'ditolak')}>Tolak</button></>}
        {loan.sarprasReportPath && <button className="button button-quiet" type="button" onClick={() => onReadReport(loan.sarprasReportPath, `Rekomendasi peminjaman ${item?.name ?? 'barang'}.pdf`)}>Lihat PDF rekomendasi</button>}
        {role === 'sarpras' && loan.status === 'verifikasi_sarpras' && <><button className="button button-primary" type="button" onClick={() => onPrepareRecommendation(loan)}>Siapkan PDF &amp; kirim ke Kepala Sekolah</button><button className="button button-quiet" type="button" onClick={() => onTransition(loan.id, 'ditolak')}>Tolak</button></>}
        {role === 'kepsek' && loan.status === 'menunggu_kepsek' && <><button className="button button-primary" onClick={() => onTransition(loan.id, 'disetujui')}>Setujui</button><button className="button button-quiet" onClick={() => onTransition(loan.id, 'ditolak')}>Tolak</button></>}
        {role === 'sarpras' && loan.status === 'disetujui' && <button className="button button-primary" onClick={() => onTransition(loan.id, 'dipinjam')}>Catat mulai dipinjam</button>}
        {role === 'guru' && loan.requestedBy === userId && loan.status === 'dipinjam' && <button className="button button-primary" type="button" onClick={() => { setReturnEvidence([]); setReturnTarget(loan) }}>Barang sudah dikembalikan</button>}
        {role === 'sarpras' && loan.status === 'menunggu_verifikasi_kembali' && <button className="button button-primary" onClick={() => onTransition(loan.id, 'dikembalikan')}>Verifikasi telah dikembalikan</button>}
        {(role === 'sarpras' || role === 'admin') && ['dikembalikan', 'ditolak'].includes(loan.status) && <button className="button button-quiet" type="button" onClick={() => { void onArchiveHistory('loan', loan.id, !loan.isArchived) }}>{loan.isArchived ? 'Pulihkan arsip' : 'Arsipkan'}</button>}
        {role === 'admin' && showArchivedHistory && <button className="button button-danger" type="button" onClick={() => { void onDeleteHistory('loan', [loan.id]) }}><Trash2 size={15} />Hapus permanen</button>}
      </div></article>})}</div>}
      {ownLoans.length > 0 && <KontrolPaginasi totalItems={ownLoans.length} currentPage={activeLoanListPage} pageSize={loanListPageSize} onPageChange={setLoanListPage} label="Halaman daftar peminjaman" />}
    </section>
    {/* Dialog mengumpulkan foto bukti sebelum pengajuan pengembalian dikirim ke Sarpras. */}
    {returnTarget && <div className="document-overlay report-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !returnSubmitting) setReturnTarget(null) }}>
      <section className="recommendation-dialog return-evidence-dialog" role="dialog" aria-modal="true" aria-labelledby="return-evidence-title">
        <header><div><strong id="return-evidence-title">Bukti pengembalian barang</strong></div><button className="icon-button" type="button" onClick={() => setReturnTarget(null)} disabled={returnSubmitting} aria-label="Tutup">×</button></header>
        <form onSubmit={async (event) => { event.preventDefault(); if (!returnEvidence.length) return; setReturnSubmitting(true); try { if (await onTransition(returnTarget.id, 'menunggu_verifikasi_kembali', returnEvidence)) { setReturnTarget(null); setReturnEvidence([]) } } finally { setReturnSubmitting(false) } }}>
          <p className="form-note">Pengembalian dapat diajukan kapan saja, tidak perlu menunggu tanggal rencana. Lampirkan minimal satu foto kondisi barang yang dikembalikan. Maksimal 3 MB per foto.</p>
          {/* File diperiksa jenis dan ukurannya sebelum ditambahkan ke antrean unggahan. */}
          <label className="field"><span>Foto bukti pengembalian</span><input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
            const invalid = files.find((file) => !acceptedTypes.includes(file.type) || file.size > 3 * 1024 * 1024)
            if (invalid) { onNotice(`Foto ${invalid.name} harus berupa gambar maksimal 3 MB.`); event.target.value = ''; setReturnEvidence([]); return }
            setReturnEvidence((previous) => [...previous, ...files])
            event.target.value = ''
          }} /></label>
          {/* Pratinjau memberi kesempatan menghapus file yang salah sebelum dikirim. */}
          {returnEvidence.length > 0 && <ul className="return-evidence-list">{returnEvidence.map((file, index) => <li key={`${file.name}-${index}`}>{returnEvidencePreviews[index] && <img className="return-evidence-preview" src={returnEvidencePreviews[index]} alt={`Pratinjau ${file.name}`} />}<span>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MB</span><button className="button button-quiet" type="button" onClick={() => setReturnEvidence((previous) => previous.filter((_, fileIndex) => fileIndex !== index))}>Hapus</button></li>)}</ul>}
          <div className="form-footer"><span>{returnEvidence.length} foto dipilih</span><div><button className="button button-quiet" type="button" disabled={returnSubmitting} onClick={() => setReturnTarget(null)}>Batal</button><button className="button button-primary" type="submit" disabled={returnSubmitting || returnEvidence.length === 0}>{returnSubmitting ? 'Mengirim…' : 'Kirim bukti pengembalian'}</button></div></div>
        </form>
      </section>
    </div>}
  </div>
}

