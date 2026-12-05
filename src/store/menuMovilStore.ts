import { create } from 'zustand'

/** Estado del panel lateral (servidores + canales) que en pantallas pequeñas se abre como drawer. */
interface MenuMovilState {
  abierto: boolean
  abrir: () => void
  cerrar: () => void
  alternar: () => void
}

export const useMenuMovilStore = create<MenuMovilState>((set) => ({
  abierto: false,
  abrir: () => set({ abierto: true }),
  cerrar: () => set({ abierto: false }),
  alternar: () => set((s) => ({ abierto: !s.abierto })),
}))
