# Belleza Clara — Manual para la dueña del estudio

Todo se maneja desde el navegador. No hace falta saber nada de computación más allá de escribir y hacer clic. Los botones tienen `*` cuando el dato es obligatorio, y **nada se guarda sin que confirmes** en la ventana "Confirmar".

Para empezar: pedile a quien te instaló el sistema que corra `pnpm dev` y abrí `http://localhost:5173`.

![Agenda semanal](docs/manual/01-agenda-semana.png)

## 1. Primero: tus servicios y empleadas

**Servicios** (menú de la izquierda): cada servicio tiene nombre, precio y categoría (Cabello, Uñas, Faciales, Depilación, Maquillaje, Corporal). No hay duración: sabés mejor que nadie que un mismo servicio sale distinto según la clienta.

- Botón **"Nuevo servicio"** → completás → **Agregar** → **Confirmar**.
- **"Editar"** en cualquier fila sirve también para **desactivarlo**: desmarcá "Servicio activo" y guardá. Un servicio inactivo no puede elegirse para citas nuevas, pero las citas viejas siguen intactas. Nunca se borra nada de la historia.

**Empleadas**: igual, con especialidad opcional y su estado activa/inactiva.

![Servicios](docs/manual/09-servicios.png)

## 2. Agendar una cita

Desde **Agenda**, botón **"Nueva cita"** (se abre una pantalla completa; podés cerrarla con la ✕, el botón Cancelar o la tecla Escape).

1. **Clienta**: empezá a escribir su nombre o teléfono en el buscador. Aparecen sugerencias mientras tipeás.
   - Si existe, hacé clic sobre ella (o llegá con las flechas ↑↓ y Enter).
   - Si no existe, elegí **"+ Nueva clienta"** y escribí nombre + teléfono. Se da de alta sola al guardar.
2. **Servicio y empleada**: solo se listan los activos.
3. **Fecha y hora**: elegí día y hora de inicio.
4. **Precio cobrado**: arranca con el precio del servicio, pero **podés cambiarlo** para esa cita (promoción, extra, descuento). Lo que pongas acá es lo que entra a la caja; no modifica la lista de precios.
5. **Notas**: opcional ("trae su esmalte", etc.).
6. **Crear cita** → revisá el resumen → **Confirmar**.

![Buscador de clientas](docs/manual/02-nueva-cita-buscador.png)
![Confirmación](docs/manual/04-confirmar-cita.png)

### Cuándo está cada una
La Agenda tiene cuatro vistas arriba: **Semana** (por defecto), **Día**, **Mes** y **Lista**. En Semana y Día, si hacés clic en un hueco del horario se abre el alta ya con esa fecha y hora escritas. En Mes, cada cuadrito muestra sus citas; clic en el número del día lo abre en vista Día.

![Vista mes](docs/manual/07-agenda-mes.png)

Arriba de todo están los **filtros**: buscar por nombre/teléfono, estado, categoría y fecha. La pantalla en la que estás queda escrita en la dirección del navegador: si copiás esa URL y se la mandás a otra persona (o volvés con el botón ← del navegador), aparece exactamente lo mismo.

## 3. Completar o cancelar una cita

En la Lista (o abriendo la cita desde el calendario) hay dos botones por cita pendiente: **Completar** y **Cancelar**. Preguntan antes de hacerlo.

- **Completar** = el servicio se prestó y se cobró: esa plata entra a la caja en la fecha de la cita.
- **Cancelar** = no cuenta como ingreso.
- Una vez completada o cancelada, no se puede volver a cambiar (evita doble conteo). Si te equivocaste, creá la nota en la cita correcta o avisá: el histórico no se edita a propósito.

![Ficha de la cita](docs/manual/08-ficha-cita.png)

## 4. Leer la caja

**Caja** (menú izquierdo) resume:

- **Ingresos**: suma de lo *cobrado* (el precio congelado de cada cita completada).
- **Gastos**: lo que registraste de egresos (insumos, limpieza, lo que sea).
- **Balance neto**: ingresos − gastos. Es tu número del período.

También ves el resumen arriba de la Agenda (sobre lo que estés filtrando): si filtrás "Uñas", el ingreso mostrado es solo de Uñas.

![Caja](docs/manual/11-caja.png)

### Registrar un gasto
Botón **"Registrar gasto"**: concepto, categoría, monto (escribilo con coma si tiene centavos: `2.500,50`) y fecha. Cada gasto puede luego **Editarse** o **Eliminarse** — al eliminarlo deja de contar en la caja pero queda anotado como "eliminado" para que puedas rastrearlo.

![Clientas](docs/manual/10-clientas.png)

## 5. Clientas

La pestaña **Clientas** muestra todas, aunque la cita las haya creado: cuántas veces vino, cuándo fue su última visita y cuánto gastó en total (solo completadas). Podés corregir nombre/teléfono con "Editar". Si cargás una clienta a mano con un teléfono que ya existe, se actualiza la existente en lugar de duplicarla.

## Errores comunes y qué hacer

| Qué ves | Qué significa | Qué hacer |
|---|---|---|
| "No se pudo conectar con el servidor" | La API no está corriendo | Pedí que vuelvan a correr `pnpm dev` |
| "Esta cita ya está completada o cancelada" | Ya cerraste esa cita | Estás queriendo cambiar algo ya cerrado; revisá la lista |
| "La cita no puede ser en el pasado" | Fecha/hora anterior a hoy | Corregí la fecha en el formulario |
| El campo marcado en rojo con un texto abajo | Falta o está mal escrito | Ajustá ese campo (los `*` son obligatorios) |
| "Se revirtió el cambio" | La guarda falló (caída o error del servidor) | Volvé a intentar; si persiste, anotá el horario en papel hasta restablecer la PC |

Un detalle honesto: **la caja agrupa por fecha de la cita**, no por el día en que hiciste clic en "Completar". Si atendiste el sábado y marcás completada el lunes, el ingreso figura el sábado.

## Atajos de teclado

- `Tab` recorre todo (botones, campos, filas); `Shift+Tab` vuelve.
- `Enter` activa el botón enfocado; en el buscador de clientas, `↑ ↓` mueven las sugerencias y `Enter` elige.
- `Escape` cierra la ventana abierta (primero la confirmación, después el formulario).
