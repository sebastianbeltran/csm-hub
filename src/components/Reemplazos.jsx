import { useState, useEffect, useMemo } from 'react'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { Users, X, Check, Send, RefreshCw, Eye, Clock } from 'lucide-react'
import { resolveClass, gradeColor, otherSchoolBadge, toMin } from '../lib/schoolTimetable'
import { vigilanciasFor, vigilanciaTimes } from '../lib/vigilancias'

// ─── Helpers ──────────────────────────────────────────────────────────────────

const localDateStr = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const dayIdxOf = (dateStr) => {
  const d = new Date(dateStr + 'T12:00:00').getDay()
  return d >= 1 && d <= 5 ? d - 1 : -1
}

const fmtDate = (dateStr) => {
  try { return format(parseISO(dateStr), "EEE d 'de' MMM", { locale: es }).replace(/^\w/, c => c.toUpperCase()) }
  catch { return dateStr }
}

// ¿El horario del día (de otro docente) tiene clase en ese periodo? Respeta las clases de varias horas (span).
function busyAt(daySched, slotId, slots) {
  const j = slots.findIndex(s => s.id === slotId)
  if (j < 0) return false
  return Object.entries(daySched || {}).some(([k, cell]) => {
    if (!cell || typeof cell !== 'object') return false
    const i = slots.findIndex(s => s.id === k)
    return i >= 0 && j >= i && j < i + (Number(cell.span) || 1)
  })
}

// Periodos del timbre que se cruzan con una franja horaria
const slotsOverlapping = (slots, start, end) => !start || !end ? [] :
  slots.filter(s => toMin(s.start) < toMin(end) && toMin(s.end) > toMin(start)).map(s => s.id)

// Disponibilidad de un compañero para un ítem: 'free' | 'busy' | 'unknown' (sin horario cargado)
function availability(cand, item, date, slots, vigData) {
  if (item.kind === 'vigilancia') {
    if (vigilanciasFor(vigData, date, cand.full_name).some(v => v.section === item.vigSection)) return 'busy'
    const overlap = slotsOverlapping(slots, item.timeStart, item.timeEnd)
    if (cand.has_schedule && overlap.some(id => busyAt(cand.day_schedule, id, slots))) return 'busy'
    return 'free'
  }
  if (!cand.has_schedule) return 'unknown'
  return busyAt(cand.day_schedule, item.slotId, slots) ? 'busy' : 'free'
}

const STATUS = {
  pendiente: { label: 'Esperando respuesta', cls: 'bg-amber-100 text-amber-700' },
  aceptada:  { label: 'Aceptado',            cls: 'bg-green-100 text-green-700' },
  rechazada: { label: 'Rechazado',           cls: 'bg-red-100 text-red-700' },
  cancelada: { label: 'Cancelado',           cls: 'bg-slate-100 text-slate-500' },
}

// Ítem a partir de una solicitud guardada (para volver a buscar docente)
const itemFromRequest = (r) => ({
  kind: r.kind, slotId: r.slot_id, timeStart: r.time_start, timeEnd: r.time_end, vigSection: r.vig_section,
})

// Lista de compañeros para elegir: libres primero, luego sin horario; los ocupados no se ofrecen
function CandidateSelect({ candidates, item, date, slots, vigData, value, onChange, exclude = [] }) {
  const rated = candidates
    .filter(c => !exclude.includes(c.user_id))
    .map(c => ({ ...c, av: availability(c, item, date, slots, vigData) }))
  const free    = rated.filter(c => c.av === 'free')
  const unknown = rated.filter(c => c.av === 'unknown')
  const busy    = rated.filter(c => c.av === 'busy').length
  return (
    <div>
      <select value={value || ''} onChange={e => onChange(e.target.value || null)}
        className="w-full border border-slate-200 rounded-lg px-2.5 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-green-500/30">
        <option value="">— Elegir docente —</option>
        {free.length > 0 && (
          <optgroup label={`Libres a esa hora (${free.length})`}>
            {free.map(c => <option key={c.user_id} value={c.user_id}>{c.full_name}</option>)}
          </optgroup>
        )}
        {unknown.length > 0 && (
          <optgroup label="Sin horario cargado (confirmar)">
            {unknown.map(c => <option key={c.user_id} value={c.user_id}>{c.full_name}</option>)}
          </optgroup>
        )}
      </select>
      {busy > 0 && <p className="text-[11px] text-slate-400 mt-1">{busy} docente{busy > 1 ? 's' : ''} con clase o vigilancia a esa hora no aparece{busy > 1 ? 'n' : ''}.</p>}
    </div>
  )
}

