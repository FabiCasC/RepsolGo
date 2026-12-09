import React, { useState } from 'react'
import { View, Text, StyleSheet, TextInput, Alert, TouchableOpacity } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { useAuthStore } from '../../src/store/auth.store'
import { FirestoreService, normalizarPlaca } from '../../src/services/firestore.service'
import { PlacasService } from '../../src/services/grupo.service'
import { IcoEscanear, IcoMapa, IcoUsuarios, IcoEstrella, IcoMenu } from '../../src/components/ui/Iconos'

const PASOS = [
  { titulo: 'Suma puntos en cada carga', texto: 'Dile tu placa al operario al pagar o escanea el QR de tu boleta. Ganas 1 punto por cada sol.', icono: <IcoEscanear color={Colors.orange} size={56} /> },
  { titulo: 'Encuentra tu grifo Repsol', texto: 'Mira los grifos cercanos, sus precios y horarios, y traza la ruta. Planea tus viajes con los grifos que tienes en el camino.', icono: <IcoMapa color={Colors.orange} size={56} /> },
  { titulo: 'Canjea premios y cumple retos', texto: 'Café, lavado, descuentos y galones gratis. Completa retos del mes para ganar puntos extra.', icono: <IcoEstrella color={Colors.orange} size={56} /> },
  { titulo: 'Tu familia o empresa, en un grupo', texto: 'Crea un grupo e invita por correo: como administrador verás las cargas y estadísticas de cada integrante.', icono: <IcoUsuarios color={Colors.orange} size={56} /> },
]

/** Onboarding del cliente la primera vez que entra */
export default function BienvenidaScreen() {
  const router = useRouter()
  const user = useAuthStore(s => s.user)
  const [paso, setPaso] = useState(0)
  const [placa, setPlaca] = useState(user?.placa ?? '')
  const [guardando, setGuardando] = useState(false)
  const ultimo = paso === PASOS.length

  async function terminar() {
    if (!user) return
    const p = normalizarPlaca(placa)
    if (!p) { Alert.alert('Placa', 'Ingresa la placa de tu vehículo, por ejemplo ABC-123.'); return }
    setGuardando(true)
    try {
      if (p !== user.placa) await PlacasService.registrar(p, user.id, user.nombre, '', user.grupoId ?? null)
      await FirestoreService.updateUserProfile(user.id, { placa: p, onboardingVisto: true })
      useAuthStore.setState({ user: { ...user, placa: p, onboardingVisto: true } })
      router.replace('/(app)/mapa')
    } catch (e: any) {
      Alert.alert('No se pudo guardar', e?.message === 'PLACA_DE_OTRO' ? 'Esa placa ya pertenece a otra cuenta.' : 'Revisa tu conexión e intenta de nuevo.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.puntos}>
        {[...PASOS, null].map((_, i) => <View key={i} style={[styles.punto, i === paso && styles.puntoOn]} />)}
      </View>
      {!ultimo ? (
        <View style={styles.cuerpo}>
          <View style={styles.circulo}>{PASOS[paso].icono}</View>
          <Text style={styles.titulo}>{PASOS[paso].titulo}</Text>
          <Text style={styles.texto}>{PASOS[paso].texto}</Text>
        </View>
      ) : (
        <View style={styles.cuerpo}>
          <Text style={styles.titulo}>Confirma tu placa</Text>
          <Text style={styles.texto}>Con ella el operario te encuentra y te acredita los puntos en caja.</Text>
          <TextInput style={styles.input} value={placa} onChangeText={t => setPlaca(t.toUpperCase())} placeholder="ABC-123" autoCapitalize="characters" maxLength={7} placeholderTextColor={Colors.textMuted} />
          <View style={styles.tip}>
            <IcoMenu color={Colors.navy} size={18} />
            <Text style={styles.tipTxt}>Todas las secciones están en el menú de tres líneas, arriba a la izquierda.</Text>
          </View>
        </View>
      )}
      <View style={styles.pie}>
        {!ultimo ? (
          <>
            <TouchableOpacity onPress={() => setPaso(PASOS.length)}><Text style={styles.saltar}>Saltar</Text></TouchableOpacity>
            <Button label="Siguiente" onPress={() => setPaso(p => p + 1)} style={{ minWidth: 150 }} />
          </>
        ) : (
          <Button label={guardando ? 'Guardando...' : 'Empezar'} onPress={terminar} fullWidth />
        )}
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.white, padding: 24 },
  puntos: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 8 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.border },
  puntoOn: { width: 22, backgroundColor: Colors.orange },
  cuerpo: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  circulo: { width: 120, height: 120, borderRadius: 60, backgroundColor: '#FFF7ED', alignItems: 'center', justifyContent: 'center', marginBottom: 28 },
  titulo: { fontSize: 24, fontWeight: '800', color: Colors.navy, textAlign: 'center', marginBottom: 12 },
  texto: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, paddingHorizontal: 8 },
  input: { marginTop: 24, borderWidth: 2, borderColor: Colors.navy, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 12, fontSize: 26, fontWeight: '800', letterSpacing: 3, color: Colors.navy, textAlign: 'center', minWidth: 200, backgroundColor: '#FEF3C7' },
  tip: { flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: Colors.surface, borderRadius: 12, padding: 12, marginTop: 28 },
  tipTxt: { flex: 1, fontSize: 13, color: Colors.textPrimary },
  pie: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  saltar: { color: Colors.textSecondary, fontSize: 15, fontWeight: '600', padding: 8 },
})
