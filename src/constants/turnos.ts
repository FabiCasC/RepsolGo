/** Turnos de trabajo del operario */
export const TURNOS = {
  manana: { label: 'Mañana', horario: '06:00 – 14:00' },
  tarde: { label: 'Tarde', horario: '14:00 – 22:00' },
  noche: { label: 'Noche', horario: '22:00 – 06:00' },
} as const
export type TurnoId = keyof typeof TURNOS
