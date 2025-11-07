const fileInput = document.getElementById('file-input')
const fileNameEl = document.getElementById('file-name')
const statusEl = document.getElementById('status')
const errorEl = document.getElementById('error')
const btnLocal = document.getElementById('btn-local')
const btnCloud = document.getElementById('btn-cloud')

const audioOriginal = document.getElementById('audio-original')
const audioInst = document.getElementById('audio-inst')
const audioVoc = document.getElementById('audio-voc')
const dlInst = document.getElementById('dl-inst')
const dlVoc = document.getElementById('dl-voc')

const API_BASE = 'http://localhost:3001'
let currentFile = null
let audioBuffer = null

fileInput.addEventListener('change', async (e) => {
  const f = e.target.files?.[0]
  currentFile = f || null
  audioInst.src = ''
  audioVoc.src = ''
  dlInst.style.display = 'none'
  dlVoc.style.display = 'none'
  error('')
  if (!currentFile) {
    fileNameEl.textContent = 'Choose an audio file...'
    btnLocal.disabled = true
    btnCloud.disabled = true
    audioOriginal.removeAttribute('src')
    audioBuffer = null
    return
  }
  fileNameEl.textContent = currentFile.name
  audioOriginal.src = URL.createObjectURL(currentFile)
  try {
    await busy(true)
    audioBuffer = await decodeAudioFile(currentFile)
    btnLocal.disabled = false
    btnCloud.disabled = false
  } catch (e) {
    error('Failed to decode audio: ' + e.message)
  } finally {
    busy(false)
  }
})

btnLocal.addEventListener('click', async () => {
  if (!audioBuffer) return
  try {
    await busy(true)
    const { instrumental, vocal } = centerCancelProcess(audioBuffer)
    const instWav = encodeWAV(instrumental, audioBuffer.sampleRate)
    const vocWav = encodeWAV(vocal, audioBuffer.sampleRate)
    const instBlob = new Blob([instWav], { type: 'audio/wav' })
    const vocBlob = new Blob([vocWav], { type: 'audio/wav' })
    const instUrl = URL.createObjectURL(instBlob)
    const vocUrl = URL.createObjectURL(vocBlob)
    audioInst.src = instUrl
    audioVoc.src = vocUrl
    dlInst.href = instUrl
    dlInst.download = (currentFile?.name || 'output') + '.instrumental.wav'
    dlInst.style.display = 'inline-block'
    dlVoc.href = vocUrl
    dlVoc.download = (currentFile?.name || 'output') + '.vocals.wav'
    dlVoc.style.display = 'inline-block'
  } catch (e) {
    error('Local processing error: ' + e.message)
  } finally {
    busy(false)
  }
})

btnCloud.addEventListener('click', async () => {
  if (!currentFile) return
  try {
    await busy(true)
    const form = new FormData()
    form.append('audio', currentFile)
    form.append('mode', '2-stem')
    const res = await fetch(`${API_BASE}/api/uvr5`, { method: 'POST', body: form })
    if (!res.ok) throw new Error('Server returned ' + res.status)
    const data = await res.json()
    const [instRes, vocRes] = await Promise.all([
      fetch(data.instrumentalUrl),
      fetch(data.vocalUrl)
    ])
    const [instArr, vocArr] = await Promise.all([
      instRes.arrayBuffer(),
      vocRes.arrayBuffer()
    ])
    const instBlob = new Blob([instArr], { type: 'audio/wav' })
    const vocBlob = new Blob([vocArr], { type: 'audio/wav' })
    const instUrl = URL.createObjectURL(instBlob)
    const vocUrl = URL.createObjectURL(vocBlob)
    audioInst.src = instUrl
    audioVoc.src = vocUrl
    dlInst.href = instUrl
    dlInst.download = (currentFile?.name || 'output') + '.instrumental.wav'
    dlInst.style.display = 'inline-block'
    dlVoc.href = vocUrl
    dlVoc.download = (currentFile?.name || 'output') + '.vocals.wav'
    dlVoc.style.display = 'inline-block'
  } catch (e) {
    error('Cloud UVR error: ' + e.message + '\nTip: Start backend and set REPLICATE_API_TOKEN')
  } finally {
    busy(false)
  }
})

function error(msg) {
  if (!msg) {
    errorEl.style.display = 'none'
    errorEl.textContent = ''
  } else {
    errorEl.style.display = 'block'
    errorEl.textContent = msg
  }
}

async function busy(on) {
  statusEl.style.display = on ? 'inline-block' : 'none'
}

// --- Audio helpers (same logic as src/audioUtils.js, inlined for standalone) ---
async function decodeAudioFile(file) {
  const arr = await file.arrayBuffer()
  const ctx = new (window.AudioContext || window.webkitAudioContext)()
  return ctx.decodeAudioData(arr)
}

function centerCancelProcess(audioBuffer) {
  const channels = audioBuffer.numberOfChannels
  const left = audioBuffer.getChannelData(0)
  const right = channels > 1 ? audioBuffer.getChannelData(1) : left
  const len = audioBuffer.length
  const instrumentalL = new Float32Array(len)
  const instrumentalR = new Float32Array(len)
  const vocalL = new Float32Array(len)
  const vocalR = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const L = left[i]
    const R = right[i]
    const mid = (L + R) * 0.5
    instrumentalL[i] = L - mid
    instrumentalR[i] = R - mid
    vocalL[i] = mid
    vocalR[i] = mid
  }
  return {
    instrumental: { channels: [instrumentalL, instrumentalR] },
    vocal: { channels: [vocalL, vocalR] }
  }
}

function encodeWAV(stereo, sampleRate) {
  const left = stereo.channels[0]
  const right = stereo.channels[1]
  const numFrames = left.length
  const bytesPerSample = 2
  const numChannels = 2
  const blockAlign = numChannels * bytesPerSample
  const byteRate = sampleRate * blockAlign
  const dataSize = numFrames * blockAlign
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)
  writeString(view, 0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(view, 8, 'WAVE')
  writeString(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, byteRate, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true)
  writeString(view, 36, 'data')
  view.setUint32(40, dataSize, true)
  let offset = 44
  for (let i = 0; i < numFrames; i++) {
    view.setInt16(offset, floatTo16(left[i]), true)
    offset += 2
    view.setInt16(offset, floatTo16(right[i]), true)
    offset += 2
  }
  return buffer
}

function writeString(view, offset, str) {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i))
}
function floatTo16(sample) {
  const s = Math.max(-1, Math.min(1, sample))
  return s < 0 ? s * 0x8000 : s * 0x7FFF
}