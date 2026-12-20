import { UserRound } from 'lucide-react'
import { Navigate } from 'react-router-dom'
import { useApp } from '../store/useApp'
import Preview from '../components/common/Preview'

export default function Onboarding() {
  const setUser = useApp(state => state.setUser)
  const user = useApp(state => state.user)
  if (user) return <Navigate to="/home" replace />
  return (
    <Preview
      icon={UserRound}
      title="Onboarding"
      description="Try the app with a demo profile saved in this browser."
    >
      <button type="button" onClick={() => setUser({ _id: 'demo', displayName: 'Demo' })}>
        Continue with demo profile
      </button>
    </Preview>
  )
}
