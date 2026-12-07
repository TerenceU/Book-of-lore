// App Android: la stessa interfaccia della versione per PC, con i file del mondo su OneDrive.
import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'io.github.terenceu.bookoflore',
  appName: 'Book Of Lore',
  webDir: 'out/mobile',
  android: {
    // i colori del cuoio anche dietro la barra di sistema
    backgroundColor: '#2b1d14'
  },
  plugins: {
    // le richieste a Microsoft passano dal lato nativo: niente blocchi CORS sul login
    CapacitorHttp: { enabled: true },
    // aggiornamenti dell'interfaccia gestiti da noi (src/renderer/src/mobile/updates.ts), dalle Release di GitHub
    CapacitorUpdater: { autoUpdate: false }
  }
}

export default config
