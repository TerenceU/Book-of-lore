// Quando un aggiornamento è pronto chiede se riavviare. Sul telefono cerca anche le novità
// all'avvio e quando l'app torna in primo piano (sul PC lo fa il processo principale).
import { useEffect } from 'react'
import { useDialogs } from './dialogs'

const UNA_ORA = 60 * 60 * 1000

export function UpdateChecker(): null {
  const dialogs = useDialogs()
  useEffect(() => {
    const up = window.lore.updates
    if (!up) return
    const asked = new Set<string>()
    const off = up.onStatus(async (s) => {
      if ((s.state !== 'ready' && s.state !== 'apk') || asked.has(s.version)) return
      asked.add(s.version)
      const mobile = window.lore.platform === 'android'
      const ok =
        s.state === 'apk'
          ? await dialogs.confirm(
              `Nuova versione ${s.version}`,
              "Questa versione cambia anche la parte Android: va installato il nuovo APK. Si apre il download; poi tocca il file per aggiornare (i tuoi mondi restano su OneDrive).",
              'Scarica'
            )
          : await dialogs.confirm(
              `Versione ${s.version} pronta`,
              mobile
                ? "Riavvio l'app adesso per usarla? Altrimenti parte alla prossima apertura."
                : "Riavvio l'app adesso per installarla? Altrimenti si installa quando chiudi Book Of Lore.",
              'Riavvia ora'
            )
      if (ok) await up.install()
    })
    let last = 0
    const run = (): void => {
      if (Date.now() - last < UNA_ORA) return
      last = Date.now()
      void up.check()
    }
    let resume: Promise<{ remove: () => Promise<void> }> | null = null
    if (window.lore.platform === 'android') {
      run()
      resume = import('@capacitor/app').then(({ App }) => App.addListener('resume', run))
    }
    return () => {
      off()
      void resume?.then((h) => h.remove())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
