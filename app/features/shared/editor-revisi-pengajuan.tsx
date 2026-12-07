// Menyunting data pengajuan yang ditolak sebelum dikirim ulang untuk ditinjau.
import { useEffect, useState, type FormEvent } from 'react'
import Image from 'next/image'
import { FileText, X } from 'lucide-react'
import type { InventoryItem, Room } from '@/app/types/tipe-data-inventaris-dan-alur'
import type { RevisionFiles, RevisionTarget, RevisionValues } from '@/app/types/data-revisi-pengajuan'

export function EditorRevisiPengajuan({ target, rooms, items, onClose, onSave, today }: {
  target: RevisionTarget
  rooms: Room[]
  items: InventoryItem[]
  onClose: () => void
  onSave: (values: RevisionValues, files: RevisionFiles) => Promise<boolean>
  today: string
}) {
  // Isi awal mengikuti jenis pengajuan agar satu editor dapat menangani empat alur revisi.
  const initialValues: RevisionValues = target.kind === 'ticket'
    ? { title: target.record.title, category: target.record.category, damaged_quantity: String(target.record.damagedQuantity ?? 1), description: target.record.description }
    : target.kind === 'booking'
      ? { booking_date: target.record.date, start_time: target.record.start, end_time: target.record.end, requested_capacity: String(target.record.requestedCapacity), purpose: target.record.purpose }
      : target.kind === 'loan'
        ? { item_id: target.record.itemId, source_room_id: target.record.sourceRoomId, destination_room_id: target.record.destinationRoomId, quantity: String(target.record.quantity), expected_return_date: target.record.expectedReturnDate, reason: target.record.reason }
        : { item_id: target.record.itemId, requested_quantity: String(target.record.requestedQuantity), reason: target.record.reason }
  const [values, setValues] = useState(initialValues)
  const [bookingLetter, setBookingLetter] = useState<File | null>(null)
  const [photos, setPhotos] = useState<File[]>([])
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [reasonError, setReasonError] = useState('')
  const update = (name: string, value: string) => {
    setValues((current) => ({ ...current, [name]: value }))
    if (name === 'reason' && value.trim().length >= 5) setReasonError('')
  }
  // URL pratinjau dibuat ulang saat pilihan foto berubah dan selalu dibersihkan saat komponen selesai.
  useEffect(() => {
    const previews = photos.map((file) => URL.createObjectURL(file))
    setPhotoPreviews(previews)
    return () => previews.forEach((url) => URL.revokeObjectURL(url))
  }, [photos])
  const roomsOpen = rooms.filter((room) => !room.isArchived)
  const selectedSourceItems = items.filter((item) => item.roomId === values.source_room_id && item.isActive
    && ((item.currentQuantity ?? 0) > 0 || (target.kind === 'loan' && item.id === target.record.itemId)))
  const eligibleProcurementItems = items.filter((item) => item.isActive
    && ((item.minimumStock > 0 && item.currentQuantity !== null && item.currentQuantity <= item.minimumStock)
      || (target.kind === 'procurement' && item.id === target.record.itemId)))
  const title = target.kind === 'ticket' ? 'Revisi laporan kerusakan' : target.kind === 'booking' ? 'Revisi booking ruangan' : target.kind === 'loan' ? 'Revisi peminjaman barang' : 'Revisi pengadaan barang'

  function validateReason(event: FormEvent<HTMLFormElement>) {
    const field = event.target
    if (!(field instanceof HTMLTextAreaElement) || field.name !== 'reason') return
    event.preventDefault()
    setReasonError(field.validity.valueMissing
      ? 'Alasan wajib diisi.'
      : 'Alasan harus diisi minimal 5 karakter.')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if ((target.kind === 'loan' || target.kind === 'procurement') && values.reason.trim().length < 5) {
      setReasonError('Alasan harus diisi minimal 5 karakter.')
      return
    }
    setSubmitting(true)
    try {
      if (await onSave(values, { bookingLetter, photos })) return
    } finally {
      setSubmitting(false)
    }
  }

  // Menampilkan field berbeda untuk revisi laporan, booking, peminjaman, atau pengadaan.
  return <div className="document-overlay report-overlay" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget && !submitting) onClose()
  }}>
    <section className="recommendation-dialog" role="dialog" aria-modal="true" aria-labelledby="revision-title">
      <header><div><FileText size={18} /><strong id="revision-title">{title}</strong></div><button className="icon-button" type="button" onClick={onClose} disabled={submitting} aria-label="Tutup formulir revisi"><X size={18} /></button></header>
      <form onSubmit={submit} onInvalidCapture={validateReason}>
        <p className="form-note">Data pengajuan sebelumnya sudah diisi. Hanya pengajuan yang ditolak yang dapat direvisi dalam 3 hari sejak diajukan.</p>
        {target.kind === 'ticket' && <div className="form-grid">
          <p className="field field-full"><span>Ruangan dan barang tidak dapat diubah</span><strong>{target.record.roomName ?? target.record.location} · {target.record.equipment}</strong></p>
          <label className="field"><span>Judul laporan <b>*</b></span><input value={values.title} onChange={(event) => update('title', event.target.value)} required maxLength={120} /></label>
          <label className="field"><span>Kategori <b>*</b></span><input value={values.category} onChange={(event) => update('category', event.target.value)} required maxLength={80} /></label>
          <label className="field"><span>Jumlah rusak <b>*</b></span><input type="number" min="1" step="1" value={values.damaged_quantity} onChange={(event) => update('damaged_quantity', event.target.value)} required /></label>

          <label className="field field-full"><span>Deskripsi kerusakan <b>*</b></span><textarea rows={5} value={values.description} onChange={(event) => update('description', event.target.value)} required /></label>
          <label className="field field-full"><span>Foto bukti</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple aria-label="Pilih foto bukti revisi" onChange={(event) => setPhotos(Array.from(event.target.files ?? []))} /><small>{photos.length > 0 ? `${photos.length} foto baru akan menggantikan foto lama.` : `${target.record.photos.length} foto lama tetap digunakan. Pilih foto baru untuk menggantinya.`}</small></label>
          {photos.length > 0 && <div className="photo-selection-grid revision-photo-selection" aria-label="Pratinjau foto revisi">{photos.map((file, index) => <figure className="photo-selection-item" key={`${file.name}-${index}`}>
            {photoPreviews[index] && <Image src={photoPreviews[index]} alt={`Pratinjau ${file.name}`} width={240} height={160} unoptimized />}
            <figcaption><span>{file.name}</span><button type="button" className="table-action table-action-danger" onClick={() => setPhotos((current) => current.filter((_, photoIndex) => photoIndex !== index))} aria-label={`Hapus foto ${file.name}`}>Hapus</button></figcaption>
          </figure>)}</div>}
        </div>}
        {target.kind === 'booking' && <div className="form-grid">
          <p className="field field-full"><span>Ruangan tidak dapat diubah</span><strong>{rooms.find((room) => room.id === target.record.roomId)?.name ?? target.record.roomNameSnapshot ?? 'Ruangan sudah dihapus'}</strong></p>
          <label className="field"><span>Tanggal penggunaan <b>*</b></span><input type="date" name="booking_date" min={today} value={values.booking_date} onChange={(event) => update('booking_date', event.target.value)} required /></label>
          <label className="field"><span>Kapasitas <b>*</b></span><input type="number" min="1" max={rooms.find((room) => room.id === target.record.roomId)?.capacity ?? 1} value={values.requested_capacity} onChange={(event) => update('requested_capacity', event.target.value)} required /></label>
          <label className="field"><span>Mulai <b>*</b></span><input type="time" value={values.start_time} onChange={(event) => update('start_time', event.target.value)} required /></label>
          <label className="field"><span>Selesai <b>*</b></span><input type="time" value={values.end_time} onChange={(event) => update('end_time', event.target.value)} required /></label>
          <label className="field field-full"><span>Keperluan <b>*</b></span><textarea rows={4} value={values.purpose} onChange={(event) => update('purpose', event.target.value)} required /></label>
          <label className="field field-full"><span>Surat PDF</span><input type="file" accept="application/pdf,.pdf" onChange={(event) => setBookingLetter(event.target.files?.[0] ?? null)} /><small>{bookingLetter?.name ?? `Surat lama tetap digunakan (${target.record.letterName ?? 'PDF'}). Pilih PDF baru jika ingin menggantinya.`}</small></label>
        </div>}
        {target.kind === 'loan' && <div className="form-grid">
          <label className="field"><span>Ruangan asal <b>*</b></span><select value={values.source_room_id} onChange={(event) => update('source_room_id', event.target.value)} required>{roomsOpen.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
          <label className="field"><span>Barang <b>*</b></span><select value={values.item_id} onChange={(event) => update('item_id', event.target.value)} required>{selectedSourceItems.map((item) => <option key={item.id} value={item.id}>{item.name} · tersedia {item.currentQuantity}</option>)}</select></label>
          <label className="field"><span>Ruangan tujuan <b>*</b></span><select value={values.destination_room_id} onChange={(event) => update('destination_room_id', event.target.value)} required>{roomsOpen.filter((room) => room.id !== values.source_room_id).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
          <label className="field"><span>Jumlah dipinjam <b>*</b></span><input type="number" min="1" max={selectedSourceItems.find((item) => item.id === values.item_id)?.currentQuantity ?? 1} step="1" value={values.quantity} onChange={(event) => update('quantity', event.target.value)} required /></label>
          <label className="field"><span>Rencana pengembalian <b>*</b></span><input type="date" min={today} value={values.expected_return_date} onChange={(event) => update('expected_return_date', event.target.value)} required /></label>
          <label className="field field-full"><span>Alasan peminjaman <b>*</b></span><textarea name="reason" minLength={5} maxLength={500} value={values.reason} onChange={(event) => update('reason', event.target.value)} required aria-invalid={Boolean(reasonError)} aria-describedby={reasonError ? 'revision-reason-error' : undefined} />{reasonError && <p id="revision-reason-error" className="app-dialog-error" role="alert">{reasonError}</p>}</label>
        </div>}
        {target.kind === 'procurement' && <div className="form-grid">
          <label className="field"><span>Barang <b>*</b></span><select value={values.item_id} onChange={(event) => update('item_id', event.target.value)} required>{eligibleProcurementItems.map((item) => <option key={item.id} value={item.id}>{item.name} · tersedia {item.currentQuantity} dari minimum {item.minimumStock}</option>)}</select></label>
          <label className="field"><span>Jumlah yang diusulkan <b>*</b></span><input type="number" min="1" step="1" value={values.requested_quantity} onChange={(event) => update('requested_quantity', event.target.value)} required /></label>
          <label className="field field-full"><span>Alasan pengadaan <b>*</b></span><textarea name="reason" minLength={5} value={values.reason} onChange={(event) => update('reason', event.target.value)} required aria-invalid={Boolean(reasonError)} aria-describedby={reasonError ? 'revision-reason-error' : undefined} />{reasonError && <p id="revision-reason-error" className="app-dialog-error" role="alert">{reasonError}</p>}</label>
        </div>}
        <div className="form-footer"><span>Pengajuan akan tetap menunggu peninjauan setelah revisi disimpan.</span><div><button className="button button-quiet" type="button" onClick={onClose} disabled={submitting}>Batal</button><button className="button button-primary" type="submit" disabled={submitting}>{submitting ? 'Menyimpan revisi…' : 'Simpan revisi'}</button></div></div>
      </form>
    </section>
  </div>
}