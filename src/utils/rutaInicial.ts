import type { User } from '../types'

/** Pantalla de inicio según el rol y si ya completó la bienvenida */
export function rutaInicial(user: User | null): string {
  if (!user) return '/(auth)/login'
  if (user.rol === 'operario') {
    return user.grifoId && user.turnoAsignado ? '/(operario)/resumen' : '/(operario)/bienvenida-operario'
  }
  return user.onboardingVisto ? '/(app)/mapa' : '/(app)/bienvenida'
}
