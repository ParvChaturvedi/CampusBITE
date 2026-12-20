import { Salad } from 'lucide-react'
import { Link } from 'react-router-dom'
import Preview from '../components/common/Preview'

export default function Dashboard() {
  return (
    <Preview
      icon={Salad}
      title="Home"
      description="Your meal recommendations will appear here."
    >
      <Link to="/diary">Meal diary</Link>
      <Link to="/roadmap">Roadmap</Link>
    </Preview>
  )
}
