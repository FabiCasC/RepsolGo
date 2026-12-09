import React from 'react'
import { Tabs } from 'expo-router'
import { AuthGuard } from '../../src/components/auth/AuthGuard'
import { AvisoInvitaciones } from '../../src/components/grupo/AvisoInvitaciones'
import { MenuLateral } from '../../src/components/nav/MenuLateral'

/**
 * Navegación del cliente: sin barra inferior. Todas las secciones se abren desde
 * el menú lateral (botón de tres líneas arriba a la izquierda de cada pantalla principal).
 * La bienvenida y la pantalla inicial se deciden en src/utils/rutaInicial.ts.
 */
export default function AppLayout() {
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
