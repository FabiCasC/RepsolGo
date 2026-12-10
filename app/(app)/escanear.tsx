import React, { useState, useRef, useEffect } from 'react'
import * as Location from 'expo-location'
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  TextInput,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { SafeAreaView } from 'react-native-safe-area-context'
import Svg, { Path, Circle, Polyline } from 'react-native-svg'
import { Colors } from '../../src/constants/colors'
import { Button } from '../../src/components/ui/Button'
import { FirestoreService } from '../../src/services/firestore.service'
import { useAuthStore } from '../../src/store/auth.store'
import { CatalogoService } from '../../src/services/catalogo.service'
import type { Combustible, Grifo } from '../../src/types'
import {
  parsearQrSunat,
  calcularPuntos,
  idBoleta,
  nombreTipo,
  validarBoletaManual,
  type BoletaSunat,
} from '../../src/services/boleta.service'
import { BotonMenu } from '../../src/components/nav/BotonMenu'
import { ubicacionRapida } from '../../src/utils/ubicacion'

function IcoCamera({ color = Colors.navy, size = 48 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2v11z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
      <Circle cx="12" cy="13" r="4" stroke={color} strokeWidth={1.8} />
    </Svg>
  );
}

function IcoLightbulb({ color = 'rgba(255,255,255,0.7)', size = 14 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M9 21h6M12 3a6 6 0 016 6c0 2.22-1.21 4.16-3 5.2V17H9v-2.8C7.21 13.16 6 11.22 6 9a6 6 0 016-6z" stroke={color} strokeWidth={1.8} strokeLinejoin="round" />
    </Svg>
  );
}

