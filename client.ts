import { hydrateRoot } from 'react-dom/client'
import { experiment } from './experiment'

function byId<Kind extends HTMLElement = HTMLElement>(id: string) {
  const node = document.getElementById(id)
  if (!node) throw new Error('Missing element: ' + id)
  return node as Kind
}

const mount = byId('mount')
const originalHTML = mount.innerHTML
const getInput = (container: HTMLElement) => container.querySelector('input')!
const savedButton = (container: HTMLElement) => container.querySelectorAll('button')[1]
const isSaved = (container: HTMLElement) => savedButton(container).getAttribute('aria-pressed') === 'true'

function start(container: HTMLElement, fixed: boolean, update: () => void) {
  container.innerHTML = originalHTML
  const original = getInput(container)
  const initialHeader = container.querySelector('header')!
  const errors: string[] = []
  let ready = false
  let released = false
  let hydrated = false
  let before = ''
  let activeAtRelease = ''
  let disposed = false

  function changed() {
    if (!disposed) update()
  }

  const app = experiment(fixed, (part, value) => {
    if (part === 'navigation') ready = true
    if (part === 'header' && value === app.getSnapshot()) hydrated = true
    changed()
  })
  const root = hydrateRoot(container, app.tree(false), {
    onRecoverableError(error) {
      const message = error instanceof Error ? error.message : String(error)
      errors.push(message.match(/#\d+/)?.[0] ?? 'Mismatch')
      changed()
    }
  })
  container.addEventListener('input', changed)
  return {
    release() {
      if (released || !ready) return
      before = original.value
      activeAtRelease = app.getSnapshot()
      released = true
      app.release()
      changed()
    },
    read() {
      const current = getInput(container)
      return {
        ready, released, hydrated, before, activeAtRelease, errors,
        saved: isSaved(container), value: current.value, same: current === original,
        sameHeader: initialHeader === container.querySelector('header'),
        heading: container.querySelector('h3')!.textContent
      }
    },
    stop() {
      disposed = true
      container.removeEventListener('input', changed)
      root.unmount()
    }
  }
}

type Run = ReturnType<typeof start>
const release = byId<HTMLButtonElement>('release')
const fix = byId<HTMLButtonElement>('fix')
let fixed = false
let run: Run
let settled: ReturnType<Run['read']> | undefined

function render() {
  const state = run.read()
  if (state.hydrated && !settled) settled = state
  const result = settled ?? state
  const typed = state.released ? result.before : state.value
  const done = Boolean(settled)
  const early = state.released ? result.activeAtRelease === 'Saved' : state.saved
  const kept = result.same && result.before === result.value
  const recovered = result.errors.length > 0
  const broken = !result.sameHeader || !kept || recovered
  const steps = document.querySelectorAll<HTMLElement>('#instructions li')
  const progress = [Boolean(typed), state.saved, done]
  const activeStep = progress.indexOf(false)
  steps.forEach((step, index) => {
    step.dataset.state = progress[index] ? 'done' : activeStep === index ? 'next' : ''
  })
  byId('experiment').dataset.state = !done ? 'waiting' : broken ? 'broken' : 'kept'
  byId('navState').textContent = state.ready ? state.saved ? 'Saved' : 'Explore' : 'Starting…'
  byId('headerState').textContent = done ? state.heading : 'Explore · server HTML'
  byId('identity').textContent = result.same ? 'Original' : 'Replaced'
  byId('error').textContent = recovered ? result.errors.join(', ') : done ? 'None' : 'Pending'
  byId('error').dataset.problem = String(recovered)
  byId('identity').dataset.problem = String(!result.same)
  release.disabled = !state.ready || state.released
  byId('releaseText').textContent = done ? 'Header released' : state.released ? 'Hydrating…' : 'Release header'

  let title = 'Header on hold'
  let detail = 'The search box works before React takes over. Try typing Miami.'
  if (!state.ready) detail = 'Preparing the navigation…'
  else if (!state.released) {
    if (state.saved) {
      title = 'Navigation got ahead'
      detail = typed ? 'The tab changed, but the header still says Explore. Release it now.' : 'Type in the search box, then release the header.'
    } else if (typed) detail = 'Now tap Saved while the header is still waiting.'
  } else if (!done) {
    title = 'Hydrating the header…'
    detail = 'Comparing the first render with the server HTML.'
  } else if (!early) {
    title = 'Header first'
    detail = state.saved ? 'The header was ready before the tap. Reset and try tapping Saved first.' : 'Now tap Saved to try the opposite order.'
  } else if (broken) {
    title = typed && !result.value ? 'Search text lost' : 'Header replaced'
    detail = typed ? 'The tap worked, but React rebuilt the header. Turn on Apply fix and repeat.' : 'No text to lose this time. Reset and try typing before you tap Saved.'
  } else {
    title = typed ? 'Search text kept' : 'Original input kept'
    detail = typed ? 'Same tap, same destination. React matched the server first, then caught up.' : 'The input survived. Try again with some text in it.'
  }
  byId('result').textContent = title
  byId('detail').textContent = detail
  byId('traceInput').textContent = typed ? 'Text entered' : 'No text yet'
  byId('traceTap').textContent = early ? 'Saved before hydration' : state.saved ? 'Saved after hydration' : 'Not selected'
  byId('traceRead').textContent = state.released ? fixed ? 'Explore' : result.activeAtRelease : 'Waiting for release'
  byId('traceEnd').textContent = !done ? 'Waiting for release' : result.sameHeader ? 'Original header' : 'New header'
  byId('trace').classList.toggle('reverse',state.released && !early)
}

function reset() {
  run?.stop()
  settled = undefined
  run = start(mount, fixed, render)
  fix.setAttribute('aria-checked', String(fixed))
  byId('mode').textContent = fixed ? 'Server snapshot first' : 'Live snapshot first'
  render()
}
release.onclick = () => run.release()
byId('reset').onclick = reset
fix.onclick = () => { fixed = !fixed; reset() }
reset()

const runner = byId('runner')
async function check(fixed: boolean, early: boolean) {
  let current!: Run
  let wake: (() => void) | undefined
  let timeout: number | undefined
  function until(condition: () => boolean) {
    return new Promise<void>((resolve, reject) => {
      timeout = window.setTimeout(() => reject(new Error('No React commit')), 5000)
      wake = () => {
        if (!condition()) return
        clearTimeout(timeout)
        wake = undefined
        resolve()
      }
      wake()
    })
  }

  current = start(runner, fixed, () => wake?.())
  try {
    await until(() => current.read().ready)
    const field = getInput(runner)
    field.value = 'Miami'
    field.dispatchEvent(new Event('input', {bubbles:true}))
    const tap = async () => {
      savedButton(runner).click()
      await until(() => isSaved(runner))
    }
    if (early) await tap()
    current.release()
    await until(() => current.read().hydrated)
    if (!early) await tap()
    await until(() => current.read().heading === 'Saved')
    const result = current.read()
    return [result.saved, result.same, getInput(runner).value === 'Miami', result.errors.length === 0]
  } finally {
    clearTimeout(timeout)
    wake = undefined
    current.stop()
  }
}

const checks = byId<HTMLButtonElement>('checks')
const batch = byId<HTMLButtonElement>('batch')
const seed = byId<HTMLInputElement>('seed')
const summary = byId('summary')
const stats = byId('stats')
const order = byId<HTMLSelectElement>('order')
let busy = false
let cancelled = false
function showColumn(column: number, outcomes?: boolean[]) {
  document.querySelectorAll('#results tbody tr').forEach((row, index) => {
    const cell = row.children[column + 1] as HTMLElement
    cell.textContent = !outcomes ? '—' : outcomes[index] ? 'Pass' : 'Fail'
    cell.dataset.result = !outcomes ? '' : outcomes[index] ? 'pass' : 'fail'
  })
}

async function execute(repetitions: number) {
  if (busy) return
  const stress = repetitions > 1
  if (stress && !seed.reportValidity()) return
  let random = Number(seed.value)
  let earlyCount = 0
  const losses = [0,0]
  let selected = ''
  busy = true
  cancelled = false
  checks.disabled = order.disabled = seed.disabled = true
  batch.disabled = !stress
  if (stress) batch.textContent = 'Stop'
  stats.textContent = ''
  showColumn(0)
  showColumn(1)
  try {
    for (let index = 0; index < repetitions && !cancelled; index++) {
      random = (Math.imul(random, 1664525) + 1013904223) >>> 0
      const early = stress ? random < 2147483648 : order.value === 'early'
      if (early) earlyCount++
      selected = early ? 'Saved first' : 'Header first'
      summary.textContent = stress ? 'Running pair ' + (index+1) + ' of ' + repetitions + '…' : 'Running both versions…'
      const before = await check(false, early)
      const after = await check(true, early)
      const pair = [before, after]
      pair.forEach((outcome, column) => {
        if (!outcome[2]) losses[column]++
        showColumn(column, outcome)
      })
      const count = index+1
      if (stress) {
        stats.textContent = count + ' pairs · ' + earlyCount + ' early taps · Text lost: ' + losses[0] + ' before, ' + losses[1] + ' with fix.'
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
      }
      summary.textContent = stress ? 'Last pair: ' + selected + '.' :
        before[0] && after[0] && !before[2] && after[2] ? 'Both reached Saved. Only the fixed version kept Miami.' :
        pair.every(outcome=>outcome.every(Boolean)) ? 'Both versions passed all four checks.' : 'Checks complete. Inspect the differences below.'
    }
    if (cancelled) summary.textContent = 'Stopped. Last pair: ' + selected + '.'
  } catch {
    summary.textContent = 'This run did not finish. Reset the page and try again.'
  } finally {
    busy = false
    for (const control of [checks, order, seed, batch]) control.disabled = false
    batch.textContent = 'Run 100 pairs'
  }
}

order.onchange = () => {
  showColumn(0)
  showColumn(1)
  summary.textContent = 'Run checks to compare this order.'
  stats.textContent = ''
}
checks.onclick = () => execute(1)
batch.onclick = () => { if (busy) cancelled = true; else execute(100) }
