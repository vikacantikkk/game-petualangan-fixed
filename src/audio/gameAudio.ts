type GameSound = 'coin' | 'correct' | 'wrong' | 'goal' | 'win'

type MusicTrack = {
  bpm: number
  scale: number[]
  melody: number[]
  bassRoots: number[]
}

const musicTracks: MusicTrack[] = [
  {
    bpm: 128,
    scale: [523.25, 587.33, 659.25, 783.99, 880, 1046.5],
    melody: [0, 2, 4, 2, 3, 4, 2, 1, 0, 2, 4, 5, 4, 2, 1, -1, 2, 4, 5, 4, 2, 1, 0, 2, 3, 5, 4, 2, 1, 2, 0, -1],
    bassRoots: [130.81, 146.83, 164.81, 196],
  },
  {
    bpm: 138,
    scale: [392, 440, 493.88, 587.33, 659.25, 783.99],
    melody: [0, 3, 4, 2, 1, 3, 5, 3, 0, 2, 4, 3, 1, 2, 0, -1, 2, 4, 5, 4, 3, 1, 2, 4, 5, 3, 2, 1, 0, 2, 3, -1],
    bassRoots: [98, 123.47, 146.83, 196],
  },
  {
    bpm: 120,
    scale: [587.33, 659.25, 739.99, 880, 987.77, 1174.66],
    melody: [0, 2, 3, 5, 4, 2, 1, 3, 0, 2, 4, 3, 5, 4, 2, -1, 1, 3, 5, 4, 2, 3, 1, 0, 2, 4, 5, 3, 2, 1, 0, -1],
    bassRoots: [146.83, 174.61, 220, 196],
  },
  {
    bpm: 132,
    scale: [440, 493.88, 587.33, 659.25, 783.99, 880],
    melody: [0, 2, 4, 5, 3, 4, 2, 0, 1, 3, 5, 4, 2, 3, 1, -1, 0, 3, 4, 2, 5, 4, 1, 2, 3, 5, 2, 4, 1, 0, 2, -1],
    bassRoots: [110, 130.81, 164.81, 220],
  },
  {
    bpm: 144,
    scale: [493.88, 587.33, 659.25, 783.99, 987.77, 1174.66],
    melody: [0, 3, 2, 4, 5, 3, 1, 2, 0, 4, 5, 2, 3, 1, 4, -1, 2, 5, 3, 4, 1, 2, 0, 3, 4, 2, 5, 3, 1, 0, 2, -1],
    bassRoots: [123.47, 146.83, 185, 246.94],
  },
]

let audioContext: AudioContext | null = null
let backgroundMusic: AudioBufferSourceNode | null = null
let backgroundMusicGain: GainNode | null = null
let backgroundMusicPaused = false
let activeLevel = 1
let nextTrackIndex = 0

function getAudioContext() {
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return null
  if (!audioContext || audioContext.state === 'closed') audioContext = new window.AudioContext()
  if (audioContext.state === 'suspended') void audioContext.resume()
  return audioContext
}

function addMusicTone(samples: Float32Array, sampleRate: number, frequency: number, startTime: number, duration: number, volume: number) {
  const startSample = Math.floor(startTime * sampleRate)
  const sampleCount = Math.min(Math.floor(duration * sampleRate), samples.length - startSample)
  for (let index = 0; index < sampleCount; index += 1) {
    const time = index / sampleRate
    const attack = Math.min(1, time / 0.012)
    const release = Math.min(1, (sampleCount - index) / (sampleRate * 0.04))
    const envelope = attack * release * Math.exp(-time * 2.8)
    const fundamental = Math.sin(2 * Math.PI * frequency * time)
    const overtone = Math.sin(4 * Math.PI * frequency * time) * 0.16
    samples[startSample + index] += (fundamental + overtone) * envelope * volume
  }
}

function createMusicBuffer(context: AudioContext, track: MusicTrack, level: number) {
  const sampleRate = context.sampleRate
  const levelOffset = level - 1
  const beatDuration = 60 / (track.bpm + (levelOffset % 5) * 2)
  const pitchMultiplier = 2 ** (((levelOffset % 7) - 3) / 12)
  const scale = track.scale.map((frequency) => frequency * pitchMultiplier)
  const buffer = context.createBuffer(1, Math.ceil(sampleRate * beatDuration * 16), sampleRate)
  const samples = buffer.getChannelData(0)

  track.melody.forEach((degree, step) => {
    if (degree < 0) return
    addMusicTone(samples, sampleRate, scale[degree], step * beatDuration / 2, beatDuration * 0.38, 0.12)
  })

  for (let beat = 0; beat < 16; beat += 2) {
    addMusicTone(samples, sampleRate, track.bassRoots[Math.floor(beat / 4)], beat * beatDuration, beatDuration * 0.85, 0.075)
  }

  return buffer
}

