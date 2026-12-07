// Membuat ID unik menggunakan Web Crypto dengan fallback untuk lingkungan tanpa API tersebut.
// Utamakan UUID kriptografis; fallback hanya untuk runtime yang tidak menyediakan randomUUID.
export function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}
