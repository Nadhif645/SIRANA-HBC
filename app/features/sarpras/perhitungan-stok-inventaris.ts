// Menghitung stok tersedia setelah dikurangi barang rusak dan sedang dipinjam.
// Stok tersedia tidak boleh negatif; nilai null menandakan jumlah awal tidak tercatat.
export function currentInventoryQuantity(quantity: number | null, damaged: number, loaned: number) {
  return quantity === null ? null : Math.max(0, quantity - damaged - loaned)
}
