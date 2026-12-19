// Часовой пояс просмотра, shared by the guest and the owner pages: the device time zone unless one was
// chosen by hand. The choice lives in one localStorage key, so it holds for every page on this device.

const STORAGE_KEY = 'calendar.viewingTimeZone'

const readStoredChoice = (): string | null => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    return stored && isKnownTimeZone(stored) ? stored : null
  } catch {
    return null
  }
}

/** The browser's time zone; any value it reports (UTC, Etc/…, Atlantic/Reykjavik) is taken as is. */
const detectDeviceTimeZone = (): string | null => {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return timeZone && isKnownTimeZone(timeZone) ? timeZone : null
  } catch {
    return null
  }
}

/**
 * @param ownerTimeZone used when the device time zone cannot be determined
 */
export function useViewingTimeZone(ownerTimeZone?: MaybeRefOrGetter<string | undefined>) {
  const chosen = useState<string | null>('viewing-time-zone-choice', readStoredChoice)
  const deviceTimeZone = useState<string | null>('device-time-zone', detectDeviceTimeZone)

  const timeZone = computed<string>({
    get: () => chosen.value ?? deviceTimeZone.value ?? toValue(ownerTimeZone) ?? 'UTC',
    set: (value) => {
      chosen.value = value
      try {
        localStorage.setItem(STORAGE_KEY, value)
      } catch {
        // Private mode or storage disabled: the choice lasts until the page is reloaded.
      }
    },
  })

  const isChosen = computed(() => chosen.value !== null)

  /** Forget the manual choice and follow the device again. */
  const resetToDevice = () => {
    chosen.value = null
    try {
      localStorage.removeItem(STORAGE_KEY)
    } catch {
      // Nothing stored.
    }
  }

  return { timeZone, deviceTimeZone: readonly(deviceTimeZone), isChosen, resetToDevice }
}
