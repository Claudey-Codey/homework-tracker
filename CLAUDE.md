# TaskMng

A school assignment and exam tracker, built twice with the same design and
features:

- `web/`: React 18 + TypeScript + Vite, data in IndexedDB through Dexie. It
  installs on an iPhone from Safari (Add to Home Screen). Pushing `web/**` to
  `main` deploys it to GitHub Pages (`.github/workflows/deploy-web.yml`).
- `TaskMng/`: the native SwiftUI + SwiftData iOS app (iOS 17+), set up with
  `project.yml` (XcodeGen) or by hand as described in `README.md`.

## Current focus: the web app only

Make changes in `web/` only. Don't edit `TaskMng/` unless the user asks to
update the iOS app.

Every user-facing change to the web app goes in the **iOS backlog** below, in
the same commit, so the iOS app can be brought up to date later without
reading old diffs. Write each entry so it can be ported without opening the
web code: what it does, the edge cases, the exact wording, and which Swift
files it touches.

## Updating the iOS app

When the user asks to update the iOS app:

1. Work through the backlog from the top (oldest first). Port the behaviour,
   not the React code: use SwiftUI equivalents (`Menu`, `.swipeActions`,
   `.alert` with a `TextField`, `.fileImporter`, `PhotosPicker`, …).
2. Use the file map below to find the Swift counterpart of each web file.
3. The cloud container can't build Swift: there's no Xcode. Use only APIs
   available on iOS 17, re-read the code carefully, and tell the user that it
   wasn't compiled, so they build it in Xcode and try it on a device.
4. New `.swift` files appear automatically with `xcodegen generate`. People
   who made the Xcode project by hand must drag them in, so name every new
   file in your message to the user.
5. New permissions go in `project.yml` as `INFOPLIST_KEY_…` and in the
   README's manual setup steps.
6. Remove each entry from the backlog once it's ported, in the same commit.

### File map (web → iOS)

