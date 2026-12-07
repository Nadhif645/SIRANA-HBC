// Menampilkan pendaftaran dan mengatur peran, persetujuan, status aktif, serta penghapusan akun.
import { Check, ShieldCheck, Trash2, Users, X } from 'lucide-react'
import { EmptyState } from '@/app/components/empty-state'
import { PageIntro } from '@/app/components/page-intro'

type AdminRole = 'guru' | 'sarpras' | 'kepsek' | 'admin'
interface AdminAccount { id: string; fullName: string; email: string; role: AdminRole; approvalStatus: 'pending' | 'approved' | 'rejected'; isActive: boolean }

export function AdminKelolaAkun({
  accounts,
  currentUserId,
  onChangeRole,
  onApprove,
  onReject,
  onToggle,
  onDelete,
  roleOptions,
  getRoleLabel,
}: {
  accounts: AdminAccount[]
  currentUserId: string
  roleOptions: { id: AdminRole; label: string }[]
  getRoleLabel: (role: AdminRole) => string
  onChangeRole: (id: string, role: AdminRole) => void
  onApprove: (id: string) => void
  onReject: (id: string) => void
  onToggle: (id: string) => void
  onDelete: (id: string) => void
}) {
  // Menyelaraskan status persetujuan dan status aktif ke label yang ditampilkan pada daftar.
  function approvalLabel(account: AdminAccount) {
    if (account.approvalStatus === 'pending') return 'Menunggu persetujuan'
    if (account.approvalStatus === 'rejected') return 'Ditolak'
    return account.isActive ? 'Aktif' : 'Dinonaktifkan'
  }

  // Daftar menampilkan status kosong atau satu baris tindakan untuk setiap profil.
  return (
    <div className="page-stack">
      <PageIntro title="Kelola akun" description="Tinjau pendaftaran, tetapkan peran, dan aktifkan atau nonaktifkan profil Supabase." />
      <div className="form-note"><ShieldCheck size={16} />Menolak pendaftaran akan menghapus akun secara permanen. Akun dengan riwayat booking atau laporan tidak dapat dihapus.</div>
      <section className="panel review-section account-list-panel">
        <div className="panel-heading"><div><h3>Profil terdaftar</h3><p>{accounts.length} profil di Supabase</p></div></div>
        {accounts.length === 0 ? <EmptyState icon={Users} title="Belum ada profil" description="Profil akan muncul setelah pengguna mendaftar melalui halaman masuk." /> : (
          <div className="account-list">
            {accounts.map((account) => <article className="account-row" key={account.id}>
              <div className="account-details">
                <h4>{account.fullName}</h4>
                <p>{account.email}</p>
                <div><span className="role-chip">{getRoleLabel(account.role)}</span><span className={account.approvalStatus === 'approved' && account.isActive ? 'status status-green' : account.approvalStatus === 'rejected' ? 'status status-muted' : 'status status-gold'}>{approvalLabel(account)}</span></div>
              </div>
              <div className="account-actions">
                <label className="account-role-field"><span>Peran</span><select aria-label={`Peran ${account.fullName}`} value={account.role} onChange={(event) => onChangeRole(account.id, event.target.value as AdminRole)}>{roleOptions.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
                {/* Tombol persetujuan, penolakan, aktivasi, dan penghapusan bergantung pada status serta peran akun. */}
                {account.approvalStatus !== 'approved' && <button className="button button-primary" onClick={() => onApprove(account.id)}><Check size={15} />Setujui</button>}
                {account.approvalStatus === 'pending' && <button className="button button-quiet" onClick={() => onReject(account.id)}><X size={15} />Tolak</button>}
                {account.approvalStatus === 'approved' && <button className="button button-quiet" onClick={() => onToggle(account.id)}>{account.isActive ? 'Nonaktifkan' : 'Aktifkan lagi'}</button>}
                {account.id !== currentUserId && account.role !== 'admin' && <button className="button button-quiet account-delete-button" onClick={() => onDelete(account.id)}><Trash2 size={15} />Hapus akun</button>}
              </div>
            </article>)}
          </div>
        )}
      </section>
    </div>
  )
}

