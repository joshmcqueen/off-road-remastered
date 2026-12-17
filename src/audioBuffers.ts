/** Share in-flight decodes and completed buffers across startup and playback. */
export class AudioBuffers {
  private readonly buffers = new Map<string, Promise<AudioBuffer>>()

  load(url: string, decoder: BaseAudioContext) {
    let buffer = this.buffers.get(url)
    if (!buffer) {
      buffer = fetch(url, { signal: AbortSignal.timeout(120000) }).then(response => {
        if (!response.ok) throw new Error(`Missing sound: ${url}`)
        return response.arrayBuffer()
      }).then(bytes => decoder.decodeAudioData(bytes))
      this.buffers.set(url, buffer)
      // A failed preload should get another chance when its cue is requested.
      buffer.catch(() => this.buffers.delete(url))
    }
    return buffer
  }
}
