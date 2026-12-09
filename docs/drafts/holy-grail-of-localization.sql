-- Saves "The Holy Grail of Localization: Can AI and Humans Build Trust That Scales?" as an unpublished Analysis draft
-- (owner's request, 2026-12-09). Run once in the Supabase SQL editor; running it
-- again does nothing. The draft then appears in /admin/drafts as pending, ready to
-- review and publish whenever you want.
--
-- The first statement is migration 20261209_draft_excerpt.sql: it lets the draft
-- carry its own summary (the frontmatter description), shown under the headline
-- and used as the meta description once published.
--
-- Frontmatter tags are not stored: the site has no tag field it shows. Signals,
-- impact and audience labels are assigned automatically when the draft is approved.

alter table public.drafts add column if not exists excerpt text;

insert into public.drafts (title, slug, excerpt, content, content_type, status, source_url)
select
  $holygrail$The Holy Grail of Localization: Can AI and Humans Build Trust That Scales?$holygrail$,
  'the-holy-grail-of-localization-can-ai-and-humans-build-trust-that-scales',
  $holygrail$A deep dive into localization's central challenge: building a reliable quality layer where AI and human linguists work together, measurably and at commercial scale.$holygrail$,
  $holygrail$# The Holy Grail of Localization: Can AI and Humans Build Trust That Scales?

*Machine translation solved the speed problem. The industry's real challenge now is knowing what is safe to publish.*

---

## TL;DR

- **Producing translations is no longer the bottleneck. Trusting them is.** Neural MT and large language models (LLMs) produce fluent output in seconds at almost no cost. What nobody can yet do reliably at scale is say *which* of that output can be published as it is.
- **The tool the industry most wants** is a reliable *AI quality layer*. It would score every segment, explain what is wrong, check against the customer's own terminology and style, send each piece of content to the right level of human review, and produce reports that compliance teams accept.
- **AI isn't perfectly consistent, and it doesn't need to be.** Human review isn't consistent either. The fair comparison is AI against a process that is already noisy, expensive and hard to scale, not AI against perfection.
- **Putting two imperfect checkers together only works under certain conditions.** Their errors must be independent, their judgments must stay separate, and the combined system must be measured. Without that, the human–AI mix is wishful thinking. With it, it is engineering.
- **The "holy grail" isn't an AI that's never wrong.** It is a system whose error rate is *known, measured and lower* than the human process it replaces, with people placed where mistakes are expensive.

---

## 1. The bottleneck has moved

For most of its history, the localization industry has been organized around one scarce resource: human translation capacity. Everything followed from it. Pricing was per word. Turnaround times were set by how many words a translator could handle in a day. Translation memory (TM) and CAT tools existed to make each human word go further. Quality assurance meant a second linguist rereading the first one's work.

That world changed in three waves:

1. **Statistical MT (2000s–mid 2010s).** Useful for getting the gist and in some narrow fields, but rarely good enough to publish.
2. **Neural MT (from around 2016).** A jump in fluency that made *post-editing* (humans correcting machine output) a mainstream workflow, formalized in standards such as ISO 18587.
3. **Large language models (from 2022).** Translation that can follow instructions, adapt tone, use glossaries given in the prompt and take wider context into account. The output is often hard to tell apart from human work, at least at first glance.

The result is a strange inversion. **Making a translation is now the cheap, fast, abundant part. Deciding whether that translation can be trusted is the expensive, slow, scarce part.**

This is the challenge that defines the industry today. A practitioner we spoke with put it plainly:

> "Machine translation and LLMs have made producing translations cheap and fast. That is no longer the hard part. The hard part now is trust, and the whole industry is stuck on it."

---

## 2. Three groups, one shared problem

The trust problem lands differently on each part of the localization chain, but everyone feels it.

### Buyers: "We can't keep paying people to check everything, and we can't afford to stop."

Companies that localize products, websites, documentation and marketing want to cut the cost of reviewing everything by hand. The economics are clear: if MT output is good 85% of the time, paying a linguist to reread 100% of it is mostly wasted money.

But buyers can't simply turn off review. A wrong dosage on a drug leaflet, a legal clause with its meaning reversed, an offensive slogan or a broken checkout button in a key market each costs far more than a year of review fees. Without a reliable way to tell the safe 85% from the risky 15%, buyers are stuck paying for everything.

### LSPs: "Per-word pricing is collapsing, and we need a new story."

Language service providers (translation agencies) are under heavy price pressure. Clients know MT exists and push rates down. Selling human translation by the word is a shrinking business.

The model that survives is **"AI plus targeted human expertise."** That only works if the LSP can *show* where human effort went and why. An agency that says "we reviewed the 12% of segments our quality system flagged as high-risk, and here's the audit trail" has a defensible offer. One that says "trust us, we checked it" doesn't.

### Linguists: "I'm no longer translating. I'm hunting for needles in haystacks."

Professional translators are increasingly post-editors and reviewers. That work can be draining. Rereading thousands of mostly correct segments to find a few subtle errors is exactly the kind of task where human attention fails.

A tool that says "these 15% of segments need you, and here's why" would change the job. It turns linguists from proofreaders of last resort into specialists applied where their judgment matters most.

---

## 3. What already exists, and why it isn't enough

Quality measurement for machine translation isn't new. The research community and tool vendors have built a lot of it. Understanding the landscape shows exactly where the gap is.

### A short map of MT quality measurement

| Approach | How it works | Examples | Strengths | Limits |
|---|---|---|---|---|
| **String-overlap metrics** | Compare MT output with a human reference translation by matching words or characters | BLEU, chrF, TER | Cheap, deterministic, a long-standing research baseline | Need a reference, which you don't have in production. Weak link to real quality. Penalize valid alternative wordings |
| **Learned (neural) metrics** | Models trained on human quality judgments score the output, usually against a reference | COMET, xCOMET, MetricX, BLEURT | Agree much better with human judgment. xCOMET can also point to error spans | Most versions still need a reference. Trained on general-domain data |
| **Quality estimation (QE)** | Score the output *without* a reference, using only the source and the translation | CometKiwi, vendor QE models built into TMS platforms and MT providers | Works in production on new content, which is exactly what a publishing decision needs | Less accurate per segment. Must be calibrated per language pair and domain |
| **LLM-as-a-judge** | Ask an LLM to annotate errors in an MQM-like format, or to score the output | GEMBA-MQM-style prompting, custom LLM evaluators | Flexible. Can explain errors in plain language. Can take a glossary and style guide in the prompt | Results vary between runs, models change without notice, can be overconfident, cost per call |
| **Rule-based QA** | Deterministic checks | Tag and placeholder checks, number checks, length limits, glossary matching, forbidden terms | 100% consistent, explainable, cheap | Catches only mechanical errors, not meaning |
| **Human LQA** | Linguists annotate errors using a framework | MQM, DQF-style scorecards | The reference standard for nuance and context | Slow, expensive and, as we'll see, less consistent than people assume |

Commercial products in this space include QE features in TMS platforms, MT providers with built-in quality scoring, and dedicated quality-management and LQA tools. The building blocks clearly exist.

### What's still missing

What the industry lacks isn't another metric. It's a **product that turns metrics into decisions people trust.** The practitioner described five capabilities that, together, make up the missing layer:

1. **Trusted scoring calibrated to risk.** A score that means something *for this customer and this content type*. A 0.82 on marketing copy and a 0.82 on safety instructions shouldn't lead to the same decision.
2. **Explanations, not just numbers.** Every flag should say *what kind* of problem it is: terminology error, wrong tone, meaning shift, hallucinated content, a broken placeholder or tag. Reviewers act on explanations. They learn to ignore bare scores.
3. **Checks against the customer's own assets.** Glossary, style guide, translation memory and brand voice. Generic quality isn't the goal. *This company's* quality is.
4. **Automatic routing.** Each segment or document goes down the right path: **publish → light post-edit → full review → subject-matter expert.**
5. **Audit-ready reporting.** MQM-style reports that procurement, legal and compliance teams will accept as evidence, not just a dashboard for the localization team.

> Whoever makes "how good is this, and can I ship it?" answerable at scale opens the way to far more automation everywhere else.

That is the holy grail: not a better translation engine, but a **trust layer**.

---

## 4. The hard question: can AI ever be consistent enough?

This is the first objection anyone experienced raises, and it's a fair one. LLMs are probabilistic. They can give different answers to the same input. Vendors update models without warning. How can a business build publishing decisions on that?

The honest answer: **not perfectly, but perfection isn't the standard. The standard is "consistent enough to be useful at scale," and for many content types that standard is already met,** as long as the system is designed around AI's weaknesses instead of pretending they don't exist.

### The uncomfortable truth about human review

The part people usually miss is that **human quality judgment is itself inconsistent.**

When professional linguists annotate the same translations using MQM error categories, they regularly disagree on:

- **whether something is an error at all**
- **which category it belongs to** (Is it terminology? Accuracy? Style?)
- **how severe it is** (minor, major or critical)

Research on MT evaluation has repeatedly found this. A widely cited study by Freitag and colleagues (*Experts, Errors, and Context*, 2021) showed that the quality of the *human* evaluation itself matters a great deal. Crowd-sourced ratings and expert MQM annotations can rank systems differently, and even expert annotators disagree on individual segments.

There's also inconsistency *within* the same person. A reviewer can judge the same segment differently on Monday morning and Friday afternoon. Fatigue, boredom, time pressure and how many errors they've already found all affect what they catch.

So the right comparison isn't:

> ❌ AI vs. a perfect standard

It's:

> ✅ AI vs. a process that is already noisy, expensive and hard to scale

### Where AI quality assessment is strong today

- **Ranking and averages.** Metrics such as COMET, xCOMET, MetricX and LLM-based MQM scoring agree well with humans on *which engine, vendor or document is better overall*. At the level of a whole system or document, the signal is solid.
- **Mechanical checks.** Tags, placeholders, numbers, length limits, missing text and glossary terms can be verified with simple rules that give the same answer every time. These don't need an LLM at all.
- **Triage.** AI reliably separates *obviously fine* segments from *obviously broken* ones. Those two ends of the distribution are where a lot of review effort can be saved.

### Where it's still weak

- **Individual segments.** Agreement with humans drops noticeably sentence by sentence, and that's exactly where publishing decisions are made.
- **Fluent but wrong output.** The most dangerous MT error is a translation that reads naturally but says something different. It can fool both the translation model and the evaluating model, because both are drawn to fluency.
- **Run-to-run variation.** LLM judges can give different scores to the same input, and a vendor's model update can quietly change their behavior.
- **Low-resource languages and specialist fields.** Accuracy drops where training data is scarce: smaller languages, specialized medical or legal subfields, niche technical jargon.
- **Overconfidence.** A high score doesn't always mean the model is right. Quality scores aren't automatically probabilities, and treating them as if they were is a common and costly mistake.

---

## 5. The skeptic's objection: two inconsistent things make one consistent thing?

Here's the sharper version of the doubt:

> *"So we know both AI and humans are inconsistent, but we put them together and hope the output will be consistent?"*

The skepticism is half right. **Combining two imperfect checkers only helps under certain conditions. When those conditions don't hold, the combination can be worse than either one alone.**

### Why it can work: reliable systems from unreliable parts

Safety-critical industries do this all the time:

- **Aviation:** Two pilots cross-check each other, and both make mistakes. Checklists, cross-checks and automated warnings are layered precisely because no single layer is reliable.
- **Accounting:** Double-entry bookkeeping catches errors that a single entry would miss.
- **Medicine:** Two independent diagnostic tests beat one. A screening test followed by a confirmatory test is standard practice.

Safety science has a name for this: James Reason's **Swiss cheese model**. Every layer of defense has holes. An accident happens only when the holes in several layers line up.

The math is simple *when the layers are independent*:

| Scenario | AI misses | Human misses | Overlap of misses | Combined miss rate |
|---|---|---|---|---|
| Fully independent errors | 10% | 10% | Random | **≈ 1%** |
| Partly correlated errors | 10% | 10% | Half of the AI's misses are also human misses | **≈ 5%** |
| Same blind spots | 10% | 10% | Nearly all overlap | **≈ 10%** (no gain) |

The whole value of a human–AI system depends on how far its errors are **independent**.

### AI and humans fail differently, and that's the opportunity

| AI tends to miss... | Humans tend to miss... |
|---|---|
| Subtle meaning shifts | Errors made invisible by fatigue and boredom |
| Cultural nuance and implied meaning | Things skimmed over in long, repetitive content |
| Context outside the segment | Inconsistent terminology across thousands of segments |
| Problems it's confidently wrong about | Wrong numbers, dates, units and placeholders |

The two failure profiles are largely *complementary*. Machines are consistent where people get tired, and people understand where machines only pattern-match. That's the basis of an effective partnership.

### Where the skeptic is right: four ways the combination fails

1. **Automation bias.** This is the big one. When reviewers see that the AI scored a segment 95/100, they relax and approve it without real scrutiny. Their judgment stops being independent, and the two checks collapse into one. Human-factors research in aviation, healthcare and process control has documented this "complacency" effect for decades.
2. **Shared blind spots.** If the AI was trained on biased or inconsistent human judgments, it inherits those blind spots instead of covering them. The errors become correlated, and the Swiss cheese holes line up.
3. **Alert fatigue.** If the AI flags too much, people learn to ignore its flags. A quality tool that raises 40% of segments as "needs attention" is soon treated as noise.
4. **Blurred accountability.** If nobody owns the final quality decision, you get "the AI approved it" and "the reviewer approved it," and no one is actually responsible.

**If you simply bolt AI onto human review and hope for the best, that really is wishful thinking.**

---

## 6. Engineering the synergy: how to make it work at scale

The difference between wishing and engineering is **measurement and design**. You don't make the AI perfectly consistent. You build a system that stays reliable even though its parts aren't.

### A layered architecture

A practical quality layer looks like a series of filters, each doing what it does best:

```
┌─────────────────────────────────────────────────────────────┐
│  SOURCE CONTENT + CONTEXT                                   │
│  (screenshots, glossary, style guide, TM, content type)     │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│  1. MT / LLM TRANSLATION (pinned, versioned engine)         │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│  2. DETERMINISTIC CHECKS (always the same answer)           │
│     tags · placeholders · numbers · length · glossary       │
│     → hard failures go straight to fixing                   │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│  3. AI QUALITY ESTIMATION ENSEMBLE                          │
│     QE model + LLM judge (+ second metric)                  │
│     → score + error type + explanation                      │
│     → disagreement between judges = risk signal             │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│  4. RISK-BASED ROUTING (thresholds per content tier)        │
│   ┌──────────┐  ┌────────────┐  ┌───────────┐  ┌─────────┐  │
│   │ Publish  │  │ Light edit │  │ Full      │  │ SME     │  │
│   │          │  │            │  │ review    │  │ sign-off│  │
│   └──────────┘  └────────────┘  └───────────┘  └─────────┘  │
└──────────────────────────────┬──────────────────────────────┘
                               ▼
┌─────────────────────────────────────────────────────────────┐
│  5. CONTINUOUS AUDIT & FEEDBACK                             │
│     random samples of auto-approved content → human audit   │
│     reviewer edits → update glossary, thresholds, models    │
└─────────────────────────────────────────────────────────────┘
```

### Seven design principles

1. **Use rules for hard requirements.** Anything that can be checked deterministically should be. Don't ask an LLM whether a placeholder survived. Check it with code.
2. **Pin and version your models.** Use fixed settings (for example, temperature 0), record which model version scored what, and re-test before upgrading. A silent model update is a silent change to your quality policy.
3. **Use more than one judge.** Combine two or three metrics or models. When they agree, confidence goes up. When they disagree, **treat the disagreement itself as a risk signal** and send the segment to a human.
4. **Calibrate on your own data.** Generic scores mean little. Set thresholds per language pair and content type using samples that humans have labeled. A threshold that works for English→German UI strings will be wrong for English→Thai legal text.
5. **Set thresholds by risk.** For a help article, a missed error is cheap, so publish more freely. For a drug label, anything short of very high confidence goes to a human. The *cost of a missed error* should drive the threshold, not a single global quality target.
6. **Keep auditing.** Have humans independently review a random sample of auto-approved content. This is how you measure what the AI is missing and catch drift before customers do.
7. **Use AI to direct human effort, not replace it.** "Review these 12% of segments" is a much safer and more credible promise than "no review needed."

### Protecting human independence

Since automation bias is the main way the system fails, it needs countermeasures of its own:

- **Blind review for high-risk tiers.** Reviewers assess the segment *before* they see the AI's score.
- **Planted errors.** Occasionally insert known errors into review batches to check that attention is holding up. This is common practice in annotation quality control.
- **Show explanations, not just scores.** "Possible meaning shift: 'not recommended' → 'recommended'" invites checking. "Score: 94" invites approving.
- **Watch reviewer behavior.** Unusually fast approvals or near-zero edit rates on flagged content are warning signs.
- **One accountable owner per content tier.** Someone's name is on the decision.

---

## 7. What to measure

A quality layer is only as credible as its numbers. The metrics that matter aren't model scores. They're **outcomes of the system as a whole**:

| Metric | What it tells you |
|---|---|
| **Escaped error rate** | Errors found in published content per 1,000 words or segments, by severity. This is the number that matters most. |
| **Flag precision** | Of the segments the AI flagged, how many really needed changes? Low precision leads to alert fatigue. |
| **Flag recall** | Of the segments that needed changes, how many did the AI flag? Low recall means risk is slipping through. |
| **Automation rate** | Share of content published without human touch, by tier. |
| **Cost per publishable word** | All-in cost, including review, rework and audits. |
| **Reviewer edit rate on flagged vs. unflagged content** | Shows whether routing actually puts humans where they're needed. |
| **Drift indicators** | Changes in score distributions, judge disagreement or audit findings over time, especially after model updates. |

The key claim a mature quality layer should be able to make is:

> *"Our combined human–AI process has a measured critical-error rate of X per 10,000 segments on this content tier, compared with Y for the previous all-human process, and here is the audit data."*

That sentence is what convinces procurement, legal and compliance teams. Without it, "AI-assisted quality" is marketing.

---

## 8. A realistic map: where human–AI synergy works today

Not all content carries the same risk, and the right balance between AI and humans differs accordingly.

| Tier | Content examples | Realistic model today | Why |
|---|---|---|---|
| **Tier 1: Automate** | User-generated content, support articles, internal documents, e-commerce listings, software UI (with context) | AI quality layer + rule checks + sampled audits. Humans handle exceptions. | Errors are cheap and easy to fix after publication. Volume is huge. |
| **Tier 2: Targeted review** | Marketing copy, most product content, knowledge bases with customer impact | AI routes; humans review flagged segments and handle tone and brand voice | Errors affect brand perception, and nuance matters, but not every segment is risky. |
| **Tier 3: Human sign-off** | Legal, medical, regulatory, safety-critical, financial disclosures | AI assists (pre-checks, consistency, terminology); a qualified human signs off | **Liability**, not just accuracy. Regulators and courts expect a responsible human. |

Tier 3 will keep a human signing off for a long time, and not only because AI isn't accurate enough. Accountability is a legal and organizational structure, not a technical feature. Someone has to be answerable.

---

## 9. The business-model problem nobody has solved

Technology alone won't deliver the holy grail. The commercial model has to change too.

**Per-word pricing assumes every word costs the same human effort.** In an AI-first workflow that's plainly false. Some words need no human attention at all, and others need an expert's full concentration. Several alternatives are being tried:

- **Edit-distance pricing.** Pay according to how much the post-editor actually changed. It's measurable, but it can penalize careful reviewers who confirm correct output without editing it.
- **Time-based pricing.** Pay for tracked effort. Fair to linguists, but harder for buyers to predict.
- **Risk-tier pricing.** Different rates per content tier, reflecting the level of review and liability involved.
- **Outcome-based pricing.** Pay for content delivered at a guaranteed quality level, with the LSP taking the risk. Only possible once quality can be measured credibly, which again points back to the trust layer.

There's a common thread: **every credible post-per-word pricing model depends on trustworthy quality measurement.** You can't charge for "AI plus targeted expertise" if you can't show where the expertise went.

### The changing role of the linguist

The linguist's role isn't disappearing. It's being redefined:

- from **translator** → to **reviewer of high-risk content**
- from **proofreader of everything** → to **specialist in what machines get wrong**
- from **producer** → to **curator of quality assets** (glossaries, style guides, calibration datasets)
- and, increasingly, to **language quality engineer**: someone who designs thresholds, audits AI judgments and teaches the system through structured feedback

A good quality layer makes this shift easier to live with. It spares linguists the most tedious part of their work and puts their judgment where it counts.

---

## 10. The wider opportunity: runners-up to the holy grail

The trust layer is the central need, but it sits within a wider set of gaps that the industry is actively trying to fill:

| Need | Why it's in demand |
|---|---|
| **Context-aware LLM translation** | Translation that uses screenshots, product context, terminology and brand voice instead of isolated sentences. This would greatly reduce post-editing. |
| **Continuous localization for software** | Tight Git and CI/CD integration, automatic string context, and catching truncated or overflowing UI text before release. |
| **AI dubbing and subtitling with QA** | Video demand is exploding. Voice cloning, lip sync and timing are improving, but quality control and rights management are still weak. |
| **Terminology and style-guide enforcement** | Keeping term bases and style guides up to date, flagging violations and learning from reviewer edits. |
| **Workflow orchestration across vendors and engines** | Sending each piece of content to the best MT or LLM engine, vendor and review level based on cost and quality, independent of any single TMS. |
| **Pricing and effort models for AI work** | Fair, explainable pricing to replace per-word rates, based on edit distance, tracked time or risk tier. |

Most of these depend on the trust layer. Orchestration needs quality signals to route on. Fair pricing needs effort and risk to be measurable. Context-aware translation needs evaluation to prove its gains. **Solve trust, and the rest gets easier.**

---

## 11. If you're building something

For founders, product teams and LSPs with engineering capacity, the opportunity has a clear shape:

**Build a QE and automated LQA product that plugs into existing TMS platforms rather than replacing them.**

The industry already has plenty of translation management systems: Phrase, memoQ, Trados, Smartling, Crowdin, Lokalise and others. Switching platforms is painful, and buyers resist it. What they lack is a trusted, independent quality layer that works across the tools they already use.

Practical features that would set such a product apart:

- **Connectors first.** Native integrations with the major TMS platforms and MT and LLM providers.
- **Customer-specific calibration as a service.** Help each client build a labeled sample set and set thresholds per language pair and content type.
- **Explainable flags** tied to MQM categories, with severities customers can configure.
- **An ensemble of judges with disagreement detection,** with no lock-in to a single model vendor.
- **Built-in audit sampling** and escaped-error tracking, so the product proves its own value.
- **Compliance-grade reporting** for procurement and regulated industries.
- **A feedback loop** in which reviewer edits improve glossaries, thresholds and routing over time.

The winner in this space won't have perfect AI. **It will have trustworthy measurement around imperfect AI.**

---

## 12. Conclusion: redefining the holy grail

The localization industry has spent decades looking for ways to translate faster and more cheaply. In a few short years, AI has largely delivered that. The quest has quietly changed.

The new holy grail isn't a machine that translates perfectly. Nothing translates perfectly, and that includes the all-human process the industry has trusted for generations. Human reviewers disagree with each other, miss errors when tired and judge the same sentence differently on different days. We accepted that because we had no alternative and because a responsible person stood behind the work.

What's possible now is something better than either humans or machines alone: **a system in which AI and people check each other's blind spots, in which reviews stay genuinely independent, and in which the overall error rate is measured rather than assumed.**

So will AI and humans reach an effective, commercially scalable synergy?

**Yes, but only where the industry treats quality as engineering rather than faith.** That means:

- deterministic checks where rules are enough
- calibrated, explainable AI judgment where patterns are enough
- independent human judgment where meaning, culture and liability are at stake
- and continuous measurement holding it all together

The goal is a **known, measured error rate that is lower than what we have today**, with humans placed where mistakes are expensive. If you can't measure it, it's wishful thinking. If you can, it's engineering, and it's achievable now.

---

## Glossary

- **CAT tool:** Computer-assisted translation software that helps human translators with translation memory, terminology and QA checks.
- **COMET / xCOMET / MetricX:** Neural metrics trained to predict human judgments of translation quality. xCOMET also highlights error spans.
- **LQA (Linguistic Quality Assurance):** Structured human evaluation of translation quality, usually with an error typology.
- **LSP (Language Service Provider):** A translation or localization agency.
- **MQM (Multidimensional Quality Metrics):** A widely used framework for classifying translation errors by category (accuracy, fluency, terminology, style and so on) and severity.
- **MT / NMT:** Machine translation / neural machine translation.
- **Post-editing (PE):** Humans correcting machine translation output, either lightly ("good enough") or fully ("publication quality").
- **QE (Quality Estimation):** Predicting the quality of a translation *without* a human reference translation. This is essential for production use.
- **TM (Translation Memory):** A database of previously translated segments that is reused for consistency and cost savings.
- **TMS (Translation Management System):** A platform that manages localization workflows, vendors, assets and integrations.

## Further reading

- Lommel, Uszkoreit, Burchardt et al.: the **MQM framework** (developed from the EU QTLaunchPad project)
- Rei et al. (2020): *COMET: A Neural Framework for MT Evaluation*
- Freitag et al. (2021): *Experts, Errors, and Context: A Large-Scale Study of Human Evaluation for Machine Translation*
- Kocmi & Federmann (2023): work on **GEMBA**, using LLMs as translation quality judges
- Guerreiro et al.: *xCOMET: Transparent Machine Translation Evaluation through Fine-grained Error Detection*
- The annual **WMT Metrics and Quality Estimation shared tasks**, the best ongoing benchmark of how well automatic metrics agree with humans
- Parasuraman & Manzey (2010): *Complacency and Bias in Human Use of Automation*
- Reason, J. (1990): *Human Error*, the origin of the Swiss cheese model
- ISO 17100 (translation services) and ISO 18587 (post-editing of machine translation output)

---

*This article draws on a conversation with a localization practitioner, combined with published research on MT evaluation and human factors. The field moves quickly, so specific tools and capabilities should be checked against current offerings.*
$holygrail$,
  'analysis',
  'pending',
  null
where not exists (select 1 from public.drafts where slug = 'the-holy-grail-of-localization-can-ai-and-humans-build-trust-that-scales');

select id, title, status, content_type, length(content) as characters
from public.drafts where slug = 'the-holy-grail-of-localization-can-ai-and-humans-build-trust-that-scales';
