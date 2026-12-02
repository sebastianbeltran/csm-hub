# Propuesta de Servicios de Software
**CSM Hub Docente — Plataforma de Gestión para Docentes**

---

**Bogotá, 1 de diciembre de 2026**

**Señor**
**[Rector: verificar nombre completo]**
**Rector, Colegio Santa María**
**Bogotá D.C.**

Respetado rector,

Me permito presentar la siguiente propuesta de servicios de software para la plataforma **CSM Hub Docente**, herramienta digital desarrollada a medida para centralizar y optimizar la gestión académica y administrativa de los docentes del Colegio Santa María.

---

## 1. Descripción de la plataforma

CSM Hub Docente es una aplicación web interna, accesible desde cualquier navegador, que integra en un solo lugar los procesos del día a día docente. Incluye los siguientes módulos:

| Módulo | Descripción |
|---|---|
| **Dashboard y calendario** | Vista semanal/mensual de eventos institucionales, cumpleaños y actividades por sección |
| **Plan semanal (Lesson Plan)** | Formulario digital por materia y grado; reemplaza el Excel compartido; exporta PDF |
| **Horario docente** | Vista personalizada del horario de cada docente con eventos de coordinación superpuestos |
| **Reemplazos** | Solicitud y gestión de reemplazos con notificación a los docentes disponibles |
| **Vigilancias del día** | Carga del Excel institucional; muestra quién vigila descansos, almuerzo y carros/rutas |
| **College Counseling** | Registro y seguimiento de citas de orientación profesional |
| **Administración** | Gestión de usuarios, materias, eventos, horarios y configuración por sección |
| **Multi-sección** | Soporte para Early Childhood, Primary, Middle School y High School en una sola plataforma |

**Autenticación:** Google SSO con cuentas institucionales `@csm.edu.co` — sin contraseñas adicionales.
**Seguridad:** datos protegidos por roles y permisos a nivel de base de datos (RLS en PostgreSQL/Supabase).
**Acceso:** los docentes solo ven sus propios datos; coordinadores y directivos ven los de su sección.

---

## 2. Propuesta económica

### 2.1 Desarrollo: $12.500.000 COP

Pago único por el desarrollo, configuración, pruebas y puesta en marcha de la plataforma completa para las cuatro secciones del colegio (~80 docentes).

**Forma de pago:**
- 50 % al firma del contrato: **$6.250.000 COP**
- 50 % al lanzamiento en producción: **$6.250.000 COP**

> Nota: sujeto a retención en la fuente según la tarifa vigente (aprox. 10–11 %, a verificar con el área contable del colegio). Facturación como persona natural. No aplica IVA si no soy responsable del régimen.

### 2.2 Administración y mantenimiento: $1.000.000 COP/mes

Contrato de 12 meses, renovable anualmente. Cubre:

- **Infraestructura:** Supabase Pro + Vercel Pro (uso comercial) — aprox. $185.000/mes
- **Administración continua:** actualización de horarios, carga de nuevos calendarios, gestión de cuentas, copia de seguridad
- **Mantenimiento:** corrección de errores, parches de seguridad y actualizaciones menores
- **Ajustes menores incluidos:** hasta 8 horas/mes de cambios pequeños sin costo adicional
- **Horas adicionales:** $65.000 COP/hora
- **Funcionalidades nuevas:** se cotizan por separado como proyectos independientes

---

## 3. Condiciones generales

- **Propiedad intelectual:** el código fuente es propiedad del desarrollador. El Colegio Santa María recibe una licencia de uso exclusiva mientras el contrato esté vigente.
- **Propiedad de los datos:** el colegio es dueño total de sus datos. Al terminar el contrato se entrega exportación completa en formato estándar (CSV / JSON).
- **Tiempos de respuesta:**
  - Plataforma fuera de servicio: respuesta en 4 h, solución en 24 h hábiles
  - Errores menores: solución en 72 h hábiles
  - Solicitudes de ajuste: estimación en 5 días hábiles
- **Capacitación incluida:** una sesión para administradores de sección y una sesión de onboarding para docentes.
- **Confidencialidad:** cumplimiento de la Ley 1581 de 2012 (protección de datos personales).
- **Uso permitido:** plataforma de uso exclusivo del Colegio Santa María; no puede ser cedida, sublicenciada ni compartida con terceros.

---

## 4. Resumen económico

| Concepto | Valor |
|---|---|
| Desarrollo (pago único) | $12.500.000 COP |
| — Al firma del contrato (50 %) | $6.250.000 COP |
| — Al lanzamiento (50 %) | $6.250.000 COP |
| Administración y mantenimiento | $1.000.000 COP/mes |
| Contrato mínimo | 12 meses |
| **Inversión total año 1** | **$24.500.000 COP** |

---

Quedo atento a cualquier pregunta o ajuste. Esta propuesta tiene una vigencia de 30 días a partir de la fecha de emisión.

Cordialmente,

**Juan Sebastián Beltrán**
Desarrollador de software
juansbeltran1997@gmail.com

---

*CSM Hub Docente — github.com/sebastianbeltran/csm-hub*
