/** Prompts to copy into an agent. Connected agents are also offered them over MCP. */

export type AgentPrompt = { id: string; title: string; about: string; text: string };

const START = `Use the Gradfolio tools. If you don't have them, stop and tell me to connect Gradfolio first: the address is in its Settings, under "Connect your AI agent". Begin with get_folio, so you know what is already there and don't add anything twice.`;

const HONESTY = `- Use only facts you can point to: our past conversations, your memory of me, files and accounts I've connected or attached, my own public pages, or what I tell you now. Never invent or inflate a paper, award, date, number, role or person.
- If two sources disagree, or you can't tell whether a page is about me or someone with the same name, ask.`;

const VOICE = `- Write in the first person, the way I write. Be specific and plain: what I built, measured or found, and what came of it. Skip words like "passionate", "cutting-edge" and "leveraged".`;

export const PROMPTS: AgentPrompt[] = [
  {
    id: "set-up-my-page",
    title: "Set up my whole page",
    about: "Fills in every section from what your agent already knows about you.",
    text: `Set up my entire Gradfolio page using everything you know about me and what I've done. It's my private researcher profile for grad school applications, and it should read as if it were published.

${START}

1. Gather
Go through your memory of me, our past conversations, and any files, email, calendar, drive, GitHub or notes you can reach. If I attached a resume or CV, treat it as the main source. Then check my public pages: Google Scholar, ORCID, GitHub, LinkedIn, my lab's website. List what you found in a few lines, and ask me at most five questions about gaps that really matter. If I don't answer one, leave that part empty and carry on.

2. Fill in the page
- Profile: name, location, when I plan to start grad school, links, and a headline of about ten words that says what I work on. A bio of two or three sentences. An "about" of three to five short paragraphs: the questions that interest me, how I got to them, what I've done so far, and what I want to do next. Six to twelve research interests, specific enough to match me with a lab ("soft robotics", not "engineering").
- Education: each school with its full official name, degree and field, dates, and honors, GPA or key coursework if known.
- Papers: use add_paper_by_doi whenever there's a DOI or arXiv number. Otherwise add the paper by hand with all authors in order and an honest status: in_progress for anything not submitted yet, then under_review, accepted, preprint or published. Include papers I'm still writing. Tag the topics, and pin my one or two strongest.
- Activities: research positions first, then jobs, teaching, projects, awards, service and clubs. For each, two to four sentences on the problem, what I did myself, the methods or tools, and the result.
- Updates: three to six dated milestones from the past year, one or two sentences each. Only use dates you're sure of.
- Resume: if you have the PDF and can upload files, use create_upload_url and save the path in resume_path.
- Recommenders: people who have supervised my work closely, with status "considering" and how they know me. Don't contact anyone.

3. Rules
${HONESTY}
${VOICE}
- Keep anything I've already written. Add to it, and ask before replacing or deleting it.
- Leave out private matters that don't belong in an application, such as health, family or money, unless I ask for them.

4. Finish
Call get_folio again and read the page as an admissions committee would. Fix typos, repeats and wrong dates. Then tell me what you added in each section, what you left empty and why, and the three things I could add that would help most.`,
  },
  {
    id: "improve-my-page",
    title: "Look for improvements",
    about: "Reviews your page like an admissions reader, then helps you fix it.",
    text: `Review my Gradfolio page and find what I can improve, both in how it's written and in my actual preparation for grad school.

${START}

1. Read it as three people
- A professor deciding in two minutes whether to reply to my email.
- An admissions committee member comparing me with other strong applicants in my field.
- A careful editor looking for vague claims, repeats, typos, missing dates and dead links.

2. Report
Give me your overall impression in two or three honest sentences. Then list up to ten improvements, the most valuable first. For each one, quote the part you mean, say why it holds me back, and show the exact new wording or the step to take. Split them into:
- Fixes to the page: unclear headline or bio, activities that describe duties instead of results, papers with no links or abstract, interests too broad to match a lab, empty sections.
- Gaps in my preparation: things to do before applications open, such as finishing a draft, presenting a poster, getting to know a recommender or learning a method my target labs use. Say roughly how long each takes, and fit them to my start date.

Compare the page with my target labs too. Point out where my interests, papers and "why it fits" notes don't support each other.

3. Then make the changes
Wait for me to say which ones I want. Apply only those, and show me the before and after.

Rules
${HONESTY}
${VOICE}
- If a stronger sentence needs a fact you don't have, such as a number or a result, ask me for it instead of filling it in.
- Be direct. If something is weak, say so. If something is already good, leave it alone.`,
  },
  {
    id: "find-me-labs",
    title: "Find me labs",
    about: "Researches labs that fit you and adds the best ones to your planning.",
    text: `Find grad school labs that fit me and add the best ones to my Gradfolio.

My preferences (fill in what matters, or leave them as they are):
- Degree: [PhD, unless my page says otherwise]
- Places: [anywhere]
- Must have: [nothing specific]
- Avoid: [nothing specific]
- How many: [10]

${START} My interests, papers, activities and start date tell you what to look for. Labs already on my list show my taste.

1. Search
You need web access for this. If you don't have it, say so and stop, and don't suggest labs from memory. Look at who wrote the papers closest to my work, who my current advisors work with, and faculty pages in the departments that suit me, including ones I might not think of. Start with about twice as many labs as I asked for, then cut.

2. Check each lab on its own pages
- The PI is still at that university and leads the lab.
- The lab has published in the last two years. Read at least two recent abstracts.
- Whether the PI says they're taking students for my start term. If they don't say, write "not stated".
- How the program pays its students: guaranteed by the university, paid from the PI's grants, or an outside fellowship expected.
- The exact program I'd apply to, and its deadline and application link from the program's official site. If the deadline for my year isn't out yet, leave the deadline empty and put last year's date in the notes, marked as last year's.

3. Add the best ones with add_lab
- lab_name, pi_name, pi_email (only if it's public), university, program, url, application_url, deadline.
- summary: one or two plain sentences on what they do.
- why_fit: two to four sentences that connect one of their recent papers, by title, to something I've actually done. If the fit has a weak spot, say so.
- priority: a mix of dream, target and likely. status: researching. tags: three to five topics.
- notes: links to what you read, the date you checked, whether they're taking students, and anything unusual such as rotations, required tests or fees.
- Then save the funding you found on each lab's program with update_program: funding, funding_details, funding_url. The program appears in get_folio once its lab is added.
Don't add a lab that's already there. Update it if you found something new.

4. Finish
Show me a short table with the lab, PI, university, priority, deadline and the main reason it fits. Tell me which three to look at first, which ones you dropped and why, and anything you couldn't confirm.

Rules
- Never guess a deadline, an email address or whether someone is taking students.
- Don't email or contact anyone.`,
  },
  {
    id: "calculate-my-chances",
    title: "Calculate my chances",
    about: "Researches each program, looks for better PIs with you, and fills in your Chances page.",
    text: `Work out my chances of getting into each program I'm applying to, and fill in my Chances page in Gradfolio.

Use the Gradfolio tools. If you don't have them, stop and tell me to connect Gradfolio first: the address is in its Settings, under "Connect your AI agent". You need web access too. If you don't have it, say so and stop.

1. Call start_chances_session with trigger "requested". It gives you my whole profile, my programs with their labs, what's missing, and a guide. Follow the guide from start to finish.
2. Before you estimate, ask me in one short message about whatever is missing. Always ask who I know: PIs I've met, worked with or written to, and people my recommenders know. Save my answers to the page.
3. For each program, look for PIs who might suit me better than the ones on my list. Show me the best ones and why, let me choose, and update my list. Then estimate with the final list.
   Also find out how each program pays its students, and tell me clearly if I'm expected to bring my own fellowship.
4. Rate me honestly against the people who usually apply there. I'd rather hear something hard now than after the decisions come out. Back every rating with something on my page, something I told you, or a page you opened.
5. Log each step as you go, so I can follow what you did.

Finish with my chances for each program as a range, what's driving them, and the one thing I could do in the next month that would help most.`,
  },
  {
    id: "update-my-chances",
    title: "Update my chances",
    about: "Redoes only the programs that changes on your page have put out of date. Good to schedule.",
    text: `Bring my Chances page in Gradfolio up to date.

Use the Gradfolio tools. If you don't have them, stop and tell me to connect Gradfolio first. Call get_chances to see what's out of date and why.

- If nothing is out of date, say so in one line and stop.
- If auto_update is false and this is running on a schedule, change nothing. Just tell me what's out of date.
- Otherwise call start_chances_session, with trigger "profile_changed" on a schedule or "requested" if I'm here, and follow its guide. Redo only the programs that are out of date. Keep earlier research that still holds, and check again whether each PI is taking students.

Finish with a few lines: what changed on my page, how each estimate moved and why, and any PI suggestions waiting for my answer.`,
  },
  {
    id: "plan-my-applications",
    title: "Plan my applications",
    about: "Checks every deadline and turns it into a dated to-do list.",
    text: `Turn my target labs in Gradfolio into a realistic application plan.

${START} Then call list_deadlines with today's date where I am.

1. Check the facts
For each lab I haven't finished with, open the program's official admissions page. Confirm the deadline for my start term, what they ask for (statement of purpose, personal statement, writing sample, number of letters, transcripts, tests) and the fee, including whether they waive it. Correct the deadline and application link if they're wrong, and put the requirements in the lab's notes without removing what I wrote. If you can't confirm something, tell me and leave it as it is.

2. Build the checklists
Add the missing tasks to each lab with add_lab_task, and give each one a due date. Work back from the deadline:
- 10 weeks before: read two recent papers and decide whether to write to the PI.
- 8 weeks: ask recommenders, and send them my resume and a draft statement.
- 6 weeks: first full draft of the statement.
- 4 weeks: version tailored to this lab, and send it for feedback.
- 2 weeks: transcripts and test scores sent, letters confirmed.
- 1 week: submit.
Skip tasks that don't apply and ones already on the list. If there's less time left than that, compress the plan and tell me what to drop.

3. Look at the whole picture
Tell me which weeks are overloaded, which work I can reuse between applications, whether I have enough recommenders for every program, and which labs I might cut.

4. Finish
Give me a week-by-week plan for the next month, then the single most important thing to do this week. If you can add events to my calendar, offer to, but ask first.

Rules
- Only use deadlines from official pages, and give me the link for each one you changed.
- Don't delete labs or tasks, mark anything done, or change a lab's status without asking.`,
  },
  {
    id: "write-to-a-lab",
    title: "Write to a professor",
    about: "Drafts a short, specific first email to one of your target labs.",
    text: `Help me write a first email to the professor who runs one of my target labs.

Lab: [name of the lab, or "pick the best one I haven't contacted yet"]

${START}

1. Prepare
Read the lab's website and two or three of its papers from the last two years. Check whether the professor says how to get in touch or whether to email at all, and follow that. Find the one thing I've done that connects most closely with what they're doing now.

2. Draft it
- Subject line: clear and specific, with my start term.
- 120 to 180 words, in my voice.
- Who I am, in one sentence.
- One real point about a specific paper: a question, or a link to my own work. No general praise.
- What I did that's relevant, with a concrete result.
- One easy question, such as whether they expect to take students for my start term.
- My name, university and a link to my work if I have a public one. My Gradfolio page is private, so don't link to it.
Give me two versions that open differently, and tell me which one you'd send and why.

3. Check it
List each claim about them with its source, and each claim about me with where it is on my page. Take out anything you can't support.

4. After I approve it
Don't send it yourself unless I tell you to. Once I say it's sent, set the lab's status to contacted, note the date in its notes, and add a task to follow up in ten days.`,
  },
  {
    id: "monthly-check-in",
    title: "Monthly check-in",
    about: "Catches your page up with what you've done lately. Good to schedule.",
    text: `Bring my Gradfolio page up to date with what I've done since the last update.

${START} The newest update and the dates on my activities tell you where to pick up.

1. Find what's new
Look through our recent conversations and anything I've connected, such as my calendar, notes, email or GitHub, for finished experiments, submissions, acceptances, talks, posters, awards, new roles, courses and useful feedback. Also check whether any paper on my page has changed status, for example from preprint to published.

2. Ask me
Show me what you found as a short list. Then ask what I'm proudest of this month, what's missing, and what changed in my plans.

3. Update the page, once I confirm
- Add one dated update for each real milestone, one or two sentences in my voice.
- Correct paper statuses, and add DOIs and links.
- Add results to existing activities instead of creating near-copies. Close the ones that ended with an end date.
- Adjust my interests or "about" only if my direction really changed. Lists are replaced whole, so keep the entries that still apply.

4. Look ahead
Call list_deadlines with today's date where I am. Tell me what's due in the next 60 days, which tasks are late, and which recommenders I should follow up with. If your edits put my chances out of date, do what the answer's "chances" field says.

Finish with a summary of five lines at most: what you changed, what's next, and one suggestion.

Rules
${HONESTY}
- If nothing new happened, say so and change nothing.
- If this runs on a schedule and I'm not there to answer, make no changes. Send me the list from step 1 and the deadlines instead.`,
  },
];
