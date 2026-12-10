import React, { useCallback, useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect, useRouter } from 'expo-router'
import { Colors } from '../../src/constants/colors'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { FirestoreService } from '../../src/services/firestore.service'
import { useAuthStore } from '../../src/store/auth.store'
import { TURNOS } from '../../src/constants/turnos'
import { IcoRegalo, IcoDinero, IcoAlerta, IcoReloj, IcoEstrella } from '../../src/components/ui/Iconos'
import { useGrifoOperario } from '../../src/hooks/useGrifoOperario'

const hoy0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }

/** Pantalla principal del operario: lo que hizo hoy y accesos a sus tareas */
export default function ResumenOperario() {
  const router = useRouter()
  const user = useAuthStore(s => s.user)
  const { grifo, recargar } = useGrifoOperario()
  const [datos, setDatos] = useState({ canjes: 0, puntos: 0, enTurno: false, desde: '' })
  const [ultimas, setUltimas] = useState<{ id: string; nombre: string; cliente: string; placa: string; puntos: number; hora: string }[]>([])
  const [refrescando, setRefrescando] = useState(false)

  const cargar = useCallback(async () => {
    if (!user) return
    try {
      const [entregas, turnos] = await Promise.all([FirestoreService.entregasOperario(user.id), FirestoreService.getTurnos(user.id)])
      await recargar()
      const deHoy = entregas.filter(e => (e.createdAt?.toMillis?.() ?? 0) >= hoy0())
      const ultimo = turnos[0]
      setDatos({
        canjes: deHoy.length,
        puntos: deHoy.reduce((s, e) => s + (e.puntos ?? 0), 0),
        enTurno: ultimo?.tipo === 'entrada',
        desde: ultimo?.tipo === 'entrada' ? ultimo.timestamp?.toDate?.().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) ?? '' : '',
      })
      setUltimas(deHoy.slice(0, 8).map(e => ({
        id: e.id, nombre: e.nombre, cliente: e.clienteNombre, placa: e.placa, puntos: e.puntos,
        hora: e.createdAt?.toDate?.().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) ?? '',
      })))
    } catch (e) {
      console.warn('[Resumen]', e)
    } finally {
      setRefrescando(false)
    }
  }, [user, recargar])

  useFocusEffect(useCallback(() => { cargar() }, [cargar]))

  const estado = grifo?.estadoActual
  const promos = (grifo?.promociones ?? []).filter(p => p.hasta > Date.now())
  const accesos = [
    { label: 'Canjes por placa', sub: 'Entrega premios a clientes', ruta: '/(operario)/canjes', icono: <IcoRegalo color={Colors.orange} size={26} /> },
    { label: 'Mi grifo', sub: 'Horario, precios, stock y cola', ruta: '/(operario)/estado-grifo', icono: <IcoDinero color={Colors.orange} size={26} /> },
    { label: 'Promociones', sub: `${promos.length} activa${promos.length === 1 ? '' : 's'}`, ruta: '/(operario)/promociones', icono: <IcoEstrella color={Colors.orange} size={26} /> },
    { label: 'Incidencias', sub: 'Reporta derrames o fallas', ruta: '/(operario)/incidencias', icono: <IcoAlerta color={Colors.orange} size={26} /> },
  ]

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BotonMenu claro />
          <View style={{ flex: 1 }}>
            <Text style={styles.hola}>Hola, {user?.nombre?.split(' ')[0]}</Text>
            <Text style={styles.grifo} numberOfLines={1}>{user?.grifoNombre ?? 'Sin grifo'}</Text>
          </View>
        </View>
        <TouchableOpacity style={[styles.turno, datos.enTurno && styles.turnoOn]} onPress={() => router.push('/(operario)/registro-turno')}>
          <IcoReloj color={Colors.white} size={16} />
          <Text style={styles.turnoTxt}>
            {datos.enTurno ? `En turno desde las ${datos.desde}` : 'Fuera de turno · Marcar entrada'}
            {user?.turnoAsignado ? `  ·  ${TURNOS[user.turnoAsignado].label} ${TURNOS[user.turnoAsignado].horario}` : ''}
          </Text>
        </TouchableOpacity>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); cargar() }} tintColor={Colors.orange} />}
      >
        <Text style={styles.seccion}>Lo que ven los clientes ahora</Text>
        <TouchableOpacity style={styles.estadoCard} onPress={() => router.push('/(operario)/estado-grifo')} activeOpacity={0.85}>
          <Text style={styles.estadoLinea}>Cola: <Text style={styles.estadoB}>{estado ? (estado.colaMinutos ? `${estado.colaMinutos} min` : 'sin cola') : 'sin reportar'}</Text></Text>
          <Text style={styles.estadoLinea}>Agotado: <Text style={styles.estadoB}>{estado?.sinStock?.length ? estado.sinStock.join(', ') : 'nada'}</Text></Text>
          {estado?.aviso ? <Text style={styles.estadoLinea}>Aviso: <Text style={styles.estadoB}>{estado.aviso}</Text></Text> : null}
          <Text style={styles.estadoLinea}>Promociones activas: <Text style={styles.estadoB}>{promos.length}</Text></Text>
        </TouchableOpacity>

        <Text style={styles.seccion}>Hoy</Text>
        <View style={styles.kpis}>
          <View style={styles.kpi}><Text style={styles.kpiNum}>{datos.canjes}</Text><Text style={styles.kpiLbl}>canjes entregados</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiNum}>{datos.puntos.toLocaleString('es-PE')}</Text><Text style={styles.kpiLbl}>puntos canjeados</Text></View>
        </View>

        <Text style={styles.seccion}>Accesos rápidos</Text>
        <View style={styles.accesos}>
          {accesos.map(a => (
            <TouchableOpacity key={a.ruta} style={styles.acceso} onPress={() => router.push(a.ruta as never)} activeOpacity={0.85}>
              {a.icono}
              <Text style={styles.accesoTxt}>{a.label}</Text>
              <Text style={styles.accesoSub}>{a.sub}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.seccion}>Últimos canjes entregados</Text>
        {ultimas.length === 0 && <Text style={styles.vacio}>Aún no entregas canjes hoy.</Text>}
        {ultimas.map(u => (
          <View key={u.id} style={styles.fila}>
            <Text style={styles.filaHora}>{u.hora}</Text>
            <Text style={styles.filaTxt} numberOfLines={1}>{u.nombre} · {u.cliente} ({u.placa})</Text>
            <Text style={styles.filaPts}>-{u.puntos}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  estadoCard: { backgroundColor: Colors.white, borderRadius: 14, padding: 14, borderWidth: 1.5, borderColor: Colors.border, marginBottom: 12, gap: 4 },
  estadoLinea: { fontSize: 13, color: Colors.textSecondary },
  estadoB: { fontWeight: '800', color: Colors.navy },
  safe: { flex: 1, backgroundColor: Colors.surface },
  header: { backgroundColor: Colors.navy, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 },
  hola: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  grifo: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },
  turno: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 12, padding: 10, marginTop: 14 },
  turnoOn: { backgroundColor: '#15803D' },
  turnoTxt: { color: Colors.white, fontSize: 12, fontWeight: '700', flex: 1 },
  seccion: { fontSize: 12, fontWeight: '800', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 8, marginBottom: 8 },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  kpi: { flexGrow: 1, flexBasis: '45%', backgroundColor: Colors.white, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: Colors.border },
  kpiNum: { fontSize: 20, fontWeight: '800', color: Colors.navy },
  kpiLbl: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  accesos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  acceso: { flexGrow: 1, flexBasis: '45%', backgroundColor: Colors.white, borderRadius: 14, padding: 14, borderWidth: 1.5, borderColor: Colors.border },
  accesoTxt: { fontSize: 14, fontWeight: '800', color: Colors.navy, marginTop: 8 },
  accesoSub: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  vacio: { color: Colors.textSecondary, fontSize: 13 },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.white, borderRadius: 12, padding: 12, marginBottom: 6, borderWidth: 1, borderColor: Colors.border },
  filaHora: { fontSize: 12, fontWeight: '700', color: Colors.navy, width: 44 },
  filaTxt: { flex: 1, fontSize: 13, color: Colors.textPrimary },
  filaMonto: { fontSize: 13, color: Colors.textSecondary },
  filaPts: { fontSize: 13, fontWeight: '800', color: Colors.green },
})
