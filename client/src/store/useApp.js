import { create } from 'zustand'
import { api } from '../api'

export const useApp = create(set => ({
  connected: null,
  profile: null,
  recent: null,
  remember: recent => set({ recent }),
  async saveProfile(input) {
    const profile = await api.saveProfile(input)
    set({ profile })
  },
  error: false,
  async checkSession() {
    set({ error: false })
    try {
      const { connected, profile, pendingPayment } = await api.status()
      set({ connected, profile, pendingPayment })
    } catch {
      set({ error: true })
    }
  },
}))
