// Menyatukan judul, deskripsi, dan aksi utama pada bagian atas halaman.
import type { ReactNode } from 'react'

interface PageIntroProps {
  title: string
  description: string
  action?: ReactNode
}

export function PageIntro({ title, description, action }: PageIntroProps) {
  // Aksi bersifat opsional agar halaman dapat memakai judul yang sama tanpa tombol tambahan.
  return (
    <section className="page-intro">
      <div>
        <p className="eyebrow">SIRANA HBC</p>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
      {action}
    </section>
  )
}
