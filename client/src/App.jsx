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
import OrderDone from './pages/OrderDone'
import Diary from './pages/Diary'
import Together from './pages/Together'
import League from './pages/League'

function RequireUser() {
  const user = useApp(state => state.user)
  return user ? <Outlet /> : <Navigate to="/" replace />
}

export default function App() {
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
            <Route path="/order-done" element={<OrderDone />} />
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
