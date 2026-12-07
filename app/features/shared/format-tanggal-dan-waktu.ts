// Memusatkan format tanggal, waktu lokal, dan waktu tanggal untuk tampilan SIRANA-HBC.
// Geser waktu dengan offset lokal sebelum mengambil YYYY-MM-DD agar tanggal tidak bergeser ke UTC.
export function todayLocal() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

// Gunakan tengah hari lokal saat mem-parsing tanggal kalender untuk menghindari perubahan hari akibat zona waktu.
export function formatDate(value: string) {
  if (!value) return 'Pilih tanggal'
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

export function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

export function formatTime(value: string) {
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' })
    .format(new Date(`2000-01-01T${value}:00`))
}

export function formatLocalDateTime(value: string) {
  const [date, time] = value.split('T')
  return `${formatDate(date)} pukul ${formatTime(time.slice(0, 5))}`
}

export function toLocalDateTime(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}
