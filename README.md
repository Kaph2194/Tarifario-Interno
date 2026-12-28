# Tarifario interno

Aplicación web para que varias personas mantengan los clientes y sus tarifas: cobro al cliente, pago al conductor y ganancia. Los datos se guardan en tu propio servidor SQL (SQL Server, MySQL/MariaDB o PostgreSQL).

Este repositorio solo contiene el código. **No subas aquí las tarifas, los clientes ni el archivo `.env`.**

## Instalación

Necesitas [Node.js 22.13 o superior](https://nodejs.org) en el equipo donde correrá la aplicación.

1. Crea en tu servidor SQL una base vacía llamada `tarifario` y un usuario con permiso para crear tablas en ella.
2. Descarga el proyecto e instala sus componentes:
   ```
   git clone https://github.com/Kaph2194/Tarifario-Interno.git
   cd Tarifario-Interno
   npm ci
   ```
3. Copia `.env.ejemplo` con el nombre `.env` y completa los datos de tu base.
4. Crea las tablas:
   ```
   npm run instalar
   ```
5. Crea a cada persona. Pide el correo, el nombre y la contraseña:
   ```
   npm run usuario
   ```
6. Carga las tarifas iniciales. Guarda el archivo en la carpeta `datos`, que no se sube a GitHub:
   ```
   npm run cargar -- datos/datos.json
   ```
7. Abre la aplicación:
   ```
   npm start
   ```
   En ese equipo se abre en `http://localhost:3000`. Desde otros equipos de la red, usa `http://NOMBRE-DEL-SERVIDOR:3000` y permite ese puerto en el firewall.

Para que siga abierta al cerrar la sesión o reiniciar el servidor, ejecútala como servicio.

Si las personas entrarán desde internet, publícala con HTTPS y pon `HTTPS=si` en `.env`. Sin HTTPS, úsala solo en la red de la oficina o por VPN.

## Personas

| Acción | Comando |
|---|---|
| Agregar o cambiar contraseña | `npm run usuario` |
| Quitar acceso | `npm run usuario -- --borrar correo@empresa.com` |

La sesión dura 12 horas. Los cambios de una persona aparecen a las demás en unos 15 segundos. Si dos editan la misma tarifa, la segunda recibe un aviso y no borra el cambio de la primera.

## Estructura

| Carpeta | Contenido |
|---|---|
| `publico/` | Página: `index.html`, estilos y código del navegador |
| `servidor/` | Servidor, conexión SQL y comandos |
| `prueba/` | Pruebas: `npm test` con `DB_NOMBRE` apuntando a una base de pruebas (borra las tablas del tarifario) |

Las tablas son `tarifario_clientes`, `tarifario_tarifas`, `tarifario_usuarios` y `tarifario_sesiones`. Haz copias de seguridad de esa base.
