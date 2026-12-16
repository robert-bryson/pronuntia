// Padding keeps the speaker on the last line in Firefox, where a trailing margin can wrap.
// Move the button into that space, leaving 4px between the icon and the text.
function reserveSpeakerSpace(diameter: number) {
  return `
    :is(.sciname, a):has(+ button[data-pronuntia]) {
      margin-inline-end: 0; padding-inline-end: ${diameter + 4}px;
    }
    :is(.sciname, a) + button[data-pronuntia] { margin-inline-start: -${diameter}px; }
  `
}

const desktopSize = 22
const touchSize = 44

export const speakerStyles = `
button[data-pronuntia] {
  all: initial;
  display: inline-flex; vertical-align: middle; position: relative; top: -1px;
  font-size: inherit; line-height: 1; margin-inline: 4px 0;
  align-items: center; justify-content: center; cursor: pointer;
  --pronuntia-size: clamp(18px, 1.4em, ${desktopSize}px);
  width: var(--pronuntia-size); height: var(--pronuntia-size); box-sizing: border-box; flex: none;
  background: #edf5ed; color: #185937; border: 1px solid #c5dcca; border-radius: 50%;
  touch-action: manipulation;
}
/* Keep a 24px pointer target without increasing the line height. */
button[data-pronuntia]::before {
  content: ""; position: absolute; width: 24px; height: 24px;
  left: 50%; top: 50%; transform: translate(-50%, -50%);
}
button[data-pronuntia]:is(:hover,[aria-expanded="true"]) {
  background: #155938; border-color: #155938; color: white;
}
button[data-pronuntia]:focus-visible { outline: 3px solid #0064b5; outline-offset: 2px; }
button[data-pronuntia] svg { width: 75%; height: 75%; max-width: 20px; max-height: 20px; pointer-events: none; }
/* A full-width link puts the button at the edge of the column. Let it wrap as text. */
:is(.sciname, a):has(+ button[data-pronuntia][data-align]) {
  display: inline !important; vertical-align: baseline; white-space: normal; overflow-wrap: anywhere;
}
@supports selector(:has(*)) {
  ${reserveSpeakerSpace(desktopSize)}
  @media (pointer: coarse) { ${reserveSpeakerSpace(touchSize)} }
}
@media (pointer: coarse) { button[data-pronuntia] { --pronuntia-size: ${touchSize}px; } }
`

export const panelStyles = `
:host {
  all: initial; position: fixed; bottom: max(12px, env(safe-area-inset-bottom));
  right: 12px; z-index: 2147483646; display: block; box-sizing: border-box;
  width: min(352px, calc(100vw - 24px)); max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px - env(safe-area-inset-bottom));
  color: #193628; background: #fff; font: 15px/1.45 system-ui, sans-serif;
  text-align: left; overflow-wrap: anywhere; overflow: auto; overscroll-behavior: contain;
  border-radius: 17px; border: 1px solid #cfddd3;
  box-shadow: 0 8px 40px #13291c26, 0 2px 6px #13291c17; color-scheme: light;
}
:host([hidden]), [hidden] { display: none !important; }
* { box-sizing: border-box; }
header, .row, button, .eyebrow { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
header {
  padding: 6px 8px 2px 18px; justify-content: space-between; gap: 0;
  position: sticky; top: 0; z-index: 1; background: white;
}
.eyebrow, .caption { color: #41644d; font-size: 12px; font-weight: 650; letter-spacing: .06em; text-transform: uppercase; }
section { padding: 0 18px 18px; }
h2 { margin: 0; font: italic 600 23px/1.22 Georgia, serif; }
button, select { font: inherit; color: #155938; font-size: 14px; max-width: 100%; min-width: 0; }
button {
  min-height: 44px; justify-content: center; background: #f0f6f1; border-radius: 10px;
  padding: 8px 13px; border: 1px solid transparent; cursor: pointer; font-weight: 600; touch-action: manipulation;
}
button:hover { background: #e1efe3; }
button:disabled { opacity: .65; cursor: default; }
button.close { font-size: 0; width: 44px; padding: 0; gap: 0; border-radius: 50%; background: transparent; }
button.close:hover { background: #f0f6f1; }
button.primary { background: #145c39; color: #fff; }
button.primary:hover { background: #104c30; }
:focus-visible { outline: 3px solid #0064b5; outline-offset: 2px; }
select { min-height: 44px; background: #fff; margin-top: 10px; border: 1px solid #b7cebf; border-radius: 8px; }
.actions { margin-top: 15px; }
.actions button { flex: 1 1 110px; }
.practice { padding-top: 14px; margin-top: 16px; border-top: 1px solid #dae6dd; }
.practice .row { margin-top: 8px; }
.practice button { font-weight: 500; background: white; border-color: #b7cebf; }
.practice button:hover, .practice button[data-current] { background: #edf5ed; border-color: #39825a; }
[role=status] { color: #506358; font-size: 13px; margin-top: 7px; }
.hint { margin-top: 6px; font-weight: 500; }
.links { color: #506358; font-size: 13px; }
.links:not(:empty) { margin-top: 8px; }
details { border-top: 1px solid #dae6dd; margin-top: 14px; }
summary { cursor: pointer; padding: 12px 0 6px; min-height: 44px; font-weight: 600; color: #155938; }
details label { display: block; font-size: 13px; font-weight: 600; margin-top: 8px; }
details select { display: block; width: 100%; margin-top: 4px; }
details input[type=range] { display: block; width: 100%; margin: 0; min-height: 38px; accent-color: #145c39; }
details label span { font-variant-numeric: tabular-nums; color: #155938; }
.reuse { cursor: pointer; padding-block: 7px; }
.reuse input { accent-color: #145c39; margin: 0 6px 0 0; vertical-align: middle; }
.reuse small { display: block; font-size: 12px; font-weight: normal; color: #506358; margin-top: 4px; }
.consent { margin-top: 8px; padding: 10px; border-radius: 8px; background: #f0f6f1; font-size: 13px; }
.consent button { background: white; border-color: #b7cebf; }
.consent button:first-child { color: white; background: #145c39; }
.consent button:first-child:hover { background: #104c30; }
details .row { margin-top: 12px; }
.settings-message, .voice-notice { font-size: 13px; color: #506358; margin-top: 8px; }
details .row button:first-child { flex: 1 1 auto; }
.comparisons p { color: #506358; font-size: 13px; margin: 6px 0; }
.comparisons ul { margin: 0; padding: 0; list-style: none; }
.comparisons li { margin-top: 8px; padding: 10px 12px; border: 1px solid #dce9df; border-radius: 10px; font-size: 13px; }
.comparisons li span { display: block; color: #506358; font-variant-numeric: tabular-nums; }
.comparisons li select { min-height: 36px; }
a { color: #185f42; text-underline-offset: 2px; display: inline-block; padding: 5px 0; }
@media (forced-colors: active) { button { border-color: ButtonText; } }
`
