import ApiStatus from './ApiStatus'
import { useApp } from '../../store/useApp'
import { Utensils } from 'lucide-react'
import { Outlet } from 'react-router-dom'
import BottomNav from './BottomNav'

export default function AppShell() {
  const user = useApp(state => state.user)
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-white pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom))] shadow-sm">
      <header className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
        <span className="rounded-xl bg-swiggy p-2 text-white">
          <Utensils size={20} aria-hidden="true" />
        </span>
        <span className="text-xl font-black tracking-tight">Swiggy <span className="text-orange-600">Fit</span></span>
        <ApiStatus />
      </header>
      <main className="grid flex-1 place-items-center px-6 py-10 text-center" aria-live="polite">
        <Outlet />
      </main>
      {user && <BottomNav />}
    </div>
  )
}

