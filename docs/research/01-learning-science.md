# 1 · Learning science: what actually raises exam scores

This document summarizes the research that shaped the study app. Each section follows the same pattern:
**finding → evidence → what the app does about it.** Effect sizes are reported where a meta-analysis exists;
where we relied on a secondary summary rather than the original paper, that is noted.

> **Bottom line.** The two techniques with the strongest evidence are **retrieval practice** (testing yourself)
> and **distributed practice** (spacing). Students' favourite techniques — **rereading, highlighting,
> summarizing** — have the weakest evidence (Dunlosky et al., 2013). The app is therefore built around making
> students *produce* answers on a *schedule*, not around displaying notes.

---

## 1.1 Retrieval practice (the testing effect)

**Finding.** Actively recalling information strengthens memory and understanding far more than re-exposure.
The benefit holds for meaningful learning and inference questions, not only for facts.

**Evidence.**
- Dunlosky, Rawson, Marsh, Nathan & Willingham (2013), *Psychological Science in the Public Interest* — rated
  practice testing one of only two "high utility" techniques of the ten reviewed.
- Roediger & Karpicke (2006), *Psychological Science* — testing beat restudy on delayed tests even though restudy
  *felt* better.
- Karpicke & Blunt (2011), *Science* — retrieval practice beat elaborative concept mapping on inference
  questions, even when the final test *was* a concept map. Most students predicted the opposite.
- Adesope, Trevisan & Sundararajan (2017), *Review of Educational Research* — 272 effect sizes, practice tests
  beat other conditions by g ≈ 0.61 (similar in lab and classroom). *(secondary summary)*
- Yang, Luo, Vadillo, Yu & Shanks (2021), *Psychological Bulletin* — 222 classroom studies, quizzing improved
  achievement by g ≈ 0.50 and beat restudy by g ≈ 0.33. *(secondary summary)*

**Design decisions.**
- Every content view hides answers by default. Students must attempt recall (type, or say it aloud) before
  reveal — the "**attempt → reveal → rate**" loop used in flashcards, the ID Gym, quizzes and the term bank.
- Reading guides end with *check-yourself* questions instead of a summary to re-read.
- "Brain dump" (blank-page free recall) exercises for each week: free recall is one of the most demanding — and
  most transferable — forms of retrieval.

## 1.2 Spacing (distributed practice) and the exam deadline

**Finding.** The same amount of study produces much more durable memory when spread across days. The optimal gap
between sessions grows with how long you need to remember: for a test a week or two away, gaps of roughly one
to a few days work well; cramming produces fast forgetting.

**Evidence.**
- Cepeda, Pashler, Vul, Wixted & Rohrer (2006), *Psychological Bulletin* — review of 839 assessments: spaced >
  massed practice.
- Cepeda, Vul, Rohrer, Wixted & Pashler (2008), *Psychological Science* — >1,350 learners: optimal gap is a
  fraction of the retention interval (≈20–40% for a one-week test, ≈5–10% for a one-year test).
- Dunlosky et al. (2013) — distributed practice rated "high utility."

**Design decisions.**
- A spaced-repetition scheduler (FSRS-5, see §1.11) decides *when* each card returns.
- **Exam-aware scheduling:** intervals are capped so every card is reviewed again before the next exam,
  and in the final days the queue prioritizes cards whose *predicted recall on exam day* is lowest.
- The planner front-loads new learning and leaves the last two days for relearning and a timed mock exam.

## 1.3 Successive relearning (retrieval to criterion, then spaced relearning)

**Finding.** Combining the two high-utility techniques — practice until each item is correctly recalled at least
once in a session, then return in later sessions and relearn — produces large gains on real course exams.

**Evidence.**
- Rawson, Dunlosky & Sciartelli (2013), *Educational Psychology Review* — raised course exam performance by about
  a letter grade (C → B) vs. business as usual; more relearning sessions = bigger benefit.
- Janes, Dunlosky, Rawson & Jasnow (2020), *Applied Cognitive Psychology*; Higham, Zengel, Bartlett & Hadwin
  (2022), *Journal of Educational Psychology* — replications in courses.
- Caveat: when students themselves decided when to drop cards, the benefit disappeared — learners drop items too
  early.

**Design decisions.**
- In a review session, any card rated "Again" is re-queued until it is recalled correctly
  (**the app, not the student, decides when an item is "done" for the session**).
- Session summary shows how many items reached criterion and when they will come back.

## 1.4 Interleaving — useful, but with boundaries

