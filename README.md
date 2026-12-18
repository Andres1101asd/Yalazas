# Yalazas

Comandas, cocina, inventario y finanzas del restaurante. Next.js (App Router), TypeScript, Tailwind CSS y Supabase (Auth, PostgreSQL y RLS).

## Puesta en marcha

### 1. Crear la base de datos

1. Crea un proyecto en [supabase.com](https://supabase.com/dashboard).
2. Abre **SQL Editor** y ejecuta, en este orden, el contenido de:
   - `supabase/migrations/20261215000001_esquema.sql`
   - `supabase/migrations/20261215000002_seguridad_rls.sql`
   - `supabase/migrations/20261217000001_cocina_inventario.sql`
   - `supabase/migrations/20261217000002_cargos_mesero_cocinero.sql`
3. En **Authentication**, desactiva el registro público de usuarios ("Allow new users to sign up").

### 2. Crear el primer administrador

1. En **Authentication → Users → Add user**, crea tu cuenta con correo y contraseña.
2. En **SQL Editor**, con tu correo:

   ```sql
   update public.profiles set role = 'admin', active = true where email = 'tu-correo@ejemplo.com';
   ```

Las siguientes cuentas se crean desde **Ajustes → Usuarios**, o cada persona crea la suya en **Crea tu cuenta** (/registro) y queda como Mesero inactivo hasta que un admin la active. Las dos opciones necesitan la clave secreta (paso 3). El registro público de Supabase puede seguir desactivado: la web crea las cuentas desde el servidor.

### 3. Conectar la web

Copia `.env.example` como `.env.local` y completa la URL del proyecto y la clave **publishable**. Para dar de alta usuarios desde la web, añade también `SUPABASE_SECRET_KEY` (Project Settings → API Keys → Secret keys). Esa clave solo la usa el servidor para crear cuentas y nunca llega al navegador.

```powershell
npm install
npm run dev
```

Abre http://localhost:3000.

## Secciones

| Sección | Para qué sirve |
|---|---|
| Panel | Resumen del período: ingresos, egresos, balance, comandas, cocina en vivo, alertas de stock, platos más vendidos |
| Comandas | Elegir platos de la carta, mesa y pago, y enviar a cocina. Al enviar se descuentan los insumos y se registra el ingreso |
| Cocina | Tablero por estado (por preparar, en preparación, listo). Se marca cada plato y se avanza la comanda |
| Inventario | Stock de cada insumo con alertas de stock bajo, lo que falta para el mínimo, porciones por plato, compras y ajustes |
| Carta y recetas | Platos con precio y receta (insumos por porción), costo y margen |
| Ingresos / Egresos | Detalle de ventas y gastos. Una compra de insumos con costo se anota sola como egreso |

Anular una comanda devuelve los insumos y borra su ingreso. Un cajero puede anularla mientras está pendiente; después, solo un admin.

## Permisos

Los aplica PostgreSQL con RLS, no el código de la web.

| | Mesero | Cocinero | Cajero | Admin |
|---|---|---|---|---|
| Comandas | Toma, entrega y anula pendientes | Sin acceso | Todo menos anular en preparación | Todo |
| Cocina | Ve cómo va | Marca platos, empieza y termina | Todo | Todo |
| Carta | Solo lectura | Solo lectura | Solo lectura | Crea y edita |
| Ingresos, egresos e inventario | Sin acceso | Sin acceso | Registra y ve los suyos, compras de insumos | Todo |
| Panel | Sin acceso | Sin acceso | Lo suyo | Todo |
| Usuarios y auditoría | Solo su perfil | Solo su perfil | Solo su perfil | Da de alta, cambia cargos, lee auditoría |

Una cuenta nueva nace inactiva y sin acceso a los datos. La hora y el operador de una venta nueva los pone la base de datos.

`npm run test:rls` prueba estas reglas en un PostgreSQL embebido, sin tocar tu proyecto.

## Despliegue en Vercel

1. Sube esta carpeta a un repositorio de GitHub (`.env.local` queda excluido).
2. En [vercel.com/new](https://vercel.com/new), importa el repositorio.
3. Añade `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` como variables de entorno **antes** de desplegar: se incorporan al compilar, así que si cambian hay que volver a desplegar.
4. En Supabase, **Authentication → URL Configuration**, pon la dirección final como Site URL.

El plan gratuito de Vercel (Hobby) es solo para uso personal no comercial.
