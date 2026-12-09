import React, { useEffect, useRef } from 'react'
import { Animated, Dimensions, Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, Alert } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePathname, useRouter } from 'expo-router'
import { Colors } from '../../constants/colors'
import { useMenuStore } from '../../store/menu.store'
import { useAuthStore } from '../../store/auth.store'
import type { User } from '../../types'
import {
  IcoMapa, IcoRuta, IcoEscanear, IcoEstrella, IcoTrofeo, IcoLista, IcoGrafico, IcoCorazon, IcoDocumento,
  IcoHoja, IcoUsuarios, IcoUsuario, IcoAyuda, IcoSalir, IcoSurtidor, IcoAlerta, IcoReloj, IcoDinero, IcoRegalo,
} from '../ui/Iconos'

interface Item { ruta: string; label: string; icono: (c: string) => React.ReactNode; destacado?: boolean; nota?: string }

/** Rol visible: Cliente, Cliente admin, Cliente (miembro) u Operario */
export function etiquetaRol(user: User | null): { titulo: string; detalle?: string } {
  if (!user) return { titulo: '' }
  if (user.rol === 'operario') return { titulo: 'Operario', detalle: user.grifoNombre }
  if (user.rolGrupo === 'admin') return { titulo: 'Cliente admin', detalle: user.grupoNombre ? `Administra "${user.grupoNombre}"` : undefined }
  if (user.rolGrupo === 'miembro') return { titulo: 'Cliente', detalle: user.grupoNombre ? `Miembro de "${user.grupoNombre}"` : undefined }
  return { titulo: 'Cliente' }
}

function itemsCliente(user: User): Item[] {
  const grupo: Item = user.rolGrupo === 'admin'
    ? { ruta: '/(app)/perfil/cuenta-grupal', label: 'Mi grupo', icono: c => <IcoUsuarios color={c} />, destacado: true, nota: 'Panel de administración' }
    : user.rolGrupo === 'miembro'
      ? { ruta: '/(app)/perfil/cuenta-grupal', label: 'Mi grupo', icono: c => <IcoUsuarios color={c} />, nota: user.grupoNombre }
      : { ruta: '/(app)/perfil/cuenta-grupal', label: 'Crear o unirme a un grupo', icono: c => <IcoUsuarios color={c} /> }
  const base: Item[] = [
    { ruta: '/(app)/mapa', label: 'Mapa de grifos', icono: c => <IcoMapa color={c} /> },
    { ruta: '/(app)/viaje', label: 'Planear viaje', icono: c => <IcoRuta color={c} /> },
    { ruta: '/(app)/escanear', label: 'Escanear boleta', icono: c => <IcoEscanear color={c} size={20} /> },
    { ruta: '/(app)/puntos', label: 'Mis puntos y canjes', icono: c => <IcoEstrella color={c} /> },
    { ruta: '/(app)/retos', label: 'Retos y logros', icono: c => <IcoTrofeo color={c} /> },
    { ruta: '/(app)/perfil/mis-cargas', label: 'Mis cargas', icono: c => <IcoLista color={c} /> },
    { ruta: '/(app)/perfil/historial', label: 'Historial inteligente', icono: c => <IcoGrafico color={c} /> },
    { ruta: '/(app)/perfil/historial-idas', label: 'Historial de idas', icono: c => <IcoRuta color={c} /> },
    { ruta: '/(app)/perfil/mis-favoritos', label: 'Mis favoritos', icono: c => <IcoCorazon color={c} /> },
    { ruta: '/(app)/factura', label: 'Comprobante electrónico', icono: c => <IcoDocumento color={c} /> },
    { ruta: '/(app)/huella', label: 'Huella de carbono', icono: c => <IcoHoja color={c} size={20} /> },
    { ruta: '/(app)/ranking', label: 'Ranking de grifos', icono: c => <IcoTrofeo color={c} /> },
    { ruta: '/(app)/perfil', label: 'Mi perfil', icono: c => <IcoUsuario color={c} /> },
    { ruta: '/(app)/ayuda', label: 'Ayuda y soporte', icono: c => <IcoAyuda color={c} /> },
  ]
  // El administrador tiene su grupo como primera opción
  return user.rolGrupo === 'admin' ? [grupo, ...base] : [...base.slice(0, 4), grupo, ...base.slice(4)]
}

const itemsOperario: Item[] = [
  { ruta: '/(operario)/resumen', label: 'Resumen del día', icono: c => <IcoGrafico color={c} /> },
  { ruta: '/(operario)/canjes', label: 'Canjes por placa', icono: c => <IcoRegalo color={c} /> },
  { ruta: '/(operario)/estado-grifo', label: 'Estado del grifo (stock y cola)', icono: c => <IcoAlerta color={c} /> },
  { ruta: '/(operario)/promociones', label: 'Promociones', icono: c => <IcoEstrella color={c} /> },
  { ruta: '/(operario)/precios', label: 'Precios y horario', icono: c => <IcoDinero color={c} /> },
  { ruta: '/(operario)/incidencias', label: 'Incidencias', icono: c => <IcoSurtidor color={c} /> },
  { ruta: '/(operario)/registro-turno', label: 'Mi turno', icono: c => <IcoReloj color={c} /> },
  { ruta: '/(operario)/perfil', label: 'Mi perfil', icono: c => <IcoUsuario color={c} /> },
]

