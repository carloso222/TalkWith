import { create } from 'zustand'

/**
 * Presencia (TW 10): quién tiene la app abierta, según el servidor de socket.io.
 * Va aparte de `datosStore` para que conectarse o desconectarse no haga que todas las
 * pantallas vuelvan a pedir sus datos: solo se repintan los componentes que la leen.
 * Sin dato para un uid = no se sabe (se usa el estado del perfil).
 */
interface PresenciaState {
  enLinea: Record<string, boolean>
  /** Actualiza varias personas; si nada cambia no notifica a nadie. */
  poner: (cambios: Record<string, boolean>) => void
  limpiar: () => void
}

export const usePresenciaStore = create<PresenciaState>((set, get) => ({
  enLinea: {},
  poner: (cambios) => {
    const actual = get().enLinea
    if (Object.entries(cambios).every(([uid, v]) => actual[uid] === v)) return
    set({ enLinea: { ...actual, ...cambios } })
  },
  limpiar: () => set({ enLinea: {} }),
}))