**Finding.** Mixing related topics helps learners *discriminate* between confusable categories. The evidence is
weaker for expository text and vocabulary.

**Evidence.** Brunmair & Richter (2019), *Psychological Bulletin* — 59 studies, g ≈ 0.42 overall; strongest when
categories are similar to each other and material is complex; ambiguous/non-significant for expository texts,
and blocking *won* for word lists.

**Design decisions.**
- Spaced review naturally interleaves weeks; quizzes default to "mixed" but students can block by week.
- Dedicated **discrimination questions** for confusable pairs (Ptolemy vs. Copernicus vs. Tycho; Plato vs.
  Aristotle; 1210/1277 condemnations; natural philosophy vs. mixed mathematics). The auto-generated "which term
  fits this description?" questions draw distractors from *the same week and category* on purpose.
- We do *not* claim interleaving is a cure-all — it is a secondary feature.

## 1.5 Elaboration, self-explanation and the generation effect

**Finding.** Generating an answer (rather than reading it) helps memory; asking *why* and *how* connects new
facts to prior knowledge.

**Evidence.**
- Bertsch, Pesta, Wiscott & McDaniel (2007), *Memory & Cognition* — 86 studies: generating beats reading, d ≈ 0.40,
  larger at longer delays.
- Dunlosky et al. (2013) — elaborative interrogation and self-explanation rated "moderate utility."
- Chi, de Leeuw, Chiu & LaVancher (1994), *Cognitive Science* — prompting self-explanations improved understanding.

**Design decisions.** The exam's analysis framework — *By looking at **X**, we can see **Y**, which is
significant because **Z*** — is itself an elaboration prompt. The ID Gym asks students to generate X/Y/Z before
showing model statements, and "Why does this matter?" prompts accompany every term.

## 1.6 Pre-questions (the pretesting effect)

**Finding.** Attempting questions *before* studying improves later learning of that material, even when the
initial guesses are wrong.

**Evidence.** Richland, Kornell & Kao (2009), *Journal of Experimental Psychology: Applied*. Boundary: Hausman &
Rhodes (2018) found pre-questions reliably help with the specific facts they target but less with deeper
concepts.

**Design decisions.** Each reading guide opens with *Before you read* questions the student answers (or guesses)
first; the guide's later sections reveal the answers. They are short and factual, matching the evidence.

## 1.7 Feedback

**Finding.** Feedback helps most when it carries *information* (what is right and why), not just a score.

**Evidence.** Wisniewski, Zierer & Hattie (2020), *Frontiers in Psychology* — 435 studies, d ≈ 0.48 overall,
with information-rich feedback most effective. Butler & Roediger (2008) — feedback after multiple-choice tests
removes the risk of learning the lures.

**Design decisions.** Every quiz answer shows an explanation of why the right answer is right *and* why the
tempting distractor is wrong, plus the page number in the reading. ID and essay practice end with a model answer,
a rubric and a keyword-coverage check that names exactly which facts were missing.

## 1.8 Confidence, the hypercorrection effect and calibration

**Finding.** Errors made with *high* confidence are more likely to be corrected after feedback than low-
confidence errors (hypercorrection). Students are poor judges of their own learning right after study, but much
better after a delay, when they try to recall.

**Evidence.**
- Butterfield & Metcalfe (2001), *JEP: Learning, Memory, and Cognition*; many replications.
- Nelson & Dunlosky (1991), *Psychological Science* — the delayed-JOL effect.
- Karpicke, Butler & Roediger (2009), *Memory* — most students preferred rereading to self-testing; Kornell &
  Bjork (2007) — self-regulated study is vulnerable to fluency illusions.

**Design decisions.**
- Quizzes ask for **confidence before the answer is revealed**. High-confidence errors are flagged as
  "surprises" (they deserve attention) and fed back into the review queue.