// ─── Modal: pedir reemplazo ────────────────────────────────────────────────────

export function SubstitutionModal({ onClose, slots, schedule, covered, schoolSlug, fullName, vigData, mine = [], onLoadCandidates, onCreate }) {
  const [date,       setDate]       = useState(() => localDateStr(new Date()))
  const [selected,   setSelected]   = useState(new Set())
  const [step,       setStep]       = useState('items')   // 'items' → 'people'
  const [candidates, setCandidates] = useState(null)
  const [choice,     setChoice]     = useState({})        // key → user_id
  const [note,       setNote]       = useState('')
  const [sending,    setSending]    = useState(false)
  const [error,      setError]      = useState(null)
  const [done,       setDone]       = useState(false)

  const dayIdx = dayIdxOf(date)

  // Clases del día, hora por hora (las de varias horas se separan)
  const items = useMemo(() => {
    if (dayIdx < 0) return []
    const out = []
    for (const slot of slots) {
      if (slot.type !== 'period' || (slot.noFri && dayIdx === 4) || covered.has(`${dayIdx}-${slot.id}`)) continue
      const cls = resolveClass(schedule?.[dayIdx]?.[slot.id])
      if (!cls) continue
      const span = cls.span || 1
      const start = slots.findIndex(x => x.id === slot.id)
      for (let i = 0; i < span; i++) {
        const s = slots[start + i]
        if (!s) continue
        out.push({
          key: `c-${s.id}`, kind: 'clase', slotId: s.id, course: schedule[dayIdx][slot.id]?.course || null,
          label: `${s.label} · ${cls.label}`, timeStart: s.start, timeEnd: s.end, grade: cls.grade,
        })
      }
    }
    // Vigilancias del docente ese día (por nombre en el Excel)
    for (const v of vigilanciasFor(vigData, date, fullName)) {
      const [ts, te] = vigilanciaTimes(v.slot)
      out.push({
        key: `v-${v.section}-${v.spot}-${v.slot}`, kind: 'vigilancia', label: v.label,
        vigSection: v.section, vigSpot: v.spot, vigSlot: v.slot, timeStart: ts, timeEnd: te,
      })
    }
    return out
  }, [date, dayIdx, slots, schedule, covered, vigData, fullName])

  // Ya pedidos (pendientes o aceptados) para esa fecha
  const already = (it) => mine.some(r => r.date === date && r.status !== 'cancelada' && r.status !== 'rechazada' && (
    it.kind === 'clase' ? r.kind === 'clase' && r.slot_id === it.slotId
                        : r.kind === 'vigilancia' && r.vig_section === it.vigSection && r.vig_spot === it.vigSpot && (r.vig_slot || '') === (it.vigSlot || '')))

  const toggle = (key) => setSelected(prev => {
    const next = new Set(prev)
    next.has(key) ? next.delete(key) : next.add(key)
    return next
  })

  const goPeople = async () => {
    setStep('people')
    setCandidates(null)
    setCandidates(await onLoadCandidates(dayIdx))
  }

  const chosen = items.filter(it => selected.has(it.key))
  const ready  = chosen.length > 0 && chosen.every(it => choice[it.key])

  const send = async () => {
    setSending(true); setError(null)
    const res = await onCreate(date, chosen.map(it => ({ ...it, substituteId: choice[it.key] })), note.trim())
    setSending(false)
    if (res !== true) { setError(res); return }
    setDone(true)
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-5 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-800">Pedir reemplazo</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {step === 'items' ? 'Elige las clases y vigilancias que hay que cubrir' : 'Elige quién cubre cada hora. Cada docente recibe la solicitud y la acepta o la rechaza.'}
            </p>
          </div>
          <button onClick={onClose} className="p-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg"><X size={18} /></button>
        </div>

        {done ? (
          <div className="text-center py-6 space-y-3">
            <div className="w-12 h-12 rounded-full bg-green-100 text-green-700 flex items-center justify-center mx-auto"><Check size={22} /></div>
            <p className="font-semibold text-slate-800">Solicitudes enviadas</p>
            <p className="text-sm text-slate-500">Te avisamos en la campanita cuando respondan. Si alguien rechaza, podrás elegir a otro docente.</p>
            <button onClick={onClose} className="px-5 py-2 bg-green-700 text-white rounded-xl text-sm font-semibold hover:bg-green-800">Listo</button>
          </div>
        ) : step === 'items' ? (
          <>
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Fecha de ausencia</label>
              <input type="date" value={date} min={localDateStr(new Date())}
                onChange={e => { setDate(e.target.value); setSelected(new Set()); setChoice({}) }}
                className="w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm text-slate-700 focus:outline-none focus:ring-2 focus:ring-green-500/30" />
              {date && dayIdx < 0 && <p className="text-xs text-amber-600 font-medium">Este día no es un día de clase.</p>}
            </div>

            {items.length > 0 && (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Qué hay que cubrir</label>
                {items.map(it => {
                  const sel  = selected.has(it.key)
                  const done = already(it)
                  const gs   = it.kind === 'clase' ? gradeColor(it.grade) : { accent: '#f97316', light: '#fff7ed' }
                  const badge = it.kind === 'clase' ? otherSchoolBadge(it.grade, schoolSlug) : null
                  return (
                    <button key={it.key} onClick={() => !done && toggle(it.key)} disabled={done}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl border text-left transition-all ${
                        done ? 'border-slate-100 bg-slate-50 opacity-60 cursor-not-allowed'
                        : sel ? 'border-green-500 bg-green-50 shadow-sm' : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'}`}>
                      <div className={`w-4 h-4 rounded border-2 flex items-center justify-center shrink-0 ${sel ? 'border-green-500 bg-green-500' : 'border-slate-300'}`}>
                        {sel && <Check size={10} className="text-white" />}
                      </div>
                      <div className="w-1 h-7 rounded-full shrink-0" style={{ backgroundColor: gs.accent }} />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          {it.kind === 'vigilancia' && <Eye size={12} className="text-orange-500 shrink-0" />}
                          <span className="text-sm font-semibold text-slate-800 truncate">{it.label}</span>
                          {badge && <span className="text-[8px] font-bold px-1 py-px rounded shrink-0" style={{ backgroundColor: gs.light, color: gs.accent }}>{badge}</span>}
                        </div>
                        <span className="text-xs text-slate-400">
                          {it.timeStart ? `${it.timeStart} – ${it.timeEnd}` : 'Toda la jornada'}{done ? ' · ya solicitado' : ''}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
            {items.length === 0 && dayIdx >= 0 && (
              <p className="text-sm text-slate-400 text-center py-4">No tienes clases ni vigilancias ese día.</p>
            )}

            {selected.size > 0 && (
              <button onClick={goPeople}
                className="w-full bg-green-700 text-white rounded-xl py-2.5 text-sm font-semibold hover:bg-green-800 flex items-center justify-center gap-2">
                <Users size={14} /> Buscar docentes disponibles · {selected.size}
              </button>
            )}
          </>
        ) : (
          <>
            {candidates === null ? (
              <p className="text-sm text-slate-400 text-center py-6">Buscando docentes…</p>
            ) : (
              <div className="space-y-3">
                {chosen.map(it => (
                  <div key={it.key} className="rounded-xl border border-slate-200 p-3 space-y-2">
                    <div className="flex items-center gap-2">
                      {it.kind === 'vigilancia' ? <Eye size={13} className="text-orange-500" /> : <Clock size={13} className="text-slate-400" />}
                      <span className="text-sm font-semibold text-slate-800">{it.label}</span>
                      <span className="text-xs text-slate-400 ml-auto">{it.timeStart ? `${it.timeStart} – ${it.timeEnd}` : ''}</span>
                    </div>
                    <CandidateSelect candidates={candidates} item={it} date={date} slots={slots} vigData={vigData}
                      value={choice[it.key]} onChange={v => setChoice(prev => ({ ...prev, [it.key]: v }))} />
                  </div>
                ))}
                <label className="block">
                  <span className="text-xs font-semibold text-slate-600 uppercase tracking-wide">Nota (opcional)</span>
                  <textarea value={note} onChange={e => setNote(e.target.value)} rows={2}
                    placeholder="Ej.: el material está en la carpeta del curso"
                    className="mt-1 w-full border border-slate-200 rounded-xl px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-green-500/30" />
                </label>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <div className="flex gap-2">
                  <button onClick={() => setStep('items')} className="px-4 py-2.5 text-sm font-semibold text-slate-500 hover:bg-slate-100 rounded-xl">Atrás</button>
                  <button onClick={send} disabled={!ready || sending}
                    className="flex-1 bg-green-700 text-white rounded-xl py-2.5 text-sm font-semibold hover:bg-green-800 disabled:opacity-40 flex items-center justify-center gap-2">
                    <Send size={14} /> {sending ? 'Enviando…' : `Enviar solicitud${chosen.length > 1 ? 'es' : ''}`}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ─── Panel: solicitudes recibidas, enviadas y de la escuela ─────────────────────

export function SubstitutionsPanel({ substitutions, userId, isCoordinator, slots, vigData, onLoadCandidates, onRespond, onReassign, onCancel }) {
  const [names,     setNames]     = useState({})     // user_id → nombre
  const [picking,   setPicking]   = useState(null)   // id de la solicitud rechazada a reasignar
  const [pickCands, setPickCands] = useState(null)
  const [pickValue, setPickValue] = useState(null)
  const [busyId,    setBusyId]    = useState(null)
  const [error,     setError]     = useState(null)

  const today = localDateStr(new Date())
  const upcoming = substitutions.filter(r => r.date >= today)

  const incoming  = upcoming.filter(r => r.substitute_id === userId && r.status === 'pendiente')
  const covering  = upcoming.filter(r => r.substitute_id === userId && r.status === 'aceptada')
  const sent      = upcoming.filter(r => r.requester_id === userId && r.status !== 'cancelada')
  const school    = isCoordinator
    ? upcoming.filter(r => r.requester_id !== userId && r.substitute_id !== userId && r.status !== 'cancelada')
    : []

  // Nombres de los compañeros (la lista de candidatos trae a todos los de mis escuelas)
  const needNames = upcoming.length > 0
  useEffect(() => {
    if (!needNames) return
    onLoadCandidates(0).then(list => setNames(Object.fromEntries((list || []).map(c => [c.user_id, c.full_name]))))
  }, [needNames]) // eslint-disable-line react-hooks/exhaustive-deps
  const nameOf = (id) => id === userId ? 'Tú' : (names[id] ?? 'Docente')

  if (incoming.length + covering.length + sent.length + school.length === 0) return null

  const act = async (id, fn) => {
    setBusyId(id); setError(null)
    const res = await fn()
    setBusyId(null)
    if (res !== true) setError(res)
    return res
  }

  const startPick = async (r) => {
    setPicking(r.id); setPickValue(null); setPickCands(null)
    setPickCands(await onLoadCandidates(dayIdxOf(r.date)))
  }

  const confirmPick = async (r) => {
    const res = await act(r.id, () => onReassign(r.id, pickValue))
    if (res === true) setPicking(null)
  }

  // Función (no componente) para no remontar el selector en cada render
  const row = ({ r, children, who }) => (
    <div key={r.id}>
    <div className="px-4 py-3 border-b border-slate-50 last:border-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <div className="flex-1 min-w-[200px]">
          <p className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
            {r.kind === 'vigilancia' && <Eye size={12} className="text-orange-500" />}
            {r.label}
          </p>
          <p className="text-xs text-slate-500">
            {fmtDate(r.date)}{r.time_start ? ` · ${r.time_start}–${r.time_end}` : ''}{who ? ` · ${who}` : ''}
          </p>
          {r.note && <p className="text-xs text-slate-400 italic mt-0.5">“{r.note}”</p>}
        </div>
        {children}
      </div>
      {picking === r.id && (
        <div className="mt-2 flex flex-wrap gap-2 items-start">
          <div className="flex-1 min-w-[220px]">
            {pickCands === null
              ? <p className="text-xs text-slate-400 py-2">Buscando docentes…</p>
              : <CandidateSelect candidates={pickCands} item={itemFromRequest(r)} date={r.date} slots={slots} vigData={vigData}
                  value={pickValue} onChange={setPickValue} exclude={[r.substitute_id]} />}
          </div>
          <button onClick={() => confirmPick(r)} disabled={!pickValue || busyId === r.id}
            className="px-3 py-2 bg-green-700 text-white rounded-lg text-xs font-semibold hover:bg-green-800 disabled:opacity-40">Enviar</button>
          <button onClick={() => setPicking(null)} className="px-3 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-100 rounded-lg">Cancelar</button>
        </div>
      )}
    </div>
    </div>
  )

  const chip = (st) => <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${STATUS[st]?.cls}`}>{STATUS[st]?.label}</span>

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-2">
        <Users size={14} className="text-orange-600" />
        <h3 className="font-semibold text-slate-800 text-sm">Reemplazos</h3>
        {incoming.length > 0 && <span className="text-[10px] font-bold bg-orange-500 text-white px-2 py-0.5 rounded-full">{incoming.length} por responder</span>}
      </div>
      {error && <p className="px-4 py-2 text-sm text-red-600 bg-red-50">{error}</p>}

      {incoming.length > 0 && (
        <Section title="Te piden un reemplazo">
          {incoming.map(r =>
            row({ r, who: `pide ${nameOf(r.requester_id)}`, children: <>
              <div className="flex gap-2">
                <button onClick={() => act(r.id, () => onRespond(r.id, false))} disabled={busyId === r.id}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40">Rechazar</button>
                <button onClick={() => act(r.id, () => onRespond(r.id, true))} disabled={busyId === r.id}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-green-700 text-white hover:bg-green-800 disabled:opacity-40 flex items-center gap-1"><Check size={12} /> Aceptar</button>
              </div>
            </> })
          )}
        </Section>
      )}

      {covering.length > 0 && (
        <Section title="Vas a reemplazar">
          {covering.map(r => row({ r, who: `a ${nameOf(r.requester_id)}`, children: chip('aceptada') }))}
        </Section>
      )}

      {sent.length > 0 && (
        <Section title="Mis solicitudes">
          {sent.map(r =>
            row({ r, who: nameOf(r.substitute_id), children: <>
              <div className="flex items-center gap-2">
                {chip(r.status)}
                {r.status === 'rechazada' && picking !== r.id && (
                  <button onClick={() => startPick(r)}
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-orange-600 text-white hover:bg-orange-700 flex items-center gap-1"><RefreshCw size={11} /> Elegir a otro</button>
                )}
                <button onClick={() => window.confirm('¿Cancelar esta solicitud de reemplazo?') && act(r.id, () => onCancel(r.id))}
                  disabled={busyId === r.id} title="Cancelar solicitud"
                  className="p-1 text-slate-300 hover:text-red-500 disabled:opacity-40"><X size={14} /></button>
              </div>
            </> })
          )}
        </Section>
      )}

      {school.length > 0 && (
        <Section title="Reemplazos de la escuela">
          {school.map(r => row({ r, who: `${nameOf(r.substitute_id)} cubre a ${nameOf(r.requester_id)}`, children: chip(r.status) }))}
        </Section>
      )}
    </div>
  )
}

function Section({ title, children }) {
  return (
    <div>
      <p className="px-4 pt-3 pb-1 text-[11px] font-bold text-slate-400 uppercase tracking-wider">{title}</p>
      {children}
    </div>
  )
}