function IcoCheckCircle({ color = '#16A34A', size = 36 }: { color?: string; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth={1.8} />
      <Polyline points="9,12 11,14 15,10" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

type EscanearState = 'camera' | 'manual' | 'result' | 'saving' | 'confirmed' | 'error'


export default function EscanearScreen() {
  const [permission, requestPermission] = useCameraPermissions()
  const [state, setState] = useState<EscanearState>('camera')
  const [boleta, setBoleta] = useState<BoletaSunat | null>(null)
  const [combustible, setCombustible] = useState<string | null>(null)
  const [combustibles, setCombustibles] = useState<Combustible[]>([])
  const [puntosPorSol, setPuntosPorSol] = useState(1)
  const [grifoCercano, setGrifoCercano] = useState<Grifo | null>(null)
  const [litros, setLitros] = useState('')
  const [errorMsg, setErrorMsg] = useState<string>('')
  const [puntosAcreditados, setPuntosAcreditados] = useState<number>(0)
  const [manual, setManual] = useState({ ruc: '', serie: '', numero: '', total: '' })
  const [manualError, setManualError] = useState('')
  const leyendo = useRef(false)   // evita procesar el mismo QR varias veces seguidas

  const user = useAuthStore(s => s.user)

  // Catálogo (combustibles) y regla de puntos (config/app) desde Firestore
  useEffect(() => {
    Promise.all([CatalogoService.combustibles(), CatalogoService.config()])
      .then(([cs, cfg]) => { setCombustibles(cs); setPuntosPorSol(cfg.puntosPorSol) })
      .catch(() => {})
  }, [])

  // Al tener una boleta, se busca el grifo Repsol donde está el cliente (radio config.radioGrifoBoletaMetros)
  useEffect(() => {
    if (state !== 'result') return
    ;(async () => {
      try {
        const { status } = await Location.getForegroundPermissionsAsync()
        if (status !== 'granted') return
        const loc = await ubicacionRapida()
        const cfg = await CatalogoService.config()
        const cerca = await FirestoreService.getGrifosCercanos(
          { latitude: loc.coords.latitude, longitude: loc.coords.longitude },
          cfg.radioGrifoBoletaMetros,
        )
        setGrifoCercano(cerca[0] ?? null)
      } catch { setGrifoCercano(null) }
    })()
  }, [state])

  const opcionesComb = grifoCercano?.combustibles?.length
    ? combustibles.filter(c => grifoCercano.combustibles.includes(c.id))
    : combustibles

  if (!permission) {
    return <View style={styles.loadingContainer} />
  }

  function handleQr({ data }: { data: string }) {
    if (leyendo.current) return
    leyendo.current = true
    const datos = parsearQrSunat(data)
    if (!datos) {
      Alert.alert(
        'QR no válido',
        'Este código no es de un comprobante electrónico SUNAT. Escanea el QR impreso en tu boleta o ingresa los datos a mano.',
        [{ text: 'OK', onPress: () => { leyendo.current = false } }],
      )
      return
    }
    setBoleta(datos)
    setState('result')
  }

  function handleManualContinue() {
    const error = validarBoletaManual(manual)
    if (error) { setManualError(error); return }
    setManualError('')
    setBoleta({
      ruc: manual.ruc.trim(),
      tipo: manual.serie.trim().toUpperCase().startsWith('F') ? '01' : '03',
      serie: manual.serie.trim().toUpperCase(),
      numero: manual.numero.trim(),
      igv: 0,
      total: parseFloat(manual.total.replace(',', '.')),
      fecha: new Date().toLocaleDateString('es-PE'),
    })
    setState('result')
  }

  function handleReset() {
    setBoleta(null)
    setErrorMsg('')
    setLitros('')
    leyendo.current = false
    setState('camera')
  }

  async function handleConfirm() {
    if (!boleta || !user?.id) {
      setErrorMsg('No se pudo identificar tu cuenta. Vuelve a iniciar sesión.')
      setState('error')
      return
    }
    if (!combustible) {
      Alert.alert('Combustible', 'Selecciona el combustible que cargaste.')
      return
    }
    const puntos = calcularPuntos(boleta.total, puntosPorSol)
    const comb = combustibles.find(c => c.id === combustible)
    setState('saving')
    try {
      await FirestoreService.registrarCargaConBoleta(user.id, idBoleta(boleta), {
        grifoId: grifoCercano?.id ?? null,
        grifoNombre: grifoCercano?.nombre ?? `Grifo Repsol · RUC ${boleta.ruc}`,
        fecha: boleta.fecha,
        litros: litros.trim() || '—',
        monto: `S/${boleta.total.toFixed(2)}`,
        total: boleta.total,
        combustible: comb?.nombre ?? combustible,
        combustibleId: combustible,
        puntos,
        hora: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
      })
      // Refresca puntos y nivel desde Firestore (sin sobrescribir el total del servidor)
      const perfil = await FirestoreService.getUserProfile(user.id)
      useAuthStore.setState({ user: { ...user, puntos: perfil?.puntos ?? user.puntos, nivel: perfil?.nivel ?? user.nivel } })
      setPuntosAcreditados(puntos)
      setState('confirmed')
    } catch (err: any) {
      if (err?.message === 'BOLETA_YA_REGISTRADA') {
        setErrorMsg(`La ${nombreTipo(boleta.tipo).toLowerCase()} ${boleta.serie}-${boleta.numero} ya fue registrada. Cada comprobante solo suma puntos una vez.`)
      } else {
        console.error('[Escanear] Error guardando carga:', err)
        setErrorMsg(`No se pudieron acreditar los puntos (${err?.code ?? err?.message ?? 'error'}). Revisa tu conexión e intenta de nuevo.`)
      }
      setState('error')
    }
  }

  // Estado: guardando en Firestore
  if (state === 'saving') {
    return (
      <View style={styles.processingContainer}>
        <ActivityIndicator size="large" color={Colors.orange} />
        <Text style={styles.processingTitle}>Acreditando puntos...</Text>
        <Text style={styles.processingSubtitle}>Validando el comprobante y guardando en tu cuenta</Text>
      </View>
    )
  }

  // Estado: confirmación exitosa
  if (state === 'confirmed') {
    return (
      <SafeAreaView style={styles.resultContainer} edges={['top', 'bottom']}>
        <View style={[styles.resultContent, { justifyContent: 'center', alignItems: 'center' }]}>
          <View style={[styles.successBadge, { width: 90, height: 90, borderRadius: 45, marginBottom: 24 }]}>
            <IcoCheckCircle color="#059669" size={48} />
          </View>
          <Text style={[styles.resultTitle, { fontSize: 26 }]}>¡Puntos acreditados!</Text>
          <Text style={[styles.resultSubtitle, { marginTop: 8, fontSize: 15, textAlign: 'center' }]}>
            +{puntosAcreditados} puntos se añadieron a tu cuenta.
          </Text>
          <Text style={{ marginTop: 12, fontSize: 13, color: Colors.textSecondary, textAlign: 'center' }}>
            Total acumulado: {user?.puntos ?? 0} pts · Nivel {user?.nivel ?? 'Bronce'}
          </Text>
          <View style={{ marginTop: 48, width: '100%' }}>
            <Button label="Escanear otra boleta" onPress={handleReset} fullWidth />
          </View>
        </View>
      </SafeAreaView>
    )
  }

  // Estado: error
  if (state === 'error') {
    return (
      <SafeAreaView style={styles.resultContainer} edges={['top', 'bottom']}>
        <View style={[styles.resultContent, { justifyContent: 'center', alignItems: 'center' }]}>
          <Text style={[styles.resultTitle, { fontSize: 22, color: '#DC2626', textAlign: 'center' }]}>No se acreditaron los puntos</Text>
          <Text style={[styles.resultSubtitle, { marginTop: 8, fontSize: 14, textAlign: 'center' }]}>{errorMsg}</Text>
          <View style={{ marginTop: 48, width: '100%' }}>
            <Button label="Escanear otra boleta" onPress={handleReset} fullWidth />
          </View>
        </View>
      </SafeAreaView>
    )
  }

  // Estado: ingreso manual
  if (state === 'manual') {
    const campo = (key: keyof typeof manual, label: string, placeholder: string, props: object = {}) => (
      <View style={{ marginBottom: 14 }}>
        <Text style={styles.inputLabel}>{label}</Text>
        <TextInput
          style={styles.input}
          value={manual[key]}
          onChangeText={v => { setManual(m => ({ ...m, [key]: v })); setManualError('') }}
          placeholder={placeholder}
          placeholderTextColor={Colors.textMuted}
          {...props}
        />
      </View>
    )
    return (
      <SafeAreaView style={styles.resultContainer} edges={['top', 'bottom']}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView contentContainerStyle={styles.resultContent} keyboardShouldPersistTaps="handled">
            <Text style={styles.resultTitle}>Ingresar boleta</Text>
            <Text style={[styles.resultSubtitle, { marginBottom: 20 }]}>Copia los datos impresos en tu comprobante</Text>
            {campo('ruc', 'RUC del grifo', '20503840121', { keyboardType: 'number-pad', maxLength: 11 })}
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ flex: 1 }}>{campo('serie', 'Serie', 'B001', { autoCapitalize: 'characters', maxLength: 4 })}</View>
              <View style={{ flex: 1.4 }}>{campo('numero', 'Número', '00012345', { keyboardType: 'number-pad', maxLength: 8 })}</View>
            </View>
            {campo('total', 'Monto total (S/)', '60.00', { keyboardType: 'decimal-pad' })}
            {manualError ? <Text style={styles.errorText}>{manualError}</Text> : null}
            <View style={styles.resultActions}>
              <Button label="Continuar" onPress={handleManualContinue} fullWidth />
              <Button label="Volver a la cámara" onPress={handleReset} variant="outline" fullWidth />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    )
  }

  // Estado: cámara leyendo QR
  if (state === 'camera') {
    if (!permission.granted) {
      return (
        <SafeAreaView style={styles.permissionContainer}>
          <View style={styles.permissionContent}>
            <View style={styles.permissionIconBox}>
              <IcoCamera color={Colors.navy} size={48} />
            </View>
            <Text style={styles.permissionTitle}>Necesitamos la cámara</Text>
            <Text style={styles.permissionDesc}>
              Para leer el código QR de tus boletas y acreditar los puntos automáticamente.
            </Text>
            <Button label="Conceder permiso" onPress={requestPermission} fullWidth style={styles.permissionBtn} />
            <TouchableOpacity onPress={() => setState('manual')} style={{ marginTop: 16 }}>
              <Text style={styles.manualLinkDark}>Ingresar los datos a mano</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      )
    }
    return (
      <View style={styles.cameraContainer}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={handleQr}
        />
        <SafeAreaView style={[StyleSheet.absoluteFill, styles.cameraOverlay]} edges={['top', 'bottom']}>
          <View style={styles.cameraHeader}>
            <BotonMenu claro style={{ position: 'absolute', left: 16, top: 16 }} />
            <Text style={styles.cameraTitle}>Escanear boleta</Text>
            <Text style={styles.cameraSubtitle}>Apunta al código QR de tu boleta o factura electrónica</Text>
          </View>

          <View style={styles.guideContainer}>
            <View style={styles.qrFrame}>
              <View style={[styles.corner, styles.cornerTL]} />
              <View style={[styles.corner, styles.cornerTR]} />
              <View style={[styles.corner, styles.cornerBL]} />
              <View style={[styles.corner, styles.cornerBR]} />
              <Text style={styles.guideText}>Código QR aquí</Text>
            </View>
          </View>

          <View style={styles.captureArea}>
            <View style={styles.captureTipRow}>
              <IcoLightbulb />
              <Text style={styles.captureTip}>La lectura es automática al enfocar el QR</Text>
            </View>
            <TouchableOpacity onPress={() => setState('manual')} activeOpacity={0.8}>
              <Text style={styles.manualLink}>¿Sin QR? Ingresar los datos a mano</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    )
  }

  // Estado: resultado / confirmación
  const puntos = boleta ? calcularPuntos(boleta.total, puntosPorSol) : 0
  return (
    <SafeAreaView style={styles.resultContainer} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.resultContent} keyboardShouldPersistTaps="handled">
        <View style={styles.resultHeader}>
          <View style={styles.successBadge}>
            <IcoCheckCircle />
          </View>
          <Text style={styles.resultTitle}>{boleta ? nombreTipo(boleta.tipo) : 'Comprobante'} leída</Text>
          <Text style={styles.resultSubtitle}>Confirma los datos y elige el combustible</Text>
        </View>

        <View style={styles.boletaCard}>
          <View style={styles.boletaHeader}>
            <Text style={styles.boletaGrifo}>{boleta?.serie}-{boleta?.numero}</Text>
            <Text style={styles.boletaFecha}>{boleta?.fecha}</Text>
          </View>
          <View style={styles.boletaDivider} />
          <View style={styles.boletaRow}>
            <Text style={styles.boletaLabel}>RUC del grifo</Text>
            <Text style={styles.boletaValue}>{boleta?.ruc}</Text>
          </View>
          <View style={styles.boletaRow}>
            <Text style={styles.boletaLabel}>Grifo</Text>
            <Text style={styles.boletaValue} numberOfLines={1}>{grifoCercano?.nombre ?? 'No detectado'}</Text>
          </View>
          <View style={styles.boletaRow}>
            <Text style={styles.boletaLabel}>Monto total</Text>
            <Text style={styles.boletaValueBig}>S/ {boleta?.total.toFixed(2)}</Text>
          </View>

          <Text style={[styles.boletaLabel, { marginTop: 4, marginBottom: 8 }]}>Combustible</Text>
          <View style={styles.chips}>
            {opcionesComb.map(c => (
              <TouchableOpacity key={c.id} onPress={() => setCombustible(c.id)} style={[styles.chip, combustible === c.id && styles.chipActivo]}>
                <Text style={[styles.chipText, combustible === c.id && styles.chipTextActivo]}>{c.nombre}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.boletaLabel, { marginTop: 12, marginBottom: 6 }]}>Litros cargados (opcional)</Text>
          <TextInput
            style={styles.input}
            value={litros}
            onChangeText={setLitros}
            keyboardType="decimal-pad"
            placeholder="Ej. 30"
            placeholderTextColor={Colors.textMuted}
          />

          <View style={styles.puntosCard}>
            <Text style={styles.puntosLabel}>Puntos a acreditar</Text>
            <Text style={styles.puntosValue}>+{puntos} pts</Text>
          </View>
          <Text style={styles.reglaText}>1 punto por cada S/ 1 del total</Text>
        </View>

        <View style={styles.resultActions}>
          <Button label="Volver a escanear" onPress={handleReset} variant="outline" fullWidth />
        </View>
      </ScrollView>
      {/* Botón fijo abajo para que siempre se vea */}
      <View style={styles.barraConfirmar}>
        <Button
          label={combustible ? `Sumar ${puntos} puntos a mi cuenta` : 'Elige el combustible para continuar'}
          onPress={handleConfirm}
          fullWidth
          style={!combustible ? { opacity: 0.6 } : undefined}
        />
      </View>
    </SafeAreaView>
  )
}

