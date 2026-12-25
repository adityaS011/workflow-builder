'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/button'

interface VideoGeneratorProps {
  initialPrompt: string
  onSave: (prompt: string) => void
  onClose: () => void
}

export function VideoGenerator({ initialPrompt, onSave, onClose }: VideoGeneratorProps) {
  const [prompt, setPrompt] = useState(initialPrompt)
  const [videoUrl, setVideoUrl] = useState('')
  const [error, setError] = useState('')
  const [rendering, setRendering] = useState(false)
  const activeRequest = useRef<AbortController | null>(null)

  useEffect(() => () => activeRequest.current?.abort(), [])
  useEffect(() => () => {
    if (videoUrl) URL.revokeObjectURL(videoUrl)
  }, [videoUrl])

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (activeRequest.current) return
    const fields = new FormData(event.currentTarget)
    const key = String(fields.get('key') ?? '').trim()
    const image = fields.get('reference')
    if (image instanceof File && image.size > 2_000_000) {
      setError('Choose a reference image under 2 MB.')
      return
    }

    const controller = new AbortController()
    activeRequest.current = controller
    setRendering(true)
    setError('')
    try {
      let reference
      if (image instanceof File && image.size) {
        const bytes = new Uint8Array(await image.arrayBuffer())
        let raw = ''
        for (const byte of bytes) raw += String.fromCharCode(byte)
        reference = { mime_type: image.type, data: btoa(raw) }
      }
      const response = await fetch('/api/video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-gemini-key': key },
        body: JSON.stringify({ prompt, reference }),
        signal: controller.signal,
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        throw new Error(body?.error ?? 'The render request failed.')
      }
      const clip = await response.blob()
      if (!clip.size || clip.type !== 'video/mp4') throw new Error('Flow AI did not receive an MP4.')
      if (!controller.signal.aborted) setVideoUrl(URL.createObjectURL(clip))
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'The render failed.')
    } finally {
      activeRequest.current = null
      setRendering(false)
    }
  }

  return (
    <form onSubmit={generate} className="w-80 shrink-0 space-y-3 overflow-y-auto border-l border-border bg-card p-3 text-sm">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Generate Video</h2>
        <Button type="button" variant="ghost" onClick={onClose}>Close</Button>
      </div>
      <label className="block">
        Video prompt
        <textarea required rows={5} maxLength={6000} value={prompt} onChange={(event) => setPrompt(event.target.value)} className="mt-1 w-full rounded border border-border bg-background p-2" />
      </label>
      <Button type="button" variant="outline" onClick={() => onSave(prompt)}>Save prompt</Button>
      <label className="block">
        Reference image (optional)
        <input type="file" name="reference" accept="image/jpeg,image/png,image/webp" className="mt-1 block w-full" />
      </label>
      <label className="block">
        Billing-enabled Gemini API key
        <input required type="password" name="key" autoComplete="off" className="mt-1 w-full rounded border border-border bg-background p-2" />
      </label>
      <p className="text-xs text-muted-foreground">10 seconds, portrait, 720p. Gemini bills your project for generation. The key is used for this request and omitted from saved workflows.</p>
      <Button type="submit" disabled={rendering || !prompt.trim()}>{rendering ? 'Rendering…' : 'Generate video'}</Button>
      {rendering && <p role="status">Gemini is rendering. Keep this panel open.</p>}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {videoUrl && <>
        <video controls playsInline src={videoUrl} className="w-full rounded" />
        <a href={videoUrl} download="flow-ai-video.mp4" className="block underline">Download MP4</a>
      </>}
    </form>
  )
}
