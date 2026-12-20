import { health } from './mockData'

export async function getHealth() {
  await new Promise(resolve => setTimeout(resolve, 300))
  return { ...health }
}
