export function validProfile(p) {
  const text = s => typeof s === 'string' && s.trim().length > 0 && s.length <= 40
  const list = a => Array.isArray(a) && a.length <= 20 && a.every(text)
  const target = n => n === null || (Number.isSafeInteger(n) && n > 0)
  return p && text(p.name) && ['muscle', 'weight', 'balanced'].includes(p.goal) &&
    ['veg', 'mixed', 'egg'].includes(p.diet) && list(p.allergies) && list(p.dislikes) &&
    Number.isInteger(p.budget) && p.budget >= 80 && p.budget <= 300 &&
    target(p.kcal) && target(p.protein)
}
