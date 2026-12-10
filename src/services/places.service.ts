import { FirestoreService } from './firestore.service'
import { CatalogoService } from './catalogo.service'
import type { Grifo } from '../types'

/**
 * Servicios de mapas 100 % gratuitos (sin API key ni facturación):
 * - Rutas: OSRM (Open Source Routing Machine) sobre datos de OpenStreetMap
 * - Búsqueda de lugares y autocompletado: Photon (Komoot), también sobre OpenStreetMap
 * - Grifos: colección grifos de Firestore (estaciones reales de OpenStreetMap) con geohash
 */
const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving'
const PHOTON_BASE = 'https://photon.komoot.io/api/'
const NOMINATIM_BASE = 'https://nominatim.openstreetmap.org/search'
// Los servicios de OpenStreetMap piden identificar la app que hace la consulta
const CABECERAS = { 'User-Agent': 'RepsolGo/1.0 (proyecto universitario UTP)', Accept: 'application/json' }

/** fetch que se cancela si el servicio tarda más de 8 segundos */
async function fetchConLimite(url: string, opciones: RequestInit = {}, ms = 8000): Promise<Response> {
  const control = new AbortController()
  const t = setTimeout(() => control.abort(), ms)
  try {
    return await fetch(url, { ...opciones, signal: control.signal })
  } finally {
    clearTimeout(t)
  }
}

/** fetch que devuelve JSON o null si el servicio respondió HTML/errores */
async function pedirJson(url: string): Promise<any | null> {
  try {
    const res = await fetchConLimite(url, { headers: CABECERAS })
    const tipo = res.headers.get('content-type') ?? ''
    if (!res.ok || !tipo.includes('json')) return null
    return await res.json()
  } catch {
    return null
  }
}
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

