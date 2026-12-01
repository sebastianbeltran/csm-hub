import { useState, useEffect } from 'react'
import { format, addWeeks, startOfWeek, addDays, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { ChevronLeft, ChevronRight, Save, Download, ChevronDown, ChevronUp, CheckCircle, Layers, Tablet, Lock, Info, Paperclip, FileText, X } from 'lucide-react'
import { SCREEN_LIMIT_MIN, hasFeature } from '../lib/schoolFeatures'
import { getSchoolGrades, gradeLabel, GRADES_BY_SCHOOL } from '../lib/schoolGrades'
import { termForDate, termWeekNumber, weekInTerm } from '../lib/terms'

// Solo coordinación descarga PDF
const CAN_DOWNLOAD = ['director', 'admin', 'super_admin']
const RUBRIC_ACCEPT = '.pdf,.doc,.docx,.png,.jpg,.jpeg'


const COMP_TRANSVERSALES = [
  { id: 'COM',  label: 'Comunicación' },
  { id: 'PL',   label: 'P. Lógico' },
  { id: 'CD',   label: 'C. Digital' },
  { id: 'PC',   label: 'P. Crítico' },
  { id: 'META', label: 'Metacognición' },
  { id: 'TC',   label: 'T. Colaborativo' },
]

const emptyForm = {
  actividades: '', evaluacion: [], diferenciacion: '',
  diversidad: '', compTransversales: [], compArea: '',
  conexionProyecto: '', observaciones: '', screenMinutes: 0,
  rubricaPath: null, rubricaName: null,
}

// 90 → '1 h 30 min' · 600 → '10 h'
const fmtMin = (m) => {
  const h = Math.floor(m / 60), r = m % 60
  return [h ? `${h} h` : '', r || !h ? `${r} min` : ''].filter(Boolean).join(' ')
}

const getMonday = (date) =>
  format(startOfWeek(date, { weekStartsOn: 1 }), 'yyyy-MM-dd')

const weekLabel = (mondayStr) => {
  try {
    const s = parseISO(mondayStr)
    return `${format(s, "d MMM", { locale: es })} – ${format(addDays(s, 4), "d MMM yyyy", { locale: es })}`
  } catch { return mondayStr }
}

const toggleArr = (arr, item) =>
  arr.includes(item) ? arr.filter(i => i !== item) : [...arr, item]

// weekTitle(ws) → encabezado de cada semana (p. ej. "Semana 3 · 8 – 12 sep")
const exportToPDF = (filteredPlans, title, subtitle, subjectsList, groupBySubject = false, schoolName = '', weekTitle = null) => {
  const withContent = [...filteredPlans].filter(p => p.actividades)
  const sorted = withContent.sort((a, b) =>
    groupBySubject
      ? (a.subjectId + a.weekStart).localeCompare(b.subjectId + b.weekStart)
      : (a.weekStart + a.subjectId).localeCompare(b.weekStart + b.subjectId)
  )

  const wLabel = (mondayStr) => {
    try {
      const s = parseISO(mondayStr)
      return `${format(s, "d 'de' MMMM", { locale: es })} – ${format(addDays(s, 4), "d 'de' MMMM yyyy", { locale: es })}`
    } catch { return mondayStr }
  }

  const arr = (v) => Array.isArray(v) ? v : (v ? [v] : [])
  const esc = (s) => String(s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'<br>')
  const chips = (items) => arr(items).map(i => `<span class="chip">${esc(i)}</span>`).join('')
  const field = (label, content, full = false) => content ? `
    <div class="field ${full ? 'full' : ''}">
      <div class="field-label">${label}</div>
      <div class="field-value">${content}</div>
    </div>` : ''

  const logoUrl = window.location.origin + '/csm-logo.png'
  const date = new Date().toLocaleDateString('es-CO', { year:'numeric', month:'long', day:'numeric' })

  // Group by subject when needed
  let content = ''
  if (groupBySubject) {
    const bySubject = []
    let lastId = null
    sorted.forEach(p => {
      if (p.subjectId !== lastId) {
        bySubject.push({ subjectId: p.subjectId, plans: [] })
        lastId = p.subjectId
      }
      bySubject[bySubject.length - 1].plans.push(p)
    })
    content = bySubject.map(({ subjectId: sid, plans: sp }) => {
      const subLabel = subjectsList.find(s => s.id === sid)?.label || sid
      const grade = sp[0]?.grade || ''
      return `
        <div class="subject-block">
          <div class="subject-header">
            <span class="subject-name">${esc(subLabel)}</span>
            <span class="subject-grade">${esc(gradeLabel(grade))}</span>
          </div>
          ${sp.map(p => weekBlock(p, false)).join('')}
        </div>`
    }).join('')
  } else {
    content = sorted.map(p => weekBlock(p, false)).join('')
  }

  function weekBlock(p, showSub) {
    const subLabel = subjectsList.find(s => s.id === p.subjectId)?.label || ''
    return `
    <div class="week">
      <div class="week-header">
        <span>${weekTitle ? esc(weekTitle(p.week_start || p.weekStart)) + ' · ' : 'Semana · '}${wLabel(p.week_start || p.weekStart)}</span>
        ${showSub ? `<span class="sub-info">${esc(subLabel)}</span>` : ''}
      </div>
      <div class="week-body">
        ${field('Actividades semanales', esc(p.actividades), true)}
        ${arr(p.evaluacion).length ? `<div class="field"><div class="field-label">Evaluación</div><div class="chips">${chips(p.evaluacion)}</div></div>` : ''}
        ${arr(p.comp_transversales || p.compTransversales).length ? `<div class="field"><div class="field-label">Comp. Transversales</div><div class="chips">${chips(p.comp_transversales || p.compTransversales)}</div></div>` : ''}
        ${field('Diferenciación (E · M · IP)', esc(p.diferenciacion))}
        ${field('Diversidad', esc(p.diversidad))}
        ${field('Competencias del Área', esc(p.comp_area || p.compArea), true)}
        ${field('Conexión con el Proyecto', esc(p.conexion_proyecto || p.conexionProyecto), true)}
        ${field('Observaciones', esc(p.observaciones), true)}
        ${(p.rubrica_name || p.rubricaName) ? field('Rúbrica', esc(p.rubrica_name || p.rubricaName)) : ''}
      </div>
    </div>`
  }

  const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">
  <title>${title}</title>
  <style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Helvetica Neue',Arial,sans-serif;font-size:10.5px;color:#111;background:#fff;padding:0 0 32px}
    .page-header{display:flex;align-items:center;gap:16px;padding:20px 28px 16px;border-bottom:3px solid #166534}
    .page-header img{height:44px;width:auto}
    .page-header h1{font-size:15px;font-weight:800;color:#166534;line-height:1.2}
    .page-header p{font-size:10px;color:#666;margin-top:3px}
    .plan-meta{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:10px 16px;margin:16px 28px}
    .plan-meta h2{font-size:13px;font-weight:700;color:#166534}
    .plan-meta p{font-size:10px;color:#555;margin-top:3px}
    .subject-block{margin-top:20px;page-break-before:always}
    .subject-block:first-child{page-break-before:avoid;margin-top:0}
    .subject-header{display:flex;align-items:baseline;justify-content:space-between;margin:0 28px 8px;padding-bottom:6px;border-bottom:2px solid #166534}
    .subject-name{font-size:14px;font-weight:800;color:#166534}
    .subject-grade{font-size:11px;font-weight:600;color:#4b5563;background:#f0fdf4;padding:2px 10px;border-radius:99px;border:1px solid #bbf7d0}
    .week{margin:8px 28px 0;page-break-inside:avoid}
    .week-header{background:#166534;color:#fff;padding:7px 12px;border-radius:6px 6px 0 0;font-weight:700;font-size:11px;display:flex;justify-content:space-between;align-items:center}
    .sub-info{font-weight:400;font-size:10px;opacity:.85}
    .week-body{border:1px solid #d1fae5;border-top:none;border-radius:0 0 6px 6px;padding:12px;display:grid;grid-template-columns:1fr 1fr;gap:10px 16px}
    .field{display:flex;flex-direction:column;gap:3px}
    .field.full{grid-column:1/-1}
    .field-label{font-size:8.5px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;color:#166534}
    .field-value{font-size:10.5px;line-height:1.55;color:#111}
    .chips{display:flex;flex-wrap:wrap;gap:4px}
    .chip{background:#dcfce7;color:#15803d;padding:2px 7px;border-radius:99px;font-size:9.5px;font-weight:700}
    .footer{text-align:center;color:#9ca3af;font-size:8.5px;margin-top:28px;padding-top:12px;border-top:1px solid #e5e7eb;margin-left:28px;margin-right:28px}
    @media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}.week{page-break-inside:avoid}.subject-block{page-break-before:always}.subject-block:first-child{page-break-before:avoid}}
  </style></head><body>
  <div class="page-header">
    <img src="${logoUrl}" alt="CSM">
    <div><h1>Colegio Santa María</h1><p>Plan Semanal Integrado${schoolName ? ` · ${esc(schoolName)}` : ''}</p></div>
  </div>
  <div class="plan-meta"><h2>${esc(title)}</h2><p>${esc(subtitle)}</p></div>
  ${content}
  <div class="footer">Generado desde Hub Docente · Colegio Santa María · ${date}</div>
  </body></html>`

  const iframe = document.createElement('iframe')
  iframe.style.cssText = 'position:fixed;top:-9999px;left:-9999px;width:1px;height:1px;border:0'
  document.body.appendChild(iframe)
  iframe.contentDocument.open()
  iframe.contentDocument.write(html)
  iframe.contentDocument.close()
  iframe.onload = () => {
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
    setTimeout(() => document.body.removeChild(iframe), 2000)
  }
}

// schools = escuelas visibles del usuario, en orden (un docente puede dictar en varias)
export default function LessonPlan({ plans, subjects, onSave, schools = [], userId, role, mySubjectIds = [], showScreenTime: screenTimeEnabled = false, onLoadScreenUsage, terms = [], onUploadRubric, onRubricUrl }) {
  // Materias asignadas por el admin (teacher_subjects). Un docente ve solo esas; los demás roles
  // ven todas si no tienen asignaciones. "Ver todas" es para casos excepcionales (reemplazos).
  const [showAll, setShowAll] = useState(false)
  const assigned    = subjects.filter(s => mySubjectIds.includes(s.id))
  const canRestrict = assigned.length > 0 || role === 'docente'
  const restricted  = canRestrict && !showAll
  const usable      = restricted ? assigned : subjects
  const usableKey   = usable.map(s => s.id).join(',')
  const noAssigned  = restricted && assigned.length === 0

  const unionGrades  = schools.flatMap(sc => GRADES_BY_SCHOOL[sc.slug] ?? [])
  const schoolGrades = unionGrades.length ? [...new Set(unionGrades)] : getSchoolGrades(null)
  const grades = restricted && assigned.length > 0
    ? schoolGrades.filter(g => assigned.some(s => s.grade === g))
    : schoolGrades
  const [selectedGrade, setGrade] = useState(grades[0])
  // Si cambia la escuela y el grado elegido ya no existe, usar el primero de la escuela
  const grade = grades.includes(selectedGrade) ? selectedGrade : grades[0]
  const [subjectId, setSubjectId] = useState('')
  const [weekStart, setWeekStart] = useState(getMonday(new Date()))
  const [form, setForm]           = useState(emptyForm)
  const [showRef, setShowRef]     = useState(true)
  const [saved, setSaved]         = useState(false)
  const [saveError, setSaveError] = useState(false)
  const [screenUsage, setScreenUsage] = useState(null)   // [{ subject_id, teacher_id, minutes }] del grado/semana

  // Escuela del plan: la de la materia elegida (o la dueña del grado)
  const gradeSchool  = schools.find(sc => (GRADES_BY_SCHOOL[sc.slug] ?? []).includes(grade)) ?? schools[0] ?? null
  const planSchool   = schools.find(sc => sc.id === subjects.find(x => x.id === subjectId)?.school_id) ?? gradeSchool
  const schoolName   = planSchool?.name ?? ''
  const showScreenTime = screenTimeEnabled && !!planSchool && hasFeature(planSchool.slug, 'screenTime')

  // Trimestre: la semana se numera desde el inicio del trimestre de la escuela del plan
  const fridayOf   = (ws) => format(addDays(parseISO(ws), 4), 'yyyy-MM-dd')
  const weekTerm   = termForDate(terms, planSchool?.id, fridayOf(weekStart))
  const weekNumber = termWeekNumber(weekTerm, weekStart)
  const todayStr   = format(new Date(), 'yyyy-MM-dd')
  const currentTerm = termForDate(terms, planSchool?.id, todayStr)
  const weekTitleFor = (ws) => {
    const t = termForDate(terms, planSchool?.id, fridayOf(ws))
    const n = termWeekNumber(t, ws)
    return n ? `Semana ${n}` : 'Semana'
  }

  // Rúbrica (obligatoria si la evaluación es sumativa)
  const isSumativa    = form.evaluacion.includes('Sumativa')
  const missingRubric = isSumativa && !form.rubricaPath
  const [uploading,   setUploading]   = useState(false)
  const [uploadError, setUploadError] = useState(null)
  const handleRubricFile = async (file) => {
    if (!file || !onUploadRubric) return
    if (file.size > 10 * 1024 * 1024) { setUploadError('El archivo pesa más de 10 MB'); return }
    setUploading(true); setUploadError(null)
    const res = await onUploadRubric(file, subjectId)
    setUploading(false)
    if (res.error) { setUploadError(res.error); return }
    setForm(p => ({ ...p, rubricaPath: res.path, rubricaName: res.name }))
  }
  const openRubric = async (path) => {
    const url = await onRubricUrl?.(path)
    if (url) window.open(url, '_blank', 'noopener')
  }

  const refreshScreenUsage = () => {
    if (!showScreenTime || !onLoadScreenUsage) return
    onLoadScreenUsage(grade, weekStart, planSchool?.id).then(setScreenUsage)
  }
  useEffect(refreshScreenUsage, [showScreenTime, grade, weekStart, planSchool?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Pantallas ya usadas por los demás planes del grado esta semana (excluye este mismo plan)
  const otherScreen   = (screenUsage ?? []).filter(u => !(u.subject_id === subjectId && u.teacher_id === userId))
  const otherMinutes  = otherScreen.reduce((sum, u) => sum + (u.minutes || 0), 0)
  const screenLeft    = Math.max(0, SCREEN_LIMIT_MIN - otherMinutes)
  const screenOver    = showScreenTime && form.screenMinutes > screenLeft

  // Plan de una materia/semana: primero el propio; si no hay, uno sin dueño (datos migrados)
  const findPlan = (sid, ws) => {
    const matches = plans.filter(p => p.subjectId === sid && p.weekStart === ws)
    return matches.find(p => p.teacher_id === userId) ?? matches.find(p => !p.teacher_id) ?? null
  }
  const [showExport, setShowExport] = useState(false)

  const gradeSubjects = usable.filter(s => s.grade === grade)

  // Reset subject when grade (or the list of usable subjects) changes
  useEffect(() => {
    const list = usable.filter(s => s.grade === grade)
    setSubjectId(prev => list.some(s => s.id === prev) ? prev : (list[0]?.id || ''))
  }, [grade, usableKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Load plan when subject/week changes
  useEffect(() => {
    if (!subjectId) return
    const existing = findPlan(subjectId, weekStart)
    setForm(existing ? {
      actividades:       existing.actividades       || '',
      evaluacion:        existing.evaluacion        || [],
      diferenciacion:    existing.diferenciacion    || '',
      diversidad:        existing.diversidad        || '',
      compTransversales: existing.compTransversales || [],
      compArea:          existing.compArea          || '',
      conexionProyecto:  existing.conexionProyecto  || '',
      observaciones:     existing.observaciones     || '',
      screenMinutes:     existing.screenMinutes     || 0,
      rubricaPath:       existing.rubricaPath       || null,
      rubricaName:       existing.rubricaName       || null,
    } : emptyForm)
    setUploadError(null)
  }, [subjectId, weekStart, plans, userId]) // eslint-disable-line react-hooks/exhaustive-deps

  const navWeek = (dir) => setWeekStart(getMonday(addWeeks(parseISO(weekStart), dir)))
  const setField = (f, v) => setForm(p => ({ ...p, [f]: v }))

  const handleSave = async () => {
    if (!subjectId || screenOver || missingRubric || uploading) return
    const ok = await onSave({ ...form, screenMinutes: showScreenTime ? form.screenMinutes : 0, subjectId, grade, weekStart })
    refreshScreenUsage()
    if (ok !== true) { setSaveError(true); setTimeout(() => setSaveError(false), 4000); return }
    setSaved(true)
    setTimeout(() => setSaved(false), 2500)
  }

  // Descargas (solo coordinación):
  // 1) esta materia, desde la semana actual hasta 15 días adelante
  // 2) consolidado del trimestre actual: todas las materias del grado
  const canDownload = CAN_DOWNLOAD.includes(role)
  const rangeFrom   = getMonday(new Date())
  const rangeTo     = format(addDays(new Date(), 15), 'yyyy-MM-dd')
  const exportProximos = () => {
    const subLabel = subjects.find(s => s.id === subjectId)?.label || subjectId
    exportToPDF(
      plans.filter(p => p.subjectId === subjectId && p.weekStart >= rangeFrom && p.weekStart <= rangeTo),
      subLabel + ' · ' + gradeLabel(grade),
      'Semana actual y próximos 15 días · ' + weekLabel(rangeFrom).split(' – ')[0] + ' – ' + format(parseISO(rangeTo), "d MMM yyyy", { locale: es }),
      subjects, false, schoolName, weekTitleFor
    )
  }
  const exportTrimestre = () => {
    exportToPDF(
      plans.filter(p => p.grade === grade && (!currentTerm || weekInTerm(currentTerm, p.weekStart))),
      'Grado ' + gradeLabel(grade) + ' — Consolidado del trimestre',
      currentTerm ? `${currentTerm.name} · todas las materias` : 'Sin trimestre definido · todas las semanas',
      subjects, true, schoolName, weekTitleFor
    )
  }

  const isCurrentWeek = weekStart === getMonday(new Date())
  const currentSubject = subjects.find(s => s.id === subjectId)

  const refEntries = [-2, -1].map(offset => {
    const ws = getMonday(addWeeks(parseISO(weekStart), offset))
    return { ws, entry: findPlan(subjectId, ws) }
  })

  return (
    <div className="space-y-4 max-w-4xl mx-auto">

      {/* Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap gap-3 items-end">

        {/* Grade tabs */}
        <div>
          <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1.5">Grado</label>
          <div className="flex bg-slate-100 rounded-xl p-1 gap-0.5">
            {grades.map(g => (
              <button key={g} onClick={() => setGrade(g)}
                className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-all ${
                  grade === g ? 'bg-white text-green-700 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                }`}
              >{gradeLabel(g)}</button>
            ))}
          </div>
        </div>

        {/* Subject */}
        <div className="flex-1 min-w-[200px]">
          <div className="flex items-baseline justify-between mb-1.5">
            <label className="text-xs font-bold text-slate-400 uppercase tracking-wider">Materia</label>
            {canRestrict && (
              <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer" title="Para casos excepcionales, p. ej. un reemplazo">
                <input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} className="accent-green-700" />
                Ver todas las materias
              </label>
            )}
          </div>
          <select value={subjectId} onChange={e => setSubjectId(e.target.value)}
            className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-green-600">
            {gradeSubjects.length === 0
              ? <option value="">{noAssigned ? 'Sin materias asignadas' : 'Sin materias — agregar desde Administrar'}</option>
              : gradeSubjects.map(s => <option key={s.id} value={s.id}>{s.label}</option>)
            }
          </select>
        </div>

        {/* Week */}
        <div>
          <label className="text-xs font-bold text-slate-400 uppercase tracking-wider block mb-1.5">Semana</label>
          <div className="flex items-center gap-1.5">
            <button onClick={() => navWeek(-1)} className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50">
              <ChevronLeft size={14} className="text-slate-500" />
            </button>
            <span className={`px-3 py-2 rounded-xl text-sm font-semibold border min-w-[170px] text-center ${
              isCurrentWeek ? 'bg-green-50 border-green-200 text-green-700' : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}>
              {weekNumber && <span className="block text-[10px] font-bold uppercase tracking-wider opacity-70">Semana {weekNumber} · {weekTerm.name}</span>}
              {weekLabel(weekStart)}
            </span>
            <button onClick={() => navWeek(1)} className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50">
              <ChevronRight size={14} className="text-slate-500" />
            </button>
            {!isCurrentWeek && (
              <button onClick={() => setWeekStart(getMonday(new Date()))}
                className="px-2.5 py-2 text-xs font-bold text-green-700 hover:bg-green-50 rounded-xl border border-green-200">
                Hoy
              </button>
            )}
          </div>
        </div>

        {/* Actions */}
        <div className="flex gap-2 ml-auto">
          {/* Export dropdown (solo coordinación) */}
          {canDownload && (
          <div className="relative">
            <button onClick={() => setShowExport(v => !v)}
              className="flex items-center gap-1.5 px-3 py-2.5 border border-slate-200 text-slate-600 rounded-xl hover:bg-slate-50 text-sm font-medium">
              <Download size={14} /> PDF <ChevronDown size={12} />
            </button>
            {showExport && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowExport(false)} />
                <div className="absolute right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg z-20 min-w-[280px] py-1">
                  <button onClick={() => { exportProximos(); setShowExport(false) }}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-50 transition-colors">
                    <p className="font-semibold text-slate-700">Esta materia · Próximos 15 días</p>
                    <p className="text-xs text-slate-400">{currentSubject?.label} · desde la semana actual</p>
                  </button>
                  <button onClick={() => { exportTrimestre(); setShowExport(false) }}
                    className="w-full text-left px-4 py-2.5 text-sm hover:bg-slate-50 transition-colors border-t border-slate-50">
                    <p className="font-semibold text-slate-700">Consolidado del trimestre · Grado {gradeLabel(grade)}</p>
                    <p className="text-xs text-slate-400">{currentTerm ? `${currentTerm.name} · todas las materias` : 'Aún no hay trimestre definido: incluye todas las semanas'}</p>
                  </button>
                </div>
              </>
            )}
          </div>
          )}
          <button onClick={handleSave} disabled={!subjectId || screenOver || missingRubric || uploading}
            className={`flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-sm font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
              saved ? 'bg-emerald-600 text-white' : saveError ? 'bg-red-600 text-white' : 'bg-green-700 text-white hover:bg-green-800'
            }`}>
            {saved ? <><CheckCircle size={14} /> Guardado</> : saveError ? 'No se pudo guardar' : <><Save size={14} /> Guardar</>}
          </button>
        </div>
      </div>

      {/* Reference toggle */}
      <button onClick={() => setShowRef(v => !v)}
        className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-700 transition-colors px-1">
        {showRef ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        Referencia — últimas 2 semanas
        {refEntries.some(r => r.entry)
          ? <span className="bg-amber-100 text-amber-700 text-xs font-bold px-2 py-0.5 rounded-full">{refEntries.filter(r => r.entry).length} registro{refEntries.filter(r => r.entry).length > 1 ? 's' : ''}</span>
          : <span className="text-slate-300 text-xs">sin registros previos</span>
        }
      </button>

      {/* Reference cards */}
      {showRef && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {refEntries.map(({ ws, entry }, i) => (
            <div key={i} className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wide">
                  {i === 0 ? 'Hace 2 semanas' : 'Semana anterior'}
                </span>
                <span className="text-xs text-slate-400 font-medium">{weekLabel(ws)}</span>
              </div>
              {entry ? (
                <div className="p-4 space-y-3">
                  {entry.actividades && (
                    <div>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Actividades</p>
                      <p className="text-slate-600 text-xs leading-relaxed line-clamp-5">{entry.actividades}</p>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {entry.evaluacion?.map(e => <span key={e} className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-semibold">{e}</span>)}
                    {entry.compTransversales?.map(c => <span key={c} className="text-xs bg-violet-100 text-violet-700 px-2 py-0.5 rounded-full font-bold">{c}</span>)}
                  </div>
                  {entry.observaciones && (
                    <div>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-1">Observaciones</p>
                      <p className="text-slate-600 text-xs leading-relaxed line-clamp-3">{entry.observaciones}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-8 text-center text-slate-300 text-sm">Sin registro para esta semana</div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Otras materias del grado */}
      {subjectId && (
        <CrossSubjectView
          plans={plans} subjects={subjects} grade={grade} subjectId={subjectId}
          weekStart={weekStart} myComps={form.compTransversales}
        />
      )}

      {/* Form */}
      {subjectId ? (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="bg-gradient-to-r from-green-800 to-green-700 px-6 py-4">
            <p className="text-white font-bold text-base">{currentSubject?.label} · {gradeLabel(grade)}</p>
            <p className="text-green-200 text-sm">{weekNumber ? `Semana ${weekNumber} · ` : ''}{weekLabel(weekStart)}{isCurrentWeek ? ' · Semana actual' : ''}</p>
          </div>
          <div className="p-6 space-y-5">
            <Field label="Actividades semanales" required hint="Descripción de las actividades de la semana">
              <textarea value={form.actividades} onChange={e => setField('actividades', e.target.value)}
                placeholder="Describe las actividades planificadas para esta semana..."
                className={ta} rows={5} />
            </Field>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Evaluación">
                <div className="flex gap-2">
                  {['Formativa', 'Sumativa'].map(opt => (
                    <button key={opt} type="button" onClick={() => setField('evaluacion', toggleArr(form.evaluacion, opt))}
                      className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-2 transition-all ${
                        form.evaluacion.includes(opt)
                          ? 'bg-green-700 border-green-700 text-white'
                          : 'bg-white border-slate-200 text-slate-400 hover:border-green-300'
                      }`}>{opt}</button>
                  ))}
                </div>
              </Field>
              <Field label="Competencias Transversales">
                <div className="flex gap-2 flex-wrap">
                  {COMP_TRANSVERSALES.map(({ id, label }) => (
                    <button key={id} type="button" title={label}
                      onClick={() => setField('compTransversales', toggleArr(form.compTransversales, id))}
                      className={`px-3 py-2 rounded-xl text-xs font-bold border-2 transition-all ${
                        form.compTransversales.includes(id)
                          ? 'bg-violet-600 border-violet-600 text-white'
                          : 'bg-white border-slate-200 text-slate-400 hover:border-violet-300'
                      }`}>{id}</button>
                  ))}
                </div>
              </Field>
            </div>
            {isSumativa && (
              <RubricField name={form.rubricaName} path={form.rubricaPath} uploading={uploading} error={uploadError}
                onFile={handleRubricFile} onOpen={openRubric}
                onRemove={() => setForm(p => ({ ...p, rubricaPath: null, rubricaName: null }))} />
            )}
            {showScreenTime && (
              <ScreenTimeField
                minutes={form.screenMinutes}
                onChange={(m) => setField('screenMinutes', m)}
                left={screenLeft}
                others={otherScreen}
                subjects={subjects}
                grade={grade}
                unavailable={screenUsage === null}
              />
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <Field label="Diferenciación" hint="E · M · IP">
                <textarea value={form.diferenciacion} onChange={e => setField('diferenciacion', e.target.value)}
                  placeholder={"E (Exceed): ...\nM (Met): ...\nIP (In Process): ..."}
                  className={ta} rows={4} />
              </Field>
              <Field label="Diversidad / Diversity" hint="Ajustes para estudiantes con apoyo">
                <textarea value={form.diversidad} onChange={e => setField('diversidad', e.target.value)}
                  placeholder="Ajuste curricular específico..." className={ta} rows={4} />
              </Field>
            </div>
            <Field label="Competencias del Área" hint="Subject competencies">
              <textarea value={form.compArea} onChange={e => setField('compArea', e.target.value)}
                placeholder="Competencias del área trabajadas esta semana..." className={ta} rows={2} />
            </Field>
            <Field label="Conexión con el Proyecto" hint="Project link">
              <textarea value={form.conexionProyecto} onChange={e => setField('conexionProyecto', e.target.value)}
                placeholder="¿Cómo conecta esta semana con el proyecto interdisciplinario?" className={ta} rows={2} />
            </Field>
            <Field label="Observaciones">
              <textarea value={form.observaciones} onChange={e => setField('observaciones', e.target.value)}
                placeholder="Notas libres: incidencias, ajustes de última hora, seguimiento..." className={ta} rows={3} />
            </Field>
            <div className="flex justify-end pt-2 border-t border-slate-100">
              {missingRubric && (
                <p className="mr-auto self-center text-xs font-semibold text-red-600">Sube la rúbrica para guardar una actividad sumativa</p>
              )}
              <button onClick={handleSave} disabled={screenOver || missingRubric || uploading} className={`flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                saved ? 'bg-emerald-600 text-white' : saveError ? 'bg-red-600 text-white' : 'bg-green-700 text-white hover:bg-green-800'
              }`}>
                {saved ? <><CheckCircle size={15} /> Guardado correctamente</> : saveError ? 'No se pudo guardar — intenta de nuevo' : <><Save size={15} /> Guardar plan semanal</>}
              </button>
            </div>
          </div>
        </div>
      ) : noAssigned ? (
        <div className="bg-amber-50 rounded-2xl border border-amber-200 py-12 px-6 text-center">
          <Info size={22} className="text-amber-500 mx-auto mb-2" />
          <p className="font-semibold text-amber-900">El admin aún no ha asignado tus materias</p>
          <p className="text-sm text-amber-800/80 mt-1">Cuando lo haga, aquí aparecerán solo las materias que dictas.</p>
          <button onClick={() => setShowAll(true)}
            className="mt-4 px-4 py-2 rounded-xl text-sm font-bold text-amber-900 border border-amber-300 hover:bg-amber-100">
            Ver todas las materias del grado
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-100 py-16 text-center text-slate-400">
          <p className="font-medium">No hay materias para {gradeLabel(grade)}</p>
          <p className="text-sm mt-1">Ve a <strong>Administrar</strong> para agregar materias</p>
        </div>
      )}
    </div>
  )
}

const ta = "w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-700 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-green-600 focus:border-transparent resize-none leading-relaxed"

// Rúbrica obligatoria para evaluación sumativa: se sube a Storage al elegir el archivo
function RubricField({ name, path, uploading, error, onFile, onOpen, onRemove }) {
  return (
    <div className={`rounded-xl border-2 p-4 ${path ? 'border-green-200 bg-green-50/50' : 'border-red-200 bg-red-50/50'}`}>
      <div className="flex items-baseline gap-2 mb-2">
        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Rúbrica<span className="text-red-400 ml-0.5">*</span></label>
        <span className="text-xs text-slate-400">Obligatoria para actividades sumativas · PDF, Word o imagen (máx. 10 MB)</span>
      </div>
      {path ? (
        <div className="flex items-center gap-2">
          <FileText size={16} className="text-green-700 shrink-0" />
          <button type="button" onClick={() => onOpen(path)} className="text-sm font-semibold text-green-800 underline truncate text-left">{name || 'Rúbrica'}</button>
          <label className="ml-auto text-xs font-semibold text-slate-500 hover:text-slate-700 cursor-pointer">
            Cambiar
            <input type="file" accept={RUBRIC_ACCEPT} className="hidden" onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <button type="button" onClick={onRemove} title="Quitar" className="p-1 text-slate-400 hover:text-red-500"><X size={14} /></button>
        </div>
      ) : (
        <label className={`flex items-center justify-center gap-2 py-3 rounded-lg border border-dashed border-red-300 bg-white text-sm font-semibold cursor-pointer ${uploading ? 'text-slate-400' : 'text-red-700 hover:bg-red-50'}`}>
          <Paperclip size={14} /> {uploading ? 'Subiendo…' : 'Subir rúbrica'}
          <input type="file" accept={RUBRIC_ACCEPT} className="hidden" disabled={uploading} onChange={e => { onFile(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      )}
      {error && <p className="text-xs text-red-600 mt-2">{error}</p>}
    </div>
  )
}

function Field({ label, required, hint, children }) {
  return (
    <div>
      <div className="flex items-baseline gap-2 mb-1.5">
        <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">
          {label}{required && <span className="text-red-400 ml-0.5">*</span>}
        </label>
        {hint && <span className="text-xs text-slate-400">{hint}</span>}
      </div>
      {children}
    </div>
  )
}

/* ─── Otras materias del grado (esta semana / semana anterior) ─────────────── */

function CrossSubjectView({ plans, subjects, grade, subjectId, weekStart, myComps }) {
  const [open,       setOpen]       = useState(true)
  const [weekOffset, setWeekOffset] = useState(0)          // 0 = semana del plan, -1 = anterior
  const [compFilter, setCompFilter] = useState(null)       // null = usar mis competencias
  const [onlySum,    setOnlySum]    = useState(false)

  const ws        = getMonday(addWeeks(parseISO(weekStart), weekOffset))
  const selected  = compFilter ?? myComps
  const subLabel  = (id) => subjects.find(s => s.id === id)?.label || id

  const others = plans
    .filter(p => p.grade === grade && p.weekStart === ws && p.subjectId !== subjectId)
    .filter(p => p.actividades || p.compTransversales?.length)
    .map(p => ({ ...p, shared: (p.compTransversales || []).filter(c => selected.includes(c)) }))

  const visible = others
    .filter(p => selected.length === 0 || p.shared.length > 0)
    .filter(p => !onlySum || p.evaluacion?.includes('Sumativa'))
    .sort((a, b) => b.shared.length - a.shared.length || subLabel(a.subjectId).localeCompare(subLabel(b.subjectId)))

  const sumCount = others.filter(p => p.evaluacion?.includes('Sumativa')).length

  return (
    <div className="space-y-3">
      <button onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2 text-sm font-semibold text-slate-500 hover:text-slate-700 transition-colors px-1">
        {open ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
        <Layers size={14} /> Otras materias de {gradeLabel(grade)}
        {others.length > 0
          ? <span className="bg-violet-100 text-violet-700 text-xs font-bold px-2 py-0.5 rounded-full">{others.length} plan{others.length > 1 ? 'es' : ''}</span>
          : <span className="text-slate-300 text-xs">sin planes esa semana</span>}
      </button>

      {open && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {/* Filtros */}
          <div className="px-4 py-3 border-b border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-2">
            <div className="flex bg-slate-100 rounded-xl p-1 gap-0.5">
              {[[0, 'Esta semana'], [-1, 'Semana anterior']].map(([off, lbl]) => (
                <button key={off} onClick={() => setWeekOffset(off)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    weekOffset === off ? 'bg-white text-green-700 shadow-sm' : 'text-slate-400 hover:text-slate-600'
                  }`}>{lbl}</button>
              ))}
            </div>
            <span className="text-xs text-slate-400">{weekLabel(ws)}</span>

            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wide mr-1">Competencias</span>
              {COMP_TRANSVERSALES.map(({ id, label }) => {
                const on = selected.includes(id)
                return (
                  <button key={id} title={label}
                    onClick={() => setCompFilter(toggleArr(selected, id))}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                      on ? 'bg-violet-600 border-violet-600 text-white' : 'bg-white border-slate-200 text-slate-400 hover:border-violet-300'
                    }`}>{id}</button>
                )
              })}
              {compFilter !== null && (
                <button onClick={() => setCompFilter(null)} className="text-[11px] text-slate-400 hover:text-slate-600 underline ml-1">
                  usar las mías
                </button>
              )}
            </div>

            <label className="flex items-center gap-1.5 text-xs text-slate-500 cursor-pointer ml-auto">
              <input type="checkbox" checked={onlySum} onChange={e => setOnlySum(e.target.checked)} className="accent-green-700" />
              Solo con sumativa {sumCount > 0 && <span className="text-red-500 font-bold">({sumCount})</span>}
            </label>
          </div>

          <p className="px-4 pt-3 text-[11px] text-slate-400">
            {selected.length === 0
              ? 'Mostrando todas las materias. Marca competencias para ver solo las que coinciden.'
              : 'Materias que trabajan al menos una de las competencias marcadas; primero las que comparten más.'}
          </p>

          {/* Tarjetas */}
          {visible.length === 0 ? (
            <div className="p-8 text-center text-slate-300 text-sm">
              {others.length === 0 ? 'Ninguna otra materia ha registrado plan esa semana' : 'Ninguna materia coincide con el filtro'}
            </div>
          ) : (
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visible.map(p => (
                <div key={p.id} className={`rounded-xl border p-3 space-y-2 ${p.shared.length > 0 ? 'border-violet-200 bg-violet-50/30' : 'border-slate-200'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-700">{subLabel(p.subjectId)}</span>
                    {p.shared.length > 0 && (
                      <span className="text-[10px] font-bold text-violet-700 bg-violet-100 px-2 py-0.5 rounded-full shrink-0">
                        {p.shared.length} en común
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {(p.compTransversales || []).map(c => (
                      <span key={c} className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        p.shared.includes(c) ? 'bg-violet-600 text-white' : 'bg-slate-100 text-slate-400'
                      }`}>{c}</span>
                    ))}
                    {p.evaluacion?.map(e => (
                      <span key={e} className={`text-[10px] px-1.5 py-0.5 rounded-full font-semibold ${
                        e === 'Sumativa' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                      }`}>{e}</span>
                    ))}
                    {p.screenMinutes > 0 && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full font-semibold bg-sky-100 text-sky-700">iPad {fmtMin(p.screenMinutes)}</span>
                    )}
                  </div>
                  {p.actividades && <p className="text-xs text-slate-600 leading-relaxed line-clamp-4">{p.actividades}</p>}
                  {p.conexionProyecto && (
                    <p className="text-[11px] text-slate-500"><span className="font-bold text-slate-400">Proyecto: </span>{p.conexionProyecto}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

/* ─── Uso de pantallas (Early Childhood y Primary) ─────────────────────────── */

function ScreenTimeField({ minutes, onChange, left, others, subjects, grade, unavailable }) {
  const using   = minutes > 0
  const locked  = !using && left <= 0
  const over    = minutes > left
  const used    = SCREEN_LIMIT_MIN - left
  const pctOthers = Math.min(100, used / SCREEN_LIMIT_MIN * 100)
  const pctMine   = Math.min(100 - pctOthers, minutes / SCREEN_LIMIT_MIN * 100)
  const subLabel  = (id) => subjects.find(s => s.id === id)?.label || id

  return (
    <div className={`rounded-2xl border p-4 space-y-3 ${locked ? 'border-slate-200 bg-slate-50' : 'border-sky-200 bg-sky-50/40'}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <label className={`flex items-center gap-2 text-sm font-bold ${locked ? 'text-slate-400 cursor-not-allowed' : 'text-slate-700 cursor-pointer'}`}>
          <input type="checkbox" checked={using} disabled={locked || unavailable}
            onChange={e => onChange(e.target.checked ? Math.min(45, left) : 0)}
            className="w-4 h-4 accent-sky-600" />
          {locked ? <Lock size={14} /> : <Tablet size={14} className="text-sky-600" />}
          Usaré iPad / pantallas esta semana
        </label>
        <span className="text-xs text-slate-500">
          {gradeLabel(grade)} · usado {fmtMin(used + (over ? 0 : minutes))} de {fmtMin(SCREEN_LIMIT_MIN)}
        </span>
      </div>

      {/* Barra: otros docentes + este plan */}
      <div className="h-2 rounded-full bg-slate-200 overflow-hidden flex">
        <div className="h-full bg-slate-400" style={{ width: `${pctOthers}%` }} />
        <div className={`h-full ${over ? 'bg-red-500' : 'bg-sky-500'}`} style={{ width: `${pctMine}%` }} />
      </div>

      {unavailable && (
        <p className="text-xs text-amber-600">No se pudo consultar el uso de pantallas del grado. Intenta recargar la página.</p>
      )}

      {locked && (
        <p className="text-xs text-slate-500 font-medium">
          Se alcanzó el límite de {fmtMin(SCREEN_LIMIT_MIN)} de pantallas para {gradeLabel(grade)} esta semana. Esta semana no se pueden usar pantallas en esta materia.
        </p>
      )}

      {using && (
        <div className="flex items-center gap-3 flex-wrap">
          <label className="text-xs font-bold text-slate-600 uppercase tracking-wider">Tiempo total en la semana</label>
          <input type="number" min={5} step={5} value={minutes}
            onChange={e => onChange(Math.max(0, Math.round(Number(e.target.value) || 0)))}
            className={`w-24 px-3 py-1.5 border rounded-xl text-sm focus:outline-none focus:ring-2 ${over ? 'border-red-300 focus:ring-red-300' : 'border-slate-200 focus:ring-sky-300'}`} />
          <span className="text-xs text-slate-500">min ({fmtMin(minutes)})</span>
          <span className={`text-xs font-semibold ml-auto ${over ? 'text-red-600' : 'text-slate-500'}`}>
            {over ? `Solo quedan ${fmtMin(left)} — reduce el tiempo para poder guardar` : `Disponible para ti: ${fmtMin(left)}`}
          </span>
        </div>
      )}

      {others.length > 0 && (
        <div className="flex flex-wrap gap-1.5 items-center">
          <span className="text-[11px] text-slate-400 font-semibold mr-1">Ya planeado:</span>
          {others.map((u, i) => (
            <span key={i} className="text-[11px] bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-full">
              {subLabel(u.subject_id)} · {fmtMin(u.minutes)}
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
