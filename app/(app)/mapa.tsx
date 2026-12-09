import React, { useState, useRef, useEffect } from 'react'
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Linking,
} from 'react-native'
import { useRouter } from 'expo-router'
import Svg, { Path, Circle } from 'react-native-svg'
import { SafeAreaView } from 'react-native-safe-area-context'
import * as Location from 'expo-location'
import { Colors } from '../../src/constants/colors'
import { useAuthStore } from '../../src/store/auth.store'
import { GrifoBottomSheet } from '../../src/components/mapa/GrifoBottomSheet'
import { LeafletMap, type LeafletMapHandle, type PuntoMapa } from '../../src/components/mapa/LeafletMap'
import { FirestoreService } from '../../src/services/firestore.service'
import { PlacesService } from '../../src/services/places.service'
import type { Grifo } from '../../src/types'
import { IcoCerrar } from '../../src/components/ui/Iconos'
import { BotonMenu } from '../../src/components/nav/BotonMenu'

const LIMA: PuntoMapa = { latitude: -12.0464, longitude: -77.0428 }

function IcoSearch({ color = '#9CA3AF', size = 18 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox='0 0 24 24' fill='none'>
      <Circle cx='11' cy='11' r='8' stroke={color} strokeWidth={1.8} />
      <Path d='M21 21l-4.35-4.35' stroke={color} strokeWidth={1.8} strokeLinecap='round' />
    </Svg>
  )
}

function IcoMapPin({ color = '#1B2B6B', size = 22 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox='0 0 24 24' fill='none'>
      <Path d='M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z' stroke={color} strokeWidth={1.8} />
      <Circle cx='12' cy='10' r='3' stroke={color} strokeWidth={1.8} />
    </Svg>
  )
}