export interface PlanViaje {
  destino: LatLng
  ruta: Ruta | null
  grifos: GrifoRuta[]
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


export const PlacesService = {
  /**
   * Grifos Repsol cerca de una ubicación, consultando Firestore por geohash.
   * Si no hay ninguno en el radio, devuelve los 15 más cercanos de todo el catálogo.
   */
  async buscarGrifosCercanos(ubicacion: LatLng, radioMetros?: number): Promise<Grifo[]> {
    const radio = radioMetros ?? (await CatalogoService.config()).radioCercaniaMetros
    const cercanos = await FirestoreService.getGrifosCercanos(ubicacion, radio)
    if (cercanos.length > 0) return cercanos
    const todos = await FirestoreService.getGrifos()
    return todos
      .map(g => {
        const d = haversineMetros(ubicacion, g)
        return { ...g, distanciaMetros: d, distancia: formatDistancia(d) }
      })
      .sort((a, b) => a.distanciaMetros - b.distanciaMetros)
      .slice(0, 15)
  },

  /** Convierte un texto (ciudad, distrito, dirección) en coordenadas usando Photon. */
  async geocodificar(texto: string): Promise<LatLng | null> {
    if (!texto?.trim()) return null
    const q = texto.trim()
    // 1) Photon
    const photon = await pedirJson(`${PHOTON_BASE}?${new URLSearchParams({ q, limit: '1', bbox: BBOX_PERU }).toString()}`)
    const f = photon?.features?.[0]
    if (f) {
      const [lng, lat] = f.geometry.coordinates
      return { latitude: lat, longitude: lng }
    }
    // 2) Respaldo: Nominatim (mismos datos de OpenStreetMap)
    const nom = await pedirJson(`${NOMINATIM_BASE}?${new URLSearchParams({ q, format: 'json', limit: '1', countrycodes: 'pe' }).toString()}`)
    if (Array.isArray(nom) && nom[0]) return { latitude: parseFloat(nom[0].lat), longitude: parseFloat(nom[0].lon) }
    return null
  },

  /** Ruta en auto entre dos puntos con OSRM. Devuelve la polilínea codificada, distancia y duración. */
  async obtenerRuta(origen: LatLng, destino: LatLng, simplificada = false): Promise<Ruta | null> {
    try {
      const url =
        `${OSRM_BASE}/${origen.longitude},${origen.latitude};${destino.longitude},${destino.latitude}` +
        `?overview=${simplificada ? 'simplified' : 'full'}&geometries=polyline`
      const res = await fetchConLimite(url)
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
   * 3) se toma un punto cada ~10 km y 4) se filtran los grifos del catálogo cercanos a esos puntos.
   */
  /**
   * Planifica un viaje: ubica el destino (Photon/Nominatim), traza la ruta (OSRM) y busca los
   * grifos Repsol de Firestore a menos de config.radioRutaMetros de la ruta.
   * Devuelve null si no se encontró el destino.
   */
  async planearViaje(origen: LatLng, destino: string): Promise<PlanViaje | null> {
    const destinoCoords = await PlacesService.geocodificar(destino)
    if (!destinoCoords) return null
    const [locales, cfg, ruta] = await Promise.all([
      FirestoreService.getGrifos(),
      CatalogoService.config(),
      PlacesService.obtenerRuta(origen, destinoCoords),
    ])
    const radio = Math.min(cfg.radioRutaMetros, 1500) // solo grifos al paso de la ruta (máx. 1,5 km)
    const puntos = ruta ? decodificarPolilinea(ruta.polyline) : [origen, destinoCoords]

    // Muestras de la ruta cada ~1 km con su distancia acumulada desde el origen
    const muestras: { p: LatLng; km: number }[] = [{ p: puntos[0], km: 0 }]
    let acumulado = 0, desdeUltima = 0
    for (let i = 1; i < puntos.length; i++) {
      const tramo = haversineMetros(puntos[i - 1], puntos[i])
      acumulado += tramo
      desdeUltima += tramo
      if (desdeUltima >= 1000 || i === puntos.length - 1) {
        muestras.push({ p: puntos[i], km: acumulado / 1000 })
        desdeUltima = 0
      }
    }

    const encontrados = new Map<string, GrifoRuta>()
    for (const g of locales) {
      let mejor: { d: number; km: number } | null = null
      for (const { p, km } of muestras) {
        const d = haversineMetros(p, g)
        if (d <= radio && (!mejor || d < mejor.d)) mejor = { d, km }
      }
      if (mejor) {
        const km = Math.round(mejor.km * 10) / 10
        encontrados.set(g.id, {
          ...g,
          distanciaMetros: Math.round(mejor.km * 1000),
          duracionSegundos: 0,
          distanciaTexto: km > 0 ? `km ${km}` : 'Al inicio',
          duracionTexto: `a ${formatDistancia(mejor.d)} de la ruta`,
        })
      }
    }
    const grifos = Array.from(encontrados.values()).sort((a, b) => a.distanciaMetros - b.distanciaMetros)
    return { destino: destinoCoords, ruta, grifos }
  },

  /** Enlace para abrir la navegación en la app de mapas del celular */
  urlNavegacion(destino: LatLng, origen?: LatLng | null): string {
    const o = origen ? `&origin=${origen.latitude},${origen.longitude}` : ''
    return `https://www.google.com/maps/dir/?api=1${o}&destination=${destino.latitude},${destino.longitude}&travelmode=driving`
  },

  /** Hasta 5 sugerencias de lugares en el Perú mientras el usuario escribe (Photon). */
  async autocomplete(texto: string): Promise<string[]> {
    if (!texto || texto.trim().length < 2) return []
    const data = await pedirJson(`${PHOTON_BASE}?${new URLSearchParams({ q: texto.trim(), limit: '8', bbox: BBOX_PERU }).toString()}`)
    const sugerencias: string[] = []
    for (const f of data?.features ?? []) {
      const p = f.properties ?? {}
      const partes = [p.name, p.street, p.district ?? p.city, p.city !== p.name ? p.city : null]
        .filter((x: unknown, i: number, arr: unknown[]) => x && arr.indexOf(x) === i)
      const t = partes.join(', ')
      if (t && !sugerencias.includes(t)) sugerencias.push(t)
      if (sugerencias.length === 5) break
    }
    return sugerencias
  },
}
