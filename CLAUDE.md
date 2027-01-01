# Reading companion: project brief

## Who it's for and why

Michel is a native French speaker who wants to read more paper books in English, read them out loud, and sound clearer and more eloquent. He finds reading boring when he can't see progress. The app sits beside him while he reads a physical book. He is the only user for now.

He wants to direct, not do technical work. Keep his involvement to one-line approvals. He gets overwhelmed quickly, so the app must stay simple: one obvious action per screen, no settings sprawl.

## The core loop (must work on his iPhone)

1. He taps a small record button and reads his paper book out loud.
2. The app listens through the microphone and grades his speech. Listening and grading is the whole point. A timer alone is a failure.
3. When he stops, he sees a grade and the words he stumbled on.
4. He practises those words until they score well.
5. He sees improvement week to week and month to month.

## What is already built (index.html, single file, no build step)

- Azure Speech pronunciation assessment through the browser Speech SDK (unscripted, continuous, en-US, prosody on). Scores: pronunciation, accuracy, fluency, rhythm (prosody), pace in words a minute.
- Live transcript while reading. Words under 60 accuracy get a highlighter mark, 60 to 79 an underline.
- A ring around the record button that moves with his voice (Web Audio analyser on the same microphone stream).
- Grade sheet with an animated gauge. The first graded read is his benchmark.
- Words tab: stumbled words, weakest first. Tap one to hear it (browser speech synthesis) and say it for a scripted score.
- Practice sheet per word: IPA and a short meaning from the free dictionaryapi.dev (no key), a "say it like" respelling generated in code from the IPA, a rule-based tip for French speakers, up to three example sentences he can read aloud for a score with weak words marked, and sound-by-sound scores from Azure (IPA phonemes, with what was actually heard). Confirmed working on his iPhone with a real key on 2026-12-27 for the core read, grade and word practice; the dictionary lookup, sentences and sound-by-sound view were added after that and are untested on device.
- Words keep their history: the list shows "was N" when a word has improved, and counts words that went from weak to solid.
- Progress tab has Copy my history and Restore, because iOS gives the Home Screen app and Safari separate storage.
- Progress tab: benchmark versus latest score, bar chart of recent reads, minutes this week, streak, session table.
- Read tab, under the button: streak flame, pages and minutes today, pages for each day of this week, and a shelf of his books (tap to switch, add a book). Several books live in `S.books`; the current one is mirrored in `S.book`, `S.page`, `S.total`, `S.deadline`.
- Pace is a headline tile on the grade sheet and has its own chart on Progress. It counts from first word to last word, pauses included.
- Progress tab ends with a month calendar instead of a session table: read days are circled, tap one for that day's numbers. He dislikes dense rows of dates.
- Words tab opens with today's five: his five weakest words (under 80), fixed for the day in `S.daily`, ticked off when he says each one for a score. Finishing them adds the day to `S.pdays`, which drives a practice streak. Below, all words sit in three folding groups: Needs work (under 60), Getting there (60 to 79), Solid (80 and up).
- Snap the page (optional, before a read): a photo goes to a small Netlify function (`server/netlify/functions/page.mjs`, site `reading-companion-reader`, endpoint `/api/page`) that calls Claude and returns the page text, page numbers, the book if it is sure, a summary and takeaways. The app lines up what he said with that text to list skipped or changed words, shows the summary on the grade sheet and on the calendar day, and suggests the page number. The Anthropic key is the `ANTHROPIC_API_KEY` environment variable on that Netlify site, set by him in Netlify's settings. Deploy the function with `npx netlify-cli deploy --prod` from `server/`. Built and tested against a simulated service only; untested with a real photo, a real key or real Azure scripted mode.
- After his first real multi-page read (2026-12-28, pages 28 to 39 snapped, half a page read) the marker ran ahead and the app said he was on page 39. Fixes: page reads now use unscripted Azure (same as a free read) and the app does all matching itself; the marker looks only a few words past his place; the page he stopped on comes from the last word reached (`pageResult`, per-photo `page.parts`); the unread pages stay loaded and the next read resumes there (`page.resume`); saving a page jump bigger than the words read allow asks for a second tap; a one-time repair at load undoes impossible page counts from photo reads. The Read tab's today card also shows pace against his usual. Simulated tests only.
- Snapped pages are saved on the phone per book in `S.shots` (text only, never the photo), so closing the app keeps them. Every page is kept (his decision, 2026-12-28): `parts` is every photo in order and `done` counts the ones read to the end, so the book builds up as he snaps. Go back a page steps `done` back for a re-read; Skip ahead a page steps it forward (added 2026-12-29 after he tapped Go back by mistake and had no way forward); Clear (with a confirm) removes the book's pages. Page text is left out of Copy my history. It lives in localStorage, which will fill after a handful of whole books; move it to IndexedDB before then.
- Photos are queued (`enqueue`, `pump`, `readPhoto`) and read one at a time in the background, so he can keep snapping; Choose photos (`#snapMany`) takes several from the photo library at once. Unread pages are sorted by page number. The Netlify function allows 12 calls a minute, so a 429 waits 20 seconds and retries. He asked for this on 2026-12-28 because waiting after each photo was a hurdle.
- Updates: GitHub Pages lets the phone cache the page for ten minutes, so a fresh push can look missing (this confused him on 2026-12-28). `freshen()` asks the server for the page's Last-Modified on opening and on return to the app, and loads the new version if it is newer, never during a read, a photo queue or an open sheet.
- First real read-along on his iPhone (2026-12-28, seven two-page photos, pages 28 to 41): the marker followed his voice, the grade was 89, and the page was right. On reopening he thought everything was lost because the page text was hidden, so `showPage()` now shows the unread pages on the Read tab between reads, right under the button.
- Pace is timed on the phone's clock (first word to last word). Azure's raw offsets restart when a long read reconnects, which showed 1042 words a minute after his 37 minute read on 2026-12-28; stored paces over 400 are recomputed at load.
- Grade sheet ends with What to work on: up to three rule-based tips (punctuation run through, hard words, restarts, skipped words, pace). Restarts are three or more repeated words that match text he had just read (`rd.rep`, dotted underline on the page). He asked for both on 2026-12-28. Simulated tests only.
- Practice (2026-12-28): on his iPhone scripted Azure showed the ring moving but never returned a score ("I heard you, but couldn't match it"). `hear()` now listens unscripted, exactly like a full read, and finds the target words in what it heard (same `lcs` as the read-along), so sound-by-sound scores are gone for now. A wrong word shows what was heard. Tapping the ring stops the recording. Confetti at 80 or more, a shake of the sheet (`nope()`) under 60 or when not heard. Not yet confirmed on device.
- Day sheet shows one "What you read" for the day: identical summaries count once, several are folded into one by the same Netlify function (`{ summaries: [...] }` in the request body) and cached in `S.digest`. The real call was tested on 2026-12-28.
- Numbers in figures (2026-12-29): on his page 44 ("160 seconds, 30 seconds, 60, 15, 28") he did not trust the marks. Figures used to be ignored, so the spoken number words matched nothing and nearby words got struck out. Now `numWords` turns a figure into its spoken words (`TOKENS`, `wordIds`, `saidIds`; one span can stand for several words, `rd.num`), `countWords` counts the same way, and a number is never struck out. Under the page a folded "What the marks mean" key explains each mark (he asked). Simulated tests only.
- Tap a word on the page after a read (his request, 2026-12-29: feedback on the text itself, not another report): `wordTip` shows in `#wtip` under the page why it is marked. A low word gives its score, Hear it and Practise it; a crossed-out word says what was heard in its place (`el.fb`, set in `markPage`); a red comma or full stop gives the pause length. The marks of the last read are saved with the book's pages (`page.rev`, written by `saveReview` in `finish`, redrawn by `showReview`) and stay until the next read, Go back, Skip ahead or Clear (he asked to keep them, 2026-12-29). Redrawing was tested with made-up marks; saving after a real read is untested.
- Going back (his request, 2026-12-30: he re-reads words and sentences and wants the app to go back with him and count it). While he reads, `backSpot` moves the yellow marker back when his last words match text already read. In `markPage` every go-back is counted (`rd.rep`, lengths in `rd.repn`): one or two repeated words right behind his place, or three or more words up to a few sentences back; a whole phrase that sits in text already read is a go-back and never moves him forward. Those words get the dotted line and a count in the tap tip (`fb.again` is a number), a struck-out word he says on the second pass is put right, and the grade sheet says how many times he went back. Simulated tests only. On 2026-12-31 he said the marker did not match him when he went back: it jumped forward to his old place after every pause and lost him past 40 words back. Now the marker stays on the re-read (`rd.back`), reaches about 150 words back, a dropped word no longer breaks the match (`backFit`), and one go-back spread over several pauses counts once. Simulated tests only. Known limit: two short repeated words (such as "the same") can make the marker hop ahead for a moment before it steps back.
- Find his place from his voice (his request, 2026-12-31: "know exactly where I am by reading"). In `begin`, when a finished phrase does not fit where the marker waits, `relocate` looks up his last 8 to 14 words in every saved page of the book (`idsOf`). Further on in the loaded pages the marker jumps there; on an earlier page, or when every page was marked read, the read restarts from that page (`page.done` is set to it) as long as fewer than 10 words were matched so far. A toast says "Found you on page N." Off-book talk moves nothing. It only works for pages he has snapped. Simulated tests only.
- Real read on his iPhone, 2026-12-31: the marker kept up and went back with him, and the marks showed under the page. He likes the pause marks.
- Your three habits (his request, 2026-12-31: a visual report, not text, of what matters most to him). Progress tab, under the tiles: three cards (`habit` in `renderProgress`), each with the latest number, a chip against his first measured read, bars for the last ten measured reads and a dashed line at the first. Going back is `r.rep` per 100 words, Pauses skipped is from `r.pz`, Hard words is `r.lowN` (distinct words under 60, saved from this date on) per 100 words. Lower is better in all three. Older reads lack some of these numbers, so the bars start from when each was first saved. Checked with made-up reads at phone size.
- Overall grade (`grade(r)`, his request 2026-12-28): one number from accuracy (page words said, needs a snap) 30, pronunciation (Azure sound accuracy) 30, phrasing (fluency, rhythm, pauses kept) 25, pace 15 (full marks at 150 to 180 words a minute). Unmeasured parts are left out and the rest rescaled. It is computed on the fly for old reads too, and is the headline on the grade sheet, Progress and the day sheet.
- Read along (after a snap): the page text is laid out in `#live` (`layPage`), a yellow marker follows his voice from interim results (`followPage`), and each finished phrase is lined up with the page (`markPage`): low words get a red wavy underline, skipped words are struck through, and a comma or full stop he ran through (under 120 ms or 250 ms of silence, from Azure word timings) is marked red. The grade sheet counts pauses kept. The marked page stays on the Read tab after saving. Simulated tests only; thresholds are guesses until a real read.
- `hear()` uses continuous recognition (the path proven on his iPhone) and stops at the first result, after he reported on 2026-12-28 that Say it now did not hear him. If it fails, the message says whether the microphone was silent or the words did not match. Not yet confirmed fixed on device.
- Word and sentence practice go through `hear()`: it opens the microphone, shows a small voice ring while listening, and fires confetti at 80 or more. Sentences use recognizer mode "sentence" (1.5 seconds of silence allowed, word-level scores, skipped words flagged); single words keep 0.5 seconds and sound-by-sound scores.
- Book and goal: Atomic Habits, on page 15, last page 264, finish by 2027-01-27, shown as pages a day.
- Azure key and region are pasted once in the app and stored in localStorage only. All history is in localStorage.

