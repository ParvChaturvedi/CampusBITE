import { useApp } from '../../store/useApp'
import { Utensils } from 'lucide-react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import BottomNav from './BottomNav'
import { TogetherPrompt } from '../../pages/Together'

export default function AppShell() {
  const user = useApp(state => state.connected)
  const profile = useApp(state => state.profile)
  const onboarding = useLocation().pathname === '/onboarding'
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col bg-white pt-[env(safe-area-inset-top)] pb-[calc(5rem+env(safe-area-inset-bottom))] shadow-sm">
      <header className="flex items-center gap-2 border-b border-gray-100 px-5 py-4">
        <span className="rounded-xl bg-swiggy p-2 text-white">
          <Utensils size={20} aria-hidden="true" />
        </span>
        <span className="text-xl font-black tracking-tight">Swiggy <span className="text-orange-600">Fit</span></span>
        {user && profile && <Link to="/cart" className="ml-auto rounded-xl bg-orange-50 px-3 py-2 text-sm font-bold text-orange-900">Cart</Link>}
        {user && <form method="post" action="/api/swiggy/disconnect" className="ml-auto"><button className="cursor-pointer text-sm font-semibold text-orange-800">Disconnect</button></form>}
      </header>
      <main className="grid grid-cols-1 flex-1 place-items-center px-6 py-10 text-center" aria-live="polite">
        <Outlet />
      </main>
      {user && !onboarding && <BottomNav />}
      {user && profile && <TogetherPrompt />}
    </div>
  )
}
