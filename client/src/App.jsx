import { useEffect } from 'react'
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import AppShell from './components/layout/AppShell'
import { useApp } from './store/useApp'
import Splash from './pages/Splash'
import Onboarding from './pages/Onboarding'
import Dashboard from './pages/Dashboard'
import Discover from './pages/Discover'
import MealDetail from './pages/MealDetail'
import Cart from './pages/Cart'
import Payment from './pages/Payment'
import Orders from './pages/Orders'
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
  if (error) return <main role="alert" className="mx-auto max-w-md p-8 text-center">Swiggy Fit couldn’t connect. Check your internet connection and <button className="font-bold text-orange-800 underline" onClick={checkSession}>try again</button>.</main>
  if (connected === null) return <p className="p-8 text-center">Checking connection…</p>
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Splash />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route element={<RequireUser />}>
            <Route path="/home" element={<Dashboard />} />
            <Route path="/discover" element={<Discover />} />
            <Route path="/meal/:id" element={<MealDetail />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/payment" element={<Payment />} />
            <Route path="/orders" element={<Orders />} />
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
