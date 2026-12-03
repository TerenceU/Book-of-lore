// Finestre di dialogo e menu contestuale. window.prompt non esiste in Electron.

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'

export interface MenuItem {
  label: string
  action?: () => void
  danger?: boolean
  separator?: boolean
}

interface PromptState {
  title: string
  value: string
  okLabel: string
  resolve: (v: string | null) => void
}
interface ConfirmState {
  title: string
  message: string
  okLabel: string
  danger: boolean
  resolve: (v: boolean) => void
}
interface MenuState {
  x: number
  y: number
  items: MenuItem[]
}

interface DialogApi {
  prompt: (title: string, value?: string, okLabel?: string) => Promise<string | null>
  confirm: (title: string, message: string, okLabel?: string, danger?: boolean) => Promise<boolean>
  menu: (x: number, y: number, items: MenuItem[]) => void
  toast: (msg: string) => void
}

const Ctx = createContext<DialogApi | null>(null)

export function useDialogs(): DialogApi {
  return useContext(Ctx)!
}

export function DialogProvider({ children }: { children: React.ReactNode }): React.JSX.Element {
  const [prompt, setPrompt] = useState<PromptState | null>(null)
  const [confirm, setConfirm] = useState<ConfirmState | null>(null)
  const [menu, setMenu] = useState<MenuState | null>(null)
  const [toasts, setToasts] = useState<{ id: number; msg: string }[]>([])

  const api: DialogApi = {
    prompt: useCallback(
      (title, value = '', okLabel = 'OK') =>
        new Promise<string | null>((resolve) => setPrompt({ title, value, okLabel, resolve })),
      []
    ),
    confirm: useCallback(
      (title, message, okLabel = 'OK', danger = false) =>
        new Promise<boolean>((resolve) => setConfirm({ title, message, okLabel, danger, resolve })),
      []
    ),
    menu: useCallback((x, y, items) => setMenu({ x, y, items }), []),
    toast: useCallback((msg: string) => {
      const id = Date.now() + Math.random()
      setToasts((t) => [...t, { id, msg }])
      setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5000)
    }, [])
  }

  return (
    <Ctx.Provider value={api}>
      {children}
      {prompt && (
        <PromptDialog
          state={prompt}
          done={(v) => {
            prompt.resolve(v)
            setPrompt(null)
          }}
        />
      )}
      {confirm && (
        <Modal
          title={confirm.title}
          onClose={() => {
            confirm.resolve(false)
            setConfirm(null)
          }}
        >
          <p className="modal-msg">{confirm.message}</p>
          <div className="modal-buttons">
            <button
              type="button"
              onClick={() => {
                confirm.resolve(false)
                setConfirm(null)
              }}
            >
              Annulla
            </button>
            <button
              type="button"
              autoFocus
              className={confirm.danger ? 'danger' : 'primary'}
              onClick={() => {
                confirm.resolve(true)
                setConfirm(null)
              }}
            >
              {confirm.okLabel}
            </button>
          </div>
        </Modal>
      )}
      {menu && <ContextMenu state={menu} close={() => setMenu(null)} />}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            {t.msg}
          </div>
        ))}
      </div>
    </Ctx.Provider>
  )
}

export function Modal({
  title,
  onClose,
  children,
  wide
}: {
  title: string
  onClose: () => void
  children: React.ReactNode
  wide?: boolean
}): React.JSX.Element {
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className={'modal' + (wide ? ' wide' : '')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation()
            onClose()
          }
        }}
      >
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  )
}

function PromptDialog({ state, done }: { state: PromptState; done: (v: string | null) => void }): React.JSX.Element {
  const [v, setV] = useState(state.value)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    ref.current?.focus()
    ref.current?.select()
  }, [])
  return (
    <Modal title={state.title} onClose={() => done(null)}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          done(v.trim() ? v.trim() : null)
        }}
      >
        <input ref={ref} className="modal-input" value={v} onChange={(e) => setV(e.target.value)} />
        <div className="modal-buttons">
          <button type="button" onClick={() => done(null)}>
            Annulla
          </button>
          <button type="submit" className="primary" disabled={!v.trim()}>
            {state.okLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function ContextMenu({ state, close }: { state: MenuState; close: () => void }): React.JSX.Element {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState({ x: state.x, y: state.y })
  useEffect(() => {
    const el = ref.current!
    const r = el.getBoundingClientRect()
    setPos({
      x: Math.min(state.x, window.innerWidth - r.width - 4),
      y: Math.min(state.y, window.innerHeight - r.height - 4)
    })
    el.querySelector<HTMLButtonElement>('button')?.focus()
    const off = (e: MouseEvent): void => {
      if (!el.contains(e.target as Node)) close()
    }
    window.addEventListener('mousedown', off)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('mousedown', off)
      window.removeEventListener('blur', close)
    }
  }, [state, close])
  return (
    <div
      ref={ref}
      className="context-menu"
      role="menu"
      style={{ left: pos.x, top: pos.y }}
      onKeyDown={(e) => {
        const btns = [...ref.current!.querySelectorAll<HTMLButtonElement>('button')]
        const i = btns.indexOf(document.activeElement as HTMLButtonElement)
        if (e.key === 'Escape') close()
        else if (e.key === 'ArrowDown') btns[(i + 1) % btns.length]?.focus()
        else if (e.key === 'ArrowUp') btns[(i - 1 + btns.length) % btns.length]?.focus()
        else return
        e.preventDefault()
      }}
    >
      {state.items.map((it, i) =>
        it.separator ? (
          <hr key={i} />
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            className={it.danger ? 'danger' : ''}
            onClick={() => {
              close()
              it.action?.()
            }}
          >
            {it.label}
          </button>
        )
      )}
    </div>
  )
}
