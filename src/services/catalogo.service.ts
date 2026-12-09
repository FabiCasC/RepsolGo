import { collection, doc, getDoc, getDocs, orderBy, query } from '@firebase/firestore'
import { db } from '../lib/firebase'
import type { Badge, Canje, Combustible, Compensacion, ConfigApp, Nivel, Reto } from '../types'

/**
 * Catálogos de solo lectura guardados en Firestore (niveles, combustibles, retos,
 * insignias, canjes y configuración). Se leen una vez por sesión y se guardan en memoria.
 */
const cache = new Map<string, unknown>()

async function leerColeccion<T>(nombre: string, ordenarPor?: string): Promise<T[]> {
  if (cache.has(nombre)) return cache.get(nombre) as T[]
  const ref = collection(db, nombre)
  const snap = await getDocs(ordenarPor ? query(ref, orderBy(ordenarPor)) : ref)
  const datos = snap.docs.map(d => ({ ...d.data(), id: d.id }) as T)
  cache.set(nombre, datos)
  return datos
}

export const CatalogoService = {
  limpiarCache() {
    cache.clear()
  },

  niveles: () => leerColeccion<Nivel>('niveles', 'orden'),
  combustibles: () => leerColeccion<Combustible>('combustibles', 'orden'),
  retos: () => leerColeccion<Omit<Reto, 'progreso' | 'completado'> & { activo: boolean }>('retos'),
  insignias: () => leerColeccion<Omit<Badge, 'ganado'> & { orden: number }>('insignias', 'orden'),

  async compensaciones(): Promise<Compensacion[]> {
    const todas = await leerColeccion<Compensacion>('compensaciones', 'orden')
    return todas.filter(c => c.activo !== false)
  },

  async canjes(): Promise<Canje[]> {
    const todos = await leerColeccion<Canje>('canjes', 'puntos')
    return todos.filter(c => c.activo !== false)
  },

  async config(): Promise<ConfigApp> {
    if (cache.has('config')) return cache.get('config') as ConfigApp
    const snap = await getDoc(doc(db, 'config', 'app'))
    if (!snap.exists()) throw new Error('Falta el documento config/app en Firestore')
    const cfg = snap.data() as ConfigApp
    cache.set('config', cfg)
    return cfg
  },

  /** Nivel que corresponde a un total de puntos, según la colección niveles */
  async nivelPara(puntos: number): Promise<Nivel> {
    const niveles = await CatalogoService.niveles()
    const ordenados = [...niveles].sort((a, b) => a.puntosMin - b.puntosMin)
    let actual = ordenados[0]
    for (const n of ordenados) if (puntos >= n.puntosMin) actual = n
    return actual
  },

  /** Nombre legible de un combustible a partir de su id (G90 -> "Gasohol 90") */
  async nombreCombustible(id: string): Promise<string> {
    const lista = await CatalogoService.combustibles()
    return lista.find(c => c.id === id)?.nombre ?? id
  },
}
