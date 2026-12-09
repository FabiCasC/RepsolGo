import React, { useEffect, useState } from 'react'
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Linking,
  ScrollView,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import Svg, { Path, Circle, Rect } from 'react-native-svg'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { FirestoreService, normalizarPlaca } from '../../src/services/firestore.service'
import { useAuthStore } from '../../src/store/auth.store'
import { CatalogoService } from '../../src/services/catalogo.service'
import { useGrifoOperario } from '../../src/hooks/useGrifoOperario'
import type { Combustible } from '../../src/types'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { idBoleta, parsearQrSunat } from '../../src/services/boleta.service'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { Modal } from 'react-native'
import { IcoCamara } from '../../src/components/ui/Iconos'
import { BotonMenu } from '../../src/components/nav/BotonMenu'

type ScanState = 'processing' | 'manual' | 'found' | 'notfound' | 'confirm'

interface ClienteEncontrado {
  uid: string
  nombre: string
  placa: string
}

export default function EscanearPlacaScreen() {
  const [state, setState] = useState<ScanState>('manual')
  const [placaManual, setPlacaManual] = useState('')
  const [cliente, setCliente] = useState<ClienteEncontrado | null>(null)
  const [monto, setMonto] = useState('')
  const [litros, setLitros] = useState('')
  const [ruc, setRuc] = useState('')
  const [serie, setSerie] = useState('')
  const [numero, setNumero] = useState('')
  const [camara, setCamara] = useState(false)
  const [permiso, pedirPermiso] = useCameraPermissions()
  const leido = React.useRef(false)

  async function abrirCamara() {
    if (!permiso?.granted) {
      const r = await pedirPermiso()
      if (!r.granted) { Alert.alert('Cámara', 'Necesitamos la cámara para leer el QR de la boleta.'); return }
    }
    leido.current = false
    setCamara(true)
  }

  function alLeerQr(data: string) {
    if (leido.current) return
    const b = parsearQrSunat(data)
    if (!b) return
    leido.current = true
    setRuc(b.ruc); setSerie(b.serie); setNumero(b.numero); setMonto(b.total.toFixed(2))
    setCamara(false)
  }
  const [combustibles, setCombustibles] = useState<Combustible[]>([])
  const [combustibleId, setCombustibleId] = useState<string | null>(null)
  const [puntosPorSol, setPuntosPorSol] = useState(1)
  const [confirming, setConfirming] = useState(false)
  const user = useAuthStore(s => s.user)
  const { grifo } = useGrifoOperario()

  // Catálogo de combustibles y regla de puntos desde Firestore (combustibles, config/app)
  useEffect(() => {
    Promise.all([CatalogoService.combustibles(), CatalogoService.config()])
      .then(([cs, cfg]) => { setCombustibles(cs); setPuntosPorSol(cfg.puntosPorSol) })
      .catch(() => Alert.alert('Error', 'No se pudo cargar el catálogo de combustibles.'))
  }, [])

  // Solo se ofrecen los combustibles que vende el grifo del operario
  const opciones = grifo?.combustibles?.length
    ? combustibles.filter(c => grifo.combustibles.includes(c.id))
    : combustibles
  const montoNum = parseFloat(monto.replace(',', '.'))
  const pts = isNaN(montoNum) ? 0 : Math.floor(montoNum * puntosPorSol)

  // El RUC del grifo se recuerda en el dispositivo del operario
  useEffect(() => {
    AsyncStorage.getItem('operario_ruc').then(v => { if (v) setRuc(v) }).catch(() => {})
  }, [])

  function reiniciar() {
    setCliente(null); setMonto(''); setLitros(''); setSerie(''); setNumero(''); setCombustibleId(null); setState('manual')
  }

  async function buscarCliente(placaIngresada: string) {
    const placa = normalizarPlaca(placaIngresada)
    if (!placa) {
      Alert.alert('Placa no válida', 'Ingresa una placa de 6 caracteres, por ejemplo ABC-123.')
      return
    }
    setState('processing')
    try {
      const result = await FirestoreService.getClienteByPlaca(placa)
      if (result) {
        setCliente({ uid: result.uid, nombre: result.nombre, placa })
        setState('found')
      } else {
        setCliente(null)
        setState('notfound')
      }
    } catch {
      Alert.alert('Error', 'No se pudo buscar la placa.')
      setState('manual')
    }
  }

  async function handleAcreditar() {
    if (!cliente || !user) return
    if (!grifo) {
      Alert.alert('Elige tu grifo', 'Primero asigna tu grifo en "Registro de turno".')
      return
    }
    if (!combustibleId) {
      Alert.alert('Combustible', 'Selecciona el combustible que se cargó.')
      return
    }
    if (isNaN(montoNum) || montoNum <= 0 || pts <= 0) {
      Alert.alert('Monto inválido', 'Ingresa el monto pagado en soles.')
      return
    }
    if (!/^\d{11}$/.test(ruc.trim()) || !/^[BF][A-Z0-9]{3}$/i.test(serie.trim()) || !/^\d{1,8}$/.test(numero.trim())) {
      Alert.alert('Comprobante', 'Ingresa el RUC (11 dígitos), la serie (ej. B001) y el número de la boleta que emitiste.')
      return
    }
    const tipoComp = serie.trim().toUpperCase().startsWith('F') ? '01' : '03'
    const boletaId = idBoleta({ ruc: ruc.trim(), tipo: tipoComp, serie: serie.trim(), numero: numero.trim() })
    AsyncStorage.setItem('operario_ruc', ruc.trim()).catch(() => {})
    const comb = combustibles.find(c => c.id === combustibleId)
    const precio = grifo.precios?.[combustibleId]
    const litrosNum = parseFloat(litros.replace(',', '.'))
    const litrosTxt = !isNaN(litrosNum) && litrosNum > 0
      ? litrosNum.toFixed(2)
      : precio ? ((montoNum / precio) * 3.785).toFixed(2) : '—'
    setConfirming(true)
    try {
      await FirestoreService.acreditarPuntosCliente(cliente.uid, boletaId, {
        grifoId: grifo.id,
        grifoNombre: grifo.nombre,
        fecha: new Date().toLocaleDateString('es-PE'),
        litros: litrosTxt,
        monto: `S/ ${montoNum.toFixed(2)}`,
        total: montoNum,
        combustible: comb?.nombre ?? combustibleId,
        combustibleId,
        puntos: pts,
        operarioId: user.id,
      })
      Alert.alert(
        '¡Puntos acreditados!',
        `+${pts} puntos acreditados a ${cliente.nombre}`,
        [{ text: 'OK', onPress: reiniciar }]
      )
    } catch (err: any) {
      if (err?.message === 'BOLETA_YA_REGISTRADA') {
        Alert.alert('Comprobante ya usado', `La boleta ${serie.toUpperCase()}-${numero} ya sumó puntos. Cada comprobante acredita una sola vez.`)
      } else {
        Alert.alert('Error', 'No se pudieron acreditar los puntos.')
      }
    } finally {
      setConfirming(false)
    }
  }

  if (state === 'processing') {
    return (
      <View style={styles.centeredContainer}>
        <ActivityIndicator size="large" color={Colors.orange} />
        <Text style={styles.processingTitle}>Buscando cliente...</Text>
      </View>
    )
  }

  if (state === 'manual') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <BotonMenu claro />
            <Text style={[styles.headerTitle, { flex: 1 }]}>Acreditar carga</Text>
          </View>
        </View>
        <View style={styles.manualContainer}>
          <Text style={styles.manualLabel}>Número de placa</Text>
          <TextInput
            style={styles.placaInput}
            value={placaManual}
            onChangeText={t => setPlacaManual(t.toUpperCase())}
            placeholder="Ej: ABC-123"
            autoCapitalize="characters"
            maxLength={8}
            placeholderTextColor={Colors.textMuted}
          />
          <Button
            label="Buscar cliente"
            onPress={() => buscarCliente(placaManual)}
            fullWidth
            style={styles.searchBtn}
          />
        </View>
      </SafeAreaView>
    )
  }

  if (state === 'notfound') {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.header}>
          <TouchableOpacity onPress={() => setState('manual')} style={styles.backBtn}>
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Resultado</Text>
        </View>
        <View style={styles.resultContainer}>
          <Svg width={48} height={48} viewBox="0 0 24 24" fill="none" style={styles.notFoundIcon}><Path d="M5 17H3a2 2 0 01-2-2V9a7 7 0 017-7h8a7 7 0 017 7v6a2 2 0 01-2 2h-2M7 17h10M7.5 20.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM16.5 20.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" stroke="#EF4444" strokeWidth={1.8} strokeLinecap="round"/><Path d="M18 3L6 15" stroke="#EF4444" strokeWidth={2} strokeLinecap="round"/></Svg>
          <Text style={styles.notFoundTitle}>Placa no registrada</Text>
          <Text style={styles.notFoundDesc}>Esta placa no está registrada en RepsolGo.</Text>
          <Button label="Intentar de nuevo" onPress={() => setState('manual')} fullWidth style={styles.retryBtn} />
        </View>
      </SafeAreaView>
    )
  }

  // found — confirm screen
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity onPress={reiniciar} style={styles.backBtn}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Cliente encontrado</Text>
      </View>
      <ScrollView style={styles.scroll}>
        <View style={styles.clienteCard}>
          <View style={styles.clienteAvatar}>
            <Text style={styles.clienteAvatarText}>
              {cliente?.nombre.split(' ').map(n => n[0]).slice(0, 2).join('') ?? 'CL'}
            </Text>
          </View>
          <Text style={styles.clienteNombre}>{cliente?.nombre}</Text>
          <View style={styles.placaBadge}>
            <Text style={styles.placaBadgeText}>{cliente?.placa}</Text>
          </View>
        </View>

        <View style={styles.puntosSection}>
          <Text style={styles.puntosLabel}>Combustible</Text>
          <View style={styles.chips}>
            {opciones.map(c => (
              <TouchableOpacity
                key={c.id}
                style={[styles.chip, combustibleId === c.id && styles.chipActivo]}
                onPress={() => setCombustibleId(c.id)}
              >
                <Text style={[styles.chipText, combustibleId === c.id && styles.chipTextActivo]}>{c.nombre}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={styles.puntosLabel}>Monto pagado (S/)</Text>
          <TextInput
            style={styles.puntosInput}
            value={monto}
            onChangeText={setMonto}
            keyboardType="decimal-pad"
            maxLength={8}
            placeholder="0.00"
            placeholderTextColor={Colors.textMuted}
          />
          <Text style={[styles.puntosLabel, { marginTop: 14 }]}>Litros (opcional)</Text>
          <TextInput
            style={styles.puntosInput}
            value={litros}
            onChangeText={setLitros}
            keyboardType="decimal-pad"
            maxLength={7}
            placeholder="0.00"
            placeholderTextColor={Colors.textMuted}
          />
          <TouchableOpacity style={styles.qrBtn} onPress={abrirCamara} activeOpacity={0.85}>
            <IcoCamara color={Colors.white} size={20} />
            <Text style={styles.qrBtnTxt}>Escanear QR de la boleta</Text>
          </TouchableOpacity>
          <Text style={styles.puntosHint}>Llena el monto y el comprobante automáticamente</Text>
          <Modal visible={camara} animationType="slide" onRequestClose={() => setCamara(false)}>
            <View style={{ flex: 1, backgroundColor: '#000' }}>
              <CameraView
                style={{ flex: 1 }}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data }) => alLeerQr(data)}
              />
              <TouchableOpacity style={styles.qrCerrar} onPress={() => setCamara(false)}>
                <Text style={styles.qrBtnTxt}>Cancelar</Text>
              </TouchableOpacity>
            </View>
          </Modal>
          <Text style={[styles.puntosLabel, { marginTop: 14 }]}>Comprobante emitido</Text>
          <TextInput
            style={[styles.puntosInput, { fontSize: 16 }]}
            value={ruc}
            onChangeText={setRuc}
            keyboardType="number-pad"
            maxLength={11}
            placeholder="RUC del grifo"
            placeholderTextColor={Colors.textMuted}
          />
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
            <TextInput
              style={[styles.puntosInput, { flex: 1, fontSize: 16 }]}
              value={serie}
              onChangeText={setSerie}
              autoCapitalize="characters"
              maxLength={4}
              placeholder="Serie (B001)"
              placeholderTextColor={Colors.textMuted}
            />
            <TextInput
              style={[styles.puntosInput, { flex: 1.4, fontSize: 16 }]}
              value={numero}
              onChangeText={setNumero}
              keyboardType="number-pad"
              maxLength={8}
              placeholder="Número"
              placeholderTextColor={Colors.textMuted}
            />
          </View>
          <Text style={styles.puntosHint}>
            {puntosPorSol} punto{puntosPorSol === 1 ? '' : 's'} por cada S/ 1 · Grifo: {grifo?.nombre ?? 'sin asignar'}
          </Text>
        </View>

        <View style={styles.actions}>
          <Button
            label={confirming ? 'Acreditando...' : `Acreditar ${pts} puntos`}
            onPress={handleAcreditar}
            fullWidth
            style={styles.acreditarBtn}
          />
          <Button
            label="Cancelar"
            onPress={reiniciar}
            variant="outline"
            fullWidth
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}

