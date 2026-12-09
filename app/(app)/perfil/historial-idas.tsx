import React, { useCallback, useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  Dimensions,
  Linking,
  RefreshControl,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter, useFocusEffect } from 'expo-router'
import Svg, { Path, Circle } from 'react-native-svg'
import { Colors } from '../../../src/constants/colors'
import { useAuthStore } from '../../../src/store/auth.store'
import { FirestoreService, type Ida } from '../../../src/services/firestore.service'
import { PlacesService } from '../../../src/services/places.service'
import { LeafletMap } from '../../../src/components/mapa/LeafletMap'

const { width: SCREEN_WIDTH } = Dimensions.get('window')
const MAP_WIDTH = Math.min(SCREEN_WIDTH - 32, 640)
const MAP_HEIGHT = 170

function formatFecha(ida: Ida): string {
  const d = ida.createdAt?.toDate?.()
  if (!d) return 'Registrando...'
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' }) +
    ' · ' + d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })
}

function IcoBack() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24" fill="none">
      <Path d="M15 18l-6-6 6-6" stroke={Colors.white} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  )
}

function IcoRoute({ color = Colors.textMuted, size = 40 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="6" cy="19" r="2.5" stroke={color} strokeWidth={1.8} />
      <Circle cx="18" cy="5" r="2.5" stroke={color} strokeWidth={1.8} />
      <Path d="M8.5 19H16a3 3 0 000-6H8a3 3 0 010-6h7.5" stroke={color} strokeWidth={1.8} strokeLinecap="round" />
    </Svg>
  )
}

function IdaCard({ ida }: { ida: Ida }) {

  function abrirNavegacion() {
    Linking.openURL(PlacesService.urlNavegacion({ latitude: ida.destinoLat, longitude: ida.destinoLng }))
  }

  return (
    <View style={styles.card}>
      {/* Mapa gratuito (OpenStreetMap) con la ruta de la ida */}
      <LeafletMap
        style={styles.map}
        interactivo={false}
        ajustar
        ruta={ida.polyline ?? null}
        origen={typeof ida.origenLat === 'number' && typeof ida.origenLng === 'number'
          ? { latitude: ida.origenLat, longitude: ida.origenLng } : null}
        destino={{ latitude: ida.destinoLat, longitude: ida.destinoLng }}
        centro={{ latitude: ida.destinoLat, longitude: ida.destinoLng }}
        zoom={15}
      />
      <View style={styles.cardBody}>
        <Text style={styles.grifo} numberOfLines={1}>{ida.grifoNombre}</Text>
        <Text style={styles.direccion} numberOfLines={2}>{ida.direccion}</Text>
        <Text style={styles.fecha}>{formatFecha(ida)}</Text>
        <View style={styles.tags}>
          {ida.distanciaTexto ? (
            <View style={styles.tag}><Text style={styles.tagText}>{ida.distanciaTexto}</Text></View>
          ) : null}
          {ida.duracionTexto ? (
            <View style={styles.tag}><Text style={styles.tagText}>{ida.duracionTexto} en auto</Text></View>
          ) : null}
          {typeof ida.origenLat !== 'number' ? (
            <View style={styles.tag}><Text style={styles.tagText}>Sin ubicación de partida</Text></View>
          ) : null}
        </View>
        <TouchableOpacity style={styles.btn} onPress={abrirNavegacion} activeOpacity={0.85}>
          <Text style={styles.btnText}>Volver a ir</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

export default function HistorialIdasScreen() {
  const router = useRouter()
  const user = useAuthStore(s => s.user)
  const [idas, setIdas] = useState<Ida[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)

  const cargar = useCallback(async () => {
    if (!user?.id) return
    try {
      setIdas(await FirestoreService.getIdas(user.id))
    } catch (err) {
      console.error('Error cargando idas:', err)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user?.id])

  // Recarga cada vez que se entra a la pantalla (por ejemplo, justo después de registrar una ida)
  useFocusEffect(useCallback(() => { cargar() }, [cargar]))

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} hitSlop={12}>
          <IcoBack />
        </TouchableOpacity>
        <View>
          <Text style={styles.headerTitle}>Historial de idas</Text>
          <Text style={styles.headerSub}>Grifos Repsol a los que fuiste con "Cómo llegar"</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.orange} />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); cargar() }} colors={[Colors.orange]} />
          }
        >
          {idas.length === 0 ? (
            <View style={styles.empty}>
              <IcoRoute />
              <Text style={styles.emptyTitle}>Aún no tienes idas</Text>
              <Text style={styles.emptyDesc}>
                En el Mapa, toca un grifo y presiona "Cómo llegar". Tu ida aparecerá aquí con su mapa.
              </Text>
            </View>
          ) : (
            <>
              <Text style={styles.count}>{idas.length} {idas.length === 1 ? 'ida registrada' : 'idas registradas'}</Text>
              {idas.map(ida => <IdaCard key={ida.id} ida={ida} />)}
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.surface },
  header: {
    backgroundColor: Colors.navy, paddingHorizontal: 16, paddingTop: 16, paddingBottom: 24,
    flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: 22, fontWeight: '800', color: Colors.white },
  headerSub: { fontSize: 13, color: 'rgba(255,255,255,0.6)', marginTop: 4 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  list: { padding: 16, paddingBottom: 32 },
  count: {
    fontSize: 13, fontWeight: '600', color: Colors.textSecondary,
    textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 12,
  },
  card: {
    backgroundColor: Colors.white, borderRadius: 16, marginBottom: 14,
    borderWidth: 1.5, borderColor: Colors.border, overflow: 'hidden',
  },
  map: { width: '100%', height: MAP_HEIGHT, backgroundColor: '#E5E7EB' },
  mapFallback: { alignItems: 'center', justifyContent: 'center', gap: 6 },
  mapFallbackText: { fontSize: 12, color: Colors.textSecondary },
  cardBody: { padding: 14 },
  grifo: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary, marginBottom: 2 },
  direccion: { fontSize: 12, color: Colors.textSecondary, marginBottom: 4 },
  fecha: { fontSize: 12, color: Colors.textMuted, marginBottom: 8 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  tag: { backgroundColor: Colors.surface, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  tagText: { fontSize: 11, fontWeight: '600', color: Colors.textSecondary },
  btn: { backgroundColor: Colors.orange, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  btnText: { color: Colors.white, fontSize: 14, fontWeight: '700' },
  empty: { alignItems: 'center', paddingTop: 60, paddingHorizontal: 24, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary, marginTop: 8 },
  emptyDesc: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', lineHeight: 21 },
})
