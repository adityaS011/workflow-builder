import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Flow AI 3D Room',
  description:
    'Your workflow, alive in a room — a 3D visual layer over the existing Flow AI workflow. The working does not change.',
}

/**
 * /room — 3D room view of the Bark Twain daily Instagram workflow.
 *
 * Visual layer only: this page embeds the standalone 3D room page from
 * public/flow-ai-3d-room.html and does not touch workflow/execution logic.
 * The upload station is honestly labelled dry-run until the Instagram
 * token setup is complete.
 */
export default function RoomPage() {
  return (
    <main className="fixed inset-0 bg-[#0b0918]">
      <iframe
        src="/flow-ai-3d-room.html"
        title="Flow AI 3D Room"
        className="h-full w-full border-0"
        allow="fullscreen"
      />
    </main>
  )
}