- A **calibration chart** (confidence vs. accuracy) on the Progress page shows over/under-confidence.
- Mastery estimates come from *delayed retrieval performance* (the scheduler's memory model), never from
  "pages viewed" — which would reward the fluency illusion.

## 1.9 Worked examples, fading and the expertise-reversal effect

**Finding.** Novices learn complex skills fastest from worked examples; as they improve, scaffolds should be
removed ("faded"), because the same support that helps a novice slows down a more expert learner.

**Evidence.** Renkl & Atkinson (2003), *Educational Psychologist*; Kalyuga, Ayres, Chandler & Sweller (2003) — the
expertise-reversal effect; Sweller (1988) — cognitive load theory.

**Design decisions — the ID Gym has three levels per term:**
1. **Study the model**: a complete ID with its parts labeled (identification / X / Y / Z).
2. **Complete it**: sentence frames with X given; the student writes Y and Z.
3. **Write it cold**: blank page under time pressure, then compare with the model.
The app recommends the next level based on the student's past self-scores for that term.

## 1.10 Practice the real task (transfer-appropriate processing)

**Finding.** Memory performance is best when the processing during practice matches the processing at test.

**Evidence.** Morris, Bransford & Franks (1977). In history specifically, explicit strategy instruction for
written argument from evidence improves students' historical writing (De La Paz & Felton, 2010; Graham & Perin,
2007, on writing-strategy instruction generally).

**Design decisions.** The exam is *written* (5 IDs + 1 essay in 90 minutes), so the app's core practice is
written: timed IDs, essay planning under a 5-minute clock, and a full **mock exam simulator** that reproduces
the real format (10 terms → choose 5; essay prompts → choose 1; 90-minute timer).

## 1.11 The memory model: FSRS-5

The scheduler implements **FSRS-5** (Free Spaced Repetition Scheduler; Ye et al., open-spaced-repetition
project; adopted by Anki in 2023). It models each card with *difficulty*, *stability* (days until recall
probability falls to 90%) and *retrievability* (current recall probability):

- R(t, S) = (1 + 19/81 · t/S)^−0.5
- Next interval for desired retention r: I = (81/19) · S · (r^−2 − 1)
- Default FSRS-5 parameters from the open-spaced-repetition project.

