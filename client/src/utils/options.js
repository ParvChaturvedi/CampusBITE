const str = v => v == null ? '' : String(v)
const groupId = g => str(g.groupId ?? g.group_id)
const price = (v, unit) => Number.isFinite(v.price) && v.price >= 0 ? v.price / unit : null

export function menuOptions(item, unit) {
  const modern = item.variantsV2?.length > 0
  const groups = modern ? item.variantsV2 : Object.entries(Object.groupBy(item.variations ?? [], groupId))
    .map(([groupId, variations]) => ({ groupId, variations }))
  const variants = groups.map((g,i) => ({
    id: groupId(g), name: g.name || 'Option ' + (i+1),
    choices: (g.variations ?? []).filter(v => v.id != null && v.name && v.inStock !== 0 && v.inStock !== false)
      .map(v => ({ id:str(v.id), name:v.name, price:price(v,unit), veg:v.isVeg,
        requires:v.dependsOn && [groupId(v.dependsOn), str(v.dependsOn.variationId)] })),
  }))
  // Parent choices must appear before dependent choices.
  const sorted = []
  while (variants.length) {
    const i = variants.findIndex(g => g.choices.every(c => !c.requires || sorted.some(p => p.id === c.requires[0])))
    if (i < 0) return null
    sorted.push(...variants.splice(i,1))
  }
  if ((item.hasVariants && !sorted.length) || sorted.some(g => !g.id || !g.choices.length)) return null
  return { groups:sorted, format:modern ? 'variantsV2' : 'variants', model:item.priceModel,
    extras:Boolean(item.hasAddons || item.addons?.length),
    limits:(item.addons ?? []).map(g => ({id:groupId(g),min:g.minAddons,max:g.maxAddons,free:g.maxFreeAddons})) }
}

export function resolveVariants(options, ids, base) {
  if (!Array.isArray(ids) || ids.length !== options.groups.length) return null
  const selected = []
  for (const [i,g] of options.groups.entries()) {
    const c = g.choices.find(c => c.id === ids[i])
    if (!c || (c.requires && !selected.some(s => s.group === c.requires[0] && s.id === c.requires[1]))) return null
    selected.push({group:g.id, id:c.id, name:c.name, price:c.price})
  }
  let amount = base
  if (selected.length) {
    const prices = selected.map(c => c.price)
    amount = options.model === 'combination' ? prices.findLast(p => p != null) ?? null :
      options.model === 'additive' && !prices.includes(null) ? prices.reduce((a,b)=>a+b,base) : null
  }
  return {selected, amount}
}

export function extraGroups(rows, unit, limits = []) {
  return rows.map(g => {
    const fallback = limits.find(l => l.id === groupId(g))
    return {
    id:groupId(g), name:g.groupName || g.group_name || g.name || 'Extras',
    min:g.minAddons ?? g.min_addons ?? fallback?.min ?? 0, max:g.maxAddons ?? g.max_addons ?? fallback?.max ?? 0,
    free:g.maxFreeAddons ?? g.max_free_addons ?? fallback?.free ?? 0,
    choices:(g.choices ?? g.addons ?? []).filter(c => c.id != null && c.name && c.inStock !== 0 && c.in_stock !== false)
      .map(c => ({id:str(c.id), name:c.name, price:price(c,unit)})),
    }
  })
}

export function resolveExtras(groups, ids) {
  if (!Array.isArray(ids) || ids.length !== groups.length) return null
  const selected = []
  let amount = 0
  for (const [i,g] of groups.entries()) {
    const picks = ids[i]
    if (!g.id || !Array.isArray(picks) || picks.length < g.min || (g.max > 0 && picks.length > g.max) ||
        new Set(picks).size !== picks.length) return null
    for (const id of picks) {
      const c = g.choices.find(c => c.id === id)
      if (!c) return null
      selected.push({...c,group:g.id})
      amount = c.price == null || g.free || amount == null ? null : amount + c.price
    }
  }
  return {selected, amount}
}
