// Menu di suggerimenti che compare scrivendo [[ nel testo.

import { Extension } from '@tiptap/core'
import Suggestion from '@tiptap/suggestion'
import { PluginKey } from '@tiptap/pm/state'
import { NameMatch, suggestNames } from '@shared/search'
import { splitLinkQuery } from '@shared/links'
import { vault } from '../store'

interface Item {
  label: string
  detail: string
  icon: string
  target: string
  alias?: string
  /** Collegamento a una scheda che non esiste ancora. */
  isNew?: boolean
}

function itemsFor(query: string): Item[] {
  // "Alfred Cosimof|Alfred": si cerca con la parte prima di |, quella dopo è il testo mostrato
  const { name, alias: typedAlias } = splitLinkQuery(query)
  const list = [...vault.notes.values()].map((n) => ({
    path: n.path,
    title: n.title,
    aliases: Array.isArray(n.fm.aliases) ? n.fm.aliases.map(String) : [],
    type: n.type?.icon
  }))
  const matches: NameMatch[] = suggestNames(name, list, 10)
  const items: Item[] = matches.map((m) => {
    const alias = typedAlias ?? m.alias
    return {
      label: m.alias ?? m.candidate.title,
      detail: alias
        ? `mostrato come «${alias}»${m.alias ? ` → ${m.candidate.title}` : ''}`
        : m.candidate.path.split('/').slice(0, -1).join(' › '),
      icon: m.candidate.type ?? '📄',
      target: vault.linkTextFor(m.candidate.path),
      alias
    }
  })
  const exact = matches.some((m) => m.score >= 100)
  if (name && !exact)
    items.push({
      label: name,
      detail: typedAlias ? `scheda non ancora creata, mostrata come «${typedAlias}»` : 'scheda non ancora creata',
      icon: '✚',
      target: name,
      alias: typedAlias,
      isNew: true
    })
  return items
}

export const WikiSuggest = Extension.create({
  name: 'wikiSuggest',

  addProseMirrorPlugins() {
    return [
      Suggestion<Item, Item>({
        editor: this.editor,
        pluginKey: new PluginKey('wikiSuggest'),
        char: '[[',
        allowSpaces: true,
        allowedPrefixes: null,
        items: ({ query }) => itemsFor(query),
        command: ({ editor, range, props }) => {
          // si mangiano anche le ]] già scritte subito dopo
          const after = editor.state.doc.textBetween(range.to, Math.min(range.to + 2, editor.state.doc.content.size), '')
          const to = range.to + (after.startsWith(']]') ? 2 : 0)
          editor
            .chain()
            .focus()
            .insertContentAt({ from: range.from, to }, [
              { type: 'wikiLink', attrs: { target: props.target, alias: props.alias ?? null, heading: null } },
              { type: 'text', text: ' ' }
            ])
            .run()
        },
        render: () => {
          let el: HTMLDivElement | null = null
          let items: Item[] = []
          let sel = 0
          let choose: (it: Item) => void = () => {}
          let rect: (() => DOMRect | null) | null | undefined

          const draw = (): void => {
            if (!el) return
            el.replaceChildren()
            if (!items.length) {
              const empty = document.createElement('div')
              empty.className = 'suggest-empty'
              empty.textContent = 'Scrivi il nome di una scheda…'
              el.append(empty)
            }
            items.forEach((it, i) => {
              const row = document.createElement('div')
              row.className = 'suggest-item' + (i === sel ? ' sel' : '') + (it.isNew ? ' new' : '')
              row.setAttribute('role', 'option')
              row.setAttribute('aria-selected', String(i === sel))
              const icon = document.createElement('span')
              icon.textContent = it.icon
              const label = document.createElement('span')
              label.className = 'suggest-label'
              label.textContent = it.label
              const detail = document.createElement('small')
              detail.textContent = it.detail
              row.append(icon, label, detail)
              row.addEventListener('mousedown', (e) => {
                e.preventDefault()
                choose(it)
              })
              el!.append(row)
            })
            el.querySelector('.sel')?.scrollIntoView({ block: 'nearest' })
            place()
          }
          const place = (): void => {
            const r = rect?.()
            if (!el || !r) return
            const h = el.offsetHeight
            const below = r.bottom + 4 + h < window.innerHeight
            el.style.left = `${Math.min(r.left, window.innerWidth - el.offsetWidth - 8)}px`
            el.style.top = `${below ? r.bottom + 4 : Math.max(4, r.top - h - 4)}px`
          }

          return {
            onStart: (props) => {
              el = document.createElement('div')
              el.className = 'suggest'
              el.setAttribute('role', 'listbox')
              document.body.append(el)
              items = props.items
              sel = 0
              choose = (it) => props.command(it)
              rect = props.clientRect
              draw()
            },
            onUpdate: (props) => {
              items = props.items
              sel = Math.min(sel, Math.max(items.length - 1, 0))
              choose = (it) => props.command(it)
              rect = props.clientRect
              draw()
            },
            onKeyDown: ({ event }) => {
              if (event.key === 'ArrowDown') sel = (sel + 1) % Math.max(items.length, 1)
              else if (event.key === 'ArrowUp') sel = (sel - 1 + items.length) % Math.max(items.length, 1)
              else if (event.key === 'Enter' || event.key === 'Tab') {
                if (!items[sel]) return false
                choose(items[sel])
                return true
              } else if (event.key === 'Escape') {
                el?.remove()
                el = null
                return true
              } else return false
              draw()
              return true
            },
            onExit: () => {
              el?.remove()
              el = null
            }
          }
        }
      })
    ]
  }
})
