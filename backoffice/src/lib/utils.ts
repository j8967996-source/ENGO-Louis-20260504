import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Format a Date to YYYY-MM-DD in Philippine time (Asia/Manila, UTC+8).
 * Use this instead of `date.toISOString().split("T")[0]` to avoid UTC shift.
 */
export function toDateStr(date: Date): string {
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

/**
 * Get today's date as YYYY-MM-DD in Philippine time.
 */
export function todayPH(): string {
  return toDateStr(new Date());
}
