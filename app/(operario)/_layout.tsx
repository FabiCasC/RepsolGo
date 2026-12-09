import React from 'react'
import { Tabs } from 'expo-router'
import { AuthGuard } from '../../src/components/auth/AuthGuard'
import { MenuLateral } from '../../src/components/nav/MenuLateral'

/** Navegación del operario con menú lateral. La primera vez entra a bienvenida-operario (ver rutaInicial). */
export default function OperarioLayout() {
  return (
    <AuthGuard>
      <Tabs screenOptions={{ headerShown: false }} tabBar={() => null}>
        <Tabs.Screen name="resumen" />
      </Tabs>
      <MenuLateral />
    </AuthGuard>
  )
}
