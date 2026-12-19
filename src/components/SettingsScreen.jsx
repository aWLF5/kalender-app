import { Sun, Moon, Bell, BellOff, Pencil, Trash2, Check, X, CalendarDays, Loader2, Unplug, RefreshCw, Cloud, UploadCloud, DownloadCloud } from 'lucide-react'
import { useState } from 'react'
import { TAG_COLORS, getTagColor } from '../utils/dateHelpers'

const formatDebugTime = (value) => {
  if (!value) return '—'
  return new Date(value).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'medium' })
}

const shortEndpoint = (endpoint) => {
  if (!endpoint) return 'Nein'
  try {
    const url = new URL(endpoint)
    return `${url.hostname.slice(0, 24)}…`
  } catch {
    return 'Ja'
  }
}

function TagRow({ tag, onUpdate, onDelete }) {
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(tag.name)
  const color = getTagColor(tag.colorId)

  const save = () => { onUpdate(tag.id, { name: name.trim() || tag.name }); setEditing(false) }

  return (
    <div className="px-4 py-3 border-b border-gray-100 dark:border-zinc-800 last:border-b-0">
      <div className="flex items-center gap-3">
        <div className="w-3.5 h-3.5 rounded-full flex-shrink-0" style={{ backgroundColor: color.dot }} />
        {editing ? (
          <>
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && save()}
              autoFocus
              className="flex-1 bg-transparent outline-none text-sm text-gray-800 dark:text-gray-200"
            />
            <button onClick={save} className="p-1 text-green-500"><Check size={15} /></button>
            <button onClick={() => { setEditing(false); setName(tag.name) }} className="p-1 text-gray-400"><X size={15} /></button>
          </>
        ) : (
          <>
            <span className="flex-1 text-sm text-gray-700 dark:text-gray-300">{tag.name}</span>
            <button onClick={() => setEditing(true)} className="p-1 text-gray-400 active:text-white"><Pencil size={15} /></button>
            <button onClick={() => onDelete(tag.id)} className="p-1 text-gray-400 active:text-red-500"><Trash2 size={15} /></button>
          </>
        )}
      </div>
      <div className="flex flex-wrap gap-2 pl-6 pt-3">
        {TAG_COLORS.map(c => {
          const active = c.id === tag.colorId
          return (
            <button
              key={c.id}
              onClick={() => onUpdate(tag.id, { colorId: c.id })}
              className={`w-6 h-6 rounded-full border transition-transform active:scale-90 ${
                active ? 'border-white dark:border-white ring-2 ring-orange-500' : 'border-transparent'
              }`}
              style={{ backgroundColor: c.dot }}
              aria-label={`${tag.name} Farbe ${c.name}`}
            />
          )
        })}
      </div>
    </div>
  )
}

function TagsSection({ tags, updateTag, deleteTag }) {
  return (
    <div className="bg-gray-50 dark:bg-zinc-900 rounded-2xl overflow-hidden mb-4">
      <div className="px-4 py-2.5 border-b border-gray-100 dark:border-zinc-800">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Tags</p>
      </div>
      {tags.length === 0 ? (
        <div className="px-4 py-4 text-sm text-gray-400">Noch keine Tags. Erstelle einen beim Anlegen eines Events.</div>
      ) : (
        tags.map(tag => (
          <TagRow key={tag.id} tag={tag} onUpdate={updateTag} onDelete={deleteTag} />
        ))
      )}
    </div>
  )
}

