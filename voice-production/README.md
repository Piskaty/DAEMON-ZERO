# DAEMON://ZERO · Voice production

The ten roles use original English Qwen Voice Lab designs. The recording key is the filename without its extension. Its first word identifies the speaker. Each character has three dry auditions under [auditions](auditions), numbered in the same order as the profile IDs and seeds in [cast.json](cast.json). That file also records the prompt, sample, design seed and listening notes. Reuse the selected ID for every pickup.

| Role | Audition | Voice Lab ID | Selected seed |
| --- | --- | --- | --- |
| Maya Lin | [2](auditions/maya/2.wav) | `3cad8172d58d42b5` | 6194 |
| Kieran Vale | [3](auditions/kieran/3.wav) | `b2cd3ac2ba1e4c42` | 11765 |
| ARCHITECT | [3](auditions/architect/3.wav) | `b964961d68d241aa` | 14456 |
| Nadia | [3](auditions/nadia/3.wav) | `3a9a381484464887` | 15905 |
| Elena Park | [3](auditions/elena/3.wav) | `662d4a363a9a4f2d` | 18595 |
| Clara Vale | [1](auditions/clara/1.wav) | `14eb9ce36b514145` | 18742 |
| Marcus Vance | [2](auditions/marcus/2.wav) | `a5b421e89bb14c1c` | 22228 |
| Courier | [3](auditions/courier/3.wav) | `65aa31d5835e4786` | 25726 |
| Civic radio | [1](auditions/civic/1.wav) | `a32659034ec34e64` | 24051 |
| Night DJ | [3](auditions/dj/3.wav) | `0bbc598510c74a83` | 30874 |

## Playback

Maya’s opening question, short sound check reaction and urgent warning were the first three tests. Start in 4B, press J, let her finish and press 1 or 2. Kieran answers in the room and Maya replies on the line. An early reply skips the question. Changing scenes, muting, pausing and hiding the tab cancel any pending speech. R changes broadcasts. The cassette, photograph, door and handset play their lines in context. The phone inbox and COMMS let you replay messages. INTEL lets you play a single thought or the entire internal monologue.

The source of the visible subtitles remains the game. [dialogue.json](dialogue.json) holds spoken English, so punctuation, numbers, acronyms and difficult names may be spelled for the ear. Console syntax, executable commands, interface instructions, variable data and player-entered text stay on screen. The short test-only reads for roles with a single scene never go into the game.

## Files

- [voice-source/en](../voice-source/en) contains independent dry masters, mono 48 kHz 24-bit PCM. The studio normalizes these. Revisions add an `_r2`, `_r3` or later suffix. Keep the earlier takes for comparison.
- [dialogue.json](dialogue.json) assigns a stable cue, spoken script, seed and approval to each take. The `take` field identifies the studio recording. A `variantOf` row has its own seed and the `_b` suffix. The player alternates the pair on successive plays. A second player choice named `kieran_01_b` is a distinct line.
- [pronunciation.json](pronunciation.json) controls the studio’s dictionary. Check a single line by ear before changing a shared pronunciation. Use a phonetic spelling in a single script for a local exception.
- Local `takes.jsonl` is an append-only export log with absolute paths and recognition flags. Keep the log, design records and server private. Each take folder includes the passage transcript and approximate word timings. The portable manifest and source masters can travel with the project.
- [public/audio/dialogue/en](../public/audio/dialogue/en) contains only approved gameplay MP3s, mono at 96 kb/s. The player reads [voices.json](../src/audio/voices.json) and decodes on demand. The phone, doorway, radio and cassette filters run in Web Audio. An optional `endSec` edits only the compressed copy.

## Pickups

Run from the game root using the existing studio and its Python. Read the studio's `GAME_VOICE_HANDOFF.md` before recording. Keep the shared job queue serial. Check the last job in the studio after an interruption. Do not design a new profile for a pickup.

```sh
export LAB=/Users/stabil/Projects/casefiles/voice-lab
PY="$LAB/.venv/bin/python"
curl --noproxy '*' -fsS http://127.0.0.1:8791/api/job
```

For a new line, add a unique ID and seed with the spoken text. For an existing line, increment `revision`, use a fresh seed and remove `approved` and `take` from that entry. Record it using the same cast ID. Substitute the actual cue below.

```sh
"$PY" -B voice-production/produce.py check maya_01_call
"$PY" -B voice-production/produce.py render maya_01_call
```

The check is offline. Render checks each request again, waits for the studio, logs the take and skips approved or existing masters. Listen to the entire dry take. Compare flagged passages in `passages.json` with the intended dialogue and listen for stress, breaths, names and cut endings. After listening, approve specific IDs and pack. The approval step checks the profile, seed and exact master bytes against the local take.

```sh
"$PY" -B voice-production/produce.py approve maya_01_call
"$PY" -B voice-production/produce.py pack
bun run typecheck
bun run test
bun run build
```

The packer uses the encoder already bundled with Voice Lab. A regular game build needs neither Python nor the studio. If retiring a cue, remove its old MP3 after reviewing the change. Verify the new take in the game with rain, monitor sound and music enabled before releasing it.

## English listening pass

The opening [question](../voice-source/en/maya/maya_01_call.wav), [reaction](../voice-source/en/maya/maya_signal_again.wav) and [warning](../voice-source/en/maya/maya_17_follow.wav) established the phone mix. A ring and two text alerts could interrupt an answered call. Picking up now silences the ring, and the reply pair plays without those alerts.

| Cue | Listening decision |
| --- | --- |
| `maya_coda_03` | Read four separates the syllables in Kieran. The transcript renders the name as Kiran. |
| `kieran_debrief_12` | Read two uses the dictionary for “daemon” and a short pause between Zero and fourteen. |
| `kieran_intel_01_3` | Read two keeps “DDoS this tidy” together. |
| `kieran_intel_11_1` | Read four has the clearest stress on “poisoned shard.” The final consonant is soft and the recognizer still reports “poison shard.” |
| `kieran_intel_16_1` | Read two matches the short vowel of SIEVE heard in the first act. |
| `kieran_12_b`, `kieran_intel_18_1` | Cut trailing inhalations after “clock” and “futures” in the game encodes. |

Other recognition flags were checked by ear, including names, platform times, 4B, 11F, initials, the words “queue” and “pane,” and the relay address. The game keeps the original character names and technical spellings in the captions.
