import React from 'react'
import { Tabs, Redirect, usePathname } from 'expo-router'
import { AuthGuard } from '../../src/components/auth/AuthGuard'
import { AvisoInvitaciones } from '../../src/components/grupo/AvisoInvitaciones'
import { MenuLateral } from '../../src/components/nav/MenuLateral'
import { useAuthStore } from '../../src/store/auth.store'

/**
 * Navegación del cliente: sin barra inferior. Todas las secciones se abren desde
 * el menú lateral (botón de tres líneas arriba a la izquierda de cada pantalla principal).
 */
export default function AppLayout() {
  const user = useAuthStore(s => s.user)
  const pathname = usePathname()
  // Primera vez: onboarding con la placa y la presentación de la app
  if (user && user.rol === 'cliente' && !user.onboardingVisto && pathname !== '/bienvenida') {
    return <Redirect href="/(app)/bienvenida" />
  }
  if (user && user.rol === 'operario') return <Redirect href="/(operario)/resumen" />
  return (
    <AuthGuard>
      <AvisoInvitaciones />
      <Tabs screenOptions={{ headerShown: false }} tabBar={() => null}>
        <Tabs.Screen name="mapa" />
      </Tabs>
      <MenuLateral />
    </AuthGuard>
  )
}
