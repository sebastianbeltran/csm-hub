import { useState } from 'react'
import { format, parseISO, addDays, startOfWeek } from 'date-fns'
import { es } from 'date-fns/locale'
import { CalendarRange, Plus, Trash2, CheckCircle } from 'lucide-react'
import { schoolTerms } from '../lib/terms'

const fmt = (d) => format(parseISO(d), "d 'de' MMMM yyyy", { locale: es })
const nextMonday = () => format(addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), 7), 'yyyy-MM-dd')

// Admin → "Trimestres": marcar que empieza un trimestre nuevo.
// Desde esa fecha el Plan Semanal vuelve a Semana 1 y los PDF solo incluyen ese trimestre.
export default function TermsAdmin({ terms, onAdd, onDelete, schoolName }) {
  const list    = schoolTerms(terms, terms[0]?.school_id)
  const today   = format(new Date(), 'yyyy-MM-dd')
  const current = [...list].reverse().find(t => t.start_date <= today) ?? null

  const year = new Date().getFullYear()
  const [name,  setName]  = useState(`Trimestre ${Math.min(list.filter(t => t.start_date.startsWith(String(year))).length + 1, 3)} · ${year}`)
  const [start, setStart] = useState(nextMonday())
  const [busy,  setBusy]  = useState(false)
  const [error, setError] = useState(null)
  const [flash, setFlash] = useState(null)

  const submit = async () => {
    if (!name.trim() || !start) { setError('Escribe el nombre y la fecha de inicio'); return }
    setBusy(true); setError(null)
    const res = await onAdd({ name: name.trim(), startDate: start })
    setBusy(false)
    if (res !== true) { setError(res); return }
    setFlash(`${name.trim()} empieza el ${fmt(start)}`)
    setTimeout(() => setFlash(null), 4000)
  }

  const remove = async (t) => {
    if (!window.confirm(`¿Eliminar "${t.name}"? Los planes no se borran; solo cambia la numeración de semanas.`)) return
    await onDelete(t.id)
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div>
          <div className="flex items-center gap-2">
            <CalendarRange size={15} className="text-green-700" />
            <h3 className="font-semibold text-slate-800 text-sm">Nuevo trimestre{schoolName ? ` · ${schoolName}` : ''}</h3>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Desde la fecha de inicio, el Plan Semanal arranca otra vez en la Semana 1 y las descargas solo incluyen ese trimestre.
            Los planes anteriores no se borran: quedan guardados en su trimestre.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-[1fr_200px_auto] items-end">
          <label className="block">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Nombre</span>
            <input value={name} onChange={e => setName(e.target.value)}
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30" />
          </label>
          <label className="block">
            <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Empieza el</span>
            <input type="date" value={start} onChange={e => setStart(e.target.value)}
              className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-green-500/30" />
          </label>
          <button onClick={submit} disabled={busy}
            className="inline-flex items-center justify-center gap-1.5 bg-green-700 text-white rounded-xl px-4 py-2 text-sm font-semibold hover:bg-green-800 disabled:opacity-50">
            <Plus size={14} /> {busy ? 'Guardando…' : 'Iniciar trimestre'}
          </button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {flash && <p className="text-sm text-green-700 flex items-center gap-1.5"><CheckCircle size={14} /> {flash}</p>}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-100 text-xs font-bold text-slate-400 uppercase tracking-wider">Trimestres</div>
        {list.length === 0 && (
          <p className="px-5 py-8 text-center text-sm text-slate-400">
            Aún no hay trimestres. Mientras tanto el Plan Semanal muestra las semanas sin numerar.
          </p>
        )}
        {[...list].reverse().map(t => (
          <div key={t.id} className="px-5 py-3 flex items-center gap-3 border-b border-slate-50 last:border-0">
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-800">
                {t.name}
                {current?.id === t.id && <span className="ml-2 text-[10px] font-bold bg-green-100 text-green-700 px-2 py-0.5 rounded-full">ACTUAL</span>}
                {t.start_date > today && <span className="ml-2 text-[10px] font-bold bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full">PRÓXIMO</span>}
              </p>
              <p className="text-xs text-slate-400">
                Desde el {fmt(t.start_date)}{t.end_date ? ` hasta el ${fmt(t.end_date)}` : ''}
              </p>
            </div>
            <button onClick={() => remove(t)} title="Eliminar"
              className="p-2 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
              <Trash2 size={14} />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
