export const goalLabels = { muscle: 'Muscle gain', weight: 'Weight management', balanced: 'Balanced eating' }
export const diets = { veg: 'Vegetarian', mixed: 'Veg & non-veg', egg: 'Vegetarian + eggs' }
export const allergens = {
  Milk: ['milk', 'dairy', 'curd', 'yogurt', 'paneer', 'cheese', 'ghee', 'butter', 'cream', 'malai', 'makhani', 'raita'],
  Eggs: ['egg', 'eggs', 'omelette', 'omelet', 'anda'],
  Peanuts: ['peanut', 'peanuts', 'groundnut', 'groundnuts', 'moongphali'],
  'Tree nuts': ['nuts', 'cashew', 'cashews', 'kaju', 'almond', 'almonds', 'badam', 'pista', 'walnut', 'pistachio'],
  Wheat: ['wheat', 'atta', 'maida', 'naan', 'paratha', 'roti', 'bread', 'pasta', 'pizza', 'chapati'],
  Soy: ['soy', 'soya', 'tofu', 'soybean'],
  Fish: ['fish', 'salmon', 'tuna', 'rohu'],
  Shellfish: ['shrimp', 'prawn', 'prawns', 'crab', 'lobster'],
  Sesame: ['sesame', 'til', 'tahini'],
}
const meat = ['chicken', 'mutton', 'beef', 'pork', 'keema', 'bacon', 'ham', 'lamb', 'meat', 'pepperoni', 'murgh', 'sausage', 'seafood', ...allergens.Fish, ...allergens.Shellfish]
const clean = s => s.toLowerCase().replace(/[^\p{L}\p{M}\d]+/gu, ' ').trim()
export function allowed(meal, p) {
  return meal.available !== false && meal.priceInr > 0 && meal.priceInr <= p.budget && fitsDiet(meal, p)
}

function fitsDiet(meal, p) {
  const title = ' ' + clean(meal.name) + ' '
  const has = word => title.includes(' ' + clean(word) + ' ')
  const mentionsEgg = allergens.Eggs.some(has)
  if (p.diet !== 'mixed' && (meat.some(has) || (meal.veg !== true && !(p.diet === 'egg' && mentionsEgg)))) return false
  if (p.diet === 'veg' && mentionsEgg) return false
  const ingredients = ' ' + [title.trim(), ...(meal.ingredients ?? []).map(clean)].join(' ') + ' '
  return ![...p.dislikes, ...p.allergies.flatMap(a => allergens[a] ?? [a])]
    .some(word => {
      const term = clean(word)
      if (!term) return false
      const singular = term.length > 3 && term.endsWith('s') ? term.slice(0, -1) : term
      return ingredients.includes(' ' + singular + ' ') || ingredients.includes(' ' + singular + 's ')
    })
}

// Search terms only. Prices, availability and dish details come from the live menu.
export function homeQueries(p) {
  const affordable = p.budget <= 150
  const choices = {
    balanced: affordable ? ['Khichdi', 'Dal rice', 'Thali'] : ['Thali', 'Rice bowl', 'Khichdi'],
    muscle: affordable
      ? ['Egg bhurji', 'Chana masala', 'Dal', 'Paneer bhurji']
      : ['Tandoori chicken', 'Egg bhurji', 'Paneer tikka', 'Chana masala', 'Dal'],
    weight: affordable ? ['Idli', 'Soup', 'Salad'] : ['Salad', 'Soup', 'Idli'],
  }
  const snacks = {
    balanced: ['Dhokla', 'Poha', 'Idli'],
    muscle: ['Sprouts chaat', 'Moong dal chilla', 'Dhokla'],
    weight: ['Fruit bowl', 'Sprouts chaat', 'Dhokla'],
  }
  const suitable = name => fitsDiet({
    name, veg: !['Tandoori chicken', 'Egg bhurji'].includes(name),
  }, p)
  const meals = [...new Set([...choices[p.goal], 'Rajma rice', 'Dosa', 'Meals'])].filter(suitable).slice(0, 2)
  const snack = snacks[p.goal].find(suitable)
  return { meals, snack }
}

export function suggestionFor(p) {
  return homeQueries(p).meals[0] ?? ''
}

export function personalize(meals, p) {
  return meals.filter(m => allowed(m, p)).map(meal => {
    const n = meal.nutrition
    let priority = 0
    const reasons = []
    if (n) {
      const portion = Boolean(n.grams)
      const scale = 100 / (n.grams || 100)
      const protein = n.protein * scale
      const kcal = n.kcal * scale
      if (p.goal === 'muscle') {
        priority = n.value != null ? 2 + n.value / (10 + n.value) : 1 + protein / (20 + protein)
        reasons.push(n.value != null ? n.value.toFixed(1) + ' g protein per ₹100' : protein.toFixed(1) + ' g protein per 100 g')
      } else if (p.goal === 'weight') {
        priority = 1 + 200 / (200 + kcal)
        reasons.push(Math.round(kcal) + ' kcal per 100 g')
      } else {
        const macros = [4 * n.protein, 4 * n.carbs, 9 * n.fat]
        const sum = macros.reduce((a,b) => a+b, 0)
        priority = 1 + (sum ? 1 - (Math.max(...macros) - Math.min(...macros)) / sum : 0)
        reasons.push(sum ? Math.round(100 * macros[0] / sum) + '% of macro energy from protein · ranked by even split' : 'Macro split unavailable')
      }
      if (p.kcal || p.protein) {
        if (portion && !meal.customizable) {
          for (const [target, met, label] of [[p.kcal, n.kcal <= p.kcal, 'calorie limit'], [p.protein, n.protein >= p.protein, 'protein minimum']]) {
            if (!target) continue
            priority += met ? 4 : -4
            reasons.push((met ? 'Meets ' : 'Misses ') + label)
          }
        } else reasons.push('Portion targets unverified')
      }
    } else reasons.push('Within budget only · nutrition unranked')
    return { ...meal, priority, reason: reasons.join(' · ') }
  }).sort((a,b) => b.priority - a.priority || a.priceInr - b.priceInr)
}
