import { FirestoreService } from './firestore.service'
import type { Grifo } from '../types'

/**
 * Servicios de mapas 100 % gratuitos (sin API key ni facturación):
 * - Rutas: OSRM (Open Source Routing Machine) sobre datos de OpenStreetMap
 * - Búsqueda de lugares y autocompletado: Photon (Komoot), también sobre OpenStreetMap
 * - Grifos cercanos: catálogo local grifos-lima.json + fórmula de Haversine (sin red)
 */
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving'
const PHOTON_BASE = 'https://photon.komoot.io/api/'
// Rectángulo que contiene al Perú (oeste, sur, este, norte) para limitar las búsquedas
const BBOX_PERU = '-81.4,-18.4,-68.6,-0.03'

export interface LatLng {
  latitude: number
  longitude: number
}

export interface GrifoRuta extends Grifo {
  distanciaMetros: number
  duracionSegundos: number
  distanciaTexto: string
  duracionTexto: string
}

export interface Ruta {
  polyline: string
  distanciaTexto: string
  duracionTexto: string
  distanciaMetros: number
  duracionSegundos: number
}

/** Distancia en metros entre dos puntos (fórmula de Haversine) */
function haversineMetros(a: LatLng, b: LatLng): number {
  const R = 6371000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.latitude - a.latitude)
  const dLon = toRad(b.longitude - a.longitude)
  const sinDLat = Math.sin(dLat / 2)
  const sinDLon = Math.sin(dLon / 2)
  const c =
    sinDLat * sinDLat +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * sinDLon * sinDLon
  return R * 2 * Math.asin(Math.sqrt(c))
}

function formatDistancia(metros: number): string {
  if (metros < 1000) return `${Math.round(metros)} m`
  return `${(metros / 1000).toFixed(1)} km`
}

