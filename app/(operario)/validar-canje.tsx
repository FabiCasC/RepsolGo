import React, { useState } from 'react'
import { View, Text, StyleSheet, TextInput, Alert, ActivityIndicator, ScrollView } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { FirestoreService } from '../../src/services/firestore.service'
import { useAuthStore } from '../../src/store/auth.store'
import { IcoRegalo, IcoCheck } from '../../src/components/ui/Iconos'

type CanjeEncontrado = NonNullable<Awaited<ReturnType<typeof FirestoreService.buscarCanje>>>

/** El cliente muestra su código de canje y el operario entrega el premio en el grifo */
export default function ValidarCanje() {
  const user = useAuthStore(s => s.user)
  const [codigo, setCodigo] = useState('')
  const [canje, setCanje] = useState<CanjeEncontrado | null>(null)
  const [buscando, setBuscando] = useState(false)
  const [entregando, setEntregando] = useState(false)

  async function buscar() {
    if (codigo.trim().length < 6) { Alert.alert('Código', 'El código tiene 6 caracteres.'); return }
    setBuscando(true)
    try {
      const c = await FirestoreService.buscarCanje(codigo)
      if (!c) Alert.alert('No encontrado', 'Ese código no existe. Revisa que esté bien escrito.')
      setCanje(c)
    } catch {
      Alert.alert('Error', 'No se pudo consultar el código.')
    } finally {
      setBuscando(false)
    }
  }

  async function entregar() {
    if (!canje || !user?.grifoId) return
    setEntregando(true)
    try {
      await FirestoreService.entregarCanje(canje.codigo, user.id, user.grifoId, user.grifoNombre ?? '')
      Alert.alert('Premio entregado', `Entregaste "${canje.premio}" a ${canje.clienteNombre}.`)
      setCanje(null); setCodigo('')
    } catch (e: any) {
      Alert.alert('No se pudo entregar', e?.message === 'YA_ENTREGADO' ? 'Este canje ya fue entregado.' : 'Intenta de nuevo.')
    } finally {
      setEntregando(false)
    }
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BotonMenu claro />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Entregar canje</Text>
            <Text style={styles.sub}>Pide al cliente el código que aparece en "Mis canjes"</Text>
          </View>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 20 }} keyboardShouldPersistTaps="handled">
        <TextInput
          style={styles.codigo}
          value={codigo}
          onChangeText={t => { setCodigo(t.toUpperCase().replace(/[^A-Z0-9]/g, '')); setCanje(null) }}
          placeholder="ABC123"
          placeholderTextColor={Colors.textMuted}
          autoCapitalize="characters"
          maxLength={6}
        />
        <Button label={buscando ? 'Buscando...' : 'Buscar código'} onPress={buscar} fullWidth />
        {buscando && <ActivityIndicator color={Colors.orange} style={{ marginTop: 16 }} />}
        {canje && (
          <View style={styles.card}>
            <IcoRegalo color={Colors.orange} size={36} />
            <Text style={styles.premio}>{canje.premio}</Text>
            <Text style={styles.cliente}>{canje.clienteNombre} · {canje.puntos} pts</Text>
            {canje.estado === 'pendiente' ? (
              <Button label={entregando ? 'Registrando...' : 'Marcar como entregado'} onPress={entregar} fullWidth style={{ marginTop: 16 }} />
            ) : (
              <View style={styles.yaEntregado}>
                <IcoCheck size={16} />
                <Text style={styles.yaTxt}>Ya entregado{canje.grifoNombre ? ` en ${canje.grifoNombre}` : ''}</Text>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  header: { backgroundColor: Colors.navy, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 18 },
  title: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  sub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },
  codigo: { backgroundColor: Colors.white, borderWidth: 2, borderColor: Colors.navy, borderRadius: 14, paddingVertical: 14, fontSize: 30, fontWeight: '800', letterSpacing: 8, textAlign: 'center', color: Colors.navy, marginBottom: 14 },
  card: { alignItems: 'center', backgroundColor: Colors.white, borderRadius: 16, padding: 20, marginTop: 20, borderWidth: 1.5, borderColor: Colors.border },
  premio: { fontSize: 20, fontWeight: '800', color: Colors.navy, marginTop: 10, textAlign: 'center' },
  cliente: { fontSize: 14, color: Colors.textSecondary, marginTop: 4 },
  yaEntregado: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 16 },
  yaTxt: { color: '#15803D', fontWeight: '700' },
})
