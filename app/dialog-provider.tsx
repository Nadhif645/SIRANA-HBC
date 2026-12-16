'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'


type DialogRequest = {
  kind: 'alert' | 'confirm' | 'prompt'
  title: string
  message: string
  inputLabel?: string
  placeholder?: string
  initialValue?: string
  minLength?: number
  minLengthMessage?: string
  positiveInteger?: boolean
  matchValue?: string
  matchLabel?: string
}

type DialogContextValue = {
  alert: (message: string, title?: string) => Promise<void>
  confirm: (message: string, title?: string) => Promise<boolean>
  prompt: (options: Omit<DialogRequest, 'kind' | 'title' | 'message'> & { message: string; title?: string }) => Promise<string | null>
}

const DialogContext = createContext<DialogContextValue | null>(null)

export function useAppDialogs() {
  const value = useContext(DialogContext)
  if (!value) throw new Error('useAppDialogs harus digunakan di dalam AppDialogProvider.')
  return value
}

export function AppDialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogRequest | null>(null)
  const [inputValue, setInputValue] = useState('')
  const [inputError, setInputError] = useState('')
  const resolver = useRef<((value: string | null) => void) | null>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  const open = useCallback((request: DialogRequest) => new Promise<string | null>((resolve) => {
    resolver.current?.(null)
    resolver.current = resolve
    setInputValue(request.initialValue ?? '')
    setInputError('')
    setDialog(request)
  }), [])

  const finish = useCallback((value: string | null) => {
    resolver.current?.(value)
    resolver.current = null
    setDialog(null)
    setInputError('')
  }, [])

  const alert = useCallback(async (message: string, title = 'Pemberitahuan') => {
    await open({ kind: 'alert', title, message })
  }, [open])

  const confirm = useCallback(async (message: string, title = 'Konfirmasi') => {
    return (await open({ kind: 'confirm', title, message })) === 'yes'
  }, [open])

  const prompt = useCallback((options: Omit<DialogRequest, 'kind' | 'title' | 'message'> & { message: string; title?: string }) => {
    return open({ ...options, kind: 'prompt', title: options.title ?? 'Masukkan informasi' })
  }, [open])

  const value = useMemo(() => ({ alert, confirm, prompt }), [alert, confirm, prompt])


  useEffect(() => {
    if (!dialog) return
    previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const dialogElement = document.querySelector<HTMLElement>('.app-dialog')
    const focusable = Array.from(dialogElement?.querySelectorAll<HTMLElement>('button, input, [href], select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])
    const preferred = dialog.kind === 'prompt'
      ? dialogElement?.querySelector<HTMLElement>('input')
      : dialogElement?.querySelector<HTMLElement>('button[type="submit"]')
    ;(preferred ?? focusable[0])?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        finish(null)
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
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      previousFocus.current?.focus()
      previousFocus.current = null
    }
  }, [dialog, finish])

  function localizeInvalid(event: FormEvent<HTMLDivElement>) {
      const field = event.target
      if (!(field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement)) return
      const validity = field.validity
      let message = ''
      if (validity.valueMissing) message = field instanceof HTMLSelectElement ? 'Pilih salah satu pilihan.' : 'Kolom ini wajib diisi.'
      else if (validity.rangeOverflow) {
        const maximum = field instanceof HTMLInputElement ? field.max : ''
        message = field.name === 'quantity' ? `Jumlah yang dimasukkan tidak boleh melebihi stok tersedia (${maximum}).` : maximum ? `Nilai tidak boleh melebihi ${maximum}.` : 'Nilai melebihi batas maksimum.'
      } else if (validity.rangeUnderflow && field.type === 'date') message = 'Tanggal tidak boleh lebih awal dari batas yang ditentukan.'
      else if (validity.rangeUnderflow) message = 'Nilai yang dimasukkan kurang dari batas minimum.'
      else if (validity.tooShort) message = `Isi minimal ${field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement ? field.minLength : 1} karakter.`
      else if (validity.typeMismatch) message = field.type === 'email' ? 'Masukkan alamat surel yang valid.' : 'Periksa format isian ini.'
      else if (validity.stepMismatch) message = 'Masukkan angka dengan kelipatan yang sesuai.'
      else if (validity.badInput) message = field.type === 'number' ? 'Masukkan angka yang valid.' : 'Periksa nilai yang dimasukkan.'
      else if (validity.patternMismatch) message = 'Format isian belum sesuai.'
      else message = 'Periksa kembali isian ini.'
      field.setCustomValidity(message)
    }

    function clearInvalidMessage(event: FormEvent<HTMLDivElement>) {
      const field = event.target
      if (field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement) field.setCustomValidity('')
    }

    function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!dialog) return
    if (dialog.kind === 'alert') {
      finish(null)
      return
    }
    if (dialog.kind === 'confirm') {
      finish('yes')
      return
    }
    const answer = inputValue.trim()
    if (dialog.positiveInteger && (!/^[1-9]\d*$/.test(answer) || !Number.isSafeInteger(Number(answer)))) return
    if (!answer) {
      setInputError('Kolom ini wajib diisi.')
      return
    }
    if (dialog.minLength && answer.length < dialog.minLength) {
      setInputError(dialog.minLengthMessage ?? `Isi minimal ${dialog.minLength} karakter.`)
      return
    }
    if (dialog.matchValue && answer !== dialog.matchValue) {
      setInputError(dialog.matchLabel ?? 'Teks konfirmasi tidak sesuai.')
      return
    }
    finish(answer)
  }

  return (
    <DialogContext.Provider value={value}>
      <div className="app-dialog-root" onInvalidCapture={localizeInvalid} onInputCapture={clearInvalidMessage} onChangeCapture={clearInvalidMessage}>{children}</div>
      {dialog && <div className="app-dialog-overlay" role="presentation" onMouseDown={(event) => {
        if (event.target === event.currentTarget && dialog.kind !== 'alert') finish(null)
      }}>
        <section className="app-dialog" role={dialog.kind === 'alert' ? 'alertdialog' : 'dialog'} aria-modal="true" aria-labelledby="app-dialog-title" aria-describedby="app-dialog-message">
          <header><strong id="app-dialog-title">SIRANA-HBC</strong><button className="icon-button" type="button" onClick={() => finish(null)} aria-label="Tutup dialog"><X size={18} /></button></header>
          <form onSubmit={submit}>
            <h2>{dialog.title}</h2>
            <p id="app-dialog-message">{dialog.message}</p>
            {dialog.kind === 'prompt' && <label className="field app-dialog-input"><span>{dialog.inputLabel ?? 'Isian'}</span><input autoFocus type="text" inputMode={dialog.positiveInteger ? 'numeric' : undefined} pattern={dialog.positiveInteger ? '[0-9]*' : undefined} value={inputValue} onChange={(event) => { const nextValue = event.target.value; if (dialog.positiveInteger && nextValue !== '' && (!/^\d+$/.test(nextValue) || Number(nextValue) < 1)) return; setInputValue(nextValue); setInputError('') }} placeholder={dialog.placeholder} aria-invalid={Boolean(inputError)} aria-describedby={inputError ? 'app-dialog-error' : undefined} /></label>}
            {inputError && <p className="app-dialog-error" id="app-dialog-error" role="alert">{inputError}</p>}
            <footer>
              {dialog.kind !== 'alert' && <button className="button button-quiet" type="button" onClick={() => finish(null)}>Batal</button>}
              <button className="button button-primary" type="submit" disabled={dialog.kind === 'prompt' && dialog.positiveInteger && (!/^[1-9]\d*$/.test(inputValue) || !Number.isSafeInteger(Number(inputValue)))}>{dialog.kind === 'alert' ? <><Check size={15} />Tutup</> : dialog.kind === 'confirm' ? 'Lanjutkan' : 'Simpan'}</button>
            </footer>
          </form>
        </section>
      </div>}
    </DialogContext.Provider>
  )
}