## Status

Tested only against a simulated speech service in headless Chromium. Never run with a real microphone or a real Azure key. Expect to fix things after his first real read on iPhone Safari.

Likely trouble spots to check first:
- `AudioConfig.fromStreamInput(mediaStream)` on iOS Safari. There is a fallback to the default microphone input.
- `enableProsodyAssessment` is set as either a method or a property, whichever the SDK version exposes.
- AudioContext and getUserMedia inside the tap gesture on iOS, including when launched from the Home Screen.
- The SDK is loaded from jsDelivr, pinned to 1.40.0.

## Rules

- Never put the Azure key in the repository, in code, or in logs. The repository is public. He has Key 1 saved locally and pastes it into the app himself. Region is eastus, free F0 tier.
- Hosting: the app is static on GitHub Pages from main, root folder. The page reader function is on Netlify (his choice, 2026-12-27). Fly.io only if the app later needs accounts and a shared database.
- Design: he likes the current look. Keep the tokens at the top of the stylesheet, the small record button, the highlighter marks, and both light and dark themes. Make it feel alive, never generic. Minimise em dashes in copy.
- Do not add features without asking. Do not make him configure anything.
- Be honest in the UI about limits: scores are judged against American English, the closest model Azure has to Canadian speech.

## Wanted next, in this order, only after the core loop works on his phone

1. Word help: meaning, "say it like" respelling, French translation and a pronunciation tip for French speakers, for each stumbled word. This needs an AI model call, so it needs a small server or serverless function to hold that key. Ask before adding one.
2. Snap a photo of the page to read the page number and count pages read.
3. Opening a word closes any other open word. Lists stay compact.
4. Book suggestions based on what he wants to become better at.
5. A year-end recap in the style of a music app's yearly wrap: books, genres, minutes, words learned, score improvement.
6. Sync or export, so history is not tied to one phone.

A first version of items 1 to 3 exists as a Claude artifact he uses inside the Claude app. It cannot use the iPhone microphone, which is why this standalone app exists.
