// Ingresso dell'app Android: la stessa interfaccia del PC, con i file su OneDrive.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/500-italic.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/eb-garamond/400.css'
import '@fontsource/eb-garamond/400-italic.css'
import '@fontsource/eb-garamond/600.css'
import '@fontsource/eb-garamond/700.css'
import './styles.css'
import { mobileLore } from './mobile/mobileLore'
import { FolderPickerHost } from './mobile/FolderPicker'
import { UpdateChecker } from './mobile/UpdateChecker'
import { App } from './App'
import { DialogProvider } from './ui/dialogs'

// window.lore si usa solo dopo il primo disegno, quindi basta impostarlo qui
window.lore = mobileLore
document.documentElement.classList.add('mobile')

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DialogProvider>
      <App />
      <FolderPickerHost />
      <UpdateChecker />
    </DialogProvider>
  </StrictMode>
)
