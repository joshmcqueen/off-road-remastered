import { tracks, type Track } from './music.ts'
import './jukebox.css'

const pad = (n: number) => String(n).padStart(2, '0')
const clock = (secs: number) => Math.floor(secs / 60) + ':' + pad(Math.floor(secs % 60))
const duration = (track: Track) => clock(Math.round(track.duration))
const number = (track: Track) => pad(tracks.indexOf(track) + 1)
const romID = (track: Track) => '$' + track.id.toString(16).toUpperCase().padStart(2, '0')
const icon = (name: string) => `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>`

function category({id}: Track) {
  if (id === 0x11) return 'Menu theme'
  if (id === 0x10) return 'Tournament fanfare'
  if (id === 0x13) return 'Finish jingle'
  return id < 8 ? 'Course theme' : 'Victory jingle'
}

function title(track: Track) {
  return track.id >= 8 && track.id <= 15 ? 'Victory · ' + track.title : track.title
}

function download(link: HTMLAnchorElement, track: Track) {
  link.href = track.url
  link.download = track.file
  link.title = 'Download ' + title(track) + ' WAV'
  link.ariaLabel = link.title
}

function setIcon(button: HTMLElement, name: string, label: string) {
  button.innerHTML = icon(name)
  button.ariaLabel = button.title = label
}

