import { Utensils } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import Preview from '../components/common/Preview'

export default function MealDetail() {
  const { id } = useParams()
  return (
    <Preview
      icon={Utensils}
      title="Meal details"
      description={`Meal reference: ${id}`}
    >
      <Link to="/cart">View cart</Link>
    </Preview>
  )
}
