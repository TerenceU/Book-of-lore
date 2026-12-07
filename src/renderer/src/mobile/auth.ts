// Login all'account Microsoft (OAuth 2.0 con PKCE, nessun segreto nell'app).
// Il login si fa nel browser di sistema; Microsoft rimanda a REDIRECT_URI, che Android
// consegna all'app. I token restano solo sul telefono (Preferences).

import { App } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Preferences } from '@capacitor/preferences'
import { CLIENT_ID, REDIRECT_URI, SCOPES } from './config'

const AUTHORITY = 'https://login.microsoftonline.com/common/oauth2/v2.0'
const KEY = 'bol-onedrive-tokens'

interface Tokens {
  access: string
  refresh: string
  /** Scadenza del token d'accesso, in ms. */
  expires: number
}

export class NotLoggedIn extends Error {
  constructor() {
    super("Collega l'account Microsoft per usare OneDrive")
  }
}

let cached: Tokens | null | undefined

async function load(): Promise<Tokens | null> {
  if (cached !== undefined) return cached
  const { value } = await Preferences.get({ key: KEY })
  try {
    cached = value ? (JSON.parse(value) as Tokens) : null
  } catch {
    cached = null
  }
  return cached
}

async function store(t: Tokens | null): Promise<void> {
  cached = t
  if (t) await Preferences.set({ key: KEY, value: JSON.stringify(t) })
  else await Preferences.remove({ key: KEY })
}

const b64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

const randomString = (n: number): string => b64url(crypto.getRandomValues(new Uint8Array(n)))

async function tokenRequest(params: Record<string, string>): Promise<Tokens> {
  const res = await fetch(`${AUTHORITY}/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, scope: SCOPES, ...params }).toString()
  })
  const data = (await res.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string }
  if (!res.ok || !data.access_token) throw new Error(data.error_description?.split('\r\n')[0] || `Login non riuscito (${res.status})`)
  return {
    access: data.access_token,
    refresh: data.refresh_token ?? params.refresh_token ?? '',
    expires: Date.now() + (data.expires_in ?? 3600) * 1000
  }
}

export async function isLoggedIn(): Promise<boolean> {
  return !!(await load())?.refresh
}

/** Apre il login Microsoft e aspetta che l'utente torni nell'app. */
export async function login(): Promise<void> {
  if (!CLIENT_ID) throw new Error("Manca l'ID dell'app Microsoft: l'app è stata compilata senza VITE_ONEDRIVE_CLIENT_ID")
  const verifier = randomString(48)
  const challenge = b64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))))
  const state = randomString(16)
  const url =
    `${AUTHORITY}/authorize?` +
    new URLSearchParams({
      client_id: CLIENT_ID,
      response_type: 'code',
      redirect_uri: REDIRECT_URI,
      scope: SCOPES,
      code_challenge: challenge,
      code_challenge_method: 'S256',
      state,
      prompt: 'select_account'
    }).toString()

  const code = await new Promise<string>((resolve, reject) => {
    let done = false
    const handles: { remove: () => Promise<void> }[] = []
    const finish = (fn: () => void): void => {
      if (done) return
      done = true
      handles.forEach((h) => void h.remove())
      fn()
    }
    void App.addListener('appUrlOpen', ({ url: back }) => {
      if (!back.startsWith(REDIRECT_URI)) return
      void Browser.close().catch(() => undefined)
      const q = new URL(back.replace(REDIRECT_URI, 'https://ritorno.local/auth')).searchParams
      if (q.get('state') !== state) return finish(() => reject(new Error('Risposta di login non valida')))
      const c = q.get('code')
      if (c) finish(() => resolve(c))
      else finish(() => reject(new Error(q.get('error_description') || 'Login annullato')))
    }).then((h) => handles.push(h))
    void Browser.addListener('browserFinished', () => {
      // chiuso a mano senza finire il login
      setTimeout(() => finish(() => reject(new Error('Login annullato'))), 1500)
    }).then((h) => handles.push(h))
    void Browser.open({ url, presentationStyle: 'popover' })
  })

  await store(
    await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, code_verifier: verifier })
  )
}

export async function logout(): Promise<void> {
  await store(null)
}

/** Token d'accesso valido; lo rinnova quando serve. */
export async function accessToken(forceRefresh = false): Promise<string> {
  const t = await load()
  if (!t?.refresh) throw new NotLoggedIn()
  if (!forceRefresh && t.expires - 60_000 > Date.now()) return t.access
  try {
    const n = await tokenRequest({ grant_type: 'refresh_token', refresh_token: t.refresh })
    await store(n)
    return n.access
  } catch (e) {
    // senza rete si tiene il token vecchio: le richieste falliranno e si userà la copia locale
    if (e instanceof TypeError) throw e
    await store(null)
    throw new NotLoggedIn()
  }
}

/** fetch verso Microsoft Graph con token, nuovo tentativo dopo un 401 e rispetto dei limiti (429). */
export async function graphFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const url = path.startsWith('https://') ? path : `https://graph.microsoft.com/v1.0${path}`
  let refresh = false
  for (let attempt = 0; ; attempt++) {
    const token = await accessToken(refresh)
    const res = await fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Authorization: `Bearer ${token}` } })
    if (res.status === 401 && !refresh) {
      refresh = true
      continue
    }
    if ((res.status === 429 || res.status === 503) && attempt < 4) {
      const wait = Number(res.headers.get('Retry-After')) || 2 ** attempt
      await new Promise((r) => setTimeout(r, wait * 1000))
      continue
    }
    return res
  }
}
