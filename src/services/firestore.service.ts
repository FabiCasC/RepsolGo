import {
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
  serverTimestamp,
  increment,
  Timestamp,
  runTransaction,
  where,
} from '@firebase/firestore'
import { db } from '../lib/firebase'
import type { User, Grifo, Reto } from '../types'

export interface CargaData {
  grifoNombre: string
  fecha: string
  litros: string
  monto: string
  combustible: string
  puntos: number
}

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

export interface CanjeData {
  nombre: string
  puntos: number
  canjeId: string
}

export interface FavoritoData {
  grifoId: string
  nombre: string
  direccion: string
  latitude: number
  longitude: number
}

const RETOS_DEFAULT: Omit<Reto, 'id'>[] = [
  {
    titulo: 'Cargador Constante',
    descripcion: 'Realiza 5 cargas este mes en cualquier grifo Repsol',
    progreso: 0,
    meta: 5,
    puntos: 300,
    xp: 100,
    fechaVencimiento: '31 oct',
    completado: false,
    icono: 'bolt',
    color: '#FF8200',
  },
  {
    titulo: 'Madrugador',
    descripcion: 'Carga entre 6 AM y 9 AM durante 3 días',
    progreso: 0,
    meta: 3,
    puntos: 200,
    xp: 75,
    fechaVencimiento: '20 oct',
    completado: false,
    icono: 'sunrise',
    color: '#F59E0B',
  },
  {
    titulo: 'Explorador',
    descripcion: 'Visita 5 grifos Repsol distintos',
    progreso: 0,
    meta: 5,
    puntos: 250,
    xp: 80,
    fechaVencimiento: '31 oct',
    completado: false,
    icono: 'map',
    color: '#3B82F6',
  },
]

const CANJES_DEFAULT = [
  {
    id: 'canje_1',
    nombre: 'Descuento en combustible',
    descripcion: 'S/5 de descuento en tu próxima carga',
    puntos: 500,
    icono: 'fuel',
    categoria: 'combustible' as const,
  },
  {
    id: 'canje_2',
    nombre: 'Tienda Repsol',
    descripcion: 'Vale de S/20 en tienda',
    puntos: 1000,
    icono: 'store',
    categoria: 'tienda' as const,
  },
  {
    id: 'canje_3',
    nombre: 'Car wash gratis',
    descripcion: 'Lavado básico sin costo',
    puntos: 800,
    icono: 'car',
    categoria: 'descuento' as const,
  },
  {
    id: 'canje_4',
    nombre: 'Gift card S/50',
    descripcion: 'Voucher canjeable en Ripley',
    puntos: 2500,
    icono: 'gift',
    categoria: 'voucher' as const,
  },
]


