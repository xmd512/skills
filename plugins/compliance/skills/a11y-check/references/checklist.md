# Accessibility checklist (WCAG 2.2 AA)

Success criteria are named as in [WCAG 2.2](https://www.w3.org/TR/WCAG22/); when a finding turns on exact wording or an exception, read the criterion there before reporting. This list covers the checks automation misses most often; it is not the whole standard, and passing it is not a conformance claim. Whether a law requires a given WCAG level for a product depends on jurisdiction; confirm.

## 1. Automated pass first

| Step | Notes |
| --- | --- |
| Find the project's checker | `@axe-core/playwright`, `@axe-core/react`, `jest-axe`, `cypress-axe`, `pa11y`, Lighthouse CI, `eslint-plugin-jsx-a11y`, Storybook accessibility add-on |
| Run it with the project's command | Report rule ID, element and page. Do not install or add a tool without asking |
| Note its coverage | Which pages and states does it run on? Modals, menus, error states and logged-in pages are often not covered. Disabled rules and `exclude` lists are worth a look |
| No checker in the project | Say so, suggest adding one, and continue with the manual pass |

A clean run does not mean the page conforms. Everything below still needs doing.

## 2. Keyboard path and focus order (2.1.1 Keyboard, 2.1.2 No Keyboard Trap, 2.4.3 Focus Order, 2.4.1 Bypass Blocks)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every control works with Tab, Shift+Tab, Enter, Space, arrow keys and Escape as its role implies | A `div` or `span` with a click handler and no role, `tabindex` and key handler; a custom select, menu, tab list or slider with no arrow-key support | blocker |
| No trap | Focus enters a widget, embed or modal and cannot leave by keyboard | blocker |
| Order follows the visual and reading order | Positive `tabindex`, or CSS reordering (`order`, `flex-direction: row-reverse`, absolute positioning) that makes focus jump | should fix |
| Dialogs manage focus | Opening a modal leaves focus behind it; closing it does not return focus to the trigger; background content stays reachable | should fix; blocker if the dialog cannot be operated |
| A way to skip repeated blocks | No skip link and no landmarks before long navigation | should fix |
| Nothing important is hover-only | Menus or tooltips that open on hover with no focus or key equivalent (also 1.4.13 Content on Hover or Focus) | should fix |

## 3. Focus visible and not obscured (2.4.7 Focus Visible, 2.4.11 Focus Not Obscured (Minimum))

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every focusable element shows a visible indicator | `outline: none` or `outline: 0` with no replacement style on `:focus` or `:focus-visible` | should fix; blocker when the user cannot tell where focus is across a whole flow |
| The indicator can be seen against its surroundings | The focus ring has less than 3:1 contrast against adjacent colours. Common practice applies the 3:1 ratio of 1.4.11 Non-text Contrast to focus indicators; the criterion's own text speaks of the visual information needed to identify components and states and does not name focus rings, so say which reading you used | should fix |
| The focused element is not entirely hidden by author-created content | Sticky headers, cookie banners, chat widgets or bottom bars cover the focused element entirely (check `scroll-padding`, `scroll-margin`). Partly covered passes 2.4.11 (worth a look). Content the user opened that they can dismiss without moving focus does not count | should fix |

## 4. Target size (2.5.8 Target Size (Minimum))

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Pointer targets are at least 24 by 24 CSS pixels, or are spaced so that a 24 CSS pixel circle centred on each undersized target touches no other target and no other such circle | Icon buttons, close buttons, custom checkboxes or pagination links smaller than that and packed together | should fix |
| Exceptions are applied correctly | Exempt: a target in a sentence or constrained by the line height of the surrounding text, a function also available through another control on the same page that meets the size, a control whose size the browser sets and the author has not changed, and a presentation that is essential or legally required. Do not report those | (not a finding) |

24 by 24 CSS pixels is the AA minimum. 2.5.5 Target Size (Enhanced), Level AAA, asks for 44 by 44 CSS pixels: report targets between the two as worth a look, not as a failure.

## 5. Motion and auto-playing content (2.2.2 Pause, Stop, Hide; 1.4.2 Audio Control; 2.3.1 Three Flashes or Below Threshold; 2.2.1 Timing Adjustable)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Moving, blinking or scrolling content that starts by itself, lasts more than five seconds and sits beside other content can be paused, stopped or hidden, unless the movement is essential to the activity | Carousels, tickers, background video or looping animation with no pause control | should fix |
| Auto-updating content that starts by itself and sits beside other content can be paused, stopped, hidden or slowed down, unless it is essential | Live feeds, tickers or counters that refresh with no control | should fix |
| Audio that plays by itself for more than three seconds can be paused or stopped, or has its own volume control separate from the system volume | Auto-playing media with sound and no control | blocker |
| Nothing flashes more than three times in any one second, unless the flash is below the general flash and red flash thresholds | Strobing or rapid flashing effects. Whether a flash is below the thresholds needs measuring: could not verify from code | blocker |
| Time limits set by the content can be turned off, adjusted or extended | Session timeouts or timed steps with no warning or extension. The criterion has exceptions (real-time events, limits that are essential, very long limits): read 2.2.1 before reporting | should fix |

## 6. Reduced motion

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Animation respects `prefers-reduced-motion` | Large transitions, parallax, scroll-linked or auto-advancing animation with no `prefers-reduced-motion` handling in CSS or JavaScript | should fix |

Honouring `prefers-reduced-motion` is not by itself a Level AA criterion (2.3.3 Animation from Interactions is AAA). Report it as good practice that often also resolves 2.2.2, and say so.

## 7. Contrast in every state (1.4.3 Contrast (Minimum), 1.4.11 Non-text Contrast, 1.4.1 Use of Color)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Text is at least 4.5:1, or 3:1 for large text, in **each** state | Hover, focus, active, visited, selected, error or placeholder colours fall below the ratio even though the resting state passes | should fix |
| The visual information needed to identify controls and their states, and the parts of graphics needed to understand them, are at least 3:1 against adjacent colours | Input borders, icons, toggle tracks, chart lines that are too faint. Controls left with the browser's default appearance are exempt | should fix |
| Colour is not the only signal | Links told apart from text by colour alone, errors shown only by a red border, status shown only by a coloured dot | should fix |
| Disabled controls | Inactive controls are exempt from 1.4.3 and 1.4.11. Check instead that "disabled" is not being used for something users need to read, and that the reason a control is disabled is available | worth a look |
| Both themes | Dark mode or high-contrast variants were not checked | could not verify, or check both |

Large text means at least 18 point, or 14 point bold. Logos and purely decorative text have no contrast requirement. Compute ratios from the actual colour values in the code and cite them. Text over images, gradients or video needs a browser and eyes: could not verify.

## 8. Forms (1.3.1 Info and Relationships, 3.3.2 Labels or Instructions, 4.1.2 Name, Role, Value, 3.3.1 Error Identification, 3.3.3 Error Suggestion, 1.3.5 Identify Input Purpose, 4.1.3 Status Messages, 2.5.3 Label in Name, 3.3.7 Redundant Entry)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Every input has a programmatic label | Placeholder used as the only label; a visible label not tied to the input (`for`/`id`, wrapping `label`, `aria-labelledby`) | blocker |
| Groups are grouped | Radio and checkbox sets with no `fieldset`/`legend` or group label | should fix |
| Required fields and formats are stated in text | Required shown by colour or an unexplained asterisk only; format rules revealed only after an error | should fix |
| Errors are identified in text and tied to the field | Error shown by colour alone; message not linked with `aria-describedby`; `aria-invalid` missing; no announcement (live region or focus move) on submit | should fix; blocker if the user cannot find out what went wrong |
| Errors suggest a fix where one is known | "Invalid input" with no hint | should fix |
| The purpose of fields that collect information about the user can be determined by software | Name, email, phone, address, payment card and credential fields with no or wrong `autocomplete` tokens. Fields about someone else, or with a purpose that is not in the WCAG list of input purposes, are out of scope | should fix |
| The accessible name contains the visible label | `aria-label` that differs from the visible text | should fix |
| Information already entered is not asked for again in the same process | Re-typing an address or email on a later step when it is neither filled in already nor offered to select. Exempt: re-entry that is essential, that is needed for security, or where the earlier value is no longer valid | should fix |
| Status messages are announced | Toasts, "saved", cart counts or search result counts with no `role="status"` or live region | should fix |

## 9. Headings and landmarks (1.3.1, 2.4.6 Headings and Labels, 2.4.2 Page Titled, 3.1.1 Language of Page, 2.4.4 Link Purpose (In Context))

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Headings are real headings and describe their section | Styled `div`s used as headings; heading levels chosen for size; no `h1`; levels that skip in a way that hides structure | should fix |
| Landmarks exist and are not duplicated without names | No `main`; several `nav` elements with no labels; content outside any landmark | should fix |
| Each page has a unique, descriptive title and a language | Same `<title>` on every route; missing `lang` on `<html>`; client-side navigation that does not update the title | should fix |
| Link and button text makes sense | "Click here", "Read more" with no context; icon-only controls with no accessible name | should fix; blocker for an unnamed control in a core flow |

## 10. Alt text quality (1.1.1 Non-text Content)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Informative images have alt text that says what a sighted user gets from them | File names, "image", "photo", or keyword lists as alt text; alt that repeats the adjacent caption | should fix |
| Decorative images are hidden | Decorative images with descriptive alt text; missing `alt=""` or `aria-hidden` on purely decorative graphics | worth a look |
| Functional images describe the action | A linked logo or icon button whose alt describes the picture, not the destination or action | should fix |
| Complex images have a longer description | Charts and diagrams with a one-word alt and no data table or text summary | should fix |
| Media has alternatives | Video with no captions, audio with no transcript (1.2.x) | should fix; caption quality is could not verify |

A tool can tell that alt text exists. Whether it is right is a judgement: quote the alt text in the finding and say what it should convey.

## 11. Zoom and reflow (1.4.10 Reflow, 1.4.4 Resize Text, 1.4.12 Text Spacing, 1.3.4 Orientation)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| At a width equivalent to 320 CSS pixels (a 1280 pixel wide viewport at 400% zoom), content that scrolls vertically reflows with no horizontal scrolling and nothing is lost | Fixed pixel widths, `min-width` on containers, wide tables or code blocks that push the page sideways, content clipped by `overflow: hidden` | should fix; blocker if a core action becomes unreachable |
| Text can be resized up to 200% without assistive technology and without losing content or function | `user-scalable=no` or `maximum-scale=1` in the viewport meta tag; text in fixed-height boxes that clip | should fix |
| Increased text spacing does not break content | Fixed heights on text containers that clip or overlap | should fix |
| The page works in both orientations | Orientation locked with no essential reason | should fix |

Content that needs two dimensions to make sense (data tables, maps, diagrams, video, games) may scroll in both directions: that is an exception, not a finding, as long as the rest of the page still reflows. Without a browser, report layout risks you can see in CSS and list the real behaviour under Could not verify.

## 12. Dragging and pointer gestures (2.5.7 Dragging Movements, 2.5.1 Pointer Gestures, 2.5.2 Pointer Cancellation)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Anything done by dragging can also be done with a single pointer without dragging (clicks or taps), unless dragging is essential or the behaviour is the browser's own | Sortable lists, sliders, kanban boards, map panning or file drop zones with no button, menu or input alternative | should fix; blocker if it is the only way to do a core task |
| Multi-point or path-based gestures can also be done with a single pointer and no path, unless the gesture is essential | Pinch, swipe or drawn gestures with no single-pointer option | should fix |
| Actions do not run on pointer down, or complete on release and can be aborted or undone | An action that runs on pointer down with no way to abort or undo it, where that is not essential | should fix |

A keyboard alternative alone does not satisfy 2.5.7: its text asks for a single-pointer way to do the same thing without dragging.

## 13. Accessible authentication (3.3.8 Accessible Authentication (Minimum))

| Check | Finding when | Typical severity |
| --- | --- | --- |
| No step of authentication depends on a cognitive function test (remembering a password, solving a puzzle, transcribing a code) unless there is another method or a mechanism that helps | A puzzle, a transcription task or a memory question is the only way through | blocker |
| Password managers and pasting work (the spec gives both as examples of a mechanism that helps) | `onPaste` blocked on password or code fields; a one-time code split across inputs that reject paste; credential fields a password manager cannot fill (`autocomplete="off"` or missing tokens: worth a look, since browsers treat it differently) | blocker when it is the only path; otherwise should fix |
| An alternative method exists | Only one method that needs memorising or transcribing, with no passkey, magic link, sign-in provider or copy and paste | should fix |
| The same applies to every step | Sign-up, password reset and multi-factor steps were not checked | check them too |

At Level AA, a test that asks the user to recognise objects, or to identify non-text content (such as an image) that they provided to the site, is allowed. Report those as worth a look, not as a failure.

## 14. Consistency and help (3.2.3 Consistent Navigation, 3.2.4 Consistent Identification, 3.2.6 Consistent Help)

| Check | Finding when | Typical severity |
| --- | --- | --- |
| Help that is repeated across pages (contact details, a contact form or chat, a help page or FAQ, a chatbot) comes in the same order relative to other page content on each page | The help entry point changes position in the page order between pages, without the user causing it | should fix |
| Repeated navigation keeps its order; the same function has the same name | Order or labels change between pages | should fix |

## Always "could not verify" without a browser and assistive technology
What a screen reader announces; behaviour with voice control, switch access or screen magnification; real mobile devices; contrast over images or video; caption and audio-description quality; content from a CMS or from users; third-party widgets and embeds.
