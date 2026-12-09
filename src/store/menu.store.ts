import { create } from 'zustand'

/** Estado del menú lateral (abierto o cerrado) */
export const useMenuStore = create<{ abierto: boolean; abrir: () => void; cerrar: () => void }>(set => ({
  abierto: false,
  abrir: () => set({ abierto: true }),
  cerrar: () => set({ abierto: false }),
}))
