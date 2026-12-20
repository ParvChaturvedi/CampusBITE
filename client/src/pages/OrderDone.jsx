import { Receipt } from 'lucide-react'
import { Link } from 'react-router-dom'
import Preview from '../components/common/Preview'

export default function OrderDone() {
  return (
    <Preview
      icon={Receipt}
      title="Demo order"
      description="This is a confirmation preview. No order was placed."
    >
      <Link to="/diary">View diary</Link>
    </Preview>
  )
}
