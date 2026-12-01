import { format, parseISO, startOfWeek, addDays, differenceInCalendarDays } from 'date-fns'

// Trimestres: cada fila de academic_terms marca el INICIO de un trimestre de una escuela.
// Un trimestre termina el día antes de que empiece el siguiente (o sigue abierto si es el último).

export const mondayOf = (dateStr) =>
  format(startOfWeek(parseISO(dateStr), { weekStartsOn: 1 }), 'yyyy-MM-dd')

// Trimestres de una escuela, ordenados, con su fecha de fin calculada
export function schoolTerms(terms, schoolId) {
  const list = (terms || [])
    .filter(t => t.school_id === schoolId)
    .sort((a, b) => a.start_date.localeCompare(b.start_date))
  return list.map((t, i) => ({
    ...t,
    end_date: list[i + 1] ? format(addDays(parseISO(list[i + 1].start_date), -1), 'yyyy-MM-dd') : null,
  }))
}

// Trimestre al que pertenece una fecha (o null si es anterior al primero)
export function termForDate(terms, schoolId, dateStr) {
  if (!dateStr) return null
  const list = schoolTerms(terms, schoolId)
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].start_date <= dateStr) return list[i]
  }
  return null
}

// Número de semana dentro del trimestre: la semana del inicio es la Semana 1
export function termWeekNumber(term, weekStart) {
  if (!term || !weekStart) return null
  const days = differenceInCalendarDays(parseISO(weekStart), parseISO(mondayOf(term.start_date)))
  return days < 0 ? null : Math.floor(days / 7) + 1
}

// ¿La semana (lunes) cae dentro del trimestre? Se usa el lunes y el viernes de la semana.
export function weekInTerm(term, weekStart) {
  if (!term || !weekStart) return false
  const friday = format(addDays(parseISO(weekStart), 4), 'yyyy-MM-dd')
  return friday >= term.start_date && (!term.end_date || weekStart <= term.end_date)
}
