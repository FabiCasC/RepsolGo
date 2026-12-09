import {
  arrayRemove, arrayUnion, collection, deleteDoc, deleteField, doc, getDoc, getDocs,
  query, serverTimestamp, setDoc, updateDoc, where, Timestamp, addDoc,
} from '@firebase/firestore'
import { db } from '../lib/firebase'
import type { CargaData } from './firestore.service'

/**
 * Cuenta grupal (familia, empresa u otro):
 *  - grupos/{grupoId}: nombre, tipo, adminUid, miembros[] y datos visibles de cada miembro
 *  - invitaciones/{grupoId}__{email}: invitación pendiente para un correo
 *  - users/{uid}.grupoId y users/{uid}.rolGrupo ('admin' | 'miembro')
 * El admin puede ver el perfil, los puntos y las cargas de cada miembro de su grupo.
 */
export type TipoGrupo = 'familia' | 'empresa' | 'otro'

export interface MiembroInfo { nombre: string; email: string; unidoEn?: Timestamp | null }

export interface Grupo {
  id: string
  nombre: string
  tipo: TipoGrupo
  adminUid: string
  adminNombre: string
  miembros: string[]
  miembrosInfo: Record<string, MiembroInfo>
  invitados: Record<string, { enviadaEn?: Timestamp | null }>
}

export interface Invitacion {
  id: string
  grupoId: string
  grupoNombre: string
  tipo: TipoGrupo
  deUid: string
  deNombre: string
  email: string
  estado: 'pendiente' | 'aceptada' | 'rechazada'
}

export interface ResumenMiembro {
  uid: string
  nombre: string
  email: string
  esAdmin: boolean
  placa?: string
  puntos: number
  nivel: string
  cargasMes: number
  gastoMes: number
  cargasTotal: number
  ultimaCarga: (CargaData & { id: string }) | null
  cargas: (CargaData & { id: string; createdAt?: Timestamp })[]
}

const idInvitacion = (grupoId: string, email: string) => `${grupoId}__${email.trim().toLowerCase()}`
const normalizarEmail = (e: string) => e.trim().toLowerCase()