const CORNER = 24
const THICK = 3

const styles = StyleSheet.create({
  qrBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: Colors.navy, borderRadius: 12, paddingVertical: 12, marginTop: 16 },
  qrBtnTxt: { color: Colors.white, fontWeight: '700', fontSize: 15 },
  qrCerrar: { position: 'absolute', bottom: 40, alignSelf: 'center', backgroundColor: 'rgba(0,0,0,0.6)', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 24 },
  loading: { flex: 1, backgroundColor: Colors.navy },
  permContainer: { flex: 1, backgroundColor: Colors.white },
  permContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  permIcon: { fontSize: 64, marginBottom: 24 },
  permTitle: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary, marginBottom: 12 },
  permDesc: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', marginBottom: 32 },
  deniedText: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', marginBottom: 16 },
  permBtn: {},
  manualLink: { marginTop: 20 },
  manualLinkText: { color: Colors.orange, fontWeight: '600', fontSize: 15 },
  cameraContainer: { flex: 1 },
  camera: { flex: 1 },
  cameraOverlay: { flex: 1, justifyContent: 'space-between' },
  cameraHeader: {
    backgroundColor: 'rgba(4,30,66,0.85)',
    paddingHorizontal: 24,
    paddingVertical: 20,
    alignItems: 'center',
  },
  cameraTitle: { fontSize: 18, fontWeight: '700', color: Colors.white },
  cameraSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 4 },
  guideArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  guideFrame: { width: 280, height: 80, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: Colors.orange },
  cTL: { top: 0, left: 0, borderTopWidth: THICK, borderLeftWidth: THICK, borderTopLeftRadius: 4 },
  cTR: { top: 0, right: 0, borderTopWidth: THICK, borderRightWidth: THICK, borderTopRightRadius: 4 },
  cBL: { bottom: 0, left: 0, borderBottomWidth: THICK, borderLeftWidth: THICK, borderBottomLeftRadius: 4 },
  cBR: { bottom: 0, right: 0, borderBottomWidth: THICK, borderRightWidth: THICK, borderBottomRightRadius: 4 },
  guideLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    backgroundColor: 'rgba(0,0,0,0.5)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  captureArea: {
    backgroundColor: 'rgba(4,30,66,0.85)',
    paddingVertical: 28,
    alignItems: 'center',
  },
  captureBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.orange,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
    borderColor: 'rgba(255,255,255,0.5)',
    elevation: 8,
  },
  captureBtnInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.white, opacity: 0.2 },
  manualBtn: { marginTop: 16 },
  manualBtnText: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '600' },
  centeredContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.navy },
  processingTitle: { fontSize: 18, color: Colors.white, marginTop: 20, fontWeight: '600' },
  safeArea: { flex: 1, backgroundColor: Colors.surface },
  header: {
    backgroundColor: Colors.navy,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  backBtn: {
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center', justifyContent: 'center', marginRight: 12,
  },
  backArrow: { color: Colors.white, fontSize: 18 },
  headerTitle: { fontSize: 20, fontWeight: '700', color: Colors.white },
  manualContainer: { padding: 24 },
  manualLabel: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary, marginBottom: 10 },
  placaInput: {
    borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 22,
    fontWeight: '800', color: Colors.textPrimary, textAlign: 'center',
    letterSpacing: 4, backgroundColor: Colors.white,
  },
  searchBtn: { marginTop: 20 },
  resultContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  notFoundIcon: { fontSize: 56, marginBottom: 20 },
  notFoundTitle: { fontSize: 22, fontWeight: '800', color: Colors.textPrimary, marginBottom: 10 },
  notFoundDesc: { fontSize: 14, color: Colors.textSecondary, textAlign: 'center', marginBottom: 32 },
  retryBtn: {},
  scroll: { flex: 1 },
  clienteCard: {
    backgroundColor: Colors.white,
    margin: 20,
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  clienteAvatar: {
    width: 72, height: 72, borderRadius: 36,
    backgroundColor: Colors.navy,
    alignItems: 'center', justifyContent: 'center', marginBottom: 14,
  },
  clienteAvatarText: { color: Colors.white, fontSize: 24, fontWeight: '800' },
  clienteNombre: { fontSize: 20, fontWeight: '700', color: Colors.textPrimary, marginBottom: 10 },
  placaBadge: {
    backgroundColor: Colors.navy,
    paddingHorizontal: 24, paddingVertical: 8, borderRadius: 10,
  },
  placaBadgeText: { color: Colors.white, fontSize: 20, fontWeight: '800', letterSpacing: 3 },
  puntosSection: { marginHorizontal: 20, marginBottom: 24 },
  puntosLabel: { fontSize: 15, fontWeight: '600', color: Colors.textPrimary, marginBottom: 10 },
  puntosInput: {
    borderWidth: 1.5, borderColor: Colors.orange, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 14, fontSize: 32,
    fontWeight: '800', color: Colors.orange, textAlign: 'center',
    backgroundColor: Colors.white,
  },
  puntosHint: { fontSize: 12, color: Colors.textSecondary, marginTop: 8, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.white },
  chipActivo: { borderColor: Colors.orange, backgroundColor: Colors.orange },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.textPrimary },
  chipTextActivo: { color: Colors.white },
  actions: { paddingHorizontal: 20, gap: 12 },
  acreditarBtn: {},
})
