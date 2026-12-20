import * as mock from './mock'
import * as real from './real'

export const isMock = import.meta.env.VITE_USE_MOCK === 'true'
export const api = isMock ? mock : real
