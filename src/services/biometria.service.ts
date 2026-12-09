import * as SecureStore from 'expo-secure-store'
import * as LocalAuthentication from 'expo-local-authentication'

const KEY_ACTIVA = 'repsolgo_bio_activa'
const KEY_CREDENCIALES = 'repsolgo_bio_credenciales'

// La contraseña del último inicio de sesión se guarda solo en memoria (nunca en disco)
// hasta que el usuario active la biometría; ahí pasa al almacenamiento cifrado.
let passwordSesion: { email: string; password: string } | null = null

export const BiometriaService = {
  recordarSesion(email: string, password: string) {
    passwordSesion = { email, password }
  },

  olvidarSesion() {
    passwordSesion = null
  },

  async disponible(): Promise<boolean> {
    const hardware = await LocalAuthentication.hasHardwareAsync()
    const registrada = await LocalAuthentication.isEnrolledAsync()
    return hardware && registrada
  },

  async estaActiva(): Promise<boolean> {
    const activa = await SecureStore.getItemAsync(KEY_ACTIVA)
    const cred = await SecureStore.getItemAsync(KEY_CREDENCIALES)
    return activa === '1' && !!cred
  },

  /** Activa el acceso biométrico. Devuelve false si no hay contraseña de esta sesión para vincular. */
  async activar(): Promise<boolean> {
    if (!passwordSesion) return false
    await SecureStore.setItemAsync(KEY_CREDENCIALES, JSON.stringify(passwordSesion))
    await SecureStore.setItemAsync(KEY_ACTIVA, '1')
    return true
  },

  async desactivar(): Promise<void> {
    await SecureStore.deleteItemAsync(KEY_CREDENCIALES)
    await SecureStore.deleteItemAsync(KEY_ACTIVA)
  },

  /** Solo verifica la huella o el rostro, sin leer credenciales. */
  async autenticarSoloHuella(): Promise<boolean> {
    const res = await LocalAuthentication.authenticateAsync({ promptMessage: 'Confirma tu identidad' })
    return res.success
  },

  /** Pide la huella o el rostro y, si es correcto, devuelve las credenciales guardadas. */
  async autenticar(): Promise<{ email: string; password: string } | null> {
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'Ingresa con tu huella o rostro',
      cancelLabel: 'Usar contraseña',
    })
    if (!res.success) return null
    const cred = await SecureStore.getItemAsync(KEY_CREDENCIALES)
    return cred ? JSON.parse(cred) : null
  },
}
