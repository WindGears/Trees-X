export type StudioMood = 'light' | 'dark'
export interface StudioEnvironmentStatus {
  phase: 'idle' | 'loading' | 'ready' | 'error'
  error?: string
}
export type StudioMoodUpdate = {
  mood: StudioMood
  changed: () => void
  report: (status: StudioEnvironmentStatus) => void
}
export type ShowcaseStudioMood = 'bay' | 'light' | 'dark'
export type ShowcaseMoodUpdate = {
  mood: ShowcaseStudioMood
  changed: () => void
  report: (status: StudioEnvironmentStatus) => void
}
