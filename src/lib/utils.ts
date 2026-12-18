import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** IANA timezone of the household, read from the <meta name="app-timezone">
 *  tag the server injects (APP_TIMEZONE env, default Europe/Amsterdam). */
export function appTimezone(): string | undefined {
  return document.querySelector('meta[name="app-timezone"]')?.getAttribute('content') ?? undefined
}

/** Today's calendar date (YYYY-MM-DD) in the configured timezone — not UTC. */
export function todayInAppTz(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: appTimezone(), year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
}

/** Current month key (YYYY-MM) in the configured timezone. */
export function thisMonthInAppTz(): string {
  return todayInAppTz().slice(0, 7)
}
