import { Salad } from 'lucide-react'
import { Link, Navigate } from 'react-router-dom'
import { useApp } from '../store/useApp'
import Preview from '../components/common/Preview'

export default function Splash() {
  const user = useApp(state => state.connected)
  if (user) return <Navigate to="/home" replace />
  return (
    <Preview
      icon={Salad}
      title="Fitness Mode"
      description="Discover meals that fit your goals and budget."
    >
      <Link to="/onboarding">Get started</Link>
      {location.search.includes("auth=failed") && <p role="alert">Sign-in was cancelled or failed. Try again.</p>}
    </Preview>
  )
}
