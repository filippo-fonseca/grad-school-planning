import type { Folio } from "@/lib/schema";

/** A made-up student for the public demo. Every person, paper and lab here is invented. */
export function sampleFolio(today: Date): Folio {
  const inDays = (days: number) => new Date(today.getTime() + days * 86_400_000).toISOString().slice(0, 10);
  const year = today.getUTCFullYear();
  const labId = "00000000-0000-4000-8000-000000000000";
  const task = (id: string, title: string, done = false) => ({ id, lab_id: labId, title, done, due_date: null });
  const paper = { doi: null, url: null, code_url: null, pdf_path: null, logo_path: null, pinned: false };
  const lab = { pi_email: null, url: null, logo_path: null, application_url: null, notes: "", why_fit: "", pi_connection: "", tasks: [] };
  const [halden, portEllery, westmere] = ["1", "2", "3"].map((digit) => `00000000-0000-4000-8000-00000000000${digit}`);

  return {
    profile: {
      name: "Maya Okafor",
      headline: "Teaching soft machines to work with the heart",
      location: "Northfield",
      target_term: `Fall ${year + 1}`,
      bio: "I build soft robotic devices that support failing hearts, and the models that tell them when to help. Before that, I took apart every appliance in my parents' house.",
      about: "My work sits between solid mechanics and cardiology. A heart that is failing doesn't need a pump that replaces it. It needs a partner that matches its rhythm, and that is a control problem as much as a materials one.\n\nIn a PhD I want to close that loop: sensing strain from the tissue itself, predicting the next beat, and actuating only when the muscle falls behind.",
      interests: ["Soft robotics", "Cardiac mechanics", "Physics-informed learning", "Implantable sensing", "Control theory"],
      accent: "evergreen",
      emails: [],
      website_url: "https://example.com", linkedin_url: "https://www.linkedin.com", scholar_url: "https://scholar.google.com", github_username: null, github_repos: null, banner_path: null, avatar_frame: null, banner_frame: null, orcid: null,
      avatar_path: null, resume_path: null, applicant_notes: "", chances_auto_update: true,
    },
    education: [
      { id: "e1", logo_path: null, school: "Northfield University", degree: "B.S. Mechanical Engineering", start_date: `${year - 3}-08-25`, end_date: `${year + 1}-05-20`, details: "Senior thesis on strain sensing in soft cardiac devices.", url: null },
    ],
    publications: [
      { ...paper, id: "p1", pinned: true, title: "Beat-synchronous actuation of a soft cardiac sleeve using strain feedback", authors: "Maya Okafor, Teo Lindqvist, Ines Marchetti", venue: "IEEE ICRA", year, status: "accepted", tags: ["Soft robotics", "Closed-loop control"], abstract: "Soft sleeves can support a failing ventricle, but most run on a fixed clock. We drive one from strain measured on the tissue surface, and show that it stays in step through simulated arrhythmia." },
      { ...paper, id: "p2", title: "Learning ventricular stiffness from sparse surface strain", authors: "Teo Lindqvist, Maya Okafor, Ines Marchetti", venue: "arXiv", year: year - 1, status: "preprint", tags: ["Physics-informed learning"], abstract: "" },
      { ...paper, id: "p3", title: "A fatigue study of silicone actuators over ten million cycles", authors: "Maya Okafor, Ines Marchetti", venue: "Journal of Applied Soft Materials", year, status: "in_progress", tags: ["Materials"], abstract: "" },
    ],
    activities: [
      { id: "a1", logo_path: null, kind: "research", title: "Undergraduate researcher", organization: "Marchetti Lab", url: null, start_date: `${year - 2}-09-01`, end_date: null, tags: ["Fabrication", "Python", "Finite elements"], description: "Design, cast and test pneumatic sleeves on a benchtop heart. I lead the strain-sensing side of the project." },
      { id: "a2", logo_path: null, kind: "extracurricular", title: "Co-president", organization: "Engineers in Medicine", url: null, start_date: `${year - 2}-01-01`, end_date: null, tags: [], description: "Pair forty engineering students with clinicians each semester to shadow, ask questions and build." },
      { id: "a3", logo_path: null, kind: "teaching", title: "Peer tutor, Mechanics of Materials", organization: "Northfield University", url: null, start_date: `${year - 1}-01-01`, end_date: `${year - 1}-05-15`, tags: [], description: "" },
    ],
    updates: [
      { id: "u1", body: "Our sleeve paper was accepted! First conference talk this spring.", url: null, posted_on: inDays(-6) },
      { id: "u2", body: "The new sensor survived one million cycles. Nine million to go.", url: null, posted_on: inDays(-31) },
    ],
    programs: [
      { id: halden, name: "PhD in Mechanical Engineering", university: "Halden Institute of Technology", url: null, funding: "funded", funding_details: "The department guarantees tuition, health insurance and a stipend of $41,000 a year for five years. You teach for two terms.", funding_url: "https://example.com", notes: "" },
      { id: portEllery, name: "PhD in Biomedical Engineering", university: "Port Ellery University", url: null, funding: "advisor_funded", funding_details: "The first year is covered. After that your PI pays you from grants, so ask whether the group is funded through your degree.", funding_url: "https://example.com", notes: "" },
      { id: westmere, name: "PhD in Electrical Engineering", university: "Westmere College", url: null, funding: "fellowship_expected", funding_details: "Admission comes with a tuition waiver but no stipend. Students are expected to win an outside fellowship, and most deadlines fall in October and November.", funding_url: "https://example.com", notes: "" },
    ],
    labs: [
      { ...lab, id: labId, program_id: halden, lab_name: "Living Machines Lab", pi_name: "Dr. Rosalind Achterberg", university: "Halden Institute of Technology", program: "PhD in Mechanical Engineering", summary: "Builds implantable soft robots that grow, sense and heal along with the body.", tags: ["Soft robotics", "Implants"], status: "in_conversation", priority: "dream", deadline: inDays(12), pi_connection: "Three emails about fatigue testing. She asked for my paper.", why_fit: "Their strain-limiting layers would solve the fatigue problem I keep running into.",
        tasks: [task("t1", "Email the PI", true), task("t2", "Statement of purpose", true), task("t3", "Request transcripts", true), task("t4", "Confirm recommendation letters"), task("t5", "Submit application")] },
      { ...lab, id: "00000000-0000-4000-8000-0000000000c2", program_id: portEllery, lab_name: "Computational Heart Group", pi_name: "Dr. Samuel Iyer-Vance", university: "Port Ellery University", program: "PhD in Biomedical Engineering", summary: "Patient-specific simulations that help surgeons choose between repairs before the first incision.", tags: ["Cardiac mechanics", "Simulation"], status: "applying", priority: "target", deadline: inDays(38) },
      { ...lab, id: "00000000-0000-4000-8000-0000000000c3", program_id: westmere, lab_name: "Adaptive Control Lab", pi_name: "Dr. Noor Castellanos", university: "Westmere College", program: "PhD in Electrical Engineering", summary: "Controllers that keep learning safely while attached to people.", tags: ["Control theory"], status: "researching", priority: "target", deadline: inDays(71) },
      { ...lab, id: "00000000-0000-4000-8000-0000000000c4", program_id: halden, lab_name: "Bioelastic Materials Group", pi_name: "Dr. Henrik Solberg", university: "Halden Institute of Technology", program: "PhD in Mechanical Engineering", summary: "Elastomers that match the stiffness of living tissue.", tags: ["Materials"], status: "contacted", priority: "likely", deadline: inDays(76) },
    ],
    recommenders: [
      { id: "r1", name: "Dr. Ines Marchetti", role: "Associate Professor, Northfield University", email: null, relationship: "Research advisor for two years", status: "agreed", photo_path: null, photo_url: null },
      { id: "r2", name: "Dr. Paul Abara", role: "Senior Lecturer, Northfield University", email: null, relationship: "Taught two of my courses, and I tutored for him", status: "asked", photo_path: null, photo_url: null },
    ],
  };
}
