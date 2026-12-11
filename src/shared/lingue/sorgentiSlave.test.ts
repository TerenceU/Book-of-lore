import { describe, expect, it } from 'vitest'
import { SORGENTI, SORGENTI_INIZIALI, sorgentePredefinita } from './sorgenti'
import { trascrivi } from './trascrivi'
import { nuovaLingua } from './lingua'
import { sensoDa, type Vocabolario } from './generatore'

const t = (codice: string, w: string): string => trascrivi(w, sorgentePredefinita(codice)!.passi)

describe('russo, ucraino, polacco', () => {
  it('si trascrivono in lettere latine', () => {
    expect(t('ru', 'голова')).toBe('golova')
    expect(t('ru', 'Щука')).toBe('shchuka')
    expect(t('ru', 'ночь')).toBe('noch')
    expect(t('ru', 'жизнь')).toBe('zhizn')
    expect(t('uk', 'голова')).toBe('holova')
    expect(t('uk', "п'ять")).toBe('pyat')
    expect(t('uk', 'їжак')).toBe('yizhak')
    expect(t('pl', 'głowa')).toBe('gwova')
    expect(t('pl', 'szczęście')).toBe('shchenshche')
    expect(t('pl', 'rzeka')).toBe('zheka')
    expect(t('pl', 'wilk')).toBe('vilk')
    expect(t('pl', 'chleb')).toBe('khleb')
    expect(t('pl', 'jutro')).toBe('yutro')
    expect(t('pl', 'niebo')).toBe('nyebo')
    expect(t('pl', 'cisza')).toBe('tsisha')
  })

  it('sono pronte da aggiungere, ma una lingua nuova parte senza', () => {
    expect(SORGENTI.map((s) => s.codice)).toEqual(expect.arrayContaining(['ru', 'uk', 'pl']))
    expect(SORGENTI_INIZIALI.map((s) => s.codice)).not.toContain('ru')
    expect(nuovaLingua('automatica').sorgenti!.map((s) => s.codice)).toEqual(['he', 'fi', 'is', 'eg', 'fr', 'it', 'en'])
  })

  it('le loro parole arrivano dal vocabolario', () => {
    const voc = { syn: { x: ['noun.body', 'head', null, null, 'pää', 'haus', 'tête', 'голова', 'голова', 'głowa'] } } as unknown as Vocabolario
    const f = sensoDa(voc, 'x', 'testa')!.fonti
    expect([f.ru, f.uk, f.pl]).toEqual(['голова', 'голова', 'głowa'])
  })
})
