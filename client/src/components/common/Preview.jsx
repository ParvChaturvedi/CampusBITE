export default function Preview({ icon: Icon, title, children, description }) {
  return (
    <section className="max-w-full">
      <div className="mx-auto mb-7 grid size-24 place-items-center rounded-full bg-orange-100 text-orange-600 ring-12 ring-orange-50">
        <Icon size={48} strokeWidth={1.65} aria-hidden="true" />
      </div>
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
      <p className="mx-auto mt-2 max-w-64 text-sm leading-6 text-gray-600 [overflow-wrap:anywhere]">{description}</p>
      {children && (
        <div className="mt-6 flex flex-col items-center gap-2 text-sm font-semibold text-orange-800 *:cursor-pointer *:rounded-xl *:px-6 *:py-3 *:first:bg-swiggy *:first:text-gray-950">
          {children}
        </div>
      )}
    </section>
  )
}
