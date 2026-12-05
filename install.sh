#!/bin/sh
set -eu
umask 077

repo_url=https://raw.githubusercontent.com/PXR05/cadence/main
target=
protocol=
domain=
assume_yes=false
dry_run=false
interactive=false
reuse_env=false
config_given=false

usage() {
  cat <<'EOF'
Usage: sh install.sh [options]

Set up Cadence with Docker Compose. Without options the installer asks for a
deployment directory, protocol, and domain.

  --dir PATH        Deployment directory (default: ~/cadence)
  --protocol P      http or https (default: http)
  --domain HOST     Hostname or host:port (default: localhost)
  --yes             Use defaults without asking
  --dry-run         Show the plan without writing files or starting Docker
  --help            Show this help
EOF
}

fail() {
  printf 'Error: %s\n' "$*" >&2
  exit 1
}

while [ "$#" -gt 0 ]; do
  case $1 in
    --dir)
      [ "$#" -ge 2 ] || fail '--dir requires a path.'
      target=$2
      shift 2
      ;;
    --protocol)
      [ "$#" -ge 2 ] || fail '--protocol requires a value.'
      protocol=$2
      config_given=true
      shift 2
      ;;
    --domain)
      [ "$#" -ge 2 ] || fail '--domain requires a value.'
      domain=$2
      config_given=true
      shift 2
      ;;
    --yes|-y)
      assume_yes=true
      shift
      ;;
    --dry-run)
      dry_run=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      fail "Unknown option: $1. See --help."
      ;;
  esac
done

case $protocol in
  ''|http|https) ;;
  *) fail 'Protocol must be http or https.' ;;
esac

valid_domain() {
  printf '%s\n' "$1" |
    grep -Eq '^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?$|^\[[0-9A-Fa-f:]+\](:[0-9]{1,5})?$'
}

if [ -n "$domain" ] && ! valid_domain "$domain"; then
  fail "Invalid domain: $domain. Use a hostname or host:port, without a scheme or path."
fi

if ! $dry_run; then
  command -v docker >/dev/null 2>&1 ||
    fail 'Docker is not installed. Install Docker Engine or Docker Desktop, then rerun.'
  docker compose version >/dev/null 2>&1 ||
    fail 'The Docker Compose plugin is required. Install it, then rerun.'
  docker info >/dev/null 2>&1 ||
    fail 'Docker is not running or is not accessible to this user. Start Docker, fix permissions, then rerun.'
fi

if ! $assume_yes; then
  if ! (exec 3<>/dev/tty) 2>/dev/null; then
    fail 'No interactive terminal. Rerun with --yes, or pass --dir, --protocol, and --domain.'
  fi
  exec 3<>/dev/tty
  interactive=true
fi

ask() {
  label=$1
  default_value=$2
  answer=

  printf '  %s [%s]: ' "$label" "$default_value" >&3
  IFS= read -r answer <&3 || fail 'Input interrupted.'
  printf '%s' "${answer:-$default_value}"
}

confirm() {
  label=$1
  default_answer=$2
  hint=y/N
  if [ "$default_answer" = y ]; then hint=Y/n; fi

  while :; do
    printf '  %s [%s]: ' "$label" "$hint" >&3
    answer=
    IFS= read -r answer <&3 || fail 'Input interrupted.'
    case ${answer:-$default_answer} in
      [yY]|[yY][eE][sS]) return 0 ;;
      [nN]|[nN][oO]) return 1 ;;
      *) printf '  Enter y or n.\n' >&3 ;;
    esac
  done
}

ask_protocol() {
  while :; do
    value=$(ask 'Protocol (http or https)' "$1")
    case $value in
      http|https) printf '%s' "$value"; return 0 ;;
      *) printf '  Enter http or https.\n' >&3 ;;
    esac
  done
}

ask_domain() {
  while :; do
    value=$(ask 'Domain (host or host:port)' "$1")
    if valid_domain "$value"; then
      printf '%s' "$value"
      return 0
    fi
    printf '  Invalid host. Use a hostname or host:port, without a scheme or path.\n' >&3
  done
}

printf '\nCadence setup\n\n'

if [ -z "$target" ]; then
  default_target=$HOME/cadence
  if $interactive; then
    target=$(ask 'Deployment directory' "$default_target")
  else
    target=$default_target
  fi
fi

case $target in
  '~') target=$HOME ;;
  '~/'*) target=$HOME/${target#\~/} ;;
esac

env_protocol=http
env_domain=localhost
if [ -f "$target/.env" ]; then
  env_protocol=$(sed -n 's/^PROTOCOL=//p' "$target/.env" | head -n 1 | tr -d '\r')
  env_domain=$(sed -n 's/^DOMAIN=//p' "$target/.env" | head -n 1 | tr -d '\r')
  [ -n "$env_protocol" ] || env_protocol=http
  [ -n "$env_domain" ] || env_domain=localhost
fi

if [ -f "$target/.env" ] && ! $config_given; then
  if $assume_yes; then
    reuse_env=true
  elif confirm "Reuse the existing .env in $target?" y; then
    reuse_env=true
  fi
fi

if $reuse_env; then
  protocol=$env_protocol
  domain=$env_domain
  printf '  Using the existing .env\n'
else
  if [ -z "$protocol" ]; then
    if $interactive; then
      protocol=$(ask_protocol "$env_protocol")
    else
      protocol=$env_protocol
    fi
  fi
  if [ -z "$domain" ]; then
    if $interactive; then
      domain=$(ask_domain "$env_domain")
    else
      domain=$env_domain
    fi
  fi
fi

case $protocol in
  http|https) ;;
  *) fail 'Protocol must be http or https.' ;;
