#!/usr/bin/env bash
# Instala o actualiza el tarifario en Ubuntu con PostgreSQL local.
# Crea solo cosas llamadas "tarifario": base, usuario de PostgreSQL y servicio.
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
carpeta=$PWD
fallar() { echo "ERROR: $*" >&2; exit 1; }

[ "$(id -u)" -ne 0 ] || fallar "ejecútalo con tu usuario normal, sin sudo."
for p in node npm psql sudo systemctl; do command -v "$p" >/dev/null || fallar "falta $p."; done
node -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>22||(a===22&&b>=13)?0:1)' ||
  fallar "se necesita Node.js 22.13 o superior."
nodo=$(readlink -f "$(command -v node)")

echo "1/4 Instalando componentes"
npm ci --omit=dev --no-fund --no-audit

if [ -f .env ]; then
  echo "2/4 Se conserva la configuración de .env"
else
  echo "2/4 Creando la base (puede pedir la contraseña de tu usuario del servidor)"
  sql() { (cd / && sudo -u postgres psql -X -v ON_ERROR_STOP=1 -qAt "$@"); }
  existe=$(sql -c "select (select count(*) from pg_roles where rolname='tarifario') + (select count(*) from pg_database where datname='tarifario')")
  [ "$existe" = 0 ] || fallar "ya existe una base o un usuario de PostgreSQL llamado tarifario, y no hay .env. No se cambió nada."
  puerto_db=$(sql -c "show port")
  puerto=$(node -e '
    const net=require("node:net");
    const probar=(p)=>p>3199?process.exit(1):net.createServer().once("error",()=>probar(p+1)).listen(p,function(){this.close(()=>console.log(p))});
    probar(3100)') || fallar "no hay puertos libres entre 3100 y 3199."
  clave=$(node -p 'require("node:crypto").randomBytes(24).toString("hex")')
  # La contraseña va por la entrada estándar para que no aparezca en la lista de procesos.
  echo "create role tarifario login password '$clave';" | sql
  sql -c "create database tarifario owner tarifario"
  sql -c "revoke all on database tarifario from public"
  (umask 077; cat >.env <<FIN
DB_MOTOR=pg
DB_HOST=127.0.0.1
DB_PUERTO=$puerto_db
DB_NOMBRE=tarifario
DB_USUARIO=tarifario
DB_CLAVE=$clave
PUERTO=$puerto
HTTPS=no
FIN
  )
fi

echo "3/4 Creando las tablas que falten"
npm run -s instalar

echo "4/4 Dejando la aplicación como servicio"
sudo tee /etc/systemd/system/tarifario.service >/dev/null <<FIN
[Unit]
Description=Tarifario interno
After=network.target postgresql.service

[Service]
User=$(id -un)
WorkingDirectory=$carpeta
ExecStart="$nodo" servidor/index.js
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
FIN
sudo systemctl daemon-reload
sudo systemctl enable -q tarifario
sudo systemctl restart tarifario

puerto=$(sed -n 's/^PUERTO=//p' .env)
puerto=${puerto:-3000}
for _ in $(seq 20); do
  if node -e 'fetch(`http://127.0.0.1:${process.argv[1]}/api/datos`).then(r=>process.exit(r.status===401?0:1),()=>process.exit(1))' "$puerto"; then
    echo
    echo "LISTO. Dirección: http://$(hostname -I | awk '{print $1}'):$puerto"
    echo "Ahora crea a cada persona con: npm run usuario"
    if sudo ufw status 2>/dev/null | grep -q '^Status: active'; then
      echo "El firewall está activo. Si no abre desde otro equipo: sudo ufw allow $puerto/tcp"
    fi
    exit 0
  fi
  sleep 1
done
fallar "el servicio no respondió. Mira el motivo con: sudo journalctl -u tarifario -n 50"
