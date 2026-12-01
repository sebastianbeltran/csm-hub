# Propuesta económica CSM Hub — BORRADOR (1 dic 2026)

Objetivo: al cerrar estas decisiones, generar un **Word (.docx)** en la carpeta del proyecto para enviar a las directivas del colegio.

## Decisiones ya tomadas
- **Modelo:** pago inicial por el desarrollo + mensualidad por administración, mantenimiento y actualización.
- **Mensualidad** (no anualidad), contrato anual de 12 meses.
- **Propiedad:** el código es de Sebastián; el colegio tiene licencia de uso y es dueño de sus datos.
- **Facturación:** persona natural.
- **Meta:** recibir aprox. **10–12 millones COP netos** por el desarrollo.

## Propuesta (pendiente de confirmar)

### 1. Desarrollo: $12.500.000 COP
Justificación:

a) Esfuerzo estimado por módulo (≈ 205 h — ajustar si hace falta):

| Módulo | Horas |
|---|---|
| Análisis, diseño y arquitectura (4 escuelas, roles, seguridad) | 30 |
| Dashboard, eventos y cumpleaños | 15 |
| Horario, timbre y horarios por docente | 30 |
| Reemplazos y notificaciones | 25 |
| Vigilancias (carga del Excel y vista diaria) | 15 |
| Lesson plan (rúbricas, trimestres, PDF, límite de pantallas) | 35 |
| College Counseling | 10 |
| Administración (usuarios, materias, enlaces) | 25 |
| Infraestructura, pruebas y puesta en marcha | 20 |
| **Total** | **≈ 205** |

b) Mercado: senior en Colombia 26–34 USD/h (lemon.io, Q3 2026) ≈ $100.000–140.000 COP/h (TRM aprox. 4.000, verificar).
205 h a precio de mercado ≈ $20,5–28,7 millones. A $12,5 M la hora queda en ~$61.000 → **descuento institucional ≥ 40 %**.

c) Valor (ejemplo con supuestos): 80 docentes × 20 min/semana ahorrados ≈ 1.000 h/año.

Neto: retención en la fuente probable 10–11 % (verificar con contador) → **≈ $11,1–11,25 M netos**.
Sin IVA si no es responsable de IVA. Pago: **50 % al firmar, 50 % al lanzar en producción**.

### 2. Mensualidad: $1.000.000 COP/mes
- Infraestructura: Supabase Pro (25 USD) + Vercel Pro (20 USD; el plan gratis no permite uso comercial) ≈ $185.000/mes.
- Administración: usuarios, horarios, Excel de vigilancias, trimestres, revisión de backups.
- Mantenimiento: errores, seguridad y actualizaciones.
- Hasta 8 h/mes de ajustes menores. Horas extra: $65.000. Funcionalidades grandes se cotizan aparte.

### 3. Condiciones
- Licencia de uso; el colegio es dueño de sus datos y recibe exportación completa al terminar el contrato.
- Tiempos: plataforma caída → respuesta 4 h, solución 24 h hábiles; errores menores → 72 h.
- Confidencialidad y cumplimiento de la Ley 1581 (protección de datos).
- Capacitación incluida: 1 sesión de administradores + 1 de docentes.

## Preguntas pendientes antes de hacer el Word
1. ¿Se mantienen $12.500.000 de desarrollo y $1.000.000/mes, o se ajustan?
2. Nombre completo de quien propone y a quién va dirigida (rector, consejo directivo…).
3. ¿Incluir la tabla de horas y la comparación con el mercado, o versión corta solo con valores?

## Fuentes
- https://lemon.io/rate-calculator/colombia/
- https://vercel.com/docs/plans/pro-plan
- https://www.cloudzero.com/blog/supabase-pricing/
- https://www.gerencie.com/tabla-de-retencion-en-la-fuente-2026.html