export const GrupoService = {
  async crearGrupo(admin: { uid: string; nombre: string; email: string }, nombre: string, tipo: TipoGrupo): Promise<string> {
    const ref = await addDoc(collection(db, 'grupos'), {
      nombre: nombre.trim(),
      tipo,
      adminUid: admin.uid,
      adminNombre: admin.nombre,
      miembros: [admin.uid],
      miembrosInfo: { [admin.uid]: { nombre: admin.nombre, email: normalizarEmail(admin.email), unidoEn: serverTimestamp() } },
      invitados: {},
      createdAt: serverTimestamp(),
    })
    await updateDoc(doc(db, 'users', admin.uid), { grupoId: ref.id, grupoNombre: nombre.trim(), rolGrupo: 'admin', updatedAt: serverTimestamp() })
    return ref.id
  },

  async getGrupo(grupoId: string): Promise<Grupo | null> {
    const snap = await getDoc(doc(db, 'grupos', grupoId))
    if (!snap.exists()) return null
    const d = snap.data()
    return { id: snap.id, miembrosInfo: {}, invitados: {}, miembros: [], ...d } as unknown as Grupo
  },

  /** El admin invita a un correo: crea la invitación y la registra en el grupo */
  async invitar(grupo: Grupo, adminNombre: string, emailInvitado: string): Promise<Invitacion> {
    const email = normalizarEmail(emailInvitado)
    const inv: Omit<Invitacion, 'id'> = {
      grupoId: grupo.id, grupoNombre: grupo.nombre, tipo: grupo.tipo,
      deUid: grupo.adminUid, deNombre: adminNombre, email, estado: 'pendiente',
    }
    await setDoc(doc(db, 'invitaciones', idInvitacion(grupo.id, email)), { ...inv, createdAt: serverTimestamp() })
    await updateDoc(doc(db, 'grupos', grupo.id), { [`invitados.${email.replace(/\./g, '·')}`]: { email, enviadaEn: serverTimestamp() } })
    return { id: idInvitacion(grupo.id, email), ...inv }
  },

  async cancelarInvitacion(grupoId: string, email: string): Promise<void> {
    await deleteDoc(doc(db, 'invitaciones', idInvitacion(grupoId, email)))
    await updateDoc(doc(db, 'grupos', grupoId), { [`invitados.${normalizarEmail(email).replace(/\./g, '·')}`]: deleteField() })
  },

  /** Invitaciones pendientes para el correo del usuario que inició sesión */
  async misInvitaciones(email: string): Promise<Invitacion[]> {
    const snap = await getDocs(query(collection(db, 'invitaciones'), where('email', '==', normalizarEmail(email))))
    return snap.docs
      .map(d => ({ id: d.id, ...d.data() } as Invitacion))
      .filter(i => i.estado === 'pendiente')
  },

  async aceptar(inv: Invitacion, usuario: { uid: string; nombre: string; email: string }): Promise<void> {
    // 1) Se une al grupo (las reglas verifican que exista la invitación para su correo)
    await updateDoc(doc(db, 'grupos', inv.grupoId), {
      miembros: arrayUnion(usuario.uid),
      [`miembrosInfo.${usuario.uid}`]: { nombre: usuario.nombre, email: normalizarEmail(usuario.email), unidoEn: serverTimestamp() },
      [`invitados.${normalizarEmail(usuario.email).replace(/\./g, '·')}`]: deleteField(),
    })
    // 2) Marca su perfil y 3) cierra la invitación
    await updateDoc(doc(db, 'users', usuario.uid), { grupoId: inv.grupoId, grupoNombre: inv.grupoNombre, rolGrupo: 'miembro', updatedAt: serverTimestamp() })
    await updateDoc(doc(db, 'invitaciones', inv.id), { estado: 'aceptada', respondidaEn: serverTimestamp() })
  },

  async rechazar(inv: Invitacion): Promise<void> {
    await updateDoc(doc(db, 'invitaciones', inv.id), { estado: 'rechazada', respondidaEn: serverTimestamp() })
  },

  /** Un miembro sale del grupo */
  async salir(grupoId: string, uid: string): Promise<void> {
    await updateDoc(doc(db, 'grupos', grupoId), { miembros: arrayRemove(uid), [`miembrosInfo.${uid}`]: deleteField() })
    await updateDoc(doc(db, 'users', uid), { grupoId: deleteField(), grupoNombre: deleteField(), rolGrupo: deleteField(), updatedAt: serverTimestamp() })
  },

  /** El admin retira a un miembro (el perfil del miembro se limpia la próxima vez que abra la app) */
  async quitarMiembro(grupoId: string, uid: string): Promise<void> {
    await updateDoc(doc(db, 'grupos', grupoId), { miembros: arrayRemove(uid), [`miembrosInfo.${uid}`]: deleteField() })
  },

  /** Si el admin lo retiró, el miembro limpia su propio perfil */
  async verificarPertenencia(uid: string, grupoId: string): Promise<Grupo | null> {
    const grupo = await this.getGrupo(grupoId)
    if (!grupo || !grupo.miembros.includes(uid)) {
      await updateDoc(doc(db, 'users', uid), { grupoId: deleteField(), grupoNombre: deleteField(), rolGrupo: deleteField() })
      return null
    }
    return grupo
  },

  /** Panel del admin: perfil, puntos y cargas de cada miembro */
  async resumenMiembros(grupo: Grupo): Promise<ResumenMiembro[]> {
    const ahora = new Date()
    const inicioMes = new Date(ahora.getFullYear(), ahora.getMonth(), 1).getTime()
    return Promise.all(grupo.miembros.map(async uid => {
      const info = grupo.miembrosInfo[uid] ?? { nombre: 'Miembro', email: '' }
      const [perfil, cargasSnap] = await Promise.all([
        getDoc(doc(db, 'users', uid)),
        getDocs(collection(db, 'users', uid, 'cargas')),
      ])
      const cargas = cargasSnap.docs
        .map(d => ({ id: d.id, ...d.data() } as CargaData & { id: string; createdAt?: Timestamp }))
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
      const delMes = cargas.filter(c => (c.createdAt?.toMillis?.() ?? 0) >= inicioMes)
      return {
        uid,
        nombre: perfil.data()?.nombre ?? info.nombre,
        email: info.email,
        esAdmin: uid === grupo.adminUid,
        placa: perfil.data()?.placa,
        puntos: perfil.data()?.puntos ?? 0,
        nivel: perfil.data()?.nivel ?? 'Bronce',
        cargasMes: delMes.length,
        gastoMes: delMes.reduce((s, c) => s + (c.total ?? 0), 0),
        cargasTotal: cargas.length,
        ultimaCarga: cargas[0] ?? null,
        cargas,
      }
    }))
  },
}

// ─────────────────────────── Placas del usuario ───────────────────────────
export const PlacasService = {
  async misPlacas(uid: string): Promise<{ placa: string; alias?: string }[]> {
    const snap = await getDocs(query(collection(db, 'placas'), where('uid', '==', uid)))
    return snap.docs.map(d => ({ placa: d.id, alias: d.data().alias }))
  },
  async registrar(placa: string, uid: string, nombre: string, alias: string, grupoId?: string | null): Promise<void> {
    const ref = doc(db, 'placas', placa)
    const existe = await getDoc(ref)
    if (existe.exists() && existe.data().uid !== uid) throw new Error('PLACA_DE_OTRO')
    await setDoc(ref, { uid, nombre, alias: alias.trim() || null, grupoId: grupoId ?? null, createdAt: serverTimestamp() })
  },
  async eliminar(placa: string): Promise<void> {
    await deleteDoc(doc(db, 'placas', placa))
  },
}
