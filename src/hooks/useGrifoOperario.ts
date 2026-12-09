import { useCallback, useEffect, useState } from 'react'
import { FirestoreService } from '../services/firestore.service'
import { useAuthStore } from '../store/auth.store'
import type { Grifo } from '../types'

/** Grifo asignado al operario (users/{uid}.grifoId), leído desde Firestore */
export function useGrifoOperario() {
  const user = useAuthStore(s => s.user)
  const [grifo, setGrifo] = useState<Grifo | null>(null)
  const [cargando, setCargando] = useState(true)

  const recargar = useCallback(async () => {
    if (!user?.grifoId) { setGrifo(null); setCargando(false); return }
    setCargando(true)
    try { setGrifo(await FirestoreService.getGrifo(user.grifoId)) } catch { setGrifo(null) }
    setCargando(false)
  }, [user?.grifoId])

  useEffect(() => { recargar() }, [recargar])

  async function asignar(g: Grifo) {
    if (!user) return
    await FirestoreService.asignarGrifoOperario(user.id, g.id, g.nombre)
    useAuthStore.setState({ user: { ...user, grifoId: g.id, grifoNombre: g.nombre } })
    setGrifo(g)
  }

  return { grifo, cargando, asignar, recargar }
}
