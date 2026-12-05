# Cadence

Cadence is a SvelteKit web music player that works with [AudioStream](https://github.com/PXR05/audiostream) as its backend. It supports browsing and searching your library, managing playlists, and controlling playback with queue and listening history support. The web app is optimized for mobile devices, and includes offline playback support through local caching so you can continue listening when network access is limited.

## Deployment

### Installer

The quickest path is the guided installer. It downloads the deployment files,
asks for a directory, protocol, and domain, then starts the stack.

```bash
curl -fsSL https://raw.githubusercontent.com/PXR05/cadence/main/install.sh | sh
```

It defaults to `~/cadence` and `http://localhost:6128`. To skip the questions:

```bash
curl -fsSL https://raw.githubusercontent.com/PXR05/cadence/main/install.sh | sh -s -- --yes
```

Options can be combined after `sh -s --`:

| Option | Description |
| --- | --- |
| `--dir PATH` | Deployment directory (default `~/cadence`) |
| `--protocol http\|https` | Origin protocol (default `http`) |
| `--domain HOST` | Hostname or `host:port` (default `localhost`) |
| `--yes` | Use defaults without asking |
| `--dry-run` | Print the plan without writing files or starting Docker |

The installer requires Docker and the Compose plugin. For `https` it assumes a
reverse proxy forwards to `http://127.0.0.1:6128`.

### Manual setup

If you would rather do it by hand:

1. Download deployment files:

   ```bash
   wget https://raw.githubusercontent.com/PXR05/cadence/main/compose.yaml
   wget https://raw.githubusercontent.com/PXR05/cadence/main/.env.example -O .env
   ```

2. Edit `.env` and set these values:
   - `PROTOCOL`
   - `DOMAIN`

3. Start the stack:

   ```bash
   docker compose up -d
   ```

4. Open the app:
   - `http://localhost:6128` (default port mapping from `compose.yaml`)

Both paths use the prebuilt image from GHCR (`ghcr.io/pxr05/cadence:latest`).

## Run Locally From This Repository

If you cloned this repository and want to run it with Docker using local source.

1. Create env file:

   ```bash
   cp .env.example .env
   ```

2. Build and run locally:

   ```bash
   docker compose -f compose.local.yaml up -d --build
   ```

3. Open the app:
   - `http://localhost:6128`

## Develop Locally

If you want fast iteration while editing code.

1. Install dependencies:

   ```bash
   bun install
   ```

2. Create env file:

   ```bash
   cp .env.example .env
   ```

3. Start the dev server:

   ```bash
   bun run dev
   ```

4. Open the app:
   - `http://localhost:5173` (Vite default)

## Backend configuration

Cadence's complete backend boundary is in
`src/lib/backend`. Edit `src/lib/backend/config.ts` to change endpoint routes,
authentication behavior, or the features supported by a backend. Features can
be enabled independently, including registration, user administration, library
search/delete, playlist mutation, file and remote uploads, offline downloads,
settings sync, stream tickets, artwork, and individual YouTube/Tidal providers.

`PUBLIC_API_URL` selects the build-time default server. When
`backendUrlSelection` is enabled, users can choose a different server in the
app without rebuilding it. See `src/lib/backend/README.md` for the contract and
boundary rules.

## Compose Files

- `install.sh`: guided Docker deployment used by the one-line installer
- `compose.yaml`: production-style deployment using `ghcr.io/pxr05/cadence:latest`
- `compose.local.yaml`: builds image from local source and runs it with Docker Compose
