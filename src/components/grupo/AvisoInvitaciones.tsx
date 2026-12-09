import { useEffect, useRef } from 'react'
import { Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuthStore } from '../../store/auth.store'
import { GrupoService } from '../../services/grupo.service'

/** Al entrar a la app, avisa si alguien invitó a este correo a su cuenta grupal */
export function AvisoInvitaciones() {
  const router = useRouter()
  const user = useAuthStore(s => s.user)
  const revisado = useRef<string | null>(null)

  useEffect(() => {
    if (!user || user.rol !== 'cliente' || user.grupoId || revisado.current === user.id) return
    revisado.current = user.id
    GrupoService.misInvitaciones(user.email)
      .then(invs => {
        const inv = invs[0]
        if (!inv) return
        Alert.alert(
          'Invitación a un grupo',
          `${inv.deNombre} te invitó a pertenecer a su grupo "${inv.grupoNombre}".`,
          [
            { text: 'Más tarde', style: 'cancel' },
            { text: 'Ver invitación', onPress: () => router.push('/(app)/perfil/cuenta-grupal') },
          ],
        )
      })
      .catch(() => {})
  }, [user, router])

  return null
}
