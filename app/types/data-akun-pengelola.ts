// Mendefinisikan peran, status persetujuan, dan data akun yang dikelola Admin.
export type Role = 'guru' | 'sarpras' | 'kepsek' | 'admin'
export type AccountApprovalStatus = 'pending' | 'approved' | 'rejected'

// Bentuk data profil yang dipakai antarmuka pengelolaan akun Admin.
export interface ManagedAccount {
  id: string
  fullName: string
  email: string
  role: Role
  requestedRole: Role
  approvalStatus: AccountApprovalStatus
  isActive: boolean
  createdAt: string
}