const CORNER_SIZE = 24
const CORNER_THICKNESS = 3

const styles = StyleSheet.create({
  barraConfirmar: { padding: 16, borderTopWidth: 1, borderTopColor: Colors.border, backgroundColor: Colors.white },
  loadingContainer: { flex: 1, backgroundColor: Colors.navy },
  permissionContainer: { flex: 1, backgroundColor: Colors.white },
  permissionContent: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  permissionIconBox: { marginBottom: 24, alignItems: 'center', justifyContent: 'center', width: 96, height: 96, borderRadius: 28, backgroundColor: '#EEF2FF' },
  permissionTitle: { fontSize: 24, fontWeight: '800', color: Colors.textPrimary, textAlign: 'center', marginBottom: 12 },
  permissionDesc: { fontSize: 15, color: Colors.textSecondary, textAlign: 'center', lineHeight: 22, marginBottom: 32 },
  permissionBtn: {},
  cameraContainer: { flex: 1 },
  cameraOverlay: { justifyContent: 'space-between' },
  cameraHeader: { backgroundColor: 'rgba(4,30,66,0.8)', paddingHorizontal: 24, paddingVertical: 20, alignItems: 'center' },
  cameraTitle: { fontSize: 18, fontWeight: '700', color: Colors.white },
  cameraSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 4 },
  guideContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  guideFrame: { width: 300, height: 180, alignItems: 'center', justifyContent: 'center' },
  corner: { position: 'absolute', width: CORNER_SIZE, height: CORNER_SIZE, borderColor: Colors.orange },
  cornerTL: { top: 0, left: 0, borderTopWidth: CORNER_THICKNESS, borderLeftWidth: CORNER_THICKNESS, borderTopLeftRadius: 4 },
  cornerTR: { top: 0, right: 0, borderTopWidth: CORNER_THICKNESS, borderRightWidth: CORNER_THICKNESS, borderTopRightRadius: 4 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: CORNER_THICKNESS, borderLeftWidth: CORNER_THICKNESS, borderBottomLeftRadius: 4 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: CORNER_THICKNESS, borderRightWidth: CORNER_THICKNESS, borderBottomRightRadius: 4 },
  guideText: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontWeight: '500', backgroundColor: 'rgba(0,0,0,0.4)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  captureArea: { backgroundColor: 'rgba(4,30,66,0.8)', paddingVertical: 32, alignItems: 'center' },
  captureTipRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 20 },
  captureTip: { fontSize: 12, color: 'rgba(255,255,255,0.7)' },
  captureBtn: { width: 72, height: 72, borderRadius: 36, backgroundColor: Colors.orange, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(255,255,255,0.5)', shadowColor: Colors.orange, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.5, shadowRadius: 10, elevation: 8 },
  captureBtnInner: { width: 56, height: 56, borderRadius: 28, backgroundColor: Colors.white, opacity: 0.2 },
  processingContainer: { flex: 1, backgroundColor: Colors.navy, alignItems: 'center', justifyContent: 'center' },
  processingTitle: { fontSize: 22, fontWeight: '700', color: Colors.white, marginTop: 24 },
  processingSubtitle: { fontSize: 14, color: 'rgba(255,255,255,0.6)', marginTop: 8 },
  processingDots: { flexDirection: 'row', gap: 8, marginTop: 24 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.3)' },
  dotActive: { backgroundColor: Colors.orange },
  resultContainer: { flex: 1, backgroundColor: Colors.surface },
  resultContent: { flex: 1, padding: 20 },
  resultHeader: { alignItems: 'center', marginBottom: 24 },
  successBadge: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center', marginBottom: 16 },
  resultTitle: { fontSize: 24, fontWeight: '800', color: Colors.textPrimary, marginBottom: 6 },
  resultSubtitle: { fontSize: 14, color: Colors.textSecondary },
  boletaCard: { backgroundColor: Colors.white, borderRadius: 20, padding: 20, borderWidth: 1.5, borderColor: Colors.border, marginBottom: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.08, shadowRadius: 12, elevation: 4 },
  boletaHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 },
  boletaGrifo: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary, flex: 1 },
  boletaFecha: { fontSize: 13, color: Colors.textSecondary, marginLeft: 8 },
  boletaDivider: { height: 1, backgroundColor: Colors.border, marginBottom: 16 },
  boletaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  boletaLabel: { fontSize: 14, color: Colors.textSecondary },
  boletaValue: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  boletaValueBig: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  puntosCard: { backgroundColor: '#FFF3E0', borderRadius: 12, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, borderWidth: 1, borderColor: '#FFE0B2' },
  puntosLabel: { fontSize: 14, fontWeight: '600', color: Colors.textPrimary },
  puntosValue: { fontSize: 22, fontWeight: '800', color: Colors.orange },
  resultActions: { gap: 12 },
  confirmBtn: { marginBottom: 0 },
  qrFrame: { width: 240, height: 240, alignItems: 'center', justifyContent: 'center' },
  manualLink: { color: Colors.white, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline' },
  manualLinkDark: { color: Colors.navy, fontSize: 14, fontWeight: '700', textDecorationLine: 'underline', textAlign: 'center' },
  inputLabel: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary, marginBottom: 6 },
  input: { backgroundColor: Colors.white, borderWidth: 1.5, borderColor: Colors.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, color: Colors.textPrimary },
  errorText: { color: '#DC2626', fontSize: 13, marginBottom: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1.5, borderColor: Colors.border, backgroundColor: Colors.white },
  chipActivo: { backgroundColor: Colors.orange, borderColor: Colors.orange },
  chipText: { fontSize: 13, fontWeight: '600', color: Colors.textSecondary },
  chipTextActivo: { color: Colors.white },
  reglaText: { fontSize: 11, color: Colors.textMuted, textAlign: 'center', marginTop: 8 },
})
