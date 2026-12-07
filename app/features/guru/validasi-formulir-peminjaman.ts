// Menetapkan pesan validasi Bahasa Indonesia pada formulir peminjaman.
// Ubah pesan validasi bawaan browser menjadi instruksi Indonesia sesuai jenis kolom.
export function setIndonesianValidationMessage(event: { target: EventTarget }) {
  const field = event.target
  if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return
  const validity = field.validity
  let message = ''

  if (validity.valueMissing) {
    message = field instanceof HTMLSelectElement ? 'Pilih salah satu pilihan.' : 'Kolom ini wajib diisi.'
  } else if (validity.rangeOverflow && field.name === 'quantity') {
    const maximum = field instanceof HTMLInputElement ? field.max : ''
    message = `Jumlah yang dipinjam tidak boleh melebihi stok tersedia (${maximum}).`
  } else if (validity.rangeUnderflow && field.name === 'quantity') {
    message = 'Jumlah yang dipinjam minimal 1 unit.'
  } else if (validity.rangeUnderflow && field.type === 'date') {
    message = 'Tanggal pengembalian tidak boleh sebelum hari ini.'
  } else if (validity.tooShort && field.name === 'reason') {
    const minimum = field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement ? field.minLength : 5
    message = `Alasan peminjaman harus diisi minimal ${minimum} karakter.`
  } else if (validity.stepMismatch) {
    message = 'Masukkan jumlah dalam bilangan bulat.'
  }
  if (!message) message = 'Periksa kembali isian ini.'

  field.setCustomValidity(message)
}

// Hapus pesan lama ketika pengguna mengubah nilai agar validasi berikutnya menghitung ulang.
export function clearIndonesianValidationMessage(event: { target: EventTarget }) {
  const field = event.target
  if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
    field.setCustomValidity('')
  }
}
