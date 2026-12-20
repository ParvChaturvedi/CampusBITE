import { Map } from 'lucide-react'
import { Link } from 'react-router-dom'
import Preview from '../components/common/Preview'

export default function Roadmap() {
  return (
    <Preview
      icon={Map}
      title="Roadmap"
      description="Upcoming Swiggy Fit features will appear here."
    >
      <Link to="/">Back to Swiggy Fit</Link>
    </Preview>
  )
}
