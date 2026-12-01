const test = require("node:test");
const assert = require("node:assert/strict");
const { classify, answerQuestion, POINTS } = require("../services/campusAssistant");

test("distinguishes campus problems, past complaints, lost property and reward questions", () => {
  for (const [question, intent] of [
    ["class ka pankha kharab hai", "report"],
    ["complaint ki thi, ab kya karu?", "status"],
    ["I misplaced my ID card, how do I report it?", "lost"],
    ["report karne par kitne points milenge?", "rules"],
    ["mere reward points kitne ho gaye?", "balance"]
  ]) assert.equal(classify(question), intent, question);
});

test("complaint filing questions return the actual submission steps without fetching reports", async () => {
  for (const question of ["how to complaint", "How to complain?", "how to register a complaint", "shikayat kaise karu", "where to lodge a complaint"]) {
    const answer = await answerQuestion(question, {});
    assert.equal(answer.path, "/reports");
    assert.match(answer.reply, /Submit Report/);
  }
  assert.equal(classify("complaint"), "clarifyReport");
  assert.equal(classify("how to track my complaint"), "status");
});

for (const [question, expected] of [
  ["My points", "balance"], ["Mere kitne points hain?", "balance"],
  ["How do I earn points?", "rules"], ["Track my report", "status"],
  ["Complaint kaise karu?", "report"], ["I lost my ID card", "lost"],
  ["Where are class notes?", "community"], ["My exam timetable", "exams"],
  ["What is quantum physics?", "help"], ["?", "help"]
]) {
  test(`classifies ${question}`, () => assert.equal(classify(question), expected));
}
test("the balance answer reads the signed-in account", async () => {
  const answer = await answerQuestion("My points", { wallet: async () => ({ total: 35 }) });
  assert.match(answer.reply, /35 campus points/);
});
test("a reference searches the caller's reports and handles an unknown reference", async () => {
  const answer = await answerQuestion("check cc-12345678901", {
    reports: async reference => { assert.equal(reference, "CC-12345678901"); return []; }
  });
  assert.match(answer.reply, /couldn’t find/);
});
test("latest reports include their reference and current status", async () => {
  const answer = await answerQuestion("Track my report", {
    reports: async reference => {
      assert.equal(reference, undefined);
      return [{ reportId: "CC-11", title: "Broken fan", status: "Assigned" }];
    }
  });
  assert.equal(answer.reply, "CC-11 · Broken fan — Assigned");
});
test("reward guidance matches the actual grant amounts", async () => {
  const answer = await answerQuestion("How do I earn points?", {});
  for (const value of Object.values(POINTS)) assert.ok(answer.reply.includes(String(value)));
});
