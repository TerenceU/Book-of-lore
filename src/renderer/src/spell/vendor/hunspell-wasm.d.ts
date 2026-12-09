/** Crea il motore Hunspell: riceve l'oggetto Module di Emscripten e lo completa. */
declare const createModule: (module: Record<string, unknown>) => unknown
export default createModule