| Web (`web/src/`) | iOS (`TaskMng/`) |
|---|---|
| `db.ts` | `Models/*.swift`, `TaskMngApp.swift` |
| `views/NotesSection.tsx` | `Views/Components/NotesSection.swift` |
| `views/ScoreSection.tsx` | `Views/Components/ScoreSection.swift` |
| `views/scanner/DocumentScanner.tsx`, `support/scan/*` | `Views/Components/CaptureViews.swift` (VisionKit's scanner) |
| `support/images.ts` (file sorting, names) | `Support/AttachmentImport.swift`, `Views/Components/Drafts.swift` |
| `views/assignments/AssignmentForm.tsx` | `Views/Assignments/AssignmentFormView.swift` |
| `views/exams/ExamForm.tsx` | `Views/Exams/ExamFormView.swift` |
| `views/assignments/*`, `views/exams/*` | `Views/Assignments/*`, `Views/Exams/*` |
| `views/subjects/*`, `views/account/*`, `views/settings/*` | `Views/Subjects/*`, `Views/Account/*`, `Views/Settings/*` |
| `views/ReminderEditor.tsx`, `support/reminders.ts` | `Views/Components/ReminderEditor.swift`, `Support/NotificationManager.swift` |
| `ui/*` (stand-ins for SwiftUI controls) | built-in SwiftUI views |
| `styles.css` (iOS look-alike tokens) | system styles |

## iOS backlog

Web changes the iOS app doesn't have yet, oldest first.

### 1. Check the attachment rework on a device

The one Add… menu, Scan Document, Take Photo, Choose File…, Paste Image,
rename and reorder were written for iOS (commit "Add files from one Add menu,
with scanning, drop, paste, rename and reorder") but never compiled. Build it
in Xcode and fix anything that doesn't compile or work. Check especially:

- that touch-and-hold reorders attachments in the form without an Edit button
  (`.onMove`);
- the two-line Scan Document and Choose File… items in the menu;
- the camera permission text, which comes from `project.yml`.

### 2. Restore a closed new form for 5 seconds

Web: `support/formDraft.ts`, `views/RestoredDraftBanner.tsx`, and their use in
`AssignmentForm.tsx` and `ExamForm.tsx`.

- When a **New** Assignment or **New** Exam form closes without saving (Cancel
  or swiping it down) and something was entered, keep everything in the form
  in memory: title, subject, due date and time, reminders, to-do steps
  including the half-typed "Add a step", notes, and attachments with their
  data. A form that still has only its default values isn't kept.
- If the same kind of form is opened again within **5 seconds** of closing, it
  opens with those values. After 5 seconds it opens empty.
- A restored form shows a row above the first section: secondary text
  "Restored your draft." with a small blue capsule button on the right
  (`.buttonStyle(.borderedProminent)`, `.buttonBorderShape(.capsule)`,
  `.controlSize(.small)`), labelled "Reset" with the `arrow.counterclockwise`
  symbol.
- The first change to any field hides that row for good. Closing again keeps
  the edited values, and reopening in time shows the row again.
- Reset empties the form back to its defaults and drops the kept values.
- Save drops the kept values. Edit forms (an existing assignment or exam)
  never keep or restore anything.
- Keep it in memory only, for example a small `@Observable` store or a static
  dictionary keyed "new-assignment" and "new-exam", with the time the form
  closed. Write to it in the form's `.onDisappear` unless the form was saved.
  Reset is easiest by giving the form a new `.id(UUID())` from its parent so
  every `@State` starts over.

### 3. Document scanner: match the scan's name

Web: `views/scanner/DocumentScanner.tsx`, `support/scan/*`.

The web app now has its own scanner, modelled on the one in Notes. iOS
already uses that very scanner (VisionKit's `VNDocumentCameraViewController`),
which does page detection, Auto capture, cropping and filters itself, so
there's nothing else to port. One difference to fix: the web names a scan
"Scan – Nov 18.pdf", and iOS names it "Scan – Nov 18". Add ".pdf" on iOS,
numbering a repeat as "Scan – Nov 18 (2).pdf" with the number before the
extension.

### 4. Exam rows: counts instead of note titles

Web: `ExamRow` in `views/exams/ExamsView.tsx`.

An exam's row in the Exams list no longer lists its study notes by title or
has separate "1 image" / "2 PDFs" lines. Like an assignment's row, it shows
one line of counts: note icon and number, photo icon and number, PDF icon and
number, each only when there is at least one. iOS: change the exam row in
`Views/Exams/ExamsView.swift` to match the counts line in
`Views/Assignments/AssignmentRow.swift`.

### 5. Tabs go back to their first page

Web: `selectTab` in `App.tsx`, `popToRoot` in `ui/NavStack.tsx`.

- Tapping the tab you're already on goes back to that tab's first page with
  the usual Back animation, however many pages deep you are (Account → Edit
  Account → photo picker goes straight back to Account).
- Leaving a tab also sends it back to its first page, without animation, so
  returning to Account shows the Account page, not Edit Account or Settings.
- Only Account opens pages today, but this applies to every tab.
- iOS: give each tab's `NavigationStack` a `path` array, and select tabs
  through a custom `Binding` on `TabView`'s selection. When the new value
  equals the current one, empty that tab's path (inside `withAnimation`).
  Otherwise empty the path of the tab being left.

(The web also fixed a bug where swiping down a note opened from a New
Assignment or New Exam form closed the form too. SwiftUI's nested sheets
don't have that problem, so there's nothing to port.)

### 6. Exam score out of 100

Web: `Exam.score` and `examScore` in `db.ts`, `ExamForm.tsx` (`scoreInput`),
`ExamRow` in `views/exams/ExamsView.tsx`.

- An exam has an optional score out of 100: a whole number from 0 to 100.
  iOS: add `var score: Int?` to the `Exam` model (optional, so existing
  stores migrate without a default). (On the web, exams saved during an
  earlier free-text version may hold a string; `examScore` reads "88" as 88
  and "18/20" as 90. iOS never had the free-text version, so it needs none
  of that.)
- New and Edit Exam forms (`Views/Exams/ExamFormView.swift`) get a section
  between "Exam" and "Study material": header "Score", one row with a
  `TextField` (placeholder "e.g. 88", `.keyboardType(.numberPad)`) and
  secondary text "/ 100" on the right, and the footer "Out of 100. Shown on
  the exam in the Exams list. Leave it empty until you get your result."
- The field only takes digits: anything else is dropped, leading zeros are
  removed ("095" → "95"), and a keystroke that would make it more than 100 is
  ignored (typing "125" leaves "12"). Filter in `.onChange(of:)`.
- On Save an empty field stores `nil`, so clearing it removes the score.
- The score is part of a New Exam's 5-second draft (backlog item 2): it's
  kept and restored with the rest, and a form with only a score typed counts
  as not empty.
- In the Exams list (`Views/Exams/ExamsView.swift`), an exam with a score
  shows just the number (no "/100", no "Score:") on the right of the row
  between the title column and the date, vertically centred: 16 pt bold,
  monospaced digits, centred in a fixed 40 pt wide, 26 pt tall slot so one-,
  two- and three-digit scores line up. With no score nothing is shown.
- The score's colour depends on the score: 85–100 green (`.green`), 70–84
  orange (`.orange`), 0–69 red (`.red`). Web: `scoreColor` in
  `support/due.ts`; on iOS add `scoreColor(for:)` next to `urgencyColor` in
  `Support/DueDateUrgency.swift`.
- A perfect 100 also sits in a light green rounded rectangle filling that
  40 × 26 pt slot (corner radius 7, green at 18% opacity, like the subject
  capsule's tint). No other score has a background.
- SwiftUI: `Text("\(score)").font(.system(size: 16, weight:
  .bold)).monospacedDigit().foregroundStyle(scoreColor(for: score)).frame(width:
  40, height: 26).background(score == 100 ? Color.green.opacity(0.18) :
  .clear, in: RoundedRectangle(cornerRadius: 7))`, with
  `.accessibilityLabel("Score: \(score) out of 100")`.
- The date column on the right of an exam's row has a fixed minimum width
  (58 pt, right-aligned), so the scores line up in one column from
  row to row whatever the date's width: `.frame(minWidth: 58, alignment:
  .trailing)`.
- Backups include the score automatically, as part of the exam.

### 7. Past exams' dates are green

Web: `examDateColor` in `support/due.ts`, used by `ExamRow` in
`views/exams/ExamsView.tsx`.

- In the Exams list, an exam whose date has passed shows its date in green
  (`.green`) instead of red: a past exam is done, not overdue.
- Before that nothing changes: orange within two days, primary colour
  otherwise. An exam without a time is stored at the end of its day, so it
  turns green the day after.
- Once an exam has a score (backlog item 6), its date is secondary grey
  (`.secondary`) whatever the date, so the score's colour is the only colour
  on the row. Without a score the rules above apply.
- Assignments are unchanged: overdue ones stay red.
- iOS: add `examDateColor(for:hasScore:now:)` next to `urgencyColor` in
  `Support/DueDateUrgency.swift` (`.secondary` when it has a score, green
  when `date < now`, else `urgencyColor(for: date, isDone: false, now:
  now)`), and use it for the date in `Views/Exams/ExamsView.swift` (line
  with `urgencyColor(for: exam.date, isDone: false)`), passing
  `exam.score != nil`.

### 8. Custom subject colour

Web: `CustomSwatch` in `ui/Swatches.tsx` (`allowsCustom`), used by
`SubjectForm` in `views/subjects/SubjectsView.tsx`.

- New and Edit Subject keep all 11 palette colours and add a 12th circle at
  the end of the Color grid: a colour wheel (rainbow). Tapping it opens the
  system colour picker; the colour chosen there becomes the subject's colour.
- While the subject's colour isn't one of the palette colours, the rainbow
  circle is the selected one: a rainbow ring around a smaller circle of the
  chosen colour, with the white checkmark. Picking a palette colour again
  moves the selection back to that colour.
- An existing subject whose colour isn't in the palette opens with the
  rainbow circle selected.
- Stored like any other colour: `colorHex` as "#RRGGBB", upper case, no
  opacity.
- iOS (`Views/Subjects/SubjectsView.swift`): after the `ForEach` in the
  Color grid, add `ColorPicker("Custom color", selection:,
  supportsOpacity: false).labelsHidden()` (it draws the rainbow circle and
  presents the picker itself), bound to a `Binding<Color>` that reads
  `Color(hex: colorHex)` and writes back a hex string. Add the Color → hex
  conversion to `Support/Color+Hex.swift` (via `UIColor(color).getRed(…)`).
  Show the chosen colour and checkmark over it when `colorHex` isn't in
  `SubjectPalette.colors`, letting taps through (`.allowsHitTesting(false)`).

### 9. Hebrew and English text both start on the left

Web: the `[dir="auto"]` and `.navbar-title` rules in `styles.css`, and
`AutoDirection` in `views/exams/StudyNoteEditor.tsx`.

- Every piece of text the user types starts on the left, whatever its
  language, like Google Docs: titles and subjects in the lists, text fields,
  and every line of a note. Before, Hebrew lines sat on the right.
- The letters and punctuation must still read correctly: each line keeps its
  own reading direction (taken from its first letter), so "מלכים פרק א' + פרק
  ג'" keeps its apostrophes and plus in place; only the alignment changes.
- In notes, bullets, numbers and the quote bar always sit on the left, even on
  a Hebrew line.
- Titles that are centred (navigation bar, alerts) stay centred, but a Hebrew
  title keeps its own reading direction there too, so the apostrophe at the
  end of "סיכום פרק א'" doesn't jump to the wrong side.
- iOS: in `Support/MarkdownStyler.swift`, `paragraphStyle(for:)` sets
  `alignment = .natural` ("Hebrew right, English left"). Change it to
  `.left`, keep `baseWritingDirection = .natural` for body and headings, and
  use `.leftToRight` for `.bullet`, `.numbered` and `.quote` so the "• "
  glyph and number stay on the left. Elsewhere SwiftUI's `Text` and
  `TextField` already follow the layout direction (left in an English UI);
  check on a device that Hebrew titles in the Assignments and Exams rows,
  the subject list and the form fields start on the left, and add
  `.multilineTextAlignment(.leading)` and `.frame(maxWidth: .infinity,
  alignment: .leading)` where one doesn't.

### 10. Subjects moves from the tab bar into Account

Web: `App.tsx`, `views/account/AccountView.tsx`,
`views/subjects/SubjectsView.tsx`, and the subject pickers in
`AssignmentForm.tsx` and `ExamForm.tsx`.

- The tab bar has three tabs: Assignments, Exams, Account. Subjects is no
  longer a tab. iOS: remove the `SubjectsView` tab from
  `Views/RootTabView.swift` and renumber the Account tag (and anything that
  selects it) from 3 to 2.
- Account's row of links is now Edit Account, **Subjects**, Settings, in that
  order, in the same section. Subjects uses the `books.vertical` symbol and
  pushes the Subjects page (`NavigationLink`, in
  `Views/Account/AccountView.swift`).
- The Subjects page (`Views/Subjects/SubjectsView.swift`) is pushed, so it
  loses its own `NavigationStack` and gets the usual Back button. Its Edit
  button moves to the trailing side, before +, since Back holds the leading
  spot. Everything else (large title "Subjects", the empty state, swipe to
  delete, toggles, add/edit sheet) is unchanged.
- In the New/Edit Assignment and Exam forms, the disabled row shown when
  there are no subjects now reads "No subjects yet. Add them in Account,
  under Subjects." (`AssignmentFormView.swift`, `ExamFormView.swift`).
- With item 5, leaving the Account tab also leaves the Subjects page, so
  coming back shows Account.

### 11. Tab switch animation

Web: `selectTab` in `App.tsx`, `.tab-pane.entering` and `.tab-highlight` in
`styles.css`.

- Switching tabs cross-fades the pages: the tab being opened fades in
  (0.22 s, ease-out) over the one being left, which stays still underneath.
- The tab bar's grey selected-tab highlight slides to the tapped tab (0.4 s
  spring) and swells slightly on the way, like iOS 26's tab bar but without
  the Liquid Glass lens. It doesn't swell when the app opens.
- The tab being left goes back to its first page (item 5) only after the
  fade, so it doesn't visibly jump during it. Tapping the tab you're on still
  pops to its first page with the Back animation and no fade.
- iOS: nothing to write. The system `TabView` already cross-fades tab
  content on iOS 18 and later and slides the selection on iOS 26; iOS 17
  switches instantly, which is fine. Don't add a custom tab bar for it. Check
  on a device that item 5's path reset doesn't show during the fade; if it
  does, empty the left tab's path after a short delay (about 0.25 s).

### 12. New app icon: the Toggle, with Dark and Tinted versions

Web: `web/scripts/icon.svg`, `icon-dark.svg`, `icon-tinted.svg`, rendered by
`web/scripts/render-icons.mjs`. The iOS files are ready in
`web/scripts/ios-app-icon/`.

- The icon is now an iPhone switch turned on, with a tick in its white knob:
  green track on a white-to-light-grey background. It replaces the blue
  checklist icon. The iOS app has no app icon yet (no asset catalog), so this
  is its first.
- iOS switches app icons with the Home Screen's appearance (Light, Dark,
  Tinted, iOS 18 and later; iOS 17 always shows Light). Web apps can't: the
  web only picks the dark Home Screen icon if the phone is in dark mode when
  it's added. The native app should get all three, like the Claude app:
  - `AppIcon.png`: Light, opaque, no alpha.
  - `AppIcon-Dark.png`: the same switch in slightly brighter green, knob
    `#F2F2F7`, on a clear background. iOS draws its dark background behind it.
  - `AppIcon-Tinted.png`: greys on a clear background (track and tick
    `#8A8A8A`, knob white). iOS turns them into the chosen tint colour, the
    knob being the brightest part.
- iOS: create `TaskMng/Assets.xcassets/` with a `Contents.json`
  (`{"info":{"author":"xcode","version":1}}`) and
  `AppIcon.appiconset/` holding the three PNGs and this `Contents.json`:
  ```json
  {
    "images" : [
      { "filename" : "AppIcon.png", "idiom" : "universal", "platform" : "ios", "size" : "1024x1024" },
      { "appearances" : [ { "appearance" : "luminosity", "value" : "dark" } ],
        "filename" : "AppIcon-Dark.png", "idiom" : "universal", "platform" : "ios", "size" : "1024x1024" },
      { "appearances" : [ { "appearance" : "luminosity", "value" : "tinted" } ],
        "filename" : "AppIcon-Tinted.png", "idiom" : "universal", "platform" : "ios", "size" : "1024x1024" }
    ],
    "info" : { "author" : "xcode", "version" : 1 }
  }
  ```
  Add `ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon` to the settings in
  `project.yml`. In the README's manual setup, add a step to drag
  `Assets.xcassets` into the project (or, if Xcode made its own, drop the
  three PNGs into its AppIcon set and set Appearances to "Any, Dark,
  Tinted"). On a device, check all three in Home Screen ▸ Edit ▸ Customize.

### 13. Cat avatar preset

Web: `avatarPresets` in `support/account.ts`, image
`web/public/avatars/avatar-cat.png`.

- A 17th avatar preset, "Cat": the Aurora image (rainbow blur with the yellow
  and green circles) turned into a cat. The yellow circle is the head: two
  pointed ears on top and three whiskers out of each side, all in the same
  yellow. The green circle is the body: a thick tail in the same green rises
  from its right side and curls over at the top. The head has a face: two
  white eyes, rounded with the top edge slanting down toward the middle,
  each with an upright oval pupil, and below them a mouth of two triangles
  meeting at their points, like a bow tie. Pupils and mouth are Aurora's
  deep purple (#480052). Flat, no shadow, like the circles.
- It comes second in the Presets grid, right after Aurora, labelled "Cat".
- iOS: copy `web/public/avatars/avatar-cat.png` (400 × 400) to
  `TaskMng/Resources/Avatars/`, and add `cat` after `aurora` in
  `AvatarPreset` in `Support/Account.swift`
  (`case aurora, cat, sunset, ocean, mint, confetti, violet`). People who made
  the Xcode project by hand must drag the new PNG into the project.

### 14. Ticking an assignment: Spark Ring, Send to Completed, DONE stamp

Web: `sparkBurst` and the `burst` prop in `ui/CheckBox.tsx`,
`views/assignments/AssignmentRow.tsx`, `support/completion.ts`, the swipe
Done action in `views/assignments/AssignmentsView.tsx`, `stamped` in
`support/feedback.ts`, and `.checkbox-ring`, `.checkbox-dot`, `.done-stamp`,
`.stamp-dust` in `styles.css`.

Ticking an assignment's checkbox in the Assignments list now plays three
beats. To-do steps inside a form keep the plain pop.

1. **Spark Ring (on the checkbox, at once).** A green disc grows out of the
   checkbox into a thin ring 1.9× the box's size and vanishes (0.42 s, fast
   start, slow finish). At 0.17 s, 14 dots fly outward from the ring: 7
   directions evenly spaced starting straight up, with a 3.4 pt dot travelling
   about 17 pt and a 2.4 pt dot 0.32 rad further round travelling about 12 pt,
   both shrinking to 20% as they go (0.48 s). The colours are the first nine
   subject palette colours, the big dot in direction k using colour k and the
   small one colour k+4. The filled tick pops in from scale 0 to 1.25 to 1
   (0.38 s, starting at 0.15 s). The tick sound and haptic play as before.
   The row shows itself as done straight away: filled tick, struck-through
   grey title, grey date.
2. **Send to Completed (after 0.65 s).** The row's content slides right by
   55% of its width while tilting 3° and fading out (0.3 s, ease-in), then the
   row's height closes to 0 (0.22 s). Only then is `isDone` saved, so the
   assignment drops into the Completed section, where its row opens from 0 to
   full height while fading in (0.28 s).
3. **DONE stamp (once the row has landed).** A stamp reading "DONE" drops onto
   the row from 2.8× its size (0.35 s, ease-in, landing at about 0.23 s with a
   slight undershoot to 0.9). On landing, a light haptic thumps, the row
   shudders sideways (−4, +3, −2, +1 pt over 0.28 s), and 14 specks of
   tertiary-grey dust (2–4.5 pt) puff 10–26 pt out from the stamp's edges and
   fade.

The stamp stays: every assignment in Completed shows it, including ones
completed before this change. Its look: "DONE" in 15 pt heavy rounded type
with wide letter spacing (0.16 em), green (`.green`) text, a green 2.5 pt
border with a second thin line just inside it (a double border), corner
radius 7, a background of the cell colour at 72% so the struck-through title
shows faintly through it, rotated −12°, centred vertically and horizontally at
62% of the row's width. It ignores taps.

Edge cases:
- Tapping the checkbox again within the 0.65 s takes the tick back: the row
  stays where it is and nothing is saved.
- Once the slide has started, taps on the checkbox are ignored until the row
  has moved.
- Unticking an assignment in Completed lifts the stamp off (it grows to 1.25×
  and fades, 0.18 s), then saves `isDone = false`. The checkbox and title
  show "not done" straight away.
- Swiping a row to Done skips the slide (the swipe already moves it), but the
  row still gets the stamp slam when it lands in Completed. Swipe Undo just
  moves it back.
- With Reduce Motion on, there's no burst, slide or slam: the tick saves
  straight away and the row appears in Completed with its stamp.
- Completed may be off screen in a long list; the stamp still lands there.

iOS: in `Views/Assignments/AssignmentRow.swift`, keep a `@State var leaving`
that shows the row as done, and save `assignment.isDone = true` 0.65 s later
(a cancellable `Task.sleep`) inside `withAnimation`, so the `List` moves the
row; a `.transition(.move(edge: .trailing).combined(with: .opacity))` on the
row gives the slide. The burst goes in `Views/Components/CheckBox.swift` behind
a new `burst: Bool` parameter (a `Circle().strokeBorder` scaled with
`.scaleEffect` and a `ForEach` of dots offset with `.offset`, driven by
`.phaseAnimator` or `keyframeAnimator`, both iOS 17). The stamp is an
`.overlay` on done rows; mark an arriving row in a small shared set of IDs
(written before the save, read in the arriving row's `.onAppear`) and animate
its scale from 2.8 with `keyframeAnimator`; on landing, call a new
`Feedback.stamped()` in `Support/Feedback.swift` (a `.rigid` impact) and run
the shudder as an offset keyframe. Skip the motion when
`@Environment(\.accessibilityReduceMotion)` is on. The swipe Done action in
`Views/Assignments/AssignmentsView.swift` adds the ID to that set before
toggling.

## Working on the web app

- Run commands in `web/`: `npm ci`, `npm run dev`, `npm run typecheck`, and
  `npm run build` (type check plus Vite build). There's no test runner; check
  changes in a browser with Playwright, which is pre-installed in the cloud
  container.
- `ui/` holds hand-built stand-ins for SwiftUI controls (`Sheet`, `List` and
  `Section`, `SwipeRow`, `Menu`, `Alert`, `Prompt`, …), named after their
  SwiftUI counterparts. Reuse them before adding new ones.
- Colours, sizes and fonts are the tokens at the top of `styles.css`, the
  Apple system colours for light and dark. Don't add one-off colours.
- Text fields' placeholders contain a zero-width space so Safari doesn't
  offer AutoFill. In Playwright, find them with a regex such as
  `getByPlaceholder(/itle \(optional/)` rather than the exact text.
- To try the scanner without a phone, give Chromium a fake camera:
  `--use-fake-ui-for-media-stream --use-fake-device-for-media-stream
  --use-file-for-fake-video-capture=scene.y4m`, where `scene.y4m` is a video
  (YUV 4:2:0) of a page on a desk. Make the page with a real camera
  projection (a tilted A4 rectangle through a pinhole camera), not by placing
  corners by hand, or the straightened page's proportions can't be checked.
- Comments use `///` above declarations and explain why, in plain sentences.

### 15. Homework and assignments

Web: `AssignmentKind`, `isHomework` and `assignmentDisplayTitle` in `db.ts`,
`AssignmentForm.tsx`, `AssignmentRow.tsx`, `AssignmentsView.tsx`, the
`progress` ring in `ui/CheckBox.tsx`, `homeworkDueLabel` and `countdown` in
`support/due.ts`, `daysFromToday` in `support/dates.ts`.

**Model.** `Assignment` gains `kind` ("homework" or "assignment") and
`description` (homework's text). iOS: add `var kind: String?` and `var
description: String?` (optional, so existing stores migrate; nil kind means
an assignment) and a computed `isHomework`.

- Homework has no title of its own. Everywhere it's shown it's called the
  subject's name plus " homework" ("English homework"), or "Homework" with no
  subject. Its `title` is saved as "".
- Homework has no notes, attachments or to-do steps. Switching an existing
  assignment to homework only hides them (they're saved untouched), so
  switching back brings them back.

**Form** (`AssignmentFormView.swift`):
- A Type row: label "Type" and on its right a small segmented `Picker`
  (`.pickerStyle(.segmented)`, about 200 pt wide) with "Homework" and
  "Assignment", text only, no icons.
- Homework: no Details section. The Type row is alone in a header-less
  section at the top, then Subject, then a "Description" section with a
  multi-line `TextField(axis: .vertical)` (`lineLimit(4...)`, placeholder
  "What to do, like pages and questions"), then Due and Reminders. No Content
  and no To-do list sections. Subject's footer reads "Shown in your list as
  “English homework”." with the chosen subject, or "Homework is named after
  its subject, like “Math homework”." with none.
- Assignment: as before, with the Type row as the second row of Details,
  under the name.
- The title reads "New Homework" / "New Assignment" / "Edit Homework" /
  "Edit Assignment" with the type.
- Save is enabled for an assignment with a title, and for homework with a
  subject or a description.
- A new form starts as Homework, or as the type the list is filtered to.
  The type is part of the 5-second draft (item 2) but doesn't on its own make
  the form count as not empty; the description does.

**List** (`AssignmentsView.swift`, `AssignmentRow.swift`):
- Under the search field, a full-width segmented filter: "All",
  "Homework", "Assignments". It narrows every section (Overdue, This Week,
  Later, Completed); empty sections disappear. A filter with nothing in it
  shows centred secondary text "No homework. Tap + to add some." /
  "No assignments. Tap + to add one." Search also matches the "English
  homework" name and the description.
- Homework row: the plain circle checkbox; a title line with an 8 pt dot in
  the subject's colour then "English homework" (17 pt regular, one line);
  under it the description's first non-empty line in 13 pt secondary, one
  line, truncated. On the right the due date in words: "Today", "Tomorrow",
  the short weekday ("Thu") up to 6 days ahead, otherwise "Dec 9" (also when
  late or done), coloured with `urgencyColor`; the time under it if set.
- Assignment row: the checkbox becomes a ring: a 2.6 pt circle in the
  subject colour at 25% opacity, with the share of done steps drawn over it
  in the full colour from 12 o'clock, clockwise, round caps
  (`Circle().trim(from: 0, to: share).stroke(...).rotationEffect(.degrees(-90))`).
  Title 17 pt semibold, wrapping. Second line (12 pt secondary): subject
  capsule, then "Wed, Dec 2" (plus ", 4:30 PM" with a time), then the note,
  photo and PDF counts. Third line (13 pt secondary, one line): "**2 of 5** ·
  Next: Find six primary sources" (the count in primary colour, medium
  weight), "All 5 steps done" when every step is ticked, "No steps yet" with
  none; hidden once done. On the right, a 50 pt wide centred countdown: the
  number of calendar days to the due date in 24 pt bold monospaced digits
  over 11 pt "days" / "day", or "Today" alone at 15 pt semibold, or "3 days
  late"; coloured with `urgencyColor` (the unit secondary when that's the
  primary colour). Done: the month-day date in secondary instead.
- Ticking, the slide to Completed and the DONE stamp (item 14) apply to both
  kinds.

### 16. Completed folds away, and opens for a ticked row

Web: `Section`'s `isExpanded` / `onToggle` / `collapsedDetail` in
`ui/List.tsx`, `setCompletedOpener`, `openCompletedFor`,
`cancelOpenCompleted` and `sendToCompleted` in
`support/completion.ts`, the Completed section in
`views/assignments/AssignmentsView.tsx`, `takeArrival` in
`views/assignments/AssignmentRow.tsx`, `.section-toggle` in `styles.css`.

- The Completed section in the Assignments list can be folded. Its header
  ("Completed", 15 pt semibold secondary, as before) becomes a button across
  the full width: the title on the left; on the right, while folded, the
  number of completed items in regular weight, then a 16 pt accent-coloured
  `chevron.right` that turns to point down (90°, 0.3 s spring) while open.
  Tapping the header folds or unfolds it; the rows grow out from under the
  header or fold back into it (height and opacity, 0.3 s).
- It starts folded, and remembers the choice:
  `@AppStorage("showCompletedAssignments")`, default `false`. Like the other
  settings, it's in backups.
- While searching, Completed is always open and its header is the plain,
  untappable one, so no match is hidden.
- **Ticking while Completed is folded:** Completed opens the moment the
  checkbox is tapped (0.3 s), before anything else moves; the burst, the wait
  and the slide play as in item 14 meanwhile; then `isDone` is saved and the
  row lands with its DONE stamp; 0.9 s after the stamp lands, Completed folds
  away again. Taking the tick back within the 0.65 s folds Completed again
  (after the same 0.9 s). Several rows ticked close together share one opening: it folds
  0.9 s after the last one lands. If the row never shows up in Completed (a
  filter hides it), Completed folds after 4 s anyway. Swiping Done does the
  same, without the slide.
- If Completed is open by choice, ticking leaves it open. Tapping the header
  while it's open for a landing folds it at once and ends the peek.
- With Reduce Motion on, Completed doesn't open: the row goes straight into
  the folded section and its count goes up.
- iOS (`Views/Assignments/AssignmentsView.swift`): a custom header `Button`
  (`Section`'s `header:`) with the title, count and a rotating chevron, and
  the rows inside `if showCompleted || peeking || !searchText.isEmpty`,
  toggled inside `withAnimation`. (`Section(isExpanded:)` exists on iOS 17
  but only draws its chevron in the sidebar list style.) Keep `@State var
  peeking` and a hold count in the view; `AssignmentRow`'s checkbox asks it
  to open on the tap (`withAnimation { peeking = true }`) before starting the
  burst and the delayed save (item 14), and lets it go if the tick is taken
  back, and the arriving row reports when its stamp has landed,
  through the same shared object that marks arriving IDs.

### 17. Enter Score button, and a party for 100

Web: `ScorePrompt` and `ScoreSection` in `views/ScoreSection.tsx` (shared
with assignments since item 18), used by `views/exams/ExamForm.tsx`, `support/celebration.ts`, `perfectScore` in
`support/feedback.ts`, `.score-mark.pop`, `.score-field` and
`canvas.celebration` in `styles.css`.

This replaces the form part of item 6 (the score's model, colours and Exams
row are unchanged).

- New and Edit Exam forms no longer have a score text field. With no score,
  the Score section has one accent row: `square.and.pencil` and "Enter
  Score", footer "Out of 100. Shown on the exam in the Exams list."
- With a score, the row reads "Score" on the left and on the right the score
  in its colour (`scoreColor(for:)`, 17 pt bold, monospaced digits, green
  box for 100, as on the Exams row), then secondary "/ 100" and a chevron.
  Footer: "Tap to change or remove the score."
- Tapping either row opens an `.alert` with a `TextField` (placeholder
  "e.g. 88", `.keyboardType(.numberPad)`, "/ 100" after it), Cancel and Save.
  Title "Enter Score" with message "Out of 100.", or, with a score, "Change
  Score" with "Clear it to remove the score." and the field filled in. Same
  digit filter as item 6. A new score's Save is disabled while the field is
  empty; changing one, saving it empty removes the score.
- The score is stored only when the form is saved, as before, and is still
  part of the New Exam draft (item 2).
- After each Save in the alert the number pops in: scale 0.2 → 1.35 → 1
  (0.5 s spring).
- **Saving 100 sets off a celebration** over the whole screen (an overlay
  above the sheet, `.allowsHitTesting(false)`, so taps go through and it keeps
  playing if the sheet closes):
  - The `complete` sound and a building haptic (`Feedback.perfectScore()` in
    `Support/Feedback.swift`: a `.success` notification). Behind the Sounds &
    Haptics setting like the others.
  - 0.1 s: two confetti cannons, 110 pieces each, from the bottom left and
    bottom right corners (94% down), shooting up and inward at 58–82° from
    horizontal, 820–1350 pt/s scaled by screen height / 760. Pieces are
    7–11 × 4–7 pt rectangles, 3–4 × 12–16 pt strips (about 30%) and
    circles (about 18%), in the first nine subject palette colours. They slow
    quickly in the air (velocity × 0.28 per second while rising, gravity 1500
    pt/s²), then fall at their own 80–150 pt/s, swaying ±38 pt/s, spinning
    and flipping (scale Y by cos of a phase turning 6–14 rad/s).
  - 0.4 s: a shower of 150 more from 10–260 pt above the top edge.
  - 0.5 s: a **Cessna 172** flies across the top, left to right, in 5.2 s,
    about 130 pt long on a 390 pt screen, its top at 15.5% of the height
    (at least 110 pt), rising 14 pt and bobbing ±5 pt with a slight pitch.
    Side view, nose right: white with a blue band and red pinstripe sweeping
    up to the tail, high wing on the cabin roof with a strut, dark windshield
    and two side windows, fin with a blue band, fixed tricycle gear with
    wheel pants, red spinner and a spinning propeller (a grey blur disc and a
    blade whose length follows cos(t × 55)).
  - It tows a white banner 150 × 40 (in the plane's units, plane = 100 long)
    on two lines from the tail to a grey pole at the banner's front, 30 units
    behind the tail. Red bands top and bottom and " Yay!! " in 25 pt heavy
    rounded `#FF2D55`. It waves: vertical slices offset by sin(d × 0.075 −
    t × 9) × (0.4 + 5.5 × d / 150), d being the distance from the pole, with
    light shading on the slopes.
  - Half the confetti is drawn in front of the plane, half behind.
  - It ends when the plane is gone and the last piece has fallen off screen.
- Saving 100 again plays it again. Other scores just pop.
- With Reduce Motion on, there is no confetti, plane or pop; the sound and
  haptic still play.
- iOS: a `Canvas` inside `TimelineView(.animation)` in a new
  `Views/Components/PerfectScoreCelebration.swift`, shown from an overlay on
  the root view through a small shared `@Observable` (call `start()` from
  `ExamFormView.swift`), and the Score section in `ExamFormView.swift`.

### 18. Assignments get a score too

Web: `Assignment.score` in `db.ts`, `ScoreSection` in
`views/ScoreSection.tsx` (now shared by both forms), `AssignmentForm.tsx`,
`AssignmentRow.tsx`, `.done-stamp.beside-score` in `styles.css`.

Port items 6 and 17 first: this reuses their score, colours, prompt, pop
and celebration unchanged.

- An assignment has an optional score out of 100, a whole number from 0 to
  100, like an exam. iOS: add `var score: Int?` to the `Assignment` model
  (optional, so existing stores migrate).
- Only assignments have one, not homework. The New/Edit form shows a Score
  section for the Assignment type only, between Subject and Content. It is
  the same section as on the exam form (item 17): "Enter Score" button,
  then the score row once there is one, the same alert, the pop, and the
  celebration for 100. Its empty footer reads "Out of 100. Shown on the
  assignment in the Assignments list." (with a score: "Tap to change or
  remove the score.", as on exams).
- Switching an assignment to Homework hides the section but keeps the score,
  like notes and steps; switching back shows it again. Homework rows never
  show a score.
- On Save an empty score stores `nil`. The score is part of the New
  Assignment 5-second draft (item 2), and a score alone makes the form count
  as not empty.
- iOS: move item 17's Score section out of `ExamFormView.swift` into a new
  `Views/Components/ScoreSection.swift` taking a `Binding<String>` for the
  digits and the empty footer text, and use it in both
  `ExamFormView.swift` and `AssignmentFormView.swift`.
- Assignment row (`AssignmentRow.swift`, not homework): with a score, the
  score mark sits just left of the right-hand column, vertically centred,
  exactly like the Exams row (16 pt bold, monospaced digits, 40 × 26 pt slot,
  `scoreColor(for:)`, light green box for 100, accessibility label "Score: 92
  out of 100"). It shows whether or not the assignment is done: before the
  countdown while open, before the grey date once done. Without a score
  nothing is shown. The countdown and date keep their colours.
- The DONE stamp (item 14) on a scored row moves left so it doesn't cover
  the score: centred at 47% of the row's width instead of 62%.
- Backups include the score automatically, as part of the assignment.

### 19. Scored assignments show in the Exams list

Web: `ExamsView`, `ScoredAssignmentRow` and `ScoreBoardRow` in
`views/exams/ExamsView.tsx`.

Port item 18 first.

- The Exams list also shows every assignment that has a score (item 18),
  mixed in with the exams in one list sorted by date (an assignment's due
  date). Homework never shows, and an assignment without a score doesn't
  either. Clearing its score, or switching it to Homework, takes it out of
  the list; whether it's done doesn't matter.
- Its row is laid out exactly like an exam's row: the subject's colour bar,
  the assignment's title (17 pt semibold), the note, photo and PDF counts,
  the score in its colour (green box for 100) and the date in secondary
  grey, with the time under it if set. The caption under the title reads
  "Assignment · History" (subject name after a middle dot), or just
  "Assignment" with no subject, so it can't be taken for an exam.
- Tapping it opens Edit Assignment (the same sheet as in the Assignments
  list), not the exam form. Swipe to Delete deletes the assignment, as in
  the Assignments list.
- The "No Exams" empty state shows only when there are no exams and no
  scored assignments.
- iOS (`Views/Exams/ExamsView.swift`): add a second `@Query` of assignments
  and filter it to `score != nil && !isHomework` (filter in Swift; a
  `#Predicate` on the optional `kind` is fiddly). Merge both into one array
  of an enum (`case exam(Exam)`, `case assignment(Assignment)`) sorted by
  date, and draw each with a shared row view taking title, caption, subject,
  counts, score, date and `hasTime`. Present `AssignmentFormView` in its own
  `.sheet(item:)` for assignment rows.

### 20. Confetti for 95 to 99 too

Web: `celebrateScore` and `celebratedScore` in `support/celebration.ts`,
`ScoreSection` in `views/ScoreSection.tsx`.

Port item 17 first (and item 18, since both forms share the section).

- Saving a score of 95, 96, 97, 98 or 99 in the Score alert (exam or
  assignment) now plays the celebration too, without the plane: the sound
  and haptic (`Feedback.perfectScore()`), the two confetti cannons at 0.1 s
  and the shower from the top at 0.4 s, exactly as for 100. No Cessna, no
  banner. It ends once the last piece has fallen off screen (about 4 s).
- 100 is unchanged: confetti and the plane towing "Yay!!". Below 95 there's
  only the pop.
- Saving another 95+ while one is playing fires more confetti; a 100 adds
  the plane, and a 95–99 never removes a plane already flying.
- With Reduce Motion on, 95–99 plays the sound and haptic only, like 100.
- iOS (`Views/Components/PerfectScoreCelebration.swift`): give `start()` a
  `withPlane: Bool` (true only for 100) and call it for any score of 95 or
  more from `ScoreSection.swift`. Keep the `TimelineView` running until the
  confetti has been fired (the cannons are 0.1 s and the shower 0.4 s in),
  not only while the plane or pieces are on screen, or a plane-less
  celebration ends before it starts.
