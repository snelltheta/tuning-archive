---
reviewed: false
summary: "Cents measure the size of an interval: 100 cents is one piano half step, 1200 cents is an octave."
---

**Cents** are a unit for the size of a musical interval. One octave is 1200 cents, and one piano half step is exactly 100 cents. That makes cents easy to compare with the keys you already know.

A cent is small. Most people can't hear a difference of one or two cents between two notes played one after the other. When two notes sound together, though, a few cents can change how smooth they feel.

## Why not just use hertz?

Hertz count vibrations per second, but our ears hear pitch by ratio, not by difference. The step from 220 Hz to 440 Hz sounds the same size as the step from 440 Hz to 880 Hz. Both are an octave. Cents follow that ratio, so 1200 cents is always an octave, at any pitch.

The formula is 1200 times the base-2 logarithm of the frequency ratio. You never need to work it out yourself: every page on this site lists cents for you.

## Hear the difference

Slide between a 12-note major third (400 cents) and a pure one (386.3 cents). Then try the neutral third at 350 cents.

<interval-demo data-min="300" data-max="450" data-value="400" data-label="Third" data-marks='[[316,"pure minor"],[350,"neutral"],[386.3,"pure major"],[400,"12 EDO major"]]'>
<p>With scripts on, a slider here plays thirds between 300 and 450 cents.</p>
</interval-demo>

Played together, the 400-cent third beats faster than the 386-cent one. That faster wobble is the 14-cent error you can hear on any piano.

## Small steps in other tunings

Each EDO has a step size in cents. 12 EDO steps are 100 cents, 24 EDO steps 50, and 31 EDO steps about 38.7. Here are single steps from each, played after the root.

<chord-demo data-chords='[{"label":"12 EDO step","cents":[0,100],"arp":true},{"label":"24 EDO step","cents":[0,50],"arp":true},{"label":"31 EDO step","cents":[0,38.7],"arp":true},{"label":"53 EDO step","cents":[0,22.6],"arp":true}]'>
<p>With scripts on, buttons here play single steps of 12, 24, 31 and 53 EDO.</p>
</chord-demo>

## Reading error numbers

On this site, an error like "+13.7" means the tuning's note is 13.7 cents higher than the pure ratio. A minus sign means lower. Errors under about 5 cents are hard to hear in most music. Errors over 15 cents usually sound out of tune when held in a chord.

The harmonic error chart on each tuning page uses these numbers. A short bar means that harmonic is close to pure.
