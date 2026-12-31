import { score, snapshot, type ChanceRows, type Estimate, type FactorId, type Step, type Worksheet } from "@/lib/chances";
import type { Folio } from "@/lib/schema";

/** Chances for the made-up student in sample.ts. The numbers come from the real math. */
export function sampleChances(folio: Folio, now: Date): ChanceRows {
  const ago = (days: number, minutes = 0) => new Date(now.getTime() - days * 86_400_000 + minutes * 60_000).toISOString();
  const year = now.getUTCFullYear();
  const [halden, portEllery, westmere] = folio.programs;
  const source = { title: "Graduate admissions statistics", url: "https://example.com" };
  const rate = (rating: number, evidence: string) => ({ known: true, rating, evidence });
  const unknown = (evidence: string) => ({ known: false, rating: 0, evidence });

  const research = rate(1, "Two years on one project, a first-author paper accepted at IEEE ICRA and a second manuscript on its way.");
  const academics = rate(0, "Strong mechanics coursework, in line with what this program usually sees.");

  const sheets: Record<string, Worksheet> = {
    [halden.id]: {
      base_rate: { percent: 9, kind: "official_program", year: year - 1, url: source.url, note: "The department admitted 41 of 455 PhD applicants last year." },
      factors: {
        research, academics,
        letters: rate(1, "Dr. Marchetti agreed to write and has supervised you for two years. Dr. Abara hasn't answered yet."),
        advisor_fit: rate(1, "Dr. Achterberg's strain-limiting layers address the fatigue problem in your sleeve work."),
        advisor_connection: rate(1, "You and Dr. Achterberg have traded three emails about fatigue testing, and she asked for your paper."),
        capacity: rate(1, "Dr. Achterberg's page says she is recruiting two students for next fall."),
        application: rate(0, "Your statement is done, but one letter and the application itself are still open with under two weeks left."),
      },
      advisors: [
        { lab_id: folio.labs[0].id, fit: "strong", knows_user: true, taking_students: "yes", note: "Her newest paper on self-healing layers is the closest match to your actuator work." },
        { lab_id: folio.labs[3].id, fit: "good", knows_user: false, taking_students: "unknown", note: "You wrote once and haven't heard back. His materials would suit your fatigue study." },
      ],
      other_pis: "Checked the 34 faculty in mechanical engineering. Three work on soft or implantable devices, and one of them suits you well enough to suggest.",
      summary: "This is your strongest option. Your accepted paper and a real exchange with Dr. Achterberg set you apart from most applicants. The biggest open question is your second and third letters.",
      next_steps: [
        { action: "Get a clear yes from Dr. Abara this week, and find a third writer who has seen your lab work.", factor: "letters" },
        { action: "Ask Dr. Achterberg for a short call about the fatigue results.", factor: "advisor_connection" },
      ],
      sources: [source],
    },
    [portEllery.id]: {
      base_rate: { percent: 12, kind: "official_school", year: year - 1, url: source.url, note: "The figure covers all engineering PhD programs, not biomedical engineering alone." },
      factors: {
        research, academics,
        letters: rate(0, "One research supervisor has agreed, and the program asks for three letters."),
        advisor_fit: rate(1, "The group's ventricle models are what your strain-to-stiffness preprint feeds into."),
        advisor_connection: rate(0, "You haven't been in touch with anyone there, which is typical."),
        capacity: unknown("Dr. Iyer-Vance's page doesn't say whether he is taking students."),
        application: rate(0, "Requirements are listed and you have five weeks."),
      },
      advisors: [{ lab_id: folio.labs[1].id, fit: "good", knows_user: false, taking_students: "unknown", note: "Publishes on patient-specific models. Your stiffness preprint would be useful to him." }],
      other_pis: "Checked the biomechanics faculty. Nobody else fits better than Dr. Iyer-Vance.",
      summary: "A realistic option. Your work fits the group, but nobody there knows you yet, and it isn't clear whether they have an opening.",
      next_steps: [{ action: "Write to Dr. Iyer-Vance about your stiffness preprint, and ask if he expects to take students.", factor: "advisor_connection" }],
      sources: [source],
    },
    [westmere.id]: {
      base_rate: { percent: 7, kind: "assumed", year: null, url: null, note: "The college doesn't publish a figure. Similar electrical engineering programs admit about 7%." },
      factors: {
        research, academics: rate(-1, "The program expects two courses in signals or control theory, and your page shows none."),
        letters: rate(0, "One research supervisor has agreed, and the program asks for three letters."),
        advisor_fit: rate(-1, "Dr. Castellanos works on control theory with little hardware. Your work is mostly the opposite."),
        advisor_connection: rate(0, "You haven't been in touch with anyone there, which is typical."),
        capacity: unknown("No statement about openings on the lab's page."),
        application: rate(-1, "You haven't started this one yet, and the program expects an outside fellowship you have no plan for."),
      },
      advisors: [{ lab_id: folio.labs[2].id, fit: "weak", knows_user: false, taking_students: "unknown", note: "Interesting overlap on safety near people, but your background is in materials rather than control." }],
      other_pis: "Checked the systems and control faculty. None of them build physical devices.",
      summary: "A long shot as things stand. The lab is a stretch from what you've done, and the program expects control courses you haven't taken. You would also need your own fellowship.",
      next_steps: [{ action: "Take a control theory course next term, or list one you've already finished.", factor: "academics" }],
      sources: [source],
    },
  };

  const [first, second] = ["00000000-0000-4000-8000-0000000000a1", "00000000-0000-4000-8000-0000000000a2"];
  const estimate = (programId: string, session_id: string, created_at: string, before: Partial<Record<FactorId, number>> = {}): Estimate => {
    const worksheet = { ...sheets[programId], factors: { ...sheets[programId].factors } };
    for (const [id, rating] of Object.entries(before)) worksheet.factors[id as FactorId] = { ...worksheet.factors[id as FactorId], rating };
    return { id: `${session_id}-${programId}`, session_id, program_id: programId, worksheet, ...score(worksheet), snapshot: snapshot(folio, folio.programs.find((program) => program.id === programId)!), created_at };
  };
  const estimates = [
    estimate(halden.id, second, ago(2, 9)), estimate(portEllery.id, second, ago(2, 11)), estimate(westmere.id, second, ago(2, 12)),
    estimate(halden.id, first, ago(24, 14), { advisor_connection: 0, research: 0 }), estimate(portEllery.id, first, ago(24, 16), { research: 0 }), estimate(westmere.id, first, ago(24, 18), { research: 0 }),
  ];
  const result = (index: number, name: string, was?: number) => `${name}: about ${estimates[index].likely}%, between ${estimates[index].low}% and ${estimates[index].high}%${was === undefined ? "" : `, was ${estimates[was].likely}%`}`;
  const log = (session_id: string, days: number, entries: [Step["kind"], string][]): Step[] => entries.map(([kind, body], index) => ({ id: (session_id === first ? 0 : 100) + index, session_id, kind, body, created_at: ago(days, index) }));

  return {
    estimates,
    sessions: [
      { id: second, status: "finished", trigger: "profile_changed", agent: "Claude", reason: "Your ICRA paper was accepted, and Dr. Achterberg wrote back.", summary: "The accepted paper lifted all three programs. Halden moved most, because Dr. Achterberg is now in touch with you. One PI suggestion is waiting for you.", program_ids: folio.programs.map((program) => program.id), created_at: ago(2), finished_at: ago(2, 14) },
      { id: first, status: "finished", trigger: "requested", agent: "Claude", reason: "First calculation for all three programs.", summary: "Halden and Port Ellery are realistic. Westmere is a stretch, because the lab is far from your work.", program_ids: folio.programs.map((program) => program.id), created_at: ago(24), finished_at: ago(24, 20) },
    ],
    steps: [
      ...log(first, 24, [
        ["question", "Do you know any of the four PIs, or does Dr. Marchetti?"],
        ["answer", "No contact yet, apart from one email to Dr. Solberg with no answer."],
        ["research", "Halden publishes its PhD numbers: 41 admitted out of 455 last year. Port Ellery only publishes them for the whole engineering school."],
        ["result", result(3, "PhD in Mechanical Engineering, Halden Institute of Technology")],
        ["result", result(4, "PhD in Biomedical Engineering, Port Ellery University")],
        ["result", result(5, "PhD in Electrical Engineering, Westmere College")],
      ]),
      ...log(second, 2, [
        ["note", "Two things changed: the ICRA paper is accepted, and Dr. Achterberg moved to In conversation."],
        ["research", "Dr. Achterberg's page now says she is recruiting two students for next fall."],
        ["research", "Dr. Lena Brandvold joined Halden this year and works on implantable strain sensors. Suggested her."],
        ["result", result(0, "PhD in Mechanical Engineering, Halden Institute of Technology", 3)],
        ["result", result(1, "PhD in Biomedical Engineering, Port Ellery University", 4)],
        ["result", result(2, "PhD in Electrical Engineering, Westmere College", 5)],
      ]),
    ],
    suggestions: [{
      id: "00000000-0000-4000-8000-0000000000b1", program_id: halden.id, session_id: second, status: "open", pi_name: "Dr. Lena Brandvold", lab_name: "Implantable Sensing Lab", url: "https://example.com",
      summary: "Thin sensors that measure strain on living tissue for months.",
      reason: "Her first paper at Halden measures strain on a beating heart, which is the signal your sleeve runs on. She is new, so she has more openings than Dr. Solberg, who hasn't answered you.",
      taking_students: "yes", answer: "",
    }],
  };
}
