const POINTS = Object.freeze({ report: 10, return: 25 });

// Compare each question with short English and Hinglish examples using IDF-weighted cosine similarity.
const examples = {
  rules: ["how do I earn points", "how do rewards work", "points kaise milte hain", "what earns a reward", "how many points for a returned item"],
  balance: ["my points", "my reward balance", "show my points", "how many points do I have", "mere kitne points hain", "my credits", "wallet balance"],
  status: ["track my report", "complaint status", "what happened to my issue", "meri complaint ka status", "my latest reports"],
  report: ["how to report an issue", "file a complaint", "broken classroom fan", "report littering", "complaint kaise karu"],
  lost: ["lost my wallet", "found a bottle", "claim a lost item", "mera id card kho gaya", "where do I post a found item"],
  community: ["where are class notes", "join class community", "semester notes kaha hain", "class assignments", "classspace"],
  exams: ["my exam timetable", "seating plan", "exam schedule", "exam kab hai"]
};
const ignored = new Set("a an the do i to is are how what where for my me of it hain ka hai in".split(" "));
function tokens(text) {
  return new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(word => !ignored.has(word)));
}
const samples = Object.entries(examples).flatMap(([intent, phrases]) =>
  phrases.map(phrase => ({ intent, words: tokens(phrase) })));
const frequency = new Map();
for (const { words } of samples) {
  for (const word of words) frequency.set(word, (frequency.get(word) || 0) + 1);
}
function weight(word) {
  return (1 + Math.log((1 + samples.length) / (1 + (frequency.get(word) || 0)))) ** 2;
}
function magnitude(words) {
  return Math.sqrt([...words].reduce((sum, word) => sum + weight(word), 0));
}
function classify(question) {
  const text = question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const complaint = /\b(complain(?:t|ts)?|complent|complainant|report|reports|issue|shikayat|shikayath)\b/.test(text);
  const points = /\b(points?|rewards?|credits?)\b/.test(text);
  if (points && /\b(earn|earning|milenge|milte|miltey|kaise mile|how many points for|how many points will|how much for|eligible|approval|approves?)\b/.test(text)) return "rules";
  if (points && /\b(balance|kitne hai|kitne hain|how many do i have|kitne ho gaye|kitne hue)\b/.test(text)) return "balance";
  if (complaint && /\b(kar di|ki thi|darj ki|already filed|already reported|any news|kaha tak|kahan tak)\b/.test(text)) return "status";
  if (/\b(kho gaya|gum gaya|gum ho gaya|lost my|misplaced my|found someone s)\b/.test(text) && !/\b(status|track)\b/.test(text)) return "lost";
  if (/\b(kharab|toot gaya|not working|is broken|is leaking)\b/.test(text) && /\b(fan|pankha|light|tap|projector|bench|nal|ac)\b/.test(text) && !complaint) return "report";
  if (complaint && /\b(status|track|tracking|progress|update|pending|resolved|assigned|submitted|kya hua)\b/.test(text)) return "status";
  if (complaint && /\b(file|filing|lodge|raise|register|submit|create|make|kaise|kese|karni|karu|how to|how do i|how can i|where to)\b/.test(text)) return "report";
  if (/^(complaint|complain|shikayat|report|issue)$/.test(text)) return "clarifyReport";
  const words = tokens(question);
  let bestScore = 0.26;
  let result = "help";
  for (const sample of samples) {
    const overlap = [...sample.words].filter(word => words.has(word));
    const score = overlap.reduce((sum, word) => sum + weight(word), 0) / (magnitude(words) * magnitude(sample.words));
    if (score > bestScore) {
      result = sample.intent;
      bestScore = score;
    }
  }
  return result;
}

const guides = {
  rules: [`A resolved report can earn ${POINTS.report} points and a confirmed item return can earn ${POINTS.return}. A campus admin checks the contribution and awards it once. These are campus points.`, "/assistant", "My rewards"],
  report: ["1. Open Reports from the navigation menu.\n2. Enter a title, describe what happened, and add the campus location. Choose the category and priority. A photo is optional.\n3. Select Submit Report.\n\nFor example: “Broken fan in Room B-204” with Electrical as the category. To check progress later, ask “Track my report.”", "/reports", "Open Reports"],
  clarifyReport: ["Do you want to file a new complaint or check an existing one? Type “File a complaint” or “Track my report.”", "/reports", "Open Reports"],
  lost: ["Open Lost & Found and choose Found. Search for your item, open the matching post, describe identifying details in the ownership proof field, and select Submit ownership claim. Campus staff review the claim. If there is no match, post it under Lost.", "/lost-found", "Open Lost & Found"],
  community: ["Open Community, choose your year and section, and select Join community if you are eligible. Open the group to find Notes in the feed and PDFs under Class files. If the group is missing, ask your class teacher to check your section.", "/community", "Open Community"],
  exams: ["Your exam schedule and published seating information are under Exams.", "/examinations", "Open Exams"],
  help: ["I can check your points, track your reports, or help with lost items, class notes and exams. Try “How do I earn points?”", "/help", "Open Help"]
};
async function answerQuestion(question, account, selectedIntent) {
  const reference = question.match(/\bCC-\d+\b/i)?.[0].toUpperCase();
  const intent = reference ? "status" : selectedIntent || classify(question);
  if (intent === "balance") {
    const { total } = await account.wallet();
    return { reply: `You have ${total} campus points.`, path: "/assistant", label: "My rewards" };
  }
  if (intent === "status") {
    const reports = await account.reports(reference);
    const reply = reports.length
      ? reports.map(row => `${row.reportId} · ${row.title} — ${row.status}`).join("\n")
      : (reference ? "I couldn’t find that reference among your campus reports." : "You haven’t submitted a report on this campus yet.");
    return { reply, path: "/reports", label: "Open Reports" };
  }
  const [reply, path, label] = guides[intent];
  return { reply, path, label };
}

module.exports = { POINTS, classify, answerQuestion };
