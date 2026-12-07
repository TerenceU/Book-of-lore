// Controlla gli aggiornamenti all'avvio e quando l'app torna in primo piano.
import { useEffect } from 'react'
import { App as CapApp } from '@capacitor/app'
import { useDialogs } from '../ui/dialogs'
import { checkUpdates } from './updates'

export function UpdateChecker(): null {
  const dialogs = useDialogs()
  useEffect(() => {
    const run = (): void => {
      checkUpdates((t, m, ok) => dialogs.confirm(t, m, ok)).catch((e) => console.warn('Aggiornamenti', e))
    }
    run()
    const h = CapApp.addListener('resume', run)
    return () => void h.then((x) => x.remove())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return null
}
