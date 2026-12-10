import {
  onSnapshot,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  startAt,
  endAt,
  serverTimestamp,
  increment,
  Timestamp,
  runTransaction,
  where,
} from '@firebase/firestore'
import { geohashQueryBounds, distanceBetween } from 'geofire-common'
import { db } from '../lib/firebase'
import { CatalogoService } from './catalogo.service'
import type { User, Grifo, Reto, Badge, Canje, NivelFidelizacion, Promocion } from '../types'

/** users/{uid}/cargas/{cargaId} */
export interface CargaData {
  grifoNombre: string
  fecha: string
  litros: string
  monto: string
  combustible: string
  puntos: number
  grifoId?: string | null
  combustibleId?: string
  total?: number
  origen?: 'boleta' | 'operario'
  operarioId?: string
  boletaId?: string
  /** Hora en que se registró la carga (HH:mm) */
  hora?: string
}

/** users/{uid}/idas/{idaId} */
export interface IdaData {
  grifoId: string
  grifoNombre: string
  direccion: string
  destinoLat: number
  destinoLng: number
  origenLat?: number
  origenLng?: number
  distanciaTexto?: string
  duracionTexto?: string
  polyline?: string
}

export type Ida = IdaData & { id: string; createdAt?: Timestamp }

/** users/{uid}/canjes/{id} — premios canjeados */
export interface CanjeData {
  nombre: string
  puntos: number
  canjeId: string
}

/** users/{uid}/favoritos/{grifoId} */
export interface FavoritoData {
  grifoId: string
  nombre: string
  direccion: string
  latitude: number
  longitude: number
  distrito?: string
}

/** Normaliza una placa peruana: "abc123" o "ABC-123" -> "ABC-123". Devuelve null si no es válida. */
export function normalizarPlaca(placa: string): string | null {
  const limpia = (placa ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!/^[A-Z0-9]{6}$/.test(limpia)) return null
  return `${limpia.slice(0, 3)}-${limpia.slice(3)}`
}

function sinUndefined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as Partial<T>
}

function formatDistancia(metros: number): string {
  return metros < 1000 ? `${Math.round(metros)} m` : `${(metros / 1000).toFixed(1)} km`
}

/** Periodo mensual de los retos, por ejemplo "2026-12" */
function periodoActual(fecha = new Date()): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
}

// Caché de grifos: el catálogo cambia poco y se usa en mapa, viaje y escaneo
let grifosCache: Grifo[] | null = null

