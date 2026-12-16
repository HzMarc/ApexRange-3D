import { AimStats, SessionRecordsMap } from '../types/game';
import { WEAPONS } from '../game/weapons';

export function downloadCompleteReport(
  stats: AimStats,
  recordsMap: SessionRecordsMap,
): void {
  const now = new Date();
  const dateStr = now.toLocaleString('es-ES', {
    dateStyle: 'long',
    timeStyle: 'short',
  });
  const stamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0',
  )}-${String(now.getDate()).padStart(2, '0')}_${String(now.getHours()).padStart(
    2,
    '0',
  )}-${String(now.getMinutes()).padStart(2, '0')}`;

  const weapon = WEAPONS[stats.weaponId];
  const mins = Math.floor(stats.duration / 60);
  const secs = stats.duration % 60;
  const durationLabel = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const reactionLabel =
    stats.avgReactionMs > 0
      ? `${stats.avgReactionMs} ms (mín. ${stats.minReactionMs} ms · máx. ${stats.maxReactionMs} ms)`
      : 'Sin registros';

  const recordKey = `${stats.level}-${stats.sessionIndex}`;
  const bestRecord = recordsMap[recordKey] ?? {
    bestScore: 0,
    bestAccuracy: 0,
    bestHits: 0,
  };

  const html = `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Informe Completo — ApexRange 3D</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #1e293b; max-width: 860px; margin: 40px auto; padding: 0 20px; line-height: 1.6; }
    h1 { color: #ea580c; border-bottom: 3px solid #ea580c; padding-bottom: 8px; }
    h2 { color: #0f172a; margin-top: 28px; border-left: 4px solid #ea580c; padding-left: 10px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
    th { background-color: #f1f5f9; }
    .meta { background: #f8fafc; border: 1px solid #e2e8f0; padding: 12px 16px; border-radius: 6px; }
  </style>
</head>
<body>
  <h1>Informe de Desarrollo y Resultados — ApexRange 3D</h1>
  <div class="meta">
    <p><strong>Fecha del informe:</strong> ${dateStr}</p>
    <p><strong>Carpeta destino sugerida en Google Drive:</strong> Mi unidad / ApexRange 3D</p>
    <p><strong>Tecnologías:</strong> Three.js (WebGL PBR), React 19, TypeScript, Tailwind CSS, Web Audio API, HTML5 Canvas, Pointer Lock API</p>
  </div>

  <h2>1. Resultados de la Última Sesión</h2>
  <table>
    <tr><th>Métrica</th><th>Valor</th></tr>
    <tr><td>Nivel y Sesión</td><td>Nivel ${stats.level} — Sesión ${stats.sessionIndex + 1}: ${stats.sessionName} (${durationLabel} min)</td></tr>
    <tr><td>Arma utilizada</td><td>${weapon.name} (${weapon.caliber} · ${weapon.fireMode})</td></tr>
    <tr><td>Puntuación total</td><td><strong>${stats.score} pts</strong></td></tr>
    <tr><td>Impactos / Fallos (Ritmo)</td><td>${stats.hits} / ${stats.misses} (${stats.hitsPerMinute} impactos/min)</td></tr>
    <tr><td>Precisión</td><td>${Math.round(stats.accuracy)}%</td></tr>
    <tr><td>Headshots / Cuerpo</td><td>${stats.headshots} / ${stats.bodyHits}</td></tr>
    <tr><td>Tiempo sobre objetivo (Tracking)</td><td>${Math.round(stats.trackingPercent)}%</td></tr>
    <tr><td>Mejor racha</td><td>${stats.bestStreak}</td></tr>
    <tr><td>Tiempo de reacción</td><td>${reactionLabel}</td></tr>
    <tr><td>Recargas realizadas</td><td>${stats.reloadsCount}</td></tr>
    <tr><td>Récord en esta sesión</td><td>${bestRecord.bestScore} pts (${Math.round(bestRecord.bestAccuracy)}%)</td></tr>
  </table>

  <h2>2. Historial Completo de Cambios desde el Primer Prompt</h2>
  <table>
    <tr><th>Versión / Iteración</th><th>Cambios implementados y archivos afectados</th></tr>
    <tr>
      <td><strong>Fase 1 — Base 3D y Sala de Tiro</strong></td>
      <td>
        <ul>
          <li><code>src/game/models/room.ts</code>: Sala blanco/gris con iluminación de estudio y líneas de distancia.</li>
          <li><code>src/game/AimEngine.ts</code>: Motor FPS en Three.js contra esferas naranja, partículas de impacto y detección de GPU por software.</li>
          <li><code>src/game/audio.ts</code>: Síntesis Web Audio API para disparos por arma e impactos.</li>
          <li><code>src/components/Crosshair.tsx</code>: Puntero rojo centrado con expansión por retroceso y confirmación de acierto.</li>
        </ul>
      </td>
    </tr>
    <tr>
      <td><strong>Fase 2 — Disparo Izquierdo, Recarga y Pantalla Limpia</strong></td>
      <td>
        <ul>
          <li><code>src/game/AimEngine.ts</code> y <code>src/game/weapons.ts</code>: Cambio de disparo a clic izquierdo, apuntado (ADS) con clic derecho, sistema de munición por cargador y recarga con tecla <code>R</code>.</li>
          <li><code>src/components/GameHUD.tsx</code>: Limpieza de pantalla eliminando textos permanentes.</li>
        </ul>
      </td>
    </tr>
    <tr>
      <td><strong>Fase 3 — Manos Orgánicas Realistas e Informe Local</strong></td>
      <td>
        <ul>
          <li><code>src/game/models/weaponRig.ts</code> y <code>src/game/textures.ts</code>: Reconstrucción de las manos con malla anatómica continua (<code>BufferGeometry</code> lofted sin uniones geométricas), textura de piel realista con nudillos/uñas, guantes tácticos y cargadores 3D extraíbles.</li>
          <li><code>src/services/reportExport.ts</code> y <code>src/components/Overlays.tsx</code>: Eliminación del inicio de sesión y exportación directa del informe en HTML listo para guardar en Drive.</li>
        </ul>
      </td>
    </tr>
    <tr>
      <td><strong>Fase 4 — Interfaz Limpia de Niveles 1–5 y Sesiones</strong></td>
      <td>
        <ul>
          <li><code>src/game/models/room.ts</code> y <code>src/game/AimEngine.ts</code>: Eliminación completa de la mesa y la computadora para despejar el campo de tiro.</li>
          <li><code>src/game/levels.ts</code> y <code>src/types/game.ts</code>: Sistema progresivo de Niveles 1 al 5 con sesiones y tiempos variables.</li>
          <li><code>src/components/Overlays.tsx</code> y <code>src/App.tsx</code>: Nueva interfaz limpia para elegir nivel, sesión, arma y consultar récords individuales por sesión.</li>
        </ul>
      </td>
    </tr>
    <tr>
      <td><strong>Fase 5 — Reinicio en Tela de Araña, Botón Empezar y Barra de Recarga</strong></td>
      <td>
        <ul>
          <li><code>src/game/AimEngine.ts</code>: Reinicio al centro al fallar en <em>Tela de Araña</em> y estado previo <code>ready</code> antes de iniciar cronómetro y movimiento.</li>
          <li><code>src/components/Crosshair.tsx</code>: Barra de recarga semitransparente ubicada justo debajo del puntero rojo.</li>
        </ul>
      </td>
    </tr>
    <tr>
      <td><strong>Fase 6 — Reacción, Movimiento Configurable, Headshots y Tracking</strong></td>
      <td>
        <ul>
          <li><code>src/game/models/targets.ts</code>: Nuevos modelos 3D procedurales de silueta (cilindro redondeado + esfera cabeza con hitboxes independientes) y persona articulada que camina, gira, se detiene y reanuda la marcha.</li>
          <li><code>src/game/AimEngine.ts</code> y <code>src/game/audio.ts</code>: Sesiones de <em>Velocidad/Reacción</em> (objetivos temporales de 0.5–2.0s), <em>Movimiento</em> (horizontal, vertical y aleatorio), <em>Headshots</em> (3x cabeza / 1x cuerpo con audio y partículas diferenciadas), <em>Tracking</em> continuo de esfera y <em>Tracking de Personas</em> (solo suma sobre la cabeza).</li>
          <li><code>src/components/Overlays.tsx</code> y <code>src/components/GameHUD.tsx</code>: Opciones rápidas de duración (30/60/120s), velocidad (lenta/media/rápida), trayectoria, tiempo de reacción y reporte de porcentaje sobre objetivo y fallos.</li>
        </ul>
      </td>
    </tr>
    <tr>
      <td><strong>Fase 7 — Rediseño del Menú Principal (Escala 80%, Categorías y Progreso)</strong></td>
      <td>
        <ul>
          <li><code>src/components/Overlays.tsx</code>: Escala al 80% centrada sin scroll solo en el menú principal, agrupación por categorías (<em>Precisión</em>, <em>Velocidad</em>, <em>Seguimiento</em>), tarjetas con récord/precisión/flecha de tendencia/etiqueta <em>Nueva</em>, selector de arma con siluetas y niveles con estrellas y candados de desbloqueo.</li>
          <li><code>src/components/Overlays.tsx</code> y <code>src/App.tsx</code>: Botón <strong>Personalizar</strong> contextual por sesión con chips naranjas unificados (<code>Por nivel</code>), botón <strong>Continuar</strong>, y modales de <strong>Estadísticas</strong> y <strong>Ajustes</strong> (sensibilidad, mira, FOV y volumen).</li>
          <li><code>src/game/AimEngine.ts</code> y <code>src/game/audio.ts</code>: Soporte dinámico de FOV base y control maestro de volumen.</li>
        </ul>
      </td>
    </tr>
    <tr>
      <td><strong>Fase 8 — Cuentas de Jugador (Correo, Google y Progreso en la Nube)</strong></td>
      <td>
        <ul>
          <li><code>src/firebase.ts</code>, <code>src/services/userAccountService.ts</code> y <code>firestore.rules</code>: Integración de Firebase Authentication y Cloud Firestore con reglas estrictas de propiedad por usuario y verificación de correo.</li>
          <li><code>src/components/AuthScreen.tsx</code>: Pantalla de acceso con registro (nickname, correo, contraseña segura de 8+ caracteres, confirmación y enlace de verificación), inicio de sesión con protección contra fuerza bruta, opción <em>Mantener sesión iniciada</em>, recuperación de contraseña, botón <em>Continuar con Google</em>, vinculación de cuentas duplicadas y acceso opcional como invitado sin guardado de récords.</li>
          <li><code>src/components/Overlays.tsx</code> y <code>src/App.tsx</code>: Menú superior derecho del jugador (<em>Perfil</em> con edición de nickname y vinculación Google, <em>Estadísticas</em> y <em>Cerrar sesión</em>) y sincronización por cuenta de récords, precisión y progreso de niveles.</li>
        </ul>
      </td>
    </tr>
    <tr>
      <td><strong>Fase 9 — Gráficos Estadísticos por Segundo con Recharts</strong></td>
      <td>
        <ul>
          <li><code>src/game/AimEngine.ts</code> y <code>src/types/game.ts</code>: Registro telemétrico segundo a segundo durante cada partida (precisión acumulada, precisión por segundo, impactos, fallos, seguimiento y tiempo de reacción).</li>
          <li><code>src/components/SessionAnalyticsCharts.tsx</code> y <code>src/components/Overlays.tsx</code>: Gráficos interactivos con Recharts al finalizar cada sesión para analizar la evolución de la precisión (o seguimiento) y el tiempo de reacción por segundo, con selector de vista y tooltips detallados.</li>
        </ul>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Informe_ApexRange_3D_${stamp}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
