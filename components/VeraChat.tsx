import { AuthTrigger } from '@/components/AuthPanel'
import { ChatActions } from '@/components/ChatActions'
import { Rich } from '@/components/Rich'

const REPLY =
  'Fix the onboarding. Show the first win in five minutes, then send the day-two email that asks them back.'

/**
 * The hero chat. The answer is complete on first paint, so the panel reads as
 * a finished reply, not a cut-off one. The composer opens the sign-up panel.
 */
export function VeraChat() {
  return (
    <div className="chat chat--mock">
      <div className="chat__scroll">
        <div className="chat__col">
          <div className="chat__group chat__group--you">
            <div className="chat__bubble">Nobody signs up after the trial. What next?</div>
          </div>

          <div className="chat__group chat__group--agent">
            <div className="chat__meta">
              <span className="chat__avatar" aria-hidden="true">
                <i />
                <i />
                <i />
                <i />
              </span>
              <span className="chat__name">Vera</span>
              <span className="chat__role">CMO</span>
            </div>
            <div className="chat__answer">
              <div className="chat__text">
                <Rich text={REPLY} />
              </div>
              <ChatActions text={REPLY} />
            </div>
          </div>
        </div>
      </div>

      <footer className="chat__foot">
        <div className="chat__col">
          <AuthTrigger
            mode="signup"
            className="chat__composer chat__composer--link"
            ariaLabel="Sign up to ask Vera"
          >
            <span className="chat__placeholder">Ask about your ads, posts or the plan</span>
            <span className="chat__send" aria-hidden="true">
              <svg
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 19V5M6 11l6-6 6 6" />
              </svg>
            </span>
          </AuthTrigger>
          <p className="chat__note">Vera can make mistakes. Check the work.</p>
        </div>
      </footer>
    </div>
  )
}
