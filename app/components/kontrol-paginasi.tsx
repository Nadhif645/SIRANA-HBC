// Menyediakan navigasi halaman untuk daftar yang dibatasi jumlah barisnya.
export function KontrolPaginasi({
  totalItems,
  currentPage,
  pageSize,
  onPageChange,
  label,
}: {
  totalItems: number
  currentPage: number
  pageSize: number
  onPageChange: (page: number) => void
  label: string
}) {
  const totalPages = Math.ceil(totalItems / pageSize)
  if (totalPages <= 1) return null

  const firstItem = (currentPage - 1) * pageSize + 1
  const lastItem = Math.min(currentPage * pageSize, totalItems)

  return <nav className="pagination-controls" aria-label={label}>
    <span aria-live="polite">Menampilkan {firstItem}–{lastItem} dari {totalItems}</span>
    <div>
      <button className="button button-quiet" type="button" disabled={currentPage <= 1} onClick={() => onPageChange(currentPage - 1)}>
        Sebelumnya
      </button>
      <span>Halaman {currentPage} dari {totalPages}</span>
      <button className="button button-quiet" type="button" disabled={currentPage >= totalPages} onClick={() => onPageChange(currentPage + 1)}>
        Berikutnya
      </button>
    </div>
  </nav>
}
