// ─── Modelos del dominio RepsolGo (coinciden con las colecciones de Firestore) ───

export type UserRole = 'cliente' | 'operario'

export type NivelFidelizacion = 'Bronce' | 'Plata' | 'Oro' | 'Platino' | 'Diamante'

/** users/{uid} */
export interface User {
  id: string
  nombre: string
  email: string
  telefono?: string
  rol: UserRole
  puntos: number
  nivel: NivelFidelizacion
  avatar?: string
  grupoId?: string
  /** Rol dentro de su cuenta grupal */
  rolGrupo?: 'admin' | 'miembro'
  grupoNombre?: string
  /** Clientes: placa registrada al crear la cuenta */
  placa?: string
  /** Operarios: nombre del grifo y turno asignado */
  grifoNombre?: string
  turnoAsignado?: 'manana' | 'tarde' | 'noche'
  /** Ya vio el onboarding inicial */
  onboardingVisto?: boolean
  /** Solo operarios: grifo donde trabaja (grifos/{grifoId}) */
  grifoId?: string
}

/** grifos/{grifoId} — estaciones reales de OpenStreetMap */
export interface Grifo {
  id: string
  nombre: string
  direccion: string
  distrito: string
  latitude: number
  longitude: number
  /** Geohash (precisión 9) para buscar grifos cercanos */
  geohash: string
  /** Ids de la colección combustibles que vende */
  combustibles: string[]
  /** Precio por galón en soles, por combustible. Lo actualiza el operario del grifo */
  precios: Record<string, number>
  preciosActualizadosEn?: { toMillis: () => number } | null
  abierto24h: boolean
  horario: string
  tienda: boolean
  operador: string
  /** Estado en tiempo real reportado por el operario */
  estadoActual?: EstadoGrifo | null
  /** Promociones vigentes publicadas por el operario */
  promociones?: Promocion[]
  limpieza: number
  atencion: number
  velocidad: number
  votos: number
  /** Calculados en el dispositivo (no se guardan) */
  distancia?: string
  distanciaMetros?: number
  esFavorito?: boolean
}

/** grifos/{id}.estadoActual */
export interface EstadoGrifo {
  sinStock: string[]
  colaMinutos: number
  aviso: string
  actualizadoEn?: { toMillis: () => number; toDate: () => Date } | null
  actualizadoPor?: string
}

/** grifos/{id}.promociones[] */
export interface Promocion {
  id: string
  titulo: string
  descripcion: string
  /** Fin de la vigencia en milisegundos */
  hasta: number
}

/** combustibles/{id} */
export interface Combustible {
  id: string
  nombre: string
  tipo: 'gasohol' | 'diesel' | 'gas'
  orden: number
  /** kg de CO₂ emitidos por litro (huella de carbono) */
  factorCO2: number
  /** Precio promedio de referencia en Lima (S/ por galón) cuando el grifo aún no publica el suyo */
  precioReferencia?: number
}

export interface Compensacion {
  id: string
  nombre: string
  descripcion: string
  puntos: number
  icono: string
  orden: number
  activo: boolean
}

/** niveles/{id} */
export interface Nivel {
  id: NivelFidelizacion
  nombre: NivelFidelizacion
  orden: number
  puntosMin: number
  puntosMax: number | null
  beneficios: string[]
  color: string
}

/** config/app */
export interface ConfigApp {
  puntosPorSol: number
  radioCercaniaMetros: number
  radioRutaMetros: number
  radioGrifoBoletaMetros: number
}

/** Movimiento mostrado en el historial de puntos (derivado de users/{uid}/cargas) */
export interface Punto {
  id: string
  fecha: string
  descripcion: string
  cantidad: number
  tipo: 'carga' | 'canje' | 'bonus' | 'escaneo'
  grifoNombre?: string
  badge?: string
}

/** canjes/{id} — catálogo de premios */
export interface Canje {
  id: string
  nombre: string
  descripcion: string
  puntos: number
  icono: string
  categoria: 'combustible' | 'tienda' | 'descuento' | 'voucher'
  activo?: boolean
}

export type TipoReto = 'cargas_mes' | 'cargas_madrugada' | 'grifos_distintos' | 'gasto_mes'

/** retos/{id} (catálogo) + users/{uid}/retos/{id} (progreso del usuario) */
export interface Reto {
  id: string
  titulo: string
  descripcion: string
  tipo?: TipoReto
  progreso: number
  meta: number
  puntos: number
  xp: number
  fechaVencimiento: string
  completado: boolean
  icono: string
  color: string
}

export type CriterioInsignia =
  | 'cargas_total' | 'grifos_distintos' | 'cargas_madrugada'
  | 'puntos_total' | 'retos_completados' | 'canjes_total' | 'dias_antiguedad'

/** insignias/{id} (catálogo) + users/{uid}/insignias/{id} (obtenidas) */
export interface Badge {
  id: string
  nombre: string
  descripcion: string
  icono: string
  ganado: boolean
  color?: string
  criterio?: CriterioInsignia
  valor?: number
}
