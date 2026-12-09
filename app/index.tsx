import React, { useEffect } from 'react'
import { View, ActivityIndicator } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuthStore } from '../src/store/auth.store'
import { Colors } from '../src/constants/colors'
import { rutaInicial } from '../src/utils/rutaInicial'

export default function Index() {
  const router = useRouter()
  const { isAuthenticated, isLoading, user } = useAuthStore()

  useEffect(() => {
    if (isLoading) return
    if (!isAuthenticated) {
      router.replace('/(auth)/login')
    } else {
      router.replace(rutaInicial(user) as never)
    }
  }, [isAuthenticated, isLoading, user, router])

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.navy }}>
      <ActivityIndicator size="large" color={Colors.orange} />
    </View>
  )
}