function startNextMusicTrack(context: AudioContext) {
  if (!backgroundMusicGain || backgroundMusicPaused || backgroundMusic) return
  const trackIndex = nextTrackIndex
  nextTrackIndex = (nextTrackIndex + 1) % musicTracks.length

  const source = context.createBufferSource()
  source.buffer = createMusicBuffer(context, musicTracks[trackIndex], activeLevel)
  source.connect(backgroundMusicGain)
  source.onended = () => {
    if (backgroundMusic !== source) return
    backgroundMusic = null
    startNextMusicTrack(context)
  }
  backgroundMusic = source
  source.start()
}

export function startBackgroundMusic(level = activeLevel) {
  const context = getAudioContext()
  if (!context) return
  const normalizedLevel = Math.max(1, Math.floor(level))
  if (normalizedLevel !== activeLevel) {
    if (backgroundMusic) {
      backgroundMusic.onended = null
      backgroundMusic.stop()
      backgroundMusic = null
    }
    activeLevel = normalizedLevel
    nextTrackIndex = (activeLevel - 1) % musicTracks.length
  }
  backgroundMusicPaused = false

  if (!backgroundMusicGain) {
    backgroundMusicGain = context.createGain()
    backgroundMusicGain.connect(context.destination)
  }
  backgroundMusicGain.gain.cancelScheduledValues(context.currentTime)
  backgroundMusicGain.gain.setTargetAtTime(0.14, context.currentTime, 0.15)
  startNextMusicTrack(context)
}

export function setBackgroundMusicPaused(paused: boolean) {
  backgroundMusicPaused = paused
  const context = audioContext
  if (!context || !backgroundMusicGain || context.state === 'closed') return

  const now = context.currentTime
  backgroundMusicGain.gain.cancelScheduledValues(now)
  backgroundMusicGain.gain.setTargetAtTime(paused ? 0.0001 : 0.14, now, 0.15)
  if (!paused) startNextMusicTrack(context)
}

export function stopBackgroundMusic() {
  backgroundMusicPaused = true
  if (backgroundMusic) {
    backgroundMusic.onended = null
    backgroundMusic.stop()
    backgroundMusic = null
  }
  const context = audioContext
  if (!context || !backgroundMusicGain || context.state === 'closed') return
  backgroundMusicGain.gain.cancelScheduledValues(context.currentTime)
  backgroundMusicGain.gain.setTargetAtTime(0.0001, context.currentTime, 0.05)
}

export function playGameSound(sound: GameSound) {
  const context = getAudioContext()
  if (!context) return

  if (sound === 'wrong') {
    const start = context.currentTime
    const oscillator = context.createOscillator()
    const filter = context.createBiquadFilter()
    const gain = context.createGain()
    oscillator.type = 'sawtooth'
    oscillator.frequency.setValueAtTime(392, start)
    oscillator.frequency.exponentialRampToValueAtTime(147, start + 0.34)
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(1100, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.15, start + 0.025)
    gain.gain.setValueAtTime(0.15, start + 0.1)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.38)
    oscillator.connect(filter)
    filter.connect(gain)
    gain.connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + 0.4)
    return
  }

  const notes = {
    coin: [{ frequency: 988, delay: 0, duration: 0.08 }, { frequency: 1318, delay: 0.055, duration: 0.1 }, { frequency: 1760, delay: 0.12, duration: 0.18 }],
    correct: [{ frequency: 523, delay: 0, duration: 0.11 }, { frequency: 659, delay: 0.1, duration: 0.11 }, { frequency: 784, delay: 0.2, duration: 0.18 }],
    goal: [{ frequency: 523, delay: 0, duration: 0.13 }, { frequency: 659, delay: 0.12, duration: 0.13 }, { frequency: 784, delay: 0.24, duration: 0.13 }, { frequency: 1047, delay: 0.36, duration: 0.24 }],
    win: [{ frequency: 523, delay: 0, duration: 0.15 }, { frequency: 659, delay: 0.13, duration: 0.15 }, { frequency: 784, delay: 0.26, duration: 0.18 }, { frequency: 1047, delay: 0.42, duration: 0.42 }, { frequency: 1318, delay: 0.42, duration: 0.42 }, { frequency: 1568, delay: 0.42, duration: 0.42 }],
  }[sound]

  notes.forEach(({ frequency, delay, duration }) => {
    const start = context.currentTime + delay
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(frequency, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(start)
    oscillator.stop(start + duration)
  })
}
