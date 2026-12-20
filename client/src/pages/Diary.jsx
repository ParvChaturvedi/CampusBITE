import { Notebook } from 'lucide-react'
import { Link } from 'react-router-dom'
import Preview from '../components/common/Preview'

export default function Diary() {
  return (
    <Preview
      icon={Notebook}
      title="Meal diary"
      description="Your logged meals will appear here."
    >
      <Link to="/home">Back home</Link>
    </Preview>
  )
}