export function createJukebox(setMuted: (value: boolean) => void) {
  const dialog = document.querySelector<HTMLDialogElement>('#jukebox')!
  const get = <T extends HTMLElement = HTMLElement>(id: string) => dialog.querySelector<T>('#' + id)!
  const audio = get<HTMLAudioElement>('preview')
  const seek = get<HTMLInputElement>('seek')
  const volume = get<HTMLInputElement>('volume')
  const wave = get<HTMLCanvasElement>('wave')
  const ctx = wave.getContext('2d')!
  const filters = dialog.querySelectorAll<HTMLButtonElement>('nav button')
  const rows = new Map<Track, HTMLElement>()
  let current = tracks[0]
  let visible = tracks
  let resumeOnShow = false
  let hover = -1
  let frame = 0

  function sync() {
    const playing = !audio.paused && !audio.ended
    setIcon(get('toggle'), playing ? 'pause' : 'play', playing ? 'Pause' : 'Play')
    dialog.classList.toggle('playing', playing)
    for (const [track, row] of rows) {
      const selected = track === current
      const action = selected && playing ? 'Pause' : 'Play'
      row.ariaCurrent = String(selected)
      row.querySelector('.hover')!.innerHTML = icon(action.toLowerCase())
      row.querySelector('button')!.ariaLabel = `${action} ${title(track)}, ROM ID ${romID(track)}, ${duration(track)}`
    }
  }

  function draw() {
    if (!dialog.open) return
    const position = audio.currentTime / current.duration
    const text = audio.ended ? duration(current) : clock(audio.currentTime)
    seek.valueAsNumber = audio.currentTime
    get('elapsed').textContent = text
    seek.ariaValueText = text + ' of ' + duration(current)
    const {width, height} = wave
    const bars = wave.clientWidth >= 415 ? 108 : wave.clientWidth >= 340 ? 88 : 72
    const samples = current.env
    ctx.clearRect(0, 0, width, height)
    for (let i = 0; i < bars; i++) {
      const a = Math.floor(samples.length * i / bars)
      const b = Math.floor(samples.length * (i + 1) / bars)
      let sum = 0
      for (let j = a; j < b; j++) sum += samples[j]
      const h = Math.max(2, height * Math.min(.97, (sum / (b - a) / 39) ** 2.75))
      const x = Math.round(i * width / bars)
      const w = Math.round((i + 1) * width / bars) - x - Math.round(devicePixelRatio)
      ctx.fillStyle = i / bars < position ? '#bdfb51' : i / bars < hover ? '#a3a7af' : '#646871'
      ctx.fillRect(x, Math.round((height - h) / 2), Math.max(1, w), Math.round(h))
    }
    ctx.fillStyle = '#bdfb51'
    ctx.fillRect(Math.min(width - 2, width * position), 0, Math.max(2, devicePixelRatio * 1.5), height)
  }

  new ResizeObserver(() => {
    wave.width = Math.round(wave.clientWidth * devicePixelRatio)
    wave.height = Math.round(wave.clientHeight * devicePixelRatio)
    draw()
  }).observe(wave)

  function animate() {
    draw()
    if (dialog.open && !audio.paused) frame = requestAnimationFrame(animate)
  }

  function unavailable() {
    get('notice').textContent = 'Unable to play ' + title(current) + '. Select another track or try again.'
    get('notice').hidden = false
  }

  function play() {
    if (!dialog.open || document.hidden) return
    const track = current
    audio.play().catch(error => {
      if (current === track && error.name !== 'AbortError') unavailable()
    })
  }

  function select(track: Track) {
    current = track
    audio.src = track.url
    get('notice').hidden = true
    get('tag').innerHTML = `Track ${number(track)} <span>/</span> ${category(track)}`
    get('current').textContent = title(track)
    download(get<HTMLAnchorElement>('save'), track)
    get('length').textContent = duration(track)
    const loop = track.loop
    get('duration-info').textContent = loop
      ? (loop[0] ? 'Intro ' + loop[0].toFixed(1) + 's · ' : '') + '2 × ' + (loop[1] - loop[0]).toFixed(1) + 's loop'
      : 'One shot'
    seek.max = String(track.duration)
    sync()
    draw()
  }

  function move(delta: number) {
    const index = visible.indexOf(current)
    const next = index < 0 ? (delta > 0 ? 0 : visible.length - 1) : (index + delta + visible.length) % visible.length
    select(visible[next])
    play()
  }

  function toggle() {
    if (audio.paused) play()
    else audio.pause()
  }

  for (const track of tracks) {
    const row = document.createElement('div')
    row.className = 'line'
    row.innerHTML = `
      <button class="pick" type="button">
        <span class="num" aria-hidden="true"><span class="index">${number(track)}</span>
          <span class="signal"><i></i><i></i><i></i></span><span class="hover"></span>
        </span>
        <span class="name"></span><span class="rom">${romID(track)}</span><span class="stamp">${duration(track)}</span>
      </button>
      <a class="down">${icon('down')}</a>`
    row.querySelector('.name')!.textContent = title(track)
    row.querySelector('button')!.onclick = () => {
      if (current === track) return toggle()
      select(track)
      play()
    }
    download(row.querySelector('a')!, track)
    rows.set(track, row)
  }

  function filter(button: HTMLButtonElement) {
    for (const option of filters) option.ariaPressed = String(option === button)
    const kind = button.dataset.kind
    visible = tracks.filter(t => kind === 'all' || Boolean(t.loop) === (kind === 'themes'))
    const total = visible.reduce((sum, t) => sum + t.duration, 0)
    get('count').textContent = visible.length + ' tracks · ' + clock(Math.round(total))
    get('list').replaceChildren(...visible.map(t => rows.get(t)!))
  }

  for (const button of filters) button.onclick = () => filter(button)
  filter(filters[0])
  get('toggle').onclick = toggle
  get('next').onclick = () => move(1)
  get('back').onclick = () => move(-1)
  get('repeat').onclick = () => {
    audio.loop = !audio.loop
    get('repeat').ariaPressed = String(audio.loop)
  }
  seek.oninput = () => { audio.currentTime = seek.valueAsNumber; draw() }
  seek.onpointermove = e => {
    if (e.pointerType === 'mouse') { hover = e.offsetX / seek.clientWidth; draw() }
  }
  seek.onpointerleave = () => { hover = -1; draw() }
  audio.onplay = () => {
    get('notice').hidden = true
    sync()
    cancelAnimationFrame(frame)
    animate()
  }
  audio.onpause = () => { cancelAnimationFrame(frame); sync(); draw() }
  audio.onended = () => {
    if (dialog.open && current !== visible.at(-1)) move(1)
  }
  audio.onerror = unavailable

  function updateVolume() {
    const quiet = audio.muted || audio.volume === 0
    setIcon(get('preview-mute'), quiet ? 'muted' : 'sound', quiet ? 'Unmute' : 'Mute')
    volume.valueAsNumber = quiet ? 0 : audio.volume
    volume.style.setProperty('--vol', volume.valueAsNumber * 100 + '%')
  }
  get('preview-mute').onclick = () => {
    const silent = audio.volume === 0
    if (silent) audio.volume = 0.8
    setMuted(!silent && !audio.muted)
  }
  volume.oninput = () => { audio.volume = volume.valueAsNumber; setMuted(false) }
  audio.volume = 0.8
  updateVolume()

  dialog.onkeydown = event => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.target instanceof HTMLInputElement) return
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault()
      audio.currentTime = Math.max(0, Math.min(current.duration, audio.currentTime + (event.key === 'ArrowRight' ? 5 : -5)))
      draw()
    }
  }

  return {
    dialog,
    mute(value: boolean) { audio.muted = value; updateVolume() },
    show() {
      dialog.showModal()
      if (!audio.src) select(current)
      draw()
    },
    hide() {
      resumeOnShow = false
      audio.pause()
      dialog.close()
    },
    visibility() {
      if (!dialog.open) return
      if (document.hidden) {
        resumeOnShow = !audio.paused
        audio.pause()
      } else if (resumeOnShow) {
        resumeOnShow = false
        play()
      }
    }
  }
}
