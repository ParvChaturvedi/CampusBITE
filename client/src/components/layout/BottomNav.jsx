import { NavLink } from 'react-router-dom'
import { tabs } from './tabs'

export default function BottomNav() {
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 mx-auto grid max-w-md grid-cols-5 border-t border-gray-100 bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_18px_#24253008]">
      {tabs.map(({ path, label, icon: Icon }) => (
        <NavLink key={path} to={path}
          className="group flex h-19 flex-col items-center justify-center gap-1 text-xs font-medium text-gray-600 hover:bg-orange-50 focus-visible:outline-2 focus-visible:-outline-offset-2 aria-[current=page]:font-bold aria-[current=page]:text-orange-800">
          <span className="rounded-full px-4 py-1 group-aria-[current=page]:bg-orange-100">
            <Icon size={22} aria-hidden="true" />
          </span>
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
