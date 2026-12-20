import { ShoppingBag } from 'lucide-react'
import { Link } from 'react-router-dom'
import Preview from '../components/common/Preview'

export default function Cart() {
  return (
    <Preview
      icon={ShoppingBag}
      title="Cart"
      description="Your selected meals will appear here."
    >
      <Link to="/order-done">Preview demo order</Link>
    </Preview>
  )
}
