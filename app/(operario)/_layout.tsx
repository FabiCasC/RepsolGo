import React from 'react'
import { Tabs, Redirect, usePathname } from 'expo-router'
import { AuthGuard } from '../../src/components/auth/AuthGuard'
import { MenuLateral } from '../../src/components/nav/MenuLateral'
import { useAuthStore } from '../../src/store/auth.store'

/** Navegación del operario con menú lateral. La primera vez debe elegir su grifo y su turno. */
export default function OperarioLayout() {
  const user = useAuthStore(s => s.user)
  const pathname = usePathname()
  if (user && user.rol === 'operario' && (!user.grifoId || !user.turnoAsignado) && pathname !== '/bienvenida-operario') {
    return <Redirect href="/(operario)/bienvenida-operario" />
  }
  return (
    <AuthGuard>
      <Tabs screenOptions={{ headerShown: false }} tabBar={() => null}>
        <Tabs.Screen name="resumen" />
      </Tabs>
      <MenuLateral />
    </AuthGuard>
  )
}