export const FirestoreService = {
  // ─────────────────────────── Usuarios ───────────────────────────
  async getUserProfile(uid: string): Promise<Partial<User> | null> {
    const snap = await getDoc(doc(db, 'users', uid))
    if (!snap.exists()) return null
    return snap.data() as Partial<User>
  },

  async updateUserProfile(uid: string, data: Partial<User>): Promise<void> {
    await updateDoc(doc(db, 'users', uid), { ...data, updatedAt: serverTimestamp() })
  },

  // ─────────────────────────── Favoritos ───────────────────────────
  async toggleFavorito(uid: string, grifoId: string, grifo: FavoritoData): Promise<boolean> {
    const favRef = doc(db, 'users', uid, 'favoritos', grifoId)
    const snap = await getDoc(favRef)
    if (snap.exists()) {
      await deleteDoc(favRef)
      return false
    }
    await setDoc(favRef, { ...grifo, savedAt: serverTimestamp() })
    return true
  },

  async getFavoritos(uid: string): Promise<FavoritoData[]> {
    const snap = await getDocs(collection(db, 'users', uid, 'favoritos'))
    return snap.docs.map(d => ({ ...d.data(), grifoId: d.id } as FavoritoData))
  },

  async isFavorito(uid: string, grifoId: string): Promise<boolean> {
    return (await getDoc(doc(db, 'users', uid, 'favoritos', grifoId))).exists()
  },

  // ─────────────────────────── Cargas y puntos ───────────────────────────
  async addCarga(uid: string, cargaData: CargaData): Promise<string> {
    const docRef = await addDoc(collection(db, 'users', uid, 'cargas'), {
      ...sinUndefined(cargaData),
      createdAt: serverTimestamp(),
    })
    await updateDoc(doc(db, 'users', uid), { puntos: increment(cargaData.puntos) })
    await this.recalcularNivel(uid)
    await this.sincronizarLogros(uid)
    return docRef.id
  },

  /**
   * Registra una carga a partir de un comprobante SUNAT de forma atómica:
   * 1) verifica que el comprobante no se haya usado, 2) lo marca como usado,
   * 3) crea la carga y 4) suma los puntos. Si algo falla, no se guarda nada.
   */
  async registrarCargaConBoleta(uid: string, boletaId: string, cargaData: CargaData): Promise<void> {
    const boletaRef = doc(db, 'boletas', boletaId)
    const cargaRef = doc(collection(db, 'users', uid, 'cargas'))
    const userRef = doc(db, 'users', uid)
    await runTransaction(db, async tx => {
      const existente = await tx.get(boletaRef)
      if (existente.exists()) throw new Error('BOLETA_YA_REGISTRADA')
      tx.set(boletaRef, { uid, cargaId: cargaRef.id, puntos: cargaData.puntos, total: cargaData.total ?? null, createdAt: serverTimestamp() })
      tx.set(cargaRef, { ...sinUndefined(cargaData), boletaId, origen: 'boleta', createdAt: serverTimestamp() })
      tx.update(userRef, { puntos: increment(cargaData.puntos) })
    })
    await this.recalcularNivel(uid)
    await this.sincronizarLogros(uid)
  },

  async getCargas(uid: string): Promise<(CargaData & { id: string; createdAt?: Timestamp })[]> {
    const q = query(collection(db, 'users', uid, 'cargas'), orderBy('createdAt', 'desc'))
    const snap = await getDocs(q)
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as CargaData & { id: string; createdAt?: Timestamp }))
  },

  /** Canje digital desde la app (compensaciones de huella de carbono) */
  async canjearPuntos(uid: string, canje: CanjeData): Promise<void> {
    const userRef = doc(db, 'users', uid)
    const canjeRef = doc(collection(db, 'users', uid, 'canjes'))
    await runTransaction(db, async tx => {
      const userSnap = await tx.get(userRef)
      if (!userSnap.exists()) throw new Error('Usuario no encontrado')
      if ((userSnap.data().puntos ?? 0) < canje.puntos) throw new Error('Puntos insuficientes')
      tx.update(userRef, { puntos: increment(-canje.puntos) })
      tx.set(canjeRef, { ...canje, estado: 'entregado', fecha: new Date().toLocaleDateString('es-PE'), createdAt: serverTimestamp() })
    })
    await this.recalcularNivel(uid)
    await this.sincronizarLogros(uid)
  },

  /**
   * Canje en caja: el operario busca al cliente por su placa, elige un premio que le alcanza
   * y lo entrega. Descuenta los puntos, guarda el canje en el historial del cliente y registra
   * la entrega del operario (entregasCanje), todo en una sola transacción.
   */
  async canjearEnGrifo(
    operario: { id: string; grifoId: string; grifoNombre: string },
    cliente: { uid: string; nombre: string; placa: string },
    premio: { id: string; nombre: string; puntos: number },
  ): Promise<void> {
    const userRef = doc(db, 'users', cliente.uid)
    const canjeRef = doc(collection(db, 'users', cliente.uid, 'canjes'))
    const entregaRef = doc(db, 'entregasCanje', canjeRef.id)
    await runTransaction(db, async tx => {
      const snap = await tx.get(userRef)
      if (!snap.exists()) throw new Error('CLIENTE_NO_EXISTE')
      if ((snap.data().puntos ?? 0) < premio.puntos) throw new Error('PUNTOS_INSUFICIENTES')
      tx.update(userRef, { puntos: increment(-premio.puntos) })
      const datos = {
        nombre: premio.nombre, puntos: premio.puntos, canjeId: premio.id,
        fecha: new Date().toLocaleDateString('es-PE'),
        estado: 'entregado', grifoId: operario.grifoId, grifoNombre: operario.grifoNombre, operarioId: operario.id,
        createdAt: serverTimestamp(),
      }
      tx.set(canjeRef, datos)
      tx.set(entregaRef, { ...datos, uid: cliente.uid, clienteNombre: cliente.nombre, placa: cliente.placa })
    })
    await this.recalcularNivel(cliente.uid)
  },

  /** Operario: canjes que entregó (para su resumen del día) */
  async entregasOperario(operarioId: string): Promise<{ id: string; nombre: string; puntos: number; clienteNombre: string; placa: string; createdAt?: Timestamp }[]> {
    const snap = await getDocs(query(collection(db, 'entregasCanje'), where('operarioId', '==', operarioId)))
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as never as { id: string; nombre: string; puntos: number; clienteNombre: string; placa: string; createdAt?: Timestamp }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
  },

  /** Operario: reporta en tiempo real qué combustibles faltan, la cola y un aviso */
  async reportarEstadoGrifo(grifoId: string, operarioId: string, estado: { sinStock: string[]; colaMinutos: number; aviso: string }): Promise<void> {
    await updateDoc(doc(db, 'grifos', grifoId), {
      estadoActual: { ...estado, actualizadoEn: serverTimestamp(), actualizadoPor: operarioId },
    })
    grifosCache = null
  },

  /** Operario: guarda las promociones vigentes de su grifo */
  async guardarPromociones(grifoId: string, promociones: Promocion[]): Promise<void> {
    await updateDoc(doc(db, 'grifos', grifoId), { promociones })
    grifosCache = null
  },

  /** Cliente: escucha en tiempo real los cambios de un grifo (estado, promociones, precios) */
  escucharGrifo(grifoId: string, alCambiar: (g: Grifo) => void): () => void {
    return onSnapshot(doc(db, 'grifos', grifoId), snap => {
      if (snap.exists()) alCambiar({ ...(snap.data() as Grifo), id: snap.id })
    })
  },

  async getCanjes(uid: string): Promise<(CanjeData & { id: string; fecha: string })[]> {
    const q = query(collection(db, 'users', uid, 'canjes'), orderBy('createdAt', 'desc'))
    const snap = await getDocs(q)
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as CanjeData & { id: string; fecha: string }))
  },

  /** Catálogo de premios (colección canjes) */
  async getCanjesDisponibles(): Promise<Canje[]> {
    return CatalogoService.canjes()
  },

  async getBalance(uid: string): Promise<{
    total: number
    nivel: string
    cargas: number
    retosCompletados: number
    esteMes: number
    puntosParaSiguienteNivel: number
    progresoNivel: number
  }> {
    const [snap, cargasSnap, retosSnap, niveles] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDocs(collection(db, 'users', uid, 'cargas')),
      getDocs(collection(db, 'users', uid, 'retos')),
      CatalogoService.niveles(),
    ])
    const userData = snap.exists() ? snap.data() : {}
    const puntos: number = userData.puntos ?? 0
    const retosCompletados = retosSnap.docs.reduce((s, d) => s + (d.data().vecesCompletado ?? 0), 0)

    // El progreso se mide dentro del rango del nivel actual (colección niveles)
    const ordenados = [...niveles].sort((a, b) => a.puntosMin - b.puntosMin)
    const actual = await CatalogoService.nivelPara(puntos)
    const siguiente = ordenados.find(n => n.puntosMin > actual.puntosMin)
    const tope = siguiente?.puntosMin ?? actual.puntosMin
    const progresoNivel = siguiente ? Math.max(0, Math.min((puntos - actual.puntosMin) / (tope - actual.puntosMin), 1)) : 1

    const ahora = new Date()
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).getTime()
    const esteMes = cargasSnap.docs.reduce((suma, d) => {
      const data = d.data()
      return (data.createdAt?.toMillis?.() ?? 0) >= inicioMes ? suma + (data.puntos ?? 0) : suma
    }, 0)

    return {
      total: puntos,
      nivel: actual.nombre,
      cargas: cargasSnap.size,
      retosCompletados,
      esteMes,
      puntosParaSiguienteNivel: tope,
      progresoNivel,
    }
  },

  async recalcularNivel(uid: string): Promise<void> {
    const snap = await getDoc(doc(db, 'users', uid))
    const total = snap.exists() ? (snap.data().puntos ?? 0) : 0
    await this.actualizarNivel(uid, total)
  },

  async actualizarNivel(uid: string, puntos: number): Promise<void> {
    const nivel = await CatalogoService.nivelPara(puntos)
    await updateDoc(doc(db, 'users', uid), { nivel: nivel.nombre as NivelFidelizacion })
  },

  // ─────────────────────────── Retos e insignias ───────────────────────────
  /**
   * Calcula el progreso real de cada reto del mes a partir de las cargas del usuario,
   * guarda el progreso en users/{uid}/retos/{retoId} y, al completar un reto, otorga
   * sus puntos una sola vez por periodo (transacción).
   */
  async sincronizarRetos(uid: string): Promise<Reto[]> {
    const [catalogo, cargasSnap] = await Promise.all([
      CatalogoService.retos(),
      getDocs(collection(db, 'users', uid, 'cargas')),
    ])
    const ahora = new Date()
    const periodo = periodoActual(ahora)
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).getTime()
    const finMes = new Date(ahora.getFullYear(), ahora.getMonth() + 1, 0)
    const vence = finMes.toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })

    const delMes = cargasSnap.docs.map(d => d.data()).filter(c => (c.createdAt?.toMillis?.() ?? 0) >= inicioMes)
    const diasMadrugada = new Set(
      delMes
        .map(c => c.createdAt.toDate() as Date)
        .filter(f => f.getHours() >= 6 && f.getHours() < 9)
        .map(f => f.toDateString()),
    )
    const metricas: Record<string, number> = {
      cargas_mes: delMes.length,
      cargas_madrugada: diasMadrugada.size,
      grifos_distintos: new Set(delMes.map(c => c.grifoId || c.grifoNombre)).size,
      gasto_mes: Math.floor(delMes.reduce((s, c) => s + (c.total ?? 0), 0)),
    }

    const resultado: Reto[] = []
    for (const reto of catalogo.filter(r => r.activo !== false)) {
      const progreso = Math.min(metricas[reto.tipo ?? ''] ?? 0, reto.meta)
      const completado = progreso >= reto.meta
      const progRef = doc(db, 'users', uid, 'retos', reto.id)
      await runTransaction(db, async tx => {
        const prev = await tx.get(progRef)
        const d = prev.exists() ? prev.data() : {}
        const yaPremiado = d.periodo === periodo && d.premiadoEnPeriodo === true
        const premiar = completado && !yaPremiado
        tx.set(progRef, {
          retoId: reto.id,
          periodo,
          progreso,
          meta: reto.meta,
          completado,
          premiadoEnPeriodo: yaPremiado || premiar,
          vecesCompletado: (d.vecesCompletado ?? 0) + (premiar ? 1 : 0),
          actualizadoEn: serverTimestamp(),
          ...(premiar ? { completadoEn: serverTimestamp() } : {}),
        }, { merge: true })
        if (premiar) tx.update(doc(db, 'users', uid), { puntos: increment(reto.puntos) })
      })
      resultado.push({ ...reto, progreso, completado, fechaVencimiento: vence } as Reto)
    }
    return resultado
  },

  /** Evalúa cada insignia del catálogo con los datos reales y guarda las obtenidas */
  async sincronizarInsignias(uid: string): Promise<Badge[]> {
    const [catalogo, userSnap, cargasSnap, canjesSnap, retosSnap, obtenidasSnap] = await Promise.all([
      CatalogoService.insignias(),
      getDoc(doc(db, 'users', uid)),
      getDocs(collection(db, 'users', uid, 'cargas')),
      getDocs(collection(db, 'users', uid, 'canjes')),
      getDocs(collection(db, 'users', uid, 'retos')),
      getDocs(collection(db, 'users', uid, 'insignias')),
    ])
    const user = userSnap.exists() ? userSnap.data() : {}
    const cargas = cargasSnap.docs.map(d => d.data())
    const creado = user.createdAt?.toMillis?.() ?? Date.now()
    const metricas: Record<string, number> = {
      cargas_total: cargas.length,
      grifos_distintos: new Set(cargas.map(c => c.grifoId || c.grifoNombre)).size,
      cargas_madrugada: cargas.filter(c => { const h = c.createdAt?.toDate?.().getHours?.(); return h >= 6 && h < 9 }).length,
      puntos_total: user.puntos ?? 0,
      retos_completados: retosSnap.docs.reduce((s, d) => s + (d.data().vecesCompletado ?? 0), 0),
      canjes_total: canjesSnap.size,
      dias_antiguedad: Math.floor((Date.now() - creado) / 86400000),
    }
    const obtenidas = new Set(obtenidasSnap.docs.map(d => d.id))
    const resultado: Badge[] = []
    for (const ins of catalogo) {
      const ganado = obtenidas.has(ins.id) || (metricas[ins.criterio ?? ''] ?? 0) >= (ins.valor ?? Infinity)
      if (ganado && !obtenidas.has(ins.id)) {
        await setDoc(doc(db, 'users', uid, 'insignias', ins.id), { insigniaId: ins.id, obtenidaEn: serverTimestamp() })
      }
      resultado.push({ ...ins, ganado } as Badge)
    }
    return resultado
  },

  /** Se llama después de cada carga o canje para mantener retos e insignias al día */
  async sincronizarLogros(uid: string): Promise<void> {
    try {
      await this.sincronizarRetos(uid)
      await this.recalcularNivel(uid)
      await this.sincronizarInsignias(uid)
    } catch (err) {
      console.warn('[Logros] No se pudo sincronizar:', err)
    }
  },

  // ─────────────────────────── Grifos ───────────────────────────
  async getGrifos(): Promise<Grifo[]> {
    if (grifosCache) return grifosCache
    const snap = await getDocs(collection(db, 'grifos'))
    grifosCache = snap.docs.map(d => ({ ...d.data(), id: d.id } as Grifo))
    return grifosCache
  },

  async getGrifo(grifoId: string): Promise<Grifo | null> {
    const snap = await getDoc(doc(db, 'grifos', grifoId))
    return snap.exists() ? ({ ...snap.data(), id: snap.id } as Grifo) : null
  },

  /**
   * Grifos dentro de un radio usando geohash: se consultan solo los rangos de geohash
   * que cubren el círculo y luego se filtra por la distancia exacta.
   */
  async getGrifosCercanos(centro: { latitude: number; longitude: number }, radioMetros: number): Promise<Grifo[]> {
    const c: [number, number] = [centro.latitude, centro.longitude]
    const limites = geohashQueryBounds(c, radioMetros)
    const snaps = await Promise.all(
      limites.map(([ini, fin]) =>
        getDocs(query(collection(db, 'grifos'), orderBy('geohash'), startAt(ini), endAt(fin)))),
    )
    const vistos = new Map<string, Grifo>()
    for (const snap of snaps) {
      for (const d of snap.docs) {
        const g = { ...d.data(), id: d.id } as Grifo
        const metros = distanceBetween([g.latitude, g.longitude], c) * 1000
        if (metros <= radioMetros) vistos.set(g.id, { ...g, distanciaMetros: metros, distancia: formatDistancia(metros) })
      }
    }
    return [...vistos.values()].sort((a, b) => (a.distanciaMetros ?? 0) - (b.distanciaMetros ?? 0))
  },

  /** El operario actualiza los precios de su grifo */
  async actualizarPreciosGrifo(
    grifoId: string, precios: Record<string, number>, operarioId: string,
    extra?: { combustibles: string[]; horario: string; abierto24h: boolean },
  ): Promise<void> {
    await updateDoc(doc(db, 'grifos', grifoId), {
      ...(extra ?? {}),
      precios,
      preciosActualizadosEn: serverTimestamp(),
      preciosActualizadosPor: operarioId,
    })
    grifosCache = null
  },

  /** Asigna al operario el grifo donde trabaja */
  async asignarGrifoOperario(uid: string, grifoId: string, grifoNombre?: string): Promise<void> {
    await updateDoc(doc(db, 'users', uid), { grifoId, grifoNombre: grifoNombre ?? null, updatedAt: serverTimestamp() })
  },

  /** Un voto por usuario y grifo (documento grifos/{id}/votos/{uid}); recalcula los promedios */
  async votarGrifo(uid: string, grifoId: string, voto: { limpieza: number; atencion: number; velocidad: number }): Promise<void> {
    await setDoc(doc(db, 'grifos', grifoId, 'votos', uid), { ...voto, uid, timestamp: serverTimestamp() })
    const votosSnap = await getDocs(collection(db, 'grifos', grifoId, 'votos'))
    const todos = votosSnap.docs.map(d => d.data())
    const prom = (campo: 'limpieza' | 'atencion' | 'velocidad') =>
      parseFloat((todos.reduce((s, v) => s + (v[campo] || 0), 0) / todos.length).toFixed(2))
    await updateDoc(doc(db, 'grifos', grifoId), {
      limpieza: prom('limpieza'),
      atencion: prom('atencion'),
      velocidad: prom('velocidad'),
      votos: todos.length,
    })
    grifosCache = null
  },

  // ─────────────────────────── Placas y operario ───────────────────────────
  async getClienteByPlaca(placa: string): Promise<{ uid: string; nombre: string; grupoId?: string } | null> {
    const snap = await getDoc(doc(db, 'placas', normalizarPlaca(placa) ?? placa.toUpperCase()))
    if (!snap.exists()) return null
    return snap.data() as { uid: string; nombre: string; grupoId?: string }
  },

  async registrarPlaca(placa: string, uid: string, nombre: string): Promise<void> {
    const placaRef = doc(db, 'placas', normalizarPlaca(placa) ?? placa.toUpperCase())
    await setDoc(placaRef, { uid, nombre, createdAt: serverTimestamp() }, { merge: true })
  },

  /** El operario acredita una carga al cliente; los puntos se calculan con config.puntosPorSol */
  /**
   * El operario acredita en caja la carga de un cliente (identificado por su placa).
   * Registra el comprobante en boletas/{id} dentro de la misma transacción, así el cliente
   * no puede volver a reclamar puntos escaneando esa misma boleta.
   */
  async acreditarPuntosCliente(uid: string, boletaId: string, cargaData: CargaData): Promise<void> {
    const boletaRef = doc(db, 'boletas', boletaId)
    const cargaRef = doc(collection(db, 'users', uid, 'cargas'))
    await runTransaction(db, async tx => {
      const existente = await tx.get(boletaRef)
      if (existente.exists()) throw new Error('BOLETA_YA_REGISTRADA')
      tx.set(boletaRef, {
        uid, cargaId: cargaRef.id, puntos: cargaData.puntos, total: cargaData.total ?? null,
        operarioId: cargaData.operarioId ?? null, createdAt: serverTimestamp(),
      })
      tx.set(cargaRef, { ...sinUndefined(cargaData), boletaId, origen: 'operario', createdAt: serverTimestamp() })
      tx.update(doc(db, 'users', uid), { puntos: increment(cargaData.puntos) })
    })
    // Los retos e insignias los recalcula la app del cliente al abrir Retos
    await this.recalcularNivel(uid)
  },

  async guardarIncidencia(data: {
    categoria: string
    descripcion: string
    fotoUri?: string
    grifoId: string
    operarioId: string
  }): Promise<string> {
    const ref = await addDoc(collection(db, 'incidencias'), { ...sinUndefined(data), timestamp: serverTimestamp() })
    return ref.id
  },

  async getIncidenciasByOperario(operarioId: string): Promise<{ id: string; categoria: string; descripcion: string; timestamp: Timestamp }[]> {
    // Solo las del operario; se ordenan en el dispositivo para no requerir un índice compuesto
    const snap = await getDocs(query(collection(db, 'incidencias'), where('operarioId', '==', operarioId)))
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as { id: string; categoria: string; descripcion: string; timestamp: Timestamp }))
      .sort((a, b) => (b.timestamp?.toMillis?.() ?? 0) - (a.timestamp?.toMillis?.() ?? 0))
  },

  async eliminarIncidencia(incidenciaId: string): Promise<void> {
    await deleteDoc(doc(db, 'incidencias', incidenciaId))
  },

  async registrarTurno(data: {
    operarioId: string
    grifoId: string
    tipo: 'entrada' | 'salida'
    lat?: number
    lng?: number
  }): Promise<string> {
    const ref = await addDoc(collection(db, 'turnos'), { ...sinUndefined(data), timestamp: serverTimestamp() })
    return ref.id
  },

  /** Historial de entradas y salidas del operario (más reciente primero) */
  async getTurnos(operarioId: string): Promise<{ id: string; tipo: 'entrada' | 'salida'; grifoId?: string; timestamp: Timestamp }[]> {
    const snap = await getDocs(query(collection(db, 'turnos'), where('operarioId', '==', operarioId)))
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as { id: string; tipo: 'entrada' | 'salida'; grifoId?: string; timestamp: Timestamp }))
      .sort((a, b) => (b.timestamp?.toMillis?.() ?? 0) - (a.timestamp?.toMillis?.() ?? 0))
  },

  async getUltimoTurno(operarioId: string): Promise<{ id: string; tipo: 'entrada' | 'salida'; grifoId?: string; timestamp: Timestamp } | null> {
    const snap = await getDocs(query(collection(db, 'turnos'), where('operarioId', '==', operarioId)))
    if (snap.empty) return null
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as { id: string; tipo: 'entrada' | 'salida'; grifoId?: string; timestamp: Timestamp }))
      .sort((a, b) => (b.timestamp?.toMillis?.() ?? 0) - (a.timestamp?.toMillis?.() ?? 0))[0]
  },

  // ─────────────────────────── Grupos ───────────────────────────
  async crearGrupo(data: {
    nombre: string
    tipo: 'familiar' | 'empresa' | 'empresarial'
    titularUid: string
    titularNombre: string
  }): Promise<string> {
    const ref = await addDoc(collection(db, 'grupos'), { ...data, placas: [], puntosPool: 0, createdAt: serverTimestamp() })
    await updateDoc(doc(db, 'users', data.titularUid), { grupoId: ref.id })
    return ref.id
  },

  async getGrupo(grupoId: string): Promise<{
    id: string
    nombre: string
    tipo: string
    titularUid: string
    placas: { placa: string; alias: string }[]
    puntosPool: number
  } | null> {
    const snap = await getDoc(doc(db, 'grupos', grupoId))
    if (!snap.exists()) return null
    return { id: snap.id, ...snap.data() } as {
      id: string; nombre: string; tipo: string; titularUid: string;
      placas: { placa: string; alias: string }[]; puntosPool: number
    }
  },

  async agregarPlacaGrupo(grupoId: string, placa: string, alias: string, uid: string, nombre: string): Promise<void> {
    const grupoRef = doc(db, 'grupos', grupoId)
    const snap = await getDoc(grupoRef)
    if (!snap.exists()) throw new Error('Grupo no encontrado')
    const placas: { placa: string; alias: string }[] = snap.data().placas ?? []
    placas.push({ placa: normalizarPlaca(placa) ?? placa.toUpperCase(), alias })
    await updateDoc(grupoRef, { placas })
    await this.registrarPlaca(placa, uid, nombre)
    await updateDoc(doc(db, 'placas', normalizarPlaca(placa) ?? placa.toUpperCase()), { grupoId, alias })
  },

  async eliminarPlacaGrupo(grupoId: string, placa: string): Promise<void> {
    const grupoRef = doc(db, 'grupos', grupoId)
    const snap = await getDoc(grupoRef)
    if (!snap.exists()) throw new Error('Grupo no encontrado')
    const placas: { placa: string; alias: string }[] = snap.data().placas ?? []
    await updateDoc(grupoRef, { placas: placas.filter(p => p.placa !== placa) })
    await deleteDoc(doc(db, 'placas', normalizarPlaca(placa) ?? placa))
  },

  async getGrupoByUser(uid: string): Promise<string | null> {
    const userSnap = await getDoc(doc(db, 'users', uid))
    if (!userSnap.exists()) return null
    return userSnap.data().grupoId ?? null
  },

  // ─────────────────────────── Historial de idas ───────────────────────────
  async registrarIda(uid: string, data: IdaData): Promise<string> {
    const ref = await addDoc(collection(db, 'users', uid, 'idas'), { ...sinUndefined(data), createdAt: serverTimestamp() })
    return ref.id
  },

  async getIdas(uid: string): Promise<Ida[]> {
    const snap = await getDocs(query(collection(db, 'users', uid, 'idas'), orderBy('createdAt', 'desc')))
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Ida))
  },
}
