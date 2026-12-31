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
| `npm run test:privacy` | That users can't reach each other's data. Needs the local stack and the publishable key in your environment |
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
