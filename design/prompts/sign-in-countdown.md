Add the sign-in code countdown states to the existing "Caffe app design" canvas. Keep every existing board, token and component. Change two existing boards and add three new state boards next to them in the "1 Sign in" row.

## Context

Customers sign in with their +92 number and a 6-digit code. Codes come by WhatsApp first, with SMS as the fallback (D20). The server allows one code per number every 60 seconds. On the owner's phone, "Resend in 0:42" at the end of the grey helper sentence was too small and faint to notice. Two states are missing: the countdown has run out, and the server has refused a new code because the last one was sent less than 60 seconds ago (for example after the app was closed and reopened).

## Design rules (unchanged, apply to every board)

- Tokens: bg #090C10, surface-inner #242C31, line #384048, text #F3F5F6, text-muted #8B96A0, action #962D4F (burgundy), danger #FF8F8F.
- Red (danger) means something went wrong. The normal countdown is not red.
- Lora 500 for headings (screen 34/40). Atkinson Hyperlegible Next for everything else (body 16/24, small 14/20, labels 13/18). Tabular figures for codes and timers.
- Buttons, from the Components board:
  - primary: burgundy fill and border, white text;
  - primary disabled: surface-inner fill, text-muted, no border;
  - secondary: 1px line border, transparent;
  - secondary disabled: 1px dashed line border, text-muted.
  - Radius 16, nothing pill-shaped. Tap targets at least 48px.
- 1.5px outline icons, Lucide style.
- Copy: British spelling, sentence case. No emoji, no em dashes, no exclamation marks.

## Changes to existing boards

1. **1c Sign in: code**:
   - Under the six digit boxes, the countdown gets its own line: "Send a new code in 0:42", at body 16/24, in text white, with tabular figures. The action keeps one name through the flow: "Send a new code".
   - Under the countdown, the helper sentence stays at label 13/18 in text-muted and becomes channel-neutral: "The code fills in by itself when it arrives."
2. **1b Sign in: phone number**: the subtitle says "We will send a 6-digit code by WhatsApp or SMS." (D20).

## New boards

3. **1c Sign in: code · countdown over** (0:00):
   - The countdown line is replaced by a compact secondary button, "Send a new code": 48px high, sized to its label, left-aligned.
   - The helper sentence stays under it. The digit boxes are empty.
4. **1b Sign in: phone · asked too soon**:
   - "Send code" is a disabled primary.
   - Directly under the button sits one error line: a danger alert icon and "You can ask for a new code in 0:42", at small 14/20 in danger, with tabular figures.
   - At 0:00 the line goes away and "Send code" is enabled again.
5. **1c Sign in: code · asked too soon**:
   - "Send a new code" is a disabled secondary, with the same danger line under it.
   - The digit boxes stay usable, because the code already sent still works.
   - At 0:00 the line goes away and the button is enabled.

The countdown is read out to screen readers only at the start and when it ends, not every second.
