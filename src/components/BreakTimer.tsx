import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { TimerAction } from '../utils/experimentSurvey'
import { Coffee, Pause, Play, Timer } from 'lucide-react'
import { Button } from './ui/button'
import { Input } from './ui/input'
import './break-timer.css'

type TimerState =
  | { phase: 'idle' }
  | { phase: 'running'; deadline: number }
  | { phase: 'paused'; remaining: number }
  | { phase: 'notice' }

const BreakTimerContext = createContext<{
  onUsage?: (action: TimerAction) => void
  timer: TimerState
  setTimer: (value: TimerState) => void
  minutes: string
  setMinutes: (value: string) => void
} | null>(null)

export function BreakTimerProvider({ children, onUsage }: {
  children: ReactNode
  onUsage?: (action: TimerAction) => void
}) {
  const [timer, setTimer] = useState<TimerState>({ phase: 'idle' })
  const [minutes, setMinutes] = useState('25')

  useEffect(() => {
    if (timer.phase === 'notice') {
      const hide = window.setTimeout(() => setTimer({ phase: 'idle' }), 8000)
      return () => window.clearTimeout(hide)
    }
    if (timer.phase !== 'running') return

    let timeout: number
    const checkDeadline = () => {
      window.clearTimeout(timeout)
      // A background tab must not use up the notification's display time.
      if (document.hidden) return
      const remaining = timer.deadline - Date.now()
      if (remaining > 0) timeout = window.setTimeout(checkDeadline, remaining)
      else {
        onUsage?.('notice')
        setTimer({ phase: 'notice' })
      }
    }
    checkDeadline()
    document.addEventListener('visibilitychange', checkDeadline)
    return () => {
      document.removeEventListener('visibilitychange', checkDeadline)
      window.clearTimeout(timeout)
    }
  }, [timer, onUsage])

  return (
    <BreakTimerContext.Provider value={{ timer, setTimer, minutes, setMinutes, onUsage }}>
      {children}
      <div role="status" aria-live="polite" aria-atomic="true">
        {timer.phase === 'notice' && (
          <div className="break-timer-notice">
            <Coffee size={22} aria-hidden="true" />
            <span>設定した時間になりました。少し休憩しませんか？</span>
          </div>
        )}
      </div>
    </BreakTimerContext.Provider>
  )
}

function formatRemaining(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000))
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}

// Only the visible countdown on the dashboard needs a per-second update.
function Countdown({ deadline }: { deadline: number }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const interval = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return <>{formatRemaining(deadline - now)}</>
}

export function BreakTimer() {
  const context = useContext(BreakTimerContext)
  if (!context) return null
  const { timer, setTimer, minutes, setMinutes, onUsage } = context
  const duration = Number(minutes)
  const valid = Number.isInteger(duration) && duration >= 1 && duration <= 180
  const active = timer.phase === 'running' || timer.phase === 'paused'

  return (
    <section
      aria-labelledby="break-timer-heading"
      className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-white px-4 py-3"
    >
      <div>
        <h2 id="break-timer-heading" className="flex items-center gap-2 text-base font-semibold">
          <Timer className="text-blue-700" size={18} aria-hidden="true" />
          休憩タイマー
        </h2>
        {active ? (
          <p className="break-timer-remaining" role="timer">
            {timer.phase === 'paused' ? '一時停止中・残り ' : '休憩まであと '}
            {timer.phase === 'paused' ? formatRemaining(timer.remaining) : <Countdown deadline={timer.deadline} />}
          </p>
        ) : (
          <p id="break-timer-hint" className={valid ? 'text-sm text-gray-600' : 'text-sm text-red-700'}>
            {valid ? 'このタブでお知らせします。再読み込みで解除されます。' : '1〜180分の整数で入力してください。'}
          </p>
        )}
      </div>
      {active ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (timer.phase === 'paused') {
                onUsage?.('resume')
                setTimer({ phase: 'running', deadline: Date.now() + timer.remaining })
              } else {
                const remaining = timer.deadline - Date.now()
                onUsage?.(remaining > 0 ? 'pause' : 'notice')
                setTimer(remaining > 0 ? { phase: 'paused', remaining } : { phase: 'notice' })
              }
            }}
          >
            {timer.phase === 'paused'
              ? <><Play aria-hidden="true" />再開</>
              : <><Pause aria-hidden="true" />一時停止</>}
          </Button>
          <Button type="button" variant="ghost" onClick={() => { onUsage?.('cancel'); setTimer({ phase: 'idle' }) }}>取り消す</Button>
        </div>
      ) : (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={event => {
            event.preventDefault()
            if (valid) {
              onUsage?.('start')
              setTimer({ phase: 'running', deadline: Date.now() + duration * 60_000 })
            }
          }}
        >
          <label className="flex items-center gap-2 text-sm">
            <Input
              className="break-timer-minutes"
              type="number" min={1} max={180} step={1} required inputMode="numeric"
              aria-label="休憩までの時間（分）"
              aria-describedby="break-timer-hint"
              aria-invalid={!valid}
              value={minutes}
              onChange={event => setMinutes(event.target.value)}
            />
            分
          </label>
          <Button type="submit" variant="outline" disabled={!valid}>
            <Play aria-hidden="true" />タイマーを開始
          </Button>
        </form>
      )}
    </section>
  )
}