function GoogleCalendarSection({
  isConnected,
  connect,
  disconnect,
  refresh,
  isLoading,
  error,
  clientId,
  saveClientId,
  eventCount,
  lastSync,
  debugInfo,
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(clientId)

  const handleSave = () => {
    saveClientId(draft)
    setEditing(false)
  }

  return (
    <div className="bg-gray-50 dark:bg-zinc-900 rounded-2xl overflow-hidden mb-4">
      <div className="px-4 py-2.5 border-b border-gray-100 dark:border-zinc-800">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Google Kalender</p>
      </div>

      {/* Client ID row */}
      <div className="px-4 py-3 border-b border-gray-100 dark:border-zinc-800">
        <p className="text-xs text-gray-400 mb-1.5">OAuth Client-ID</p>
        {editing ? (
          <div className="flex items-center gap-2">
            <input
              value={draft}
              onChange={e => setDraft(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSave()}
              placeholder="…apps.googleusercontent.com"
              autoFocus
              className="flex-1 bg-transparent outline-none text-xs text-gray-800 dark:text-gray-200 border-b border-gray-300 dark:border-zinc-600 pb-0.5"
            />
            <button onClick={handleSave} className="p-1 text-green-500"><Check size={15} /></button>
            <button onClick={() => { setEditing(false); setDraft(clientId) }} className="p-1 text-gray-400"><X size={15} /></button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <span className="flex-1 text-xs text-gray-500 dark:text-gray-400 truncate">
              {clientId || <span className="italic text-gray-300 dark:text-gray-600">Nicht gesetzt</span>}
            </span>
            <button onClick={() => { setDraft(clientId); setEditing(true) }} className="p-1 text-gray-400">
              <Pencil size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Connect/disconnect row */}
      <div className="px-4 py-3.5 flex items-center gap-4">
        {isLoading
          ? <Loader2 size={18} className="text-blue-400 animate-spin" />
          : isConnected
            ? <CalendarDays size={18} className="text-blue-400" />
            : <CalendarDays size={18} className="text-gray-400" />
        }
        <span className="text-sm text-gray-700 dark:text-gray-300 flex-1">
          {isConnected ? 'Verbunden' : 'Nicht verbunden'}
        </span>
        {isConnected
          ? (
              <div className="flex items-center gap-3">
                <button
                  onClick={refresh}
                  disabled={isLoading}
                  className="text-sm text-blue-400 font-medium flex items-center gap-1 disabled:opacity-40"
                >
                  <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} /> Aktualisieren
                </button>
                <button onClick={disconnect} className="text-sm text-red-400 font-medium flex items-center gap-1">
                  <Unplug size={14} /> Trennen
                </button>
              </div>
            )
          : <button onClick={connect} disabled={!clientId} className="text-sm text-blue-400 font-medium disabled:opacity-40">
              Verbinden
            </button>
        }
      </div>

      {isConnected && (
        <div className="px-4 pb-3 -mt-1 text-xs text-gray-500 space-y-1">
          <div>{eventCount} Google-Termine gespeichert</div>
          {lastSync && (
            <div>Letzter Sync: {new Date(lastSync).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</div>
          )}
          {debugInfo && <div className="text-gray-400 dark:text-gray-500">{debugInfo}</div>}
        </div>
      )}

      {error && (
        <div className="px-4 pb-3 text-xs text-red-400">{error}</div>
      )}

      {/* Setup hint */}
      {!clientId && (
        <div className="px-4 pb-4 pt-0.5 text-xs text-gray-500">
          Google Cloud Console → Calendar API → OAuth 2.0-Anmeldedaten (Web).
        </div>
      )}
    </div>
  )
}

function BackupSection({
  debug,
  onRefresh,
  onSave,
  onRestore,
}) {
  const handleRestore = () => {
    const ok = window.confirm('Lokale Termine, ToDos und Tags durch das letzte Backup ersetzen?')
    if (ok) onRestore()
  }

  return (
    <div className="bg-gray-50 dark:bg-zinc-900 rounded-2xl overflow-hidden mb-4">
      <div className="px-4 py-2.5 border-b border-gray-100 dark:border-zinc-800">
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Backup</p>
      </div>
      <div className="px-4 py-3.5 flex items-center gap-4">
        <Cloud size={18} className={debug?.configured ? 'text-orange-500' : 'text-gray-400'} />
        <span className="text-sm text-gray-700 dark:text-gray-300 flex-1">
          {debug?.configured === null
            ? 'Prüfe...'
            : debug?.configured
              ? 'Aktiv'
              : 'Server fehlt'}
        </span>
        {debug?.isSaving && <Loader2 size={16} className="text-orange-500 animate-spin" />}
      </div>
      <div className="px-4 pb-4 -mt-1">
        <div className="rounded-xl bg-white dark:bg-black/60 px-3 py-3 text-xs text-gray-500 dark:text-gray-400 space-y-1.5">
          <div className="flex justify-between gap-3">
            <span>Letztes Backup</span>
            <span>{formatDebugTime(debug?.lastBackupAt || debug?.latestRemoteAt)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span>Cloud</span>
            <span>{formatDebugTime(debug?.latestRemoteAt)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span>Inhalt</span>
            <span>
              {debug?.eventCount === null
                ? '—'
                : `${Math.max(0, debug.eventCount - (debug.todoCount ?? 0))} Termine, ${debug.todoCount ?? 0} ToDos, ${debug.tagCount ?? 0} Tags`}
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span>Status</span>
            <span>{debug?.lastStatus || '—'}</span>
          </div>
          {debug?.lastError && (
            <div className="pt-1 text-red-400">{debug.lastError}</div>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300"
            >
              Prüfen
            </button>
            <button
              onClick={onSave}
              disabled={!debug?.configured || debug?.isSaving}
              className="px-3 py-1.5 rounded-full bg-orange-500 text-white disabled:opacity-40 flex items-center gap-1.5"
            >
              <UploadCloud size={14} /> Jetzt sichern
            </button>
            <button
              onClick={handleRestore}
              disabled={!debug?.configured || debug?.isRestoring || !debug?.latestRemoteAt}
              className="px-3 py-1.5 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300 disabled:opacity-40 flex items-center gap-1.5"
            >
              {debug?.isRestoring ? <Loader2 size={14} className="animate-spin" /> : <DownloadCloud size={14} />}
              Wiederherstellen
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function SettingsScreen({
  settings,
  setTheme,
  tags,
  updateTag,
  deleteTag,
  notificationPermission,
  onRequestNotificationPermission,
  notificationDebug,
  onRefreshNotificationDebug,
  onSendTestNotification,
  gcalConnected,
  gcalConnect,
  gcalDisconnect,
  gcalRefresh,
  gcalLoading,
  gcalError,
  gcalClientId,
  gcalSaveClientId,
  gcalEventCount,
  gcalLastSync,
  gcalDebugInfo,
  backupDebug,
  onRefreshBackup,
  onSaveBackup,
  onRestoreBackup,
}) {
  return (
    <div className="h-full bg-white dark:bg-black flex flex-col overflow-hidden">
      <div className="soft-header-edge px-4 pt-11 pb-6 flex-shrink-0 bg-white dark:bg-black relative z-20">
        <h1 className="text-xl font-bold text-gray-800 dark:text-gray-100">Einstellungen</h1>
      </div>

      <div
        className="flex-1 px-4 pt-2 overflow-y-auto overscroll-contain scrollbar-hide"
        style={{ paddingBottom: 132, WebkitOverflowScrolling: 'touch' }}
      >

      {/* Theme */}
      <div className="bg-gray-50 dark:bg-zinc-900 rounded-2xl mb-4">
        <div className="px-4 py-2.5 border-b border-gray-100 dark:border-zinc-800">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Erscheinungsbild</p>
        </div>
        <button onClick={() => setTheme('light')} className={`flex items-center gap-4 w-full px-4 py-3.5 border-b border-gray-100 dark:border-zinc-800 ${settings.theme === 'light' ? 'text-orange-500' : 'text-gray-700 dark:text-gray-300'}`}>
          <Sun size={18} className={settings.theme === 'light' ? 'text-orange-500' : 'text-gray-400'} />
          <span className="text-sm font-medium flex-1 text-left">Hell</span>
          {settings.theme === 'light' && <span className="text-orange-500">✓</span>}
        </button>
        <button onClick={() => setTheme('dark')} className={`flex items-center gap-4 w-full px-4 py-3.5 ${settings.theme === 'dark' ? 'text-orange-500' : 'text-gray-700 dark:text-gray-300'}`}>
          <Moon size={18} className={settings.theme === 'dark' ? 'text-orange-500' : 'text-gray-400'} />
          <span className="text-sm font-medium flex-1 text-left">Dunkel</span>
          {settings.theme === 'dark' && <span className="text-orange-500">✓</span>}
        </button>
      </div>

      {/* Tags */}
      <TagsSection tags={tags} updateTag={updateTag} deleteTag={deleteTag} />

      {/* Notifications */}
      <div className="bg-gray-50 dark:bg-zinc-900 rounded-2xl overflow-hidden mb-4">
        <div className="px-4 py-2.5 border-b border-gray-100 dark:border-zinc-800">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Benachrichtigungen</p>
        </div>
        <div className="px-4 py-3.5 flex items-center gap-4">
          {notificationPermission === 'granted'
            ? <Bell size={18} className="text-orange-500" />
            : <BellOff size={18} className="text-gray-400" />
          }
          <span className="text-sm text-gray-700 dark:text-gray-300 flex-1">
            {notificationPermission === 'granted'
              ? 'Aktiviert'
              : notificationPermission === 'denied'
              ? 'Blockiert (in Systemeinstellungen ändern)'
              : notificationPermission === 'not-configured'
              ? 'Server noch nicht konfiguriert'
              : 'Nicht aktiviert'}
          </span>
          {notificationPermission !== 'granted' && notificationPermission !== 'denied' && (
            <button onClick={onRequestNotificationPermission} className="text-sm text-orange-500 font-medium">
              Erlauben
            </button>
          )}
        </div>
        <div className="px-4 pb-4 -mt-1">
          <div className="rounded-xl bg-white dark:bg-black/60 px-3 py-3 text-xs text-gray-500 dark:text-gray-400 space-y-1.5">
            <div className="flex justify-between gap-3">
              <span>Server</span>
              <span className={notificationDebug?.configured ? 'text-green-500' : 'text-orange-500'}>
                {notificationDebug?.configured === null ? 'Prüfe...' : notificationDebug?.configured ? 'OK' : 'Fehlt'}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Service Worker</span>
              <span>{notificationDebug?.serviceWorkerReady ? 'Bereit' : 'Nicht bereit'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Subscription</span>
              <span className="truncate text-right">{shortEndpoint(notificationDebug?.endpoint)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Letzter Sync</span>
              <span>{notificationDebug?.lastSyncStatus || '—'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Geplant</span>
              <span>{notificationDebug?.scheduledCount ?? '—'}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Nächste Push</span>
              <span>{formatDebugTime(notificationDebug?.nextAt)}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span>Test</span>
              <span>{formatDebugTime(notificationDebug?.lastTestAt)}</span>
            </div>
            {notificationDebug?.lastError && (
              <div className="pt-1 text-red-400">{notificationDebug.lastError}</div>
            )}
            <div className="flex gap-2 pt-2">
              <button
                onClick={onRefreshNotificationDebug}
                className="px-3 py-1.5 rounded-full bg-gray-100 dark:bg-zinc-800 text-gray-700 dark:text-gray-300"
              >
                Prüfen
              </button>
              <button
                onClick={onSendTestNotification}
                disabled={notificationPermission !== 'granted'}
                className="px-3 py-1.5 rounded-full bg-orange-500 text-white disabled:opacity-40"
              >
                Test Push jetzt
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Backup */}
      <BackupSection
        debug={backupDebug}
        onRefresh={onRefreshBackup}
        onSave={onSaveBackup}
        onRestore={onRestoreBackup}
      />

      {/* Google Calendar */}
      <GoogleCalendarSection
        isConnected={gcalConnected}
        connect={gcalConnect}
        disconnect={gcalDisconnect}
        refresh={gcalRefresh}
        isLoading={gcalLoading}
        error={gcalError}
        clientId={gcalClientId}
        saveClientId={gcalSaveClientId}
        eventCount={gcalEventCount}
        lastSync={gcalLastSync}
        debugInfo={gcalDebugInfo}
      />

      </div>
    </div>
  )
}
