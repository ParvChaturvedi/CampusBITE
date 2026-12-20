import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export const useApp = create(persist(
  (set) => ({
    user: null,
    setUser: (user) => set({ user }),
  }),
  { name: 'swiggy-fit', partialize: ({ user }) => ({ user }) },
))