function formatDuracion(segundos: number): string {
  const min = Math.round(segundos / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m > 0 ? `${h} h ${m} min` : `${h} h`
}

/** Decodifica una polilínea (algoritmo de Google, mismo formato que usa OSRM) */
function decodificarPolilinea(str: string): LatLng[] {
  let idx = 0, lat = 0, lng = 0
  const puntos: LatLng[] = []
  while (idx < str.length) {
    let b, shift = 0, result = 0
    do { b = str.charCodeAt(idx++) - 63; result |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20)
    lat += result & 1 ? ~(result >> 1) : result >> 1
    shift = 0; result = 0
    do { b = str.charCodeAt(idx++) - 63; result |= (b & 0x1f) << shift; shift += 5 } while (b >= 0x20)
    lng += result & 1 ? ~(result >> 1) : result >> 1
    puntos.push({ latitude: lat / 1e5, longitude: lng / 1e5 })
  }
  return puntos
}

function grifosLocales(): Grifo[] {
  return require('../data/grifos-lima.json')
}

export const PlacesService = {
  /**
   * Busca grifos Repsol cerca de una ubicación.
   * Usa el JSON local (grifos-lima.json) con Haversine: no requiere red.
   */
  async buscarGrifosCercanos(ubicacion: LatLng, radioMetros = 15000): Promise<Grifo[]> {
    try {
      const todos = grifosLocales()
      const conDistancia = todos
        .map(g => ({ g, d: haversineMetros(ubicacion, g) }))
        .sort((a, b) => a.d - b.d)
      const cercanos = conDistancia.filter(x => x.d <= radioMetros)
      // Si no hay nada en el radio, se devuelven todos ordenados por distancia
      return (cercanos.length > 0 ? cercanos : conDistancia).map(x => ({ ...x.g, distancia: formatDistancia(x.d) }))
    } catch (err) {
      console.error('[PlacesService] Error leyendo JSON local:', err)
      return FirestoreService.getGrifos()
    }
  },

  /** Guarda o actualiza grifos en Firestore (upsert por id). */
  async persistirGrifos(grifos: Grifo[]): Promise<void> {
    try {
      const { setDoc, doc } = await import('@firebase/firestore')
      const { db } = await import('../lib/firebase')
      for (const grifo of grifos) {
        const { id, ...data } = grifo
        await setDoc(doc(db, 'grifos', id), data, { merge: true })
      }
    } catch (err) {
      console.warn('[PlacesService] Error persistiendo en Firestore:', err)
    }
  },

  /** Convierte un texto (ciudad, distrito, dirección) en coordenadas usando Photon. */
  async geocodificar(texto: string): Promise<LatLng | null> {
    if (!texto?.trim()) return null
    try {
      const params = new URLSearchParams({ q: texto.trim(), limit: '1', bbox: BBOX_PERU })
      const res = await fetch(`${PHOTON_BASE}?${params.toString()}`)
      const data = await res.json()
      const f = data.features?.[0]
      if (!f) return null
      const [lng, lat] = f.geometry.coordinates
      return { latitude: lat, longitude: lng }
    } catch (err) {
      console.warn('[PlacesService] geocodificar error:', err)
      return null
    }
  },

  /** Ruta en auto entre dos puntos con OSRM. Devuelve la polilínea codificada, distancia y duración. */
  async obtenerRuta(origen: LatLng, destino: LatLng, simplificada = false): Promise<Ruta | null> {
    try {
      const url =
        `${OSRM_BASE}/${origen.longitude},${origen.latitude};${destino.longitude},${destino.latitude}` +
        `?overview=${simplificada ? 'simplified' : 'full'}&geometries=polyline`
      const res = await fetch(url)
      const data = await res.json()
      if (data.code !== 'Ok' || !data.routes?.length) {
        console.warn('[PlacesService] OSRM:', data.code)
        return null
      }
      const r = data.routes[0]
      return {
        polyline: r.geometry,
        distanciaMetros: r.distance,
        duracionSegundos: r.duration,
        distanciaTexto: formatDistancia(r.distance),
        duracionTexto: formatDuracion(r.duration),
      }
    } catch (err) {
      console.warn('[PlacesService] obtenerRuta error:', err)
      return null
    }
  },

  /**
   * Busca grifos Repsol a lo largo de una ruta (origen → destino escrito por el usuario).
   * 1) Photon convierte el destino en coordenadas, 2) OSRM calcula la ruta,
   * 3) se toma un punto cada ~10 km y 4) se filtran los grifos locales a 15 km de esos puntos.
   */
  async buscarGrifosEnRuta(origen: LatLng, destino: string): Promise<GrifoRuta[]> {
    const locales = grifosLocales()
    const porDistanciaAlOrigen = (duracionTexto: string): GrifoRuta[] =>
      locales
        .map(g => {
          const d = haversineMetros(origen, g)
          return { ...g, distanciaMetros: Math.round(d), duracionSegundos: 0, distanciaTexto: formatDistancia(d), duracionTexto }
        })
        .sort((a, b) => a.distanciaMetros - b.distanciaMetros)

    const destinoCoords = await PlacesService.geocodificar(destino)
    if (!destinoCoords) return porDistanciaAlOrigen('Ver mapa')

    const ruta = await PlacesService.obtenerRuta(origen, destinoCoords, true)
    if (!ruta) return porDistanciaAlOrigen('Ver mapa')

    // Puntos de la ruta separados ~10 km, con su distancia acumulada desde el origen
    const puntos = decodificarPolilinea(ruta.polyline)
    const muestras: { p: LatLng; km: number }[] = [{ p: origen, km: 0 }]
    let acumulado = 0, desdeUltima = 0
    for (let i = 1; i < puntos.length; i++) {
      const tramo = haversineMetros(puntos[i - 1], puntos[i])
      acumulado += tramo
      desdeUltima += tramo
      if (desdeUltima >= 10000) {
        muestras.push({ p: puntos[i], km: acumulado / 1000 })
        desdeUltima = 0
      }
    }
    muestras.push({ p: destinoCoords, km: acumulado / 1000 })

    const RADIO_RUTA_M = 15000
    const encontrados = new Map<string, GrifoRuta>()
    for (const { p, km } of muestras) {
      for (const g of locales) {
        if (encontrados.has(g.id)) continue
        if (haversineMetros(p, g) <= RADIO_RUTA_M) {
          const kmRedondo = Math.round(km)
          encontrados.set(g.id, {
            ...g,
            distanciaMetros: kmRedondo * 1000,
            duracionSegundos: 0,
            distanciaTexto: kmRedondo > 0 ? `~${kmRedondo} km` : 'Al inicio',
            duracionTexto: ruta.duracionTexto,
          })
        }
      }
    }
    const resultado = Array.from(encontrados.values()).sort((a, b) => a.distanciaMetros - b.distanciaMetros)
    return resultado.length > 0 ? resultado : porDistanciaAlOrigen(ruta.duracionTexto)
  },

  /** Enlace para abrir la navegación en la app de mapas del celular */
  urlNavegacion(destino: LatLng, origen?: LatLng | null): string {
    const o = origen ? `&origin=${origen.latitude},${origen.longitude}` : ''
    return `https://www.google.com/maps/dir/?api=1${o}&destination=${destino.latitude},${destino.longitude}&travelmode=driving`
  },

  /** Hasta 5 sugerencias de lugares en el Perú mientras el usuario escribe (Photon). */
  async autocomplete(texto: string): Promise<string[]> {
    if (!texto || texto.trim().length < 2) return []
    try {
      const params = new URLSearchParams({ q: texto.trim(), limit: '8', bbox: BBOX_PERU })
      const res = await fetch(`${PHOTON_BASE}?${params.toString()}`)
      if (!res.ok) return []
      const data = await res.json()
      const sugerencias: string[] = []
      for (const f of data.features ?? []) {
        const p = f.properties ?? {}
        const partes = [p.name, p.city !== p.name ? p.city : null, p.state].filter(Boolean)
        const texto = partes.join(', ')
        if (texto && !sugerencias.includes(texto)) sugerencias.push(texto)
        if (sugerencias.length === 5) break
      }
      return sugerencias
    } catch (err) {
      console.warn('[PlacesService] autocomplete error:', err)
      return []
    }
  },
}
