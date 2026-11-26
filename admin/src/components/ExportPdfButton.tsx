import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { ChevronDown, FileDown, Loader2 } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

export type PdfExportOption = {
  key: string
  label: string
  description?: string
  /** builds and saves the PDF (throws on failure) */
  run: () => void | Promise<void>
}

type Props = {
  label?: string
  className?: string
  variant?: ComponentProps<typeof Button>['variant']
  size?: ComponentProps<typeof Button>['size']
} & (
  | { generate: () => void | Promise<void>; options?: undefined }
  | { generate?: undefined; options: PdfExportOption[] }
)

export function ExportPdfButton({ label = 'Export PDF', className, variant = 'secondary', size = 'default', ...rest }: Props) {
  const toast = useToast()
  const [busy, setBusy] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menuOpen) return
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [menuOpen])

  const runExport = async (key: string, run: () => void | Promise<void>) => {
    setBusy(key)
    try {
      await run()
      toast.success('PDF report downloaded')
    } catch (error) {
      console.error(error)
      toast.error('Could not generate the PDF report.')
    } finally {
      setBusy(null)
      setMenuOpen(false)
    }
  }

  // Single-scope button
  if ('generate' in rest && rest.generate) {
    return (
      <Button
        type="button"
        variant={variant}
        size={size}
        className={className}
        disabled={busy !== null}
        onClick={() => runExport('__single', rest.generate!)}
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
        {busy ? 'Building PDF…' : label}
      </Button>
    )
  }

  // Multi-scope dropdown
  const options = rest.options || []
  return (
    <div ref={wrapRef} className={cn('relative', className)}>
      <Button type="button" variant={variant} size={size} disabled={busy !== null} onClick={() => setMenuOpen((o) => !o)}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
        {busy ? 'Building PDF…' : label}
        {!busy && <ChevronDown className={cn('size-3.5 transition', menuOpen && 'rotate-180')} />}
      </Button>
      {menuOpen && !busy ? (
        <div className="absolute right-0 top-full z-30 mt-1.5 w-64 overflow-hidden rounded-lg border border-border bg-card shadow-xl">
          {options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className="block w-full px-3 py-2.5 text-left transition hover:bg-muted/60 disabled:opacity-50"
              onClick={() => runExport(opt.key, opt.run)}
            >
              <span className="block text-sm font-medium">{opt.label}</span>
              {opt.description ? <span className="mt-0.5 block text-xs text-muted-foreground">{opt.description}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
