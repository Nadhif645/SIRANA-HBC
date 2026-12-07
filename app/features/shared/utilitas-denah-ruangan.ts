// Menentukan lantai, posisi, dan label lokasi untuk denah ruangan.
// Gunakan metadata tersimpan terlebih dahulu; bila kosong, perkirakan lantai dari lokasi/nama ruangan.
export function roomFloorplanFloor(roomName: string, location = '', storedFloor?: 1 | 2 | 3 | null): 1 | 2 | 3 | null {
  if (storedFloor) return storedFloor
  const floor = location.match(/(?:lantai|lt\.?)\s*([123])\b/i)?.[1]
  if (floor) return Number(floor) as 1 | 2 | 3
  const name = roomName.toLowerCase()
  if (/aula|sport hall|perpustakaan/.test(name)) return 1
  if (/bahasa|komputer|\bipa\b/.test(name)) return 3
  return null
}

// Tentukan posisi visual dari metadata atau pola nama ruangan yang telah ditetapkan.
export function roomFloorplanPosition(roomName: string, storedPosition?: 1 | 2 | 3 | null): 1 | 2 | 3 | null {
  if (storedPosition) return storedPosition
  const name = roomName.toLowerCase()
  if (/aula|bahasa/.test(name)) return 1
  if (/sport hall|komputer/.test(name)) return 2
  if (/perpustakaan|\bipa\b/.test(name)) return 3
  return null
}

// Ganti label lantai lama agar lokasi menampilkan lantai yang sedang dipilih.
export function roomLocationForFloor(location: string, floor: 1 | 2 | 3): string {
  const building = location.replace(/(?:[,;]\s*|\s+)?(?:lantai|lt\.?)\s*[123]\b/ig, '').replace(/[,;]\s*$/, '').trim()
  return [building, `Lantai ${floor}`].filter(Boolean).join(', ')
}
