import { z } from 'zod'

export const maxDuration = 300

const videoRequest = z.object({
  prompt: z.string().trim().min(1).max(6000),
  reference: z.object({
    mime_type: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    data: z.string().max(2_800_000).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }).optional(),
})

type Interaction = {
  status?: string
  output_video?: { data?: string }
  steps?: Array<{ type: string; content?: Array<{ type: string; data?: string }> }>
}

export async function POST(request: Request) {
  const key = request.headers.get('x-gemini-key')
  if (!key || !/^[A-Za-z0-9_-]{20,160}$/.test(key)) {
    return Response.json({ error: 'Enter a valid Google AI Studio API key.' }, { status: 400 })
  }

  const parsed = videoRequest.safeParse(await request.json().catch(() => null))
  if (!parsed.success) {
    return Response.json({ error: 'Enter a prompt up to 6,000 characters and use a reference image under 2 MB.' }, { status: 400 })
  }

  const { prompt, reference } = parsed.data
  try {
    const upstream = await fetch('https://generativelanguage.googleapis.com/v1beta/interactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      cache: 'no-store',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(285_000)]),
      body: JSON.stringify({
        model: 'gemini-omni-1.2-flash',
        input: reference ? [{ type: 'image', ...reference }, { type: 'text', text: prompt }] : prompt,
        response_format: { type: 'video', aspect_ratio: '9:16', duration: '10s', resolution: '720p' },
      }),
    })
    if (!upstream.ok) {
      const error = upstream.status === 429
        ? 'Gemini quota or rate limit reached.'
        : 'Gemini rejected the render. Check billing, model access, and the prompt.'
      return Response.json({ error }, { status: upstream.status === 429 ? 429 : 502 })
    }

    const result: Interaction = await upstream.json()
    const encoded = result.output_video?.data ?? result.steps
      ?.filter((step) => step.type === 'model_output')
      .flatMap((step) => step.content ?? [])
      .find((item) => item.type === 'video')?.data
    if (!encoded) {
      return Response.json({ error: 'Gemini did not return a playable clip.' }, { status: 502 })
    }

    const bytes = Uint8Array.from(Buffer.from(encoded, 'base64'))
    let offset = 0
    return new Response(new ReadableStream<Uint8Array>({
      pull(controller) {
        const end = Math.min(offset + 65_536, bytes.length)
        controller.enqueue(bytes.subarray(offset, end))
        offset = end
        if (offset === bytes.length) controller.close()
      },
    }), {
      headers: { 'Content-Type': 'video/mp4', 'Cache-Control': 'private, no-store' },
    })
  } catch {
    return Response.json({ error: 'The render request timed out or could not reach Gemini. Check your usage before retrying.' }, { status: 502 })
  }
}
