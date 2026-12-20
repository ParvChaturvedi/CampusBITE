import { Compass } from 'lucide-react'
import { Link } from 'react-router-dom'
import Preview from '../components/common/Preview'

export default function Discover() {
  return (
    <Preview
      icon={Compass}
      title="Discover"
      description="Find meals that fit your goals and budget."
    >
      <Link to="/meal/demo">Preview a meal</Link>
    </Preview>
  )
}
