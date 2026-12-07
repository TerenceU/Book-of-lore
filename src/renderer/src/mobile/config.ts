// Registrazione dell'app presso Microsoft (portale Azure → App registrations).
// L'ID applicazione non è un segreto: sta nell'app come in qualsiasi programma che usa OneDrive.

/** ID applicazione (client). Si può anche passare alla build con VITE_ONEDRIVE_CLIENT_ID. */
export const CLIENT_ID: string = import.meta.env.VITE_ONEDRIVE_CLIENT_ID || ''

/** Indirizzo a cui Microsoft rimanda dopo il login: lo intercetta l'app Android. */
export const REDIRECT_URI = 'io.github.terenceu.bookoflore://auth'

export const SCOPES = 'Files.ReadWrite offline_access User.Read'