export function MenuLateral() {
  const abierto = useMenuStore(s => s.abierto)
  const cerrar = useMenuStore(s => s.cerrar)
  const { user, logout } = useAuthStore()
  const router = useRouter()
  const pathname = usePathname()
  const insets = useSafeAreaInsets()
  const ancho = Math.min(Dimensions.get('window').width * 0.82, 340)
  const x = useRef(new Animated.Value(-ancho)).current

  useEffect(() => {
    Animated.timing(x, { toValue: abierto ? 0 : -ancho, duration: 220, useNativeDriver: true }).start()
  }, [abierto, ancho, x])

  if (!user) return null
  const items = user.rol === 'operario' ? itemsOperario : itemsCliente(user)
  const rol = etiquetaRol(user)
  const iniciales = user.nombre.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase()

  function ir(ruta: string) {
    cerrar()
    router.push(ruta as never)
  }

  function salir() {
    Alert.alert('Cerrar sesión', '¿Deseas salir de tu cuenta?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: async () => { cerrar(); await logout(); router.replace('/(auth)/login') } },
    ])
  }

  return (
    <Modal visible={abierto} transparent animationType="fade" onRequestClose={cerrar} statusBarTranslucent>
      <Pressable style={styles.fondo} onPress={cerrar} />
      <Animated.View style={[styles.panel, { width: ancho, transform: [{ translateX: x }], paddingTop: insets.top }]}>
        <View style={styles.cabecera}>
          <View style={styles.avatar}><Text style={styles.avatarTxt}>{iniciales}</Text></View>
          <Text style={styles.nombre} numberOfLines={1}>{user.nombre}</Text>
          <View style={[styles.rolChip, rol.titulo === 'Cliente admin' && styles.rolChipAdmin]}>
            <Text style={styles.rolTxt}>{rol.titulo}</Text>
          </View>
          {rol.detalle ? <Text style={styles.rolDetalle} numberOfLines={1}>{rol.detalle}</Text> : null}
          {user.rol === 'cliente' && <Text style={styles.puntos}>{(user.puntos ?? 0).toLocaleString('es-PE')} puntos · {user.nivel}</Text>}
        </View>
        <ScrollView contentContainerStyle={{ paddingVertical: 8 }}>
          {items.map(it => {
            const activo = pathname === it.ruta.replace(/\/\([^)]+\)/g, '') || pathname === it.ruta
            const color = it.destacado ? Colors.orange : activo ? Colors.orange : Colors.navy
            return (
              <TouchableOpacity key={it.ruta + it.label} style={[styles.item, activo && styles.itemActivo, it.destacado && styles.itemDestacado]} onPress={() => ir(it.ruta)}>
                {it.icono(color)}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemTxt, (activo || it.destacado) && { color: Colors.orange }]}>{it.label}</Text>
                  {it.nota ? <Text style={styles.itemNota} numberOfLines={1}>{it.nota}</Text> : null}
                </View>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
        <TouchableOpacity style={[styles.item, styles.salir, { marginBottom: insets.bottom + 8 }]} onPress={salir}>
          <IcoSalir />
          <Text style={[styles.itemTxt, { color: Colors.red }]}>Cerrar sesión</Text>
        </TouchableOpacity>
      </Animated.View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  fondo: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.45)' },
  panel: { position: 'absolute', top: 0, bottom: 0, left: 0, backgroundColor: Colors.white, borderTopRightRadius: 20, borderBottomRightRadius: 20, overflow: 'hidden' },
  cabecera: { backgroundColor: Colors.navy, paddingHorizontal: 20, paddingVertical: 20 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: Colors.orange, alignItems: 'center', justifyContent: 'center', marginBottom: 10 },
  avatarTxt: { color: Colors.white, fontWeight: '800', fontSize: 18 },
  nombre: { color: Colors.white, fontSize: 18, fontWeight: '800' },
  rolChip: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3, marginTop: 8 },
  rolChipAdmin: { backgroundColor: Colors.orange },
  rolTxt: { color: Colors.white, fontSize: 12, fontWeight: '700' },
  rolDetalle: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 6 },
  puntos: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 12 },
  itemActivo: { backgroundColor: '#FFF7ED' },
  itemDestacado: { backgroundColor: '#FFF7ED', borderLeftWidth: 4, borderLeftColor: Colors.orange },
  itemTxt: { fontSize: 15, fontWeight: '600', color: Colors.navy },
  itemNota: { fontSize: 11, color: Colors.textSecondary, marginTop: 1 },
  salir: { borderTopWidth: 1, borderTopColor: Colors.border },
})
