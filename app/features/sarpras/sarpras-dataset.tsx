// Mengelola dataset inventaris, riwayat stok, dan rekomendasi pengadaan.
import { useState, type FormEvent } from 'react'
import { Building2, FileText, Plus, Trash2 } from 'lucide-react'
import { useAppDialogs } from '@/app/dialog-provider'
import { EmptyState } from '@/app/components/empty-state'
import { KontrolPaginasi } from '@/app/components/kontrol-paginasi'
import { PageIntro } from '@/app/components/page-intro'
import { GuruRevisiLaporan } from '@/app/features/guru/guru-revisi-laporan'
import { ReportExportActions } from '@/app/features/laporan/laporan-ekspor'
import type { InventoryItem, Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { InventoryStockChange, InventoryStockHistory, ProcurementRequest } from '@/app/types/data-pengadaan-dan-riwayat-stok'
import type { ItemLoan } from '@/app/types/data-peminjaman-barang'

type InventoryRole = 'guru' | 'sarpras' | 'kepsek' | 'admin'

export function SarprasDataset({ role, userId, rooms, inventoryItems, itemLoans, procurementRequests, stockHistory, stockHistoryError, onNotice, onAddItem, onSaveInventorySettings, onSaveRoomInventorySettings, onArchiveItem, onRestoreItem, onDeleteArchivedItem, onArchiveStockHistory, onArchiveStockHistoryBatch, onDeleteStockHistory, onDeleteStockHistoryBatch, onSubmitProcurement, onStartRevision, onDeclineRevision, onArchiveHistory, onArchiveBatch, onDeleteHistory, today }: {
  role: InventoryRole
  userId: string
  rooms: Room[]
  inventoryItems: InventoryItem[]
  itemLoans: ItemLoan[]
  procurementRequests: ProcurementRequest[]
  stockHistory: InventoryStockHistory[]
  stockHistoryError: string
  onNotice: (message: string) => void
  onSaveInventorySettings: (itemId: string, quantity: number, minimumStock: number) => Promise<boolean>
  onSaveRoomInventorySettings: (roomId: string, changes: InventoryStockChange[]) => Promise<boolean>
  onArchiveStockHistory: (historyId: number, archive: boolean) => Promise<boolean>
  onArchiveStockHistoryBatch: (historyIds: number[]) => Promise<boolean>
  onDeleteStockHistory: (historyId: number) => Promise<boolean>
  onDeleteStockHistoryBatch: (historyIds: number[]) => Promise<boolean>
  onSubmitProcurement: (item: InventoryItem, quantity: number, reason: string) => Promise<boolean>
  onAddItem: (roomId: string, name: string, quantity: number) => Promise<boolean>

  onArchiveItem: (itemId: string) => Promise<boolean>
  onRestoreItem: (itemId: string) => Promise<boolean>
  onDeleteArchivedItem: (itemId: string, reason: string) => Promise<boolean>
  onStartRevision: (request: ProcurementRequest) => void
  onDeclineRevision: (request: ProcurementRequest) => void
  onArchiveHistory: (kind: 'procurement', id: string, archive: boolean) => Promise<void>
  onArchiveBatch: (kind: 'procurement', ids: string[]) => Promise<boolean>
  onDeleteHistory: (kind: 'procurement', ids: string[]) => Promise<boolean>
  today: string
}) {
  const dialogs = useAppDialogs()
  const [selectedRoom, setSelectedRoom] = useState('all')
  const [newRoomId, setNewRoomId] = useState(rooms[0]?.id ?? '')
  const [newItemName, setNewItemName] = useState('')
  const [newItemQuantity, setNewItemQuantity] = useState('1')
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({})
  const [minimumDrafts, setMinimumDrafts] = useState<Record<string, string>>({})
  const [showArchivedStockHistory, setShowArchivedStockHistory] = useState(false)
  // Menyimpan halaman riwayat yang sedang ditampilkan, dengan batas sepuluh baris.
  const [stockHistoryPage, setStockHistoryPage] = useState(1)
  // Menyimpan ID riwayat yang dipilih untuk pengarsipan massal.
  const [selectedStockHistoryIds, setSelectedStockHistoryIds] = useState<number[]>([])
  // Menyimpan pilihan khusus untuk penghapusan permanen dari halaman arsip.
  const [selectedArchivedStockHistoryIds, setSelectedArchivedStockHistoryIds] = useState<number[]>([])
  const [showArchivedItems, setShowArchivedItems] = useState(false)
  const [savingItemId, setSavingItemId] = useState<string | null>(null)
  const [addingItem, setAddingItem] = useState(false)
  // Kepala Sekolah boleh mengelola Qty/stok minimum dan arsip, tetapi bukan mengajukan pengadaan.
  const isManager = role === 'admin' || role === 'sarpras' || role === 'kepsek'
  const canSubmitProcurement = role === 'sarpras'
  const canAddItem = role === 'admin' || role === 'sarpras'
  const canManageStockHistory = role === 'admin' || role === 'sarpras'
  const visibleRooms = selectedRoom === 'all' ? rooms : rooms.filter((room) => room.id === selectedRoom)
  const exportTitle = selectedRoom === 'all' ? 'Dataset barang, semua ruangan' : `Dataset barang, ${visibleRooms[0]?.name ?? 'ruangan'}`
  const exportColumns = ['Nama barang', 'Qty awal', 'Qty terkini', 'Rusak', 'Dipinjam', 'Stok minimum']
  const activeDestinationLoans = itemLoans.filter((loan) => ['dipinjam', 'menunggu_verifikasi_kembali'].includes(loan.status))
  const exportGroups = visibleRooms.map((room) => ({
    title: `${room.name} · ${room.location}`,
    rows: [
      ...inventoryItems.filter((item) => item.roomId === room.id && item.isActive).map((item) => [
        item.name, String(item.quantity ?? 0), String(item.currentQuantity ?? 0), String(item.activeDamagedQuantity), String(item.activeLoanedQuantity), String(item.minimumStock),
      ]),
      ...activeDestinationLoans.filter((loan) => loan.destinationRoomId === room.id).map((loan) => {
        const item = inventoryItems.find((row) => row.id === loan.itemId)
        return [`${item?.name ?? 'Barang'} (dipinjam sementara)`, String(loan.quantity), String(loan.quantity), '0', '0', '0']
      }),
    ],
  }))
  const exportRows = exportGroups.flatMap((group) => group.rows)
  const exportRoomSlug = (selectedRoom === 'all' ? 'semua-ruangan' : visibleRooms[0]?.name ?? 'ruangan')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const activeRooms = rooms.filter((room) => !room.isArchived)
  const activeNewRoomId = activeRooms.some((room) => room.id === newRoomId) ? newRoomId : activeRooms[0]?.id ?? ''
  const visibleStockHistory = stockHistory.filter((entry) => entry.isArchived === showArchivedStockHistory)
  const stockHistoryPageSize = 10
  const stockHistoryPageCount = Math.max(1, Math.ceil(visibleStockHistory.length / stockHistoryPageSize))
  const activeStockHistoryPage = Math.min(stockHistoryPage, stockHistoryPageCount)
  const pagedStockHistory = visibleStockHistory.slice((activeStockHistoryPage - 1) * stockHistoryPageSize, activeStockHistoryPage * stockHistoryPageSize)
  const visibleSelectedStockHistoryIds = selectedStockHistoryIds.filter((id) => visibleStockHistory.some((entry) => entry.id === id))
  const visibleSelectedArchivedStockHistoryIds = selectedArchivedStockHistoryIds.filter((id) => visibleStockHistory.some((entry) => entry.id === id && entry.isArchived))
  const allPagedArchivedStockHistorySelected = pagedStockHistory.length > 0 && pagedStockHistory.every((entry) => visibleSelectedArchivedStockHistoryIds.includes(entry.id))
  const allPagedStockHistorySelected = pagedStockHistory.length > 0 && pagedStockHistory.every((entry) => visibleSelectedStockHistoryIds.includes(entry.id))
  // Menyertakan ruangan pada tampilan dan ekspor agar setiap perubahan mudah ditelusuri.
  const stockHistoryColumns = ['Waktu', 'Perubahan', 'Ruangan', 'Nama barang', 'Diatur oleh', 'Peran', 'Alasan', 'Qty awal sebelum', 'Qty awal sesudah', 'Batas minimum sebelum', 'Batas minimum sesudah', ...(showArchivedStockHistory ? ['Alasan arsip'] : [])]
  const stockHistoryRows = visibleStockHistory.map((entry) => [
    new Date(entry.occurredAt).toLocaleString('id-ID'), entry.action === 'added' ? 'Barang ditambahkan' : entry.action === 'archived' ? 'Barang diarsipkan' : entry.action === 'restored' ? 'Barang dipulihkan' : entry.action === 'deleted' ? 'Barang dihapus permanen' : 'Perubahan stok',
    entry.roomName ?? 'Tidak tercatat', entry.itemName, entry.actorName,
    entry.actorRole === 'sarpras' ? 'Wakasek Sarpras' : entry.actorRole === 'kepsek' ? 'Kepala Sekolah' : 'Admin', entry.reason,
    String(entry.quantityBefore), String(entry.quantityAfter),
    String(entry.minimumStockBefore), String(entry.minimumStockAfter),
    ...(showArchivedStockHistory ? [entry.archiveReason ?? ''] : []),
  ])

  // Memilih atau melepas semua baris riwayat yang terlihat pada halaman saat ini.
  function togglePagedStockHistorySelection() {
    setSelectedStockHistoryIds((current) => allPagedStockHistorySelected
      ? current.filter((id) => !pagedStockHistory.some((entry) => entry.id === id))
      : [...new Set([...current, ...pagedStockHistory.map((entry) => entry.id)])])
  }

  // Meminta satu alasan dan mengarsipkan seluruh baris terpilih secara atomik.
  async function archiveSelectedStockHistory() {
    if (visibleSelectedStockHistoryIds.length === 0) return
    if (await onArchiveStockHistoryBatch(visibleSelectedStockHistoryIds)) {
      setSelectedStockHistoryIds((current) => current.filter((id) => !visibleSelectedStockHistoryIds.includes(id)))
    }
  }

  // Menghapus seluruh pilihan arsip setelah satu konfirmasi dan satu alasan.
  async function deleteSelectedArchivedStockHistory() {
    if (visibleSelectedArchivedStockHistoryIds.length === 0) return
    if (await onDeleteStockHistoryBatch(visibleSelectedArchivedStockHistoryIds)) {
      setSelectedArchivedStockHistoryIds((current) => current.filter((id) => !visibleSelectedArchivedStockHistoryIds.includes(id)))
    }
  }

  // Periksa nama, ruangan aktif, dan jumlah sebelum meminta handler menyimpan barang.
  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newItemName.trim()
    const quantity = Number(newItemQuantity)
    if (!activeNewRoomId || !name || !Number.isSafeInteger(quantity) || quantity < 1) return
    setAddingItem(true)
    try {
      if (await onAddItem(activeNewRoomId, name, quantity)) {
        setNewItemName('')
        setNewItemQuantity('1')
      }
    } finally {
      setAddingItem(false)
    }
  }

  // Tolak nilai stok yang lebih kecil dari jumlah rusak plus dipinjam sebelum penyimpanan.
  async function saveInventoryItem(item: InventoryItem, quantity: number, minimumStock: number) {
    if (savingItemId) return
    const quantityChanged = quantity !== item.quantity
    const minimumChanged = minimumStock !== item.minimumStock
    if (quantityChanged && (!Number.isInteger(quantity) || quantity < item.activeDamagedQuantity + item.activeLoanedQuantity)) return
    if (minimumChanged && (!Number.isInteger(minimumStock) || minimumStock < 0)) return

    setSavingItemId(item.id)
    try {
      if (!await onSaveInventorySettings(item.id, quantity, minimumStock)) return
      if (quantityChanged) setQuantityDrafts((current) => { const next = { ...current }; delete next[item.id]; return next })
      if (minimumChanged) setMinimumDrafts((current) => { const next = { ...current }; delete next[item.id]; return next })
    } finally {
      setSavingItemId(null)
    }
  }

  // Validasi lalu kirim semua draft yang berubah untuk satu ruangan dalam satu penyimpanan.
  async function saveRoomInventory(roomId: string, roomItems: InventoryItem[]) {
    if (savingItemId) return
    const changes: InventoryStockChange[] = []
    for (const item of roomItems) {
      const quantityText = quantityDrafts[item.id] ?? String(item.quantity ?? 0)
      const minimumText = minimumDrafts[item.id] ?? String(item.minimumStock)
      const quantity = Number(quantityText)
      const minimumStock = Number(minimumText)
      const quantityChanged = quantity !== item.quantity
      const minimumChanged = minimumStock !== item.minimumStock
      const quantityValid = quantityText.trim() !== '' && Number.isInteger(quantity)
        && (!quantityChanged || quantity >= item.activeDamagedQuantity + item.activeLoanedQuantity)
      const minimumValid = minimumText.trim() !== '' && Number.isInteger(minimumStock) && minimumStock >= 0
      if (!quantityValid || !minimumValid) {
        onNotice('Periksa kembali Qty awal dan stok minimum sebelum menyimpan perubahan ruangan.')
        return
      }
      if (quantityChanged || minimumChanged) changes.push({ itemId: item.id, quantity, minimumStock })
    }
    if (changes.length === 0) {
      onNotice('Tidak ada perubahan pada ruangan ini. Data tidak disimpan.')
      return
    }

    setSavingItemId(`room:${roomId}`)
    try {
      if (!await onSaveRoomInventorySettings(roomId, changes)) return
      const savedItemIds = new Set(changes.map((change) => change.itemId))
      setQuantityDrafts((current) => Object.fromEntries(Object.entries(current).filter(([itemId]) => !savedItemIds.has(itemId))))
      setMinimumDrafts((current) => Object.fromEntries(Object.entries(current).filter(([itemId]) => !savedItemIds.has(itemId))))
    } finally {
      setSavingItemId(null)
    }
  }

  async function removeItem(item: InventoryItem, roomName: string) {
    if (savingItemId) return
    const blockers = [
      item.activeDamagedQuantity > 0 && 'status rusak aktif',
      item.activeLoanedQuantity > 0 && 'status dipinjam aktif',
    ].filter(Boolean)
    if (blockers.length > 0) {
      onNotice(`Barang tidak bisa diarsipkan karena masih ada ${blockers.join(' dan ')}.`)
      return
    }
    if (!await dialogs.confirm(`Arsipkan ${item.name} dari ${roomName}? Barang dapat dipulihkan dari daftar arsip.`)) return
    setSavingItemId(item.id)
    try {
      await onArchiveItem(item.id)
    } finally {
      setSavingItemId(null)
    }
  }

  // Hanya Admin yang dapat menghapus barang arsip; alasan dicatat pada riwayat stok sebelum dihapus.
  async function deleteArchivedItem(item: InventoryItem) {
    if (role !== 'admin' || savingItemId) return
    if (!await dialogs.confirm(`Hapus permanen ${item.name}? Tindakan ini tidak dapat dibatalkan.`)) return
    const reason = (await dialogs.prompt({
      title: `Alasan menghapus ${item.name}`,
      message: 'Alasan penghapusan dicatat pada riwayat perubahan stok. Minimal 5 karakter.',
      inputLabel: 'Alasan penghapusan', minLength: 5,
      minLengthMessage: 'Barang belum dihapus. Alasan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    setSavingItemId(item.id)
    try {
      await onDeleteArchivedItem(item.id, reason)
    } finally {
      setSavingItemId(null)
    }
  }

  return (
    <div className="page-stack">
      {/* Halaman ini mengelompokkan inventaris per ruangan, pengaturan stok, riwayat, dan proses pengadaan. */}
      <PageIntro title="Dataset" description="Pantau stok tersedia, barang rusak, peminjaman aktif, dan kebutuhan pengadaan." />
      <section className="panel dataset-panel">
        <div className="dataset-toolbar">
          <div className="dataset-toolbar-main">
            <h3>Dataset barang per ruangan</h3>
            <ReportExportActions title={exportTitle} filename={`dataset-${exportRoomSlug}-${today}.xlsx`} columns={exportColumns} rows={exportRows} groups={exportGroups} />
          </div>
          <label className="dataset-filter">
            <span>Ruangan</span>
            <select value={selectedRoom} onChange={(event) => setSelectedRoom(event.target.value)}>
              <option value="all">Semua ruangan</option>
              {rooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}
            </select>
          </label>
        </div>

        {canAddItem && <form className="dataset-add-form" onSubmit={addItem}>
          <label className="field">
            <span>Ruangan</span>
            <select value={activeNewRoomId} onChange={(event) => setNewRoomId(event.target.value)} required>
              <option value="" disabled>Pilih ruangan</option>
              {activeRooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Nama barang atau fasilitas</span>
            <span>Nama barang</span>
            <input value={newItemName} onChange={(event) => setNewItemName(event.target.value)} maxLength={120} required />
          </label>
          <label className="field">
            <span>Qty</span>
            <input type="number" min="1" step="1" value={newItemQuantity} onChange={(event) => { const nextValue = event.target.value; if (nextValue !== '' && (!/^\d+$/.test(nextValue) || Number(nextValue) < 1)) return; setNewItemQuantity(nextValue) }} required />
          </label>
          <button className="button button-primary" type="submit" disabled={addingItem || rooms.length === 0 || !/^[1-9]\d*$/.test(newItemQuantity) || !Number.isSafeInteger(Number(newItemQuantity))}><Plus size={15} />Tambah barang</button>
        </form>}

        <div className="dataset-room-list">
          {visibleRooms.map((room) => {
            const roomItems = inventoryItems.filter((item) => item.roomId === room.id && item.isActive)
            const roomLoans = activeDestinationLoans.filter((loan) => loan.destinationRoomId === room.id && inventoryItems.some((item) => item.id === loan.itemId && item.isActive))
            return <section className="dataset-room" key={room.id} aria-labelledby={`dataset-${room.id}`}>
              <div className="dataset-room-heading">
                <h3 id={`dataset-${room.id}`}>{room.name}</h3>
                {isManager && roomItems.length > 0 && !room.isArchived && <button className="button button-quiet" type="button" disabled={savingItemId !== null} onClick={() => { void saveRoomInventory(room.id, roomItems) }}>{savingItemId === `room:${room.id}` ? 'Menyimpan…' : 'Simpan semua perubahan'}</button>}
              </div>
              {roomItems.length === 0 ? <p className="dataset-empty">Belum ada barang di dataset ruangan ini.</p> : (
                <div className="table-wrap">
                  <table className={`dataset-table${isManager ? ' dataset-table-managed' : ''}`} aria-label={`Dataset ${room.name}`}>
                    <thead><tr><th scope="col">Nama barang</th><th scope="col">Qty awal</th><th scope="col">Qty terkini</th><th scope="col">Rusak</th><th scope="col">Dipinjam</th><th scope="col">Stok minimum</th>{isManager && <th scope="col">Kelola</th>}</tr></thead>
                    <tbody>{roomItems.map((item) => {
                      const quantityValue = quantityDrafts[item.id] ?? String(item.quantity ?? 0)
                      const parsedQuantity = Number(quantityValue)
                      const quantityChanged = parsedQuantity !== item.quantity
                      const quantityValid = quantityValue.trim() !== '' && Number.isInteger(parsedQuantity) && parsedQuantity >= item.activeDamagedQuantity + item.activeLoanedQuantity
                      const minimumValue = minimumDrafts[item.id] ?? String(item.minimumStock)
                      const parsedMinimum = Number(minimumValue)
                      const minimumChanged = parsedMinimum !== item.minimumStock
                      const minimumValid = minimumValue.trim() !== '' && Number.isInteger(parsedMinimum) && parsedMinimum >= 0
                      const rowValid = (!quantityChanged || quantityValid) && (!minimumChanged || minimumValid)
                      return <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>{isManager ? <input className="dataset-quantity-input" aria-label={`Qty awal ${item.name}`} type="number" min={item.activeDamagedQuantity} step="1" value={quantityValue} onChange={(event) => setQuantityDrafts((current) => ({ ...current, [item.id]: event.target.value }))} /> : item.quantity ?? 0}</td>
                        <td>{item.currentQuantity ?? 0}</td>
                        <td>{item.activeDamagedQuantity > 0 ? <span className="dataset-damaged-count">{item.activeDamagedQuantity}</span> : '0'}</td>
                        <td>{item.activeLoanedQuantity > 0 ? <span className="dataset-loaned-count">{item.activeLoanedQuantity}</span> : '0'}</td>
                        <td>{isManager ? <input className="dataset-quantity-input" aria-label={`Stok minimum ${item.name}`} type="number" min="0" step="1" value={minimumValue} onChange={(event) => setMinimumDrafts((current) => ({ ...current, [item.id]: event.target.value }))} /> : item.minimumStock}</td>
                        {isManager && <td><div className="dataset-item-actions">
                          <button className="table-action" type="button" disabled={!rowValid || savingItemId !== null} onClick={() => saveInventoryItem(item, parsedQuantity, parsedMinimum)}>{savingItemId === item.id ? 'Menyimpan…' : 'Simpan'}</button>
                          {canSubmitProcurement && item.minimumStock > 0 && item.currentQuantity !== null && item.currentQuantity <= item.minimumStock && !procurementRequests.some((request) => request.itemId === item.id && ['menunggu_kepsek', 'disetujui'].includes(request.status)) && <button className="table-action" type="button" onClick={async () => { const quantityText = await dialogs.prompt({ title: 'Ajukan pengadaan', message: `Masukkan jumlah pengadaan untuk ${item.name}.`, inputLabel: 'Jumlah barang', positiveInteger: true }); if (quantityText === null) return; const quantity = Number(quantityText); const reason = await dialogs.prompt({ title: 'Alasan pengadaan', message: 'Jelaskan alasan pengadaan barang.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Pengajuan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }); if (reason && Number.isInteger(quantity) && quantity > 0) await onSubmitProcurement(item, quantity, reason.trim()) }}>Ajukan pengadaan</button>}
                                                    <button className="table-action table-action-danger" type="button" disabled={savingItemId !== null} title={item.activeDamagedQuantity > 0 || item.activeLoanedQuantity > 0 ? 'Selesaikan kerusakan atau peminjaman aktif sebelum mengarsipkan barang.' : undefined} onClick={() => removeItem(item, room.name)}>Arsip barang</button>
                        </div></td>}
                      </tr>
                    })}{roomLoans.map((loan) => {
                      const item = inventoryItems.find((row) => row.id === loan.itemId)
                      if (!item) return null
                      return <tr key={`loan-${loan.id}`}>
                        <td>{item.name} <span className="dataset-temporary-label">(dipinjam sementara)</span></td>
                        <td>{loan.quantity}</td><td>{loan.quantity}</td><td>0</td><td>0</td><td>0</td>
                        {isManager && <td><span className="dataset-temporary-label">Barang pinjaman</span></td>}
                      </tr>
                    })}</tbody>
                  </table>
                </div>
              )}
            </section>
          })}
        </div>
        {isManager && <section className="dataset-archived-items" aria-labelledby="archived-items-heading">
          <div className="panel-heading"><div><h3 id="archived-items-heading">Barang diarsipkan</h3><p>Barang di sini tidak tersedia untuk laporan kerusakan atau peminjaman sampai dipulihkan.</p></div>
            <button className="button button-quiet" type="button" aria-expanded={showArchivedItems} onClick={() => setShowArchivedItems((visible) => !visible)}>{showArchivedItems ? 'Tutup daftar arsip' : `Lihat barang diarsipkan (${inventoryItems.filter((item) => !item.isActive).length})`}</button>
          </div>
          {showArchivedItems && (inventoryItems.filter((item) => !item.isActive && visibleRooms.some((room) => room.id === item.roomId)).length === 0
            ? <p className="dataset-empty">Tidak ada barang diarsipkan{selectedRoom === 'all' ? '.' : ' di ruangan ini.'}</p>
            : <div className="table-wrap"><table aria-label="Barang diarsipkan"><thead><tr><th scope="col">Nama barang</th><th scope="col">Ruangan</th><th scope="col">Qty awal</th><th scope="col">Tindakan</th></tr></thead><tbody>{inventoryItems.filter((item) => !item.isActive && visibleRooms.some((room) => room.id === item.roomId)).map((item) => <tr key={item.id}><td>{item.name}</td><td>{rooms.find((room) => room.id === item.roomId)?.name ?? 'Ruangan'}</td><td>{item.quantity ?? 0}</td><td><div className="dataset-item-actions"><button className="table-action" type="button" disabled={savingItemId !== null} onClick={async () => { if (savingItemId) return; setSavingItemId(item.id); try { await onRestoreItem(item.id) } finally { setSavingItemId(null) } }}>Pulihkan barang</button>{role === 'admin' && <button className="table-action table-action-danger" type="button" disabled={savingItemId !== null} onClick={() => { void deleteArchivedItem(item) }}>Hapus permanen</button>}</div></td></tr>)}</tbody></table></div>)}
        </section>}
      </section>
      <section className="panel review-section">
        <div className="panel-heading"><div><h3>Riwayat perubahan inventaris</h3><p>Setiap perubahan mencatat nilai sebelum dan sesudah, alasan, pelaku, peran, serta waktu.</p></div>
          <div className="dataset-item-actions">
            {!showArchivedStockHistory && canManageStockHistory && visibleSelectedStockHistoryIds.length > 0 && <button className="button button-primary" type="button" onClick={() => { void archiveSelectedStockHistory() }}>Arsipkan terpilih ({visibleSelectedStockHistoryIds.length})</button>}
            {showArchivedStockHistory && role === 'admin' && visibleSelectedArchivedStockHistoryIds.length > 0 && <button className="button button-danger" type="button" onClick={() => { void deleteSelectedArchivedStockHistory() }}>Hapus terpilih ({visibleSelectedArchivedStockHistoryIds.length})</button>}
            <button className="button button-quiet" type="button" aria-pressed={showArchivedStockHistory} onClick={() => { setShowArchivedStockHistory((value) => !value); setStockHistoryPage(1); setSelectedStockHistoryIds([]); setSelectedArchivedStockHistoryIds([]) }}>{showArchivedStockHistory ? 'Lihat riwayat aktif' : 'Lihat arsip'}</button>
            <ReportExportActions title={`Riwayat perubahan inventaris${showArchivedStockHistory ? ', arsip' : ''}`} filename={`riwayat-perubahan-inventaris-${showArchivedStockHistory ? 'arsip-' : ''}${today}.xlsx`} columns={stockHistoryColumns} rows={stockHistoryRows} />
          </div>
        </div>
        {stockHistoryError ? <p className="auth-message auth-error" role="alert">{stockHistoryError}</p> : visibleStockHistory.length === 0 ? <EmptyState icon={FileText} title={showArchivedStockHistory ? 'Belum ada riwayat yang diarsipkan' : 'Belum ada perubahan stok'} description={showArchivedStockHistory ? 'Riwayat yang diarsipkan akan muncul di sini.' : 'Penyimpanan Qty awal atau stok minimum akan tercatat di sini.'} /> : <div className="table-wrap"><table><thead><tr>{canManageStockHistory && !showArchivedStockHistory && <th scope="col"><label className="booking-select-control"><input type="checkbox" checked={allPagedStockHistorySelected} onChange={togglePagedStockHistorySelection} aria-label="Pilih semua riwayat pada halaman ini" /><span>Pilih</span></label></th>}{role === 'admin' && showArchivedStockHistory && <th scope="col"><label className="booking-select-control"><input type="checkbox" checked={allPagedArchivedStockHistorySelected} onChange={() => setSelectedArchivedStockHistoryIds((current) => allPagedArchivedStockHistorySelected ? current.filter((id) => !pagedStockHistory.some((entry) => entry.id === id)) : [...new Set([...current, ...pagedStockHistory.map((entry) => entry.id)])])} aria-label="Pilih semua riwayat arsip pada halaman ini" /><span>Pilih</span></label></th>}{stockHistoryColumns.map((column) => <th key={column} scope="col">{column}</th>)}{canManageStockHistory && <th scope="col">Kelola</th>}</tr></thead><tbody>{pagedStockHistory.map((entry) => <tr key={entry.id}>
          {canManageStockHistory && !showArchivedStockHistory && <td className="booking-select-cell"><label><input type="checkbox" checked={visibleSelectedStockHistoryIds.includes(entry.id)} onChange={() => setSelectedStockHistoryIds((current) => current.includes(entry.id) ? current.filter((id) => id !== entry.id) : [...current, entry.id])} aria-label={`Pilih riwayat ${entry.itemName}, ${new Date(entry.occurredAt).toLocaleString('id-ID')}`} /></label></td>}{role === 'admin' && showArchivedStockHistory && <td className="booking-select-cell"><label><input type="checkbox" checked={visibleSelectedArchivedStockHistoryIds.includes(entry.id)} onChange={() => setSelectedArchivedStockHistoryIds((current) => current.includes(entry.id) ? current.filter((id) => id !== entry.id) : [...current, entry.id])} aria-label={`Pilih riwayat arsip ${entry.itemName}, ${new Date(entry.occurredAt).toLocaleString('id-ID')}`} /></label></td>}
          <td>{new Date(entry.occurredAt).toLocaleString('id-ID')}</td><td>{entry.action === 'added' ? 'Barang ditambahkan' : entry.action === 'archived' ? 'Barang diarsipkan' : entry.action === 'restored' ? 'Barang dipulihkan' : entry.action === 'deleted' ? 'Barang dihapus permanen' : 'Perubahan stok'}</td><td>{entry.roomName ?? 'Tidak tercatat'}</td><td>{entry.itemName}</td><td>{entry.actorName}</td><td>{entry.actorRole === 'sarpras' ? 'Wakasek Sarpras' : entry.actorRole === 'kepsek' ? 'Kepala Sekolah' : 'Admin'}</td><td>{entry.reason}</td><td>{entry.quantityBefore}</td><td>{entry.quantityAfter}</td><td>{entry.minimumStockBefore}</td><td>{entry.minimumStockAfter}</td>{showArchivedStockHistory && <td>{entry.archiveReason ?? '—'}</td>}
          {canManageStockHistory && <td><div className="dataset-item-actions"><button className="table-action" type="button" onClick={() => { void onArchiveStockHistory(entry.id, !entry.isArchived) }}>{entry.isArchived ? 'Pulihkan' : 'Arsipkan'}</button>{role === 'admin' && entry.isArchived && <button className="table-action table-action-danger" type="button" onClick={() => { void onDeleteStockHistory(entry.id) }}>Hapus permanen</button>}</div></td>}
        </tr>)}</tbody></table></div>}
        {!stockHistoryError && visibleStockHistory.length > 0 && <KontrolPaginasi totalItems={visibleStockHistory.length} currentPage={activeStockHistoryPage} pageSize={stockHistoryPageSize} onPageChange={setStockHistoryPage} label="Halaman riwayat perubahan inventaris" />}
      </section>
      {role === 'admin' && <RiwayatPengadaan procurementRequests={procurementRequests} inventoryItems={inventoryItems} role={role} onArchive={onArchiveHistory} onArchiveBatch={onArchiveBatch} onDelete={onDeleteHistory} today={today} />}
      {role === 'sarpras' && <section className="panel review-section"><div className="panel-heading"><div><h3>Riwayat pengadaan saya</h3><p>Revisi dapat dipilih sebelum rekomendasi ditinjau dan maksimal 3 hari sejak diajukan.</p></div></div>
        {procurementRequests.filter((request) => request.requestedBy === userId).length === 0 ? <EmptyState icon={Building2} title="Belum ada riwayat pengadaan" description="Rekomendasi pengadaan yang kamu kirim akan tampil di sini." /> : <div className="table-wrap"><table><thead><tr><th>Barang</th><th>Jumlah usulan</th><th>Alasan</th><th>Status</th><th>Revisi</th></tr></thead><tbody>{procurementRequests.filter((request) => request.requestedBy === userId).map((request) => {
          const item = inventoryItems.find((entry) => entry.id === request.itemId)
          return <tr key={request.id}><td>{item?.name ?? request.itemNameSnapshot ?? 'Barang'}</td><td>{request.requestedQuantity}</td><td>{request.reason}</td><td>{request.status === 'menunggu_kepsek' ? 'Menunggu Kepala Sekolah' : request.status === 'disetujui' ? 'Disetujui' : request.status === 'ditolak' ? 'Ditolak' : 'Selesai'}</td><td><GuruRevisiLaporan createdAt={request.createdAt} declinedAt={request.revisionDeclinedAt} eligible={request.status === 'ditolak'} onRevise={() => onStartRevision(request)} onDecline={() => onDeclineRevision(request)} /></td></tr>
        })}</tbody></table></div>}
      </section>}
    </div>
  )
}


// Menampilkan keputusan pengadaan, jumlah penerimaan, selisih, arsip, dan opsi ekspor.
export function RiwayatPengadaan({ procurementRequests, inventoryItems, role, onArchive, onArchiveBatch, onDelete, today }: {
  procurementRequests: ProcurementRequest[]
  inventoryItems: InventoryItem[]
  role: InventoryRole
  onArchive: (kind: 'procurement', id: string, archive: boolean) => Promise<void>
  onArchiveBatch: (kind: 'procurement', ids: string[]) => Promise<boolean>
  onDelete: (kind: 'procurement', ids: string[]) => Promise<boolean>
  today: string
}) {
  const [showArchived, setShowArchived] = useState(false)
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([])
  // Membatasi tampilan riwayat menjadi sepuluh rekomendasi pada setiap halaman.
  const [historyPage, setHistoryPage] = useState(1)
  const history = procurementRequests.filter((request) => ['disetujui', 'selesai', 'ditolak'].includes(request.status) && Boolean(request.isArchived) === showArchived)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const historyPageSize = 10
  const historyPageCount = Math.max(1, Math.ceil(history.length / historyPageSize))
  const activeHistoryPage = Math.min(historyPage, historyPageCount)
  const pagedHistory = history.slice((activeHistoryPage - 1) * historyPageSize, activeHistoryPage * historyPageSize)
  const columns = ['Barang', 'Status', 'Jumlah diusulkan', 'Jumlah diterima', 'Selisih', 'Tanggal diajukan', 'Tanggal diperbarui', 'Alasan pengajuan', 'Alasan penolakan']
  const selectedVisibleIds = selectedRequestIds.filter((id) => history.some((request) => request.id === id))
  const archivableRequests = !showArchived && (role === 'sarpras' || role === 'admin')
    ? history.filter((request) => ['selesai', 'ditolak'].includes(request.status) && !request.isArchived)
    : []
  const selectedArchivableIds = selectedRequestIds.filter((id) => archivableRequests.some((request) => request.id === id))
  const archivableRequestsOnPage = pagedHistory.filter((request) => archivableRequests.some((eligible) => eligible.id === request.id))
  const allRequestsSelected = pagedHistory.length > 0 && pagedHistory.every((request) => selectedVisibleIds.includes(request.id))
  const allArchivableRequestsSelected = archivableRequestsOnPage.length > 0 && archivableRequestsOnPage.every((request) => selectedArchivableIds.includes(request.id))
  const rows = history.map((request) => {
    const difference = request.receivedQuantity === null ? '' : `${request.receivedQuantity - request.requestedQuantity > 0 ? '+' : ''}${request.receivedQuantity - request.requestedQuantity}`
    return [
      inventoryItems.find((item) => item.id === request.itemId)?.name ?? request.itemNameSnapshot ?? 'Barang',
      request.status === 'ditolak' ? 'Ditolak' : request.status === 'disetujui' ? 'Disetujui, menunggu barang diterima' : 'Selesai, barang diterima',
      String(request.requestedQuantity), request.receivedQuantity === null ? 'Belum diterima' : String(request.receivedQuantity), difference,
      new Date(request.createdAt).toLocaleDateString('id-ID'), new Date(request.updatedAt).toLocaleDateString('id-ID'),
      request.reason, request.decisionNote ?? '',
    ]
  })
  // Pilih atau lepaskan seluruh arsip pada halaman yang sedang ditampilkan.
  function toggleAllRequests() {
    setSelectedRequestIds((current) => allRequestsSelected
      ? current.filter((id) => !pagedHistory.some((request) => request.id === id))
      : [...new Set([...current, ...pagedHistory.map((request) => request.id)])])
  }

  // Pilih atau lepaskan semua rekomendasi yang memenuhi status arsip.
  function toggleAllArchivableRequests() {
    setSelectedRequestIds((current) => allArchivableRequestsSelected
      ? current.filter((id) => !archivableRequestsOnPage.some((request) => request.id === id))
      : [...new Set([...current, ...archivableRequestsOnPage.map((request) => request.id)])])
  }

  // Mengirim seluruh rekomendasi terpilih ke batch arsip dengan satu alasan.
  async function archiveSelectedRequests() {
    if (selectedArchivableIds.length && await onArchiveBatch('procurement', selectedArchivableIds)) {
      setSelectedRequestIds((current) => current.filter((id) => !selectedArchivableIds.includes(id)))
    }
  }

  async function deleteSelectedRequests() {
    if (selectedVisibleIds.length && await onDelete('procurement', selectedVisibleIds)) setSelectedRequestIds([])
  }

  // Riwayat hanya memuat permintaan yang sudah diputuskan, dipilah menjadi aktif atau arsip.
  return <section className="panel review-section">
    <div className="panel-heading"><div><h3>{showArchived ? 'Arsip rekomendasi pengadaan' : 'Riwayat rekomendasi pengadaan'}</h3><p>Termasuk rekomendasi ditolak, disetujui, dan barang diterima. Jumlah penerimaan dibandingkan dengan usulan.</p></div><div className="booking-history-actions">{role !== 'guru' && <button type="button" className="button button-quiet" onClick={() => { setShowArchived((value) => !value); setSelectedRequestIds([]); setHistoryPage(1) }}>{showArchived ? 'Lihat riwayat aktif' : 'Lihat arsip'}</button>}{!showArchived && archivableRequests.length > 0 && <><label className="booking-select-control"><input type="checkbox" checked={allArchivableRequestsSelected} onChange={toggleAllArchivableRequests} aria-label="Pilih semua rekomendasi yang dapat diarsipkan pada halaman ini" /><span>Pilih halaman</span></label><button type="button" className="button button-quiet" onClick={() => { void archiveSelectedRequests() }} disabled={!selectedArchivableIds.length}>Arsipkan terpilih{selectedArchivableIds.length ? ` (${selectedArchivableIds.length})` : ''}</button></>}<ReportExportActions title="Riwayat rekomendasi pengadaan" filename={`riwayat-rekomendasi-pengadaan-${today}.xlsx`} columns={columns} rows={rows} /></div></div>
    {role === 'admin' && showArchived && history.length > 0 && <div className="ticket-bulk-actions"><label className="booking-select-control"><input type="checkbox" checked={allRequestsSelected} onChange={toggleAllRequests} aria-label="Pilih semua arsip rekomendasi pada halaman ini" /><span>Pilih halaman</span></label><button className="button button-danger" type="button" onClick={() => { void deleteSelectedRequests() }} disabled={selectedVisibleIds.length === 0}><Trash2 size={15} />Hapus terpilih{selectedVisibleIds.length ? ` (${selectedVisibleIds.length})` : ''}</button></div>}
    {history.length === 0 ? <EmptyState icon={Building2} title="Belum ada riwayat rekomendasi" description="Rekomendasi yang sudah diputuskan akan tampil di sini." /> : <div className="review-list">{pagedHistory.map((request) => {
      const item = inventoryItems.find((entry) => entry.id === request.itemId)
      const itemName = item?.name ?? request.itemNameSnapshot ?? 'Barang'
      const difference = request.receivedQuantity === null ? null : request.receivedQuantity - request.requestedQuantity
      const label = request.status === 'ditolak' ? 'Ditolak' : request.status === 'disetujui' ? 'Disetujui, menunggu penerimaan' : 'Barang diterima'
      const statusTone = request.status === 'ditolak' ? 'status-danger' : request.status === 'selesai' ? 'status-green' : 'status-gold'
      return <article className="review-item" key={request.id}><div className="review-item-copy">
        <div className="ticket-number-line">{(role === 'sarpras' || role === 'admin') && !showArchived && archivableRequestsOnPage.some((eligible) => eligible.id === request.id) && <label className="booking-select-control"><input type="checkbox" checked={selectedArchivableIds.includes(request.id)} onChange={() => setSelectedRequestIds((current) => current.includes(request.id) ? current.filter((id) => id !== request.id) : [...current, request.id])} aria-label={`Pilih rekomendasi pengadaan ${itemName} untuk diarsipkan`} /></label>}{role === 'admin' && showArchived && <label className="booking-select-control"><input type="checkbox" checked={selectedVisibleIds.includes(request.id)} onChange={() => setSelectedRequestIds((current) => current.includes(request.id) ? current.filter((id) => id !== request.id) : [...current, request.id])} aria-label={`Pilih arsip pengadaan ${item?.name ?? request.itemNameSnapshot ?? 'barang'}`} /></label>}<h4>{itemName}</h4><span className={`status ${statusTone}`}>{request.isArchived ? 'Diarsipkan' : label}</span></div>
        <p>Diusulkan {request.requestedQuantity} unit · diterima {request.receivedQuantity ?? 'belum diterima'} unit</p>
        {difference !== null && <p>{difference === 0 ? 'Jumlah diterima sesuai usulan.' : `Selisih penerimaan: ${difference > 0 ? 'lebih' : 'kurang'} ${Math.abs(difference)} unit dari usulan.`}</p>}
        <p>Diajukan {new Date(request.createdAt).toLocaleDateString('id-ID')} · diperbarui {new Date(request.updatedAt).toLocaleDateString('id-ID')}</p>
        <p>Alasan pengajuan: {request.reason}</p>
        {request.status === 'ditolak' && <p className="rejection-note">Alasan penolakan: {request.decisionNote || 'Tidak dicantumkan.'}</p>}
        {request.archiveReason && <p>Alasan arsip: {request.archiveReason}</p>}
      </div><div className="review-item-actions">{(role === 'sarpras' || role === 'admin') && (request.isArchived || ['selesai', 'ditolak'].includes(request.status)) && <button className="button button-quiet" type="button" onClick={() => { void onArchive('procurement', request.id, !request.isArchived) }}>{request.isArchived ? 'Pulihkan arsip' : 'Arsipkan'}</button>}{role === 'admin' && showArchived && <button className="button button-danger" type="button" onClick={() => { void onDelete('procurement', [request.id]) }}><Trash2 size={15} />Hapus permanen</button>}</div></article>
    })}</div>}
    {history.length > 0 && <KontrolPaginasi totalItems={history.length} currentPage={activeHistoryPage} pageSize={historyPageSize} onPageChange={setHistoryPage} label="Halaman riwayat rekomendasi pengadaan" />}
  </section>
}

