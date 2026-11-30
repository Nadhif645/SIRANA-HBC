'use client'

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import Image from 'next/image'
import { createPortal } from 'react-dom'
import {
  Archive,
  ArrowRight,
  BookOpenCheck,
  Building2,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,

  CircleHelp,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  FileDown,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  ImagePlus,
  LayoutDashboard,
  Menu,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  TicketCheck,

  Upload,

  Users,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { AuthView } from '@/app/auth-view'
import { BrandLogo } from '@/app/brand-logo'
import { supabase } from '@/lib/supabase'
import { useAppDialogs } from '@/app/dialog-provider'

type Role = 'guru' | 'sarpras' | 'kepsek' | 'admin'
type RoomStatus = 'tersedia' | 'tentatif'
type DamageSeverity = 'ringan' | 'sedang' | 'berat'
type TicketStatus =
  | 'diajukan'
  | 'verifikasi_sarpras'
  | 'verifikasi_lapangan'
  | 'menunggu_kepsek'
  | 'proses_perbaikan'
  | 'selesai'
  | 'ditolak'
type BookingStatus =
  | 'diajukan_sarpras'
  | 'menunggu_kepsek'
  | 'disetujui'
  | 'ditolak'
  | 'dibatalkan'
type View = 'dashboard' | 'tickets' | 'new-ticket' | 'booking' | 'dataset' | 'reviews' | 'loans' | 'rooms' | 'accounts' | 'revision-archives'
type LoanStatus = 'diajukan' | 'verifikasi_sarpras' | 'menunggu_kepsek' | 'disetujui' | 'ditolak' | 'dipinjam' | 'menunggu_verifikasi_kembali' | 'dikembalikan'
type AccountApprovalStatus = 'pending' | 'approved' | 'rejected'

interface RoomDeletionAuditEntry {
  id: number
  roomId: string
  roomName: string
  roomCode: string
  reason: string
  actorId: string | null
  actorName: string
  actorRole: 'admin'
  beforeData: Record<string, unknown>
  occurredAt: string
  isArchived: boolean
  archivedAt: string | null
  archivedBy: string | null
  archiveReason: string | null
}

interface Room {
  id: string
  code: string
  name: string
  location: string
  capacity: number
  status: RoomStatus
  isArchived: boolean
  occupiedFrom: string | null
  occupiedUntil: string | null
  facilities: string
  floorplanFloor?: 1 | 2 | 3 | null
  floorplanPosition?: 1 | 2 | 3 | null
}

interface DamagePhoto {
  name: string
  path: string
  url: string
}

interface PhotoSelection {
  name: string
  data: string
  file: File
}

interface Ticket {
  id: string
  number: string
  isArchived: boolean
  title: string
  category: string
  equipment: string
  location: string
  roomId: string | null
  roomName: string | null
  inventoryItemId: string | null
  damagedQuantity: number | null
  damageSeverity: DamageSeverity | null
  description: string
  requesterId: string | null
  requesterName: string
  photos: DamagePhoto[]
  createdAt: string
  status: TicketStatus
  rejectionNote?: string | null
  rejectionStage?: TicketStatus | null
  sarprasReport?: string | null
  sarprasReportPath?: string | null
  revisionDeclinedAt: string | null
}

interface InventoryItem {
  id: string
  roomId: string
  name: string
  quantity: number | null
  currentQuantity: number | null
  activeDamagedQuantity: number
  activeLoanedQuantity: number
  minimumStock: number
  isActive: boolean
}

interface InventoryStockHistory {
  id: number
  itemId: string | null
  itemName: string
  quantityBefore: number
  quantityAfter: number
  minimumStockBefore: number
  minimumStockAfter: number
  reason: string
  actorId: string | null
  actorName: string
  actorRole: 'sarpras' | 'admin'
  occurredAt: string
  isArchived: boolean
  archivedAt: string | null
  archivedBy: string | null
  archiveReason: string | null
}

interface Booking {
  id: string
  roomId: string
  date: string
  start: string
  end: string
  requestedCapacity: number
  purpose: string
  letterId: string | null
  letterName: string | null
  roomNameSnapshot?: string | null
  requester: string
  requesterId: string | null
  createdAt: string
  status: BookingStatus
  rejectionNote?: string | null
  rejectionStage?: BookingStatus | null
  sarprasReport?: string | null
  sarprasReportPath?: string | null
  revisionDeclinedAt: string | null
  isArchived?: boolean
  archivedAt?: string | null
  archiveReason?: string | null
}

interface ItemLoan {
  id: string
  itemId: string
  sourceRoomId: string
  destinationRoomId: string
  requestedBy: string
  requesterName: string
  quantity: number
  reason: string
  expectedReturnDate: string
  status: LoanStatus
  decisionNote: string | null
  sarprasReport: string | null
  sarprasReportPath: string | null
  revisionDeclinedAt: string | null
  createdAt: string
  returnedAt: string | null
  returnSubmittedAt: string | null
  rejectionStage?: LoanStatus | null
  returnPhotoPaths?: string[]
  returnPhotos?: DamagePhoto[]
  isArchived?: boolean
  archivedAt?: string | null
  archiveReason?: string | null
}

interface SubmissionRevisionArchive {
  id: number
  submission_kind: 'ticket' | 'booking' | 'loan' | 'procurement'
  submission_id: string
  version_number: number
  snapshot: Record<string, unknown>
  archived_at: string
  archived_by: string | null
}

interface TicketAuditEntry {
  id: number
  ticket_id: string
  ticket_number: string
  action: string
  actor_role: string | null
  reason: string | null
  occurred_at: string
}

interface ProcurementRequest {
  id: string
  itemId: string
  requestedBy: string
  requestedQuantity: number
  stockAtRequest: number
  minimumStockAtRequest: number
  reason: string
  status: 'menunggu_kepsek' | 'disetujui' | 'ditolak' | 'selesai'
  decisionNote: string | null
  receivedQuantity: number | null
  revisionDeclinedAt: string | null
  createdAt: string
  updatedAt: string
  isArchived?: boolean
  archivedAt?: string | null
  archiveReason?: string | null
}

type ManagedHistoryKind = 'booking' | 'loan' | 'procurement' | 'revision_archive'

interface ManagedAccount {
  id: string
  fullName: string
  email: string
  role: Role
  requestedRole: Role
  approvalStatus: AccountApprovalStatus
  isActive: boolean
  createdAt: string
}

interface PrototypeData {
  role: Role
  rooms: Room[]
  tickets: Ticket[]
  bookings: Booking[]
  accounts: ManagedAccount[]
}

interface RecommendationDraft {
  kind: 'ticket' | 'booking' | 'loan'
  id: string
  title: string
  reference: string
  details: string[]
}

type RevisionTarget =
  | { kind: 'ticket'; record: Ticket }
  | { kind: 'booking'; record: Booking }
  | { kind: 'loan'; record: ItemLoan }
  | { kind: 'procurement'; record: ProcurementRequest }

type RevisionValues = Record<string, string>
type RevisionFiles = { bookingLetter: File | null; photos: File[] }


const ROLES: { id: Role; label: string; description: string }[] = [
  { id: 'guru', label: 'Guru / Wali Kelas', description: 'Mengajukan booking dan laporan' },
  { id: 'sarpras', label: 'Wakasek Sarpras', description: 'Memeriksa usulan dan mengelola data ruangan' },
  { id: 'kepsek', label: 'Kepala Sekolah', description: 'Memberi keputusan akhir' },
  { id: 'admin', label: 'Admin', description: 'Mengelola akun dan data ruangan' },
]


const DAMAGE_SEVERITY_LABELS: Record<DamageSeverity, string> = {
  ringan: 'Ringan',
  sedang: 'Sedang',
  berat: 'Berat',
}
const DAMAGE_SEVERITY_DESCRIPTIONS: Record<DamageSeverity, string> = {
  ringan: 'Barang tetap berfungsi normal. Kerusakan kecil seperti coretan atau lecet tidak mengganggu penggunaan.',
  sedang: 'Barang masih dapat digunakan, tetapi kerusakan mengganggu. Contoh: kaki kursi tidak rata atau printer sesekali macet.',
  berat: 'Barang tidak dapat digunakan sama sekali dan perlu diperbaiki sebelum dipakai kembali.',
}

const TICKET_LABELS: Record<TicketStatus, string> = {
  diajukan: 'Diajukan',
  verifikasi_sarpras: 'Verifikasi Sarpras',
  verifikasi_lapangan: 'Verifikasi Lapangan',
  menunggu_kepsek: 'Menunggu Kepala Sekolah',
  proses_perbaikan: 'Proses Perbaikan',
  selesai: 'Selesai',
  ditolak: 'Ditolak',
}

const BOOKING_LABELS: Record<BookingStatus, string> = {
  diajukan_sarpras: 'Menunggu rekomendasi Sarpras',
  menunggu_kepsek: 'Menunggu persetujuan Kepala Sekolah',
  disetujui: 'Disetujui',
  ditolak: 'Ditolak',
  dibatalkan: 'Dibatalkan',
}


const ACTIVE_BOOKING_STATUSES = new Set<BookingStatus>(['diajukan_sarpras', 'menunggu_kepsek', 'disetujui'])
const SCHOOL_START_MINUTE = 7 * 60
const SCHOOL_END_MINUTE = 16 * 60
const SCHEDULE_STEP_MINUTES = 30

const TICKET_STEPS: TicketStatus[] = [
  'diajukan',
  'verifikasi_sarpras',
  'verifikasi_lapangan',
  'menunggu_kepsek',
  'proses_perbaikan',
  'selesai',
]

const NAVIGATION: { id: View; label: string; icon: typeof LayoutDashboard; roles: Role[] }[] = [
  { id: 'dashboard', label: 'Ringkasan', icon: LayoutDashboard, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'tickets', label: 'Laporan kerusakan', icon: ClipboardList, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'new-ticket', label: 'Buat laporan', icon: FilePlus2, roles: ['guru'] },
  { id: 'booking', label: 'Booking ruangan', icon: CalendarDays, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'dataset', label: 'Dataset', icon: Building2, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'reviews', label: 'Perlu ditinjau', icon: ClipboardCheck, roles: ['sarpras', 'kepsek'] },
  { id: 'loans', label: 'Peminjaman barang', icon: Archive, roles: ['guru', 'sarpras', 'kepsek', 'admin'] },
  { id: 'rooms', label: 'Data ruangan', icon: Building2, roles: ['sarpras', 'admin'] },
  { id: 'accounts', label: 'Kelola akun', icon: Users, roles: ['admin'] },
  { id: 'revision-archives', label: 'Arsip revisi', icon: FileText, roles: ['admin'] },
]

function todayLocal() {
  const now = new Date()
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

function newId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function escapeReportHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] ?? character)
}

type ReportGroup = { title: string; rows: string[][] }

function escapeXlsxXml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
  })[character] ?? character)
}

function xlsxColumnName(index: number) {
  let name = ''
  for (let value = index + 1; value > 0; value = Math.floor((value - 1) / 26)) {
    name = String.fromCharCode(65 + ((value - 1) % 26)) + name
  }
  return name
}

