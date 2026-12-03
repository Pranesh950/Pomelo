'use client'

import { useEffect, useRef, useState } from 'react'

type Station = {
  id: string
  name: string
  blurb: string
  tempo: number
  /** Sixteen eighth-note steps; 0 is a rest. MIDI note numbers. */
  lead: number[]
  bass: number[]
}

const STATIONS: Station[] = [
  {
    id: 'desk',
    name: 'Desk lofi',
    blurb: 'Soft square keys over a slow bass.',
    tempo: 78,
    lead: [72, 0, 76, 0, 79, 0, 76, 0, 74, 0, 72, 0, 69, 0, 0, 0],
    bass: [48, 0, 0, 48, 45, 0, 0, 45, 50, 0, 0, 50, 43, 0, 0, 43],
  },
  {
    id: 'arcade',
    name: 'Arcade run',
    blurb: 'Fast arpeggios for shipping day.',
    tempo: 132,
    lead: [84, 0, 88, 0, 91, 88, 84, 0, 83, 0, 86, 0, 90, 86, 83, 0],
    bass: [48, 48, 0, 55, 48, 48, 0, 55, 46, 46, 0, 53, 46, 46, 0, 53],
  },
  {
    id: 'focus',
    name: 'Focus room',
    blurb: 'A two-note pulse, nothing to hum.',
    tempo: 96,
    lead: [69, 0, 0, 0, 72, 0, 0, 0, 69, 0, 0, 0, 76, 0, 74, 0],
    bass: [45, 0, 45, 0, 41, 0, 41, 0, 43, 0, 43, 0, 40, 0, 40, 0],
  },
]

const STORAGE_KEY = 'polema.radio'

function hz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

function tone(
  ctx: AudioContext,
  master: GainNode,
  midi: number,
  at: number,
  length: number,
  type: OscillatorType,
  level: number,
): void {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(hz(midi), at)
  gain.gain.setValueAtTime(0.0001, at)
  gain.gain.exponentialRampToValueAtTime(level, at + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length)
  osc.connect(gain)
  gain.connect(master)
  osc.start(at)
  osc.stop(at + length + 0.05)
}

export function OfficeRadio() {
  const [stationId, setStationId] = useState('desk')
  const [volume, setVolume] = useState(0.35)
  const [playing, setPlaying] = useState(false)

  const ctxRef = useRef<AudioContext | null>(null)
  const masterRef = useRef<GainNode | null>(null)
  const timerRef = useRef<number | null>(null)
  const nextRef = useRef(0)
  const stepRef = useRef(0)
  const stationRef = useRef('desk')
  const volumeRef = useRef(0.35)

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const saved = JSON.parse(raw) as { station?: string; volume?: number }
        if (typeof saved.station === 'string' && STATIONS.some((station) => station.id === saved.station)) {
          stationRef.current = saved.station
          setStationId(saved.station)
        }
        if (typeof saved.volume === 'number' && saved.volume >= 0 && saved.volume <= 1) {
          volumeRef.current = saved.volume
          setVolume(saved.volume)
        }
      }
    } catch {
      // A blocked storage write only means the station is not remembered.
    }
  }, [])

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ station: stationId, volume }))
    } catch {
      // Same here: the radio still plays.
    }
  }, [stationId, volume])

  useEffect(() => {
    volumeRef.current = volume
    const ctx = ctxRef.current
    const master = masterRef.current
    if (ctx && master) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.05)
  }, [volume])

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current)
      timerRef.current = null
      const ctx = ctxRef.current
      ctxRef.current = null
      masterRef.current = null
      if (ctx) void ctx.close()
    }
  }, [])

  function tick() {
    const ctx = ctxRef.current
    const master = masterRef.current
    if (!ctx || !master) return

    const station = STATIONS.find((item) => item.id === stationRef.current) ?? STATIONS[0]
    const step = 60 / station.tempo / 2

    while (nextRef.current < ctx.currentTime + 0.25) {
      const index = stepRef.current % 16
      const lead = station.lead[index] ?? 0
      const bass = station.bass[index] ?? 0
      if (lead > 0) tone(ctx, master, lead, nextRef.current, step * 1.7, 'square', 0.11)
      if (bass > 0) tone(ctx, master, bass, nextRef.current, step * 1.8, 'triangle', 0.17)
      nextRef.current += step
      stepRef.current += 1
    }
  }

  async function start() {
    if (ctxRef.current) return
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctor) return

    const ctx = new Ctor()
    await ctx.resume()
    const master = ctx.createGain()
    master.gain.value = volumeRef.current
    master.connect(ctx.destination)

    ctxRef.current = ctx
    masterRef.current = master
    nextRef.current = ctx.currentTime + 0.08
    stepRef.current = 0

    setPlaying(true)
    timerRef.current = window.setInterval(tick, 90)
    tick()
  }

  function stop() {
    if (timerRef.current) window.clearInterval(timerRef.current)
    timerRef.current = null
    const ctx = ctxRef.current
    ctxRef.current = null
    masterRef.current = null
    setPlaying(false)
    if (ctx) void ctx.close()
  }

  const active = STATIONS.find((station) => station.id === stationId) ?? STATIONS[0]

  return (
    <div className="hq__radio">
      <div className="hq__radio-head">
        <div className="hq__card-text">
          <b>{active.name}</b>
          <small>{active.blurb}</small>
        </div>
        <button className="hq__mini" onClick={() => (playing ? stop() : void start())}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>

      <div className="hq__stations">
        {STATIONS.map((station) => (
          <button
            key={station.id}
            className={stationId === station.id ? 'hq__station hq__station--on' : 'hq__station'}
            onClick={() => {
              stationRef.current = station.id
              setStationId(station.id)
              if (!playing) void start()
            }}
          >
            <b>{station.name}</b>
            <small>{station.tempo} bpm</small>
          </button>
        ))}
      </div>

      <label className="hq__volume">
        <span>Volume</span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(volume * 100)}
          onChange={(event) => setVolume(Number(event.target.value) / 100)}
          aria-label="Radio volume"
        />
      </label>

      <p className="hq__muted">
        Only you can hear it — the radio plays in this browser and remembers your station.
      </p>
    </div>
  )
}
