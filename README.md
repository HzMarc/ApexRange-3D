# ApexRange 3D

Entrenador de puntería en primera persona (FPS Aim Trainer) en 3D construido con **React**, **TypeScript**, **Three.js**, **Recharts**, **Tailwind CSS** y **Firebase**. Diseñado para entrenar precisión, velocidad de reacción y seguimiento continuo mediante niveles progresivos, armas diferenciadas y analítica detallada por segundo.

---

## Características principales

### Modos de entrenamiento (7 sesiones por nivel)
Cada nivel organiza 7 sesiones agrupadas en 3 categorías:

- **Precisión**
  - **Estático**: 4 esferas simultáneas en posiciones aleatorias.
  - **Tela de Araña**: alterna entre objetivo central y periféricos; fallar un disparo reinicia al centro.
  - **Headshots**: siluetas con cuerpo cilíndrico redondeado (`1x` puntos) y cabeza esférica (`3x` puntos), con retroalimentación visual y sonora diferenciada.
- **Velocidad**
  - **Reacción**: objetivos temporales en posiciones aleatorias con medición del tiempo de reacción en milisegundos.
  - **Movimiento**: objetivos con trayectorias configurables (*Horizontal*, *Vertical* o *Aleatoria*) y velocidad ajustable (*Por nivel*, *Lenta*, *Media*, *Rápida*).
- **Seguimiento**
  - **Tracking Esfera**: puntuación continua por fracción de segundo mientras el puntero se mantiene dentro de la esfera.
  - **Tracking Personas**: modelos de personas que caminan, se detienen y giran; solo suma puntos cuando el puntero permanece sobre la cabeza.

### Progresión de niveles (1 al 5)
1. **Nivel 1 — Iniciación**
2. **Nivel 2 — Control** (requiere `1000` pts en Nivel 1)
3. **Nivel 3 — Precisión** (requiere `1400` pts en Nivel 2)
4. **Nivel 4 — Reflejos** (requiere `1800` pts en Nivel 3)
5. **Nivel 5 — Élite** (requiere `2200` pts en Nivel 4)

A medida que sube el nivel se reduce el radio de los objetivos, aumenta la velocidad de movimiento y disminuye el tiempo de permanencia en pantalla.

### Armas disponibles
- **Pistola Táctica P-09** (`9×19mm` · SEMI · 15 balas)
- **Revólver .357 Titan** (`.357 Magnum` · SEMI · 6 balas)
- **Subfusil Compacto VX-9** (`9mm Auto` · AUTO · 30 balas)

Cada arma cuenta con cadencia, retroceso de cámara/modelo, tiempo de recarga y síntesis de audio propia mediante Web Audio API.

### Cuentas, progreso en la nube y analítica
- **Autenticación con Firebase**: registro con correo/contraseña y verificación por correo, inicio de sesión con **Google**, recuperación de contraseña y **Modo invitado** (sin guardado en la nube).
- **Guardado en Firestore**: perfil de jugador (`nickname`, proveedores vinculados), récords por nivel/sesión y estadísticas globales acumuladas.
- **Pantalla de resultados en vista única**: tarjetas de métricas clave, gráficas interactivas con **Recharts** (*Vista Dual*, *Precisión/Seguimiento* y *Reacción por segundo* con línea de promedio) y exportación de **informe completo en HTML**.

---

## Controles

| Acción | Control |
| --- | --- |
| Moverse | `W` `A` `S` `D` |
| Apuntar con mira (ADS) | `Clic derecho` |
| Disparar | `Clic izquierdo` |
| Recargar | `R` |
| Cambiar de arma | `1` · `2` · `3` |
| Silenciar / activar sonido | `M` |
| Pausar | `Esc` |
| Repetir sesión (en resultados) | `R` |
| Siguiente sesión (en resultados) | `Enter` |

---

## Stack tecnológico

- **UI y estado**: React 19, TypeScript, Tailwind CSS v4, Lucide React
- **Motor 3D y audio**: Three.js, Web Audio API
- **Gráficas**: Recharts
- **Backend / Auth / DB**: Firebase Authentication y Cloud Firestore
- **Empaquetado**: Vite

---

## Estructura del proyecto

```text
├── firebase-applet-config.json   # Configuración del proyecto Firebase
├── firebase-blueprint.json       # Esquema de datos Firestore
├── firestore.rules               # Reglas de seguridad de Firestore
├── index.html                    # Entrada HTML y metadatos
├── package.json                  # Dependencias y scripts
└── src/
    ├── App.tsx                   # Orquestación de estado, auth y motor 3D
    ├── firebase.ts               # Inicialización de Firebase Auth y Firestore
    ├── components/
    │   ├── AuthScreen.tsx        # Login, registro, verificación, Google e invitado
    │   ├── Crosshair.tsx         # Mira dinámica, indicador de impacto y recarga
    │   ├── GameHUD.tsx           # HUD en partida (munición, puntaje, tiempo)
    │   ├── Overlays.tsx          # Menú principal, sala previa, pausa y resultados
    │   └── SessionAnalyticsCharts.tsx # Gráficas Recharts por segundo
    ├── game/
    │   ├── AimEngine.ts          # Escena Three.js, física de disparo y modos
    │   ├── audio.ts              # Síntesis de sonido procedural
    │   ├── levels.ts             # Configuración de los 5 niveles y 7 sesiones
    │   ├── textures.ts           # Texturas procedurales de la arena
    │   ├── weapons.ts            # Especificaciones de armas y retroceso
    │   └── models/               # Modelos 3D (manos/armas y siluetas)
    ├── services/
    │   ├── reportExport.ts       # Generación y descarga de informe HTML
    │   └── userAccountService.ts # Lectura y guardado de perfiles en Firestore
    └── types/
        └── game.ts               # Tipos TypeScript compartidos
```

---

## Instalación y ejecución local

1. **Instalar dependencias**:
   ```bash
   npm install
   ```

2. **Configurar Firebase**:
   - Asegúrate de contar con la configuración válida en `firebase-applet-config.json`.
   - En **Firebase Console → Authentication → Sign-in method**, habilita los proveedores **Correo electrónico/contraseña** y **Google**.
   - Verifica que el dominio de ejecución (`localhost` o dominio de producción) figure en **Authorized domains**.

3. **Ejecutar en desarrollo**:
   ```bash
   npm run dev
   ```
   La aplicación se sirve en `http://localhost:3000`.

4. **Verificar tipos y compilar para producción**:
   ```bash
   npm run lint
   npm run build
   ```