async function downloadReportXlsx(filename: string, title: string, columns: string[], rows: string[][], groups?: ReportGroup[]) {
  const { strToU8, zipSync } = await import('fflate')
  const lastColumn = xlsxColumnName(columns.length - 1)
  const reportGroups = groups?.length ? groups : []
  const groupedTables = Boolean(reportGroups.length)
  const exportTime = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(new Date())
  const columnWidths = columns.map((header, index) => {
    const longest = Math.max(header.length, ...rows.map((row) => row[index]?.length ?? 0))
    return `<col min="${index + 1}" max="${index + 1}" width="${Math.min(42, Math.max(12, longest + 2))}" customWidth="1"/>`
  }).join('')
  const makeCell = (reference: string, value: string, style: number) =>
    `<c r="${reference}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${escapeXlsxXml(value)}</t></is></c>`
  let currentRow = 4
  const groupTableXml = reportGroups.map((group) => {
    const sectionTitleRow = currentRow
    const sectionTitle = `<row r="${currentRow}" ht="24" customHeight="1">${makeCell(`A${currentRow}`, group.title, 4)}</row>`
    currentRow += 1
    const headerCells = columns.map((value, index) => makeCell(`${xlsxColumnName(index)}${currentRow}`, value, 1)).join('')
    const headerRow = `<row r="${currentRow}" ht="24" customHeight="1">${headerCells}</row>`
    currentRow += 1
    const dataRows = group.rows.map((values, rowIndex) => {
      const style = rowIndex % 2 === 0 ? 2 : 3
      const cells = columns.map((_column, columnIndex) => makeCell(`${xlsxColumnName(columnIndex)}${currentRow}`, values[columnIndex] ?? '', style)).join('')
      return `<row r="${currentRow++}">${cells}</row>`
    }).join('')
    const blankRow = `<row r="${currentRow}" ht="8" customHeight="1"/>`
    currentRow += 1
    return { xml: `${sectionTitle}${headerRow}${dataRows}${blankRow}`, mergeRef: `A${sectionTitleRow}:${lastColumn}${sectionTitleRow}` }
  })
  const lastRow = groupedTables ? currentRow - 1 : rows.length + 4
  const titleXml = makeCell('A1', title, 4)
  const subtitleXml = makeCell('A2', `Diekspor dari SIRANA HBC pada ${exportTime}`, 5)
  const sectionMerges = groupedTables ? groupTableXml.map((group) => `<mergeCell ref="${group.mergeRef}"/>`).join('') : ''
  const sheetBody = groupedTables
    ? groupTableXml.map((group) => group.xml).join('')
    : `<row r="4" ht="24" customHeight="1">${columns.map((value, index) => makeCell(`${xlsxColumnName(index)}4`, value, 1)).join('')}</row>${rows.map((values, rowIndex) => {
      const rowNumber = rowIndex + 5
      const style = rowIndex % 2 === 0 ? 2 : 3
      const cells = columns.map((_column, columnIndex) => makeCell(`${xlsxColumnName(columnIndex)}${rowNumber}`, values[columnIndex] ?? '', style)).join('')
      return `<row r="${rowNumber}">${cells}</row>`
    }).join('')}`
  const filterXml = groupedTables ? '' : `<autoFilter ref="A4:${lastColumn}${lastRow}"/>`
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><dimension ref="A1:${lastColumn}${lastRow}"/><sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>${columnWidths}</cols><sheetData><row r="1" ht="30" customHeight="1">${titleXml}</row><row r="2" ht="22" customHeight="1">${subtitleXml}</row><row r="3" ht="8" customHeight="1"/>${sheetBody}</sheetData>${filterXml}<mergeCells count="${2 + (groupedTables ? groupTableXml.length : 0)}"><mergeCell ref="A1:${lastColumn}1"/><mergeCell ref="A2:${lastColumn}2"/>${sectionMerges}</mergeCells><pageMargins left="0.25" right="0.25" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`
  const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4"><font><sz val="11"/><name val="Aptos"/></font><font><b/><sz val="10"/><color rgb="FF19352E"/><name val="Aptos"/></font><font><b/><sz val="16"/><color rgb="FFFFFFFF"/><name val="Aptos Display"/></font><font><sz val="10"/><color rgb="FF52645E"/><name val="Aptos"/></font></fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF07513D"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3F3EA"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF7FBF8"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFE8EFEB"/></left><right style="thin"><color rgb="FFE8EFEB"/></right><top style="thin"><color rgb="FFE8EFEB"/></top><bottom style="thin"><color rgb="FFD5E2DA"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
  const packageFiles: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'),
    '_rels/.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Laporan" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'),
    'xl/styles.xml': strToU8(stylesXml),
    'xl/worksheets/sheet1.xml': strToU8(sheetXml),
  }
  const blob = new Blob([zipSync(packageFiles)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function printReport(title: string, columns: string[], rows: string[][], onAlert: (message: string) => void, groups?: ReportGroup[]) {
  const printWindow = window.open('', '_blank')
  if (!printWindow) {
    onAlert('Izinkan pop-up untuk membuka laporan dan menyimpannya sebagai PDF.')
    return
  }
  const renderTable = (tableRows: string[][]) => tableRows.length === 0
    ? '<p class="empty">Belum ada barang pada ruangan ini.</p>'
    : `<table><thead><tr>${columns.map((column) => `<th>${escapeReportHtml(column)}</th>`).join('')}</tr></thead><tbody>${tableRows.map((row) => `<tr>${row.map((cell) => `<td>${escapeReportHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`
  const reportBody = groups?.length
    ? groups.map((group) => `<section><h2>${escapeReportHtml(group.title)}</h2>${renderTable(group.rows)}</section>`).join('')
    : renderTable(rows)
  printWindow.document.write(`<!doctype html><html lang="id"><head><meta charset="utf-8"><title>${escapeReportHtml(title)}</title><style>body{font:12px Arial,sans-serif;color:#19352e;margin:28px}h1{font-size:20px;margin:0 0 6px}h2{font-size:14px;margin:22px 0 8px;break-after:avoid}p{color:#52645e;margin:0 0 18px}.empty{margin:8px 0 16px}table{border-collapse:collapse;width:100%;font-size:10px;margin-bottom:18px}th,td{border:1px solid #ccd8d3;padding:7px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#e9f5ef}tr{break-inside:avoid}section{break-inside:avoid-page}@page{size:landscape;margin:12mm}</style></head><body><h1>${escapeReportHtml(title)}</h1><p>Diekspor dari SIRANA HBC pada ${escapeReportHtml(new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeStyle: 'short' }).format(new Date()))}</p>${reportBody}<script>window.addEventListener('load',()=>setTimeout(()=>window.print(),250))</script></body></html>`)
  printWindow.document.close()
}

function ReportExportActions({ title, filename, columns, rows, groups }: {
  title: string
  filename: string
  columns: string[]
  rows: string[][]
  groups?: ReportGroup[]
}) {
  const [exporting, setExporting] = useState(false)
  const dialogs = useAppDialogs()

  async function exportExcel() {
    if (exporting) return
    setExporting(true)
    try {
      await downloadReportXlsx(filename, title, columns, rows, groups)
    } catch {
      await dialogs.alert('File Excel gagal dibuat. Coba lagi atau muat ulang halaman.')
    } finally {
      setExporting(false)
    }
  }

  return <div className="report-export-actions" aria-label={`Unduh ${title}`}>
    <button className="button button-quiet" type="button" disabled={rows.length === 0} onClick={() => printReport(title, columns, rows, (message) => { void dialogs.alert(message) }, groups)}><FileDown size={15} />PDF</button>
    <button className="button button-quiet" type="button" disabled={rows.length === 0 || exporting} onClick={exportExcel}><FileSpreadsheet size={15} />{exporting ? 'Menyiapkan…' : 'Excel'}</button>
  </div>
}

function formatDate(value: string) {
  if (!value) return 'Pilih tanggal'
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${value}T12:00:00`))
}

function RevisionChoices({ createdAt, declinedAt, eligible, blockedReason, onRevise, onDecline }: {
  createdAt: string
  declinedAt: string | null
  eligible: boolean
  blockedReason?: string
  onRevise: () => void
  onDecline: () => void
}) {
  const age = Date.now() - new Date(createdAt).getTime()
  if (declinedAt) return <div className="revision-choice"><span>Revisi</span><strong className="revision-declined-saved"><Check size={13} aria-hidden="true" />Tidak revisi</strong></div>
  if (!eligible || !withinRevisionWindow(createdAt, declinedAt)) {
    return <div className="revision-choice"><span>Revisi</span><small>{blockedReason ?? (age > 3 * 24 * 60 * 60 * 1000 ? 'Batas 3 hari lewat' : 'Sudah ditinjau')}</small></div>
  }
  return <div className="revision-choice"><span>Revisi</span><div>
    <button className="table-action revision-action-revise" type="button" onClick={onRevise}>Revisi</button>
    <button className="table-action revision-action-decline" type="button" onClick={onDecline}>Tidak revisi</button>
  </div></div>
}

function currentInventoryQuantity(quantity: number | null, damaged: number, loaned: number) {
  return quantity === null ? null : Math.max(0, quantity - damaged - loaned)
}

function withinRevisionWindow(createdAt: string, declinedAt: string | null) {
  const age = Date.now() - new Date(createdAt).getTime()
  return !declinedAt && Number.isFinite(age) && age >= 0 && age <= 3 * 24 * 60 * 60 * 1000
}

function setIndonesianValidationMessage(event: { target: EventTarget }) {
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

function clearIndonesianValidationMessage(event: { target: EventTarget }) {
  const field = event.target
  if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) {
    field.setCustomValidity('')
  }
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(value))
}

function loanLateDays(expectedReturnDate: string, returnStoppedAt: string | null, status: LoanStatus, now: number) {
  if (!returnStoppedAt && !['dipinjam', 'menunggu_verifikasi_kembali'].includes(status)) return 0
  const dueDate = new Date(`${expectedReturnDate}T00:00:00`)
  const comparisonDate = returnStoppedAt ? new Date(returnStoppedAt) : new Date(now)
  if (!Number.isFinite(dueDate.getTime()) || !Number.isFinite(comparisonDate.getTime())) return 0
  const dueDay = Date.UTC(dueDate.getFullYear(), dueDate.getMonth(), dueDate.getDate())
  const comparisonDay = Date.UTC(comparisonDate.getFullYear(), comparisonDate.getMonth(), comparisonDate.getDate())
  return Math.max(0, Math.floor((comparisonDay - dueDay) / 86_400_000))
}

function loanTimelinessLabel(loan: ItemLoan, now: number) {
  const hasStarted = ['dipinjam', 'menunggu_verifikasi_kembali', 'dikembalikan'].includes(loan.status)
  if (!hasStarted) return 'Tidak berlaku'

  const returnStoppedAt = loan.returnSubmittedAt ?? (loan.status === 'dikembalikan' ? loan.returnedAt : null)
  const lateDays = loanLateDays(loan.expectedReturnDate, returnStoppedAt, loan.status, now)
  if (returnStoppedAt) return lateDays > 0 ? `Terlambat ${lateDays} hari` : 'Tepat waktu'
  return lateDays > 0 ? `Terlambat ${lateDays} hari, belum dikembalikan` : 'Belum dikembalikan'
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit' })
    .format(new Date(`2000-01-01T${value}:00`))
}

function formatLocalDateTime(value: string) {
  const [date, time] = value.split('T')
  return `${formatDate(date)} pukul ${formatTime(time.slice(0, 5))}`
}

function toLocalDateTime(value: Date) {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function roomOccupancyOverlaps(room: Room, date: string, start: string, end: string) {
  if (!room.occupiedFrom || !room.occupiedUntil) return false
  const busyStart = new Date(room.occupiedFrom).getTime()
  const busyEnd = new Date(room.occupiedUntil).getTime()
  const requestedStart = new Date(`${date}T${start}:00`).getTime()
  const requestedEnd = new Date(`${date}T${end}:00`).getTime()
  return requestedStart < busyEnd && requestedEnd > busyStart
}

function timeToMinutes(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return hours * 60 + minutes
}

function overlaps(startA: string, endA: string, startB: string, endB: string) {
  return timeToMinutes(startA) < timeToMinutes(endB) && timeToMinutes(endA) > timeToMinutes(startB)
}

function findBookingConflict(bookings: Booking[], roomId: string, date: string, start: string, end: string) {
  return bookings.find((booking) =>
    booking.roomId === roomId && booking.date === date &&
    ACTIVE_BOOKING_STATUSES.has(booking.status) && overlaps(start, end, booking.start, booking.end),
  )
}

function currentRoomUse(room: Room, bookings: Booking[], now: number) {
  if (room.occupiedFrom && room.occupiedUntil &&
    new Date(room.occupiedFrom).getTime() <= now && new Date(room.occupiedUntil).getTime() > now) {
    const endLabel = room.occupiedFrom.slice(0, 10) === room.occupiedUntil.slice(0, 10)
      ? formatTime(room.occupiedUntil.slice(11, 16))
      : formatLocalDateTime(room.occupiedUntil)
    return {
      endTime: room.occupiedUntil.slice(11, 16),
      label: `Terpakai sampai ${endLabel}`,
      isApproved: true,
    }
  }
  const today = todayLocal()
  const ongoing = bookings.filter((booking) =>
    booking.roomId === room.id && booking.date === today &&
    ['diajukan_sarpras', 'menunggu_kepsek', 'disetujui'].includes(booking.status) &&
    new Date(`${booking.date}T${booking.start}:00`).getTime() <= now &&
    new Date(`${booking.date}T${booking.end}:00`).getTime() > now,
  )
  if (ongoing.length === 0) return null
  const approved = ongoing.filter((booking) => booking.status === 'disetujui')
  const relevant = approved.length > 0 ? approved : ongoing
  const endTime = relevant.map((booking) => booking.end).sort().at(-1) ?? ''
  return {
    endTime,
    label: approved.length > 0 ? `Terpakai sampai ${formatTime(endTime)}` : `Menunggu persetujuan sampai ${formatTime(endTime)}`,
    isApproved: approved.length > 0,
  }
}

function roleLabel(role: Role) {
  return ROLES.find((item) => item.id === role)?.label ?? 'Guru / Wali Kelas'
}

function loanStatusLabel(status: LoanStatus) {
  return ({ diajukan: 'Diajukan', verifikasi_sarpras: 'Verifikasi Sarpras', menunggu_kepsek: 'Menunggu Kepala Sekolah', disetujui: 'Disetujui', ditolak: 'Ditolak', dipinjam: 'Dipinjam', menunggu_verifikasi_kembali: 'Menunggu verifikasi pengembalian', dikembalikan: 'Dikembalikan' } as Record<LoanStatus, string>)[status]
}

function statusClass(status: string) {
  if (['selesai', 'disetujui', 'proses_perbaikan'].includes(status)) return 'status status-green'
  if (status === 'ditolak') return 'status status-danger'
  if (status === 'dibatalkan') return 'status status-muted'
  if (['menunggu_kepsek', 'verifikasi_lapangan'].includes(status)) return 'status status-gold'
  return 'status status-teal'
}

async function edgeFunctionErrorMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object' && 'context' in error && error.context instanceof Response) {
    try {
      const body = await error.context.clone().json() as { message?: unknown }
      if (typeof body.message === 'string' && body.message.trim()) return `${fallback} ${body.message}`
    } catch {
      // Use the function client's message when the response is not JSON.
    }
  }
  const message = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string'
    ? error.message
    : ''
  return message ? `${fallback} Detail: ${message}` : fallback
}

function formatActionError(error: { code?: string; message?: string }, fallback: string) {
  if (error.message?.includes('Jumlah rusak aktif pada dataset tidak konsisten')) return 'Laporan sedang di proses tidak bisa dihapus.'
  if (error.code === '23505') return 'Data dengan nilai tersebut sudah digunakan. Gunakan nilai lain.'
  if (error.code === '23503') return 'Data masih digunakan oleh catatan lain dan tidak dapat dihapus.'
  if (error.code === '42501') return 'Akun ini tidak memiliki izin untuk melakukan tindakan tersebut.'
  if (['P0001', '23514'].includes(error.code ?? '') && error.message && !/duplicate key|constraint|violates|permission denied|foreign key|row-level security/i.test(error.message)) {
    return error.message
  }
  return fallback
}

function dateIsValid(value: string) {
  return Boolean(value) && !Number.isNaN(new Date(`${value}T12:00:00`).getTime())
}

function escapePdfText(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replaceAll('\\', '\\\\')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)')
}

function createRecommendationPdf(title: string, reference: string, details: string[], report: string) {
  const sourceLines = [
    'SIRANA HBC',
    'LAPORAN REKOMENDASI SARANA DAN PRASARANA',
    `Jenis: ${title}`,
    `Nomor: ${reference}`,
    `Tanggal dibuat: ${formatDate(todayLocal())}`,
    '',
    ...details,
    '',
    'HASIL PEMERIKSAAN DAN REKOMENDASI',
    ...report.split(/\r?\n/),
  ]
  const lines = sourceLines.flatMap((sourceLine) => {
    const normalized = sourceLine.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\x20-\x7E]/g, ' ')
    const words = normalized.trim().split(/\s+/).filter(Boolean)
    if (words.length === 0) return ['']
    const wrapped: string[] = []
    let line = ''
    for (const word of words) {
      if (line && `${line} ${word}`.length > 88) {
        wrapped.push(line)
        line = word
      } else {
        line = line ? `${line} ${word}` : word
      }
    }
    if (line) wrapped.push(line)
    return wrapped
  })
  const pageLines = Array.from({ length: Math.ceil(lines.length / 46) || 1 }, (_, index) => lines.slice(index * 46, (index + 1) * 46))
  const objects: string[] = []
  const pageIds = pageLines.map((_, index) => 3 + index * 2)
  const fontId = 3 + pageLines.length * 2

  objects[0] = '<< /Type /Catalog /Pages 2 0 R >>'
  objects[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`
  pageLines.forEach((page, index) => {
    const pageId = pageIds[index]
    const contentId = pageId + 1
    const commands = ['BT', '/F1 10 Tf', '48 744 Td', '15 TL']
    page.forEach((line, lineIndex) => {
      if (lineIndex > 0) commands.push('T*')
      commands.push(`(${escapePdfText(line)}) Tj`)
    })
    commands.push('ET')
    const stream = commands.join('\n')
    objects[pageId - 1] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentId} 0 R >>`
    objects[contentId - 1] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  })
  objects[fontId - 1] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'

  let pdf = '%PDF-1.4\n'
  const offsets = [0]
  objects.forEach((object, index) => {
    offsets.push(new TextEncoder().encode(pdf).length)
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`
  })
  const xrefOffset = new TextEncoder().encode(pdf).length
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  offsets.slice(1).forEach((offset) => { pdf += `${String(offset).padStart(10, '0')} 00000 n \n` })
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`
  return new Blob([pdf], { type: 'application/pdf' })
}

export default function HomePage() {
  const dialogs = useAppDialogs()
  const [data, setData] = useState<PrototypeData>({ role: 'guru', rooms: [], tickets: [], bookings: [], accounts: [] })
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([])
  const [inventoryStockHistory, setInventoryStockHistory] = useState<InventoryStockHistory[]>([])
  const [inventoryStockHistoryError, setInventoryStockHistoryError] = useState('')
  const [roomDeletionAudit, setRoomDeletionAudit] = useState<RoomDeletionAuditEntry[]>([])
  const [roomDeletionAuditError, setRoomDeletionAuditError] = useState('')
  const [itemLoans, setItemLoans] = useState<ItemLoan[]>([])
  const [procurementRequests, setProcurementRequests] = useState<ProcurementRequest[]>([])
  const [ticketAudit, setTicketAudit] = useState<TicketAuditEntry[]>([])
  const [revisionArchives, setRevisionArchives] = useState<SubmissionRevisionArchive[]>([])
  const [revisionArchivesLoading, setRevisionArchivesLoading] = useState(false)
  const [revisionArchivesError, setRevisionArchivesError] = useState('')
  const [ready, setReady] = useState(false)
  const [authLoading, setAuthLoading] = useState(Boolean(supabase))
  const [authUser, setAuthUser] = useState<{ id: string; email: string } | null>(null)
  const [profile, setProfile] = useState<{ id: string; fullName: string; role: Role; approvalStatus: AccountApprovalStatus; isActive: boolean; requestedRole: Role } | null>(null)
  const [connectionError, setConnectionError] = useState(supabase ? '' : 'Konfigurasi Supabase belum lengkap. Isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY di .env.local.')
  const [view, setView] = useState<View>('dashboard')
  const [notice, setNotice] = useState('')
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [bookingDate, setBookingDate] = useState(() => todayLocal())
  const [bookingRoom, setBookingRoom] = useState('')
  const [bookingStart, setBookingStart] = useState('09:00')
  const [bookingEnd, setBookingEnd] = useState('10:00')
  const [bookingCapacity, setBookingCapacity] = useState('1')
  const [bookingLetter, setBookingLetter] = useState<File | null>(null)
  const [bookingSubmitting, setBookingSubmitting] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const [openDocument, setOpenDocument] = useState<{ name: string; url: string } | null>(null)
  const [openPhoto, setOpenPhoto] = useState<{ name: string; photos: DamagePhoto[]; index: number } | null>(null)
  const [photoZoom, setPhotoZoom] = useState(1)
  const [photoPan, setPhotoPan] = useState({ x: 0, y: 0 })
  const [photoDragging, setPhotoDragging] = useState(false)
  const photoDragOrigin = useRef<{ pointerId: number; pointerX: number; pointerY: number; panX: number; panY: number } | null>(null)
  const [recommendationDraft, setRecommendationDraft] = useState<RecommendationDraft | null>(null)
  const [recommendationMode, setRecommendationMode] = useState<'text' | 'upload'>('text')
  const [recommendationText, setRecommendationText] = useState('')
  const [recommendationPdf, setRecommendationPdf] = useState<File | null>(null)
  const [recommendationSubmitting, setRecommendationSubmitting] = useState(false)
  const [revisionTarget, setRevisionTarget] = useState<RevisionTarget | null>(null)
  const previousFocus = useRef<HTMLElement | null>(null)
  const [photo, setPhoto] = useState<PhotoSelection[]>([])

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!supabase) return
    let active = true
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return
      setAuthUser(session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null)
      setAuthLoading(false)
    }).catch((error: unknown) => {
      if (!active) return
      setConnectionError(error instanceof Error ? error.message : 'Sesi Supabase tidak dapat diperiksa.')
      setAuthLoading(false)
    })
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setAuthUser(session?.user ? { id: session.user.id, email: session.user.email ?? '' } : null)
      setProfile(null)
      setConnectionError('')
      setReady(false)
    })
    return () => { active = false; subscription.unsubscribe() }
  }, [])

  useEffect(() => {
    if (!supabase || !authUser) return
    let active = true
    async function loadFromSupabase() {
      const profileResult = await supabase!.from('profiles').select('id, full_name, email, role, requested_role, approval_status, is_active, created_at').eq('id', authUser!.id).single()
      if (!active) return
      if (profileResult.error) {
        setConnectionError(`Profil Supabase tidak dapat dimuat: ${profileResult.error.message}`)
        setReady(true)
        return
      }
      const profileRow = profileResult.data
      const role = profileRow.role as Role
      setProfile({ id: profileRow.id, fullName: profileRow.full_name, role, requestedRole: profileRow.requested_role as Role, approvalStatus: profileRow.approval_status as AccountApprovalStatus, isActive: profileRow.is_active })
      setData((previous) => ({ ...previous, role }))
      if (profileRow.approval_status !== 'approved' || !profileRow.is_active) {
        setData((previous) => ({ ...previous, rooms: [], tickets: [], bookings: [], accounts: [] }))
        setInventoryItems([])
        setInventoryStockHistory([])
        setInventoryStockHistoryError('')
        setReady(true)
        return
      }
      const [roomsResult, bookingsResult, ticketsResult, inventoryResult, loansResult, procurementResult, auditResult, profilesResult, stockHistoryResult, roomDeletionAuditResult] = await Promise.all([
        supabase!.from('rooms').select('*').order('name'),
        Promise.all([
          supabase!.from('room_bookings').select('*').order('booking_date').order('start_time'),
          supabase!.from('booking_slots').select('*').order('booking_date').order('start_time'),
        ]),
        supabase!.from('damage_tickets').select('*').order('created_at', { ascending: false }),
        supabase!.from('room_inventory_items').select('*').eq('is_active', true).order('name'),
        supabase!.from('room_item_loans').select('*').order('created_at', { ascending: false }),
        supabase!.from('inventory_procurement_requests').select('*').order('created_at', { ascending: false }),
        supabase!.from('damage_ticket_audit').select('id,ticket_id,ticket_number,action,actor_role,reason,occurred_at').order('occurred_at', { ascending: false }),
        role === 'admin' ? supabase!.from('profiles').select('*').order('created_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
        supabase!.from('inventory_stock_history').select('*').order('occurred_at', { ascending: false }),
        ['admin', 'sarpras'].includes(role) ? supabase!.from('room_deletion_audit').select('*').eq('is_hidden', false).order('occurred_at', { ascending: false }) : Promise.resolve({ data: [], error: null }),
      ])
      if (!active) return
      const [bookingDetailsResult, bookingSlotsResult] = bookingsResult
      const failure = roomsResult.error ?? bookingDetailsResult.error ?? bookingSlotsResult.error ?? ticketsResult.error ?? inventoryResult.error ?? loansResult.error ?? procurementResult.error ?? auditResult.error ?? profilesResult.error
      setInventoryStockHistoryError(stockHistoryResult.error
        ? 'Riwayat perubahan stok belum tersedia. Pastikan migration 0024 sudah dijalankan.'
        : '')
      setRoomDeletionAuditError(roomDeletionAuditResult.error
        ? 'Daftar penghapusan ruangan belum tersedia. Pastikan migration 0025 sampai 0027 sudah dijalankan.'
        : '')
      if (failure) {
        setConnectionError(`Data Supabase tidak dapat dimuat: ${failure.message}`)
        setReady(true)
        return
      }
      const rooms = (roomsResult.data ?? []).map((room) => ({
        id: room.id, code: room.code, name: room.name, location: room.location, capacity: room.capacity,
        floorplanFloor: room.floorplan_floor ? Number(room.floorplan_floor) as 1 | 2 | 3 : null,
        floorplanPosition: room.floorplan_position ? Number(room.floorplan_position) as 1 | 2 | 3 : null,
        status: room.status === 'tersedia' ? 'tersedia' as const : 'tentatif' as const,
        isArchived: room.is_archived ?? false,
        occupiedFrom: room.occupied_from, occupiedUntil: room.occupied_until, facilities: room.facilities ?? 'Belum dicantumkan.',
      }))
      const inventoryItems = (inventoryResult.data ?? []).map((item) => ({
        id: item.id, roomId: item.room_id, name: item.name, quantity: item.quantity,
        currentQuantity: currentInventoryQuantity(item.quantity, item.active_damaged_quantity, item.active_loaned_quantity ?? 0),
        activeDamagedQuantity: item.active_damaged_quantity, activeLoanedQuantity: item.active_loaned_quantity ?? 0,
        minimumStock: item.minimum_stock ?? 0, isActive: item.is_active,
      }))
      const detailedBookings = (bookingDetailsResult.data ?? []).map((booking) => ({
        id: booking.id, roomId: booking.room_id, roomNameSnapshot: booking.room_name_snapshot ?? rooms.find((room) => room.id === booking.room_id)?.name ?? null, date: booking.booking_date,
        start: String(booking.start_time).slice(0, 5), end: String(booking.end_time).slice(0, 5),
        requestedCapacity: booking.requested_capacity, purpose: booking.purpose,
        letterId: booking.letter_path, letterName: booking.letter_path.split('/').at(-1)?.replace(/^[a-f0-9-]+__/, '') ?? 'Surat pengajuan.pdf',
        requester: booking.requested_by_name ?? (booking.requested_by === authUser!.id ? profileRow.full_name : 'Pengaju'),
        requesterId: booking.requested_by, createdAt: booking.created_at, status: booking.status as BookingStatus,
        rejectionNote: booking.sarpras_note ?? booking.decision_note,
        rejectionStage: booking.rejection_stage as BookingStatus | null,
        sarprasReport: booking.sarpras_report ?? null,
        sarprasReportPath: booking.sarpras_report_path ?? null,
        revisionDeclinedAt: booking.revision_declined_at ?? null,
        isArchived: booking.is_archived ?? false, archivedAt: booking.archived_at ?? null, archiveReason: booking.archive_reason ?? null,
      }))
      const detailedIds = new Set(detailedBookings.map((booking) => booking.id))
      const scheduleBookings = (bookingSlotsResult.data ?? []).filter((booking) => !detailedIds.has(booking.id)).map((booking) => ({
        id: booking.id, roomId: booking.room_id, date: booking.booking_date,
        start: String(booking.start_time).slice(0, 5), end: String(booking.end_time).slice(0, 5),
        requestedCapacity: booking.requested_capacity, purpose: '', letterId: null, letterName: null,
        requester: 'Pengaju', requesterId: null, createdAt: '', status: booking.status as BookingStatus, rejectionNote: null, revisionDeclinedAt: null, roomNameSnapshot: rooms.find((room) => room.id === booking.room_id)?.name ?? null,
        isArchived: false, archivedAt: null, archiveReason: null,
      }))
      const bookings = [...detailedBookings, ...scheduleBookings].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
      const tickets = await Promise.all((ticketsResult.data ?? []).map(async (ticket) => {
        const linkedRoom = rooms.find((room) => room.id === ticket.room_id)
        const photoPaths: string[] = Array.isArray(ticket.photo_urls) && ticket.photo_urls.length > 0
          ? ticket.photo_urls
          : ticket.photo_url ? [ticket.photo_url] : []
        const photos = (await Promise.all(photoPaths.map(async (path, index) => {
          const { data: signedPhoto } = await supabase!.storage.from('damage-photos').createSignedUrl(path, 3600)
          return signedPhoto?.signedUrl ? { path, url: signedPhoto.signedUrl, name: `Foto ${index + 1}` } : null
        }))).filter((photo): photo is DamagePhoto => photo !== null)
        return {
          id: ticket.id, number: ticket.ticket_number, isArchived: ticket.is_archived ?? false, title: ticket.title, category: ticket.category,
          equipment: ticket.equipment, location: ticket.location, description: ticket.description,
          requesterId: ticket.reported_by ?? null,
          roomId: ticket.room_id ?? null,
          roomName: ticket.room_name_snapshot ?? linkedRoom?.name ?? null,
          inventoryItemId: ticket.inventory_item_id ?? null,
          damagedQuantity: ticket.damaged_quantity ?? null,
          damageSeverity: ticket.damage_severity as DamageSeverity | null ?? null,
          requesterName: ticket.reported_by_name ?? 'Pengaju',
          photos,
          createdAt: ticket.created_at, status: ticket.status as TicketStatus, rejectionNote: ticket.decision_note ?? null,
          rejectionStage: ticket.rejection_stage as TicketStatus | null,
          sarprasReport: ticket.sarpras_report ?? null,
          sarprasReportPath: ticket.sarpras_report_path ?? null,
          revisionDeclinedAt: ticket.revision_declined_at ?? null,
        }
      }))
      const accounts = (profilesResult.data ?? []).map((account) => ({
        id: account.id, fullName: account.full_name, email: account.email,
        role: (account.approval_status !== 'approved' ? account.requested_role : account.role) as Role,
        requestedRole: account.requested_role as Role,
        approvalStatus: account.approval_status as AccountApprovalStatus, isActive: account.is_active,
        createdAt: account.created_at,
      }))
      const itemLoans = await Promise.all((loansResult.data ?? []).map(async (loan) => {
        const returnPhotoPaths: string[] = Array.isArray(loan.return_photo_urls) ? loan.return_photo_urls : []
        const returnPhotos = (await Promise.all(returnPhotoPaths.map(async (path, index) => {
          const { data: signed } = await supabase!.storage.from('loan-return-photos').createSignedUrl(path, 3600)
          return signed?.signedUrl ? { path, url: signed.signedUrl, name: `Bukti pengembalian ${index + 1}` } : null
        }))).filter((photo): photo is DamagePhoto => photo !== null)
        return {
          id: loan.id, itemId: loan.item_id, sourceRoomId: loan.source_room_id, destinationRoomId: loan.destination_room_id,
          requestedBy: loan.requested_by, requesterName: loan.requested_by === authUser!.id ? profileRow.full_name : 'Guru',
          quantity: loan.quantity, reason: loan.reason, expectedReturnDate: loan.expected_return_date,
          status: loan.status as LoanStatus, decisionNote: loan.decision_note,
          sarprasReport: loan.sarpras_report ?? null, sarprasReportPath: loan.sarpras_report_path ?? null,
          revisionDeclinedAt: loan.revision_declined_at ?? null, createdAt: loan.created_at,
          returnedAt: loan.returned_at ?? null, returnSubmittedAt: loan.return_submitted_at ?? null,
          rejectionStage: loan.rejection_stage as LoanStatus | null,
          returnPhotoPaths, returnPhotos,
          isArchived: loan.is_archived ?? false, archivedAt: loan.archived_at ?? null, archiveReason: loan.archive_reason ?? null,
        }
      }))
      const procurementRequests = (procurementResult.data ?? []).map((request) => ({
        id: request.id, itemId: request.item_id, requestedBy: request.requested_by,
        requestedQuantity: request.requested_quantity, stockAtRequest: request.stock_at_request,
        minimumStockAtRequest: request.minimum_stock_at_request, reason: request.reason,
        status: request.status as ProcurementRequest['status'], decisionNote: request.decision_note,
        receivedQuantity: request.received_quantity, revisionDeclinedAt: request.revision_declined_at ?? null,
        createdAt: request.created_at, updatedAt: request.updated_at,
        isArchived: request.is_archived ?? false, archivedAt: request.archived_at ?? null, archiveReason: request.archive_reason ?? null,
      }))
      setData({ role, rooms, bookings, tickets, accounts })
      setInventoryItems(inventoryItems)
      setItemLoans(itemLoans)
      setProcurementRequests(procurementRequests)
      setTicketAudit((auditResult.data ?? []) as TicketAuditEntry[])
      setInventoryStockHistory((stockHistoryResult.data ?? []).map((row) => ({
        id: row.id, itemId: row.item_id, itemName: row.item_name,
        quantityBefore: row.quantity_before, quantityAfter: row.quantity_after,
        minimumStockBefore: row.minimum_stock_before, minimumStockAfter: row.minimum_stock_after,
        reason: row.reason, actorId: row.actor_id, actorName: row.actor_name,
        actorRole: row.actor_role, occurredAt: row.occurred_at,
        isArchived: row.is_archived, archivedAt: row.archived_at,
        archivedBy: row.archived_by, archiveReason: row.archive_reason,
      })) as InventoryStockHistory[])
      setRoomDeletionAudit((roomDeletionAuditResult.data ?? []).map((row) => ({
        id: row.id, roomId: row.room_id, roomName: row.room_name, roomCode: row.room_code,
        reason: row.reason, actorId: row.actor_id, actorName: row.actor_name,
        actorRole: row.actor_role, beforeData: row.before_data, occurredAt: row.occurred_at,
        isArchived: row.is_archived, archivedAt: row.archived_at, archivedBy: row.archived_by, archiveReason: row.archive_reason,
      })) as RoomDeletionAuditEntry[])
      setBookingRoom((selected) => rooms.some((room) => room.id === selected && !room.isArchived) ? selected : rooms.find((room) => !room.isArchived)?.id ?? '')
      setReady(true)
    }
    loadFromSupabase().catch((error: unknown) => {
      if (!active) return
      setConnectionError(error instanceof Error ? error.message : 'Terjadi kesalahan saat memuat data Supabase.')
      setReady(true)
    })
    return () => { active = false }
  }, [authUser, authLoading])

  useEffect(() => {
    if (view !== 'revision-archives' || profile?.role !== 'admin' || !supabase) return
    let active = true
    setRevisionArchivesLoading(true)
    setRevisionArchivesError('')
    const loadRevisionArchives = async () => {
      try {
        const { data: rows, error } = await supabase!.from('submission_revision_archives').select('*').order('archived_at', { ascending: false })
        if (!active) return
        if (error) {
          setRevisionArchivesError(`Arsip revisi gagal dimuat: ${error.message}. Pastikan migration 0019 sudah dijalankan.`)
        } else {
          setRevisionArchives((rows ?? []) as SubmissionRevisionArchive[])
        }
      } catch (error: unknown) {
        if (!active) return
        setRevisionArchivesError(`Arsip revisi gagal dimuat: ${error instanceof Error ? error.message : 'Terjadi kesalahan koneksi.'}`)
      } finally {
        if (active) setRevisionArchivesLoading(false)
      }
    }
    void loadRevisionArchives()
    return () => { active = false }
  }, [view, profile?.role])

  useEffect(() => {
    if (!supabase || !ready || !profile || !['sarpras', 'kepsek', 'admin'].includes(profile.role)) return
    let active = true
    const refreshProcurementNotices = async () => {
      const { data: rows, error } = await supabase!.from('inventory_procurement_requests').select('*').order('created_at', { ascending: false })
      if (!active || error || !rows) return
      setProcurementRequests(rows.map((request) => ({
        id: request.id, itemId: request.item_id, requestedBy: request.requested_by,
        requestedQuantity: request.requested_quantity, stockAtRequest: request.stock_at_request,
        minimumStockAtRequest: request.minimum_stock_at_request, reason: request.reason,
        status: request.status as ProcurementRequest['status'], decisionNote: request.decision_note,
        receivedQuantity: request.received_quantity, revisionDeclinedAt: request.revision_declined_at ?? null,
        createdAt: request.created_at, updatedAt: request.updated_at,
        isArchived: request.is_archived ?? false, archivedAt: request.archived_at ?? null, archiveReason: request.archive_reason ?? null,
      })))
    }
    void refreshProcurementNotices()
    const interval = window.setInterval(refreshProcurementNotices, 30000)
    return () => { active = false; window.clearInterval(interval) }
  }, [profile?.role, ready])

  useEffect(() => {
    if (!supabase || !ready || !profile || !['sarpras', 'kepsek', 'admin'].includes(profile.role)) return
    let active = true
    const refreshLoanQueue = async () => {
      const { data: rows, error } = await supabase!.from('room_item_loans').select('*').order('created_at', { ascending: false })
      if (!active || error || !rows) return
      const refreshedLoans = await Promise.all(rows.map(async (loan) => {
        const returnPhotoPaths: string[] = Array.isArray(loan.return_photo_urls) ? loan.return_photo_urls : []
        const returnPhotos = (await Promise.all(returnPhotoPaths.map(async (path, index) => {
          const { data: signed } = await supabase!.storage.from('loan-return-photos').createSignedUrl(path, 3600)
          return signed?.signedUrl ? { path, url: signed.signedUrl, name: `Bukti pengembalian ${index + 1}` } : null
        }))).filter((photo): photo is DamagePhoto => photo !== null)
        return {
          id: loan.id, itemId: loan.item_id, sourceRoomId: loan.source_room_id, destinationRoomId: loan.destination_room_id,
          requestedBy: loan.requested_by, requesterName: loan.requested_by === authUser?.id ? profile.fullName : 'Guru',
          quantity: loan.quantity, reason: loan.reason, expectedReturnDate: loan.expected_return_date,
          status: loan.status as LoanStatus, decisionNote: loan.decision_note,
          sarprasReport: loan.sarpras_report ?? null, sarprasReportPath: loan.sarpras_report_path ?? null,
          revisionDeclinedAt: loan.revision_declined_at ?? null, createdAt: loan.created_at,
          returnedAt: loan.returned_at ?? null, returnSubmittedAt: loan.return_submitted_at ?? null,
          rejectionStage: loan.rejection_stage as LoanStatus | null,
          returnPhotoPaths, returnPhotos,
          isArchived: loan.is_archived ?? false, archivedAt: loan.archived_at ?? null, archiveReason: loan.archive_reason ?? null,
        }
      }))
      if (active) setItemLoans(refreshedLoans)
    }
    void refreshLoanQueue()
    const interval = window.setInterval(refreshLoanQueue, 30000)
    return () => { active = false; window.clearInterval(interval) }
  }, [authUser?.id, profile, ready])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3200)
    return () => window.clearTimeout(timeout)
  }, [notice])

  useEffect(() => {
    if (!openDocument) return
    const dialog = document.querySelector('.document-dialog')
    const focusable = Array.from(dialog?.querySelectorAll<HTMLElement>('button, iframe, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])
    focusable[0]?.focus()

    function keepFocusInDialog(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpenDocument(null)
        return
      }
      if (event.key !== 'Tab' || focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    window.addEventListener('keydown', keepFocusInDialog)
    return () => {
      window.removeEventListener('keydown', keepFocusInDialog)
      previousFocus.current?.focus()
      previousFocus.current = null
    }
  }, [openDocument])

  useEffect(() => {
    setPhotoPan({ x: 0, y: 0 })
    setPhotoDragging(false)
    photoDragOrigin.current = null
  }, [openPhoto?.name, openPhoto?.index])

  useEffect(() => {
    if (photoZoom === 1) {
      setPhotoPan({ x: 0, y: 0 })
      setPhotoDragging(false)
      photoDragOrigin.current = null
    }
  }, [photoZoom])

  useEffect(() => {
    if (!openPhoto) return
    const closeButton = document.querySelector<HTMLElement>('.photo-dialog-close')
    const photoCount = openPhoto.photos.length
    closeButton?.focus()
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenPhoto(null)
      if (event.key === 'ArrowLeft' && photoCount > 1) {
        setOpenPhoto((current) => current ? { ...current, index: (current.index - 1 + current.photos.length) % current.photos.length } : current)
        setPhotoZoom(1)
      }
      if (event.key === 'ArrowRight' && photoCount > 1) {
        setOpenPhoto((current) => current ? { ...current, index: (current.index + 1) % current.photos.length } : current)
        setPhotoZoom(1)
      }
      if (event.key === 'Tab') {
        const dialog = document.querySelector('.photo-dialog')
        const focusable = Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last?.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first?.focus()
        }
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      window.removeEventListener('keydown', closeOnEscape)
      previousFocus.current?.focus()
      previousFocus.current = null
    }
  }, [openPhoto?.name, openPhoto?.photos.length])

  useEffect(() => {
    if (!recommendationDraft) return
    const dialog = document.querySelector('.recommendation-dialog')
    const getFocusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled)') ?? [])
    getFocusable()[0]?.focus()
    function keepReportFocus(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (!recommendationSubmitting) setRecommendationDraft(null)
        return
      }
      if (event.key !== 'Tab') return
      const focusable = getFocusable()
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', keepReportFocus)
    return () => {
      window.removeEventListener('keydown', keepReportFocus)
      previousFocus.current?.focus()
      previousFocus.current = null
    }
  }, [recommendationDraft, recommendationSubmitting])

  useEffect(() => () => {
    if (openDocument) URL.revokeObjectURL(openDocument.url)
  }, [openDocument])

  const role = data.role
  const noticeIsError = /gagal|tidak dapat|belum dapat|tidak bisa|sudah dipakai|terpakai|terisi|berbenturan|tidak disimpan|tidak ditemukan|akses ditolak|hanya admin|harus|wajib|lengkapi|\bpilih\b|\bisi\b|masukkan|lampirkan|melebihi|bertabrakan|tidak valid|bukan .*valid|maksimal|tidak tersedia|belum berhasil|tidak terhapus/i.test(notice)
  const reviewLabel = role === 'sarpras'
    ? 'Tinjauan Wakasek Sarpras'
    : role === 'kepsek' ? 'Persetujuan Kepala Sekolah' : 'Perlu ditinjau'
  const navItems = NAVIGATION.filter((item) => item.roles.includes(role)).map((item) =>
    item.id === 'reviews' ? { ...item, label: reviewLabel } : item,
  )
  const currentView = NAVIGATION.find((item) => item.id === view)
  const activeRoom = data.rooms.find((room) => room.id === bookingRoom)
  const bookableRooms = data.rooms.filter((room) => !room.isArchived && room.status === 'tersedia')
  const currentTickets = data.tickets
  const currentBookings = data.bookings

  const pendingTickets = data.tickets.filter((ticket) => !['selesai', 'ditolak'].includes(ticket.status))
  const pendingBookings = data.bookings.filter((booking) => ['diajukan_sarpras', 'menunggu_kepsek'].includes(booking.status))
  const sarprasActionLoanStatuses: LoanStatus[] = ['diajukan', 'verifikasi_sarpras', 'disetujui', 'menunggu_verifikasi_kembali']
  const pendingLoanCount = role === 'sarpras'
    ? itemLoans.filter((loan) => sarprasActionLoanStatuses.includes(loan.status)).length
    : role === 'kepsek'
      ? itemLoans.filter((loan) => loan.status === 'menunggu_kepsek').length
      : role === 'guru' ? itemLoans.filter((loan) => loan.requestedBy === authUser?.id && (
        loan.status === 'dipinjam'
        || (loan.status === 'ditolak' && !loan.revisionDeclinedAt && withinRevisionWindow(loan.createdAt, loan.revisionDeclinedAt)
          && inventoryItems.some((item) => item.id === loan.itemId)
          && data.rooms.some((room) => room.id === loan.sourceRoomId)
          && data.rooms.some((room) => room.id === loan.destinationRoomId))
      )).length : 0
  const ticketActionCount = role === 'sarpras'
    ? data.tickets.filter((ticket) => ['diajukan', 'verifikasi_sarpras', 'verifikasi_lapangan', 'proses_perbaikan'].includes(ticket.status)).length
    : role === 'kepsek'
      ? data.tickets.filter((ticket) => ticket.status === 'menunggu_kepsek').length
      : role === 'guru' ? data.tickets.filter((ticket) => ticket.requesterId === authUser?.id && ticket.status === 'ditolak'
        && ticket.roomId !== null && !ticket.isArchived && !ticket.revisionDeclinedAt && withinRevisionWindow(ticket.createdAt, ticket.revisionDeclinedAt)).length : 0
  const bookingActionCount = role === 'sarpras'
    ? data.bookings.filter((booking) => booking.status === 'diajukan_sarpras').length
    : role === 'kepsek'
      ? data.bookings.filter((booking) => booking.status === 'menunggu_kepsek').length
      : role === 'guru' ? data.bookings.filter((booking) => booking.requesterId === authUser?.id && (
        ['diajukan_sarpras', 'menunggu_kepsek'].includes(booking.status)
        || (booking.status === 'ditolak' && !booking.revisionDeclinedAt && withinRevisionWindow(booking.createdAt, booking.revisionDeclinedAt)
          && data.rooms.some((room) => room.id === booking.roomId))
      )).length : 0
  const reviewCount = role === 'sarpras'
    ? ticketActionCount + bookingActionCount + procurementRequests.filter((request) => request.status === 'disetujui' && request.receivedQuantity === null).length
    : role === 'kepsek' ? ticketActionCount + bookingActionCount + procurementRequests.filter((request) => request.status === 'menunggu_kepsek').length : 0

  const slotRows = useMemo(() => {
    const rows: { start: string; end: string; blocked: boolean; manualOccupancy: boolean; approvedBooking: boolean }[] = []
    const activeBookings = data.bookings.filter((booking) =>
      booking.roomId === bookingRoom && booking.date === bookingDate && ACTIVE_BOOKING_STATUSES.has(booking.status),
    )
    for (let minute = SCHOOL_START_MINUTE; minute < SCHOOL_END_MINUTE; minute += SCHEDULE_STEP_MINUTES) {
      const endMinute = Math.min(minute + SCHEDULE_STEP_MINUTES, SCHOOL_END_MINUTE)
      const start = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`
      const end = `${String(Math.floor(endMinute / 60)).padStart(2, '0')}:${String(endMinute % 60).padStart(2, '0')}`
      const selectedRoom = data.rooms.find((room) => room.id === bookingRoom)
      const manualOccupancy = selectedRoom ? roomOccupancyOverlaps(selectedRoom, bookingDate, start, end) : false
      const booked = activeBookings.some((booking) => overlaps(start, end, booking.start, booking.end))
      const approvedBooking = activeBookings.some((booking) => booking.status === 'disetujui' && overlaps(start, end, booking.start, booking.end))
      rows.push({ start, end, blocked: manualOccupancy || booked, manualOccupancy, approvedBooking })
    }
    return rows
  }, [data.bookings, data.rooms, bookingDate, bookingRoom])

  function announce(message: string) {
    setNotice(message)
  }

  function changeView(nextView: View) {
    setView(nextView)
    setMobileNavOpen(false)
  }

  async function signOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setData({ role: 'guru', rooms: [], tickets: [], bookings: [], accounts: [] })
    setInventoryItems([])
    setView('dashboard')
  }

  async function updateAccount(accountId: string, role: Role) {
    if (!supabase) return
    const { error } = await supabase.from('profiles').update({ role, updated_at: new Date().toISOString() }).eq('id', accountId)
    if (error) {
      announce(formatActionError(error, 'Perubahan peran akun gagal disimpan. Coba lagi.'))
      return
    }
    setData((previous) => ({ ...previous, accounts: previous.accounts.map((account) => account.id === accountId ? { ...account, role } : account) }))
    announce('Peran akun berhasil diperbarui.')
  }

  async function setAccountApproval(accountId: string, approvalStatus: AccountApprovalStatus) {
    if (!supabase) return
    const account = data.accounts.find((item) => item.id === accountId)
    if (!account) return
    const values = approvalStatus === 'approved'
      ? { role: account.requestedRole, approval_status: approvalStatus, is_active: true, updated_at: new Date().toISOString() }
      : { approval_status: approvalStatus, is_active: false, updated_at: new Date().toISOString() }
    const { error } = await supabase.from('profiles').update(values).eq('id', accountId)
    if (error) {
      announce(formatActionError(error, 'Persetujuan akun gagal disimpan. Coba lagi.'))
      return
    }
    setData((previous) => ({ ...previous, accounts: previous.accounts.map((item) => item.id === accountId ? { ...item, role: approvalStatus === 'approved' ? item.requestedRole : item.role, approvalStatus, isActive: approvalStatus === 'approved' } : item) }))
    announce(approvalStatus === 'approved' ? 'Akun disetujui dan diaktifkan.' : 'Pendaftaran akun ditolak.')
  }

  async function toggleAccount(accountId: string) {
    if (!supabase) return
    const account = data.accounts.find((item) => item.id === accountId)
    if (!account || account.approvalStatus !== 'approved') return
    const isActive = !account.isActive
    const { error } = await supabase.from('profiles').update({ is_active: isActive, updated_at: new Date().toISOString() }).eq('id', accountId)
    if (error) {
      announce(formatActionError(error, 'Status aktif akun gagal diperbarui. Coba lagi.'))
      return
    }
    setData((previous) => ({ ...previous, accounts: previous.accounts.map((item) => item.id === accountId ? { ...item, isActive } : item) }))
    announce('Status akun berhasil diperbarui.')
  }

  async function requestAccountDeletion(accountId: string): Promise<string | null> {
    if (!supabase) return 'Koneksi Supabase belum tersedia.'
    const { error } = await supabase.functions.invoke('super-action', { body: { userId: accountId } })
    if (!error) return null

    let message = error.message
    if ('context' in error && error.context instanceof Response) {
      const body: unknown = await error.context.clone().json().catch(() => null)
      if (body && typeof body === 'object' && 'message' in body && typeof body.message === 'string') {
        message = body.message
      }
    }
    if (message.includes('Failed to send') && message.includes('Edge Function')) {
      return 'Tidak dapat menghubungi fungsi penghapusan akun. Pastikan fungsi super-action sudah aktif di Supabase.'
    }
    return message
  }

  async function rejectAccount(accountId: string) {
    if (!profile) return
    const account = data.accounts.find((item) => item.id === accountId)
    if (!account) return
    if (account.id === profile.id || account.role === 'admin') {
      announce('Akun Admin tidak dapat dihapus dari menu ini.')
      return
    }
    if (!await dialogs.confirm(`Tolak pendaftaran ${account.fullName}? Akun dan profilnya akan dihapus permanen.`)) return

    const error = await requestAccountDeletion(accountId)
    if (error) {
      announce('Pendaftaran belum dapat ditolak karena akun gagal dihapus. Coba lagi atau hubungi Admin jika masalah berlanjut.')
      return
    }
    setData((previous) => ({ ...previous, accounts: previous.accounts.filter((item) => item.id !== accountId) }))
    announce(`Pendaftaran ${account.fullName} ditolak dan akun dihapus permanen.`)
  }

  async function deleteAccount(accountId: string) {
    if (!profile) return
    const account = data.accounts.find((item) => item.id === accountId)
    if (!account) return
    if (account.id === profile.id || account.role === 'admin') {
      announce('Akun Admin tidak dapat dihapus dari menu ini.')
      return
    }
    if (!await dialogs.confirm(`Hapus akun ${account.fullName} (${account.email}) secara permanen? Akun dengan riwayat booking atau laporan tidak dapat dihapus.`)) return

    const error = await requestAccountDeletion(accountId)
    if (error) {
      announce('Akun gagal dihapus. Coba lagi atau hubungi Admin jika masalah berlanjut.')
      return
    }

    setData((previous) => ({ ...previous, accounts: previous.accounts.filter((item) => item.id !== accountId) }))
    announce(`Akun ${account.fullName} berhasil dihapus.`)
  }

  async function addInventoryItem(roomId: string, name: string, quantity: number) {
    if (!supabase || !profile || !['admin', 'sarpras'].includes(profile.role)) return false
    const { data: saved, error } = await supabase.from('room_inventory_items')
      .insert({ room_id: roomId, name, quantity })
      .select('*')
      .single()
    if (error || !saved) {
      announce(error ? formatActionError(error, 'Barang gagal ditambahkan. Periksa nama barang dan ruangan.') : 'Ruangan tidak ditemukan. Muat ulang daftar ruangan lalu coba lagi.')
      return false
    }
    setInventoryItems((previous) => [...previous, {
      id: saved.id, roomId: saved.room_id, name: saved.name, quantity: saved.quantity,
      currentQuantity: currentInventoryQuantity(saved.quantity, saved.active_damaged_quantity, saved.active_loaned_quantity ?? 0),
      activeDamagedQuantity: saved.active_damaged_quantity, activeLoanedQuantity: saved.active_loaned_quantity ?? 0,
      minimumStock: saved.minimum_stock ?? 0, isActive: saved.is_active,
    }].sort((a, b) => a.name.localeCompare(b.name)))
    announce('Barang ditambahkan ke dataset Supabase.')
    return true
  }

  async function saveInventoryStockSettings(itemId: string, quantity: number, minimumStock: number) {
    if (!supabase || !profile || !['admin', 'sarpras'].includes(profile.role)) return false
    const current = inventoryItems.find((item) => item.id === itemId)
    if (!current) return false
    const quantityChanged = quantity !== current.quantity
    const minimumChanged = minimumStock !== current.minimumStock
    if (!quantityChanged && !minimumChanged) return false
    const reason = (await dialogs.prompt({
      title: 'Alasan perubahan pengaturan stok',
      message: 'Perubahan Qty awal dan/atau batas minimum akan masuk ke riwayat. Tuliskan alasan minimal 5 karakter.',
      inputLabel: 'Alasan perubahan, minimal 5 karakter',
      minLength: 5,
      minLengthMessage: 'Pengaturan stok belum disimpan. Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false

    const { data: saved, error } = await supabase.rpc('save_inventory_stock_settings', {
      p_item_id: itemId,
      p_quantity: quantity,
      p_minimum_stock: minimumStock,
      p_reason: reason,
    })
    if (error || !saved) {
      announce(error ? formatActionError(error, 'Pengaturan stok gagal disimpan. Pastikan migration 0024 sudah dijalankan.') : 'Pengaturan stok tidak tersimpan.')
      return false
    }

    const historyRow = saved as Record<string, unknown>
    setInventoryItems((previous) => previous.map((item) => item.id === itemId ? {
      ...item,
      quantity: Number(historyRow.quantity_after),
      currentQuantity: currentInventoryQuantity(Number(historyRow.quantity_after), item.activeDamagedQuantity, item.activeLoanedQuantity),
      minimumStock: Number(historyRow.minimum_stock_after),
    } : item))
    setInventoryStockHistory((previous) => [{
      id: Number(historyRow.id), itemId: String(historyRow.item_id), itemName: String(historyRow.item_name),
      quantityBefore: Number(historyRow.quantity_before), quantityAfter: Number(historyRow.quantity_after),
      minimumStockBefore: Number(historyRow.minimum_stock_before), minimumStockAfter: Number(historyRow.minimum_stock_after),
      reason: String(historyRow.reason), actorId: typeof historyRow.actor_id === 'string' ? historyRow.actor_id : null,
      actorName: String(historyRow.actor_name), actorRole: historyRow.actor_role as InventoryStockHistory['actorRole'],
      occurredAt: String(historyRow.occurred_at), isArchived: Boolean(historyRow.is_archived),
      archivedAt: typeof historyRow.archived_at === 'string' ? historyRow.archived_at : null,
      archivedBy: typeof historyRow.archived_by === 'string' ? historyRow.archived_by : null,
      archiveReason: typeof historyRow.archive_reason === 'string' ? historyRow.archive_reason : null,
    }, ...previous])
    announce(quantityChanged && minimumChanged
      ? 'Qty awal dan batas minimum stok disimpan.'
      : quantityChanged ? 'Qty awal berhasil disimpan.' : 'Batas minimum stok disimpan.')
    return true
  }

  async function archiveInventoryItem(itemId: string) {
    if (!supabase || !profile || !['admin', 'sarpras'].includes(profile.role)) return false
    const { data: archived, error } = await supabase.from('room_inventory_items')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', itemId)
      .select('id')
      .maybeSingle()
    if (error || !archived) {
      announce(error ? formatActionError(error, 'Barang tidak dapat dihapus. Pastikan tidak ada laporan kerusakan yang masih aktif.') : 'Barang tidak ditemukan atau masih memiliki laporan kerusakan aktif.')
      return false
    }
    setInventoryItems((previous) => previous.filter((item) => item.id !== itemId))
    announce('Barang dihapus dari dataset aktif.')
    return true
  }

  async function setTicketArchived(ticketId: string, archive: boolean) {
    if (!supabase || !profile || !['admin', 'sarpras'].includes(profile.role)) return
    const reason = archive ? (await dialogs.prompt({ title: 'Arsipkan laporan', message: 'Tuliskan alasan pengarsipan laporan.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Pengarsipan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim() : null
    if (archive && (!reason || reason.length < 5)) return
    const { data: updated, error } = await supabase.rpc('archive_damage_ticket', {
      p_ticket_id: ticketId, p_archive: archive, p_reason: reason ?? null,
    })
    if (error || !updated) { announce(error ? formatActionError(error, 'Status arsip gagal diperbarui.') : 'Laporan tidak ditemukan.'); return }
    setData((previous) => ({ ...previous, tickets: previous.tickets.map((ticket) => ticket.id === ticketId ? { ...ticket, isArchived: archive } : ticket) }))
    const { data: audit } = await supabase.from('damage_ticket_audit').select('id,ticket_id,ticket_number,action,actor_role,reason,occurred_at').eq('ticket_id', ticketId).order('occurred_at', { ascending: false })
    if (audit) setTicketAudit((previous) => [...(audit as TicketAuditEntry[]), ...previous.filter((entry) => entry.ticket_id !== ticketId)])
    announce(archive ? 'Laporan diarsipkan. Riwayat dan bukti tetap tersimpan.' : 'Laporan dipulihkan dari arsip.')
  }

  async function archiveWorkflowHistory(kind: Exclude<ManagedHistoryKind, 'revision_archive'>, recordId: string, archive: boolean) {
    if (!supabase || !profile || !['sarpras', 'admin'].includes(profile.role)) return
    const reason = (await dialogs.prompt({
      title: archive ? 'Arsipkan riwayat' : 'Pulihkan riwayat',
      message: archive ? 'Tuliskan alasan pengarsipan.' : 'Tuliskan alasan pemulihan dari arsip.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const { data: updated, error } = await supabase.rpc('archive_workflow_history', {
      p_entity_kind: kind, p_record_id: recordId, p_archive: archive, p_reason: reason,
    })
    if (error || !updated) {
      announce(error ? formatActionError(error, 'Status arsip gagal diperbarui.') : 'Riwayat tidak ditemukan.')
      return
    }
    const metadata = { isArchived: archive, archivedAt: archive ? new Date().toISOString() : null, archiveReason: archive ? reason : null }
    if (kind === 'booking') setData((previous) => ({ ...previous, bookings: previous.bookings.map((row) => row.id === recordId ? { ...row, ...metadata } : row) }))
    if (kind === 'loan') setItemLoans((previous) => previous.map((row) => row.id === recordId ? { ...row, ...metadata } : row))
    if (kind === 'procurement') setProcurementRequests((previous) => previous.map((row) => row.id === recordId ? { ...row, ...metadata } : row))
    announce(archive ? 'Riwayat diarsipkan.' : 'Riwayat dipulihkan dari arsip.')
  }

  async function deleteArchivedHistory(kind: ManagedHistoryKind, recordIds: string[]) {
    if (!supabase || profile?.role !== 'admin' || recordIds.length === 0) return false
    const reason = (await dialogs.prompt({
      title: 'Hapus riwayat permanen',
      message: 'Penghapusan permanen akan dicatat di log audit. Tuliskan alasan yang dapat ditinjau kembali.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Penghapusan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const confirmation = await dialogs.prompt({
      title: 'Konfirmasi penghapusan permanen',
      message: `Data terpilih: ${recordIds.length}. Ketik DELETE persis untuk melanjutkan.`,
      inputLabel: 'Ketik DELETE', minLength: 6,
      minLengthMessage: 'Ketik DELETE persis untuk mengonfirmasi.',
    })
    if (confirmation !== 'DELETE') {
      announce('Penghapusan dibatalkan. Konfirmasi harus persis DELETE.')
      return false
    }
    const { data: deletedRows, error } = await supabase.rpc('admin_delete_archived_history', {
      p_entity_kind: kind, p_record_ids: recordIds, p_reason: reason, p_confirmation: confirmation,
    })
    if (error || !deletedRows) {
      announce(error ? formatActionError(error, 'Riwayat gagal dihapus.') : 'Supabase tidak mengonfirmasi penghapusan.')
      return false
    }
    if (kind === 'booking') setData((previous) => ({ ...previous, bookings: previous.bookings.filter((row) => !recordIds.includes(row.id)) }))
    if (kind === 'loan') setItemLoans((previous) => previous.filter((row) => !recordIds.includes(row.id)))
    if (kind === 'procurement') setProcurementRequests((previous) => previous.filter((row) => !recordIds.includes(row.id)))
    if (kind === 'revision_archive') {
      setRevisionArchives((previous) => previous.filter((row) => !recordIds.includes(String(row.id))))
    }
    const cleanupErrors: string[] = []
    for (const row of deletedRows as { cleanup_files?: ({ bucket: string; path: string } | null)[] | null }[]) {
      const files = (row.cleanup_files ?? []).filter((file): file is { bucket: string; path: string } =>
        file !== null && typeof file.bucket === 'string' && typeof file.path === 'string' && file.bucket.length > 0 && file.path.length > 0,
      )
      for (const bucket of [...new Set(files.map((file) => file.bucket))]) {
        const paths = files.filter((file) => file.bucket === bucket).map((file) => file.path)
        if (!paths.length) continue
        try {
          const { error: cleanupError } = await supabase.storage.from(bucket).remove(paths)
          if (cleanupError) cleanupErrors.push(`${bucket}: ${cleanupError.message}`)
        } catch (cleanupError) {
          cleanupErrors.push(`${bucket}: ${cleanupError instanceof Error ? cleanupError.message : 'Gagal menghapus file Storage.'}`)
        }
      }
    }
    if (kind === 'revision_archive') {
      const { data: rows, error: loadError } = await supabase.from('submission_revision_archives').select('*').order('archived_at', { ascending: false })
      if (!loadError && rows) setRevisionArchives(rows as SubmissionRevisionArchive[])
    }
    announce(cleanupErrors.length
      ? `${deletedRows.length} data dihapus dan dicatat. Sebagian file Storage gagal dibersihkan: ${cleanupErrors.join('; ')}`
      : `${deletedRows.length} data dihapus permanen dan dicatat di log audit.`)
    return true
  }

  async function archiveInventoryStockHistory(historyId: number, archive: boolean) {
    if (!supabase || !profile || !['sarpras', 'admin'].includes(profile.role)) return false
    const reason = (await dialogs.prompt({
      title: archive ? 'Arsipkan riwayat perubahan stok' : 'Pulihkan riwayat perubahan stok',
      message: archive ? 'Tuliskan alasan pengarsipan.' : 'Tuliskan alasan pemulihan dari arsip.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan harus berisi minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const { data: saved, error } = await supabase.rpc('archive_inventory_stock_history', {
      p_history_id: historyId, p_archive: archive, p_reason: reason,
    })
    if (error || !saved) {
      announce(error ? formatActionError(error, 'Status arsip riwayat stok gagal diperbarui.') : 'Riwayat stok tidak ditemukan.')
      return false
    }
    setInventoryStockHistory((previous) => previous.map((entry) => entry.id === historyId ? {
      ...entry, isArchived: archive, archivedAt: archive ? String(saved.archived_at) : null,
      archivedBy: archive && typeof saved.archived_by === 'string' ? saved.archived_by : null,
      archiveReason: archive ? reason : null,
    } : entry))
    announce(archive ? 'Riwayat perubahan stok diarsipkan.' : 'Riwayat perubahan stok dipulihkan.')
    return true
  }

  async function deleteInventoryStockHistory(historyId: number) {
    if (!supabase || profile?.role !== 'admin') return false
    const reason = (await dialogs.prompt({
      title: 'Hapus riwayat stok permanen',
      message: 'Penghapusan akan dicatat di log audit. Tuliskan alasan minimal 5 karakter.',
      inputLabel: 'Alasan penghapusan', minLength: 5,
      minLengthMessage: 'Alasan penghapusan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return false
    const confirmation = await dialogs.prompt({
      title: 'Konfirmasi penghapusan permanen',
      message: 'Ketik DELETE persis untuk menghapus riwayat ini.',
      inputLabel: 'Ketik DELETE', minLength: 6,
      minLengthMessage: 'Ketik DELETE persis untuk mengonfirmasi.',
    })
    if (confirmation !== 'DELETE') {
      announce('Penghapusan dibatalkan. Konfirmasi harus persis DELETE.')
      return false
    }
    const { data: deletedId, error } = await supabase.rpc('admin_delete_inventory_stock_history', {
      p_history_id: historyId, p_reason: reason, p_confirmation: confirmation,
    })
    if (error || deletedId === null) {
      announce(error ? formatActionError(error, 'Riwayat stok gagal dihapus.') : 'Supabase tidak mengonfirmasi penghapusan.')
      return false
    }
    setInventoryStockHistory((previous) => previous.filter((entry) => entry.id !== historyId))
    announce('Riwayat perubahan stok dihapus permanen dan dicatat di log audit.')
    return true
  }

  async function submitProcurement(item: InventoryItem, requestedQuantity: number, reason: string) {
    if (!supabase || !profile) return false
    const { data: saved, error } = await supabase.from('inventory_procurement_requests').insert({
      item_id: item.id, requested_by: profile.id, requested_quantity: requestedQuantity,
      stock_at_request: item.currentQuantity, minimum_stock_at_request: item.minimumStock, reason,
    }).select('*').single()
    if (error || !saved) { announce(formatActionError(error ?? {}, 'Rekomendasi pengadaan gagal dikirim.')); return false }
    setProcurementRequests((previous) => [{ id: saved.id, itemId: saved.item_id, requestedBy: saved.requested_by,
      requestedQuantity: saved.requested_quantity, stockAtRequest: saved.stock_at_request,
      minimumStockAtRequest: saved.minimum_stock_at_request, reason: saved.reason,
      status: saved.status, decisionNote: saved.decision_note, receivedQuantity: saved.received_quantity,
      revisionDeclinedAt: saved.revision_declined_at ?? null, createdAt: saved.created_at, updatedAt: saved.updated_at }, ...previous])
    announce('Rekomendasi pengadaan dikirim kepada Kepala Sekolah.')
    return true
  }

  async function reviewProcurement(id: string, approve: boolean) {
    if (!supabase) return
    const note = approve ? null : (await dialogs.prompt({ title: 'Tolak rekomendasi pengadaan', message: 'Tuliskan alasan penolakan.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penolakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim()
    if (!approve && (!note || note.length < 5)) return
    const { data: updated, error } = await supabase.rpc('review_inventory_procurement', { p_request_id: id, p_approve: approve, p_note: note ?? null })
    if (error || !updated) { announce(formatActionError(error ?? {}, 'Keputusan pengadaan gagal disimpan.')); return }
    setProcurementRequests((previous) => previous.map((request) => request.id === id ? { ...request, status: updated.status, decisionNote: updated.decision_note, updatedAt: updated.updated_at } : request))
    announce(approve ? 'Rekomendasi disetujui.' : 'Rekomendasi ditolak.')
  }

  async function completeProcurement(id: string, quantity: number) {
    if (!supabase) return
    const { data: updated, error } = await supabase.rpc('complete_inventory_procurement', { p_request_id: id, p_received_quantity: quantity })
    if (error || !updated) { announce(formatActionError(error ?? {}, 'Penerimaan barang gagal dicatat.')); return }
    setProcurementRequests((previous) => previous.map((request) => request.id === id ? { ...request, status: updated.status, receivedQuantity: updated.received_quantity } : request))
    const { data: rows } = await supabase.from('room_inventory_items').select('*').eq('is_active', true).order('name')
    if (rows) setInventoryItems(rows.map((item) => ({ id: item.id, roomId: item.room_id, name: item.name, quantity: item.quantity,
      currentQuantity: currentInventoryQuantity(item.quantity, item.active_damaged_quantity, item.active_loaned_quantity ?? 0),
      activeDamagedQuantity: item.active_damaged_quantity, activeLoanedQuantity: item.active_loaned_quantity ?? 0,
      minimumStock: item.minimum_stock ?? 0, isActive: item.is_active })))
    const { data: historyRows, error: historyError } = await supabase.from('inventory_stock_history').select('*').order('occurred_at', { ascending: false })
    if (historyRows) {
      setInventoryStockHistory(historyRows.map((row) => ({
        id: row.id, itemId: row.item_id, itemName: row.item_name,
        quantityBefore: row.quantity_before, quantityAfter: row.quantity_after,
        minimumStockBefore: row.minimum_stock_before, minimumStockAfter: row.minimum_stock_after,
        reason: row.reason, actorId: row.actor_id, actorName: row.actor_name, actorRole: row.actor_role,
        occurredAt: row.occurred_at, isArchived: row.is_archived, archivedAt: row.archived_at,
        archivedBy: row.archived_by, archiveReason: row.archive_reason,
      })) as InventoryStockHistory[])
    }
    if (historyError) setInventoryStockHistoryError('Riwayat perubahan stok belum dapat diperbarui.')
    announce('Barang diterima dan stok diperbarui.')
  }

  async function handleSubmissionRevision(target: RevisionTarget, action: 'decline' | 'revise', values: RevisionValues = {}, files: RevisionFiles = { bookingLetter: null, photos: [] }) {
    if (!supabase || !authUser || !profile) return false
    if (action === 'decline' && !await dialogs.confirm('Pilih Tidak revisi? Pilihan ini menutup kesempatan revisi untuk pengajuan ini.')) return false
    const uploadedPaths: string[] = []
    const payload: Record<string, unknown> = { ...values }

    if (action === 'revise' && target.kind === 'booking' && files.bookingLetter) {
      const file = files.bookingLetter
      if ((file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) || file.size > 8 * 1024 * 1024) {
        announce('Surat booking revisi harus berupa PDF maksimal 8 MB.')
        return false
      }
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const path = `${authUser.id}/${target.record.id}__revisi-${newId()}-${safeName}`
      const result = await supabase.storage.from('booking-letters').upload(path, file, { contentType: 'application/pdf', upsert: false })
      if (result.error) { announce(formatActionError(result.error, 'Surat booking revisi gagal diunggah.')); return false }
      uploadedPaths.push(path)
      payload.letter_path = path
    }

    if (action === 'revise' && target.kind === 'ticket' && files.photos.length > 0) {
      const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
      if (files.photos.some((file) => !allowedTypes.has(file.type) || file.size > 3 * 1024 * 1024)) {
        announce('Foto revisi harus JPG, PNG, WebP, atau GIF dan maksimal 3 MB per foto.')
        return false
      }
      const nextPaths: string[] = []
      for (const [index, file] of files.photos.entries()) {
        const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
        const path = `${authUser.id}/${target.record.id}-revisi-${newId()}-${index + 1}.${extension}`
        const result = await supabase.storage.from('damage-photos').upload(path, file, { upsert: false })
        if (result.error) {
          if (uploadedPaths.length > 0) await supabase.storage.from('damage-photos').remove(uploadedPaths)
          announce(formatActionError(result.error, `Foto ${file.name} gagal diunggah.`))
          return false
        }
        uploadedPaths.push(path)
        nextPaths.push(path)
      }
      payload.photo_urls = nextPaths
    }

    const { data, error } = await supabase.rpc('update_submission_revision', {
      p_kind: target.kind, p_id: target.record.id, p_action: action, p_values: payload,
    })
    if (error || !data?.row) {
      if (uploadedPaths.length > 0) {
        const bucket = target.kind === 'ticket' ? 'damage-photos' : 'booking-letters'
        await supabase.storage.from(bucket).remove(uploadedPaths)
      }
      announce(error ? formatActionError(error, 'Perubahan revisi gagal disimpan. Muat ulang riwayat lalu coba lagi.') : 'Pengajuan tidak ditemukan atau sudah tidak dapat direvisi.')
      return false
    }

    const row = data.row as Record<string, any>
    if (target.kind === 'ticket') {
      const photoPaths: string[] = Array.isArray(row.photo_urls) && row.photo_urls.length > 0 ? row.photo_urls : row.photo_url ? [row.photo_url] : []
      const photos = (await Promise.all(photoPaths.map(async (path, index) => {
        const { data: signed } = await supabase!.storage.from('damage-photos').createSignedUrl(path, 3600)
        return signed?.signedUrl ? { path, url: signed.signedUrl, name: `Foto ${index + 1}` } : null
      }))).filter((entry): entry is DamagePhoto => entry !== null)
      setData((previous) => ({ ...previous, tickets: previous.tickets.map((ticket) => ticket.id === row.id ? {
        ...ticket, title: row.title, category: row.category, description: row.description,
        damagedQuantity: row.damaged_quantity, damageSeverity: row.damage_severity as DamageSeverity | null,
        photos, status: row.status as TicketStatus, rejectionNote: row.decision_note ?? null,
        rejectionStage: row.rejection_stage as TicketStatus | null, isArchived: row.is_archived ?? false,
        revisionDeclinedAt: row.revision_declined_at ?? null,
      } : ticket) }))
    } else if (target.kind === 'booking') {
      setData((previous) => ({ ...previous, bookings: previous.bookings.map((booking) => booking.id === row.id ? {
        ...booking, date: row.booking_date, start: String(row.start_time).slice(0, 5), end: String(row.end_time).slice(0, 5),
        requestedCapacity: row.requested_capacity, purpose: row.purpose, letterId: row.letter_path,
        letterName: files.bookingLetter?.name ?? booking.letterName, status: row.status as BookingStatus,
        rejectionNote: row.sarpras_note ?? row.decision_note ?? null,
        rejectionStage: row.rejection_stage as BookingStatus | null, revisionDeclinedAt: row.revision_declined_at ?? null,
      } : booking) }))
    } else if (target.kind === 'loan') {
      setItemLoans((previous) => previous.map((loan) => loan.id === row.id ? {
        ...loan, itemId: row.item_id, sourceRoomId: row.source_room_id, destinationRoomId: row.destination_room_id,
        quantity: row.quantity, reason: row.reason, expectedReturnDate: row.expected_return_date,
        status: row.status as LoanStatus, decisionNote: row.decision_note ?? null,
        revisionDeclinedAt: row.revision_declined_at ?? null,
      } : loan))
    } else {
      setProcurementRequests((previous) => previous.map((request) => request.id === row.id ? {
        ...request, itemId: row.item_id, requestedQuantity: row.requested_quantity,
        stockAtRequest: row.stock_at_request, minimumStockAtRequest: row.minimum_stock_at_request,
        reason: row.reason, status: row.status as ProcurementRequest['status'], decisionNote: row.decision_note ?? null,
        revisionDeclinedAt: row.revision_declined_at ?? null, updatedAt: row.updated_at,
      } : request))
    }

    announce(action === 'decline' ? 'Pilihan Tidak revisi berhasil disimpan. Revisi pengajuan ditutup.' : 'Revisi berhasil disimpan. Versi sebelumnya tersimpan di arsip Admin.')
    return true
  }

  async function createLoan(values: { itemId: string; sourceRoomId: string; destinationRoomId: string; quantity: number; reason: string; expectedReturnDate: string }) {
    if (!supabase || !profile) return false
    const { data: saved, error } = await supabase.rpc('submit_room_item_loan', {
      p_item_id: values.itemId,
      p_source_room_id: values.sourceRoomId,
      p_destination_room_id: values.destinationRoomId,
      p_quantity: values.quantity,
      p_reason: values.reason,
      p_expected_return_date: values.expectedReturnDate,
    })
    if (error || !saved) { announce(formatActionError(error ?? {}, 'Pengajuan peminjaman gagal dikirim.')); return false }
    setItemLoans((previous) => [{ id: saved.id, itemId: saved.item_id, sourceRoomId: saved.source_room_id,
      destinationRoomId: saved.destination_room_id, requestedBy: saved.requested_by, requesterName: profile.fullName,
      quantity: saved.quantity, reason: saved.reason, expectedReturnDate: saved.expected_return_date,
      status: saved.status, decisionNote: saved.decision_note,
      sarprasReport: saved.sarpras_report ?? null, sarprasReportPath: saved.sarpras_report_path ?? null,
      revisionDeclinedAt: saved.revision_declined_at ?? null, createdAt: saved.created_at,
      returnedAt: saved.returned_at ?? null, returnSubmittedAt: saved.return_submitted_at ?? null }, ...previous])
    announce('Pengajuan peminjaman dikirim ke Wakasek Sarpras.')
    return true
  }

  async function transitionLoan(id: string, status: LoanStatus, returnPhotos: File[] = []): Promise<boolean> {
    if (!supabase) return false
    const client = supabase
    const note = status === 'ditolak' ? (await dialogs.prompt({ title: 'Tolak peminjaman', message: 'Tuliskan alasan penolakan.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penolakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim() : null
    if (status === 'ditolak' && (!note || note.length < 5)) return false
    const loan = itemLoans.find((entry) => entry.id === id)
    const uploadedPaths: string[] = []
    if (status === 'menunggu_verifikasi_kembali') {
      if (!loan || returnPhotos.length === 0) { announce('Lampirkan minimal satu foto bukti sebelum mengajukan pengembalian.'); return false }
      for (const [index, file] of returnPhotos.entries()) {
        if (!file.type.startsWith('image/') || file.size > 3 * 1024 * 1024) {
          if (uploadedPaths.length > 0) await client.storage.from('loan-return-photos').remove(uploadedPaths)
          announce('Setiap bukti harus berupa foto dengan ukuran maksimal 3 MB.'); return false
        }
        const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
        const path = `${authUser?.id}/${id}/${newId()}-${index + 1}.${extension}`
        const upload = await client.storage.from('loan-return-photos').upload(path, file, { contentType: file.type, upsert: false })
        if (upload.error) {
          if (uploadedPaths.length > 0) await client.storage.from('loan-return-photos').remove(uploadedPaths)
          announce(formatActionError(upload.error, `Foto ${file.name} gagal diunggah.`)); return false
        }
        uploadedPaths.push(path)
      }
    }
    const { data: updated, error } = await client.rpc('transition_room_item_loan', {
      p_loan_id: id, p_next_status: status, p_note: note ?? null, p_return_photo_urls: uploadedPaths,
    })
    if (error || !updated) {
      if (uploadedPaths.length > 0) await client.storage.from('loan-return-photos').remove(uploadedPaths)
      announce(formatActionError(error ?? {}, 'Tahap peminjaman gagal diperbarui.')); return false
    }
    const signedPhotos = await Promise.all(uploadedPaths.map(async (path, index) => {
      const { data: signed } = await client.storage.from('loan-return-photos').createSignedUrl(path, 3600)
      return signed?.signedUrl ? { path, url: signed.signedUrl, name: `Bukti pengembalian ${index + 1}` } : null
    }))
    setItemLoans((previous) => previous.map((entry) => entry.id === id ? {
      ...entry, status: updated.status, decisionNote: updated.decision_note,
      returnedAt: updated.returned_at ?? entry.returnedAt,
      returnSubmittedAt: updated.return_submitted_at ?? entry.returnSubmittedAt,
      rejectionStage: updated.rejection_stage as LoanStatus | null ?? entry.rejectionStage,
      returnPhotoPaths: uploadedPaths.length ? uploadedPaths : entry.returnPhotoPaths,
      returnPhotos: signedPhotos.filter((photo): photo is DamagePhoto => photo !== null).length ? signedPhotos.filter((photo): photo is DamagePhoto => photo !== null) : entry.returnPhotos,
      sarprasReport: updated.sarpras_report ?? entry.sarprasReport,
      sarprasReportPath: updated.sarpras_report_path ?? entry.sarprasReportPath,
    } : entry))
    const { data: rows } = await supabase.from('room_inventory_items').select('*').eq('is_active', true).order('name')
    if (rows) setInventoryItems(rows.map((item) => ({ id: item.id, roomId: item.room_id, name: item.name, quantity: item.quantity,
      currentQuantity: currentInventoryQuantity(item.quantity, item.active_damaged_quantity, item.active_loaned_quantity ?? 0),
      activeDamagedQuantity: item.active_damaged_quantity, activeLoanedQuantity: item.active_loaned_quantity ?? 0,
      minimumStock: item.minimum_stock ?? 0, isActive: item.is_active })))
    announce(`Tahap peminjaman diperbarui: ${loanStatusLabel(status)}.`)
    return true
  }

  async function submitTicket(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (photo.length === 0) {
      announce('Lampirkan minimal 1 foto dokumentasi sebelum mengirim laporan.')
      return
    }
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const title = String(form.get('title') ?? '').trim()
    const roomId = String(form.get('roomId') ?? '')
    const selectedItemId = String(form.get('inventoryItemId') ?? '')
    const isOther = selectedItemId === 'other'
    const item = isOther ? null : inventoryItems.find((candidate) => candidate.id === selectedItemId) ?? null
    const equipment = isOther ? String(form.get('otherEquipment') ?? '').trim() : item?.name ?? ''
    const description = String(form.get('description') ?? '').trim()
    const category = 'Kerusakan fasilitas'
    const damagedQuantity = Number(form.get('damagedQuantity'))
    const room = data.rooms.find((candidate) => candidate.id === roomId)
    if (!supabase || !authUser) return
    const supabaseClient = supabase
    if (!room || !title || !equipment || !description || !Number.isInteger(damagedQuantity) || damagedQuantity < 1) {
      announce('Lengkapi ruangan, barang, jumlah rusak, judul, dan deskripsi laporan.')
      return
    }
    if (!isOther) {
      const available = item?.currentQuantity ?? 0
      if (!item || item.roomId !== room.id || !item.isActive || damagedQuantity > available) {
        announce(`Jumlah melebihi stok tersedia. Sisa stok ${available} unit.`)
        return
      }
    }

    const ticketId = newId()
    const uploadedPhotoPaths: string[] = []
    for (const [index, selectedPhoto] of photo.entries()) {
      const extension = selectedPhoto.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
      const photoPath = `${authUser.id}/${ticketId}-${index + 1}.${extension}`
      const upload = await supabase.storage.from('damage-photos').upload(photoPath, selectedPhoto.file, { upsert: false })
      if (upload.error) {
        if (uploadedPhotoPaths.length > 0) await supabase.storage.from('damage-photos').remove(uploadedPhotoPaths)
        announce(formatActionError(upload.error, `Foto ${selectedPhoto.name} gagal diunggah. Periksa koneksi atau pilih foto lain.`))
        return
      }
      uploadedPhotoPaths.push(photoPath)
    }
    const { data: saved, error } = await supabase.from('damage_tickets').insert({
      reported_by: authUser.id, title, category, equipment, location: room.location, description,
      room_id: room.id, inventory_item_id: item?.id ?? null, damaged_quantity: damagedQuantity,
      photo_url: uploadedPhotoPaths[0] ?? null, photo_urls: uploadedPhotoPaths,
    }).select('*').single()
    if (error) {
      if (uploadedPhotoPaths.length > 0) await supabase.storage.from('damage-photos').remove(uploadedPhotoPaths)
      announce(formatActionError(error, 'Laporan kerusakan gagal disimpan. Periksa isian lalu coba lagi.'))
      return
    }
    const savedPhotos = (await Promise.all(uploadedPhotoPaths.map(async (path, index) => {
      const { data: signedPhoto } = await supabaseClient.storage.from('damage-photos').createSignedUrl(path, 3600)
      return signedPhoto?.signedUrl ? { path, url: signedPhoto.signedUrl, name: photo[index]?.name ?? `Foto ${index + 1}` } : null
    }))).filter((entry): entry is DamagePhoto => entry !== null)
    const ticket: Ticket = {
      id: saved.id, number: saved.ticket_number, isArchived: false, title: saved.title, category: saved.category,
      equipment: saved.equipment, location: saved.location, description: saved.description,
      roomId: saved.room_id, roomName: room.name, inventoryItemId: saved.inventory_item_id,
      damagedQuantity: saved.damaged_quantity, damageSeverity: null,
      requesterId: saved.reported_by ?? authUser.id,
      requesterName: saved.reported_by_name ?? profile?.fullName ?? 'Pengaju',
      photos: savedPhotos,
      createdAt: saved.created_at, status: saved.status as TicketStatus,
      rejectionNote: null, rejectionStage: null, sarprasReport: null, sarprasReportPath: null, revisionDeclinedAt: null,
    }
    setData((previous) => ({ ...previous, tickets: [ticket, ...previous.tickets] }))
    if (item) {
      setInventoryItems((previous) => previous.map((candidate) => candidate.id === item.id
        ? {
          ...candidate,
          activeDamagedQuantity: candidate.activeDamagedQuantity + damagedQuantity,
          currentQuantity: candidate.currentQuantity === null ? null : Math.max(0, candidate.currentQuantity - damagedQuantity),
        }
        : candidate))
    }
    formElement.reset()
    setPhoto([])
    setView('tickets')
    announce('Laporan berhasil disimpan dan dikirim ke Wakasek Sarpras.')
  }

  async function updateTicket(ticketId: string, status: TicketStatus, damageSeverity?: DamageSeverity) {
    if (!supabase || !profile) return
    const currentTicket = data.tickets.find((ticket) => ticket.id === ticketId)
    if (!currentTicket) return
    if (status === 'verifikasi_sarpras' && !damageSeverity && !currentTicket.damageSeverity) {
      announce('Pilih tingkat kerusakan sebelum memulai verifikasi.')
      return
    }
    let note: string | null = null
    if (status === 'ditolak') {
      note = (await dialogs.prompt({ title: 'Tolak laporan kerusakan', message: 'Tuliskan alasan penolakan minimal 5 karakter.', inputLabel: 'Alasan penolakan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penolakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim() ?? ''
      if (!note || note.length < 5) {
        announce('Penolakan dibatalkan. Alasan harus berisi minimal 5 karakter.')
        return
      }
    }
    const values: Record<string, string> = { status, updated_at: new Date().toISOString() }
    if (damageSeverity) values.damage_severity = damageSeverity
    if (note) {
      values.decision_note = note
      values.rejection_stage = currentTicket.status
    }
    if (profile.role === 'sarpras') {
      values.verified_by = profile.id
      if (status === 'verifikasi_lapangan') values.field_verified_at = new Date().toISOString()
    } else if (profile.role === 'kepsek') {
      values.decided_by = profile.id
    }
    if (status === 'selesai') values.completed_at = new Date().toISOString()
    const { data: updated, error } = await supabase.from('damage_tickets').update(values).eq('id', ticketId).select('id').maybeSingle()
    if (error || !updated) {
      announce(error ? formatActionError(error, 'Status laporan gagal diperbarui. Muat ulang halaman lalu coba lagi.') : 'Laporan tidak ditemukan. Muat ulang daftar lalu coba lagi.')
      return
    }
    setData((previous) => ({ ...previous, tickets: previous.tickets.map((ticket) => ticket.id === ticketId ? {
      ...ticket, status, damageSeverity: damageSeverity ?? ticket.damageSeverity,
      rejectionNote: note ?? ticket.rejectionNote,
      rejectionStage: note ? currentTicket.status : ticket.rejectionStage,
    } : ticket) }))
    const wasActive = !['selesai', 'ditolak'].includes(currentTicket.status)
    const isActive = !['selesai', 'ditolak'].includes(status)
    if (currentTicket.inventoryItemId && wasActive !== isActive) {
      const quantityChange = (isActive ? 1 : -1) * (currentTicket.damagedQuantity ?? 0)
      setInventoryItems((previous) => previous.map((item) => item.id === currentTicket.inventoryItemId
        ? {
          ...item,
          activeDamagedQuantity: Math.max(0, item.activeDamagedQuantity + quantityChange),
          currentQuantity: item.currentQuantity === null ? null : Math.max(0, item.currentQuantity - quantityChange),
        }
        : item))
    }
    const { data: auditRows } = await supabase.from('damage_ticket_audit').select('id,ticket_id,ticket_number,action,actor_role,reason,occurred_at').eq('ticket_id', ticketId).order('occurred_at', { ascending: false })
    if (auditRows) setTicketAudit((previous) => [...(auditRows as TicketAuditEntry[]), ...previous.filter((entry) => entry.ticket_id !== ticketId)])
    announce(`Status laporan disimpan: ${TICKET_LABELS[status]}.`)
  }

  async function submitBooking(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const purpose = String(form.get('purpose') ?? '').trim()
    const start = String(form.get('start') ?? '')
    const end = String(form.get('end') ?? '')
    const requestedCapacity = Number(form.get('requestedCapacity'))
    const room = data.rooms.find((item) => item.id === bookingRoom)

    if (!room || room.status !== 'tersedia') {
      announce('Pilih ruangan yang statusnya sudah dikonfirmasi Admin.')
      return
    }
    if (!bookingDate || !dateIsValid(bookingDate)) {
      announce('Pilih tanggal booking yang valid.')
      return
    }
    if (!start || !end || timeToMinutes(start) < SCHOOL_START_MINUTE || timeToMinutes(end) > SCHOOL_END_MINUTE || timeToMinutes(start) >= timeToMinutes(end)) {
      announce('Pilih waktu yang benar di antara pukul 07.00 sampai 16.00.')
      return
    }
    if (bookingDate === todayLocal() && new Date(`${bookingDate}T${start}:00`).getTime() <= Date.now()) {
      announce('Pilih waktu yang belum lewat untuk hari ini.')
      return
    }
    if (!purpose) {
      announce('Isi keperluan penggunaan ruangan.')
      return
    }
    if (!Number.isInteger(requestedCapacity) || requestedCapacity < 1 || requestedCapacity > room.capacity) {
      announce(`Masukkan kapasitas antara 1 sampai ${room.capacity} orang.`)
      return
    }
    if (roomOccupancyOverlaps(room, bookingDate, start, end)) {
      announce(`Ruangan terpakai sampai ${formatLocalDateTime(room.occupiedUntil ?? '')}. Pilih jadwal setelah waktu tersebut.`)
      return
    }
    const conflictingBooking = findBookingConflict(data.bookings, bookingRoom, bookingDate, start, end)
    if (conflictingBooking) {
      announce(`Jadwal bertabrakan dengan booking ${conflictingBooking.start} sampai ${conflictingBooking.end}. Pilih waktu lain.`)
      return
    }
    if (!bookingLetter) {
      announce('Lampirkan surat pengajuan dalam format PDF.')
      return
    }

    if (!supabase || !authUser || !profile) return
    const bookingId = newId()
    const safeFileName = bookingLetter.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const letterPath = `${authUser.id}/${bookingId}__${safeFileName}`
    setBookingSubmitting(true)
    const upload = await supabase.storage.from('booking-letters').upload(letterPath, bookingLetter, {
      contentType: 'application/pdf', upsert: false,
    })
    if (upload.error) {
      setBookingSubmitting(false)
      announce(formatActionError(upload.error, 'Surat PDF gagal diunggah. Coba pilih file lagi atau hubungi Admin jika masalah berlanjut.'))
      return
    }
    const { data: saved, error } = await supabase.from('room_bookings').insert({
      id: bookingId, room_id: bookingRoom, requested_by: authUser.id, booking_date: bookingDate,
      start_time: start, end_time: end, requested_capacity: requestedCapacity, purpose, letter_path: letterPath,
    }).select('*').single()
    if (error) {
      await supabase.storage.from('booking-letters').remove([letterPath])
      setBookingSubmitting(false)
      const scheduleConflict = /bertabrakan|overlap|jadwal.*aktif|waktu.*ruangan/i.test(error.message)
      announce(scheduleConflict
        ? 'Slot ruangan baru saja terisi atau berbenturan dengan pemakaian lain. Booking tidak disimpan. Pilih waktu kosong, lalu ajukan ulang.'
        : formatActionError(error, 'Pengajuan booking gagal disimpan. Periksa isian lalu coba lagi.'))
      return
    }
    setBookingSubmitting(false)
    const booking: Booking = {
      id: saved.id, roomId: saved.room_id, date: saved.booking_date,
      start: String(saved.start_time).slice(0, 5), end: String(saved.end_time).slice(0, 5),
      requestedCapacity: saved.requested_capacity, purpose: saved.purpose,
      letterId: saved.letter_path, letterName: bookingLetter.name,
      requester: saved.requested_by_name ?? profile.fullName, requesterId: authUser.id,
      createdAt: saved.created_at, status: saved.status as BookingStatus,
      rejectionNote: null, rejectionStage: null, sarprasReport: null, sarprasReportPath: null, revisionDeclinedAt: null,
    }
    setData((previous) => ({ ...previous, bookings: [booking, ...previous.bookings] }))
    formElement.reset()
    setBookingStart('09:00')
    setBookingEnd('10:00')
    setBookingCapacity('1')
    setBookingLetter(null)
    announce('Pengajuan booking dan surat berhasil dikirim ke Sarpras untuk ditinjau.')
  }

  async function readStoredPdf(bucket: 'booking-letters' | 'sarpras-reports', path: string | null, name: string) {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    if (!supabase || !path) {
      announce('File PDF tidak tersedia.')
      return
    }
    const { data: file, error } = await supabase.storage.from(bucket).download(path)
    if (error || !file) {
      announce(error ? formatActionError(error, 'File PDF gagal dibuka. Coba lagi atau hubungi pengirim file.') : 'File PDF tidak ditemukan.')
      return
    }
    setOpenDocument({ name, url: URL.createObjectURL(file) })
  }

  async function readBookingLetter(booking: Booking) {
    await readStoredPdf('booking-letters', booking.letterId, booking.letterName ?? 'Surat pengajuan.pdf')
  }

  async function readSarprasReport(path: string | null, name: string) {
    await readStoredPdf('sarpras-reports', path, name)
  }

  function prepareTicketRecommendation(ticket: Ticket) {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setRecommendationMode('text')
    setRecommendationText('')
    setRecommendationPdf(null)
    setRecommendationDraft({
      kind: 'ticket', id: ticket.id, title: 'Laporan kerusakan', reference: ticket.number,
      details: [`Judul: ${ticket.title}`, `Fasilitas: ${ticket.equipment}`, `Jumlah rusak: ${ticket.damagedQuantity ?? '–'}`, `Nama ruangan: ${ticket.roomName ?? 'Tidak diketahui'}`, `Lokasi: ${ticket.location}`, `Jenis: ${ticket.category}`, ...(ticket.damageSeverity ? [`Tingkat kerusakan: ${DAMAGE_SEVERITY_LABELS[ticket.damageSeverity]}`] : []), `Deskripsi: ${ticket.description}`],
    })
  }

  function prepareBookingRecommendation(booking: Booking) {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const room = data.rooms.find((item) => item.id === booking.roomId)
    setRecommendationMode('text')
    setRecommendationText('')
    setRecommendationPdf(null)
    setRecommendationDraft({
      kind: 'booking', id: booking.id, title: 'Booking ruangan', reference: booking.id,
      details: [`Pemohon: ${booking.requester}`, `Ruangan: ${room?.name ?? 'Ruangan'}`, `Tanggal: ${formatDate(booking.date)}`, `Waktu: ${booking.start} sampai ${booking.end}`, `Kapasitas: ${booking.requestedCapacity} orang`, `Keperluan: ${booking.purpose}`],
    })
  }

  function prepareLoanRecommendation(loan: ItemLoan) {
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const item = inventoryItems.find((row) => row.id === loan.itemId)
    const source = data.rooms.find((room) => room.id === loan.sourceRoomId)
    const destination = data.rooms.find((room) => room.id === loan.destinationRoomId)
    setRecommendationMode('text')
    setRecommendationText('')
    setRecommendationPdf(null)
    setRecommendationDraft({
      kind: 'loan', id: loan.id, title: 'Rekomendasi peminjaman barang', reference: loan.id,
      details: [
        `Pemohon: ${loan.requesterName}`,
        `Barang: ${item?.name ?? 'Barang'}`,
        `Jumlah: ${loan.quantity} unit`,
        `Ruangan asal: ${source?.name ?? 'Ruangan'}`,
        `Ruangan tujuan: ${destination?.name ?? 'Ruangan'}`,
        `Rencana pengembalian: ${formatDate(loan.expectedReturnDate)}`,
        `Alasan peminjaman: ${loan.reason}`,
      ],
    })
  }

  async function submitRecommendation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const draft = recommendationDraft
    const report = recommendationText.trim()
    const uploadedPdf = recommendationPdf
    if (!draft || !supabase || !profile || profile.role !== 'sarpras') return
    if (recommendationMode === 'text' && !report) {
      announce('Isi hasil pemeriksaan dan rekomendasi sebelum diteruskan.')
      return
    }
    if (recommendationMode === 'upload' && !uploadedPdf) {
      announce('Pilih PDF rekomendasi yang akan diteruskan.')
      return
    }

    setRecommendationSubmitting(true)
    const pdf = recommendationMode === 'text'
      ? createRecommendationPdf(draft.title, draft.reference, draft.details, report)
      : uploadedPdf!
    const path = `${profile.id}/${draft.kind}-${draft.id}-${newId()}-rekomendasi.pdf`
    const upload = await supabase.storage.from('sarpras-reports').upload(path, pdf, {
      contentType: 'application/pdf', upsert: false,
    })
    if (upload.error) {
      setRecommendationSubmitting(false)
      announce(formatActionError(upload.error, 'PDF rekomendasi gagal diunggah. Coba pilih file lagi.'))
      return
    }

    if (draft.kind === 'loan') {
      const { data: updated, error } = await supabase.rpc('submit_room_item_loan_recommendation', {
        p_loan_id: draft.id,
        p_report: recommendationMode === 'text' ? report : null,
        p_report_path: path,
      })
      if (error || !updated) {
        await supabase.storage.from('sarpras-reports').remove([path])
        setRecommendationSubmitting(false)
        announce(error ? formatActionError(error, 'Rekomendasi peminjaman gagal diteruskan. Coba lagi.') : 'Pengajuan tidak ditemukan. Muat ulang daftar lalu coba lagi.')
        return
      }
      setItemLoans((previous) => previous.map((loan) => loan.id === draft.id ? {
        ...loan, status: updated.status as LoanStatus,
        sarprasReport: updated.sarpras_report ?? null,
        sarprasReportPath: updated.sarpras_report_path ?? path,
      } : loan))
      setRecommendationSubmitting(false)
      setRecommendationDraft(null)
      setRecommendationMode('text')
      setRecommendationText('')
      setRecommendationPdf(null)
      announce('PDF rekomendasi tersimpan dan pengajuan diteruskan kepada Kepala Sekolah.')
      return
    }

    const reportValue = recommendationMode === 'text' ? report : null
    const values = {
      status: 'menunggu_kepsek', sarpras_report: reportValue, sarpras_report_path: path,
      updated_at: new Date().toISOString(),
      ...(draft.kind === 'ticket' ? { verified_by: profile.id } : { recommended_by: profile.id }),
    }
    const table = draft.kind === 'ticket' ? 'damage_tickets' : 'room_bookings'
    const { data: updated, error } = await supabase.from(table).update(values).eq('id', draft.id).select('id').maybeSingle()
    if (error || !updated) {
      await supabase.storage.from('sarpras-reports').remove([path])
      setRecommendationSubmitting(false)
      announce(error ? formatActionError(error, 'Rekomendasi gagal diteruskan. Muat ulang daftar lalu coba lagi.') : 'Permintaan tidak ditemukan. Muat ulang daftar lalu coba lagi.')
      return
    }

    if (draft.kind === 'ticket') {
      setData((previous) => ({ ...previous, tickets: previous.tickets.map((ticket) => ticket.id === draft.id
        ? { ...ticket, status: 'menunggu_kepsek', sarprasReport: reportValue, sarprasReportPath: path }
        : ticket) }))
    } else {
      setData((previous) => ({ ...previous, bookings: previous.bookings.map((booking) => booking.id === draft.id
        ? { ...booking, status: 'menunggu_kepsek', sarprasReport: reportValue, sarprasReportPath: path }
        : booking) }))
    }
    setRecommendationSubmitting(false)
    setRecommendationDraft(null)
    setRecommendationMode('text')
    setRecommendationText('')
    setRecommendationPdf(null)
    announce('Rekomendasi dan PDF Sarpras tersimpan, permintaan diteruskan ke Kepala Sekolah.')
  }

  function openTicketPhoto(name: string, photos: DamagePhoto[], index = 0) {
    if (photos.length === 0) return
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    setPhotoZoom(1)
    setOpenPhoto({ name, photos, index })
  }

  async function readArchivedPhoto(path: string, label: string) {
    if (!supabase || profile?.role !== 'admin') return
    const { data: signed, error } = await supabase.storage.from('damage-photos').createSignedUrl(path, 3600)
    if (error || !signed?.signedUrl) {
      announce(formatActionError(error ?? {}, 'Foto arsip gagal dibuka.'))
      return
    }
    openTicketPhoto(label, [{ path, url: signed.signedUrl, name: label }])
  }

  function startPhotoPan(event: ReactPointerEvent<HTMLImageElement>) {
    if (photoZoom <= 1 || event.button !== 0) return
    event.preventDefault()
    photoDragOrigin.current = {
      pointerId: event.pointerId,
      pointerX: event.clientX,
      pointerY: event.clientY,
      panX: photoPan.x,
      panY: photoPan.y,
    }
    setPhotoDragging(true)
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function movePhotoPan(event: ReactPointerEvent<HTMLImageElement>) {
    const origin = photoDragOrigin.current
    if (!origin || origin.pointerId !== event.pointerId) return
    setPhotoPan({
      x: origin.panX + event.clientX - origin.pointerX,
      y: origin.panY + event.clientY - origin.pointerY,
    })
  }

  function finishPhotoPan(event: ReactPointerEvent<HTMLImageElement>) {
    if (photoDragOrigin.current?.pointerId !== event.pointerId) return
    photoDragOrigin.current = null
    setPhotoDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  async function deleteTickets(ticketIds: string[], reason: string, confirmation: string) {
    if (!supabase || profile?.role !== 'admin' || ticketIds.length === 0) {
      announce('Hanya Admin yang dapat menghapus laporan kerusakan.')
      return false
    }
    const ticketsToDelete = data.tickets.filter((ticket) => ticketIds.includes(ticket.id))
    if (ticketsToDelete.length !== ticketIds.length) {
      announce('Sebagian laporan yang dipilih sudah tidak tersedia. Muat ulang daftar lalu coba lagi.')
      return false
    }
    const { data: deletionResult, error } = await supabase.functions.invoke('admin-delete-damage-tickets', {
      body: { ticketIds, reason, confirmation },
    })
    if (error || !deletionResult) {
      announce(error ? await edgeFunctionErrorMessage(error, 'Penghapusan gagal.') : 'Penghapusan tidak mendapat konfirmasi dari Supabase.')
      return false
    }
    const cleanupErrors = Array.isArray(deletionResult.cleanupErrors) ? deletionResult.cleanupErrors as string[] : []
    if (Number(deletionResult.deletedCount) > 0) {
      setData((previous) => ({ ...previous, tickets: previous.tickets.filter((ticket) => !ticketIds.includes(ticket.id)) }))
    }
    if (cleanupErrors.length === 0 && Number(deletionResult.removedPhotos ?? 0) + Number(deletionResult.removedReports ?? 0) === 0 && (Number(deletionResult.photoPaths ?? 0) + Number(deletionResult.reportPaths ?? 0)) > 0) {
      cleanupErrors.push('Supabase tidak mengonfirmasi penghapusan file. Jalankan ulang pembersihan dari audit.')
    }
    const { data: inventoryRows, error: inventoryError } = await supabase.from('room_inventory_items').select('*').eq('is_active', true).order('name')
    if (inventoryError) cleanupErrors.push(`Dataset barang tidak dapat diperbarui: ${inventoryError.message}`)
    else setInventoryItems((inventoryRows ?? []).map((item) => ({
      id: item.id, roomId: item.room_id, name: item.name, quantity: item.quantity,
      currentQuantity: currentInventoryQuantity(item.quantity, item.active_damaged_quantity, item.active_loaned_quantity ?? 0),
      activeDamagedQuantity: item.active_damaged_quantity, activeLoanedQuantity: item.active_loaned_quantity ?? 0,
      minimumStock: item.minimum_stock ?? 0, isActive: item.is_active,
    })))

    if (cleanupErrors.length > 0) {
      announce(`${Number(deletionResult.deletedCount ?? 0)} laporan dihapus, tetapi sebagian foto atau PDF gagal dibersihkan. Coba ulangi pembersihan dari audit atau periksa log Edge Function.`)
    } else {
      announce(deletionResult.message ?? `${Number(deletionResult.deletedCount ?? 0)} laporan kerusakan berhasil dihapus.`)
    }
    return true
  }


  async function deleteBookings(bookingIds: string[]) {
    return deleteArchivedHistory('booking', bookingIds)
  }

  async function updateBooking(bookingId: string, status: BookingStatus) {
    if (!supabase || !profile) return
    let note: string | null = null
    if (status === 'ditolak') {
      note = (await dialogs.prompt({ title: 'Tolak booking', message: 'Tuliskan alasan penolakan minimal 5 karakter.', inputLabel: 'Alasan penolakan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penolakan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }))?.trim() ?? ''
      if (!note || note.length < 5) {
        announce('Penolakan dibatalkan. Alasan harus berisi minimal 5 karakter.')
        return
      }
    }
    const currentBooking = data.bookings.find((booking) => booking.id === bookingId)
    if (!currentBooking) return
    const values: Record<string, string | null> = { status, updated_at: new Date().toISOString() }
    if (note) {
      values[profile.role === 'sarpras' ? 'sarpras_note' : 'decision_note'] = note
      values.rejection_stage = currentBooking.status
    }
    if (profile.role === 'sarpras' && status === 'menunggu_kepsek') values.recommended_by = profile.id
    if (profile.role === 'kepsek') values.decided_by = profile.id
    const { data: updated, error } = await supabase.from('room_bookings').update(values).eq('id', bookingId).select('id').maybeSingle()
    if (error || !updated) {
      announce(error ? formatActionError(error, 'Status booking gagal diperbarui. Muat ulang daftar lalu coba lagi.') : 'Booking tidak ditemukan. Muat ulang daftar lalu coba lagi.')
      return
    }
    setData((previous) => ({ ...previous, bookings: previous.bookings.map((booking) => booking.id === bookingId ? {
      ...booking, status, rejectionNote: note ?? booking.rejectionNote,
      rejectionStage: note ? currentBooking.status : booking.rejectionStage,
    } : booking) }))
    announce(`Status booking berhasil diperbarui: ${BOOKING_LABELS[status]}.`)
  }

  async function toggleRoom(roomId: string) {
    if (!supabase) return
    const room = data.rooms.find((item) => item.id === roomId)
    if (!room) return
    const status = room.status === 'tersedia' ? 'tentatif' : 'tersedia'
    const { error } = await supabase.from('rooms').update({ status, updated_at: new Date().toISOString() }).eq('id', roomId)
    if (error) {
      announce(formatActionError(error, 'Status ruangan gagal disimpan. Coba lagi.'))
      return
    }
    setData((previous) => ({ ...previous, rooms: previous.rooms.map((item) => item.id === roomId ? { ...item, status } : item) }))
    announce('Status ruangan berhasil diperbarui.')
  }

  async function setRoomOccupancy(roomId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const occupiedUntil = String(form.get('occupiedUntil') ?? '').trim()
    if (!occupiedUntil) {
      announce('Pilih tanggal dan jam selesai pemakaian.')
      return
    }
    const until = new Date(occupiedUntil)
    if (Number.isNaN(until.getTime()) || until.getTime() <= Date.now()) {
      announce('Waktu selesai pemakaian harus setelah waktu sekarang.')
      return
    }
    const occupiedFrom = toLocalDateTime(new Date())
    const occupiedFromTime = new Date(occupiedFrom).getTime()
    const conflictingBooking = data.bookings.find((booking) =>
      booking.roomId === roomId &&
      ['diajukan_sarpras', 'menunggu_kepsek', 'disetujui'].includes(booking.status) &&
      new Date(`${booking.date}T${booking.start}:00`).getTime() < until.getTime() &&
      new Date(`${booking.date}T${booking.end}:00`).getTime() > occupiedFromTime,
    )
    if (conflictingBooking) {
      announce(`Tidak dapat menyimpan. Jadwal bertabrakan dengan booking ${formatDate(conflictingBooking.date)} pukul ${conflictingBooking.start} sampai ${conflictingBooking.end}.`)
      return
    }
    if (!supabase) return
    const { error } = await supabase.from('rooms').update({ occupied_from: occupiedFrom, occupied_until: occupiedUntil, updated_at: new Date().toISOString() }).eq('id', roomId)
    if (error) {
      announce(formatActionError(error, 'Waktu pemakaian gagal disimpan. Coba lagi.'))
      return
    }
    setData((previous) => ({ ...previous, rooms: previous.rooms.map((room) => room.id === roomId ? { ...room, occupiedFrom, occupiedUntil } : room) }))
    announce(`Waktu pemakaian sampai ${formatLocalDateTime(occupiedUntil)} berhasil disimpan.`)
  }

  async function clearRoomOccupancy(roomId: string) {
    if (!supabase) return
    const { error } = await supabase.from('rooms').update({ occupied_from: null, occupied_until: null, updated_at: new Date().toISOString() }).eq('id', roomId)
    if (error) {
      announce(formatActionError(error, 'Jadwal pemakaian gagal dihapus. Coba lagi.'))
      return
    }
    setData((previous) => ({ ...previous, rooms: previous.rooms.map((room) => room.id === roomId ? { ...room, occupiedFrom: null, occupiedUntil: null } : room) }))
    announce('Jadwal pemakaian ruangan berhasil dihapus.')
  }

  function getRoomArchiveBlockers(roomId: string) {
    const blockers: string[] = []
    const room = data.rooms.find((item) => item.id === roomId)
    const unresolvedTickets = data.tickets.filter((ticket) => ticket.roomId === roomId && !['selesai', 'ditolak'].includes(ticket.status)).length
    const unresolvedBookings = data.bookings.filter((booking) => booking.roomId === roomId && (
      ['diajukan_sarpras', 'menunggu_kepsek'].includes(booking.status)
      || (booking.status === 'disetujui' && new Date(`${booking.date}T${booking.end}:00`).getTime() > Date.now())
    )).length
    const unresolvedLoans = itemLoans.filter((loan) =>
      (loan.sourceRoomId === roomId || loan.destinationRoomId === roomId) && !['dikembalikan', 'ditolak'].includes(loan.status),
    ).length
    const roomItemIds = new Set(inventoryItems.filter((item) => item.roomId === roomId).map((item) => item.id))
    const unresolvedProcurements = procurementRequests.filter((request) => roomItemIds.has(request.itemId) && ['menunggu_kepsek', 'disetujui'].includes(request.status)).length
    if (room?.occupiedUntil && new Date(room.occupiedUntil).getTime() > Date.now()) blockers.push('jadwal pemakaian masih aktif')
    if (unresolvedTickets) blockers.push(`${unresolvedTickets} laporan kerusakan belum selesai`)
    if (unresolvedBookings) blockers.push(`${unresolvedBookings} booking menunggu keputusan atau belum selesai`)
    if (unresolvedLoans) blockers.push(`${unresolvedLoans} peminjaman belum selesai atau belum dikembalikan`)
    if (unresolvedProcurements) blockers.push(`${unresolvedProcurements} usulan pengadaan belum selesai`)
    return blockers
  }

  async function setRoomArchived(roomId: string, isArchived: boolean) {
    if (!supabase) return
    const room = data.rooms.find((item) => item.id === roomId)
    if (!room) return
    if (isArchived) {
      const blockers = getRoomArchiveBlockers(roomId)
      if (blockers.length) {
        announce(`Ruangan ${room.name} belum dapat diarsipkan: ${blockers.join('; ')}.`)
        return
      }
    }
    const { error } = await supabase.from('rooms').update({ is_archived: isArchived, updated_at: new Date().toISOString() }).eq('id', roomId)
    if (error) {
      announce(formatActionError(error, 'Status arsip ruangan gagal diperbarui. Coba lagi.'))
      return
    }
    setData((previous) => ({ ...previous, rooms: previous.rooms.map((item) => item.id === roomId ? { ...item, isArchived } : item) }))
    if (isArchived) setBookingRoom((current) => current === roomId
      ? data.rooms.find((item) => item.id !== roomId && !item.isArchived)?.id ?? ''
      : current)
    announce(isArchived ? `Ruangan ${room.name} diarsipkan. Riwayat booking tetap tersimpan.` : `Ruangan ${room.name} dipulihkan dari arsip.`)
  }

  async function deleteRoom(roomId: string) {
    if (!supabase || profile?.role !== 'admin') return
    const room = data.rooms.find((item) => item.id === roomId)
    if (!room || !room.isArchived) return
    const reason = (await dialogs.prompt({
      title: 'Alasan penghapusan ruangan',
      message: `Penghapusan ${room.name} (${room.code}) bersifat permanen dan akan dicatat di log audit.`,
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Penghapusan belum dapat dilanjutkan. Alasan harus minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const confirmation = await dialogs.prompt({
      title: 'Konfirmasi penghapusan permanen',
      message: `Ketik DELETE persis untuk menghapus ruangan ${room.name} beserta data yang terhubung.`,
      inputLabel: 'Ketik DELETE', minLength: 6,
      minLengthMessage: 'Ketik DELETE persis untuk mengonfirmasi.',
    })
    if (confirmation !== 'DELETE') {
      announce('Penghapusan dibatalkan. Konfirmasi harus persis DELETE.')
      return
    }

    const { data: auditId, error } = await supabase.rpc('admin_delete_archived_room', {
      p_room_id: roomId, p_reason: reason, p_confirmation: confirmation,
    })
    if (error || auditId === null) {
      announce(error ? formatActionError(error, 'Ruangan gagal dihapus permanen. Pastikan tidak ada laporan, booking, peminjaman, atau pengadaan yang masih aktif.') : 'Supabase tidak mengonfirmasi penghapusan ruangan.')
      return
    }

    setData((previous) => ({
      ...previous,
      rooms: previous.rooms.filter((item) => item.id !== roomId),

      bookings: previous.bookings.map((booking) => booking.roomId === roomId ? { ...booking, roomNameSnapshot: room.name } : booking),
      tickets: previous.tickets.map((ticket) => ticket.roomId === roomId ? { ...ticket, roomId: null, roomName: room.name } : ticket),
    }))
    setInventoryItems((previous) => previous.filter((item) => item.roomId !== roomId))
    setBookingRoom((current) => current === roomId ? '' : current)
    const { data: auditRows, error: auditError } = await supabase.from('room_deletion_audit').select('*').eq('is_hidden', false).order('occurred_at', { ascending: false })
    if (auditRows) setRoomDeletionAudit(auditRows.map((row) => ({
      id: row.id, roomId: row.room_id, roomName: row.room_name, roomCode: row.room_code,
      reason: row.reason, actorId: row.actor_id, actorName: row.actor_name,
      actorRole: row.actor_role, beforeData: row.before_data, occurredAt: row.occurred_at,
      isArchived: row.is_archived, archivedAt: row.archived_at, archivedBy: row.archived_by, archiveReason: row.archive_reason,
    })) as RoomDeletionAuditEntry[])
    if (auditError) setRoomDeletionAuditError('Ruangan telah dihapus, tetapi log audit gagal dimuat ulang. Muat ulang halaman untuk memeriksanya.')
    announce(`Ruangan ${room.name} berhasil dihapus permanen dan dicatat di log audit (ID ${auditId}).`)
  }

  async function archiveRoomDeletionAuditEntry(auditId: number, archive: boolean) {
    if (!supabase || !profile || !['sarpras', 'admin'].includes(profile.role)) return
    const reason = (await dialogs.prompt({
      title: archive ? 'Arsipkan entri daftar' : 'Pulihkan entri daftar',
      message: archive ? 'Entri tetap tersimpan di Supabase dan dapat dilihat pada daftar arsip. Tuliskan alasan pengarsipan.' : 'Entri akan kembali ke daftar aktif. Tuliskan alasan pemulihan.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const { data: updated, error } = await supabase.rpc('archive_room_deletion_audit_entry', {
      p_audit_id: auditId, p_archive: archive, p_reason: reason,
    })
    if (error || !updated) {
      announce(error ? formatActionError(error, 'Status arsip daftar gagal diperbarui.') : 'Supabase tidak mengonfirmasi perubahan arsip.')
      return
    }
    setRoomDeletionAudit((previous) => previous.map((entry) => entry.id === auditId ? {
      ...entry, isArchived: archive,
      archivedAt: archive && typeof updated.archived_at === 'string' ? updated.archived_at : null,
      archivedBy: archive && typeof updated.archived_by === 'string' ? updated.archived_by : null,
      archiveReason: archive ? reason : null,
    } : entry))
    announce(archive ? 'Entri diarsipkan dan tetap tersimpan di Supabase.' : 'Entri dipulihkan ke daftar aktif.')
  }

  async function hideRoomDeletionAuditEntry(auditId: number) {
    if (!supabase || profile?.role !== 'admin') return
    const entry = roomDeletionAudit.find((record) => record.id === auditId)
    if (!entry || !entry.isArchived) {
      announce('Arsipkan entri terlebih dahulu sebelum menghapusnya dari daftar.')
      return
    }
    const reason = (await dialogs.prompt({
      title: 'Hapus entri dari daftar arsip',
      message: 'Entri arsip akan hilang dari aplikasi, tetapi snapshot dan catatan audit tetap tersimpan di Supabase. Tuliskan alasan minimal 5 karakter.',
      inputLabel: 'Alasan, minimal 5 karakter', minLength: 5,
      minLengthMessage: 'Alasan minimal 5 karakter.',
    }))?.trim()
    if (!reason || reason.length < 5) return
    const confirmation = await dialogs.prompt({
      title: 'Konfirmasi penghapusan dari daftar arsip',
      message: 'Ketik DELETE persis untuk menghapus entri arsip dari aplikasi. Data audit tetap tersimpan di Supabase.',
      inputLabel: 'Ketik DELETE', minLength: 6,
      minLengthMessage: 'Ketik DELETE persis untuk mengonfirmasi.',
    })
    if (confirmation !== 'DELETE') {
      announce('Penghapusan dari daftar dibatalkan. Konfirmasi harus persis DELETE.')
      return
    }
    const { data: hiddenId, error } = await supabase.rpc('admin_hide_room_deletion_audit_entry', {
      p_audit_id: auditId, p_reason: reason, p_confirmation: confirmation,
    })
    if (error || hiddenId === null) {
      announce(error ? formatActionError(error, 'Entri gagal dihapus dari daftar.') : 'Supabase tidak mengonfirmasi tindakan.')
      return
    }
    setRoomDeletionAudit((previous) => previous.filter((entry) => entry.id !== auditId))
    announce('Entri arsip dihapus dari daftar aplikasi. Data dan catatan audit tetap tersimpan di Supabase.')
  }

  async function updateRoom(roomId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = String(form.get('name') ?? '').trim()
    const code = String(form.get('code') ?? '').trim()
    const locationInput = String(form.get('location') ?? '').trim()
    const floor = Number(form.get('floor'))
    const position = Number(form.get('position'))
    const location = [1, 2, 3].includes(floor) ? roomLocationForFloor(locationInput, floor as 1 | 2 | 3) : ''
    const capacity = Number(form.get('capacity'))
    const facilities = String(form.get('facilities') ?? '').trim()
    if (!name || !code || !locationInput || !location || ![1, 2, 3].includes(position) || !Number.isInteger(capacity) || capacity < 1) {
      announce('Isi nama, kode, lokasi, lantai, posisi denah, dan kapasitas ruangan yang valid.')
      return false
    }
    const roomsOnTargetFloor = data.rooms.filter((room) => room.id !== roomId && roomFloorplanFloor(room.name, room.location, room.floorplanFloor) === floor)
    if (roomsOnTargetFloor.length >= 3) {
      announce(`Lantai ${floor} sudah memiliki maksimal 3 ruangan.`)
      return false
    }
    if (roomsOnTargetFloor.some((room) => roomFloorplanPosition(room.name, room.floorplanPosition) === position)) {
      announce(`Posisi ${position} di lantai ${floor} sudah dipakai ruangan lain.`)
      return false
    }
    const conflictingBooking = data.bookings.find((booking) =>
      booking.roomId === roomId && ACTIVE_BOOKING_STATUSES.has(booking.status)
      && booking.requestedCapacity > capacity
      && new Date(`${booking.date}T${booking.end}:00`).getTime() > Date.now(),
    )
    if (conflictingBooking) {
      announce(`Kapasitas tidak dapat dikurangi. Booking ${formatDate(conflictingBooking.date)} masih membutuhkan ${conflictingBooking.requestedCapacity} orang.`)
      return false
    }
    if (!supabase) return false
    const { data: saved, error } = await supabase.from('rooms').update({
      name, code, location, floorplan_floor: floor, floorplan_position: position,
      capacity, facilities: facilities || null, updated_at: new Date().toISOString(),
    }).eq('id', roomId).select('*').single()
    if (error) {
      announce(error.code === '23505'
        ? 'Kode ruangan atau posisi denah sudah dipakai. Pilih kode dan posisi yang berbeda.'
        : formatActionError(error, 'Perubahan data ruangan gagal disimpan. Periksa kembali data lalu coba lagi.'))
      return false
    }
    setData((previous) => ({ ...previous, rooms: previous.rooms.map((room) => room.id === roomId ? {
      ...room, name: saved.name, code: saved.code, location: saved.location, capacity: saved.capacity,
      floorplanFloor: saved.floorplan_floor as 1 | 2 | 3, floorplanPosition: saved.floorplan_position as 1 | 2 | 3,
      facilities: saved.facilities ?? 'Belum dicantumkan.',
    } : room) }))
    announce(`Data ruangan ${saved.name} berhasil diperbarui.`)
    return true
  }

  async function addRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const name = String(form.get('name') ?? '').trim()
    const code = String(form.get('code') ?? '').trim()
    const locationInput = String(form.get('location') ?? '').trim()
    const floor = Number(form.get('floor'))
    const position = Number(form.get('position'))
    const location = [1, 2, 3].includes(floor) ? roomLocationForFloor(locationInput, floor as 1 | 2 | 3) : ''
    const capacity = Number(form.get('capacity'))
    const facilities = String(form.get('facilities') ?? '').trim()
    if (!name || !code || !locationInput || !location || ![1, 2, 3].includes(position) || !Number.isInteger(capacity) || capacity < 1) {
      announce('Lengkapi nama, kode, lokasi, lantai, posisi denah, dan kapasitas ruangan yang valid.')
      return
    }
    const roomsOnTargetFloor = data.rooms.filter((room) => roomFloorplanFloor(room.name, room.location, room.floorplanFloor) === floor)
    if (roomsOnTargetFloor.length >= 3) {
      announce(`Lantai ${floor} sudah memiliki maksimal 3 ruangan.`)
      return
    }
    if (roomsOnTargetFloor.some((room) => roomFloorplanPosition(room.name, room.floorplanPosition) === position)) {
      announce(`Posisi ${position} di lantai ${floor} sudah dipakai ruangan lain.`)
      return
    }
    if (!supabase) return
    const { data: saved, error } = await supabase.from('rooms').insert({ code, name, location, floorplan_floor: floor, floorplan_position: position, capacity, status: 'tentatif', facilities: facilities || null }).select('*').single()
    if (error) {
      announce(error.code === '23505'
        ? 'Kode ruangan atau posisi denah sudah dipakai. Pilih kode dan posisi yang berbeda.'
        : formatActionError(error, 'Ruangan gagal ditambahkan. Periksa kembali data lalu coba lagi.'))
      return
    }
    const room: Room = {
      id: saved.id, code: saved.code, name: saved.name, location: saved.location, capacity: saved.capacity,
      floorplanFloor: saved.floorplan_floor as 1 | 2 | 3, floorplanPosition: saved.floorplan_position as 1 | 2 | 3,
      status: 'tentatif', isArchived: false, occupiedFrom: saved.occupied_from, occupiedUntil: saved.occupied_until, facilities: saved.facilities ?? 'Belum dicantumkan.',
    }
    setData((previous) => ({ ...previous, rooms: [...previous.rooms, room] }))
    formElement.reset()
    announce('Ruangan berhasil ditambahkan dengan status tentatif.')
  }

  function handleBookingLetter(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null
    if (!file) {
      setBookingLetter(null)
      return
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      announce('Surat pengajuan harus berformat PDF.')
      event.target.value = ''
      setBookingLetter(null)
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      announce('Ukuran surat PDF maksimal 8 MB.')
      event.target.value = ''
      setBookingLetter(null)
      return
    }
    setBookingLetter(file)
  }

  async function handleRecommendationPdf(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0] ?? null
    if (!file) {
      setRecommendationPdf(null)
      return
    }
    if (file.size > 3 * 1024 * 1024) {
      setRecommendationPdf(null)
      input.value = ''
      announce('Ukuran PDF rekomendasi maksimal 3 MB.')
      return
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setRecommendationPdf(null)
      input.value = ''
      announce('Pilih file PDF untuk laporan rekomendasi.')
      return
    }
    if (await file.slice(0, 5).text() !== '%PDF-') {
      setRecommendationPdf(null)
      input.value = ''
      announce('File yang dipilih bukan dokumen PDF yang valid.')
      return
    }
    setRecommendationPdf(file)
  }

  async function handlePhoto(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? [])
    event.currentTarget.value = ''
    if (files.length === 0) return

    const allowedPhotoTypes = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
    const invalidType = files.find((file) => !allowedPhotoTypes.has(file.type))
    if (invalidType) {
      announce(`${invalidType.name} tidak didukung. Pilih foto JPG, PNG, WebP, atau GIF.`)
      return
    }
    const oversized = files.find((file) => file.size > 3 * 1024 * 1024)
    if (oversized) {
      announce(`${oversized.name} lebih dari 3 MB. Pilih foto yang lebih kecil.`)
      return
    }
    try {
      const selections = await Promise.all(files.map((file) => new Promise<PhotoSelection>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve({ name: file.name, data: String(reader.result), file })
        reader.onerror = () => reject(new Error(`Foto ${file.name} tidak dapat dibaca.`))
        reader.readAsDataURL(file)
      })))
      setPhoto((current) => [...current, ...selections])
    } catch (error) {
      announce(error instanceof Error ? error.message : 'Foto tidak dapat dibaca. Coba pilih ulang.')
    }
  }

  function removePhoto(index: number) {
    setPhoto((current) => current.filter((_, photoIndex) => photoIndex !== index))
  }

  const heading = view === 'reviews' ? reviewLabel : currentView?.label ?? 'Ringkasan'
  const isReviewer = role === 'sarpras' || role === 'kepsek'

  if (authLoading) return <div className="loading-state">Memeriksa sesi Supabase...</div>
  if (!authUser) return <AuthView configurationError={connectionError} />
  if (!ready) return <div className="loading-state">Memuat data dari Supabase...</div>
  if (!profile) return <main className="auth-page"><section className="auth-panel"><h1>Koneksi data bermasalah</h1><p className="auth-message auth-error" role="alert">{connectionError || 'Profil akun tidak ditemukan.'}</p><button className="button button-primary" onClick={signOut}>Keluar</button></section></main>
  if (profile.approvalStatus !== 'approved' || !profile.isActive) return (
    <main className="auth-page"><section className="auth-panel"><div className="auth-brand"><BrandLogo className="brand-logo auth-brand-logo" /><div><strong>SIRANA</strong><span>Habibi Bina Cendikia</span></div></div><h1>{profile.approvalStatus === 'rejected' ? 'Pendaftaran ditolak' : 'Menunggu persetujuan'}</h1><p className="auth-description">{profile.approvalStatus === 'rejected' ? 'Pendaftaran belum disetujui. Hubungi Admin sekolah untuk informasi lebih lanjut.' : `Halo ${profile.fullName}, akun Anda menunggu persetujuan Admin sebelum dapat digunakan.`}</p><button className="button button-primary" onClick={signOut}>Keluar</button></section></main>
  )

  return (
    <div className="app-shell" onInvalidCapture={setIndonesianValidationMessage} onInputCapture={clearIndonesianValidationMessage} onChangeCapture={clearIndonesianValidationMessage}>
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <BrandLogo className="brand-logo sidebar-brand-logo" />
          <div className="brand-copy">
            <span className="brand-name">SIRANA</span>
            <span className="brand-school">Habibi Bina Cendikia</span>
          </div>
          <button className="mobile-close icon-button" onClick={() => setMobileNavOpen(false)} aria-label="Tutup menu">
            <X size={19} />
          </button>
        </div>

        <div className="sidebar-label">MENU UTAMA</div>
        <nav className="nav-list" aria-label="Navigasi utama">
          {navItems.map(({ id, label, icon: Icon }) => (
            <button key={id} className={`nav-item ${view === id ? 'nav-item-active' : ''}`} onClick={() => changeView(id)}>
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {id === 'reviews' && reviewCount > 0 && <span className="nav-count">{reviewCount}</span>}
              {id === 'tickets' && ticketActionCount > 0 && <span className="nav-count" aria-label={`${ticketActionCount} laporan perlu ditindaklanjuti`}>{ticketActionCount}</span>}
              {id === 'booking' && bookingActionCount > 0 && <span className="nav-count" aria-label={`${bookingActionCount} booking perlu ditindaklanjuti`}>{bookingActionCount}</span>}
              {id === 'loans' && pendingLoanCount > 0 && <span className="nav-count" aria-label={`${pendingLoanCount} peminjaman menunggu tindakan`}>{pendingLoanCount}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="help-box">
            <CircleHelp size={17} />
            <div>
              <strong>Butuh bantuan?</strong>
              <span>Hubungi Wakasek Sarpras.</span>
            </div>
          </div>
          <div className="prototype-note">Data tersambung ke Supabase</div>
        </div>
      </aside>

      {mobileNavOpen && <button className="mobile-scrim" onClick={() => setMobileNavOpen(false)} aria-label="Tutup navigasi" />}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu icon-button" onClick={() => setMobileNavOpen(true)} aria-label="Buka menu">
              <Menu size={20} />
            </button>
            <div>
              <div className="eyebrow">LAYANAN SARANA DAN PRASARANA</div>
              <h1>{heading}</h1>
            </div>
          </div>
          <div className="topbar-actions">
            <span className="role-chip"><ShieldCheck size={15} />{roleLabel(role)}</span>
            <span className="signed-in-email">{authUser.email}</span>
            <button className="button button-quiet signout-button" onClick={signOut}>Keluar</button>
          </div>
        </header>

        <div className="content-wrap">
          {connectionError && <p className="auth-message auth-error" role="alert">{connectionError}</p>}
          {view === 'dashboard' && (
                <DashboardView
                  role={role}
                  tickets={data.tickets}
                  bookings={currentBookings}
                  rooms={data.rooms}
                  accounts={data.accounts}
                  inventoryItems={inventoryItems}
                  procurementRequests={procurementRequests}
                  now={now}
                  pendingTickets={pendingTickets.length}
                  pendingBookings={pendingBookings.length}
                  onNavigate={changeView}
                />
              )}
              {view === 'tickets' && (
                <TicketsView
                  role={role}
                  requesterId={authUser.id}
                  tickets={currentTickets}
                  audit={ticketAudit}
                  onArchive={setTicketArchived}
                  onNavigate={changeView}
                  onDeleteTickets={deleteTickets}
                  onOpenPhoto={openTicketPhoto}
                  onReadReport={readSarprasReport}
                  onStartRevision={(record) => setRevisionTarget({ kind: 'ticket', record })}
                  onDeclineRevision={(record) => { void handleSubmissionRevision({ kind: 'ticket', record }, 'decline') }}
                />
              )}
              {view === 'new-ticket' && role === 'guru' && (
                <NewTicketView rooms={data.rooms} inventoryItems={inventoryItems} photo={photo} onPhotoChange={handlePhoto} onRemovePhoto={removePhoto} onSubmit={submitTicket} />
              )}
              {view === 'booking' && (
                <BookingView
                  role={role}
                  requesterId={authUser.id}
                  rooms={data.rooms}
                  bookings={currentBookings}
                  bookingDate={bookingDate}
                  bookingRoom={bookingRoom}
                  bookingStart={bookingStart}
                  bookingEnd={bookingEnd}
                  bookingCapacity={bookingCapacity}
                  bookingLetter={bookingLetter}
                  bookingSubmitting={bookingSubmitting}
                  now={now}
                  slotRows={slotRows}
                  activeRoom={activeRoom}
                  bookableRooms={bookableRooms}
                  onDateChange={setBookingDate}
                  onRoomChange={setBookingRoom}
                  onStartChange={setBookingStart}
                  onEndChange={setBookingEnd}
                  onCapacityChange={setBookingCapacity}
                  onLetterChange={handleBookingLetter}
                  onSubmit={submitBooking}
                  onCancel={(id) => updateBooking(id, 'dibatalkan')}
                  onDeleteBookings={deleteBookings}
                  onArchiveHistory={archiveWorkflowHistory}
                  onReadLetter={readBookingLetter}
                  onReadReport={readSarprasReport}
                  onStartRevision={(record) => setRevisionTarget({ kind: 'booking', record })}
                  onDeclineRevision={(record) => { void handleSubmissionRevision({ kind: 'booking', record }, 'decline') }}
                />
              )}
              {view === 'dataset' && <DatasetView role={role} userId={authUser.id} rooms={data.rooms} inventoryItems={inventoryItems} procurementRequests={procurementRequests} stockHistory={inventoryStockHistory} stockHistoryError={inventoryStockHistoryError} onNotice={announce} onAddItem={addInventoryItem} onSaveInventorySettings={saveInventoryStockSettings} onArchiveItem={archiveInventoryItem} onArchiveStockHistory={archiveInventoryStockHistory} onDeleteStockHistory={deleteInventoryStockHistory} onSubmitProcurement={submitProcurement} onStartRevision={(record) => setRevisionTarget({ kind: 'procurement', record })} onDeclineRevision={(record) => { void handleSubmissionRevision({ kind: 'procurement', record }, 'decline') }} onArchiveHistory={archiveWorkflowHistory} onDeleteHistory={deleteArchivedHistory} />}
              {view === 'loans' && <LoansView role={role} userId={authUser.id} rooms={data.rooms} items={inventoryItems} loans={itemLoans} now={now} onCreate={createLoan} onTransition={transitionLoan} onReadReport={readSarprasReport} onPrepareRecommendation={prepareLoanRecommendation} onStartRevision={(record) => setRevisionTarget({ kind: 'loan', record })} onDeclineRevision={(record) => { void handleSubmissionRevision({ kind: 'loan', record }, 'decline') }} onOpenPhoto={openTicketPhoto} onNotice={announce} onArchiveHistory={archiveWorkflowHistory} onDeleteHistory={deleteArchivedHistory} />}
              {view === 'reviews' && isReviewer && (
                <ReviewView
                  role={role}
                  tickets={data.tickets}
                  bookings={data.bookings}
                  procurementRequests={procurementRequests}
                  inventoryItems={inventoryItems}
                  onReviewProcurement={reviewProcurement}
                  onCompleteProcurement={completeProcurement}
                  rooms={data.rooms}
                  onTicketUpdate={updateTicket}
                  onBookingUpdate={updateBooking}
                  onReadLetter={readBookingLetter}
                  onReadReport={readSarprasReport}
                  onPrepareTicketReport={prepareTicketRecommendation}
                  onPrepareBookingReport={prepareBookingRecommendation}
                  onOpenPhoto={openTicketPhoto}
                  onArchiveHistory={archiveWorkflowHistory}
                  onDeleteHistory={deleteArchivedHistory}
                />
              )}
              {view === 'rooms' && (role === 'admin' || role === 'sarpras') && (
                <RoomsView
                  rooms={data.rooms}
                  role={role}
                  deletionAudit={roomDeletionAudit}
                  deletionAuditError={roomDeletionAuditError}
                  onHideDeletionAuditEntry={hideRoomDeletionAuditEntry}
                  onArchiveDeletionAuditEntry={archiveRoomDeletionAuditEntry}
                  now={now}
                  onToggle={toggleRoom}
                  onAdd={addRoom}
                  onUpdateRoom={updateRoom}
                  onDelete={deleteRoom}
                  onSetArchived={setRoomArchived}
                  getArchiveBlockers={getRoomArchiveBlockers}
                  onSetOccupancy={setRoomOccupancy}
                  onClearOccupancy={clearRoomOccupancy}
                />
              )}
              {view === 'revision-archives' && role === 'admin' && (
                <RevisionArchivesView
                  archives={revisionArchives}
                  loading={revisionArchivesLoading}
                  error={revisionArchivesError}
                  onReadPhoto={(path, label) => { void readArchivedPhoto(path, label) }}
                  onReadPdf={(path, label) => { void readStoredPdf('booking-letters', path, label) }}
                  onDeleteHistory={deleteArchivedHistory}
                />
              )}
              {view === 'accounts' && role === 'admin' && (
                <AccountsView
                  accounts={data.accounts}
                  currentUserId={profile.id}
                  onChangeRole={updateAccount}
                  onApprove={(id) => setAccountApproval(id, 'approved')}
                  onReject={rejectAccount}
                  onToggle={toggleAccount}
                  onDelete={deleteAccount}
                />
              )}
        </div>
      </main>

      {openDocument && <div className="document-overlay" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpenDocument(null)
      }}>
        <section className="document-dialog" role="dialog" aria-modal="true" aria-label={`Pratinjau PDF: ${openDocument.name}`}>
          <header><div><FileText size={18} /><strong>{openDocument.name}</strong></div><button className="icon-button" onClick={() => setOpenDocument(null)} aria-label="Tutup pratinjau PDF"><X size={18} /></button></header>
          <iframe src={openDocument.url} title={`Pratinjau PDF ${openDocument.name}`} />
        </section>
      </div>}
      {openPhoto && <div className="document-overlay photo-overlay" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpenPhoto(null)
      }}>
        <section className="photo-dialog" role="dialog" aria-modal="true" aria-label={`Foto kerusakan: ${openPhoto.name}`}>
          <header>
            <div><ImagePlus size={18} /><strong>{openPhoto.name} · {openPhoto.photos[openPhoto.index]?.name}</strong><span className="photo-counter">{openPhoto.index + 1} / {openPhoto.photos.length}</span></div>
            <div className="photo-dialog-tools">
              <button className="button button-quiet" onClick={() => setPhotoZoom((zoom) => Math.max(1, Number((zoom - 0.25).toFixed(2))))} disabled={photoZoom <= 1} aria-label="Perkecil foto"><ZoomOut size={15} /></button>
              <span className="photo-zoom-value">{Math.round(photoZoom * 100)}%</span>
              {photoZoom > 1 && <span className="photo-pan-hint">Tarik foto untuk menggeser</span>}
              <button className="button button-quiet" onClick={() => setPhotoZoom((zoom) => Math.min(4, Number((zoom + 0.25).toFixed(2))))} disabled={photoZoom >= 4} aria-label="Perbesar foto"><ZoomIn size={15} /></button>
              <button className="button button-quiet photo-dialog-close" onClick={() => setOpenPhoto(null)} aria-label="Tutup foto"><X size={18} /></button>
            </div>
          </header>
          <div className="photo-dialog-image">
            <button className="photo-nav-button" onClick={() => { setOpenPhoto((current) => current ? { ...current, index: (current.index - 1 + current.photos.length) % current.photos.length } : current); setPhotoZoom(1) }} disabled={openPhoto.photos.length < 2} aria-label="Foto sebelumnya"><ChevronLeft size={22} /></button>
            <Image key={openPhoto.photos[openPhoto.index]?.path} src={openPhoto.photos[openPhoto.index]?.url ?? ''} alt={`Foto ${openPhoto.index + 1} kerusakan ${openPhoto.name}`} width={1600} height={1200} unoptimized
              className={photoDragging ? 'photo-dragging' : undefined}
              style={{ transform: `translate(${photoPan.x}px, ${photoPan.y}px) scale(${photoZoom})`, cursor: photoZoom > 1 ? photoDragging ? 'grabbing' : 'grab' : 'default', touchAction: photoZoom > 1 ? 'none' : 'auto' }}
              onPointerDown={startPhotoPan} onPointerMove={movePhotoPan} onPointerUp={finishPhotoPan} onPointerCancel={finishPhotoPan} onDragStart={(event) => event.preventDefault()} />
            <button className="photo-nav-button" onClick={() => { setOpenPhoto((current) => current ? { ...current, index: (current.index + 1) % current.photos.length } : current); setPhotoZoom(1) }} disabled={openPhoto.photos.length < 2} aria-label="Foto berikutnya"><ChevronRight size={22} /></button>
          </div>
        </section>
      </div>}
      {revisionTarget && <RevisionEditor key={`${revisionTarget.kind}-${revisionTarget.record.id}`} target={revisionTarget} rooms={data.rooms} items={inventoryItems} onClose={() => setRevisionTarget(null)} onSave={async (values, files) => {
        const saved = await handleSubmissionRevision(revisionTarget, 'revise', values, files)
        if (saved) setRevisionTarget(null)
        return saved
      }} />}
      {recommendationDraft && <div className="document-overlay report-overlay" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget && !recommendationSubmitting) setRecommendationDraft(null)
      }}>
        <section className="recommendation-dialog" role="dialog" aria-modal="true" aria-labelledby="recommendation-title">
          <header><div><FileText size={18} /><strong id="recommendation-title">Siapkan laporan rekomendasi</strong></div><button className="icon-button" onClick={() => setRecommendationDraft(null)} disabled={recommendationSubmitting} aria-label="Tutup formulir"><X size={18} /></button></header>
          <form onSubmit={submitRecommendation}>
            <div className="recommendation-context"><strong>{recommendationDraft.title} · {recommendationDraft.reference}</strong>{recommendationDraft.details.map((detail) => <p key={detail}>{detail}</p>)}</div>
            <fieldset className="recommendation-method">
              <legend>Pilih cara menyiapkan laporan <b>*</b></legend>
              <label className={`recommendation-method-option${recommendationMode === 'text' ? ' is-selected' : ''}`}>
                <input type="radio" name="recommendation-method" value="text" checked={recommendationMode === 'text'} onChange={() => setRecommendationMode('text')} />
                <span><strong>Tulis rekomendasi</strong><small>Catatan dibuat menjadi PDF.</small></span>
              </label>
              <label className={`recommendation-method-option${recommendationMode === 'upload' ? ' is-selected' : ''}`}>
                <input type="radio" name="recommendation-method" value="upload" checked={recommendationMode === 'upload'} onChange={() => setRecommendationMode('upload')} />
                <span><strong>Unggah PDF yang sudah dibuat</strong><small>Teruskan dokumen yang sudah tersedia.</small></span>
              </label>
            </fieldset>
            {recommendationMode === 'text' ? (
              <label className="field"><span>Hasil pemeriksaan dan rekomendasi Sarpras <b>*</b></span><textarea autoFocus rows={7} value={recommendationText} onChange={(event) => setRecommendationText(event.target.value)} placeholder="Tuliskan kondisi yang ditemukan, tindakan yang disarankan, dan catatan untuk Kepala Sekolah." required /></label>
            ) : (
              <div className="field">
                <span>File PDF rekomendasi <b>*</b></span>
                <label className="upload-control recommendation-upload">
                  <FileText size={17} aria-hidden="true" />
                  <span>{recommendationPdf?.name ?? 'Pilih file PDF, maksimal 3 MB'}</span>
                  <input type="file" accept="application/pdf,.pdf" onChange={handleRecommendationPdf} disabled={recommendationSubmitting} />
                </label>
                <small className="recommendation-upload-help">PDF akan disimpan secara privat dan dibaca oleh Kepala Sekolah.</small>
              </div>
            )}
            <p className="form-note"><FileText size={16} />{recommendationMode === 'text' ? 'Catatan akan disimpan dan dibuat menjadi PDF privat untuk dibaca Kepala Sekolah.' : 'PDF yang diunggah akan disimpan secara privat untuk dibaca Kepala Sekolah.'}</p>
            <div className="form-footer"><span>{recommendationMode === 'text' ? 'Catatan pemeriksaan akan dibuat menjadi PDF.' : 'PDF terpilih akan langsung diteruskan.'}</span><button className="button button-primary" type="submit" disabled={recommendationSubmitting || (recommendationMode === 'text' ? !recommendationText.trim() : !recommendationPdf)}><FileText size={15} />{recommendationSubmitting ? 'Menyimpan dan meneruskan…' : 'Teruskan kepada Kepala Sekolah'}</button></div>
          </form>
        </section>
      </div>}
      <GlobalToast notice={notice} isError={noticeIsError} />
    </div>
  )
}

function GlobalToast({ notice, isError }: { notice: string; isError: boolean }) {
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  if (!mounted || !notice) return null
  return createPortal(
    <div className={`toast${isError ? ' toast-error' : ''}`} role={isError ? 'alert' : 'status'}>
      {isError ? <X size={17} aria-hidden="true" /> : <Check size={17} aria-hidden="true" />}{notice}
    </div>,
    document.body,
  )
}

function RevisionArchivesView({ archives, loading, error, onReadPhoto, onReadPdf, onDeleteHistory }: {
  archives: SubmissionRevisionArchive[]
  loading: boolean
  error: string
  onReadPhoto: (path: string, label: string) => void
  onReadPdf: (path: string, label: string) => void
  onDeleteHistory: (kind: ManagedHistoryKind, ids: string[]) => Promise<boolean>
}) {
  const kindLabels: Record<SubmissionRevisionArchive['submission_kind'], string> = {
    ticket: 'Laporan kerusakan',
    booking: 'Booking ruangan',
    loan: 'Peminjaman barang',
    procurement: 'Pengadaan barang',
  }

  return (
    <div className="page-stack">
      <section className="page-intro">
        <div><p className="eyebrow">KHUSUS ADMIN</p><h2>Arsip revisi</h2><p>Versi pengajuan sebelum direvisi tersimpan di sini dan tidak ditampilkan sebagai pengajuan aktif.</p></div>
      </section>
      {loading && <div className="loading-state" role="status">Memuat arsip revisi...</div>}
      {error && <p className="auth-message auth-error" role="alert">{error}</p>}
      {!loading && !error && archives.length === 0 && (
        <section className="panel empty-state"><div className="empty-icon"><Archive size={20} /></div><h3>Belum ada arsip revisi</h3><p>Versi sebelumnya akan muncul setelah pengajuan direvisi.</p></section>
      )}
      {!loading && !error && archives.length > 0 && (
        <section className="revision-archive-list" aria-label="Daftar arsip revisi">
          {archives.map((archive) => {
            const snapshot = archive.snapshot
            const rawPhotos = Array.isArray(snapshot.photo_urls) ? snapshot.photo_urls : snapshot.photo_url ? [snapshot.photo_url] : []
            const photos = rawPhotos.filter((path): path is string => typeof path === 'string' && path.length > 0)
            const letterPath = typeof snapshot.letter_path === 'string' ? snapshot.letter_path : null
            return (
              <article className="panel revision-archive-card" key={archive.id}>
                <header>
                  <div><strong>{kindLabels[archive.submission_kind]} · Versi {archive.version_number}</strong><small>Diarsipkan {new Date(archive.archived_at).toLocaleString('id-ID')}</small></div>
                  <button className="button button-danger" type="button" onClick={() => { void onDeleteHistory('revision_archive', [String(archive.id)]) }}><Trash2 size={15} />Hapus arsip</button>
                </header>
                <p className="revision-archive-id">ID pengajuan: {archive.submission_id}</p>
                {letterPath && <button className="button button-quiet" type="button" onClick={() => onReadPdf(letterPath, `Surat booking versi ${archive.version_number}.pdf`)}><FileText size={15} />Buka surat lama</button>}
                {photos.length > 0 && <div className="revision-archive-attachments">{photos.map((path, index) => <button className="button button-quiet" type="button" key={path} onClick={() => onReadPhoto(path, `Foto lama versi ${archive.version_number} · ${index + 1}`)}><ImagePlus size={15} />Foto lama {index + 1}</button>)}</div>}
                {!letterPath && photos.length === 0 && <p className="revision-archive-no-attachments">Tidak ada lampiran pada versi ini.</p>}
                <details className="revision-archive-details"><summary>Lihat data versi sebelumnya</summary><pre>{JSON.stringify(snapshot, null, 2)}</pre></details>
              </article>
            )
          })}
        </section>
      )}
    </div>
  )
}

function DashboardView({
  role,
  tickets,
  bookings,
  rooms,
  accounts,
  inventoryItems,
  procurementRequests,
  now,
  pendingTickets,
  pendingBookings,
  onNavigate,
}: {
  role: Role
  tickets: Ticket[]
  bookings: Booking[]
  rooms: Room[]
  accounts: ManagedAccount[]
  inventoryItems: InventoryItem[]
  procurementRequests: ProcurementRequest[]
  now: number
  pendingTickets: number
  pendingBookings: number
  onNavigate: (view: View) => void
}) {
  const roleMessage: Record<Role, string> = {
    guru: 'Ajukan booking ruangan atau laporkan fasilitas yang perlu diperbaiki.',
    sarpras: 'Tinjau usulan masuk, lakukan verifikasi, lalu teruskan rekomendasi.',
    kepsek: 'Tinjau permintaan yang sudah direkomendasikan oleh Wakasek Sarpras.',
    admin: 'Kelola akun pengguna dan data ruangan sekolah.',
  }
  const visibleTickets = role === 'guru' ? tickets : tickets
  const availableRoomCount = rooms.filter((room) => !room.isArchived && room.status === 'tersedia').length

  return (
    <div className="page-stack">
      <section className="welcome-row">
        <div>
          <p className="date-line">SMP Habibi Bina Cendikia</p>
          <h2>Selamat datang</h2>
          <p className="welcome-copy">{roleMessage[role]}</p>
        </div>
        <span className="role-chip"><ShieldCheck size={15} />{roleLabel(role)}</span>
      </section>

      {role === 'kepsek' && procurementRequests.some((request) => request.status === 'menunggu_kepsek') && <div className="notice-card" role="status"><ClipboardCheck size={18} /><p>Ada {procurementRequests.filter((request) => request.status === 'menunggu_kepsek').length} rekomendasi pengadaan dari Wakasek Sarpras yang menunggu tinjauan.</p><button className="button button-quiet" onClick={() => onNavigate('reviews')}>Tinjau sekarang</button></div>}
      {role === 'kepsek' && <section className="panel review-section"><div className="panel-heading"><div><h3>Ringkasan stok yang perlu ditinjau</h3><p>Barang yang tersedia sudah mencapai atau berada di bawah batas minimum.</p></div><button className="button button-quiet" onClick={() => onNavigate('dataset')}>Buka dataset</button></div>{inventoryItems.filter((item) => item.minimumStock > 0 && item.currentQuantity !== null && item.currentQuantity <= item.minimumStock).length === 0 ? <p className="dataset-empty">Belum ada barang di bawah batas stok minimum.</p> : <div className="review-list">{inventoryItems.filter((item) => item.minimumStock > 0 && item.currentQuantity !== null && item.currentQuantity <= item.minimumStock).map((item) => { const room = rooms.find((row) => row.id === item.roomId); const pending = procurementRequests.some((request) => request.itemId === item.id && ['menunggu_kepsek', 'disetujui'].includes(request.status)); return <article className="review-item" key={item.id}><div className="review-item-copy"><h4>{item.name} · {room?.name ?? 'Ruangan'}</h4><p>Tersedia {item.currentQuantity}, batas minimum {item.minimumStock}. Rusak {item.activeDamagedQuantity}, dipinjam {item.activeLoanedQuantity}.</p></div><span className={pending ? 'status status-muted' : 'status status-warning'}>{pending ? 'Usulan pengadaan sudah ada' : 'Perlu ditinjau'}</span></article>})}</div>}</section>}
      <section className="metric-grid" aria-label="Ringkasan aktivitas">
        <MetricCard label="Laporan kerusakan" value={visibleTickets.length} detail="Data Supabase sesuai hak akses" icon={ClipboardList} />
        <MetricCard label="Booking ruangan" value={bookings.length} detail="Permintaan pada role ini" icon={CalendarDays} />
        <MetricCard label="Ruangan bisa diajukan" value={availableRoomCount} detail="Berdasarkan status data awal" icon={Building2} />
        {role === 'sarpras' && <MetricCard label="Menunggu tinjauan" value={pendingTickets + pendingBookings} detail="Laporan dan booking" icon={Clock3} />}
        {role === 'kepsek' && <MetricCard label="Menunggu keputusan" value={pendingTickets + pendingBookings + procurementRequests.filter((request) => request.status === 'menunggu_kepsek').length} detail="Laporan, booking, dan pengadaan" icon={BookOpenCheck} />}
        {role === 'admin' && <MetricCard label="Data ruangan" value={rooms.length} detail="Termasuk ruangan tentatif" icon={Building2} />}
        {role === 'admin' && <MetricCard label="Profil pengguna" value={accounts.length} detail="Termasuk yang menunggu persetujuan" icon={Users} />}
      </section>

      {role === 'guru' ? (
        <section className="action-grid">
          <button className="action-card action-card-primary" onClick={() => onNavigate('new-ticket')}>
            <span className="action-icon"><FilePlus2 size={21} /></span>
            <span className="action-title">Laporkan kerusakan</span>
            <span className="action-description">Kirim laporan fasilitas beserta lokasi dan dokumentasi.</span>
            <span className="action-link">Buat laporan <ArrowRight size={15} /></span>
          </button>
          <button className="action-card" onClick={() => onNavigate('booking')}>
            <span className="action-icon action-icon-mint"><CalendarDays size={21} /></span>
            <span className="action-title">Booking ruangan</span>
            <span className="action-description">Periksa jadwal ruangan dan ajukan waktu penggunaan.</span>
            <span className="action-link">Lihat jadwal <ArrowRight size={15} /></span>
          </button>
        </section>
      ) : role === 'sarpras' ? (
        <section className="review-banner">
          <div className="review-banner-icon"><ClipboardCheck size={22} /></div>
          <div className="review-banner-copy">
            <h3>Daftar tinjauan Sarpras</h3>
            <p>Periksa usulan, verifikasi kondisi di lapangan, kirim rekomendasi, dan kelola data ruangan.</p>
          </div>
          <div className="admin-banner-actions">
            <button className="button button-primary" onClick={() => onNavigate('reviews')}>Buka tinjauan <ArrowRight size={16} /></button>
            <button className="button button-quiet" onClick={() => onNavigate('rooms')}>Kelola ruangan <Building2 size={16} /></button>
          </div>
        </section>
      ) : role === 'kepsek' ? (
        <section className="review-banner">
          <div className="review-banner-icon"><BookOpenCheck size={22} /></div>
          <div className="review-banner-copy">
            <h3>Persetujuan Kepala Sekolah</h3>
            <p>Permintaan yang tampil di sini sudah melewati rekomendasi Wakasek Sarpras.</p>
          </div>
          <button className="button button-primary" onClick={() => onNavigate('reviews')}>Lihat usulan <ArrowRight size={16} /></button>
        </section>
      ) : (
        <section className="review-banner">
          <div className="review-banner-icon"><Building2 size={22} /></div>
          <div className="review-banner-copy">
            <h3>Pengelolaan sekolah</h3>
            <p>Perbarui akun pengguna dan pastikan status ruangan sebelum booking dibuka.</p>
          </div>
          <div className="admin-banner-actions">
            <button className="button button-primary" onClick={() => onNavigate('accounts')}>Kelola akun <Users size={16} /></button>
            <button className="button button-quiet" onClick={() => onNavigate('rooms')}>Kelola ruangan <Building2 size={16} /></button>
          </div>
        </section>
      )}

      <section className="dashboard-lower">
        <div className="panel recent-panel">
          <div className="panel-heading">
            <div>
              <h3>Laporan terbaru</h3>
              <p>Perkembangan laporan kerusakan</p>
            </div>
            <button className="text-button" onClick={() => onNavigate('tickets')}>Lihat semua <ArrowRight size={14} /></button>
          </div>
          {visibleTickets.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Belum ada laporan" description="Laporan yang dibuat akan tampil di sini." />
          ) : (
            <div className="compact-list">
              {visibleTickets.slice(0, 4).map((ticket) => <TicketRow key={ticket.id} ticket={ticket} />)}
            </div>
          )}
        </div>

        <div className="panel room-panel">
          <div className="panel-heading">
            <div>
              <h3>Ruangan untuk booking</h3>
              <p>Jam penggunaan sekolah: Senin sampai Minggu, 07.00–16.00</p>
            </div>
          </div>
          {rooms.filter((room) => !room.isArchived).map((room) => {
                    const currentUse = currentRoomUse(room, bookings, now)
            const status = currentUse?.label ?? (room.status === 'tersedia' ? 'Tersedia' : 'Tentatif')
            return <div className="room-mini" key={room.id}>
              <div className="room-mini-icon"><Building2 size={17} /></div>
              <div className="room-mini-copy">
                <strong>{room.name}</strong>
                <span>{room.location} · Kapasitas {room.capacity} orang</span>
              </div>
              <span className={currentUse ? 'room-status room-status-pending' : room.status === 'tersedia' ? 'room-status room-status-open' : 'room-status room-status-pending'}>
                {status}
              </span>
            </div>
          })}
        </div>
      </section>
    </div>
  )
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
}: {
  label: string
  value: number
  detail: string
  icon: typeof LayoutDashboard
}) {
  return (
    <article className="metric-card">
      <div className="metric-card-top">
        <span>{label}</span>
        <Icon size={18} strokeWidth={1.8} />
      </div>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  )
}

function TicketsView({
  role,
  requesterId,
  tickets,
  audit,
  onArchive,
  onNavigate,
  onDeleteTickets,
  onOpenPhoto,
  onReadReport,
  onStartRevision,
  onDeclineRevision,
}: {
  role: Role
  requesterId: string
  tickets: Ticket[]
  audit: TicketAuditEntry[]
  onArchive: (id: string, archive: boolean) => Promise<void>
  onNavigate: (view: View) => void
  onDeleteTickets: (ids: string[], reason: string, confirmation: string) => Promise<boolean>
  onOpenPhoto: (name: string, photos: DamagePhoto[], index?: number) => void
  onReadReport: (path: string | null, name: string) => void
  onStartRevision: (ticket: Ticket) => void
  onDeclineRevision: (ticket: Ticket) => void
}) {
  const dialogs = useAppDialogs()
  const [archiveFilter, setArchiveFilter] = useState<'active' | 'archived'>('active')
  const roleTickets = role === 'guru' ? tickets.filter((ticket) => ticket.requesterId === requesterId) : tickets
  const shown = roleTickets.filter((ticket) => ticket.isArchived === (archiveFilter === 'archived'))
  const isAdmin = role === 'admin'
  const exportColumns = ['Nomor', 'Judul', 'Kategori', 'Fasilitas', 'Jumlah rusak', 'Nama ruangan', 'Lokasi', 'Tingkat kerusakan', 'Deskripsi', 'Pengaju', 'Tanggal', 'Status']
  const exportRows = shown.map((ticket) => [
    ticket.number, ticket.title, ticket.category, ticket.equipment,
    String(ticket.damagedQuantity ?? ''), ticket.roomName ?? '', ticket.location,
    ticket.damageSeverity ? DAMAGE_SEVERITY_LABELS[ticket.damageSeverity] : '', ticket.description,
    ticket.requesterName, formatShortDate(ticket.createdAt), TICKET_LABELS[ticket.status],
  ])
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([])
  const [deletingTickets, setDeletingTickets] = useState(false)
  const allTicketsSelected = shown.length > 0 && shown.every((ticket) => selectedTicketIds.includes(ticket.id))
  const visibleSelectedTicketIds = selectedTicketIds.filter((id) => shown.some((ticket) => ticket.id === id))

  function toggleTicketSelection(ticketId: string) {
    setSelectedTicketIds((current) => current.includes(ticketId)
      ? current.filter((id) => id !== ticketId)
      : [...current, ticketId])
  }

  function toggleAllTicketSelection() {
    setSelectedTicketIds((current) => allTicketsSelected
      ? current.filter((id) => !shown.some((ticket) => ticket.id === id))
      : [...new Set([...current, ...shown.map((ticket) => ticket.id)])])
  }

  async function deleteSelectedTickets() {
    if (visibleSelectedTicketIds.length === 0 || deletingTickets) return
    const reason = await dialogs.prompt({ title: 'Hapus laporan permanen', message: 'Tuliskan alasan penghapusan permanen.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Penghapusan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' })
    if (!reason) return
    const confirmation = await dialogs.prompt({ title: 'Konfirmasi penghapusan', message: 'Tindakan ini tidak dapat dibatalkan. Ketik HAPUS untuk melanjutkan.', inputLabel: 'Ketik HAPUS', matchValue: 'HAPUS', matchLabel: 'Teks konfirmasi harus sama persis dengan HAPUS.' })
    if (!confirmation) return
    setDeletingTickets(true)
    try {
      const deleted = await onDeleteTickets(visibleSelectedTicketIds, reason.trim(), 'DELETE')
      if (deleted) setSelectedTicketIds((current) => current.filter((id) => !visibleSelectedTicketIds.includes(id)))
    } finally {
      setDeletingTickets(false)
    }
  }

  return (
    <div className="page-stack">
      <PageIntro
        title="Laporan kerusakan"
        description="Catat kerusakan fasilitas dan ikuti tahap pemeriksaannya sampai selesai."
        action={<div className="page-intro-actions"><ReportExportActions title="Laporan kerusakan" filename={`laporan-kerusakan-${todayLocal()}.xlsx`} columns={exportColumns} rows={exportRows} />{role === 'guru' && <button className="button button-primary" onClick={() => onNavigate('new-ticket')}><Plus size={16} />Buat laporan</button>}</div>}
      />

      {(isAdmin || role === 'sarpras') && <div className="ticket-bulk-actions">
        <label className="field"><span>Tampilan laporan</span><select value={archiveFilter} onChange={(event) => { setArchiveFilter(event.target.value as 'active' | 'archived'); setSelectedTicketIds([]) }}><option value="active">Aktif</option><option value="archived">Diarsipkan</option></select></label>
      </div>}
      {isAdmin && archiveFilter === 'archived' && shown.length > 0 && <div className="ticket-bulk-actions">
        <label className="booking-select-control"><input type="checkbox" checked={allTicketsSelected} onChange={toggleAllTicketSelection} aria-label="Pilih semua laporan kerusakan" /><span>Pilih semua laporan</span></label>
        <button className="button button-danger" onClick={deleteSelectedTickets} disabled={visibleSelectedTicketIds.length === 0 || deletingTickets}><Trash2 size={15} />{deletingTickets ? 'Menghapus…' : `Hapus terpilih${visibleSelectedTicketIds.length > 0 ? ` (${visibleSelectedTicketIds.length})` : ''}`}</button>
      </div>}
      {shown.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Belum ada laporan kerusakan" description={role === 'guru' ? 'Buat laporan jika menemukan fasilitas yang perlu diperbaiki.' : 'Laporan yang dikirim Guru atau Wali Kelas akan tampil di sini.'} />
      ) : (
        <div className="ticket-list">
          {shown.map((ticket) => {
            return (
              <article className="panel ticket-card" key={ticket.id}>
                <div className="ticket-card-main">
                  <div className="ticket-number-line">{isAdmin && <label className="ticket-select-control"><input type="checkbox" checked={selectedTicketIds.includes(ticket.id)} onChange={() => toggleTicketSelection(ticket.id)} aria-label={`Pilih laporan ${ticket.number}`} /><span>Pilih</span></label>}<span>{ticket.number}</span><span className={statusClass(ticket.status)}>{TICKET_LABELS[ticket.status]}</span>{ticket.status === 'menunggu_kepsek' && <span className="status status-green">Direkomendasikan Sarana Prasarana</span>}</div>
                  <h3>{ticket.title}</h3>
                  <p>{ticket.equipment} · Jumlah rusak: {ticket.damagedQuantity ?? '–'} · {ticket.roomName ? `${ticket.roomName} · ${ticket.location}` : ticket.location}</p>

                  <p className="ticket-description">{ticket.description}</p>
                  <div className="ticket-meta"><span>{ticket.category}</span>{ticket.damageSeverity && <span>Tingkat kerusakan: {DAMAGE_SEVERITY_LABELS[ticket.damageSeverity]}</span>}<span>{formatShortDate(ticket.createdAt)}</span>{ticket.photos.length > 0 && <span className="photo-label"><ImagePlus size={13} /> {ticket.photos.length} foto terlampir</span>}</div>
                  {(ticket.photos.length > 0 || ticket.status === 'ditolak') && <div className={`ticket-evidence-row${ticket.photos.length > 0 ? '' : ' ticket-evidence-row-no-photo'}`}>
                    {ticket.photos.length > 0 && <figure className="ticket-photo-frame"><div className="ticket-photo-grid">{ticket.photos.map((photo, index) => <button className="ticket-photo-button" key={photo.path} onClick={() => onOpenPhoto(ticket.equipment, ticket.photos, index)} aria-label={`Buka foto ${index + 1} dari ${ticket.photos.length} untuk ${ticket.equipment}`}><Image className="ticket-photo" src={photo.url} alt={`Bukti ${ticket.equipment}, foto ${index + 1}`} width={480} height={320} unoptimized /></button>)}</div><figcaption className="ticket-photo-caption"><ImagePlus size={14} aria-hidden="true" />{ticket.photos.length} foto bukti kerusakan <span>· Pilih untuk memperbesar</span></figcaption></figure>}
                    {ticket.status === 'ditolak' && <div className="ticket-rejection-panel"><span className="ticket-rejection-label">Alasan penolakan</span><strong>Ditolak pada tahap {TICKET_LABELS[ticket.rejectionStage && ticket.rejectionStage !== 'ditolak' ? ticket.rejectionStage : 'menunggu_kepsek']}.</strong><p>{ticket.rejectionNote || 'Alasan belum dicatat.'}</p></div>}
                  </div>}
                  {ticket.sarprasReportPath && <button className="text-button report-link" onClick={() => onReadReport(ticket.sarprasReportPath ?? null, `Laporan Sarpras ${ticket.number}.pdf`)}><FileText size={14} />Baca laporan rekomendasi PDF</button>}
                  <TicketProgress status={ticket.status} rejectionStage={ticket.rejectionStage} />
                </div>
                <div className="ticket-card-side">
                  <div className="ticket-requester"><span>Pengaju</span><strong>{ticket.requesterName}</strong></div>
                  {role === 'guru' && ticket.requesterId === requesterId && <RevisionChoices
                    createdAt={ticket.createdAt} declinedAt={ticket.revisionDeclinedAt}
                    eligible={ticket.status === 'ditolak' && !ticket.isArchived && ticket.roomId !== null}
                    blockedReason={ticket.roomId === null ? 'Ruangan sudah dihapus, revisi tidak tersedia.' : undefined}
                    onRevise={() => onStartRevision(ticket)} onDecline={() => onDeclineRevision(ticket)}
                  />}
                  {(role === 'admin' || role === 'sarpras') && ['selesai', 'ditolak'].includes(ticket.status) && <button className="button button-quiet" onClick={() => onArchive(ticket.id, !ticket.isArchived)}>{ticket.isArchived ? 'Pulihkan arsip' : 'Arsipkan laporan'}</button>}
                  {audit.some((entry) => entry.ticket_id === ticket.id) && <details className="ticket-audit"><summary>Riwayat tindakan</summary><ol>{audit.filter((entry) => entry.ticket_id === ticket.id).map((entry) => <li key={entry.id}><strong>{entry.action === 'status_changed' ? 'Status berubah' : entry.action === 'archived' ? 'Diarsipkan' : entry.action === 'restored' ? 'Dipulihkan' : entry.action === 'deleted' ? 'Dihapus permanen' : entry.action === 'created' ? 'Laporan dibuat' : 'Diperbarui'}</strong><span>{new Date(entry.occurred_at).toLocaleString('id-ID')} · {entry.actor_role ?? 'Akun dihapus'}</span>{entry.reason && <p>{entry.reason}</p>}</li>)}</ol></details>}
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}

function TicketProgress({ status, rejectionStage }: {
  status: TicketStatus
  rejectionStage?: TicketStatus | null
}) {
  const rejectedIndex = status === 'ditolak'
    ? Math.max(0, TICKET_STEPS.indexOf(rejectionStage ?? 'menunggu_kepsek'))
    : -1
  const currentIndex = TICKET_STEPS.indexOf(status)
  return (
    <>
      <div className="progress-track" aria-label={`Tahap laporan: ${status === 'ditolak' ? `ditolak saat ${TICKET_LABELS[TICKET_STEPS[rejectedIndex]]}` : TICKET_LABELS[status]}`}>
        {TICKET_STEPS.map((step, index) => {
          const rejected = status === 'ditolak' && index >= rejectedIndex
          const complete = status === 'ditolak' ? index < rejectedIndex : index <= currentIndex
          return <div className={`progress-step ${complete ? 'progress-step-done' : ''} ${rejected ? 'progress-step-rejected' : ''}`} key={step}>
            <span className="progress-dot">{rejected && index === rejectedIndex ? <X size={10} /> : complete ? <Check size={10} /> : index + 1}</span>
            <span>{TICKET_LABELS[step]}</span>
          </div>
        })}
      </div>
    </>
  )
}

function NewTicketView({
  rooms,
  inventoryItems,
  photo,
  onPhotoChange,
  onRemovePhoto,
  onSubmit,
}: {
  rooms: Room[]
  inventoryItems: InventoryItem[]
  photo: PhotoSelection[]
  onPhotoChange: (event: ChangeEvent<HTMLInputElement>) => void
  onRemovePhoto: (index: number) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}) {
  const availableRooms = rooms.filter((room) => !room.isArchived && room.status === 'tersedia')
  const [selectedRoomId, setSelectedRoomId] = useState(availableRooms[0]?.id ?? '')
  const [selectedInventoryItemId, setSelectedInventoryItemId] = useState('')
  const [damagedQuantity, setDamagedQuantity] = useState('1')
  const activeRoomId = availableRooms.some((room) => room.id === selectedRoomId) ? selectedRoomId : availableRooms[0]?.id ?? ''
  const roomItems = inventoryItems.filter((item) => item.roomId === activeRoomId && item.isActive)
  const selectedItem = roomItems.find((item) => item.id === selectedInventoryItemId)
  const isOther = selectedInventoryItemId === 'other'
  const availableQuantity = selectedItem?.currentQuantity ?? 0


  return (
    <div className="page-stack narrow-page">
      <PageIntro title="Buat laporan kerusakan" description="Pilih ruangan dan barang yang rusak agar jumlahnya tercatat di dataset." />
      <form className="panel form-panel" onSubmit={onSubmit}>
        <div className="form-grid">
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
        <div className="form-footer"><span>{availableRooms.length > 0 ? 'Kolom bertanda * wajib diisi.' : 'Laporan belum dapat dibuat karena belum ada ruangan yang dikonfirmasi tersedia.'}</span><button className="button button-primary" type="submit" disabled={availableRooms.length === 0}><FilePlus2 size={16} />Kirim laporan</button></div>
      </form>
    </div>
  )
}

function roomFloorplanFloor(roomName: string, location = '', storedFloor?: 1 | 2 | 3 | null): 1 | 2 | 3 | null {
  if (storedFloor) return storedFloor
  const floor = location.match(/(?:lantai|lt\.?)\s*([123])\b/i)?.[1]
  if (floor) return Number(floor) as 1 | 2 | 3
  const name = roomName.toLowerCase()
  if (/aula|sport hall|perpustakaan/.test(name)) return 1
  if (/bahasa|komputer|\bipa\b/.test(name)) return 3
  return null
}

function roomFloorplanPosition(roomName: string, storedPosition?: 1 | 2 | 3 | null): 1 | 2 | 3 | null {
  if (storedPosition) return storedPosition
  const name = roomName.toLowerCase()
  if (/aula|bahasa/.test(name)) return 1
  if (/sport hall|komputer/.test(name)) return 2
  if (/perpustakaan|\bipa\b/.test(name)) return 3
  return null
}

function roomLocationForFloor(location: string, floor: 1 | 2 | 3): string {
  const building = location.replace(/(?:[,;]\s*|\s+)?(?:lantai|lt\.?)\s*[123]\b/ig, '').replace(/[,;]\s*$/, '').trim()
  return [building, `Lantai ${floor}`].filter(Boolean).join(', ')
}

function BookingView({
  role,
  requesterId,
  rooms,
  bookings,

  bookingDate,
  bookingRoom,
  bookingStart,
  bookingEnd,
  bookingCapacity,
  bookingLetter,
  bookingSubmitting,
  now,
  slotRows,
  activeRoom,
  bookableRooms,
  onDateChange,
  onRoomChange,
  onStartChange,
  onEndChange,
  onCapacityChange,
  onLetterChange,
  onSubmit,
  onCancel,
  onDeleteBookings,
  onArchiveHistory,
  onReadLetter,
  onReadReport,
  onStartRevision,
  onDeclineRevision,
}: {
  role: Role
  requesterId: string
  rooms: Room[]
  bookings: Booking[]
  bookingDate: string
  bookingRoom: string
  bookingStart: string
  bookingEnd: string
  bookingCapacity: string
  bookingLetter: File | null
  bookingSubmitting: boolean
  now: number
  slotRows: { start: string; end: string; blocked: boolean; manualOccupancy: boolean; approvedBooking: boolean }[]
  activeRoom: Room | undefined
  bookableRooms: Room[]
  onDateChange: (value: string) => void
  onRoomChange: (value: string) => void
  onStartChange: (value: string) => void
  onEndChange: (value: string) => void
  onCapacityChange: (value: string) => void
  onLetterChange: (event: ChangeEvent<HTMLInputElement>) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onCancel: (id: string) => void
  onDeleteBookings: (ids: string[]) => Promise<boolean>
  onArchiveHistory: (kind: Exclude<ManagedHistoryKind, 'revision_archive'>, id: string, archive: boolean) => Promise<void>
  onReadLetter: (booking: Booking) => void
  onReadReport: (path: string | null, name: string) => void
  onStartRevision: (booking: Booking) => void
  onDeclineRevision: (booking: Booking) => void
}) {
  const dialogs = useAppDialogs()
  const canRequest = role === 'guru'
  const isAdmin = role === 'admin'
  const [selectedBookingIds, setSelectedBookingIds] = useState<string[]>([])
  const [deletingBookings, setDeletingBookings] = useState(false)
  const [showArchivedHistory, setShowArchivedHistory] = useState(false)
  const [slotSelectionAnchor, setSlotSelectionAnchor] = useState<string | null>(null)
  const [selectedSlotRange, setSelectedSlotRange] = useState<{ start: string; end: string } | null>(null)
  const [slotSelectionPrevious, setSlotSelectionPrevious] = useState<{ start: string; end: string } | null>(null)
  const [slotSelectionError, setSlotSelectionError] = useState('')
  const activeRoomFloor = activeRoom ? roomFloorplanFloor(activeRoom.name, activeRoom.location, activeRoom.floorplanFloor) : null
  const [selectedFloor, setSelectedFloor] = useState<1 | 2 | 3>(activeRoomFloor ?? 1)

  useEffect(() => {
    if (activeRoomFloor) setSelectedFloor(activeRoomFloor)
  }, [activeRoom?.id, activeRoomFloor])

  useEffect(() => {
    setSlotSelectionAnchor(null)
    setSelectedSlotRange(null)
    setSlotSelectionPrevious(null)
    setSlotSelectionError('')
  }, [bookingDate, bookingRoom])

  function selectScheduleSlot(slot: { start: string; end: string }) {
    setSlotSelectionError('')
    const isSelected = Boolean(selectedSlotRange
      && slot.start >= selectedSlotRange.start && slot.end <= selectedSlotRange.end)
    if (isSelected) {
      setSlotSelectionAnchor(null)
      setSelectedSlotRange(null)
      if (slotSelectionPrevious) {
        onStartChange(slotSelectionPrevious.start)
        onEndChange(slotSelectionPrevious.end)
      }
      setSlotSelectionPrevious(null)
      return
    }

    if (!slotSelectionAnchor) {
      setSlotSelectionPrevious({ start: bookingStart, end: bookingEnd })
      setSlotSelectionAnchor(slot.start)
      setSelectedSlotRange({ start: slot.start, end: slot.end })
      onStartChange(slot.start)
      onEndChange(slot.end)
      return
    }

    const anchorSlot = slotRows.find((row) => row.start === slotSelectionAnchor)
    if (!anchorSlot) {
      setSlotSelectionPrevious({ start: bookingStart, end: bookingEnd })
      setSlotSelectionAnchor(slot.start)
      setSelectedSlotRange({ start: slot.start, end: slot.end })
      onStartChange(slot.start)
      onEndChange(slot.end)
      return
    }

    const start = slot.start < slotSelectionAnchor ? slot.start : slotSelectionAnchor
    const end = slot.end > anchorSlot.end ? slot.end : anchorSlot.end
    const crossesBlockedSlot = slotRows.some((row) => row.blocked && overlaps(start, end, row.start, row.end))
    if (crossesBlockedSlot) {
      setSlotSelectionError('Rentang pilihan melewati jadwal yang sudah terisi. Pilih rentang lain.')
      return
    }

    setSlotSelectionAnchor(null)
    setSelectedSlotRange({ start, end })
    onStartChange(start)
    onEndChange(end)
  }
  const userBookings = (canRequest ? bookings.filter((booking) => booking.requesterId === requesterId) : bookings)
    .filter((booking) => canRequest || Boolean(booking.isArchived) === showArchivedHistory)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  const exportableBookings = userBookings.filter((booking) => booking.createdAt)
  const exportColumns = ['Ruangan', 'Lokasi', 'Pengaju', 'Tanggal', 'Mulai', 'Selesai', 'Kapasitas', 'Keperluan', 'Nama surat', 'Status', 'Catatan penolakan']
  const exportRows = exportableBookings.map((booking) => {
    const room = rooms.find((item) => item.id === booking.roomId)
    return [room?.name ?? 'Ruangan tidak ditemukan', room?.location ?? '', booking.requester,
      formatDate(booking.date), booking.start, booking.end, String(booking.requestedCapacity),
      booking.purpose, booking.letterName ?? '', BOOKING_LABELS[booking.status], booking.rejectionNote ?? '']
  })
  const displayRooms = rooms
  const selectedCapacity = Number(bookingCapacity) || 0
  const capacityFits = selectedCapacity > 0 && selectedCapacity <= (activeRoom?.capacity ?? 0)
  const bookingConflict = activeRoom
    ? findBookingConflict(bookings, activeRoom.id, bookingDate, bookingStart, bookingEnd)
    : undefined
  const reservationQueue = bookings
    .filter((booking) => booking.roomId === bookingRoom && booking.date === bookingDate && ACTIVE_BOOKING_STATUSES.has(booking.status))
    .sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end))
  const visibleReservationQueue = reservationQueue.filter((booking) =>
    booking.date !== todayLocal() || booking.status !== 'disetujui' ||
    new Date(`${booking.date}T${booking.end}:00`).getTime() > now,
  )
  const manualOccupancyActive = Boolean(activeRoom?.occupiedFrom && activeRoom.occupiedUntil &&
    new Date(activeRoom.occupiedFrom).getTime() <= now && new Date(activeRoom.occupiedUntil).getTime() > now)
  const manualOccupancyTouchesDate = Boolean(activeRoom?.occupiedFrom && activeRoom.occupiedUntil &&
    activeRoom.occupiedFrom.slice(0, 10) <= bookingDate && activeRoom.occupiedUntil.slice(0, 10) >= bookingDate)
  const manualOccupancyConflict = Boolean(activeRoom && roomOccupancyOverlaps(activeRoom, bookingDate, bookingStart, bookingEnd))
  const selectedTimePassed = now > 0 && bookingDate === todayLocal() &&
    new Date(`${bookingDate}T${bookingStart}:00`).getTime() <= now
  const floorplanFloor = selectedFloor
  const roomsOnFloor = rooms
    .filter((room) => !room.isArchived && room.status === 'tersedia'
      && roomFloorplanFloor(room.name, room.location, room.floorplanFloor) === floorplanFloor)
  const floorplanSlots = (floorplanFloor === 1 ? [
    { key: 'position-1', position: 1, left: '26.35%' },
    { key: 'position-2', position: 2, left: '49.8%' },
    { key: 'position-3', position: 3, left: '73.05%' },
  ] : [
    { key: 'position-1', position: 1, left: '11.35%' },
    { key: 'position-2', position: 2, left: '40.075%' },
    { key: 'position-3', position: 3, left: '68.8%' },
  ]).map((slot) => ({
    ...slot,
    style: { left: slot.left, top: '13.4%', width: '20%', height: '74.6%' },
  }))
  const floorplanAreas = floorplanSlots.map((slot) => ({
    ...slot,
    room: roomsOnFloor.find((candidate) => roomFloorplanPosition(candidate.name, candidate.floorplanPosition) === slot.position) ?? null,
  }))
  const assignedRoomIds = new Set(floorplanAreas.flatMap((area) => area.room ? [area.room.id] : []))
  const unmappedFloorplanRooms = roomsOnFloor.filter((room) => !assignedRoomIds.has(room.id))
  const allBookingsSelected = userBookings.length > 0 && userBookings.every((booking) => selectedBookingIds.includes(booking.id))
  const visibleSelectedBookingIds = selectedBookingIds.filter((id) => userBookings.some((booking) => booking.id === id))

  function toggleBookingSelection(bookingId: string) {
    setSelectedBookingIds((current) => current.includes(bookingId)
      ? current.filter((id) => id !== bookingId)
      : [...current, bookingId])
  }

  function toggleAllBookingSelection() {
    setSelectedBookingIds((current) => allBookingsSelected
      ? current.filter((id) => !userBookings.some((booking) => booking.id === id))
      : [...new Set([...current, ...userBookings.map((booking) => booking.id)])])
  }

  async function deleteSelectedBookings() {
    if (visibleSelectedBookingIds.length === 0 || deletingBookings) return
    const confirmed = await dialogs.confirm(`Hapus ${visibleSelectedBookingIds.length} riwayat booking yang dipilih? Tindakan ini tidak dapat dibatalkan.`)
    if (!confirmed) return
    setDeletingBookings(true)
    try {
      const deleted = await onDeleteBookings(visibleSelectedBookingIds)
      if (deleted) setSelectedBookingIds((current) => current.filter((id) => !visibleSelectedBookingIds.includes(id)))
    } finally {
      setDeletingBookings(false)
    }
  }

  return (
    <div className="page-stack">
      <PageIntro title="Booking ruangan" description="Pilih ruangan dan waktu yang tersedia. Permintaan akan direkomendasikan Wakasek Sarpras sebelum diputuskan Kepala Sekolah." />
      <div className="booking-layout">
        <section className="panel booking-form-panel">
          <div className="panel-heading panel-heading-spaced">
            <div><h3>Ajukan penggunaan ruangan</h3><p>Jadwal operasional sekolah: Senin sampai Minggu, 07.00–16.00.</p></div>
            <span className="panel-icon"><CalendarDays size={19} /></span>
          </div>
          {canRequest ? (
            <form className="booking-form" onSubmit={onSubmit}>
              <label className="field">
                <span>Ruangan</span>
                <select value={bookingRoom} onChange={(event) => { setSlotSelectionAnchor(null); setSelectedSlotRange(null); setSlotSelectionPrevious(null); onRoomChange(event.target.value) }}>
                  {bookableRooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}
                  {bookableRooms.length === 0 && <option value="">Belum ada ruangan tersedia</option>}
                </select>
              </label>
              <label className="field">
                <span>Tanggal penggunaan</span>
                <input type="date" value={bookingDate} min={todayLocal()} onChange={(event) => { setSlotSelectionAnchor(null); setSelectedSlotRange(null); setSlotSelectionPrevious(null); onDateChange(event.target.value) }} required />
              </label>
              <div className="field-row">
                <label className="field">
                  <span>Mulai</span>
                  <input type="time" name="start" value={bookingStart} step={60} onChange={(event) => { setSlotSelectionAnchor(null); setSelectedSlotRange(null); setSlotSelectionPrevious(null); onStartChange(event.target.value) }} required />
                </label>
                <label className="field">
                  <span>Selesai</span>
                  <input type="time" name="end" value={bookingEnd} step={60} onChange={(event) => { setSlotSelectionAnchor(null); setSelectedSlotRange(null); setSlotSelectionPrevious(null); onEndChange(event.target.value) }} required />
                </label>
              </div>
              <label className="field">
                <span>Kapasitas yang dibutuhkan</span>
                <input name="requestedCapacity" type="number" min="1" value={bookingCapacity} onChange={(event) => onCapacityChange(event.target.value)} required />
                <small>Kapasitas maksimal ruangan {activeRoom?.capacity ?? 0} orang.</small>
              </label>
              <label className="field">
                <span>Keperluan</span>
                <textarea name="purpose" rows={3} placeholder="Tuliskan kegiatan dan unit pemohon." required />
              </label>
              <label className="field">
                <span>Surat pengajuan <b>*</b><small>PDF, maksimal 8 MB</small></span>
                <span className="upload-control"><Upload size={17} /><span>{bookingLetter?.name ?? 'Pilih surat pengajuan PDF'}</span><input aria-label="Unggah surat pengajuan PDF" type="file" accept="application/pdf,.pdf" onChange={onLetterChange} required /></span>
              </label>
              <div className="form-note"><ShieldCheck size={16} />Surat PDF disimpan privat di Supabase dan hanya dapat dibaca pengaju serta reviewer yang berwenang.</div>
              <div className="schedule-footnote">Satu ruangan hanya dapat dipakai satu booking pada satu waktu. Booking yang masih ditinjau juga menahan jadwal. Pilih waktu per menit, booking berikutnya bisa dimulai setelah booking sebelumnya selesai.</div>
              <button className="button button-primary button-wide" type="submit" disabled={!activeRoom || bookingSubmitting}><CalendarDays size={16} />{bookingSubmitting ? 'Menyimpan surat…' : 'Ajukan booking'}</button>
            </form>
          ) : (
            <div className="notice-card"><ShieldCheck size={19} /><p>Pengajuan booking dibuat oleh Guru atau Wali Kelas. Sebagai {roleLabel(role)}, kamu dapat meninjau jadwal dan melihat status permintaan.</p></div>
          )}
        </section>

        <section className="panel schedule-panel">
          <div className="panel-heading">
            <div><h3>Ketersediaan jadwal</h3><p>{activeRoom?.name ?? 'Pilih ruangan'} · {formatDate(bookingDate)}</p></div>
          </div>
          {activeRoom && !activeRoomFloor && <p className="floorplan-unavailable">Denah untuk {activeRoom.name} belum tersedia.</p>}
          {rooms.some((room) => roomFloorplanFloor(room.name, room.location, room.floorplanFloor)) && <section className="booking-floorplan" aria-label={`Denah lantai ${floorplanFloor}`}>
            <div className="floorplan-heading">
              <span>Denah lantai</span>
              <div className="floorplan-controls" role="group" aria-label="Pilih lantai denah">
                {[1, 2, 3].map((floor) => <button key={floor} type="button" className={`floorplan-floor-button${selectedFloor === floor ? ' floorplan-floor-button-active' : ''}`} aria-pressed={selectedFloor === floor} onClick={() => setSelectedFloor(floor as 1 | 2 | 3)}>Lantai {floor}</button>)}
              </div>
              <strong>{activeRoomFloor === floorplanFloor ? activeRoom?.name : 'Pilih ruangan'}</strong>
            </div>
            <div className={`floorplan-canvas floorplan-canvas-${floorplanFloor}`}>
              <Image src={floorplanFloor === 1 ? '/denah/lantai-1.svg?rev=11' : floorplanFloor === 2 ? '/denah/lantai-2.svg?rev=12' : '/denah/lantai-3.svg?rev=11'} alt={`Denah lantai ${floorplanFloor} SMP Habibi Bina Cendikia`} fill sizes="(max-width: 800px) 100vw, 520px" unoptimized />
              {floorplanAreas.map((area) => area.room && <button key={area.key} type="button" className={`floorplan-area floorplan-area-${area.key}${area.room.id === activeRoom?.id ? ' floorplan-area-selected' : ''}`} style={area.style} disabled={!canRequest} aria-pressed={area.room.id === activeRoom?.id} onClick={() => onRoomChange(area.room!.id)} aria-label={`${area.room.name}${area.room.id === activeRoom?.id ? ', ruangan terpilih' : ', pilih ruangan'}`}><span>{area.room.name}</span></button>)}
            </div>
            {unmappedFloorplanRooms.length > 0 && <div className="floorplan-unmapped">
              <span>Ruangan lain di lantai {floorplanFloor}</span>
              <div>{unmappedFloorplanRooms.map((room) => <button key={room.id} type="button" className={room.id === activeRoom?.id ? 'floorplan-unmapped-active' : ''} disabled={!canRequest} aria-pressed={room.id === activeRoom?.id} onClick={() => onRoomChange(room.id)}>{room.name}</button>)}</div>
              <small>Posisi ruang baru belum ditandai pada denah.</small>
            </div>}
            {canRequest && <p className="floorplan-help">Pilih ruang pada denah atau daftar untuk mengganti ruangan booking.</p>}
          </section>}
          <div className="schedule-legend"><span><i className="legend-free" />Waktu kosong</span><span><i className="legend-busy" />Menunggu konfirmasi</span><span><i className="legend-approved" />Booking dikonfirmasi</span></div>
          {!dateIsValid(bookingDate) && <div className="inline-warning">Pilih tanggal booking yang valid.</div>}
          {selectedTimePassed && <div className="inline-warning">Jam mulai yang dipilih sudah lewat. Pilih jam berikutnya untuk hari ini atau pilih tanggal lain.</div>}
          {manualOccupancyConflict && activeRoom?.occupiedUntil && <div className="inline-warning">Waktu pilihan bertabrakan dengan pemakaian ruangan sampai {formatLocalDateTime(activeRoom.occupiedUntil)}.</div>}
          {bookingConflict && <div className="inline-warning">Waktu pilihan bertabrakan dengan booking {bookingConflict.start} sampai {bookingConflict.end}.</div>}
          <div className="schedule-queue" aria-live="polite">
            {manualOccupancyTouchesDate && activeRoom?.occupiedFrom && activeRoom.occupiedUntil && <p><strong>Pemakaian yang dicatat Admin: {formatLocalDateTime(activeRoom.occupiedFrom)} sampai {formatLocalDateTime(activeRoom.occupiedUntil)}.</strong></p>}
            {manualOccupancyActive && activeRoom?.occupiedUntil && <p><strong>Ruangan sedang terpakai sampai {formatLocalDateTime(activeRoom.occupiedUntil)}.</strong></p>}
            {visibleReservationQueue.length > 0
              ? visibleReservationQueue.map((booking) => {
                const isInUse = booking.status === 'disetujui' && booking.date === todayLocal() &&
                  new Date(`${booking.date}T${booking.start}:00`).getTime() <= now &&
                  new Date(`${booking.date}T${booking.end}:00`).getTime() > now
                const approvedIndex = reservationQueue
                  .filter((item) => item.status === 'disetujui')
                  .findIndex((item) => item.id === booking.id)
                const label = booking.status === 'diajukan_sarpras'
                  ? 'Menunggu Sarpras'
                  : booking.status === 'menunggu_kepsek'
                    ? 'Menunggu Kepala Sekolah'
                    : isInUse ? 'Sedang digunakan'
                      : approvedIndex === 0 ? 'Jadwal disetujui'
                        : `Antrean disetujui, urutan ${approvedIndex + 1}`
                return <p key={booking.id}><strong>{label}:</strong> {booking.start}–{booking.end} · {booking.requestedCapacity} orang</p>
              })
              : <p>Belum ada booking terjadwal pada tanggal ini.</p>}
          </div>
          <div className="slot-grid">
            {slotRows.map((slot) => {
              const slotPassed = now > 0 && bookingDate === todayLocal() &&
                new Date(`${bookingDate}T${slot.end}:00`).getTime() <= now
              const selected = Boolean(selectedSlotRange && slot.start >= selectedSlotRange.start && slot.end <= selectedSlotRange.end)
              const slotStateClass = slotPassed ? 'slot-past' : slot.manualOccupancy ? 'slot-busy' : slot.approvedBooking ? 'slot-approved' : slot.blocked ? 'slot-busy' : 'slot-free'
              return <button type="button" className={`slot ${slotStateClass}${selected ? ' slot-selected' : ''}`} key={slot.start}
                disabled={!canRequest || slotPassed || slot.blocked}
                aria-pressed={selected}
                onClick={() => selectScheduleSlot(slot)}>
                <span>{slot.start}–{slot.end}</span>
                <small>{slotPassed ? 'Waktu sudah lewat' : slot.manualOccupancy ? 'Pemakaian ruangan' : slot.approvedBooking ? 'Booking dikonfirmasi' : slot.blocked ? 'Menunggu konfirmasi' : selected ? 'Dipilih' : 'Waktu kosong'}</small>
              </button>
            })}
          </div>
          {slotSelectionError && <p className="inline-warning" role="alert">{slotSelectionError}</p>}
          <div className="schedule-footnote">Pilih satu slot kosong sebagai awal, lalu slot kosong lain sebagai batas akhir. Semua slot kosong di antaranya ikut masuk ke rentang booking.</div>
        </section>
      </div>

      <section className="panel booking-history-panel">
        <div className="panel-heading"><div><h3>{canRequest ? 'Pengajuan saya' : showArchivedHistory ? 'Arsip booking' : 'Daftar pengajuan booking'}</h3><p>Status rekomendasi, persetujuan, dan dokumen booking</p></div><div className="booking-history-actions">{!canRequest && <button className="button button-quiet" type="button" onClick={() => { setShowArchivedHistory((value) => !value); setSelectedBookingIds([]) }}>{showArchivedHistory ? 'Lihat riwayat aktif' : 'Lihat arsip'}</button>}<ReportExportActions title="Booking ruangan" filename={`booking-ruangan-${todayLocal()}.xlsx`} columns={exportColumns} rows={exportRows} />{isAdmin && showArchivedHistory && userBookings.length > 0 && <button className="button button-danger" onClick={deleteSelectedBookings} disabled={visibleSelectedBookingIds.length === 0 || deletingBookings}><Trash2 size={15} />{deletingBookings ? 'Menghapus…' : `Hapus terpilih${visibleSelectedBookingIds.length > 0 ? ` (${visibleSelectedBookingIds.length})` : ''}`}</button>}</div></div>
        {userBookings.length === 0 ? (
          <EmptyState icon={CalendarDays} title="Belum ada pengajuan booking" description="Permintaan booking akan muncul setelah diajukan." />
        ) : (
          <div className="table-wrap"><table><thead><tr><th>Ruangan</th><th>Pengaju</th><th>Tanggal</th><th>Waktu</th><th>Keperluan</th><th>Status</th>{isAdmin && showArchivedHistory && <th><label className="booking-select-control"><input type="checkbox" checked={allBookingsSelected} onChange={toggleAllBookingSelection} aria-label="Pilih semua booking arsip" /><span>Pilih</span></label></th>}<th>PDF</th>{canRequest && <><th>Revisi</th><th>Aksi</th></>}{!canRequest && (role === 'sarpras' || (isAdmin && showArchivedHistory)) && <th>Kelola</th>}</tr></thead>
            <tbody>{userBookings.map((booking) => {
              const room = rooms.find((item) => item.id === booking.roomId)
              const roomExists = Boolean(room)
              return <tr key={booking.id}>
                <td><strong>{room?.name ?? booking.roomNameSnapshot ?? 'Ruangan sudah dihapus'}</strong><small>{room?.location ?? (booking.roomNameSnapshot ? 'Riwayat ruangan yang sudah dihapus' : '')}</small></td>
                <td>{booking.requester}</td>
                <td>{formatDate(booking.date)}</td>
                <td>{booking.start}–{booking.end}</td>
                <td>{booking.purpose}<small>{booking.requestedCapacity} orang · {booking.letterName ?? 'Surat belum dilampirkan'}</small></td>
                <td><span className={statusClass(booking.status)}>{booking.isArchived ? 'Diarsipkan' : BOOKING_LABELS[booking.status]}</span>{booking.archiveReason && <small>Alasan arsip: {booking.archiveReason}</small>}{booking.status === 'menunggu_kepsek' && <small className="recommendation-status">Direkomendasikan Sarana Prasarana</small>}{booking.status === 'ditolak' && booking.rejectionNote && <small className="rejection-note">Ditolak pada tahap {booking.rejectionStage ? BOOKING_LABELS[booking.rejectionStage] : 'persetujuan Kepala Sekolah'}: {booking.rejectionNote}</small>}</td>
                {isAdmin && showArchivedHistory && <td className="booking-select-cell"><label><input type="checkbox" checked={selectedBookingIds.includes(booking.id)} onChange={() => toggleBookingSelection(booking.id)} aria-label={`Pilih booking arsip ${booking.requester}, ${formatDate(booking.date)} pukul ${booking.start}`} /></label></td>}
                <td><div className="pdf-actions">{booking.letterId && <button className="table-action" onClick={() => onReadLetter(booking)}>Surat PDF</button>}{booking.sarprasReportPath && <button className="table-action" onClick={() => onReadReport(booking.sarprasReportPath ?? null, `Laporan Sarpras ${room?.name ?? 'booking'}.pdf`)}>Laporan Sarpras</button>}{!booking.letterId && !booking.sarprasReportPath && <span>Belum ada</span>}</div></td>
                {canRequest && <td><RevisionChoices createdAt={booking.createdAt} declinedAt={booking.revisionDeclinedAt} eligible={booking.status === 'ditolak' && roomExists} blockedReason={!roomExists ? 'Ruangan sudah dihapus, revisi tidak tersedia.' : undefined} onRevise={() => onStartRevision(booking)} onDecline={() => onDeclineRevision(booking)} /></td>}
                {canRequest && <td>{['diajukan_sarpras', 'menunggu_kepsek'].includes(booking.status) && <button className="table-action table-action-danger" onClick={() => onCancel(booking.id)}>Batalkan</button>}</td>}
                {!canRequest && role === 'sarpras' && <td>{['disetujui', 'ditolak', 'dibatalkan'].includes(booking.status) && <button className="table-action" type="button" onClick={() => { void onArchiveHistory('booking', booking.id, !booking.isArchived) }}>{booking.isArchived ? 'Pulihkan' : 'Arsipkan'}</button>}</td>}
                {!canRequest && isAdmin && showArchivedHistory && <td><button className="table-action table-action-danger" type="button" onClick={() => { void onDeleteBookings([booking.id]) }}>Hapus permanen</button></td>}
              </tr>
            })}</tbody>
          </table></div>
        )}
      </section>

      <section className="room-reference-row" aria-label="Informasi data ruangan">
        {displayRooms.map((room) => {
          const currentUse = currentRoomUse(room, bookings, now)
          return <div className="room-reference" key={room.id}><span className="room-ref-icon"><Building2 size={16} /></span><div><strong>{room.name}</strong><small>{room.code} · {room.capacity} orang</small></div><span className={currentUse ? 'room-status room-status-pending' : room.status === 'tersedia' ? 'room-status room-status-open' : 'room-status room-status-pending'}>{currentUse?.label ?? (room.status === 'tersedia' ? 'Tersedia' : 'Tentatif')}</span></div>
        })}
        <p className="source-note">Status awal mengikuti file data prasarana sekolah. Ruang berstatus Terpakai tidak ditawarkan untuk booking.</p>
      </section>
    </div>
  )
}

function DatasetView({ role, userId, rooms, inventoryItems, procurementRequests, stockHistory, stockHistoryError, onNotice, onAddItem, onSaveInventorySettings, onArchiveItem, onArchiveStockHistory, onDeleteStockHistory, onSubmitProcurement, onStartRevision, onDeclineRevision, onArchiveHistory, onDeleteHistory }: {
  role: Role
  userId: string
  rooms: Room[]
  inventoryItems: InventoryItem[]
  procurementRequests: ProcurementRequest[]
  stockHistory: InventoryStockHistory[]
  stockHistoryError: string
  onNotice: (message: string) => void
  onSaveInventorySettings: (itemId: string, quantity: number, minimumStock: number) => Promise<boolean>
  onArchiveStockHistory: (historyId: number, archive: boolean) => Promise<boolean>
  onDeleteStockHistory: (historyId: number) => Promise<boolean>
  onSubmitProcurement: (item: InventoryItem, quantity: number, reason: string) => Promise<boolean>
  onAddItem: (roomId: string, name: string, quantity: number) => Promise<boolean>

  onArchiveItem: (itemId: string) => Promise<boolean>
  onStartRevision: (request: ProcurementRequest) => void
  onDeclineRevision: (request: ProcurementRequest) => void
  onArchiveHistory: (kind: Exclude<ManagedHistoryKind, 'revision_archive'>, id: string, archive: boolean) => Promise<void>
  onDeleteHistory: (kind: ManagedHistoryKind, ids: string[]) => Promise<boolean>
}) {
  const dialogs = useAppDialogs()
  const [selectedRoom, setSelectedRoom] = useState('all')
  const [newRoomId, setNewRoomId] = useState(rooms[0]?.id ?? '')
  const [newItemName, setNewItemName] = useState('')
  const [newItemQuantity, setNewItemQuantity] = useState('1')
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({})
  const [minimumDrafts, setMinimumDrafts] = useState<Record<string, string>>({})
  const [showArchivedStockHistory, setShowArchivedStockHistory] = useState(false)
  const [savingItemId, setSavingItemId] = useState<string | null>(null)
  const [addingItem, setAddingItem] = useState(false)
  const isManager = role === 'admin' || role === 'sarpras'
  const visibleRooms = selectedRoom === 'all' ? rooms : rooms.filter((room) => room.id === selectedRoom)
  const exportTitle = selectedRoom === 'all' ? 'Dataset barang, semua ruangan' : `Dataset barang, ${visibleRooms[0]?.name ?? 'ruangan'}`
  const exportColumns = ['Nama barang', 'Qty awal', 'Qty terkini', 'Rusak', 'Dipinjam', 'Stok minimum']
  const exportGroups = visibleRooms.map((room) => ({
    title: `${room.name} · ${room.location}`,
    rows: inventoryItems.filter((item) => item.roomId === room.id && item.isActive).map((item) => [
      item.name, String(item.quantity ?? 0), String(item.currentQuantity ?? 0), String(item.activeDamagedQuantity), String(item.activeLoanedQuantity), String(item.minimumStock),
    ]),
  }))
  const exportRows = exportGroups.flatMap((group) => group.rows)
  const exportRoomSlug = (selectedRoom === 'all' ? 'semua-ruangan' : visibleRooms[0]?.name ?? 'ruangan')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  const activeRooms = rooms.filter((room) => !room.isArchived)
  const activeNewRoomId = activeRooms.some((room) => room.id === newRoomId) ? newRoomId : activeRooms[0]?.id ?? ''
  const visibleStockHistory = stockHistory.filter((entry) => entry.isArchived === showArchivedStockHistory)
  const stockHistoryColumns = ['Waktu', 'Nama barang', 'Diatur oleh', 'Peran', 'Alasan', 'Qty awal sebelum', 'Qty awal sesudah', 'Batas minimum sebelum', 'Batas minimum sesudah', ...(showArchivedStockHistory ? ['Alasan arsip'] : [])]
  const stockHistoryRows = visibleStockHistory.map((entry) => [
    new Date(entry.occurredAt).toLocaleString('id-ID'), entry.itemName, entry.actorName,
    entry.actorRole === 'sarpras' ? 'Wakasek Sarpras' : 'Admin', entry.reason,
    String(entry.quantityBefore), String(entry.quantityAfter),
    String(entry.minimumStockBefore), String(entry.minimumStockAfter),
    ...(showArchivedStockHistory ? [entry.archiveReason ?? ''] : []),
  ])

  async function addItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newItemName.trim()
    const quantity = Number(newItemQuantity)
    if (!activeNewRoomId || !name || !Number.isInteger(quantity) || quantity < 0) return
    setAddingItem(true)
    try {
      if (await onAddItem(activeNewRoomId, name, quantity)) {
        setNewItemName('')
        setNewItemQuantity('1')
      }
    } finally {
      setAddingItem(false)
    }
  }

  async function saveInventoryItem(item: InventoryItem, quantity: number, minimumStock: number) {
    if (savingItemId) return
    const quantityChanged = quantity !== item.quantity
    const minimumChanged = minimumStock !== item.minimumStock
    if (quantityChanged && (!Number.isInteger(quantity) || quantity < item.activeDamagedQuantity + item.activeLoanedQuantity)) return
    if (minimumChanged && (!Number.isInteger(minimumStock) || minimumStock < 0)) return
    if (!quantityChanged && !minimumChanged) return

    setSavingItemId(item.id)
    try {
      if (!await onSaveInventorySettings(item.id, quantity, minimumStock)) return
      if (quantityChanged) setQuantityDrafts((current) => { const next = { ...current }; delete next[item.id]; return next })
      if (minimumChanged) setMinimumDrafts((current) => { const next = { ...current }; delete next[item.id]; return next })
    } finally {
      setSavingItemId(null)
    }
  }

  async function removeItem(item: InventoryItem, roomName: string) {
    if (savingItemId || !await dialogs.confirm(`Hapus ${item.name} dari dataset ${roomName}? Laporan lama tetap tersimpan.`)) return
    setSavingItemId(item.id)
    try {
      await onArchiveItem(item.id)
    } finally {
      setSavingItemId(null)
    }
  }

  return (
    <div className="page-stack">
      <PageIntro title="Dataset" description="Pantau stok tersedia, barang rusak, peminjaman aktif, dan kebutuhan pengadaan." />
      <section className="panel dataset-panel">
        <div className="dataset-toolbar">
          <div className="dataset-toolbar-main">
            <h3>Dataset barang per ruangan</h3>
            <ReportExportActions title={exportTitle} filename={`dataset-${exportRoomSlug}-${todayLocal()}.xlsx`} columns={exportColumns} rows={exportRows} groups={exportGroups} />
          </div>
          <label className="dataset-filter">
            <span>Ruangan</span>
            <select value={selectedRoom} onChange={(event) => setSelectedRoom(event.target.value)}>
              <option value="all">Semua ruangan</option>
              {rooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}
            </select>
          </label>
        </div>

        {isManager && <form className="dataset-add-form" onSubmit={addItem}>
          <label className="field">
            <span>Ruangan</span>
            <select value={activeNewRoomId} onChange={(event) => setNewRoomId(event.target.value)} required>
              <option value="" disabled>Pilih ruangan</option>
              {activeRooms.map((room) => <option value={room.id} key={room.id}>{room.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Nama barang atau fasilitas</span>
            <span>Nama barang</span>
            <input value={newItemName} onChange={(event) => setNewItemName(event.target.value)} maxLength={120} required />
          </label>
          <label className="field">
            <span>Qty</span>
            <input type="number" min="0" step="1" value={newItemQuantity} onChange={(event) => setNewItemQuantity(event.target.value)} required />
          </label>
          <button className="button button-primary" type="submit" disabled={addingItem || rooms.length === 0}><Plus size={15} />Tambah barang</button>
        </form>}

        <div className="dataset-room-list">
          {visibleRooms.map((room) => {
            const roomItems = inventoryItems.filter((item) => item.roomId === room.id && item.isActive)
            return <section className="dataset-room" key={room.id} aria-labelledby={`dataset-${room.id}`}>
              <h3 id={`dataset-${room.id}`}>{room.name}</h3>
              {roomItems.length === 0 ? <p className="dataset-empty">Belum ada barang di dataset ruangan ini.</p> : (
                <div className="table-wrap">
                  <table className={`dataset-table${isManager ? ' dataset-table-managed' : ''}`} aria-label={`Dataset ${room.name}`}>
                    <thead><tr><th scope="col">Nama barang</th><th scope="col">Qty awal</th><th scope="col">Qty terkini</th><th scope="col">Rusak</th><th scope="col">Dipinjam</th><th scope="col">Stok minimum</th>{isManager && <th scope="col">Kelola</th>}</tr></thead>
                    <tbody>{roomItems.map((item) => {
                      const quantityValue = quantityDrafts[item.id] ?? String(item.quantity ?? 0)
                      const parsedQuantity = Number(quantityValue)
                      const quantityChanged = parsedQuantity !== item.quantity
                      const quantityValid = quantityValue.trim() !== '' && Number.isInteger(parsedQuantity) && parsedQuantity >= item.activeDamagedQuantity + item.activeLoanedQuantity
                      const minimumValue = minimumDrafts[item.id] ?? String(item.minimumStock)
                      const parsedMinimum = Number(minimumValue)
                      const minimumChanged = parsedMinimum !== item.minimumStock
                      const minimumValid = minimumValue.trim() !== '' && Number.isInteger(parsedMinimum) && parsedMinimum >= 0
                      const rowChanged = quantityChanged || minimumChanged
                      const rowValid = (!quantityChanged || quantityValid) && (!minimumChanged || minimumValid)
                      return <tr key={item.id}>
                        <td>{item.name}</td>
                        <td>{isManager ? <input className="dataset-quantity-input" aria-label={`Qty awal ${item.name}`} type="number" min={item.activeDamagedQuantity} step="1" value={quantityValue} onChange={(event) => setQuantityDrafts((current) => ({ ...current, [item.id]: event.target.value }))} /> : item.quantity ?? 0}</td>
                        <td>{item.currentQuantity ?? 0}</td>
                        <td>{item.activeDamagedQuantity > 0 ? <span className="dataset-damaged-count">{item.activeDamagedQuantity}</span> : '0'}</td>
                        <td>{item.activeLoanedQuantity > 0 ? <span className="dataset-loaned-count">{item.activeLoanedQuantity}</span> : '0'}</td>
                        <td>{isManager ? <input className="dataset-quantity-input" aria-label={`Stok minimum ${item.name}`} type="number" min="0" step="1" value={minimumValue} onChange={(event) => setMinimumDrafts((current) => ({ ...current, [item.id]: event.target.value }))} /> : item.minimumStock}</td>
                        {isManager && <td><div className="dataset-item-actions">
                          <button className="table-action" type="button" disabled={!rowChanged || !rowValid || savingItemId !== null} onClick={() => saveInventoryItem(item, parsedQuantity, parsedMinimum)}>{savingItemId === item.id ? 'Menyimpan…' : 'Simpan'}</button>
                          {item.minimumStock > 0 && item.currentQuantity !== null && item.currentQuantity <= item.minimumStock && !procurementRequests.some((request) => request.itemId === item.id && ['menunggu_kepsek', 'disetujui'].includes(request.status)) && <button className="table-action" type="button" onClick={async () => { const quantityText = await dialogs.prompt({ title: 'Ajukan pengadaan', message: `Masukkan jumlah pengadaan untuk ${item.name}.`, inputLabel: 'Jumlah barang' }); if (quantityText === null) return; const quantity = Number(quantityText); if (!Number.isInteger(quantity) || quantity < 1) { await dialogs.alert('Jumlah pengadaan harus berupa bilangan bulat lebih dari 0.'); return; } const reason = await dialogs.prompt({ title: 'Alasan pengadaan', message: 'Jelaskan alasan pengadaan barang.', inputLabel: 'Alasan, minimal 5 karakter', minLength: 5, minLengthMessage: 'Pengajuan belum dapat dilanjutkan. Alasan harus berisi minimal 5 karakter.' }); if (reason && Number.isInteger(quantity) && quantity > 0) await onSubmitProcurement(item, quantity, reason.trim()) }}>Ajukan pengadaan</button>}
                                                    <button className="table-action table-action-danger" type="button" disabled={savingItemId !== null || item.activeDamagedQuantity > 0 || item.activeLoanedQuantity > 0} title={item.activeDamagedQuantity > 0 || item.activeLoanedQuantity > 0 ? 'Selesaikan kerusakan atau peminjaman aktif sebelum mengarsipkan barang.' : undefined} onClick={() => removeItem(item, room.name)}>Arsip barang</button>
                        </div></td>}
                      </tr>
                    })}</tbody>
                  </table>
                </div>
              )}
            </section>
          })}
        </div>
      </section>
      <section className="panel review-section">
        <div className="panel-heading"><div><h3>Riwayat perubahan Qty awal dan stok minimum</h3><p>Setiap perubahan mencatat nilai sebelum dan sesudah, alasan, pelaku, peran, serta waktu.</p></div>
          <div className="dataset-item-actions">
            <button className="button button-quiet" type="button" aria-pressed={showArchivedStockHistory} onClick={() => setShowArchivedStockHistory((value) => !value)}>{showArchivedStockHistory ? 'Lihat riwayat aktif' : 'Lihat arsip'}</button>
            <ReportExportActions title={`Riwayat perubahan stok${showArchivedStockHistory ? ', arsip' : ''}`} filename={`riwayat-perubahan-stok-${showArchivedStockHistory ? 'arsip-' : ''}${todayLocal()}.xlsx`} columns={stockHistoryColumns} rows={stockHistoryRows} />
          </div>
        </div>
        {stockHistoryError ? <p className="auth-message auth-error" role="alert">{stockHistoryError}</p> : visibleStockHistory.length === 0 ? <EmptyState icon={FileText} title={showArchivedStockHistory ? 'Belum ada riwayat yang diarsipkan' : 'Belum ada perubahan stok'} description={showArchivedStockHistory ? 'Riwayat yang diarsipkan akan muncul di sini.' : 'Penyimpanan Qty awal atau stok minimum akan tercatat di sini.'} /> : <div className="table-wrap"><table><thead><tr>{stockHistoryColumns.slice(0, showArchivedStockHistory ? 10 : 9).map((column) => <th key={column} scope="col">{column}</th>)}{isManager && <th scope="col">Kelola</th>}</tr></thead><tbody>{visibleStockHistory.map((entry) => <tr key={entry.id}>
          <td>{new Date(entry.occurredAt).toLocaleString('id-ID')}</td><td>{entry.itemName}</td><td>{entry.actorName}</td><td>{entry.actorRole === 'sarpras' ? 'Wakasek Sarpras' : 'Admin'}</td><td>{entry.reason}</td><td>{entry.quantityBefore}</td><td>{entry.quantityAfter}</td><td>{entry.minimumStockBefore}</td><td>{entry.minimumStockAfter}</td>{showArchivedStockHistory && <td>{entry.archiveReason ?? '—'}</td>}
          {isManager && <td><div className="dataset-item-actions"><button className="table-action" type="button" onClick={() => { void onArchiveStockHistory(entry.id, !entry.isArchived) }}>{entry.isArchived ? 'Pulihkan' : 'Arsipkan'}</button>{role === 'admin' && entry.isArchived && <button className="table-action table-action-danger" type="button" onClick={() => { void onDeleteStockHistory(entry.id) }}>Hapus permanen</button>}</div></td>}
        </tr>)}</tbody></table></div>}
      </section>
      {role === 'admin' && <ProcurementHistory procurementRequests={procurementRequests} inventoryItems={inventoryItems} role={role} onArchive={onArchiveHistory} onDelete={onDeleteHistory} />}
      {role === 'sarpras' && <section className="panel review-section"><div className="panel-heading"><div><h3>Riwayat pengadaan saya</h3><p>Revisi dapat dipilih sebelum rekomendasi ditinjau dan maksimal 3 hari sejak diajukan.</p></div></div>
        {procurementRequests.filter((request) => request.requestedBy === userId).length === 0 ? <EmptyState icon={Building2} title="Belum ada riwayat pengadaan" description="Rekomendasi pengadaan yang kamu kirim akan tampil di sini." /> : <div className="table-wrap"><table><thead><tr><th>Barang</th><th>Jumlah usulan</th><th>Alasan</th><th>Status</th><th>Revisi</th></tr></thead><tbody>{procurementRequests.filter((request) => request.requestedBy === userId).map((request) => {
          const item = inventoryItems.find((entry) => entry.id === request.itemId)
          return <tr key={request.id}><td>{item?.name ?? 'Barang'}</td><td>{request.requestedQuantity}</td><td>{request.reason}</td><td>{request.status === 'menunggu_kepsek' ? 'Menunggu Kepala Sekolah' : request.status === 'disetujui' ? 'Disetujui' : request.status === 'ditolak' ? 'Ditolak' : 'Selesai'}</td><td><RevisionChoices createdAt={request.createdAt} declinedAt={request.revisionDeclinedAt} eligible={request.status === 'ditolak'} onRevise={() => onStartRevision(request)} onDecline={() => onDeclineRevision(request)} /></td></tr>
        })}</tbody></table></div>}
      </section>}
    </div>
  )
}

function LoansView({ role, userId, rooms, items, loans, now, onCreate, onTransition, onReadReport, onPrepareRecommendation, onStartRevision, onDeclineRevision, onOpenPhoto, onNotice, onArchiveHistory, onDeleteHistory }: {
  role: Role
  userId: string
  rooms: Room[]
  items: InventoryItem[]
  loans: ItemLoan[]
  now: number
  onCreate: (values: { itemId: string; sourceRoomId: string; destinationRoomId: string; quantity: number; reason: string; expectedReturnDate: string }) => Promise<boolean>
  onTransition: (id: string, status: LoanStatus, returnPhotos?: File[]) => Promise<boolean>
  onReadReport: (path: string | null, name: string) => Promise<void>
  onPrepareRecommendation: (loan: ItemLoan) => void
  onStartRevision: (loan: ItemLoan) => void
  onDeclineRevision: (loan: ItemLoan) => void
  onOpenPhoto: (name: string, photos: DamagePhoto[], index?: number) => void
  onNotice: (message: string) => void
  onArchiveHistory: (kind: Exclude<ManagedHistoryKind, 'revision_archive'>, id: string, archive: boolean) => Promise<void>
  onDeleteHistory: (kind: ManagedHistoryKind, ids: string[]) => Promise<boolean>
}) {
  const [sourceRoomId, setSourceRoomId] = useState(rooms.find((room) => !room.isArchived)?.id ?? '')
  const [itemId, setItemId] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [returnTarget, setReturnTarget] = useState<ItemLoan | null>(null)
  const [returnEvidence, setReturnEvidence] = useState<File[]>([])
  const [returnEvidencePreviews, setReturnEvidencePreviews] = useState<string[]>([])
  const [returnSubmitting, setReturnSubmitting] = useState(false)
  const [showArchivedHistory, setShowArchivedHistory] = useState(false)
  useEffect(() => {
    const previews = returnEvidence.map((file) => URL.createObjectURL(file))
    setReturnEvidencePreviews(previews)
    return () => previews.forEach((url) => URL.revokeObjectURL(url))
  }, [returnEvidence])
  const allowedRooms = rooms.filter((room) => !room.isArchived)
  const sourceItems = items.filter((item) => item.roomId === sourceRoomId && item.isActive && (item.currentQuantity ?? 0) > 0)
  const ownLoans = (role === 'guru' ? loans.filter((loan) => loan.requestedBy === userId) : loans)
    .filter((loan) => role === 'guru' || Boolean(loan.isArchived) === showArchivedHistory)
  const waitingForSarpras = role === 'sarpras' ? loans.filter((loan) => ['diajukan', 'verifikasi_sarpras', 'disetujui', 'menunggu_verifikasi_kembali'].includes(loan.status)).length : 0
  const waitingForPrincipal = role === 'kepsek' ? loans.filter((loan) => loan.status === 'menunggu_kepsek').length : 0
  const loanExportColumns = ['Barang', 'Pemohon', 'Status', 'Jumlah dipinjam', 'Ruangan asal', 'Ruangan tujuan', 'Tanggal pengajuan', 'Rencana kembali', 'Tanggal kirim bukti pengembalian', 'Tanggal diverifikasi Sarpras', 'Ketepatan pengembalian', 'Alasan']
  const loanExportRows = ownLoans.map((loan) => [
    items.find((item) => item.id === loan.itemId)?.name ?? 'Barang', loan.requesterName, loanStatusLabel(loan.status), String(loan.quantity),
    rooms.find((room) => room.id === loan.sourceRoomId)?.name ?? 'Ruangan', rooms.find((room) => room.id === loan.destinationRoomId)?.name ?? 'Ruangan',
    new Date(loan.createdAt).toLocaleDateString('id-ID'), formatShortDate(loan.expectedReturnDate),
    loan.returnSubmittedAt ? new Date(loan.returnSubmittedAt).toLocaleString('id-ID') : 'Belum dikirim',
    loan.returnedAt ? new Date(loan.returnedAt).toLocaleString('id-ID') : 'Belum diverifikasi',
    loanTimelinessLabel(loan, now), loan.reason,
  ])
  const loanExportScope = role === 'guru' ? 'riwayat-saya' : role
  const waitingForGuru = role === 'guru' ? ownLoans.filter((loan) => loan.status === 'dipinjam'
    || (loan.status === 'ditolak' && !loan.revisionDeclinedAt && withinRevisionWindow(loan.createdAt, loan.revisionDeclinedAt))).length : 0
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const quantity = Number(form.get('quantity'))
    const reason = String(form.get('reason') ?? '').trim()
    const destinationRoomId = String(form.get('destinationRoomId') ?? '')
    const expectedReturnDate = String(form.get('expectedReturnDate') ?? '')
    const item = sourceItems.find((row) => row.id === itemId)
    if (!item || destinationRoomId === sourceRoomId || !Number.isInteger(quantity) || quantity < 1 || quantity > (item.currentQuantity ?? 0) || reason.length < 5 || !expectedReturnDate) return
    setSubmitting(true)
    try { if (await onCreate({ itemId, sourceRoomId, destinationRoomId, quantity, reason, expectedReturnDate })) formElement.reset() }
    finally { setSubmitting(false) }
  }
  return <div className="page-stack">
    <PageIntro title="Peminjaman barang" description="Ajukan pemindahan sementara barang. Stok berkurang saat Sarpras mencatat barang mulai dipinjam dan pulih setelah pengembalian diverifikasi." />
    {waitingForSarpras > 0 && <div className="notice-card loan-notice" role="status"><Archive size={18} /><p>Ada {waitingForSarpras} peminjaman yang memerlukan tindakan Wakasek Sarpras.</p></div>}
    {waitingForPrincipal > 0 && <div className="notice-card loan-notice" role="status"><Archive size={18} /><p>Ada {waitingForPrincipal} peminjaman yang menunggu persetujuan Kepala Sekolah.</p></div>}
    {waitingForGuru > 0 && <div className="notice-card loan-notice" role="status"><Archive size={18} /><p>Ada {waitingForGuru} peminjaman yang perlu ditindaklanjuti. Barang berstatus Dipinjam dapat dikembalikan dengan melampirkan foto; pengajuan yang ditolak dapat direvisi atau ditandai Tidak revisi.</p></div>}
    {role === 'guru' && <form className="panel form-panel" onSubmit={submit} onInvalidCapture={setIndonesianValidationMessage} onInputCapture={clearIndonesianValidationMessage} onChangeCapture={clearIndonesianValidationMessage}><h3>Ajukan peminjaman sementara</h3><div className="form-grid">
      <label className="field"><span>Ruangan asal</span><select value={sourceRoomId} onChange={(event) => { setSourceRoomId(event.target.value); setItemId('') }} required>{allowedRooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
      <label className="field"><span>Barang</span><select value={itemId} onChange={(event) => setItemId(event.target.value)} required><option value="">Pilih barang</option>{sourceItems.map((item) => <option key={item.id} value={item.id}>{item.name} · tersedia {item.currentQuantity}</option>)}</select></label>
      <label className="field"><span>Ruangan tujuan</span><select name="destinationRoomId" required><option value="">Pilih ruangan</option>{allowedRooms.filter((room) => room.id !== sourceRoomId).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
      <label className="field"><span>Jumlah dipinjam</span><input name="quantity" type="number" min="1" max={sourceItems.find((item) => item.id === itemId)?.currentQuantity ?? 1} step="1" required /></label>
      <label className="field"><span>Rencana pengembalian</span><input name="expectedReturnDate" type="date" min={todayLocal()} required /></label>
      <label className="field field-full"><span>Alasan peminjaman</span><textarea name="reason" minLength={5} maxLength={500} required /></label>
      <div className="field-full"><button className="button button-primary" disabled={submitting || sourceItems.length === 0}>{submitting ? 'Mengirim…' : 'Kirim pengajuan'}</button></div>
    </div></form>}
    <section className="panel review-section"><div className="panel-heading"><div><h3>{role === 'guru' ? 'Pengajuan saya' : showArchivedHistory ? 'Arsip peminjaman' : 'Daftar peminjaman'}</h3><p>Alur: Guru mengajukan, Sarpras memverifikasi, Kepala Sekolah menyetujui, lalu Sarpras mencatat peminjaman dan memverifikasi pengembalian.</p></div><div className="booking-history-actions">{role !== 'guru' && <button className="button button-quiet" type="button" onClick={() => setShowArchivedHistory((value) => !value)}>{showArchivedHistory ? 'Lihat riwayat aktif' : 'Lihat arsip'}</button>}<ReportExportActions title="Riwayat peminjaman barang" filename={`riwayat-peminjaman-${loanExportScope}-${todayLocal()}.xlsx`} columns={loanExportColumns} rows={loanExportRows} /></div></div>
      {ownLoans.length === 0 ? <EmptyState icon={Archive} title="Belum ada peminjaman" description={role === 'guru' ? 'Isi formulir untuk mengajukan peminjaman barang.' : 'Pengajuan Guru akan tampil di sini.'} /> : <div className="review-list">{ownLoans.map((loan) => { const item = items.find((row) => row.id === loan.itemId); const sourceRoom = rooms.find((room) => room.id === loan.sourceRoomId); const destinationRoom = rooms.find((room) => room.id === loan.destinationRoomId); const source = sourceRoom?.name ?? 'Ruangan sudah dihapus'; const destination = destinationRoom?.name ?? 'Ruangan sudah dihapus'; const referencesAvailable = Boolean(item && sourceRoom && destinationRoom); const lateDays = loanLateDays(loan.expectedReturnDate, loan.returnSubmittedAt ?? loan.returnedAt, loan.status, now); return <article className="review-item" key={loan.id}><div className="review-item-copy"><div className="ticket-number-line"><span className={loan.status === 'dipinjam' || loan.status === 'menunggu_verifikasi_kembali' ? 'status status-gold' : statusClass(loan.status)}>{loan.isArchived ? 'Diarsipkan' : loanStatusLabel(loan.status)}</span>{lateDays > 0 && <span className="status status-danger">Terlambat {lateDays} hari</span>}</div><h4>{item?.name ?? 'Barang'}</h4><p>{loan.quantity} unit · {source} ke {destination} · rencana kembali {formatShortDate(loan.expectedReturnDate)}</p><p>{loan.reason}</p>{loan.decisionNote && <p>{loan.decisionNote}</p>}{loan.returnPhotos && loan.returnPhotos.length > 0 && <div className="loan-return-photos"><strong>Foto bukti pengembalian</strong><div>{loan.returnPhotos.map((photo, index) => <button key={photo.path} type="button" className="loan-return-photo" onClick={() => onOpenPhoto(`Bukti pengembalian ${item?.name ?? 'barang'}`, loan.returnPhotos!, index)}><img src={photo.url} alt={photo.name} /><span>{photo.name}</span></button>)}</div></div>}{role === 'guru' && loan.requestedBy === userId && <RevisionChoices createdAt={loan.createdAt} declinedAt={loan.revisionDeclinedAt} eligible={loan.status === 'ditolak' && referencesAvailable} blockedReason={!referencesAvailable ? 'Barang atau ruangan sudah dihapus, revisi tidak tersedia.' : undefined} onRevise={() => onStartRevision(loan)} onDecline={() => onDeclineRevision(loan)} />}</div><div className="review-item-actions">
        {role === 'sarpras' && loan.status === 'diajukan' && <><button className="button button-primary" onClick={() => onTransition(loan.id, 'verifikasi_sarpras')}>Mulai verifikasi</button><button className="button button-quiet" onClick={() => onTransition(loan.id, 'ditolak')}>Tolak</button></>}
        {loan.sarprasReportPath && <button className="button button-quiet" type="button" onClick={() => onReadReport(loan.sarprasReportPath, `Rekomendasi peminjaman ${item?.name ?? 'barang'}.pdf`)}>Lihat PDF rekomendasi</button>}
        {role === 'sarpras' && loan.status === 'verifikasi_sarpras' && <><button className="button button-primary" type="button" onClick={() => onPrepareRecommendation(loan)}>Siapkan PDF &amp; kirim ke Kepala Sekolah</button><button className="button button-quiet" type="button" onClick={() => onTransition(loan.id, 'ditolak')}>Tolak</button></>}
        {role === 'kepsek' && loan.status === 'menunggu_kepsek' && <><button className="button button-primary" onClick={() => onTransition(loan.id, 'disetujui')}>Setujui</button><button className="button button-quiet" onClick={() => onTransition(loan.id, 'ditolak')}>Tolak</button></>}
        {role === 'sarpras' && loan.status === 'disetujui' && <button className="button button-primary" onClick={() => onTransition(loan.id, 'dipinjam')}>Catat mulai dipinjam</button>}
        {role === 'guru' && loan.requestedBy === userId && loan.status === 'dipinjam' && <button className="button button-primary" type="button" onClick={() => { setReturnEvidence([]); setReturnTarget(loan) }}>Barang sudah dikembalikan</button>}
        {role === 'sarpras' && loan.status === 'menunggu_verifikasi_kembali' && <button className="button button-primary" onClick={() => onTransition(loan.id, 'dikembalikan')}>Verifikasi telah dikembalikan</button>}
        {role === 'sarpras' && ['dikembalikan', 'ditolak'].includes(loan.status) && <button className="button button-quiet" type="button" onClick={() => { void onArchiveHistory('loan', loan.id, !loan.isArchived) }}>{loan.isArchived ? 'Pulihkan arsip' : 'Arsipkan'}</button>}
        {role === 'admin' && showArchivedHistory && <button className="button button-danger" type="button" onClick={() => { void onDeleteHistory('loan', [loan.id]) }}><Trash2 size={15} />Hapus permanen</button>}
      </div></article>})}</div>}
    </section>
    {returnTarget && <div className="document-overlay report-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !returnSubmitting) setReturnTarget(null) }}>
      <section className="recommendation-dialog return-evidence-dialog" role="dialog" aria-modal="true" aria-labelledby="return-evidence-title">
        <header><div><strong id="return-evidence-title">Bukti pengembalian barang</strong></div><button className="icon-button" type="button" onClick={() => setReturnTarget(null)} disabled={returnSubmitting} aria-label="Tutup">×</button></header>
        <form onSubmit={async (event) => { event.preventDefault(); if (!returnEvidence.length) return; setReturnSubmitting(true); try { if (await onTransition(returnTarget.id, 'menunggu_verifikasi_kembali', returnEvidence)) { setReturnTarget(null); setReturnEvidence([]) } } finally { setReturnSubmitting(false) } }}>
          <p className="form-note">Pengembalian dapat diajukan kapan saja, tidak perlu menunggu tanggal rencana. Lampirkan minimal satu foto kondisi barang yang dikembalikan. Maksimal 3 MB per foto.</p>
          <label className="field"><span>Foto bukti pengembalian</span><input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple onChange={(event) => {
            const files = Array.from(event.target.files ?? [])
            const acceptedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
            const invalid = files.find((file) => !acceptedTypes.includes(file.type) || file.size > 3 * 1024 * 1024)
            if (invalid) { onNotice(`Foto ${invalid.name} harus berupa gambar maksimal 3 MB.`); event.target.value = ''; setReturnEvidence([]); return }
            setReturnEvidence((previous) => [...previous, ...files])
            event.target.value = ''
          }} /></label>
          {returnEvidence.length > 0 && <ul className="return-evidence-list">{returnEvidence.map((file, index) => <li key={`${file.name}-${index}`}>{returnEvidencePreviews[index] && <img className="return-evidence-preview" src={returnEvidencePreviews[index]} alt={`Pratinjau ${file.name}`} />}<span>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} MB</span><button className="button button-quiet" type="button" onClick={() => setReturnEvidence((previous) => previous.filter((_, fileIndex) => fileIndex !== index))}>Hapus</button></li>)}</ul>}
          <div className="form-footer"><span>{returnEvidence.length} foto dipilih</span><div><button className="button button-quiet" type="button" disabled={returnSubmitting} onClick={() => setReturnTarget(null)}>Batal</button><button className="button button-primary" type="submit" disabled={returnSubmitting || returnEvidence.length === 0}>{returnSubmitting ? 'Mengirim…' : 'Kirim bukti pengembalian'}</button></div></div>
        </form>
      </section>
    </div>}
  </div>
}

function RevisionEditor({ target, rooms, items, onClose, onSave }: {
  target: RevisionTarget
  rooms: Room[]
  items: InventoryItem[]
  onClose: () => void
  onSave: (values: RevisionValues, files: RevisionFiles) => Promise<boolean>
}) {
  const initialValues: RevisionValues = target.kind === 'ticket'
    ? { title: target.record.title, category: target.record.category, damaged_quantity: String(target.record.damagedQuantity ?? 1), description: target.record.description }
    : target.kind === 'booking'
      ? { booking_date: target.record.date, start_time: target.record.start, end_time: target.record.end, requested_capacity: String(target.record.requestedCapacity), purpose: target.record.purpose }
      : target.kind === 'loan'
        ? { item_id: target.record.itemId, source_room_id: target.record.sourceRoomId, destination_room_id: target.record.destinationRoomId, quantity: String(target.record.quantity), expected_return_date: target.record.expectedReturnDate, reason: target.record.reason }
        : { item_id: target.record.itemId, requested_quantity: String(target.record.requestedQuantity), reason: target.record.reason }
  const [values, setValues] = useState(initialValues)
  const [bookingLetter, setBookingLetter] = useState<File | null>(null)
  const [photos, setPhotos] = useState<File[]>([])
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const update = (name: string, value: string) => setValues((current) => ({ ...current, [name]: value }))
  useEffect(() => {
    const previews = photos.map((file) => URL.createObjectURL(file))
    setPhotoPreviews(previews)
    return () => previews.forEach((url) => URL.revokeObjectURL(url))
  }, [photos])
  const roomsOpen = rooms.filter((room) => !room.isArchived)
  const selectedSourceItems = items.filter((item) => item.roomId === values.source_room_id && item.isActive
    && ((item.currentQuantity ?? 0) > 0 || (target.kind === 'loan' && item.id === target.record.itemId)))
  const eligibleProcurementItems = items.filter((item) => item.isActive
    && ((item.minimumStock > 0 && item.currentQuantity !== null && item.currentQuantity <= item.minimumStock)
      || (target.kind === 'procurement' && item.id === target.record.itemId)))
  const title = target.kind === 'ticket' ? 'Revisi laporan kerusakan' : target.kind === 'booking' ? 'Revisi booking ruangan' : target.kind === 'loan' ? 'Revisi peminjaman barang' : 'Revisi pengadaan barang'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitting(true)
    try {
      if (await onSave(values, { bookingLetter, photos })) return
    } finally {
      setSubmitting(false)
    }
  }

  return <div className="document-overlay report-overlay" role="presentation" onMouseDown={(event) => {
    if (event.target === event.currentTarget && !submitting) onClose()
  }}>
    <section className="recommendation-dialog" role="dialog" aria-modal="true" aria-labelledby="revision-title">
      <header><div><FileText size={18} /><strong id="revision-title">{title}</strong></div><button className="icon-button" type="button" onClick={onClose} disabled={submitting} aria-label="Tutup formulir revisi"><X size={18} /></button></header>
      <form onSubmit={submit}>
        <p className="form-note">Data pengajuan sebelumnya sudah diisi. Hanya pengajuan yang ditolak yang dapat direvisi dalam 3 hari sejak diajukan.</p>
        {target.kind === 'ticket' && <div className="form-grid">
          <p className="field field-full"><span>Ruangan dan barang tidak dapat diubah</span><strong>{target.record.roomName ?? target.record.location} · {target.record.equipment}</strong></p>
          <label className="field"><span>Judul laporan <b>*</b></span><input value={values.title} onChange={(event) => update('title', event.target.value)} required maxLength={120} /></label>
          <label className="field"><span>Kategori <b>*</b></span><input value={values.category} onChange={(event) => update('category', event.target.value)} required maxLength={80} /></label>
          <label className="field"><span>Jumlah rusak <b>*</b></span><input type="number" min="1" step="1" value={values.damaged_quantity} onChange={(event) => update('damaged_quantity', event.target.value)} required /></label>

          <label className="field field-full"><span>Deskripsi kerusakan <b>*</b></span><textarea rows={5} value={values.description} onChange={(event) => update('description', event.target.value)} required /></label>
          <label className="field field-full"><span>Foto bukti</span><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" multiple aria-label="Pilih foto bukti revisi" onChange={(event) => setPhotos(Array.from(event.target.files ?? []))} /><small>{photos.length > 0 ? `${photos.length} foto baru akan menggantikan foto lama.` : `${target.record.photos.length} foto lama tetap digunakan. Pilih foto baru untuk menggantinya.`}</small></label>
          {photos.length > 0 && <div className="photo-selection-grid revision-photo-selection" aria-label="Pratinjau foto revisi">{photos.map((file, index) => <figure className="photo-selection-item" key={`${file.name}-${index}`}>
            {photoPreviews[index] && <Image src={photoPreviews[index]} alt={`Pratinjau ${file.name}`} width={240} height={160} unoptimized />}
            <figcaption><span>{file.name}</span><button type="button" className="table-action table-action-danger" onClick={() => setPhotos((current) => current.filter((_, photoIndex) => photoIndex !== index))} aria-label={`Hapus foto ${file.name}`}>Hapus</button></figcaption>
          </figure>)}</div>}
        </div>}
        {target.kind === 'booking' && <div className="form-grid">
          <p className="field field-full"><span>Ruangan tidak dapat diubah</span><strong>{rooms.find((room) => room.id === target.record.roomId)?.name ?? target.record.roomNameSnapshot ?? 'Ruangan sudah dihapus'}</strong></p>
          <label className="field"><span>Tanggal penggunaan <b>*</b></span><input type="date" name="booking_date" min={todayLocal()} value={values.booking_date} onChange={(event) => update('booking_date', event.target.value)} required /></label>
          <label className="field"><span>Kapasitas <b>*</b></span><input type="number" min="1" max={rooms.find((room) => room.id === target.record.roomId)?.capacity ?? 1} value={values.requested_capacity} onChange={(event) => update('requested_capacity', event.target.value)} required /></label>
          <label className="field"><span>Mulai <b>*</b></span><input type="time" value={values.start_time} onChange={(event) => update('start_time', event.target.value)} required /></label>
          <label className="field"><span>Selesai <b>*</b></span><input type="time" value={values.end_time} onChange={(event) => update('end_time', event.target.value)} required /></label>
          <label className="field field-full"><span>Keperluan <b>*</b></span><textarea rows={4} value={values.purpose} onChange={(event) => update('purpose', event.target.value)} required /></label>
          <label className="field field-full"><span>Surat PDF</span><input type="file" accept="application/pdf,.pdf" onChange={(event) => setBookingLetter(event.target.files?.[0] ?? null)} /><small>{bookingLetter?.name ?? `Surat lama tetap digunakan (${target.record.letterName ?? 'PDF'}). Pilih PDF baru jika ingin menggantinya.`}</small></label>
        </div>}
        {target.kind === 'loan' && <div className="form-grid">
          <label className="field"><span>Ruangan asal <b>*</b></span><select value={values.source_room_id} onChange={(event) => update('source_room_id', event.target.value)} required>{roomsOpen.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
          <label className="field"><span>Barang <b>*</b></span><select value={values.item_id} onChange={(event) => update('item_id', event.target.value)} required>{selectedSourceItems.map((item) => <option key={item.id} value={item.id}>{item.name} · tersedia {item.currentQuantity}</option>)}</select></label>
          <label className="field"><span>Ruangan tujuan <b>*</b></span><select value={values.destination_room_id} onChange={(event) => update('destination_room_id', event.target.value)} required>{roomsOpen.filter((room) => room.id !== values.source_room_id).map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
          <label className="field"><span>Jumlah dipinjam <b>*</b></span><input type="number" min="1" max={selectedSourceItems.find((item) => item.id === values.item_id)?.currentQuantity ?? 1} step="1" value={values.quantity} onChange={(event) => update('quantity', event.target.value)} required /></label>
          <label className="field"><span>Rencana pengembalian <b>*</b></span><input type="date" min={todayLocal()} value={values.expected_return_date} onChange={(event) => update('expected_return_date', event.target.value)} required /></label>
          <label className="field field-full"><span>Alasan peminjaman <b>*</b></span><textarea minLength={5} maxLength={500} value={values.reason} onChange={(event) => update('reason', event.target.value)} required /></label>
        </div>}
        {target.kind === 'procurement' && <div className="form-grid">
          <label className="field"><span>Barang <b>*</b></span><select value={values.item_id} onChange={(event) => update('item_id', event.target.value)} required>{eligibleProcurementItems.map((item) => <option key={item.id} value={item.id}>{item.name} · tersedia {item.currentQuantity} dari minimum {item.minimumStock}</option>)}</select></label>
          <label className="field"><span>Jumlah yang diusulkan <b>*</b></span><input type="number" min="1" step="1" value={values.requested_quantity} onChange={(event) => update('requested_quantity', event.target.value)} required /></label>
          <label className="field field-full"><span>Alasan pengadaan <b>*</b></span><textarea minLength={5} value={values.reason} onChange={(event) => update('reason', event.target.value)} required /></label>
        </div>}
        <div className="form-footer"><span>Pengajuan akan tetap menunggu peninjauan setelah revisi disimpan.</span><div><button className="button button-quiet" type="button" onClick={onClose} disabled={submitting}>Batal</button><button className="button button-primary" type="submit" disabled={submitting}>{submitting ? 'Menyimpan revisi…' : 'Simpan revisi'}</button></div></div>
      </form>
    </section>
  </div>
}

function ProcurementHistory({ procurementRequests, inventoryItems, role, onArchive, onDelete }: {
  procurementRequests: ProcurementRequest[]
  inventoryItems: InventoryItem[]
  role: Role
  onArchive: (kind: Exclude<ManagedHistoryKind, 'revision_archive'>, id: string, archive: boolean) => Promise<void>
  onDelete: (kind: ManagedHistoryKind, ids: string[]) => Promise<boolean>
}) {
  const [showArchived, setShowArchived] = useState(false)
  const history = procurementRequests.filter((request) => ['disetujui', 'selesai', 'ditolak'].includes(request.status) && Boolean(request.isArchived) === showArchived)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
  const columns = ['Barang', 'Status', 'Jumlah diusulkan', 'Jumlah diterima', 'Selisih', 'Tanggal diajukan', 'Tanggal diperbarui', 'Alasan pengajuan', 'Alasan penolakan']
  const rows = history.map((request) => {
    const difference = request.receivedQuantity === null ? '' : `${request.receivedQuantity - request.requestedQuantity > 0 ? '+' : ''}${request.receivedQuantity - request.requestedQuantity}`
    return [
      inventoryItems.find((item) => item.id === request.itemId)?.name ?? 'Barang',
      request.status === 'ditolak' ? 'Ditolak' : request.status === 'disetujui' ? 'Disetujui, menunggu barang diterima' : 'Selesai, barang diterima',
      String(request.requestedQuantity), request.receivedQuantity === null ? 'Belum diterima' : String(request.receivedQuantity), difference,
      new Date(request.createdAt).toLocaleDateString('id-ID'), new Date(request.updatedAt).toLocaleDateString('id-ID'),
      request.reason, request.decisionNote ?? '',
    ]
  })
  return <section className="panel review-section">
    <div className="panel-heading"><div><h3>{showArchived ? 'Arsip rekomendasi pengadaan' : 'Riwayat rekomendasi pengadaan'}</h3><p>Termasuk rekomendasi ditolak, disetujui, dan barang diterima. Jumlah penerimaan dibandingkan dengan usulan.</p></div><div className="booking-history-actions">{role !== 'guru' && <button type="button" className="button button-quiet" onClick={() => setShowArchived((value) => !value)}>{showArchived ? 'Lihat riwayat aktif' : 'Lihat arsip'}</button>}<ReportExportActions title="Riwayat rekomendasi pengadaan" filename={`riwayat-rekomendasi-pengadaan-${todayLocal()}.xlsx`} columns={columns} rows={rows} /></div></div>
    {history.length === 0 ? <EmptyState icon={Building2} title="Belum ada riwayat rekomendasi" description="Rekomendasi yang sudah diputuskan akan tampil di sini." /> : <div className="review-list">{history.map((request) => {
      const item = inventoryItems.find((entry) => entry.id === request.itemId)
      const difference = request.receivedQuantity === null ? null : request.receivedQuantity - request.requestedQuantity
      const label = request.status === 'ditolak' ? 'Ditolak' : request.status === 'disetujui' ? 'Disetujui, menunggu penerimaan' : 'Barang diterima'
      const statusTone = request.status === 'ditolak' ? 'status-danger' : request.status === 'selesai' ? 'status-green' : 'status-gold'
      return <article className="review-item" key={request.id}><div className="review-item-copy">
        <div className="ticket-number-line"><h4>{item?.name ?? 'Barang'}</h4><span className={`status ${statusTone}`}>{request.isArchived ? 'Diarsipkan' : label}</span></div>
        <p>Diusulkan {request.requestedQuantity} unit · diterima {request.receivedQuantity ?? 'belum diterima'} unit</p>
        {difference !== null && <p>{difference === 0 ? 'Jumlah diterima sesuai usulan.' : `Selisih penerimaan: ${difference > 0 ? 'lebih' : 'kurang'} ${Math.abs(difference)} unit dari usulan.`}</p>}
        <p>Diajukan {new Date(request.createdAt).toLocaleDateString('id-ID')} · diperbarui {new Date(request.updatedAt).toLocaleDateString('id-ID')}</p>
        <p>Alasan pengajuan: {request.reason}</p>
        {request.status === 'ditolak' && <p className="rejection-note">Alasan penolakan: {request.decisionNote || 'Tidak dicantumkan.'}</p>}
        {request.archiveReason && <p>Alasan arsip: {request.archiveReason}</p>}
      </div><div className="review-item-actions">{role === 'sarpras' && <button className="button button-quiet" type="button" onClick={() => { void onArchive('procurement', request.id, !request.isArchived) }}>{request.isArchived ? 'Pulihkan arsip' : 'Arsipkan'}</button>}{role === 'admin' && showArchived && <button className="button button-danger" type="button" onClick={() => { void onDelete('procurement', [request.id]) }}><Trash2 size={15} />Hapus permanen</button>}</div></article>
    })}</div>}
  </section>
}

function ReviewView({
  role,
  tickets,
  bookings,
  procurementRequests,
  inventoryItems,
  onReviewProcurement,
  onCompleteProcurement,
  rooms,
  onTicketUpdate,
  onBookingUpdate,
  onReadLetter,
  onReadReport,
  onPrepareTicketReport,
  onPrepareBookingReport,
  onOpenPhoto,
  onArchiveHistory,
  onDeleteHistory,
}: {
  role: Role
  tickets: Ticket[]
  bookings: Booking[]
  procurementRequests: ProcurementRequest[]
  inventoryItems: InventoryItem[]
  onReviewProcurement: (id: string, approve: boolean) => Promise<void>
  onCompleteProcurement: (id: string, quantity: number) => Promise<void>
  rooms: Room[]
  onTicketUpdate: (id: string, status: TicketStatus, damageSeverity?: DamageSeverity) => void
  onBookingUpdate: (id: string, status: BookingStatus) => void
  onReadLetter: (booking: Booking) => void
  onReadReport: (path: string | null, name: string) => void
  onPrepareTicketReport: (ticket: Ticket) => void
  onPrepareBookingReport: (booking: Booking) => void
  onOpenPhoto: (name: string, photos: DamagePhoto[], index?: number) => void
  onArchiveHistory: (kind: Exclude<ManagedHistoryKind, 'revision_archive'>, id: string, archive: boolean) => Promise<void>
  onDeleteHistory: (kind: ManagedHistoryKind, ids: string[]) => Promise<boolean>
}) {
  const dialogs = useAppDialogs()
  const [severityDrafts, setSeverityDrafts] = useState<Record<string, DamageSeverity | ''>>({})
  const roomName = (id: string) => rooms.find((room) => room.id === id)?.name ?? 'Ruangan'
  const sarprasTickets = tickets.filter((ticket) => role === 'sarpras'
    ? ['diajukan', 'verifikasi_sarpras', 'verifikasi_lapangan', 'proses_perbaikan'].includes(ticket.status)
    : ticket.status === 'menunggu_kepsek')
  const sarprasBookings = bookings.filter((booking) => role === 'sarpras'
    ? booking.status === 'diajukan_sarpras'
    : booking.status === 'menunggu_kepsek')
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
  const ticketAction: Partial<Record<TicketStatus, { label: string; next: TicketStatus }>> = {
    diajukan: { label: 'Mulai verifikasi', next: 'verifikasi_sarpras' },
    verifikasi_sarpras: { label: 'Catat verifikasi lapangan', next: 'verifikasi_lapangan' },
    verifikasi_lapangan: { label: 'Kirim ke Kepala Sekolah', next: 'menunggu_kepsek' },
    proses_perbaikan: { label: 'Tandai selesai', next: 'selesai' },
  }

  return (
    <div className="page-stack">
      <PageIntro
        title={role === 'sarpras' ? 'Tinjauan Wakasek Sarpras' : 'Persetujuan Kepala Sekolah'}
        description={role === 'sarpras' ? 'Verifikasi laporan dan berikan rekomendasi booking sebelum diteruskan.' : 'Tinjau permintaan yang sudah melewati rekomendasi Wakasek Sarpras.'}
      />
      <section className="panel review-section">
        <div className="panel-heading"><div><h3>{role === 'sarpras' ? 'Laporan untuk diverifikasi' : 'Usulan perbaikan'}</h3><p>Alur laporan: pengajuan Guru/Wali Kelas, verifikasi Sarpras, persetujuan Kepala Sekolah, perbaikan.</p></div></div>
        {sarprasTickets.length === 0 ? <EmptyState icon={TicketCheck} title="Tidak ada laporan untuk ditinjau" description="Laporan sesuai tahap peran ini akan tampil di sini." /> : (
          <div className="review-list">{sarprasTickets.map((ticket) => {
            const action = ticketAction[ticket.status]
            const canReject = role === 'sarpras' && ['diajukan', 'verifikasi_sarpras', 'verifikasi_lapangan'].includes(ticket.status)
            const selectedSeverity = severityDrafts[ticket.id] ?? ticket.damageSeverity ?? ''
            return <article className="review-item" key={ticket.id}>
              <div className="review-item-copy">
                <div className="ticket-number-line"><span>{ticket.number}</span><span className={statusClass(ticket.status)}>{TICKET_LABELS[ticket.status]}</span>{ticket.status === 'menunggu_kepsek' && <span className="status status-green">Direkomendasikan Sarana Prasarana</span>}</div>
                <h4>{ticket.title}</h4><p>{ticket.equipment} · Jumlah rusak: {ticket.damagedQuantity ?? '–'} · {ticket.roomName ? `${ticket.roomName} · ${ticket.location}` : ticket.location}</p><p>{ticket.description}</p>
                {ticket.photos.length > 0 && <div className="ticket-photo-grid review-photo-grid">{ticket.photos.map((photo, index) => <button className="ticket-photo-button" key={photo.path} onClick={() => onOpenPhoto(ticket.equipment, ticket.photos, index)} aria-label={`Buka foto ${index + 1} dari ${ticket.photos.length} untuk ${ticket.equipment}`}><Image className="ticket-photo" src={photo.url} alt={`Bukti ${ticket.equipment}, foto ${index + 1}`} width={220} height={150} unoptimized /></button>)}</div>}
              </div>
              <div className="review-item-side">
                <div className="review-item-meta">
                  <div><span>Pengaju</span><strong>{ticket.requesterName}</strong></div>
                  {ticket.damageSeverity && <div><span>Tingkat kerusakan</span><strong className="review-severity-value">{DAMAGE_SEVERITY_LABELS[ticket.damageSeverity]}</strong></div>}
                </div>
                <div className="review-item-actions review-ticket-actions">
                  {role === 'sarpras' && action && <>
                    {action.next === 'verifikasi_sarpras' && <label className="severity-select-field">
                      <span>Tingkat kerusakan</span>
                      <select aria-label={`Tingkat kerusakan laporan ${ticket.number}`} value={selectedSeverity} onChange={(event) => setSeverityDrafts((current) => ({ ...current, [ticket.id]: event.target.value as DamageSeverity | '' }))}>
                        <option value="">Pilih tingkat</option>
                        <option value="ringan">Ringan</option>
                        <option value="sedang">Sedang</option>
                        <option value="berat">Berat</option>
                      </select>
                      <div className="severity-guide" aria-label="Panduan tingkat kerusakan">
                        {(['ringan', 'sedang', 'berat'] as const).map((severity) => (
                          <div className={`severity-guide-item${selectedSeverity === severity ? ' is-selected' : ''}`} key={severity}>
                            <strong>{DAMAGE_SEVERITY_LABELS[severity]}</strong>
                            <p>{DAMAGE_SEVERITY_DESCRIPTIONS[severity]}</p>
                          </div>
                        ))}
                      </div>
                    </label>}
                    <button className="button button-primary" disabled={action.next === 'verifikasi_sarpras' && !selectedSeverity} onClick={() => action.next === 'menunggu_kepsek' ? onPrepareTicketReport(ticket) : onTicketUpdate(ticket.id, action.next, action.next === 'verifikasi_sarpras' ? selectedSeverity || undefined : undefined)}>{action.label}<ArrowRight size={15} /></button>
                  </>}
                  {canReject && <button className="button button-quiet" onClick={() => onTicketUpdate(ticket.id, 'ditolak')}><X size={15} />Tolak</button>}
                  {role === 'kepsek' && <>{ticket.sarprasReportPath && <button className="button button-quiet" onClick={() => onReadReport(ticket.sarprasReportPath ?? null, `Laporan Sarpras ${ticket.number}.pdf`)}><FileText size={15} />Laporan rekomendasi Sarana Prasarana</button>}<button className="button button-primary" onClick={() => onTicketUpdate(ticket.id, 'proses_perbaikan')}><Check size={15} />Setujui perbaikan</button><button className="button button-quiet" onClick={() => onTicketUpdate(ticket.id, 'ditolak')}><X size={15} />Tolak</button></>}
                </div>
              </div>
            </article>
          })}</div>
        )}
      </section>

      {role === 'kepsek' && <>
        <section className="panel review-section">
          <div className="panel-heading"><div><h3>Rekomendasi pengadaan stok</h3><p>Tinjau barang yang mencapai batas stok minimum. Persetujuan ini bukan pencatatan pembelian.</p></div></div>
          {procurementRequests.filter((request) => request.status === 'menunggu_kepsek').length === 0 ? <EmptyState icon={Building2} title="Tidak ada rekomendasi pengadaan" description="Sarpras akan mengirim rekomendasi saat stok mencapai batas minimum." /> : <div className="review-list">{procurementRequests.filter((request) => request.status === 'menunggu_kepsek').map((request) => { const item = inventoryItems.find((row) => row.id === request.itemId); return <article className="review-item" key={request.id}><div className="review-item-copy"><h4>{item?.name ?? 'Barang'}</h4><p>Sisa saat diajukan {request.stockAtRequest} dari batas minimum {request.minimumStockAtRequest}. Jumlah yang diusulkan: {request.requestedQuantity}.</p><p>{request.reason}</p></div><div className="review-item-actions"><button className="button button-primary" onClick={() => onReviewProcurement(request.id, true)}><Check size={15} />Setujui</button><button className="button button-quiet" onClick={() => onReviewProcurement(request.id, false)}><X size={15} />Tolak</button></div></article>})}</div>}
        </section>
      </>}
      <ProcurementHistory procurementRequests={procurementRequests} inventoryItems={inventoryItems} role={role} onArchive={onArchiveHistory} onDelete={onDeleteHistory} />
      {role === 'sarpras' && <section className="panel review-section"><div className="panel-heading"><div><h3>Pengadaan yang disetujui</h3><p>Catat jumlah barang setelah diterima agar stok dataset bertambah.</p></div></div>{procurementRequests.filter((request) => request.status === 'disetujui').length === 0 ? <EmptyState icon={Building2} title="Belum ada pengadaan disetujui" description="Pengadaan yang disetujui Kepala Sekolah akan tampil di sini." /> : <div className="review-list">{procurementRequests.filter((request) => request.status === 'disetujui').map((request) => { const item = inventoryItems.find((row) => row.id === request.itemId); return <article className="review-item" key={request.id}><div className="review-item-copy"><h4>{item?.name ?? 'Barang'}</h4><p>Jumlah disetujui: {request.requestedQuantity} unit.</p></div><div className="review-item-actions"><button className="button button-primary" onClick={async () => { const quantityText = await dialogs.prompt({ title: 'Catat barang diterima', message: `Usulan disetujui ${request.requestedQuantity} unit. Masukkan jumlah yang benar-benar diterima untuk menambah stok dataset.`, inputLabel: `Jumlah diterima, usulan ${request.requestedQuantity} unit` }); if (quantityText === null) return; const quantity = Number(quantityText); if (!Number.isInteger(quantity) || quantity < 1) { await dialogs.alert('Jumlah diterima harus berupa bilangan bulat minimal 1.'); return } await onCompleteProcurement(request.id, quantity) }}><Check size={15} />Catat barang diterima</button></div></article>})}</div>}</section>}
      <section className="panel review-section">
        <div className="panel-heading"><div><h3>{role === 'sarpras' ? 'Booking untuk direkomendasikan' : 'Booking untuk diputuskan'}</h3><p>Booking Guru/Wali Kelas, Senin sampai Minggu pukul 07.00–16.00. Waktu yang bertabrakan ditolak sebelum masuk daftar ini.</p></div></div>
        {sarprasBookings.length === 0 ? <EmptyState icon={CalendarDays} title="Tidak ada booking untuk ditinjau" description="Pengajuan booking akan tampil setelah dikirim." /> : (
          <div className="review-list">{sarprasBookings.map((booking) => <article className="review-item" key={booking.id}>
            <div className="review-item-copy"><div className="ticket-number-line"><span>Permintaan ruangan</span><span className={statusClass(booking.status)}>{BOOKING_LABELS[booking.status]}</span>{booking.status === 'menunggu_kepsek' && <span className="status status-green">Direkomendasikan Sarana Prasarana</span>}</div><h4>{roomName(booking.roomId)}</h4><p>{formatDate(booking.date)} · {booking.start} sampai {booking.end}</p><p>{booking.requestedCapacity} orang diminta, kapasitas ruangan {rooms.find((room) => room.id === booking.roomId)?.capacity ?? 'tidak diketahui'} orang.</p><p>{booking.purpose}</p>{booking.status === 'ditolak' && booking.rejectionNote && <p className="rejection-note">Ditolak pada tahap {booking.rejectionStage ? BOOKING_LABELS[booking.rejectionStage] : 'persetujuan Kepala Sekolah'}. Alasan: {booking.rejectionNote}</p>}</div>
            <div className="review-item-side">
              <div className="review-item-meta"><div><span>Pengaju</span><strong>{booking.requester}</strong></div></div>
              <div className="review-item-actions review-booking-actions">
                {booking.letterId && <button className="button button-quiet" onClick={() => onReadLetter(booking)}><FileText size={15} />Baca surat PDF</button>}
                {role === 'kepsek' && booking.sarprasReportPath && <button className="button button-quiet" onClick={() => onReadReport(booking.sarprasReportPath ?? null, `Laporan Sarpras ${roomName(booking.roomId)}.pdf`)}><FileText size={15} />Laporan Sarpras PDF</button>}
                {role === 'sarpras' && <><button className="button button-primary" onClick={() => onPrepareBookingReport(booking)}><Check size={15} />Buat laporan dan rekomendasikan</button><button className="button button-quiet" onClick={() => onBookingUpdate(booking.id, 'ditolak')}><X size={15} />Tolak</button></>}
                {role === 'kepsek' && <><button className="button button-primary" onClick={() => onBookingUpdate(booking.id, 'disetujui')}><Check size={15} />Setujui</button><button className="button button-quiet" onClick={() => onBookingUpdate(booking.id, 'ditolak')}><X size={15} />Tolak</button></>}
              </div>
            </div>
          </article>)}</div>
        )}
      </section>
    </div>
  )
}

function AccountsView({
  accounts,
  currentUserId,
  onChangeRole,
  onApprove,
  onReject,
  onToggle,
  onDelete,
}: {
  accounts: ManagedAccount[]
  currentUserId: string
  onChangeRole: (id: string, role: Role) => void
  onApprove: (id: string) => void
  onReject: (id: string) => void
  onToggle: (id: string) => void
  onDelete: (id: string) => void
}) {
  function approvalLabel(account: ManagedAccount) {
    if (account.approvalStatus === 'pending') return 'Menunggu persetujuan'
    if (account.approvalStatus === 'rejected') return 'Ditolak'
    return account.isActive ? 'Aktif' : 'Dinonaktifkan'
  }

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
                <div><span className="role-chip">{roleLabel(account.role)}</span><span className={account.approvalStatus === 'approved' && account.isActive ? 'status status-green' : account.approvalStatus === 'rejected' ? 'status status-muted' : 'status status-gold'}>{approvalLabel(account)}</span></div>
              </div>
              <div className="account-actions">
                <label className="account-role-field"><span>Peran</span><select aria-label={`Peran ${account.fullName}`} value={account.role} onChange={(event) => onChangeRole(account.id, event.target.value as Role)}>{ROLES.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}</select></label>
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

function RoomsView({
  rooms,
  role,
  deletionAudit,
  deletionAuditError,
  onHideDeletionAuditEntry,
  onArchiveDeletionAuditEntry,
  now,
  onToggle,
  onAdd,
  onUpdateRoom,
  onDelete,
  onSetArchived,
  getArchiveBlockers,
  onSetOccupancy,
  onClearOccupancy,
}: {
  rooms: Room[]
  role: Role
  deletionAudit: RoomDeletionAuditEntry[]
  deletionAuditError: string
  onHideDeletionAuditEntry: (id: number) => Promise<void>
  onArchiveDeletionAuditEntry: (id: number, archive: boolean) => Promise<void>
  now: number
  onToggle: (id: string) => void
  onAdd: (event: FormEvent<HTMLFormElement>) => void
  onUpdateRoom: (id: string, event: FormEvent<HTMLFormElement>) => Promise<boolean>
  onDelete: (id: string) => Promise<void>
  onSetArchived: (id: string, isArchived: boolean) => void
  getArchiveBlockers: (id: string) => string[]
  onSetOccupancy: (id: string, event: FormEvent<HTMLFormElement>) => void
  onClearOccupancy: (id: string) => void
}) {
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null)
  const [showArchivedDeletionAudit, setShowArchivedDeletionAudit] = useState(false)
  const visibleDeletionAudit = deletionAudit.filter((entry) => entry.isArchived === showArchivedDeletionAudit)

  async function submitRoomEdit(roomId: string, event: FormEvent<HTMLFormElement>) {
    const saved = await onUpdateRoom(roomId, event)
    if (saved) setEditingRoomId(null)
  }

  return (
    <div className="page-stack">
      <PageIntro title="Data ruangan" description="Sarpras dapat mengarsipkan atau memulihkan ruangan. Hanya Admin yang dapat menghapus permanen ruangan terarsip, dengan alasan dan catatan audit." />
      <section className="room-admin-grid">
        {rooms.map((room) => <article className="panel room-admin-card" key={room.id}>
          <div className="room-admin-top"><span className="room-large-icon"><Building2 size={21} /></span><span className={room.isArchived ? 'room-status room-status-archived' : room.status === 'tersedia' ? 'room-status room-status-open' : 'room-status room-status-pending'}>{room.isArchived ? 'Diarsipkan' : room.status === 'tersedia' ? 'Tersedia' : 'Tentatif'}</span></div>
          {editingRoomId === room.id ? (
            <form className="room-edit-form" onSubmit={(event) => submitRoomEdit(room.id, event)}>
              <label className="field"><span>Nama ruangan</span><input name="name" defaultValue={room.name} required /></label>
              <label className="field"><span>Kode ruang</span><input name="code" defaultValue={room.code} required /></label>
              <label className="field"><span>Lokasi gedung</span><input name="location" defaultValue={room.location.replace(/(?:[,;]\s*|\s+)?(?:lantai|lt\.?)\s*[123]\b/ig, '').replace(/[,;]\s*$/, '').trim()} placeholder="Contoh: Gedung B" required /></label>
              <label className="field"><span>Lantai</span><select name="floor" defaultValue={roomFloorplanFloor(room.name, room.location, room.floorplanFloor) ?? 1}><option value="1">Lantai 1</option><option value="2">Lantai 2</option><option value="3">Lantai 3</option></select></label>
              <label className="field"><span>Posisi denah</span><select name="position" defaultValue={roomFloorplanPosition(room.name, room.floorplanPosition) ?? 1}><option value="1">1 · Kiri</option><option value="2">2 · Tengah</option><option value="3">3 · Kanan</option></select></label>
              <label className="field"><span>Kapasitas</span><input name="capacity" type="number" min="1" step="1" defaultValue={room.capacity} required /></label>
              <label className="field room-edit-facilities"><span>Fasilitas</span><input name="facilities" defaultValue={room.facilities === 'Belum dicantumkan.' ? '' : room.facilities} placeholder="Contoh: AC, proyektor, papan tulis" /></label>
              <div className="room-edit-actions">
                <button className="button button-primary" type="submit">Simpan perubahan</button>
                <button className="button button-quiet" type="button" onClick={() => setEditingRoomId(null)}>Batal</button>
              </div>
            </form>
          ) : <>
            <h3>{room.name}</h3><p>{room.location}</p>
            <div className="room-admin-details"><span>Kode</span><strong>{room.code}</strong><span>Kapasitas</span><strong>{room.capacity} orang</strong><span>Fasilitas</span><strong>{room.facilities}</strong></div>
            <button className="button button-quiet button-wide" onClick={() => setEditingRoomId(room.id)}>Edit data ruangan</button>
          </>}
          {!room.isArchived && <>
            {room.occupiedFrom && room.occupiedUntil && new Date(room.occupiedUntil).getTime() > now && <p className="room-occupancy-status">Pemakaian tercatat sampai {formatLocalDateTime(room.occupiedUntil)}.</p>}
            <form className="room-occupancy-form" onSubmit={(event) => onSetOccupancy(room.id, event)}>
              <label className="field"><span>Terpakai sampai</span><input name="occupiedUntil" type="datetime-local" min={toLocalDateTime(new Date(now))} defaultValue={room.occupiedUntil ?? ''} required /></label>
              <button className="button button-quiet button-wide" type="submit"><Clock3 size={15} />Simpan waktu</button>
            </form>
            {room.occupiedUntil && <button className="button button-quiet button-wide" onClick={() => onClearOccupancy(room.id)}>Hapus jadwal terpakai</button>}
            <button className={room.status === 'tersedia' ? 'button button-quiet button-wide' : 'button button-primary button-wide'} onClick={() => onToggle(room.id)}>
              {room.status === 'tersedia' ? 'Tandai perlu konfirmasi' : 'Konfirmasi tersedia'}
            </button>
            {(() => {
              const blockers = getArchiveBlockers(room.id)
              return <>
                {blockers.length > 0 && <p className="source-note" role="status">Belum dapat diarsipkan: {blockers.join('; ')}.</p>}
                <button className="button button-quiet button-wide" disabled={blockers.length > 0} title={blockers.length ? blockers.join('; ') : undefined} onClick={() => onSetArchived(room.id, true)}><Archive size={15} />Arsipkan ruangan</button>
              </>
            })()}
          </>}
          {room.isArchived && <button className="button button-quiet button-wide" onClick={() => onSetArchived(room.id, false)}><RotateCcw size={15} />Pulihkan ruangan</button>}
          {role === 'admin' && room.isArchived && <button className="button button-danger button-wide" onClick={() => { void onDelete(room.id) }}><Trash2 size={15} />Hapus permanen</button>}
        </article>)}
      </section>
      <section className="panel review-section">
        <div className="panel-heading"><div><h3>Daftar penghapusan permanen ruangan</h3><p>Snapshot data ruangan sebelum dihapus, alasan, Admin yang menghapus, dan waktu tindakan. Daftar ini dapat dilihat Sarpras dan Admin.</p></div>
          <div className="dataset-item-actions">
            <button className="button button-quiet" type="button" aria-pressed={showArchivedDeletionAudit} onClick={() => setShowArchivedDeletionAudit((value) => !value)}>{showArchivedDeletionAudit ? 'Lihat daftar aktif' : 'Lihat arsip'}</button>
            <ReportExportActions title={`Daftar penghapusan ruangan${showArchivedDeletionAudit ? ', arsip' : ''}`} filename={`daftar-penghapusan-ruangan-${showArchivedDeletionAudit ? 'arsip-' : ''}${todayLocal()}.xlsx`} columns={['Waktu', 'Nama ruangan', 'Kode', 'Lokasi', 'Kapasitas', 'Fasilitas', 'Alasan hapus', 'Pelaku', 'Status daftar', 'Alasan arsip']} rows={visibleDeletionAudit.map((entry) => [new Date(entry.occurredAt).toLocaleString('id-ID'), entry.roomName, entry.roomCode, String(entry.beforeData.location ?? ''), String(entry.beforeData.capacity ?? ''), String(entry.beforeData.facilities ?? ''), entry.reason, entry.actorName, entry.isArchived ? 'Diarsipkan' : 'Aktif', entry.archiveReason ?? ''])} />
          </div>
        </div>
        {deletionAuditError ? <p className="auth-message auth-error" role="alert">{deletionAuditError}</p> : visibleDeletionAudit.length === 0 ? <EmptyState icon={FileText} title={showArchivedDeletionAudit ? 'Belum ada entri yang diarsipkan' : 'Belum ada ruangan yang dihapus permanen'} description={showArchivedDeletionAudit ? 'Entri yang diarsipkan Sarpras atau Admin akan muncul di sini.' : 'Catatan penghapusan permanen akan muncul di daftar ini.'} /> : <div className="table-wrap"><table><thead><tr><th scope="col">Waktu</th><th scope="col">Nama ruangan</th><th scope="col">Kode</th><th scope="col">Lokasi</th><th scope="col">Kapasitas</th><th scope="col">Alasan hapus</th><th scope="col">Pelaku</th><th scope="col">Peran</th>{showArchivedDeletionAudit && <th scope="col">Alasan arsip</th>}<th scope="col">Status</th><th scope="col">Kelola</th></tr></thead><tbody>{visibleDeletionAudit.map((entry) => <tr key={entry.id}><td>{new Date(entry.occurredAt).toLocaleString('id-ID')}</td><td>{entry.roomName}</td><td>{entry.roomCode}</td><td>{String(entry.beforeData.location ?? '')}</td><td>{String(entry.beforeData.capacity ?? '')}</td><td>{entry.reason}</td><td>{entry.actorName}</td><td>Admin</td>{showArchivedDeletionAudit && <td>{entry.archiveReason ?? '—'}</td>}<td>{entry.isArchived ? 'Diarsipkan' : 'Aktif'}</td><td><div className="dataset-item-actions"><button className="table-action" type="button" onClick={() => { void onArchiveDeletionAuditEntry(entry.id, !entry.isArchived) }}>{entry.isArchived ? 'Pulihkan' : 'Arsipkan'}</button>{role === 'admin' && entry.isArchived && <button className="table-action table-action-danger" type="button" onClick={() => { void onHideDeletionAuditEntry(entry.id) }}>Hapus dari daftar</button>}</div></td></tr>)}</tbody></table></div>}
      </section>
      <section className="panel form-panel room-add-panel">
        <div className="panel-heading"><div><h3>Tambah data ruangan</h3><p>Pilih lantai agar ruangan baru muncul pada daftar denah. Ruangan yang belum punya posisi fisik akan ditandai belum dipetakan.</p></div></div>
        <form className="room-add-form" onSubmit={onAdd}>
          <label className="field"><span>Nama ruangan</span><input name="name" placeholder="Nama sesuai data sekolah" required /></label>
          <label className="field"><span>Kode ruang</span><input name="code" placeholder="Kode ruang" required /></label>
          <label className="field"><span>Lokasi gedung</span><input name="location" placeholder="Contoh: Gedung B" required /></label>
          <label className="field"><span>Lantai</span><select name="floor" defaultValue="1"><option value="1">Lantai 1</option><option value="2">Lantai 2</option><option value="3">Lantai 3</option></select></label>
          <label className="field"><span>Posisi denah</span><select name="position" defaultValue="1"><option value="1">1 · Kiri</option><option value="2">2 · Tengah</option><option value="3">3 · Kanan</option></select></label>
          <label className="field"><span>Kapasitas</span><input name="capacity" type="number" min="1" step="1" placeholder="0" required /></label>
          <label className="field"><span>Fasilitas</span><input name="facilities" placeholder="Contoh: AC, proyektor, papan tulis" /></label>
          <button className="button button-primary" type="submit"><Plus size={16} />Tambah ruangan</button>
        </form>
      </section>
      <p className="source-note">Data awal diambil dari PDF data prasarana SMP Habibi Bina Cendikia tahun ajaran 2026/2027 Ganjil. Fasilitas ruangan tidak diisi karena belum tercantum pada data yang diterima.</p>
    </div>
  )
}

function PageIntro({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return <section className="page-intro"><div><p className="eyebrow">SIRANA HBC</p><h2>{title}</h2><p>{description}</p></div>{action}</section>
}


function EmptyState({
  icon: Icon,
  title,
  description,
}: {
  icon: typeof LayoutDashboard
  title: string
  description: string
}) {
  return <div className="empty-state"><span className="empty-icon"><Icon size={21} /></span><h3>{title}</h3><p>{description}</p></div>
}

function TicketRow({ ticket }: { ticket: Ticket }) {
  return <div className="compact-row"><span className="compact-icon"><TicketCheck size={16} /></span><div className="compact-copy"><strong>{ticket.title}</strong><small>{ticket.equipment} · Rusak {ticket.damagedQuantity ?? '–'} · {formatShortDate(ticket.createdAt)}</small></div><span className={statusClass(ticket.status)}>{TICKET_LABELS[ticket.status]}</span></div>
}
