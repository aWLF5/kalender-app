# Kalender – Calendar & To-do PWA

A mobile-first calendar and to-do app, built as a free alternative to TickTick Premium for my own daily planning. It installs to the iPhone home screen as a Progressive Web App and works offline.

**Live:** https://kalender-app-plum.vercel.app

Built with AI coding agents (Cursor, now Grok Build) as a personal side project in 2026.

## Features

- Calendar with week strip and month view
- Events with tags, all-day and multi-day support
- Recurring events, including "delete this / all following" handling
- To-do list alongside the calendar
- Google Calendar sync (read-only, OAuth via Google Identity Services)
- Push notifications for upcoming events, scheduled server-side
- Cloud backup and restore
- Light and dark theme

## Tech stack

- **Frontend:** React 19, Vite, Tailwind CSS, date-fns, PWA via vite-plugin-pwa
- **Backend:** Vercel serverless functions (`/api`)
- **Push:** Web Push (VAPID), scheduled with Upstash QStash, state in Upstash Redis
- **Integrations:** Google Calendar API
- **Hosting:** Vercel

## Run locally

```bash
npm install
npm run dev
```

Push notifications and backups need these environment variables (set in Vercel, never committed):
`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `QSTASH_TOKEN`, `QSTASH_URL`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`, `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `PUSH_SEND_TOKEN`, `PUSH_BASE_URL`.

The Google Calendar client ID is entered in the app's settings at runtime.