export default function MapaScreen() {
  const user = useAuthStore(state => state.user)
  const router = useRouter()
  const mapRef = useRef<LeafletMapHandle>(null)
  const [grifos, setGrifos] = useState<Grifo[]>([])
  const [selectedGrifo, setSelectedGrifo] = useState<Grifo | null>(null)
  const [searchText, setSearchText] = useState('')
  const [ubicacion, setUbicacion] = useState<PuntoMapa | null>(null)
  const [recentering, setRecentering] = useState(false)
  const [loadingGrifos, setLoadingGrifos] = useState(true)

  useEffect(() => {
    (async () => {
      let punto = LIMA
      try {
        const { status } = await Location.requestForegroundPermissionsAsync()
        if (status === 'granted') {
          const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
          punto = { latitude: loc.coords.latitude, longitude: loc.coords.longitude }
          setUbicacion(punto)
          mapRef.current?.centrarEn(punto, 14)
        }
      } catch (err) {
        console.warn('Ubicación no disponible:', err)
      }
      try {
        setGrifos(await PlacesService.buscarGrifosCercanos(punto, 15000))
      } catch (err) {
        console.error('Error cargando grifos:', err)
        try { setGrifos(await FirestoreService.getGrifos()) } catch {}
      } finally {
        setLoadingGrifos(false)
      }
    })()
  }, [])

  function handleMarkerPress(id: string) {
    const grifo = grifos.find(g => g.id === id)
    if (grifo) setSelectedGrifo(grifo)
  }

  async function handleToggleFavorito(id: string) {
    const grifo = grifos.find(g => g.id === id)
    if (!grifo) return
    setGrifos(prev => prev.map(g => (g.id === id ? { ...g, esFavorito: !g.esFavorito } : g)))
    if (selectedGrifo?.id === id) {
      setSelectedGrifo(prev => (prev ? { ...prev, esFavorito: !prev.esFavorito } : null))
    }
    if (user?.id) {
      try {
        await FirestoreService.toggleFavorito(user.id, id, {
          grifoId: id, nombre: grifo.nombre, direccion: grifo.direccion,
          latitude: grifo.latitude, longitude: grifo.longitude,
        })
      } catch (err) {
        console.error('Error guardando favorito:', err)
      }
    }
  }

  async function handleComoLlegar(grifo: Grifo) {
    const destino = { latitude: grifo.latitude, longitude: grifo.longitude }
    let origen: PuntoMapa | null = ubicacion
    try {
      const { status } = await Location.getForegroundPermissionsAsync()
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        origen = { latitude: loc.coords.latitude, longitude: loc.coords.longitude }
      }
    } catch {}
    const urlNav = PlacesService.urlNavegacion(destino, origen)

    if (!user?.id) {
      Linking.openURL(urlNav)
      return
    }

    try {
      // Ruta gratuita con OSRM (OpenStreetMap)
      const ruta = origen ? await PlacesService.obtenerRuta(origen, destino) : null
      await FirestoreService.registrarIda(user.id, {
        grifoId: grifo.id,
        grifoNombre: grifo.nombre,
        direccion: grifo.direccion,
        destinoLat: grifo.latitude,
        destinoLng: grifo.longitude,
        origenLat: origen?.latitude,
        origenLng: origen?.longitude,
        distanciaTexto: ruta?.distanciaTexto,
        duracionTexto: ruta?.duracionTexto,
        polyline: ruta?.polyline,
      })
      Alert.alert(
        'Ida registrada',
        `Tu ida a ${grifo.nombre} se guardó en tu historial de idas.`,
        [
          { text: 'Ver historial', onPress: () => router.push('/(app)/perfil/historial-idas') },
          { text: 'Abrir navegación', onPress: () => Linking.openURL(urlNav) },
        ],
      )
    } catch (err) {
      console.error('Error registrando ida:', err)
      Linking.openURL(urlNav)
    }
  }

  async function handleRecenter() {
    setRecentering(true)
    try {
      const { status } = await Location.getForegroundPermissionsAsync()
      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
        const punto = { latitude: loc.coords.latitude, longitude: loc.coords.longitude }
        setUbicacion(punto)
        mapRef.current?.centrarEn(punto, 15)
      } else {
        mapRef.current?.centrarEn(LIMA, 13)
      }
    } catch {
      mapRef.current?.centrarEn(LIMA, 13)
    } finally {
      setRecentering(false)
    }
  }

  const texto = searchText.trim().toLowerCase()
  const filteredGrifos = texto
    ? grifos.filter(g => g.nombre.toLowerCase().includes(texto) || g.direccion.toLowerCase().includes(texto))
    : grifos

  return (
    <View style={styles.container}>
      <LeafletMap
        ref={mapRef}
        style={styles.map}
        centro={LIMA}
        zoom={13}
        usuario={ubicacion}
        markers={filteredGrifos.map(g => ({
          id: g.id,
          latitude: g.latitude,
          longitude: g.longitude,
          selected: selectedGrifo?.id === g.id,
          abierto24h: g.abierto24h,
        }))}
        // Al buscar, el mapa se ajusta para mostrar solo los resultados
        ajustar={texto.length > 0}
        onMarkerPress={handleMarkerPress}
        onMapPress={() => setSelectedGrifo(null)}
      />

      {/* Buscador */}
      <SafeAreaView style={styles.searchOverlay} edges={['top']}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <BotonMenu flotante />
        <View style={[styles.searchBar, { flex: 1 }]}>
          <IcoSearch size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder='Buscar grifo Repsol...'
            placeholderTextColor={Colors.textMuted}
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText ? (
            <TouchableOpacity onPress={() => setSearchText('')}>
              <IcoCerrar size={18} />
            </TouchableOpacity>
          ) : null}
        </View>
        </View>
      </SafeAreaView>

      {loadingGrifos && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size='small' color={Colors.navy} />
          <Text style={styles.loadingText}>Cargando grifos...</Text>
        </View>
      )}

      {!selectedGrifo && (
        <View style={styles.countBadge}>
          <Text style={styles.countText}>
            {filteredGrifos.length} {filteredGrifos.length === 1 ? 'grifo' : 'grifos'}
          </Text>
        </View>
      )}

      {!selectedGrifo && (
        <TouchableOpacity style={styles.recenterBtn} onPress={handleRecenter} activeOpacity={0.85}>
          {recentering ? <ActivityIndicator size='small' color={Colors.navy} /> : <IcoMapPin size={22} color={Colors.navy} />}
        </TouchableOpacity>
      )}

      <GrifoBottomSheet
        grifo={selectedGrifo}
        onClose={() => setSelectedGrifo(null)}
        onToggleFavorito={handleToggleFavorito}
        onComoLlegar={handleComoLlegar}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#E5E7EB' },
  map: { ...StyleSheet.absoluteFill },
  searchOverlay: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: 16, paddingTop: 8 },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: Colors.white, borderRadius: 14,
    paddingHorizontal: 14, height: 50,
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12, shadowRadius: 8, elevation: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  searchInput: { flex: 1, fontSize: 15, color: Colors.textPrimary },
  clearBtn: { fontSize: 14, color: Colors.textMuted, padding: 4 },
  countBadge: {
    position: 'absolute', bottom: 24, left: 16,
    backgroundColor: Colors.navy, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 4, elevation: 4,
  },
  countText: { color: Colors.white, fontSize: 12, fontWeight: '600' },
  recenterBtn: {
    position: 'absolute', bottom: 24, right: 16,
    width: 48, height: 48, borderRadius: 24,
    backgroundColor: Colors.white, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 6,
    borderWidth: 1, borderColor: Colors.border,
  },
  loadingOverlay: {
    position: 'absolute', top: 110, alignSelf: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 16,
    paddingHorizontal: 20, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4,
  },
  loadingText: { fontSize: 14, color: Colors.navy, fontWeight: '600' },
})
