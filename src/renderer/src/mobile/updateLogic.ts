// Regole degli aggiornamenti Android, senza dipendenze (si provano con i test).

/** Descrizione dell'aggiornamento, allegata a ogni Release come update.json. */
export interface UpdateInfo {
  version: string
  /** Livello della parte nativa: se è più alto del nostro serve un APK nuovo. */
  nativeLevel: number
  web: string
  apk: string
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
