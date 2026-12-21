# Fact-check log

Every intro was checked claim by claim: names, dates, people, history, and interval or cents values. Each claim that a source supports now carries a numbered citation linking to that source. All intros stay `reviewed: false`.

**How numbers were checked.** The site computes every cents value itself. For tunings that aren't equal divisions, those values were compared with the matching file in the Scala scale archive (Huygens-Fokker Foundation), within 0.6 cents and allowing for a different starting note. The archive was used only to check numbers; nothing was imported from it (see DECISIONS.md).

**Sources that could be reached.** Wikipedia (fetched slowly, one page at a time), Maqam World and the Scala archive. The Xenharmonic Wiki refuses automated requests, so nothing was checked against it. Claims that only it would support are listed as unverified.

## Historical temperaments

| Page | Result | Corrected |
| --- | --- | --- |
| pythagorean | Cents match pyth_12.scl. Comma and construction confirmed. | Says the link to Pythagoras is traditional, as Wikipedia notes. |
| quarter-comma-meantone | Cents match meanquar.scl. Wolf 737.6 cents confirmed. | "Described by Aron in 1523" changed: Aron's 1523 instructions *may* describe it; Zarlino gave the exact description in 1571. |
| sixth-comma-meantone | Cents match meansixth.scl. | Removed an unsourced claim that "many 18th-century organs" used it. |
| third-comma-meantone | Cents match meanthird.scl. Salinas, 1577, De musica libri septem confirmed. | None. |
| two-sevenths-comma-meantone | Cents match mean2sev.scl. Zarlino, 1558, Le istitutioni harmoniche confirmed. Wolf 746.1. | None. |
| fifth-comma-meantone | Cents match meanfifth.scl. 15:8 and 16:15 confirmed by calculation. | Removed an unsourced claim about modern harpsichordists. |
| werckmeister-3 | Cents match werck3.scl. 1691 and the four tempered fifths confirmed. | Added that it is the first "correct temperament", labelled III on his monochord. Removed an unsourced claim about today's players. |
| werckmeister-4 | Cents match werck4.scl. The five narrowed and two widened fifths confirmed. C–E 392.2. | None. |
| kirnberger-2 | Cents match Wikipedia's table exactly. | Was marked unverified; now verified. Notes that the Scala archive puts the schisma on a different fifth. |
| kirnberger-3 | Cents match kirnberger.scl. | **Date was wrong.** "From 1779" replaced: Kirnberger described it in a private letter to Forkel, and it was first printed in 1871. Removed an unsourced claim about harpsichord players. |
| vallotti | Cents match vallotti.scl. | **Construction clarified.** The page shows the usual modern form (1/6 Pythagorean comma); Vallotti's own used 1/6 syntonic comma. Added his dates and Padua. Removed an unsourced popularity claim. |
| young | Cents match young.scl. It is Young's second temperament, confirmed. | "In 1799" made exact: a letter dated 1799, printed in 1800. |
| ramos | Ratios match ramis.scl. 1482, Musica practica and Bologna confirmed. | Was marked unverified; now verified. |

## Just intonation

| Page | Result | Corrected |
| --- | --- | --- |
| ji-5-limit-12 | Ratios match duodene.scl. D–A 680.4 cents confirmed. | None. |
| ji-7-limit-12 | Ratios match smithgw_hahn12.scl. The 31-cent lower minor seventh confirmed. | None. Still marked unverified, because the ratios are one choice among many rather than a named historical scale. |
| ptolemy-intense-diatonic | Ratios confirmed. Ptolemy in Alexandria, 2nd century AD. | Added that it is one of several diatonic tunings Ptolemy gave. "Greek scholar" changed to "scholar" (Wikipedia calls him Greco-Roman). |
| harmonic-series-8-16 | Ratios match harm8.scl. | **Instrument claim fixed.** A bugle doesn't reach harmonics 8–15 in normal use; now says natural horn or natural trumpet in the high register. |
| partch-43 | Ratios match partch_43.scl. Dates and Genesis of a Music confirmed. | **Number was wrong.** "Smallest steps about 22 cents" changed to "steps from about 14 to 39 cents". |

## World tunings

Each maqam's structure (which ajnas it is built from, and on which degree) was checked against its own Maqam World page, which is now cited. The exact just ratios used for maqams are one possible reading; the maqams stay marked unverified for that reason, as players tune by ear.

