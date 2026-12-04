import { aspectLabel, clipLength } from './media'

export type ClipFacts = {
  name: string
  seconds: number | null
  width: number | null
  height: number | null
}

/**
 * A house edit plan for when no model is connected. It works from the clip's
 * real length and shape, so every timecode below is a real position in the file.
 */
export function buildEditBrief(input: { company: string; agentName: string; clip: ClipFacts }): {
  title: string
  body: string
} {
  const { company, agentName, clip } = input
  const total = clip.seconds && clip.seconds > 0 ? clip.seconds : 30
  const stamp = (fraction: number) => {
    const seconds = Math.min(total, Math.max(0, total * fraction))
    // Short clips read better in tenths than in three identical 0:00 stamps.
    if (total < 20) return `${seconds.toFixed(1)}s`
    const whole = Math.floor(seconds)
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
  }
  const clean = clip.name.replace(/\.[a-z0-9]+$/i, '')
  const aspect = aspectLabel(clip.width, clip.height)
  const shortform = aspect === '9:16' || aspect === '4:5'

  const body = `_Prepared for **${company}** by ${agentName}._

### The read
- Source: **${clip.name}**, ${clipLength(clip.seconds)}, ${clip.width && clip.height ? `${clip.width}×${clip.height} (${aspect})` : 'dimensions unknown'}.
- Keep the delivery shape the platform wants: ${shortform ? 'this is already vertical, so stay vertical and shoot the captions inside the safe area' : 'cut a 9:16 master as well as the 16:9 one, cropping on the speaker or the demo, never on both'}.
- Watch it twice before cutting: once for picture, once with the sound off. Anything you cannot follow with the sound off becomes a caption or gets cut.

### First three seconds (pick one, say it out loud)
1. "This took us ${Math.max(1, Math.round(total / 6))} seconds to build and ${Math.max(1, Math.round(total / 12))} months to learn."
2. "Everyone gets this wrong on the first attempt."
3. "${company} used to do this by hand. Here is what changed."

### Cut list
| In | Out | Shot | Job |
| --- | --- | --- | --- |
| ${stamp(0)} | ${stamp(0.1)} | Strongest frame in the file | Stop the scroll: motion, a face, or the product doing the thing |
| ${stamp(0.1)} | ${stamp(0.4)} | The problem stated plainly | Name the cost in one sentence |
| ${stamp(0.4)} | ${stamp(0.75)} | The demo or the proof | Show it working; no narration over a static screen |
| ${stamp(0.75)} | ${stamp(0.95)} | The result | The number, the before/after, the reaction |
| ${stamp(0.95)} | ${stamp(1)} | End card | One line, one action |

### Captions
- Two lines maximum, six words per line, sentence case.
- Burn them in for social; ship an SRT for anything that runs in a player.
- Time every caption to when the word is spoken, not when the sentence starts.

### Sound
- Cut the room tone first, then lay music underneath at −18 dB under speech.
- Hard-cut the music on the final frame. Fades read as an ad.
- Every cut lands on a beat or on movement. If it lands on neither, move it.

### Deliverables
- ${shortform ? '9:16 master at 1080×1920, plus a 16:9 version for the site' : '16:9 master at 1920×1080, plus a 9:16 cutdown for social'}.
- A 15-second cut and a 6-second cut, both starting on the same first frame.
- One thumbnail frame exported as a still, taken from ${stamp(0.1)}.
- File names: \`${clean.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'clip'}-${shortform ? '9x16' : '16x9'}-master.mp4\`.

### Before you export
- Check the first frame is not black.
- Check the last frame holds for half a second so players do not cut the CTA.
- Check captions against the safe area on the smallest phone you have.
- Watch the whole thing once at 1× with headphones before it leaves the studio.`

  return { title: `Edit plan · ${clean}`, body }
}
