export type DailyArchiveEntry = { report_date: string; title: string; published_at: string }
export type DailyArchive = {
  entries: DailyArchiveEntry[]
  previousMonth?: DailyArchiveEntry
  nextMonth?: DailyArchiveEntry
  previous?: DailyArchiveEntry
  next?: DailyArchiveEntry
}
