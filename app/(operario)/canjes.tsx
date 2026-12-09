import React, { useEffect, useState } from 'react'
import { View, Text, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator, TouchableOpacity } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getDoc, doc } from '@firebase/firestore'
import { db } from '../../src/lib/firebase'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { FirestoreService, normalizarPlaca } from '../../src/services/firestore.service'
import { CatalogoService } from '../../src/services/catalogo.service'
import { useAuthStore } from '../../src/store/auth.store'
import { IcoRegalo, IcoCheck } from '../../src/components/ui/Iconos'
import type { Canje } from '../../src/types'

interface Cliente { uid: string; nombre: string; placa: string; puntos: number; nivel: string }

/** El cliente dice su placa en el grifo; el operario ve sus puntos y le entrega el premio que elija */
export default function CanjesPorPlaca() {
  const user = useAuthStore(s => s.user)
  const [placa, setPlaca] = useState('')
  const [cliente, setCliente] = useState<Cliente | null>(null)
  const [catalogo, setCatalogo] = useState<Canje[]>([])
  const [buscando, setBuscando] = useState(false)
  const [entregando, setEntregando] = useState<string | null>(null)

  useEffect(() => { CatalogoService.canjes().then(setCatalogo).catch(() => {}) }, [])

  async function buscar() {
    const p = normalizarPlaca(placa)
    if (!p) { Alert.alert('Placa no válida', 'Usa el formato ABC-123.'); return }
    setBuscando(true)
    setCliente(null)
    try {
      const reg = await FirestoreService.getClienteByPlaca(p)
      if (!reg) { Alert.alert('Sin registro', `La placa ${p} no está registrada en RepsolGo.`); return }
      const perfil = await getDoc(doc(db, 'users', reg.uid))
      setCliente({ uid: reg.uid, nombre: reg.nombre, placa: p, puntos: perfil.data()?.puntos ?? 0, nivel: perfil.data()?.nivel ?? 'Bronce' })
    } catch {
      Alert.alert('Error', 'No se pudo buscar la placa.')
    } finally {
      setBuscando(false)
    }
  }

  function confirmar(premio: Canje) {
    if (!cliente || !user?.grifoId) return
    Alert.alert('Entregar premio', `¿Entregar "${premio.nombre}" a ${cliente.nombre}? Se descontarán ${premio.puntos} puntos.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Entregar', onPress: async () => {
        setEntregando(premio.id)
        try {
          await FirestoreService.canjearEnGrifo(
            { id: user.id, grifoId: user.grifoId as string, grifoNombre: user.grifoNombre ?? '' },
            { uid: cliente.uid, nombre: cliente.nombre, placa: cliente.placa },
            { id: premio.id, nombre: premio.nombre, puntos: premio.puntos },
          )
          setCliente(c => c ? { ...c, puntos: c.puntos - premio.puntos } : c)
          Alert.alert('Premio entregado', `${cliente.nombre} ya ve el canje en su app.`)
        } catch (e: any) {
          Alert.alert('No se pudo entregar', e?.message === 'PUNTOS_INSUFICIENTES' ? 'Al cliente no le alcanzan los puntos.' : 'Intenta de nuevo.')
        } finally {
          setEntregando(null)
        }
      } },
    ])
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <BotonMenu claro />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Canjes por placa</Text>
            <Text style={styles.sub}>Pide la placa al cliente y entrega su premio</Text>
          </View>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <TextInput
          style={styles.placa}
          value={placa}
          onChangeText={t => { setPlaca(t.toUpperCase()); setCliente(null) }}
          placeholder="ABC-123"
          placeholderTextColor={Colors.textMuted}
          autoCapitalize="characters"
          maxLength={7}
        />
        <Button label={buscando ? 'Buscando...' : 'Buscar cliente'} onPress={buscar} fullWidth />
        {buscando && <ActivityIndicator color={Colors.orange} style={{ marginTop: 16 }} />}

        {cliente && (
          <>
            <View style={styles.clienteCard}>
              <Text style={styles.clienteNombre}>{cliente.nombre}</Text>
              <Text style={styles.clienteSub}>{cliente.placa} · Nivel {cliente.nivel}</Text>
              <Text style={styles.puntos}>{cliente.puntos.toLocaleString('es-PE')} pts</Text>
            </View>
            <Text style={styles.seccion}>Premios</Text>
            {catalogo.map(c => {
              const alcanza = cliente.puntos >= c.puntos
              return (
                <TouchableOpacity
                  key={c.id}
                  style={[styles.premio, !alcanza && { opacity: 0.5 }]}
                  disabled={!alcanza || !!entregando}
                  onPress={() => confirmar(c)}
                  activeOpacity={0.85}
                >
                  <IcoRegalo color={alcanza ? Colors.orange : Colors.textMuted} size={24} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.premioNombre}>{c.nombre}</Text>
                    <Text style={styles.premioSub}>{c.descripcion}</Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.premioPts}>{c.puntos} pts</Text>
                    {alcanza
                      ? <View style={styles.alcanza}><IcoCheck size={12} /><Text style={styles.alcanzaTxt}>Puede canjear</Text></View>
                      : <Text style={styles.falta}>Faltan {c.puntos - cliente.puntos}</Text>}
                  </View>
                  {entregando === c.id && <ActivityIndicator color={Colors.orange} />}
                </TouchableOpacity>
              )
            })}
          </>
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
  placa: { backgroundColor: '#FEF3C7', borderWidth: 2, borderColor: Colors.navy, borderRadius: 14, paddingVertical: 12, fontSize: 30, fontWeight: '800', letterSpacing: 4, textAlign: 'center', color: Colors.navy, marginBottom: 12 },
  clienteCard: { backgroundColor: Colors.navy, borderRadius: 16, padding: 18, marginTop: 16, alignItems: 'center' },
  clienteNombre: { color: Colors.white, fontSize: 18, fontWeight: '800' },
  clienteSub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },
  puntos: { color: Colors.orange, fontSize: 28, fontWeight: '800', marginTop: 8 },
  seccion: { fontSize: 12, fontWeight: '800', color: Colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 18, marginBottom: 8 },
  premio: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: Colors.white, borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1.5, borderColor: Colors.border },
  premioNombre: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  premioSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  premioPts: { fontSize: 14, fontWeight: '800', color: Colors.navy },
  alcanza: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  alcanzaTxt: { fontSize: 11, color: '#15803D', fontWeight: '700' },
  falta: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
})
