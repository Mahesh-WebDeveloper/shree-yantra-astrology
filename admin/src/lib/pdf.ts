import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'

/**
 * Premium branded PDF report engine for the Shree Yantra admin panel.
 * Portrait A4, client-side only. jsPDF built-in fonts are Latin-1, so all
 * text passes through pdfSafe() and currency uses the "Rs." prefix.
 */

type Rgb = [number, number, number]

const INK: Rgb = [26, 24, 52]
const MUTED: Rgb = [110, 108, 135]
const HAIR: Rgb = [228, 226, 238]
const ZEBRA: Rgb = [249, 248, 253]
const WHITE: Rgb = [255, 255, 255]
const LAVENDER: Rgb = [213, 208, 240]

const GRAD_TOP: Rgb = [40, 32, 100]
const GRAD_BOT: Rgb = [82, 64, 186]
const GOLD: Rgb = [222, 170, 62]
const GOLD_DEEP: Rgb = [158, 116, 28]
const CHIP_BG: Rgb = [235, 232, 247]
const CHIP_TEXT: Rgb = [74, 62, 145]

const PAGE_M = 13
const FOOTER_ZONE = 19
const CONT_TOP = 22

export type PillTone = 'success' | 'warning' | 'danger' | 'info' | 'gold' | 'neutral'

export type PdfKpiAccent = 'indigo' | 'violet' | 'gold' | 'green' | 'red' | 'sky'

export type PdfKpi = { label: string; value: string; sub?: string; accent?: PdfKpiAccent }

export type PdfColumnAlign = 'left' | 'center' | 'right'

export type PdfColumn = {
  header: string
  width?: number
  align?: PdfColumnAlign
  size?: number
  variant?: 'text' | 'money'
}

export type PdfCellValue =
  | string
  | number
  | { t: 'user'; name: string; contact?: string }
  | { t: 'pill'; label: string; tone?: PillTone }
  | { t: 'bar'; frac: number }

export type PdfSection =
  | { kind: 'kpis'; title?: string; items: PdfKpi[] }
  | { kind: 'table'; title?: string; note?: string; columns: PdfColumn[]; rows: PdfCellValue[][] }
  | { kind: 'keyValue'; title?: string; items: Array<[string, string]> }
  | { kind: 'callout'; text: string }

export type PdfReportInput = {
  fileName: string
  reportTitle: string
  reportSubtitle?: string
  brandName?: string
  metaChips?: string[]
  sections: PdfSection[]
}

/* ------------------------------------------------------------------ */
/* Palettes                                                            */
/* ------------------------------------------------------------------ */

const ACCENTS: Record<PdfKpiAccent, { main: Rgb; tint: Rgb }> = {
  indigo: { main: [67, 56, 202], tint: [238, 236, 252] },
  violet: { main: [124, 58, 237], tint: [243, 238, 254] },
  gold: { main: [180, 129, 22], tint: [252, 245, 228] },
  green: { main: [5, 138, 96], tint: [231, 246, 239] },
  red: { main: [203, 39, 73], tint: [253, 233, 238] },
  sky: { main: [7, 126, 181], tint: [230, 243, 251] },
}

const PILLS: Record<PillTone, { bg: Rgb; fg: Rgb }> = {
  success: { bg: [225, 244, 234], fg: [11, 122, 71] },
  warning: { bg: [253, 240, 217], fg: [146, 98, 8] },
  danger: { bg: [253, 231, 236], fg: [178, 35, 59] },
  info: { bg: [233, 231, 250], fg: [68, 56, 168] },
  gold: { bg: [251, 243, 220], fg: [138, 100, 16] },
  neutral: { bg: [238, 237, 244], fg: [85, 81, 110] },
}

const AVATAR_COLORS: Rgb[] = [
  [79, 70, 229], [124, 58, 237], [7, 126, 181],
  [5, 138, 96], [180, 129, 22], [201, 38, 104],
]

const MONEY_GREEN: Rgb = [6, 95, 70]

/* ------------------------------------------------------------------ */
/* Text helpers                                                        */
/* ------------------------------------------------------------------ */

function pdfSafe(input: unknown): string {
  return String(input ?? '')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[\u2018\u2019\u201B]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\n\x20-\x7E\xA0-\xFF]+/g, '')
}

function pdfInr(value: number): string {
  const n = Number(value) || 0
  return `Rs. ${new Intl.NumberFormat('en-IN', { maximumFractionDigits: n % 1 === 0 ? 0 : 2 }).format(n)}`
}