Why FSRS instead of the classic SM-2 (Anki's old algorithm)? It predicts recall more accurately in published
benchmarks, and — crucially for exams — it gives a **probability of recall on any future date**, which lets the
app show "predicted recall on exam day" and prioritize exactly the items at risk.

## 1.12 Sleep, cramming and the night before

**Evidence.** Diekelmann & Born (2010), *Nature Reviews Neuroscience* — sleep consolidates newly learned memories.
Okano et al. (2019), *npj Science of Learning* — sleep quality and consistency over the *weeks* before exams
predicted MIT students' grades. Claims such as "an all-nighter costs 40% of memory" circulate widely but trace to
unpublished pilot data — we do not repeat them.

**Design decisions.** The planner makes the day before an exam a *light* relearning day, and the app shows a gentle
"it's late — sleep will consolidate this" banner when a session runs past 11 pm. The Exam-day page explains why.

## 1.13 Test anxiety

**Evidence.** Ramirez & Beilock (2011), *Science* — ten minutes of expressive writing about worries right before
an exam improved scores for highly anxious students (no effect for low-anxiety students). Later attempts to
extend it show it does not substitute for preparation.

**Design decisions.** An optional 10-minute "worry write" before the mock exam and on the Exam-day page, framed
honestly: helpful if you feel anxious, not a substitute for studying.

## 1.14 What we deliberately avoid

| Popular technique | Evidence | What the app does instead |
| --- | --- | --- |
| Rereading notes / readings | Low utility (Dunlosky et al., 2013) | Retrieval first; reveal second |
| Highlighting | Low utility | Students *generate* key facts, then compare |
| Passive summaries | Low utility as a study method | Summaries exist only *after* a recall attempt |
| "Pages viewed" progress | Rewards fluency illusion | Progress = predicted recall from performance |
| Cramming the night before | Rapid forgetting; harms sleep | Exam-aware spacing + light final day |

## References

- Adesope, O. O., Trevisan, D. A., & Sundararajan, N. (2017). Rethinking the use of tests: A meta-analysis of practice testing. *Review of Educational Research, 87*(3), 659–701.
- Bertsch, S., Pesta, B. J., Wiscott, R., & McDaniel, M. A. (2007). The generation effect: A meta-analytic review. *Memory & Cognition, 35*(2), 201–210.
- Bjork, E. L., & Bjork, R. A. (2011). Making things hard on yourself, but in a good way: Creating desirable difficulties to enhance learning. In *Psychology and the Real World* (pp. 56–64). Worth.
- Brunmair, M., & Richter, T. (2019). Similarity matters: A meta-analysis of interleaved learning and its moderators. *Psychological Bulletin, 145*(11), 1029–1052.
- Butler, A. C., & Roediger, H. L. (2008). Feedback enhances the positive effects and reduces the negative effects of multiple-choice testing. *Memory & Cognition, 36*(3), 604–616.
- Butterfield, B., & Metcalfe, J. (2001). Errors committed with high confidence are hypercorrected. *JEP: Learning, Memory, and Cognition, 27*(6), 1491–1494.
- Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks. *Psychological Bulletin, 132*(3), 354–380.
- Cepeda, N. J., Vul, E., Rohrer, D., Wixted, J. T., & Pashler, H. (2008). Spacing effects in learning: A temporal ridgeline of optimal retention. *Psychological Science, 19*(11), 1095–1102.
- Chi, M. T. H., de Leeuw, N., Chiu, M.-H., & LaVancher, C. (1994). Eliciting self-explanations improves understanding. *Cognitive Science, 18*(3), 439–477.
- De La Paz, S., & Felton, M. K. (2010). Reading and writing from multiple source documents in history. *Contemporary Educational Psychology, 35*(3), 174–192.
- Diekelmann, S., & Born, J. (2010). The memory function of sleep. *Nature Reviews Neuroscience, 11*(2), 114–126.
- Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. *Psychological Science in the Public Interest, 14*(1), 4–58.
- Graham, S., & Perin, D. (2007). A meta-analysis of writing instruction for adolescent students. *Journal of Educational Psychology, 99*(3), 445–476.
- Hausman, H., & Rhodes, M. G. (2018). When pretesting fails to enhance learning concepts from reading texts. *Journal of Experimental Psychology: Applied, 24*(3), 331–346.
- Janes, J. L., Dunlosky, J., Rawson, K. A., & Jasnow, A. (2020). Successive relearning improves performance on a high-stakes exam in a difficult biopsychology course. *Applied Cognitive Psychology, 34*(5), 1118–1132.
- Kalyuga, S., Ayres, P., Chandler, P., & Sweller, J. (2003). The expertise reversal effect. *Educational Psychologist, 38*(1), 23–31.
- Karpicke, J. D., & Blunt, J. R. (2011). Retrieval practice produces more learning than elaborative studying with concept mapping. *Science, 331*(6018), 772–775.
- Karpicke, J. D., Butler, A. C., & Roediger, H. L. (2009). Metacognitive strategies in student learning: Do students practise retrieval when they study on their own? *Memory, 17*(4), 471–479.
- Kornell, N., & Bjork, R. A. (2007). The promise and perils of self-regulated study. *Psychonomic Bulletin & Review, 14*(2), 219–224.
- Morris, C. D., Bransford, J. D., & Franks, J. J. (1977). Levels of processing versus transfer appropriate processing. *Journal of Verbal Learning and Verbal Behavior, 16*(5), 519–533.
- Nelson, T. O., & Dunlosky, J. (1991). When people's judgments of learning (JOLs) are extremely accurate at predicting subsequent recall: The "delayed-JOL effect." *Psychological Science, 2*(4), 267–270.
- Okano, K., Kaczmarzyk, J. R., Dave, N., Gabrieli, J. D. E., & Grossman, J. C. (2019). Sleep quality, duration, and consistency are associated with better academic performance in college students. *npj Science of Learning, 4*, 16.
- Ramirez, G., & Beilock, S. L. (2011). Writing about testing worries boosts exam performance in the classroom. *Science, 331*(6014), 211–213.
- Rawson, K. A., Dunlosky, J., & Sciartelli, S. M. (2013). The power of successive relearning: Improving performance on course exams and long-term retention. *Educational Psychology Review, 25*(4), 523–548.
- Renkl, A., & Atkinson, R. K. (2003). Structuring the transition from example study to problem solving in cognitive skill acquisition. *Educational Psychologist, 38*(1), 15–22.
- Richland, L. E., Kornell, N., & Kao, L. S. (2009). The pretesting effect: Do unsuccessful retrieval attempts enhance learning? *Journal of Experimental Psychology: Applied, 15*(3), 243–257.
- Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. *Psychological Science, 17*(3), 249–255.
- Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. *Cognitive Science, 12*(2), 257–285.
- Wisniewski, B., Zierer, K., & Hattie, J. (2020). The power of feedback revisited: A meta-analysis of educational feedback research. *Frontiers in Psychology, 10*, 3087.
- Yang, C., Luo, L., Vadillo, M. A., Yu, R., & Shanks, D. R. (2021). Testing (quizzing) boosts classroom learning: A systematic and meta-analytic review. *Psychological Bulletin, 147*(4), 399–435.
- Open Spaced Repetition project. *The FSRS algorithm* (FSRS-4.5/FSRS-5 formulas and default parameters). github.com/open-spaced-repetition.
