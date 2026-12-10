import { InView } from '@/components/InView'

const CHANNELS = ['Podcasts', 'Reels', 'YouTube', 'LinkedIn', 'Newsletters']

/**
 * The channel line with one ad card crossing it. Each word turns ink as the
 * card reaches it. The card leaves the right edge before the loop resets.
 * InView stops the motion off screen; reduced motion parks the card at the start.
 */
export function ChannelRun() {
  return (
    <InView className="home__channels-wrap">
      <p className="home__channels">
        {CHANNELS.map((channel, index) => (
          <span className={`home__channel home__channel--${index + 1}`} key={channel}>
            {channel}
          </span>
        ))}
      </p>
      <span className="home__adcard" aria-hidden="true">
        <span className="home__adcard-art" />
        <span className="home__adcard-copy">
          <span className="home__adcard-line" />
          <span className="home__adcard-line home__adcard-line--short" />
        </span>
      </span>
    </InView>
  )
}