function fmtDate(value?: string | Date | null): string {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }).format(d)
}

function fmtDateTime(value?: string | Date | null): string {
  if (!value) return '-'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '-'
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(d)
}

export const pdfFormat = {
  inr: pdfInr,
  date: fmtDate,
  dateTime: fmtDateTime,
  num: (v: number) => new Intl.NumberFormat('en-IN').format(Number(v) || 0),
  /** standard status -> pill tone mapping shared by all reports */
  tone(status: string): PillTone {
    const s = status.toLowerCase()
    if (['active', 'authenticated', 'captured', 'online', 'sent', 'yes', 'converted'].includes(s)) return 'success'
    if (['trial', 'pending', 'scheduled', 'warning', 'open', 'draft'].includes(s)) return 'warning'
    if (['cancelled', 'canceled', 'failed', 'expired', 'blocked', 'error'].includes(s)) return 'danger'
    if (['premium'].includes(s)) return 'gold'
    if (['closed', 'no', 'offline', 'free'].includes(s)) return 'neutral'
    return 'info'
  },
}

function lerp(a: Rgb, b: Rgb, f: number): Rgb {
  return [
    Math.round(a[0] + (b[0] - a[0]) * f),
    Math.round(a[1] + (b[1] - a[1]) * f),
    Math.round(a[2] + (b[2] - a[2]) * f),
  ]
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function colorFor(name: string): Rgb {
  let h = 0
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}

function isSpecial(v: unknown): v is Exclude<PdfCellValue, string | number> {
  return typeof v === 'object' && v !== null && 't' in (v as Record<string, unknown>)
}

/* ------------------------------------------------------------------ */
/* Main generator                                                      */
/* ------------------------------------------------------------------ */

function renderPdfReport(input: PdfReportInput): jsPDF {
  const brand = (input.brandName || 'SHREE YANTRA').toUpperCase()
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const contentW = pageW - PAGE_M * 2
  const now = new Date()
  const todayLabel = fmtDate(now)

  /* ---------- Page 1 hero header ---------- */
  const HEADER_H = 42
  const STRIPS = 28
  const stripH = HEADER_H / STRIPS
  for (let i = 0; i < STRIPS; i++) {
    doc.setFillColor(...lerp(GRAD_TOP, GRAD_BOT, i / (STRIPS - 1)))
    doc.rect(0, i * stripH, pageW, stripH + 0.25, 'F')
  }

  const cx = pageW - 25
  const cy = 20
  const ring = (r: number, c: Rgb) => {
    doc.setDrawColor(...c)
    doc.setLineWidth(0.4)
    doc.circle(cx, cy, r, 'S')
  }
  ring(13, [96, 80, 176])
  ring(9.5, GOLD)
  ring(6.2, [112, 96, 196])
  doc.setFillColor(...GOLD)
  doc.circle(cx, cy, 2, 'F')

  doc.setFillColor(...GOLD)
  const bx = PAGE_M + 1.6
  const by = 10.6
  doc.triangle(bx, by - 2, bx - 2, by, bx + 2, by, 'F')
  doc.triangle(bx, by + 2, bx - 2, by, bx + 2, by, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(...GOLD)
  doc.text(pdfSafe(`${brand} - ADMIN`), PAGE_M + 5.5, 12.2)

  doc.setFillColor(64, 51, 143)
  doc.roundedRect(pageW - PAGE_M - 33, 8.2, 33, 6.6, 3.3, 3.3, 'F')
  doc.setFontSize(7.2)
  doc.setTextColor(...WHITE)
  doc.text(pdfSafe(todayLabel), pageW - PAGE_M - 16.5, 12.2, { align: 'center' })

  doc.setTextColor(...WHITE)
  doc.setFontSize(20)
  doc.text(doc.splitTextToSize(pdfSafe(input.reportTitle), contentW - 42).slice(0, 1), PAGE_M, 24.5)

  if (input.reportSubtitle) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.3)
    doc.setTextColor(...LAVENDER)
    doc.text(doc.splitTextToSize(pdfSafe(input.reportSubtitle), contentW - 48).slice(0, 1), PAGE_M, 31.5)
  }

  doc.setDrawColor(...GOLD)
  doc.setLineWidth(0.9)
  doc.line(0, HEADER_H - 0.45, pageW, HEADER_H - 0.45)

  /* ---------- Content flow ---------- */
  let y = HEADER_H + 7
  let sectionNo = 0

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - FOOTER_ZONE) {
      doc.addPage()
      y = CONT_TOP
    }
  }

  const chips = [...(input.metaChips || [])].filter(Boolean)
  if (chips.length > 0) {
    let x = PAGE_M
    doc.setFont('helvetica', 'normal')
    for (const c of chips) {
      const label = pdfSafe(c)
      doc.setFontSize(6.9)
      const w = Math.min(doc.getTextWidth(label) + 6.4, contentW)
      if (x + w > pageW - PAGE_M) {
        x = PAGE_M
        y += 8.4
      }
      doc.setFillColor(...CHIP_BG)
      doc.roundedRect(x, y - 3.8, w, 6.4, 3.2, 3.2, 'F')
      doc.setTextColor(...CHIP_TEXT)
      doc.setFontSize(6.9)
      doc.text(label, x + 3.2, y + 0.5)
      x += w + 3
    }
    y += 10
  }

  const sectionHeading = (title: string) => {
    sectionNo += 1
    ensureSpace(15)
    doc.setFillColor(...GOLD)
    doc.roundedRect(PAGE_M, y - 4.6, 7, 7, 2, 2, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(...WHITE)
    doc.text(String(sectionNo).padStart(2, '0'), PAGE_M + 3.5, y - 0.1, { align: 'center' })

    doc.setFontSize(11.2)
    doc.setTextColor(...INK)
    const heading = pdfSafe(title)
    doc.text(heading, PAGE_M + 10.5, y + 0.4)
    const tw = doc.getTextWidth(heading)

    doc.setDrawColor(...HAIR)
    doc.setLineWidth(0.3)
    doc.line(Math.min(PAGE_M + 14 + tw + 4, pageW - PAGE_M), y + 0.4, pageW - PAGE_M, y + 0.4)
    y += 8.6
  }

  const lastAutoTable = () =>
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y

  for (const section of input.sections) {
    switch (section.kind) {
      case 'kpis': {
        if (section.title) sectionHeading(section.title)
        const cols = 2
        const gap = 4
        const cardW = (contentW - gap) / cols
        const cardH = 23
        section.items.forEach((kpi, idx) => {
          if (idx % cols === 0) ensureSpace(cardH + gap)
          const col = idx % cols
          const row = Math.floor(idx / cols)
          const x = PAGE_M + col * (cardW + gap)
          const ky = y + row * (cardH + gap)
          const acc = ACCENTS[kpi.accent || 'indigo']

          doc.setFillColor(...acc.tint)
          doc.roundedRect(x, ky, cardW, cardH, 2.6, 2.6, 'F')
          doc.setFillColor(...acc.main)
          doc.roundedRect(x, ky, 1.7, cardH, 0.85, 0.85, 'F')

          doc.setFillColor(...acc.main)
          doc.circle(x + cardW - 7.5, ky + 7, 3.2, 'F')
          doc.setFillColor(...acc.tint)
          doc.circle(x + cardW - 7.5, ky + 7, 2, 'F')

          doc.setFont('helvetica', 'normal')
          doc.setFontSize(6.4)
          doc.setTextColor(...MUTED)
          doc.text(pdfSafe(kpi.label.toUpperCase()).slice(0, 42), x + 5, ky + 6)

          doc.setFont('helvetica', 'bold')
          doc.setFontSize(15.5)
          doc.setTextColor(...INK)
          doc.text(pdfSafe(kpi.value).slice(0, 26), x + 5, ky + 14)

          if (kpi.sub) {
            doc.setFont('helvetica', 'normal')
            doc.setFontSize(6.6)
            doc.setTextColor(...MUTED)
            doc.text(pdfSafe(kpi.sub).slice(0, 52), x + 5, ky + 19)
          }
        })
        y += Math.ceil(section.items.length / cols) * (cardH + gap) + 2.5
        break
      }

      case 'table': {
        if (section.title) sectionHeading(section.title)
        ensureSpace(34)
        const columnStyles: Record<number, { halign?: PdfColumnAlign }> = {}
        section.columns.forEach((c, i) => {
          if (c.align && c.align !== 'left') columnStyles[i] = { halign: c.align }
        })

        autoTable(doc, {
          startY: y,
          head: [section.columns.map((c) => ({ content: pdfSafe(c.header), ...c }))],
          body: section.rows.map((row) => row.map((cell) => (isSpecial(cell) ? cell : pdfSafe(cell)))) as never,
          theme: 'plain',
          styles: {
            font: 'helvetica',
            fontSize: 7.3,
            cellPadding: { top: 2.5, right: 2, bottom: 2.5, left: 2 },
            textColor: INK,
            minCellHeight: 8.4,
            valign: 'middle',
            overflow: 'linebreak',
          },
          headStyles: {
            fillColor: GRAD_TOP,
            textColor: WHITE,
            fontStyle: 'bold',
            fontSize: 6.9,
            cellPadding: { top: 2.6, right: 2, bottom: 2.6, left: 2 },
            valign: 'middle',
          },
          alternateRowStyles: { fillColor: ZEBRA },
          columnStyles,
          margin: { left: PAGE_M, right: PAGE_M, top: CONT_TOP },
          didParseCell: (data) => {
            const col = (data.column.raw || {}) as PdfColumn
            if (data.section === 'body') {
              if (col.variant === 'money') {
                data.cell.styles.halign = 'right'
                data.cell.styles.fontStyle = 'bold'
                data.cell.styles.textColor = MONEY_GREEN
              }
              if (col.size) data.cell.styles.fontSize = col.size
              if (isSpecial(data.cell.raw)) data.cell.text = []
            }
          },
          didDrawCell: (data) => {
            if (data.section !== 'body') return

            doc.setDrawColor(...HAIR)
            doc.setLineWidth(0.12)
            doc.line(data.cell.x, data.cell.y + data.cell.height, data.cell.x + data.cell.width, data.cell.y + data.cell.height)

            const v = data.cell.raw
            if (!isSpecial(v)) return
            const padX = 2
            const midY = data.cell.y + data.cell.height / 2

            if (v.t === 'user') {
              const r = 2.9
              const ccx = data.cell.x + padX + r
              const name = pdfSafe(v.name || 'Unnamed').slice(0, 30)
              const contact = pdfSafe(v.contact || '').slice(0, 34)
              const cCol = colorFor(name)
              doc.setFillColor(...cCol)
              doc.circle(ccx, midY, r, 'F')
              doc.setFont('helvetica', 'bold')
              doc.setFontSize(5.4)
              doc.setTextColor(...WHITE)
              doc.text(initialsOf(name), ccx, midY + 0.6, { align: 'center' })
              doc.setFontSize(7.4)
              doc.setTextColor(...INK)
              doc.text(name, data.cell.x + padX + r * 2 + 1.8, midY - 1)
              doc.setFont('helvetica', 'normal')
              doc.setFontSize(6.2)
              doc.setTextColor(...MUTED)
              doc.text(contact || '-', data.cell.x + padX + r * 2 + 1.8, midY + 3.4)
              return
            }

            if (v.t === 'pill') {
              const tone = PILLS[v.tone || 'info']
              const label = pdfSafe(v.label || '-').slice(0, 22) || '-'
              doc.setFont('helvetica', 'bold')
              doc.setFontSize(6.4)
              const pw = doc.getTextWidth(label) + 4.4
              const ph = 4.8
              doc.setFillColor(...tone.bg)
              doc.roundedRect(data.cell.x + padX, midY - ph / 2, Math.min(pw, data.cell.width - padX * 2), ph, 2.4, 2.4, 'F')
              doc.setTextColor(...tone.fg)
              doc.text(label, data.cell.x + padX + 2.2, midY + 1.1)
              return
            }

            if (v.t === 'bar') {
              const frac = Math.max(0, Math.min(1, Number(v.frac) || 0))
              const pctLabel = `${Math.round(frac * 100)}%`
              doc.setFont('helvetica', 'normal')
              doc.setFontSize(6.2)
              const pctW = doc.getTextWidth(pctLabel)
              const trackW = Math.min(data.cell.width - padX * 2 - pctW - 1.6, 26)
              const trackH = 2.8
              const ty = midY - trackH / 2
              doc.setFillColor(...CHIP_BG)
              doc.roundedRect(data.cell.x + padX, ty, trackW, trackH, 1.4, 1.4, 'F')
              if (trackW > 1 && frac > 0) {
                doc.setFillColor(...GRAD_BOT)
                doc.roundedRect(data.cell.x + padX, ty, Math.max(1.6, trackW * frac), trackH, 1.4, 1.4, 'F')
              }
              doc.setTextColor(...MUTED)
              doc.text(pctLabel, data.cell.x + padX + trackW + 1.6, midY + 1)
            }
          },
        })

        y = lastAutoTable() + 5.5
        if (section.note) {
          ensureSpace(8)
          doc.setFont('helvetica', 'italic')
          doc.setFontSize(6.8)
          doc.setTextColor(...MUTED)
          doc.text(pdfSafe(section.note).slice(0, 160), PAGE_M, y)
          y += 6
        }
        break
      }

      case 'keyValue': {
        if (section.title) sectionHeading(section.title)
        const labelW = 52
        for (const [rawKey, rawVal] of section.items) {
          const key = pdfSafe(rawKey)
          doc.setFont('helvetica', 'normal')
          doc.setFontSize(7.8)
          const valLines = doc.splitTextToSize(pdfSafe(rawVal), contentW - labelW - 4)
          ensureSpace(valLines.length * 4.4 + 3)
          doc.setTextColor(...MUTED)
          doc.text(key, PAGE_M, y)
          doc.setFont('helvetica', 'bold')
          doc.setTextColor(...INK)
          doc.text(valLines, PAGE_M + labelW, y)
          y += valLines.length * 4.4 + 2
          doc.setDrawColor(...HAIR)
          doc.setLineWidth(0.12)
          doc.line(PAGE_M, y - 2.2, pageW - PAGE_M, y - 2.2)
        }
        y += 4
        break
      }

      case 'callout': {
        ensureSpace(18)
        const lines = doc.splitTextToSize(pdfSafe(section.text), contentW - 12)
        const boxH = lines.length * 4.4 + 8
        doc.setFillColor(252, 246, 232)
        doc.roundedRect(PAGE_M, y - 2, contentW, boxH, 2.4, 2.4, 'F')
        doc.setFillColor(...GOLD_DEEP)
        doc.roundedRect(PAGE_M, y - 2, 1.6, boxH, 0.8, 0.8, 'F')
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(7.6)
        doc.setTextColor(92, 74, 24)
        doc.text(lines, PAGE_M + 6, y + 3.4)
        y += boxH + 5
        break
      }
    }
  }

  /* ---------- Continuation headers + footers ---------- */
  const total = doc.getNumberOfPages()
  for (let p = 1; p <= total; p++) {
    doc.setPage(p)

    if (p > 1) {
      doc.setFillColor(...GRAD_TOP)
      doc.rect(0, 0, pageW, 9.5, 'F')
      doc.setFillColor(...GRAD_BOT)
      doc.rect(0, 9.5, pageW, 0.5, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7.4)
      doc.setTextColor(...WHITE)
      doc.text(pdfSafe(input.reportTitle).slice(0, 60), PAGE_M, 6.3)
      doc.setTextColor(...GOLD)
      doc.setFontSize(6.6)
      doc.text(pdfSafe(brand), pageW - PAGE_M, 6.3, { align: 'right' })
    }

    doc.setDrawColor(...HAIR)
    doc.setLineWidth(0.25)
    doc.line(PAGE_M, pageH - 11, pageW - PAGE_M, pageH - 11)

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.2)
    doc.setTextColor(...MUTED)
    doc.text(pdfSafe(`${brand} Admin - Confidential`), PAGE_M, pageH - 6.8)
    doc.text(pdfSafe(`Generated ${fmtDateTime(now)}`), pageW / 2, pageH - 6.8, { align: 'center' })

    doc.setFillColor(...GRAD_TOP)
    doc.roundedRect(pageW - PAGE_M - 20, pageH - 9.6, 20, 6, 3, 3, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.8)
    doc.setTextColor(...WHITE)
    doc.text(`${p} / ${total}`, pageW - PAGE_M - 10, pageH - 5.7, { align: 'center' })
  }

  return doc
}

export function generatePdfReport(input: PdfReportInput): void {
  const doc = renderPdfReport(input)
  doc.save(pdfFileName(input))
}

export function buildPdfReportBytes(input: PdfReportInput): Uint8Array {
  const doc = renderPdfReport(input)
  return new Uint8Array(doc.output('arraybuffer'))
}

function pdfFileName(input: PdfReportInput): string {
  const now = new Date()
  const stamp = `${String(now.getDate()).padStart(2, '0')}-${now.toLocaleString('en-IN', { month: 'short' })}-${now.getFullYear()}`
  const safeName = input.fileName.replace(/[^a-zA-Z0-9-_ ]/g, '').trim().replace(/\s+/g, '-') || 'report'
  return `${safeName}_${stamp}.pdf`
}