esac
valid_domain "$domain" ||
  fail "Invalid domain: $domain. Use a hostname or host:port, without a scheme or path."

if [ "$protocol" = https ] && $interactive; then
  printf '  https needs a reverse proxy forwarding to http://127.0.0.1:6128.\n' >&3
fi

if $dry_run; then
  printf '\nDry run\n'
  printf 'Directory: %s\n' "$target"
  printf 'Compose:   download to %s/compose.yaml\n' "$target"
  if $reuse_env; then
    printf 'Env:       reuse %s/.env\n' "$target"
  else
    printf 'Env:       write %s/.env\n' "$target"
    printf '           PROTOCOL=%s\n' "$protocol"
    printf '           DOMAIN=%s\n' "$domain"
  fi
  printf 'Start:     cd %s && docker compose up -d\n' "$target"
  exit 0
fi

mkdir -p -- "$target" || fail "Could not create $target."
cd -- "$target" || fail "Could not enter $target."

tmp_dir=$(mktemp -d ./.cadence-install.XXXXXX) || fail 'Could not create a temporary directory.'
cleanup() {
  rm -rf -- "$tmp_dir"
}
trap cleanup 0
trap 'exit 130' INT
trap 'exit 143' TERM

download() {
  url=$1
  output=$2

  if command -v curl >/dev/null 2>&1; then
    curl -qfsSL --retry 3 --connect-timeout 15 \
      --proto '=https' --proto-redir '=https' -o "$output" "$url"
  elif command -v wget >/dev/null 2>&1; then
    wget -qO "$output" "$url"
  else
    fail 'Install curl or wget to download the deployment files, then rerun.'
  fi
}

printf 'Downloading compose.yaml\n'
download "$repo_url/compose.yaml" "$tmp_dir/compose.yaml" ||
  fail 'Could not download compose.yaml. Check your connection and rerun.'
[ -s "$tmp_dir/compose.yaml" ] || fail 'The downloaded compose.yaml is empty.'

if [ -f compose.yaml ]; then
  if cmp -s "$tmp_dir/compose.yaml" compose.yaml; then
    :
  else
    cp -p compose.yaml compose.yaml.bak
    mv -f "$tmp_dir/compose.yaml" compose.yaml
    printf '  Updated compose.yaml (previous copy saved as compose.yaml.bak)\n'
  fi
else
  mv -f "$tmp_dir/compose.yaml" compose.yaml
fi

if $reuse_env; then
  chmod 600 .env
else
  printf 'Writing .env\n'
  download "$repo_url/.env.example" "$tmp_dir/env.example" ||
    fail 'Could not download .env.example. Check your connection and rerun.'

  sed -e "s|^PROTOCOL=.*|PROTOCOL=$protocol|" \
    -e "s|^DOMAIN=.*|DOMAIN=$domain|" \
    "$tmp_dir/env.example" | tr -d '\r' > "$tmp_dir/env"

  grep -Fqx "PROTOCOL=$protocol" "$tmp_dir/env" ||
    fail 'Could not set PROTOCOL in .env. The .env.example format may have changed.'
  grep -Fqx "DOMAIN=$domain" "$tmp_dir/env" ||
    fail 'Could not set DOMAIN in .env. The .env.example format may have changed.'

  if [ -f .env ]; then
    cp -p .env .env.bak
    chmod 600 .env.bak
    printf '  Previous .env saved as .env.bak\n'
  fi
  mv -f "$tmp_dir/env" .env
  chmod 600 .env
fi

printf '\nStarting Cadence\n'
if ! docker compose up -d; then
  printf '\nDocker Compose could not start the stack.\n' >&2
  printf 'Run: cd %s && docker compose logs\n' "$target" >&2
  exit 1
fi

running=false
attempt=0
while [ "$attempt" -lt 10 ]; do
  if docker compose ps --status running --services 2>/dev/null | grep -qx web; then
    running=true
    break
  fi
  attempt=$((attempt + 1))
  sleep 1
done

if ! $running; then
  printf '\nThe Cadence container is not running. Recent logs:\n' >&2
  docker compose logs --tail=50 web >&2 || true
  fail 'Fix the error above, then rerun this installer.'
fi

printf '\nCadence is running.\n\n'
printf 'Directory: %s\n' "$target"
printf 'Local URL: http://localhost:6128\n'
if [ "$domain" != localhost ] && [ "$domain" != 127.0.0.1 ] && [ "$domain" != '[::1]' ]; then
  printf 'Origin:    %s://%s\n' "$protocol" "$domain"
fi
if [ "$protocol" = https ]; then
  printf 'TLS:       reverse proxy to http://127.0.0.1:6128\n'
fi
printf '\nLogs:   cd %s && docker compose logs -f\n' "$target"
printf 'Stop:   cd %s && docker compose down\n' "$target"
printf 'Update: cd %s && docker compose pull && docker compose up -d\n' "$target"
printf '\nDefault backend: https://audiostream.pxr.dpdns.org\n'
