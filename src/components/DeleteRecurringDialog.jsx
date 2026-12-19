export default function DeleteRecurringDialog({ onDeleteOne, onDeleteAll, onCancel }) {
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center px-4">
      <div className="absolute inset-0 bg-black/60" onClick={onCancel} />
      <div className="relative w-full max-w-sm bg-white dark:bg-zinc-800 rounded-2xl shadow-2xl overflow-hidden">
        <div className="px-5 pt-5 pb-3">
          <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-1">
            Termin löschen
          </h2>
          <p className="text-base text-gray-500 dark:text-gray-400">
            Dieser Termin wiederholt sich.
          </p>
        </div>

        <div className="flex flex-col px-3 pb-4 gap-2">
          <button
            onClick={onDeleteOne}
            className="w-full py-3 rounded-xl text-base font-medium bg-gray-100 dark:bg-zinc-700 text-gray-800 dark:text-gray-200 active:opacity-70 transition-opacity"
          >
            Nur diesen Termin
          </button>
          <button
            onClick={onDeleteAll}
            className="w-full py-3 rounded-xl text-base font-medium bg-gray-100 dark:bg-zinc-700 text-red-500 active:opacity-70 transition-opacity"
          >
            Alle in der Serie
          </button>
          <button
            onClick={onCancel}
            className="w-full py-3 rounded-xl text-base font-medium text-gray-400 dark:text-gray-500 active:opacity-70 transition-opacity"
          >
            Abbrechen
          </button>
        </div>
      </div>
    </div>
  )
}
