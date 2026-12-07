// Regole degli aggiornamenti Android, senza dipendenze (si provano con i test).

/** Descrizione dell'aggiornamento, allegata a ogni Release come update.json. */
export interface UpdateInfo {
  version: string
  /** Livello della parte nativa: se è più alto del nostro serve un APK nuovo. */
  nativeLevel: number
  web: string
  apk: string
  /** SHA-256 (esadecimale) dello zip: il plugin di aggiornamento rifiuta di scaricare senza. */
  checksum?: string
}

/** Confronto tra versioni "1.2.3". */
export function newer(a: string, b: string): boolean {
  const pa = a.replace(/^v/, '').split('.').map(Number)
  const pb = b.replace(/^v/, '').split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0
    const y = pb[i] ?? 0
    if (x !== y) return x > y
  }
  return false
}

/** Cosa fare con un aggiornamento: niente, scaricare l'interfaccia, o chiedere l'APK. */
export function decide(info: UpdateInfo, mine: { version: string; nativeLevel: number }): 'none' | 'web' | 'apk' {
  if (!newer(info.version, mine.version)) return 'none'
  return info.nativeLevel > mine.nativeLevel ? 'apk' : 'web'
}

/** Release come la dà l'API di GitHub (solo i campi che servono). */
export interface Release {
  tag_name: string
  body?: string | null
  assets?: { name: string; browser_download_url: string; digest?: string | null }[]
}

/**
 * Legge l'aggiornamento direttamente dalla Release: versione dal tag, file dagli allegati,
 * livello nativo dal commento "<!-- nativeLevel:N -->" nel testo. Così basta l'API di GitHub
 * (che accetta richieste da qualunque pagina) senza scaricare update.json da github.com.
 */
export function fromRelease(rel: Release): UpdateInfo | null {
  const level = /nativeLevel:\s*(\d+)/.exec(rel.body ?? '')
  const web = rel.assets?.find((a) => a.name.endsWith('-interfaccia.zip'))
  const apk = rel.assets?.find((a) => a.name.endsWith('.apk'))
  if (!level || !web || !apk) return null
  return {
    version: rel.tag_name.replace(/^v/, ''),
    nativeLevel: Number(level[1]),
    web: web.browser_download_url,
    apk: apk.browser_download_url,
    // GitHub calcola da sé l'impronta di ogni allegato ("sha256:…")
    checksum: /^sha256:([0-9a-f]{64})$/i.exec(web.digest ?? '')?.[1]?.toLowerCase()
  }
}
