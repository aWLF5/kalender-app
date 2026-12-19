import { useState, useRef, useEffect } from 'react'
import CalendarScreen from './components/CalendarScreen'
import TodoScreen from './components/TodoScreen'
import SettingsScreen from './components/SettingsScreen'
import BottomNav from './components/BottomNav'
import { useEvents } from './hooks/useEvents'
import { useSettings } from './hooks/useSettings'
import { useTags } from './hooks/useTags'
import { useNotifications } from './hooks/useNotifications'
import { useGoogleCalendar } from './hooks/useGoogleCalendar'
import { useBackup } from './hooks/useBackup'

export default function App() {
  const [activeTab, setActiveTab] = useState('calendar')
  const { events, addEvent, updateEvent, deleteEvent, getEventsForDate, toggleOccurrenceComplete, deleteOccurrence, replaceEvents } = useEvents()
  const { settings, setTheme } = useSettings()
  const { tags, addTag, updateTag, deleteTag, getTagById, replaceTags } = useTags()
  const {
    requestPermission,
    scheduleAll,
    debug: notificationDebug,
    refreshDebug: refreshNotificationDebug,
    sendTestNotification,
  } = useNotifications()
  const {
    googleEvents,
    isConnected: gcalConnected,
    connect: gcalConnect,
    disconnect: gcalDisconnect,
    refresh: gcalRefresh,
    toggleComplete: gcalToggleComplete,
    isLoading: gcalLoading,
    error: gcalError,
    clientId: gcalClientId,
    saveClientId: gcalSaveClientId,
    lastSync: gcalLastSync,
    debugInfo: gcalDebugInfo,
  } = useGoogleCalendar()
  const {
    debug: backupDebug,
    refreshStatus: refreshBackupStatus,
    saveBackup,
    restoreLatest: restoreLatestBackup,
  } = useBackup({ events, tags, replaceEvents, replaceTags })
  const [notifPermission, setNotifPermission] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'not-supported'
  )
  const calendarRef = useRef()

  // Schedule notifications whenever events change
  useEffect(() => {
    if (notifPermission === 'granted') scheduleAll([...events, ...googleEvents])
  }, [events, googleEvents, notifPermission, scheduleAll])

  const handleTabChange = (tab) => {
    if (tab === 'calendar' && activeTab === 'calendar') {
      calendarRef.current?.goHome()
    }
    setActiveTab(tab)
  }

  const handleRequestNotification = async () => {
    const result = await requestPermission()
    setNotifPermission(result)
    if (result === 'granted') scheduleAll([...events, ...googleEvents])
  }

  const handleAddTag = (colorId, name) => {
    return addTag(colorId, name)
  }

  const isDark = settings.theme === 'dark'

  return (
    <div
      className="fixed inset-0 flex flex-col h-dvh"
      style={{
        paddingTop: 40,
        backgroundColor: isDark ? '#000000' : '#ffffff',
        backgroundImage: isDark ? 'linear-gradient(0deg,rgba(0,0,0,1),rgba(0,0,0,1))' : 'none',
      }}
    >
      <div className="flex-1 overflow-auto scrollbar-hide relative">
        {activeTab === 'calendar' && (
          <CalendarScreen
            ref={calendarRef}
            events={events}
            googleEvents={googleEvents}
            toggleGoogleComplete={gcalToggleComplete}
            addEvent={addEvent}
            updateEvent={updateEvent}
            deleteEvent={deleteEvent}
            getEventsForDate={getEventsForDate}
            toggleOccurrenceComplete={toggleOccurrenceComplete}
            deleteOccurrence={deleteOccurrence}
            tags={tags}
            addTag={handleAddTag}
          />
        )}
        {activeTab === 'todos' && (
          <TodoScreen
            events={events}
            addEvent={addEvent}
            updateEvent={updateEvent}
            deleteEvent={deleteEvent}
            tags={tags}
            addTag={handleAddTag}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsScreen
            settings={settings}
            setTheme={setTheme}
            tags={tags}
            updateTag={updateTag}
            deleteTag={deleteTag}
            notificationPermission={notifPermission}
            onRequestNotificationPermission={handleRequestNotification}
            notificationDebug={notificationDebug}
            onRefreshNotificationDebug={refreshNotificationDebug}
            onSendTestNotification={sendTestNotification}
            gcalConnected={gcalConnected}
            gcalConnect={gcalConnect}
            gcalDisconnect={gcalDisconnect}
            gcalRefresh={gcalRefresh}
            gcalLoading={gcalLoading}
            gcalError={gcalError}
            gcalClientId={gcalClientId}
            gcalSaveClientId={gcalSaveClientId}
            gcalEventCount={googleEvents.length}
            gcalLastSync={gcalLastSync}
            gcalDebugInfo={gcalDebugInfo}
            backupDebug={backupDebug}
            onRefreshBackup={refreshBackupStatus}
            onSaveBackup={() => saveBackup('manual')}
            onRestoreBackup={restoreLatestBackup}
          />
        )}
      </div>
      <BottomNav activeTab={activeTab} onTabChange={handleTabChange} />
    </div>
  )
}
