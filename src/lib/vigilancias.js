import { useState, useEffect } from 'react'
import staticData from '../data/vigilancias.json'
import { supabase, missingConfig } from './supabase'

// Las vigilancias guardan NOMBRES (texto del Excel), no usuarios. Para saber cuáles
// son de un docente se compara su nombre con el del Excel (sin tildes ni mayúsculas).

export const DAY_KEYS = [null, 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', null]   // por getDay()

export const findWeekEntry = (list, dateStr) =>
  (list || []).find(w => w.start <= dateStr && dateStr <= w.end) || null

// Datos de vigilancias: primero los de la escuela (main_<slug>), si no 'main', si no el JSON
export function useViglanciasData(slug = null) {
  const [data, setData] = useState(staticData)
  useEffect(() => {
    if (missingConfig) return
    const ids = slug ? [`main_${slug}`, 'main'] : ['main']
    supabase.from('vigilancias_config').select('id, data').in('id', ids)
      .then(({ data: rows }) => {
        const pick = (rows || []).find(r => r.id === `main_${slug}`) ?? (rows || []).find(r => r.id === 'main')
        if (pick?.data?.vigilancias) setData(pick.data)
      })
  }, [slug])
  return data
}

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-zñ\s]/g, ' ').split(/\s+/).filter(Boolean)

// "Sebastián Beltrán" (Excel) ↔ "Juan Sebastián Beltrán" (perfil): todas las palabras del Excel
// deben estar en el nombre del perfil
export function nameMatches(excelName, fullName) {
  const a = norm(excelName), b = new Set(norm(fullName))
  return a.length >= 2 && a.every(w => b.has(w))
}

// Vigilancias de una persona en una fecha: [{ section, spot, slot, label }]
export function vigilanciasFor(data, dateStr, fullName) {
  if (!data || !dateStr || !fullName) return []
  const dayKey = DAY_KEYS[new Date(dateStr + 'T12:00:00').getDay()]
  if (!dayKey) return []
  const out = []
  for (const v of data.vigilancias || []) {
    if (nameMatches(v[dayKey], fullName)) {
      out.push({ section: v.section, spot: v.spot, slot: v.slot || '', name: v[dayKey] })
    }
  }
  const carros = findWeekEntry(data.carros, dateStr)
  if (carros && nameMatches(carros[dayKey], fullName)) out.push({ section: 'CARROS', spot: 'Carros', slot: '', name: carros[dayKey] })
  const rutas = findWeekEntry(data.rutas, dateStr)
  if (rutas && nameMatches(rutas[dayKey], fullName)) out.push({ section: 'RUTAS', spot: 'Rutas', slot: '', name: rutas[dayKey] })
  return out.map(v => ({ ...v, label: vigilanciaLabel(v) }))
}

export const vigilanciaLabel = (v) => {
  const sec = { DESCANSO: 'Descanso', ALMUERZO: 'Almuerzo', CARROS: 'Carros', RUTAS: 'Rutas' }[v.section] ?? v.section
  return v.section === 'CARROS' || v.section === 'RUTAS' ? `Vigilancia · ${sec}` : `Vigilancia ${sec} · ${v.spot}`
}

// "9:35 - 10:05" → ['9:35', '10:05']
export const vigilanciaTimes = (slot) => {
  const m = String(slot || '').match(/(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})/)
  return m ? [m[1], m[2]] : [null, null]
}
