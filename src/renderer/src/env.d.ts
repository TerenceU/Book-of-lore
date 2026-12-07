declare module '*.css'

interface ImportMetaEnv {
  readonly VITE_ONEDRIVE_CLIENT_ID?: string
}
interface ImportMeta {
  readonly env: ImportMetaEnv
}
