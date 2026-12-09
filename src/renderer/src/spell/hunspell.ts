// Dizionario italiano con Hunspell (lo stesso di LibreOffice), compilato in WebAssembly:
// funziona uguale sul PC e sul telefono, senza internet. Il motore sta in vendor/hunspell-wasm.js
// (preso da hunspell-asm); qui lo si avvia e si chiamano le sue funzioni C.

import createModule from './vendor/hunspell-wasm.js'

export interface Speller {
  /** La parola è nel dizionario (con le sue forme: plurali, verbi, l'ora, c'è…). */
  correct(word: string): boolean
  /** Le parole giuste più vicine, la più probabile per prima. */
  suggest(word: string): string[]
}

/** Il motore avviato: le funzioni che servono. */
interface Runtime {
  cwrap: (name: string, ret: string | null, args: string[]) => (...a: number[]) => number
  FS: { mkdir(p: string): void; writeFile(p: string, data: Uint8Array, o?: { encoding: string }): void }
  allocateUTF8(s: string): number
  UTF8ToString(ptr: number): string
  getValue(ptr: number, type: string): number
  _malloc(n: number): number
  _free(ptr: number): void
}

function start(wasm: Uint8Array): Promise<{ rt: Runtime }> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Il dizionario non si è avviato')), 15000)
    const mod: Record<string, unknown> = {
      // il binario lo passiamo noi: così il motore non scarica niente
      wasmBinary: wasm,
      onRuntimeInitialized: () => {
        clearTimeout(timer)
        // dentro un oggetto: il modulo di Emscripten ha un suo then() e la Promise ci girerebbe attorno all'infinito
        resolve({ rt: mod as unknown as Runtime })
      },
      onAbort: (why: unknown) => {
        clearTimeout(timer)
        reject(why instanceof Error ? why : new Error(String(why)))
      },
      print: () => {},
      printErr: () => {}
    }
    createModule(mod)
  })
}

export async function createSpeller(wasm: Uint8Array, aff: Uint8Array, dic: Uint8Array): Promise<Speller> {
  const { rt } = await start(wasm)
  const dir = `/dict${Math.random().toString(36).slice(2)}`
  rt.FS.mkdir(dir)
  rt.FS.writeFile(`${dir}/it.aff`, aff, { encoding: 'binary' })
  rt.FS.writeFile(`${dir}/it.dic`, dic, { encoding: 'binary' })
  const create = rt.cwrap('Hunspell_create', 'number', ['number', 'number'])
  const spell = rt.cwrap('Hunspell_spell', 'number', ['number', 'number'])
  const suggest = rt.cwrap('Hunspell_suggest', 'number', ['number', 'number', 'number'])
  const freeList = rt.cwrap('Hunspell_free_list', null, ['number', 'number', 'number'])
  // i percorsi restano allocati finché c'è il dizionario (cioè sempre)
  const h = create(rt.allocateUTF8(`${dir}/it.aff`), rt.allocateUTF8(`${dir}/it.dic`))

  /** Passa una stringa al C e la libera dopo. */
  const withStr = <T>(s: string, fn: (ptr: number) => T): T => {
    const p = rt.allocateUTF8(s.normalize())
    try {
      return fn(p)
    } finally {
      rt._free(p)
    }
  }

  const cache = new Map<string, boolean>()
  return {
    correct(word) {
      let ok = cache.get(word)
      if (ok === undefined) {
        ok = withStr(word, (p) => spell(h, p) !== 0)
        if (cache.size > 50000) cache.clear()
        cache.set(word, ok)
      }
      return ok
    },
    suggest(word) {
      const listPtr = rt._malloc(4)
      try {
        const n = withStr(word, (p) => suggest(h, listPtr, p))
        const arr = rt.getValue(listPtr, '*')
        const out: string[] = []
        for (let i = 0; i < n; i++) out.push(rt.UTF8ToString(rt.getValue(arr + i * 4, '*')))
        if (n > 0) freeList(h, listPtr, n)
        const seen = new Set<string>()
        return out.filter((s) => s.length > 1 && !/\s/.test(s) && !seen.has(s.toLowerCase()) && !!seen.add(s.toLowerCase()))
      } finally {
        rt._free(listPtr)
      }
    }
  }
}
