import { useEffect } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import AppShell from './components/layout/AppShell'
import { useApp } from './store/useApp'
import Splash from './pages/Splash'
import Onboarding from './pages/Onboarding'
import Roadmap from './pages/Roadmap'
import Dashboard from './pages/Dashboard'
import Discover from './pages/Discover'
import MealDetail from './pages/MealDetail'
import Cart from './pages/Cart'
import Payment from './pages/Payment'
import Diary from './pages/Diary'
import Together from './pages/Together'
import League from './pages/League'

function RequireUser() {
  const { connected, profile } = useApp()
  if (!connected) return <Navigate to="/" replace />
  return profile ? <Outlet /> : <Navigate to="/onboarding" replace />
}

export default function App() {
  const { connected, error, checkSession } = useApp()
  useEffect(() => { checkSession() }, [checkSession])
  if (error) return <main className="p-8 text-center">Cannot reach Express. <button className="underline" onClick={checkSession}>Retry</button></main>
  if (connected === null) return <p className="p-8 text-center">Checking connection…</p>
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Splash />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/roadmap" element={<Roadmap />} />
          <Route element={<RequireUser />}>
            <Route path="/home" element={<Dashboard />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/meal/:id" element={<MealDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/payment" element={<Payment />} />
            <Route path="/diary" element={<Diary />} />
            <Route path="/together" element={<Together />} />
            <Route path="/league" element={<League />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