| Page | Result | Corrected |
| --- | --- | --- |
| maqam-rast | Main maqam of its family, confirmed. Ratios match rast_11-limit.scl. | None. |
| maqam-bayati | Ajnas confirmed. | **Wrong degree.** The upper part starts on the 4th note (Nahawand or Rast), not the 5th. Removed an unsourced "folk song and religious chant" claim. |
| maqam-saba | Ajnas confirmed, including that the octave is not reached (Db in place of D). | Added the Hijaz shape on the 3rd note. |
| maqam-hijaz | Ajnas confirmed. Gap 274.6 cents. | "About 274" changed to "about 275" (it rounds to 275). Removed an unsourced list of other traditions. |
| maqam-sikah | Ajnas confirmed. | **Wrong claim.** "Important in Egyptian and Iraqi music" removed; Maqam World calls Maqam Sikah a rare member of its family. |
| maqam-nahawand | Ajnas confirmed (Hijaz up, Kurd down). | Removed an unsourced "film music" claim. |
| maqam-ajam | Ajnas and B♭ tonic confirmed. | None. |
| maqam-kurd | Ajnas confirmed. | Removed an unsourced claim about Kurdish music and pop. |
| maqam-huzam | Confirmed as the most common maqam of the Sikah family. | Replaced an unsourced "appears with Sikah in Egyptian music" with its ajnas. |
| maqam-jiharkah | Tonic F and the upper Rast shape confirmed. | **Wrong family.** It isn't in the Ajam family; Maqam World says it belongs to no family. |
| maqam-nikriz | Ajnas confirmed. | **Incomplete steps.** The upper part is a whole tone, a semitone *and* a whole tone (Jins Nahawand). |
| maqam-hijazkar | Notes confirmed. | Added Maqam World's analysis (Hijaz on the tonic, Nikriz on the 4th). |
| maqam-suznak | Ajnas confirmed. | None. |
| maqam-nawa-athar | Ajnas confirmed. | None. |
| maqam-athar-kurd | Ajnas confirmed. | Added that it is rare and probably a 20th-century development. |
| dastgah-shur, -segah, -chahargah, -homayun | The seven dastgahs, and Bayat-e Esfahan as part of Homayun, confirmed (Wikipedia: Dastgah). | "Avaz-e Esfahan" renamed "Bayat-e Esfahan", as the source has it. The 24-tone grid stays a simplification and these stay unverified. |
| slendro | Cents match slendro_av.scl: the average of 30 measured gamelans (Surjodiningrat et al., 1993). | "One documented example" now says what it is; page renamed "Slendro (average of 30 gamelans)". Now verified. |
| pelog | The old cents (0, 120, 258, 539, 675, 785, 943) matched no source found. | **Data replaced** with Jaap Kunst's normalised average of 39 Javanese gamelans (0, 120, 270, 540, 670, 785, 950), from pelog_av.scl. Step range in the text updated. Now verified. |
| shruti-22 | Ratios match indian.scl. Natya Shastra's 22 shruti confirmed. | **Wrong example.** 16/15 and 10/9 aren't a pair; it is 256/243 and 16/15. Sa and Pa have only one version each. |
| chinese-pentatonic | Ratios match chin_5.scl. | None. The sanfen sunyi method is from memory: the Wikipedia pages fetched don't describe it. **Unverified.** |

## EDO tunings (5 to 72)

Every number in every EDO intro was compared with a fresh calculation of the step size, the best fifth, the major and minor thirds, and the 5th, 7th, 11th and 13th harmonics. History claims were checked against Wikipedia.

| Page | Corrected |
| --- | --- |
| 17-edo | **Wrong number.** Its wide major third is 424 cents (6 steps), not 412. Replaced a confusing "a sharp lowers nothing". The Safi al-Din Urmawi 17-tone system is now named and cited. |
| 31-edo | **Wrong fact.** "Step 9 sits between C# and Db" was wrong: C# is step 2 and Db step 3. **Wrong date.** The Fokker organ was installed in Teylers Museum in 1951, not built in 1950. Huygens dated to 1691. |
| 37-edo | **Wrong fact.** Its second-best fifth is 21 steps (681 cents); the old sentence ("26 steps' neighbour") was meaningless. |
| 43-edo | **Misleading.** Its fifth is fifth-comma meantone's (within 0.1 cent), not "the kind used in well temperaments". |
| 44-edo | **Wrong comparison.** Its 7th harmonic (+13 cents) is the same as 22 EDO's, not worse. |
| 50-edo | **Overstated.** Woolhouse regarded 50 EDO as the better meantone but proposed 19 EDO as the practical one. |
| 64-edo | 13th harmonic is +3.2 cents, so "within 3" changed to "about 3". The similarity list puts Werckmeister IV first. |
| 33, 37, 41, 46, 49, 53, 56, 57, 62, 67, 71 | **Stale counts.** "Matches all 25 chords" (or 23 of 25) was out of date: there are 34 chords now, and 33 and 37 EDO match 32. Removed from the prose; the computed chord list on each page is always current. |
| 13-edo | Blackwood's Twelve Microtonal Etudes (1980–81) named and cited. |
| 14-edo | Removed an unsourced claim about hand spans. |
| 18, 36-edo | Busoni's Sketch (1907) and his two rows of third tones cited; the unsourced Persian claim on 36 EDO removed. |
| 19-edo | Costeley's chanson Seigneur Dieu ta pitié (1558) and Mandelbaum's thesis cited. |
| 24-edo | Mishaqa (about 1840) added and cited. |
| 53-edo | Holder (1694) added and cited. |
| 72-edo | "Composers in Boston" made specific (Joe Maneri, the Boston Microtonal Society) and cited. |

All other EDO numbers checked out.

**Unverified:**
- **55-edo:** Telemann's division of the whole tone into nine parts. Wikipedia's Telemann article doesn't mention it; the text now says "is said to".
- **43-edo:** Sauveur's 43-part system. Wikipedia's Sauveur article doesn't give the number.
- **41-edo:** the Kite guitar. It is documented on the Xenharmonic Wiki, which can't be reached from here.
- **22, 23, 15-edo:** that re-fretted guitars exist.
- **The "favourite of" and "popular with" lines** throughout. These are general colour, not checkable facts.
