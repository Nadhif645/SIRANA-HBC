// Menangani isian laporan kerusakan Guru; pengiriman data ditangani oleh halaman induk.
'use client'

import { useState, type ChangeEvent, type FormEvent } from 'react'
import Image from 'next/image'
import { CircleHelp, FilePlus2, ImagePlus } from 'lucide-react'
import { PageIntro } from '@/app/components/page-intro'
import type { InventoryItem, PhotoSelection, Room } from '@/app/types/tipe-data-inventaris-dan-alur'

interface GuruLaporanKerusakanProps {
  rooms: Room[]
  inventoryItems: InventoryItem[]
  photo: PhotoSelection[]
  onPhotoChange: (event: ChangeEvent<HTMLInputElement>) => void
  onRemovePhoto: (index: number) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  submitting: boolean
}

export function GuruLaporanKerusakan({
  rooms,
  inventoryItems,
  photo,
  onPhotoChange,
  onRemovePhoto,
  onSubmit,
  submitting,
}: GuruLaporanKerusakanProps) {
  // Form hanya menawarkan ruangan aktif yang berstatus tersedia agar laporan terkait lokasi yang masih dapat digunakan.
  const availableRooms = rooms.filter((room) => !room.isArchived && room.status === 'tersedia')
  const [selectedRoomId, setSelectedRoomId] = useState(availableRooms[0]?.id ?? '')
  const [selectedInventoryItemId, setSelectedInventoryItemId] = useState('')
  const [damagedQuantity, setDamagedQuantity] = useState('1')
  const activeRoomId = availableRooms.some((room) => room.id === selectedRoomId) ? selectedRoomId : availableRooms[0]?.id ?? ''
  const roomItems = inventoryItems.filter((item) => item.roomId === activeRoomId && item.isActive)
  const selectedItem = roomItems.find((item) => item.id === selectedInventoryItemId)
  // Pilihan barang lain tidak memiliki item inventaris untuk membatasi jumlah rusaknya.
  const isOther = selectedInventoryItemId === 'other'
  // Barang di luar dataset tetap dapat dilaporkan, tetapi tidak memiliki batas stok inventaris.
  const availableQuantity = selectedItem?.currentQuantity ?? 0

  // Form mengumpulkan lokasi, item, jumlah, uraian, dan foto sebelum submit ditangani halaman induk.
  return (
    <div className="page-stack narrow-page">
      <PageIntro title="Buat laporan kerusakan" description="Pilih ruangan dan barang yang rusak agar jumlahnya tercatat di dataset." />
      <form className="panel form-panel" onSubmit={onSubmit}>
        <div className="form-grid">
          {/* Pemilihan ruangan menentukan daftar barang yang dapat dipilih berikutnya. */}
          <label className="field field-full">
            <span>Ruangan <b>*</b></span>
            <select name="roomId" value={activeRoomId} onChange={(event) => {
              setSelectedRoomId(event.target.value)
              setSelectedInventoryItemId('')
              setDamagedQuantity('1')
            }} required>
              <option value="" disabled>{availableRooms.length > 0 ? 'Pilih ruangan' : 'Belum ada ruangan tersedia'}</option>
              {availableRooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}
            </select>
          </label>
          <label className="field field-full">
            <span>Barang atau fasilitas rusak <b>*</b></span>
            <select name="inventoryItemId" value={selectedInventoryItemId} onChange={(event) => {
              setSelectedInventoryItemId(event.target.value)
              setDamagedQuantity('1')
            }} required>
              <option value="" disabled>Pilih barang dari dataset</option>
              {roomItems.map((item) => {
                const available = item.currentQuantity ?? 0
                return <option value={item.id} key={item.id} disabled={available === 0}>
                  {item.name} · tersedia {available}
                </option>
              })}
              <option value="other">Lainnya</option>
            </select>
          </label>
          {/* Nama bebas hanya diminta ketika barang tidak ditemukan pada dataset ruangan. */}
          {isOther && <label className="field field-full">
            <span>Nama barang lainnya <b>*</b></span>
            <input name="otherEquipment" placeholder="Contoh: genteng bocor" required />
          </label>}
          <label className="field field-full">
            <span>Jumlah rusak <b>*</b></span>
            <input name="damagedQuantity" type="number" min="1" step="1" max={selectedItem ? availableQuantity : undefined}
              value={damagedQuantity} onChange={(event) => setDamagedQuantity(event.target.value)} required />
            <small>{selectedItem ? `Stok tersedia untuk dilaporkan: ${availableQuantity} unit.` : isOther ? 'Barang ini dicatat pada laporan, tanpa mengubah stok dataset.' : 'Pilih barang terlebih dahulu.'}</small>
          </label>
          <label className="field field-full">
            <span>Judul laporan <b>*</b></span>
            <input name="title" placeholder="Ringkas masalah yang ditemukan" required />
          </label>
          <label className="field field-full">
            <span>Deskripsi kerusakan <b>*</b></span>
            <textarea name="description" rows={5} placeholder="Jelaskan kondisi dan kapan masalah mulai terlihat." required />
          </label>
          {/* Foto dipilih oleh komponen induk agar dapat divalidasi dan dipakai kembali saat submit. */}
          <label className="field field-full">
            <span>Foto dokumentasi <b>*</b><small>Wajib minimal 1 foto, maksimal 3 MB per foto</small></span>
            <span className="upload-control">
              <ImagePlus size={18} />
              <span>{photo.length > 0 ? `${photo.length} foto dipilih` : 'Pilih foto kerusakan'}</span>
              <input type="file" accept="image/*" multiple onChange={onPhotoChange} />
            </span>
          </label>
          {photo.length > 0 && <div className="photo-selection-grid">{photo.map((item, index) => <figure className="photo-selection-item" key={`${item.name}-${index}`}>
            <Image src={item.data} alt={`Pratinjau ${item.name}`} width={240} height={160} unoptimized />
            <figcaption><span>{item.name}</span><button type="button" className="table-action table-action-danger" onClick={() => onRemovePhoto(index)} aria-label={`Hapus foto ${item.name}`}>Hapus</button></figcaption>
          </figure>)}</div>}
        </div>
        <div className="form-note"><CircleHelp size={16} />Laporan akan diteruskan kepada Wakasek Sarpras untuk diverifikasi.</div>
        <div className="form-footer"><span>{availableRooms.length > 0 ? 'Kolom bertanda * wajib diisi.' : 'Laporan belum dapat dibuat karena belum ada ruangan yang dikonfirmasi tersedia.'}</span><button className="button button-primary" type="submit" disabled={availableRooms.length === 0 || submitting}><FilePlus2 size={16} />{submitting ? 'Mengirim…' : 'Kirim laporan'}</button></div>
      </form>
    </div>
  )
}