/** Normaliza una placa peruana: "abc123" o "ABC-123" -> "ABC-123". Devuelve null si no es válida. */
export function normalizarPlaca(placa: string): string | null {
  const limpia = (placa ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (!/^[A-Z0-9]{6}$/.test(limpia)) return null
  return `${limpia.slice(0, 3)}-${limpia.slice(3)}`
}

export const FirestoreService = {
  async getUserProfile(uid: string): Promise<Partial<User> | null> {
    const docRef = doc(db, 'users', uid)
    const snap = await getDoc(docRef)
    if (!snap.exists()) return null
    return snap.data() as Partial<User>
  },

  async updateUserProfile(uid: string, data: Partial<User>): Promise<void> {
    const docRef = doc(db, 'users', uid)
    await updateDoc(docRef, { ...data })
  },

  async toggleFavorito(uid: string, grifoId: string, grifo: FavoritoData): Promise<boolean> {
    const favRef = doc(db, 'users', uid, 'favoritos', grifoId)
    const snap = await getDoc(favRef)
    if (snap.exists()) {
      await deleteDoc(favRef)
      return false
    } else {
      await setDoc(favRef, {
        ...grifo,
        savedAt: serverTimestamp(),
      })
      return true
    }
  },

  async getFavoritos(uid: string): Promise<FavoritoData[]> {
    const colRef = collection(db, 'users', uid, 'favoritos')
    const snap = await getDocs(colRef)
    return snap.docs.map(d => ({ ...d.data(), grifoId: d.id } as FavoritoData))
  },

  async isFavorito(uid: string, grifoId: string): Promise<boolean> {
    const favRef = doc(db, 'users', uid, 'favoritos', grifoId)
    const snap = await getDoc(favRef)
    return snap.exists()
  },

  async addCarga(uid: string, cargaData: CargaData): Promise<string> {
    const cargasRef = collection(db, 'users', uid, 'cargas')
    const docRef = await addDoc(cargasRef, {
      ...cargaData,
      createdAt: serverTimestamp(),
    })
    // Update user points
    const userRef = doc(db, 'users', uid)
    await updateDoc(userRef, {
      puntos: increment(cargaData.puntos),
    })
    // Recalcular el nivel con el total actualizado de puntos
    await this.recalcularNivel(uid)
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
      tx.set(boletaRef, { uid, cargaId: cargaRef.id, puntos: cargaData.puntos, createdAt: serverTimestamp() })
      tx.set(cargaRef, { ...cargaData, boletaId, createdAt: serverTimestamp() })
      tx.update(userRef, { puntos: increment(cargaData.puntos) })
    })
    await this.recalcularNivel(uid)
  },

  async getCargas(uid: string): Promise<(CargaData & { id: string })[]> {
    const cargasRef = collection(db, 'users', uid, 'cargas')
    const q = query(cargasRef, orderBy('createdAt', 'desc'))
    const snap = await getDocs(q)
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as CargaData & { id: string }))
  },

  async canjearPuntos(uid: string, canje: CanjeData): Promise<void> {
    const userRef = doc(db, 'users', uid)
    const userSnap = await getDoc(userRef)
    if (!userSnap.exists()) throw new Error('Usuario no encontrado')
    const userData = userSnap.data()
    if ((userData.puntos ?? 0) < canje.puntos) throw new Error('Puntos insuficientes')

    await updateDoc(userRef, {
      puntos: increment(-canje.puntos),
    })
    await this.recalcularNivel(uid)
    const canjesRef = collection(db, 'users', uid, 'canjes')
    await addDoc(canjesRef, {
      ...canje,
      fecha: new Date().toLocaleDateString('es-PE'),
      createdAt: serverTimestamp(),
    })
  },

  async getCanjes(uid: string): Promise<(CanjeData & { id: string; fecha: string })[]> {
    const canjesRef = collection(db, 'users', uid, 'canjes')
    const q = query(canjesRef, orderBy('createdAt', 'desc'))
    const snap = await getDocs(q)
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as CanjeData & { id: string; fecha: string })
    )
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
    const userRef = doc(db, 'users', uid)
    const snap = await getDoc(userRef)
    const userData = snap.exists() ? snap.data() : {}

    const cargasSnap = await getDocs(collection(db, 'users', uid, 'cargas'))
    const retosSnap = await getDocs(collection(db, 'users', uid, 'retos'))
    const retosCompletados = retosSnap.docs.filter(d => d.data().completado === true).length

    const puntos = userData.puntos ?? 0
    const nivel = userData.nivel ?? 'Bronce'

    // Rango de cada nivel: el progreso se mide desde el inicio del nivel actual
    const nivelConfig: Record<string, { min: number; next: number }> = {
      Bronce: { min: 0, next: 1000 },
      Plata: { min: 1000, next: 3000 },
      Oro: { min: 3000, next: 5000 },
      Platino: { min: 5000, next: 10000 },
      Diamante: { min: 10000, next: 20000 },
    }
    const rango = nivelConfig[nivel] ?? nivelConfig.Bronce
    const nextLevel = rango.next
    const progresoNivel = Math.max(0, Math.min((puntos - rango.min) / (rango.next - rango.min), 1))

    // Puntos ganados en el mes calendario actual (según createdAt de cada carga)
    const ahora = new Date()
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).getTime()
    const esteMes = cargasSnap.docs.reduce((suma, d) => {
      const data = d.data()
      const fecha = data.createdAt?.toMillis?.() ?? 0
      return fecha >= inicioMes ? suma + (data.puntos ?? 0) : suma
    }, 0)

    return {
      total: puntos,
      nivel,
      cargas: cargasSnap.size,
      retosCompletados,
      esteMes,
      puntosParaSiguienteNivel: nextLevel,
      progresoNivel,
    }
  },

  async updateRetoProgreso(uid: string, retoId: string, progreso: number): Promise<void> {
    const retoRef = doc(db, 'users', uid, 'retos', retoId)
    const snap = await getDoc(retoRef)
    if (!snap.exists()) return
    const retoData = snap.data()
    const completado = progreso >= (retoData.meta ?? 1)
    await updateDoc(retoRef, { progreso, completado })
  },

  async seedRetosIniciales(uid: string): Promise<void> {
    const retosRef = collection(db, 'users', uid, 'retos')
    const snap = await getDocs(retosRef)
    if (snap.size > 0) return
    for (const reto of RETOS_DEFAULT) {
      await addDoc(retosRef, { ...reto })
    }
  },

  async getRetos(uid: string): Promise<(Reto & { firestoreId: string })[]> {
    const retosRef = collection(db, 'users', uid, 'retos')
    const snap = await getDocs(retosRef)
    return snap.docs.map(d => ({ firestoreId: d.id, id: d.id, ...d.data() } as Reto & { firestoreId: string }))
  },

  async seedCanjesDisponibles(): Promise<void> {
    for (const canje of CANJES_DEFAULT) {
      const canjeRef = doc(db, 'canjes', canje.id)
      const snap = await getDoc(canjeRef)
      if (!snap.exists()) {
        await setDoc(canjeRef, canje)
      }
    }
  },

  async getCanjesDisponibles(): Promise<typeof CANJES_DEFAULT> {
    const snap = await getDocs(collection(db, 'canjes'))
    if (snap.empty) {
      await this.seedCanjesDisponibles()
      return CANJES_DEFAULT
    }
    // El id del documento es la clave única de cada canje (no todos los documentos tienen un campo id)
    return snap.docs.map(d => ({ ...d.data(), id: d.id }) as (typeof CANJES_DEFAULT)[0])
  },

  async recalcularNivel(uid: string): Promise<void> {
    const snap = await getDoc(doc(db, 'users', uid))
    const total = snap.exists() ? (snap.data().puntos ?? 0) : 0
    await this.actualizarNivel(uid, total)
  },

  async actualizarNivel(uid: string, puntos: number): Promise<void> {
    let nivel = 'Bronce'
    if (puntos >= 10000) nivel = 'Diamante'
    else if (puntos >= 5000) nivel = 'Platino'
    else if (puntos >= 3000) nivel = 'Oro'
    else if (puntos >= 1000) nivel = 'Plata'
    const userRef = doc(db, 'users', uid)
    await updateDoc(userRef, { nivel })
  },

  async getGrifos(): Promise<Grifo[]> {
    const snap = await getDocs(collection(db, 'grifos'))
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Grifo))
  },

  async seedGrifosDemo(): Promise<void> {
    const snap = await getDocs(collection(db, 'grifos'))
    if (snap.size > 0) return
    const grifosDemo: Omit<Grifo, 'id'>[] = [
      {
        nombre: 'Repsol Javier Prado Este',
        direccion: 'Av. Javier Prado Este 4200, La Molina',
        latitude: -12.0839,
        longitude: -76.9786,
        precios: [
          { tipo: '90 oct', precio: 16.49 },
          { tipo: '95 oct', precio: 18.29 },
          { tipo: 'Diesel B5', precio: 15.89 },
        ],
        tiempoEspera: '~5 min',
        abierto24h: true,
        distancia: '2.3 km',
      },
      {
        nombre: 'Repsol Benavides',
        direccion: 'Av. Benavides 1244, Miraflores',
        latitude: -12.1116,
        longitude: -77.0086,
        precios: [
          { tipo: '90 oct', precio: 16.59 },
          { tipo: '95 oct', precio: 18.39 },
          { tipo: 'Diesel B5', precio: 15.99 },
        ],
        tiempoEspera: '~8 min',
        abierto24h: true,
        distancia: '3.7 km',
      },
      {
        nombre: 'Repsol Angamos',
        direccion: 'Av. Angamos Oeste 890, Surquillo',
        latitude: -12.1073,
        longitude: -77.0256,
        precios: [
          { tipo: '90 oct', precio: 16.45 },
          { tipo: '95 oct', precio: 18.25 },
          { tipo: 'Diesel B5', precio: 15.79 },
        ],
        tiempoEspera: '~3 min',
        abierto24h: false,
        distancia: '4.1 km',
      },
      {
        nombre: 'Repsol La Marina',
        direccion: 'Av. La Marina 2355, San Miguel',
        latitude: -12.0850,
        longitude: -77.0856,
        precios: [
          { tipo: '90 oct', precio: 16.42 },
          { tipo: '95 oct', precio: 18.22 },
          { tipo: 'Diesel B5', precio: 15.75 },
        ],
        tiempoEspera: '~12 min',
        abierto24h: true,
        distancia: '5.8 km',
      },
      {
        nombre: 'Repsol Panamericana Norte',
        direccion: 'Panamericana Norte Km 12, Independencia',
        latitude: -11.9847,
        longitude: -77.0614,
        precios: [
          { tipo: '90 oct', precio: 16.39 },
          { tipo: '95 oct', precio: 18.19 },
          { tipo: 'Diesel B5', precio: 15.72 },
        ],
        tiempoEspera: '~6 min',
        abierto24h: true,
        distancia: '8.2 km',
      },
    ]
    for (const grifo of grifosDemo) {
      await addDoc(collection(db, 'grifos'), grifo)
    }
  },

    // --- Placa / Operario methods ---
  async getClienteByPlaca(placa: string): Promise<{ uid: string; nombre: string; grupoId?: string } | null> {
    const placaRef = doc(db, 'placas', normalizarPlaca(placa) ?? placa.toUpperCase())
    const snap = await getDoc(placaRef)
    if (!snap.exists()) return null
    return snap.data() as { uid: string; nombre: string; grupoId?: string }
  },

  async registrarPlaca(placa: string, uid: string, nombre: string): Promise<void> {
    const placaRef = doc(db, 'placas', normalizarPlaca(placa) ?? placa.toUpperCase())
    await setDoc(placaRef, { uid, nombre }, { merge: true })
  },

  async acreditarPuntosCliente(uid: string, puntos: number, cargaData: CargaData): Promise<void> {
    // addCarga suma los puntos y recalcula el nivel con el total del cliente
    await this.addCarga(uid, { ...cargaData, puntos })
  },

  async guardarIncidencia(data: {
    categoria: string
    descripcion: string
    fotoUri?: string
    grifoId: string
    operarioId: string
  }): Promise<string> {
    const ref = await addDoc(collection(db, 'incidencias'), {
      ...data,
      timestamp: serverTimestamp(),
    })
    return ref.id
  },

  async getIncidenciasByOperario(operarioId: string): Promise<{ id: string; categoria: string; descripcion: string; timestamp: Timestamp }[]> {
    // Solo las del operario; se ordenan en el dispositivo para no requerir un índice compuesto
    const q = query(collection(db, 'incidencias'), where('operarioId', '==', operarioId))
    const snap = await getDocs(q)
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as { id: string; categoria: string; descripcion: string; timestamp: Timestamp }))
      .sort((a, b) => (b.timestamp?.toMillis?.() ?? 0) - (a.timestamp?.toMillis?.() ?? 0))
  },

  async eliminarIncidencia(incidenciaId: string): Promise<void> {
    await deleteDoc(doc(db, 'incidencias', incidenciaId))
  },

  async registrarTurno(data: {
    operarioId: string
    tipo: 'entrada' | 'salida'
    lat?: number
    lng?: number
  }): Promise<string> {
    const ref = await addDoc(collection(db, 'turnos'), {
      ...data,
      timestamp: serverTimestamp(),
    })
    return ref.id
  },

  async getUltimoTurno(operarioId: string): Promise<{ id: string; tipo: 'entrada' | 'salida'; timestamp: Timestamp } | null> {
    const q = query(collection(db, 'turnos'), where('operarioId', '==', operarioId))
    const snap = await getDocs(q)
    if (snap.empty) return null
    const ordenados = snap.docs
      .map(d => ({ id: d.id, ...d.data() } as { id: string; tipo: 'entrada' | 'salida'; timestamp: Timestamp }))
      .sort((a, b) => (b.timestamp?.toMillis?.() ?? 0) - (a.timestamp?.toMillis?.() ?? 0))
    return ordenados[0]
  },

  // --- Grupos methods ---
  async crearGrupo(data: {
    nombre: string
    tipo: 'familiar' | 'empresa' | 'empresarial'
    titularUid: string
    titularNombre: string
  }): Promise<string> {
    const ref = await addDoc(collection(db, 'grupos'), {
      ...data,
      placas: [],
      puntosPool: 0,
      createdAt: serverTimestamp(),
    })
    // Link group to user
    const userRef = doc(db, 'users', data.titularUid)
    await updateDoc(userRef, { grupoId: ref.id })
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
    const data = snap.data()
    const placas: { placa: string; alias: string }[] = data.placas ?? []
    placas.push({ placa: normalizarPlaca(placa) ?? placa.toUpperCase(), alias })
    await updateDoc(grupoRef, { placas })
    // Also register in /placas collection
    await this.registrarPlaca(placa, uid, nombre)
    const placaRef = doc(db, 'placas', normalizarPlaca(placa) ?? placa.toUpperCase())
    await updateDoc(placaRef, { grupoId, alias })
  },

  async eliminarPlacaGrupo(grupoId: string, placa: string): Promise<void> {
    const grupoRef = doc(db, 'grupos', grupoId)
    const snap = await getDoc(grupoRef)
    if (!snap.exists()) throw new Error('Grupo no encontrado')
    const placas: { placa: string; alias: string }[] = snap.data().placas ?? []
    await updateDoc(grupoRef, { placas: placas.filter(p => p.placa !== placa) })
    // Se borra también del índice global para que el operario ya no la encuentre
    await deleteDoc(doc(db, 'placas', normalizarPlaca(placa) ?? placa))
  },

  async getGrupoByUser(uid: string): Promise<string | null> {
    const userSnap = await getDoc(doc(db, 'users', uid))
    if (!userSnap.exists()) return null
    return userSnap.data().grupoId ?? null
  },

  // --- Historial de idas a grifos ---
  async registrarIda(uid: string, data: IdaData): Promise<string> {
    // Firestore no acepta campos undefined: se eliminan antes de guardar
    const limpio = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined))
    const ref = await addDoc(collection(db, 'users', uid, 'idas'), {
      ...limpio,
      createdAt: serverTimestamp(),
    })
    return ref.id
  },

  async getIdas(uid: string): Promise<Ida[]> {
    const q = query(collection(db, 'users', uid, 'idas'), orderBy('createdAt', 'desc'))
    const snap = await getDocs(q)
    return snap.docs.map(d => ({ id: d.id, ...d.data() } as Ida))
  },
}
