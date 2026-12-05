#!/usr/bin/env bash
# Opens the Railway PostgreSQL private tunnel for external clients (DBeaver,
# pgAdmin, TablePlus, psql) without publishing the database port. The tunnel
# stays open until Ctrl+C.
#
# It expects an authenticated CLI linked to the project:
#   railway login
#   railway link
#
# Optional environment variables:
#   RAILWAY_BIN             Railway CLI path (default: railway or ~/.railway/bin/railway)
#   RAILWAY_SERVICE         Database service name (default: Postgres)
#   RAILWAY_ENVIRONMENT     Railway environment (default: linked environment)
#   RAILWAY_TUNNEL_PORT     Local tunnel port (default: 5433)
set -euo pipefail

usage() {
    cat <<'EOF'
Opens the Railway PostgreSQL private tunnel for DBeaver/pgAdmin/psql.
The tunnel stays open until Ctrl+C.

Usage:
  ./deploy/railway-tunnel.sh [-p PORT] [-s SERVICE] [-e ENVIRONMENT]

Options:
  -p, --port PORT          Local port (default: 5433)
  -s, --service SERVICE    Database service name (default: Postgres)
  -e, --environment ENV    Railway environment (default: linked environment)
  -h, --help               Show this help

Environment variables:
  RAILWAY_BIN              Railway CLI path
  RAILWAY_SERVICE          Database service name
  RAILWAY_ENVIRONMENT      Railway environment
  RAILWAY_TUNNEL_PORT      Local tunnel port

Expects railway login and railway link. Railway prints the host, port, user,
password and database to use in DBeaver. Do not publish the database port.
EOF
}

service="${RAILWAY_SERVICE:-Postgres}"
environment="${RAILWAY_ENVIRONMENT:-}"
tunnel_port="${RAILWAY_TUNNEL_PORT:-5433}"

while (($#)); do
    case "$1" in
        -h|--help)
            usage
            exit 0
            ;;
        -p|--port)
            [[ $# -ge 2 ]] || { echo "tunnel: --port exige um valor" >&2; exit 2; }
            tunnel_port="$2"
            shift 2
            ;;
        -s|--service)
            [[ $# -ge 2 ]] || { echo "tunnel: --service exige um valor" >&2; exit 2; }
            service="$2"
            shift 2
            ;;
        -e|--environment)
            [[ $# -ge 2 ]] || { echo "tunnel: --environment exige um valor" >&2; exit 2; }
            environment="$2"
            shift 2
            ;;
        *)
            echo "tunnel: argumento desconhecido: $1" >&2
            usage >&2
            exit 2
            ;;
    esac
done

if [[ ! "$tunnel_port" =~ ^[0-9]+$ ]] \
    || ((tunnel_port < 1 || tunnel_port > 65535)); then
    echo "tunnel: porta inválida: $tunnel_port" >&2
    exit 2
fi

if [[ -n "${RAILWAY_BIN:-}" ]]; then
    railway_bin="$RAILWAY_BIN"
elif command -v railway >/dev/null 2>&1; then
    railway_bin="$(command -v railway)"
elif [[ -x "$HOME/.railway/bin/railway" ]]; then
    railway_bin="$HOME/.railway/bin/railway"
else
    echo "tunnel: Railway CLI não encontrado; instale e rode railway login" >&2
    exit 1
fi

if [[ ! -x "$railway_bin" ]]; then
    echo "tunnel: RAILWAY_BIN não é executável: $railway_bin" >&2
    exit 1
fi

if command -v ss >/dev/null 2>&1 \
    && ss -ltn "sport = :$tunnel_port" 2>/dev/null | grep -q LISTEN; then
    echo "tunnel: porta local $tunnel_port já está em uso; use -p ou RAILWAY_TUNNEL_PORT" >&2
    exit 1
fi

tunnel_args=(connect "$service" --ssh --tunnel-only -P "$tunnel_port")
if [[ -n "$environment" ]]; then
    tunnel_args+=(--environment "$environment")
fi

cleanup() {
    # railway connect detaches the ssh child, so also close the local listener.
    # The port was checked as free before the tunnel started.
    if command -v fuser >/dev/null 2>&1; then
        fuser -k -n tcp "$tunnel_port" >/dev/null 2>&1 || true
    elif command -v ss >/dev/null 2>&1; then
        local pids
        pids="$(ss -ltnp "sport = :$tunnel_port" 2>/dev/null \
            | sed -n 's/.*pid=\([0-9]*\).*/\1/p' | sort -u)"
        for pid in $pids; do
            kill "$pid" 2>/dev/null || true
        done
    fi
}

trap cleanup EXIT
trap 'exit 130' INT TERM

echo "tunnel: abrindo túnel privado para o serviço $service em 127.0.0.1:$tunnel_port" >&2
echo "tunnel: no DBeaver use PostgreSQL, host 127.0.0.1, porta $tunnel_port" >&2
echo "tunnel: os demais dados de conexão aparecem abaixo; Ctrl+C encerra" >&2
echo >&2

"$railway_bin" "${tunnel_args[@]}"
