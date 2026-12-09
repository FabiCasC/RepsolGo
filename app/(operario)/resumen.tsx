import React, { useCallback, useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, RefreshControl } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useFocusEffect, useRouter } from 'expo-router'
import { Colors } from '../../src/constants/colors'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { FirestoreService } from '../../src/services/firestore.service'
import { useAuthStore } from '../../src/store/auth.store'
import { TURNOS } from '../../src/constants/turnos'
import { IcoSurtidor, IcoRegalo, IcoDinero, IcoAlerta, IcoReloj } from '../../src/components/ui/Iconos'

const hoy0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }

/** Pantalla principal del operario: lo que hizo hoy y accesos a sus tareas */
export default function ResumenOperario() {
  const router = useRouter()
  const user = useAuthStore(s => s.user)
  const [datos, setDatos] = useState({ acreditaciones: 0, ventas: 0, puntos: 0, canjes: 0, enTurno: false, desde: '' })
  const [ultimas, setUltimas] = useState<{ id: string; total: number | null; puntos: number; hora: string }[]>([])
  const [refrescando, setRefrescando] = useState(false)

  const cargar = useCallback(async () => {
    if (!user) return
    try {
      const [act, turnos] = await Promise.all([FirestoreService.actividadOperario(user.id), FirestoreService.getTurnos(user.id)])
      const desde = hoy0()
      const acrHoy = act.acreditaciones.filter(a => (a.createdAt?.toMillis?.() ?? 0) >= desde)
      const canHoy = act.canjes.filter(c => (c.entregadoEn?.toMillis?.() ?? 0) >= desde)
      const ultimo = turnos[0]
      setDatos({
        acreditaciones: acrHoy.length,
        ventas: acrHoy.reduce((s, a) => s + (a.total ?? 0), 0),
        puntos: acrHoy.reduce((s, a) => s + (a.puntos ?? 0), 0),
        canjes: canHoy.length,
        enTurno: ultimo?.tipo === 'entrada',
        desde: ultimo?.tipo === 'entrada' ? ultimo.timestamp?.toDate?.().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) ?? '' : '',
      })
      setUltimas(acrHoy
        .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
        .slice(0, 8)
        .map(a => ({ id: a.id, total: a.total, puntos: a.puntos, hora: a.createdAt?.toDate?.().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }) ?? '' })))
    } catch (e) {
      console.warn('[Resumen]', e)
    } finally {
      setRefrescando(false)
    }
  }, [user])

  useFocusEffect(useCallback(() => { cargar() }, [cargar]))

  const accesos = [
    { label: 'Acreditar carga', sub: 'Busca la placa del cliente', ruta: '/(operario)/escanear-placa', icono: <IcoSurtidor color={Colors.orange} size={26} /> },
    { label: 'Entregar canje', sub: 'Valida el código del cliente', ruta: '/(operario)/validar-canje', icono: <IcoRegalo color={Colors.orange} size={26} /> },
    { label: 'Precios y horario', sub: 'Actualiza tu grifo', ruta: '/(operario)/precios', icono: <IcoDinero color={Colors.orange} size={26} /> },
    { label: 'Reportar incidencia', sub: 'Derrames, fallas, accidentes', ruta: '/(operario)/incidencias', icono: <IcoAlerta color={Colors.orange} size={26} /> },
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
        <Text style={styles.seccion}>Hoy</Text>
        <View style={styles.kpis}>
          <View style={styles.kpi}><Text style={styles.kpiNum}>{datos.acreditaciones}</Text><Text style={styles.kpiLbl}>cargas acreditadas</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiNum}>S/ {datos.ventas.toFixed(2)}</Text><Text style={styles.kpiLbl}>en ventas con puntos</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiNum}>{datos.puntos.toLocaleString('es-PE')}</Text><Text style={styles.kpiLbl}>puntos otorgados</Text></View>
          <View style={styles.kpi}><Text style={styles.kpiNum}>{datos.canjes}</Text><Text style={styles.kpiLbl}>canjes entregados</Text></View>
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

        <Text style={styles.seccion}>Últimas acreditaciones</Text>
        {ultimas.length === 0 && <Text style={styles.vacio}>Aún no acreditas cargas hoy.</Text>}
        {ultimas.map(u => (
          <View key={u.id} style={styles.fila}>
            <Text style={styles.filaHora}>{u.hora}</Text>
            <Text style={styles.filaTxt} numberOfLines={1}>Boleta {u.id.split('-').slice(2).join('-')}</Text>
            <Text style={styles.filaMonto}>{u.total != null ? `S/ ${u.total.toFixed(2)}` : ''}</Text>
            <Text style={styles.filaPts}>+{u.puntos}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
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
