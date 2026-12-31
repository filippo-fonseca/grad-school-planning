# Gradfolio

One private page for undergrads applying to grad school. Your research, papers, activities and resume sit on top, laid out like a public profile. Your target labs, deadlines and recommendation letters sit underneath.

**Use it at [gradfolio.app](https://gradfolio.app)**, or [host your own](#host-your-own).

![Profile page with a contour banner, bio, research interests and papers](docs/profile.png)

![Planning section with a deadline timeline and lab cards](docs/planning.png)

## What's on the page

- **Profile:** bio, interests, a longer research description, photo, embedded resume, LinkedIn, Google Scholar, ORCID, and the GitHub repos you choose.
- **Education:** your schools, each with its logo. Search for a university and its logo and website are filled in, or type any other name.
- **Your look:** choose any page color, add a banner image, drag and zoom photos into place, and drag every list into the order you want.
- **Your emails:** add your school and lab emails to your account. Any of them logs you in with the same password.
- **Papers:** published ones and ones in the works (Pre-Submission, Under Review, Accepted), with publisher icons, topics, abstract, embedded PDF and download. Paste a DOI and the details fill in.
- **Experience and activities**, and a dated feed of **updates**.
- **Planning:** a deadline timeline, a card per lab (PI, program, what they do, why it fits, status, checklist), recommendation letters, and a calendar file with reminders.
- **Chances:** estimated odds for each program, with the evidence behind them, and how its students are funded. See [below](#how-chances-work).
- **Preview:** see the page the way a visitor would, with the planning half hidden.

Pages are private. There is no public link to anyone's profile.

## Let your AI agent edit it

Every account has an MCP server at `/api/mcp`. Copy the full address from Settings and add it to Claude, Claude Code or any MCP client that supports OAuth, log in, and approve it. The agent can then read and edit your page. It can't delete your account, and you can disconnect it in Settings.

```sh
claude mcp add --transport http gradfolio https://your-site.example/api/mcp
```

`/prompts` has ready-made prompts to copy, such as "Set up my whole page" and "Find me labs". Clients that support MCP prompts list them too. They live in `src/lib/prompts.ts`.

| Tool | What it does |
| --- | --- |
| `get_folio` | Reads the whole page |
| `list_deadlines` | Upcoming and missed deadlines, with unfinished tasks |
| `update_profile` | Edits the profile |
| `add_*`, `update_*` | Education, papers, activities, updates, labs, lab tasks and recommenders |
| `add_paper_by_doi` | Imports a paper from its DOI |
| `create_upload_url` | Uploads a PDF or photo |
| `reorder_items` | Changes the order of a list |
| `delete_item` | Deletes one item |
| `get_chances` | Reads the estimates, what has changed since, and the auto-update setting |
| `start_chances_session`, `get_chances_context` | Open a logged session, and return the guide and everything needed to estimate |
| `log_chances_step`, `finish_chances_session` | Keep the session's log |
| `suggest_pi`, `answer_pi_suggestion` | Suggest a better-suited PI, and record the user's answer |
| `save_chance_estimate` | Checks and saves the worksheet for one program |

## How chances work

![Chances page with a range for each program and the steps that lead to it](docs/chances.png)

People apply to programs, not labs, so labs with the same university and program name share one program. The app makes no model calls. The user's own agent does the research, over MCP:

1. It opens a session, which gives it the whole profile, a guide, and a list of what's missing. It asks about the gaps, above all which PIs the user knows.
2. It looks for PIs who suit the user better than the ones listed. The user adds or turns down each one.
3. It looks up how each program pays its students: guaranteed, from the PI's grants, through an outside fellowship, or not at all. The app refuses an estimate until this has been checked.
4. It fills in a fixed worksheet per program: the admission rate with its source, seven ratings from -2 to +2 with evidence, every listed PI, and next steps.
5. The app checks the worksheet and does the math: the admission rate as odds, times one weight per point of rating. Unknowns widen the range. The weights are in `src/lib/chances.ts`. They are a judgment call, not fitted to admissions data.

The app refuses a worksheet that is incomplete, has ratings the profile doesn't back up, or was made from facts that have changed since the agent read them. Every session is logged on the page.

When something important changes, the agent's next answer from the app says which estimates are out of date. If the user left **Keep my chances up to date** on, the agent redoes them. Nothing runs while no agent is connected and working, so schedule the "Update my chances" prompt for that.

## Run it locally

You need Node.js 22 and Docker.

```sh
npm install
npm run db:start              # local Supabase; prints the keys
cp .env.example .env.local    # paste the publishable key
npm run dev
```

Emails sent by the local stack appear at http://127.0.0.1:54324.

| Command | What it checks |
| --- | --- |
| `npm test` | Unit tests |
| `npm run test:db` | That users can't reach each other's data, and that programs and chances work from start to finish. Needs the local stack and the publishable key in your environment |
| `npm run lint`, `npm run typecheck` | Style and types |

## Host your own

1. Create a [Supabase](https://supabase.com) project, then run `npx supabase link` and `npx supabase db push`.
2. In the Supabase dashboard, under Authentication:
   - **URL Configuration:** set the site URL, and add `https://your-site.example/**` to the redirect URLs.
   - **OAuth Server:** turn it on, set the authorization path to `/oauth/consent`, and turn on "Allow Dynamic OAuth Apps". Agents can't connect without it.
   - **Sign In / Providers > Email:** turn off "Confirm email" to let people sign up with just an email and password. Leave it on to check that they own the address.
   - **Emails:** set up your own SMTP server for password resets, login email changes and confirmations. Supabase's built-in one is only meant for testing.
3. Deploy to [Vercel](https://vercel.com/new) or any Node.js host with the variables from `.env.example`.

## How it fits together

```
Website ──> server actions ─┐
                            ├─> src/lib/store.ts ──> Supabase (row level security)
AI agent ─> /api/mcp ───────┘        checked by src/lib/schema.ts
```

The website and agents share one path to the data, and both use the signed-in user's own token. The app holds no admin key, so the database itself decides who sees what.

To add a field, change the migration, `src/lib/schema.ts` and `src/lib/forms.ts`. The form and the MCP tools pick it up from there.

## License

[MIT](LICENSE). University names and websites come from [university-domains-list](https://github.com/Hipo/university-domains-list), also MIT. Refresh them with `node scripts/build-schools.mjs`.
