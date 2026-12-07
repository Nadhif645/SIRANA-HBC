// Membuat berkas PDF berisi rekomendasi hasil pemeriksaan Sarpras.
function escapePdfText(value: string) {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replaceAll('\\', '\\\\')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)')
}

export function createRecommendationPdf(title: string, reference: string, details: string[], report: string, dateLabel: string) {
  const sourceLines = [
    'SIRANA HBC',
    'LAPORAN REKOMENDASI SARANA DAN PRASARANA',
    `Jenis: ${title}`,
    `Nomor: ${reference}`,
    `Tanggal dibuat: ${dateLabel}`,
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
